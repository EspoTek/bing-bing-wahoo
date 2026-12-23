/** Listens to the game and decides what is to be heard. */
import { UNIT, wrapPU, type Action, type EntityView, type FrameView, type NpcVariant, type PlayerView, type RegionId, type SimEvent, type Vec3 } from '../contracts.ts';
import { clamp, seeded } from '../math.ts';
import type { BandId } from './arrange.ts';
import type { Bank } from './bank.ts';
import { Band } from './band.ts';
import type { Deed, HeroLine, NEAR_CLIPS, NpcLine } from './cast.ts';
import { samplesOf, type ClipId } from './clips.ts';
import { Conductor } from './conductor.ts';
import { between, pick, type Rng } from './dsp.ts';
import { PLACES, type Effect } from './effects.ts';
import { Mixer, type PlayOptions, type Voice } from './mixer.ts';
import { AAH, BLJ_STEPS, IIING, type BljStep, type Signed } from './signatures.ts';

type Event<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

/** How far ahead notes are handed to the browser. The band plays straight on through any frame shorter than this; in return a new band comes in that much later. */
export const LOOKAHEAD = 1.5;

/**
 * The backwards long jump: "bings" a second at so many units per tick. It stops at 14, however fast he goes: from about 20 a second on, separate sounds become
 * a rattle and then a buzz, and it is meant to stay a man.
 */
export const bljRate = (speed: number): number => clamp(5 * (Math.abs(speed) / 60) ** 0.37, 3, 14);
/** How much higher than the slowest one. Never stops rising, but slower and slower: the long note ends up at about 800 Hz, which is a shriek and not a dog whistle. */
export const bljPitch = (speed: number): number => { const v = Math.abs(speed); return v < 1000 ? Math.max(0.95, (v / 60) ** 0.2) : 1.755 * (v / 1000) ** 0.12; };
/** 0 while he can still say it, 1 when it has become one long "iiiing". */
export const bljShriek = (speed: number): number => clamp(Math.log2(Math.abs(speed) / 600) / 2);

/** What the hero shouts when he leaves the ground, and how often he bothers. */
const JUMP_LINES: Partial<Record<Action, { line: HeroLine; chance: number }>> = {
  jump: { line: 'bing', chance: 0.72 },
  doubleJump: { line: 'bing2', chance: 0.95 },
  tripleJump: { line: 'wahoo', chance: 1 },
  backflip: { line: 'hoohoo', chance: 0.9 },
  sideflip: { line: 'hup', chance: 0.9 },
  longJump: { line: 'yahoo', chance: 0.85 },
  wallKick: { line: 'hup', chance: 0.95 },
  jumpKick: { line: 'hyah', chance: 0.8 },
  rollout: { line: 'hup', chance: 0.6 },
};

/** Seconds before the same glitch may be heard again. All but those that are heard where they happen, see glitch(). */
const EVERY: Record<Exclude<Signed, 'firstie' | 'bhop' | 'npcStorage'>, number> = {
  tunnel: 0.25, upwarp: 0.5, ledgeMagnet: 0.5, signFlip: 0.4, poundStorage: 0.4, airSwim: 1.5, propFly: 0.8, cloneCrate: 0.12, pauseBuffer: 0.3, cornerPop: 0.4, slopeInvert: 1.2, ragdollCancel: 0.4, tposeGlide: 0.3,
  airStrafe: 0.32, surfBoost: 0.6, overflow: 2.5,
};
/** What is kept back by whoever holds the player is worth a sound of its own from this much on. */
const PENT_UP = 60;

const DEEDS: ReadonlySet<string> = new Set<Deed>(['swallow', 'chew', 'spit', 'steal', 'shove', 'launch']);
/** Playback speed of the things they do, by the size of them. */
const HEFT: Record<NpcVariant, number> = { gulper: 0.85, thief: 1.2, slider: 1, screamer: 1.1, belly: 0.75, looper: 1.4, dancer: 1.05, watcher: 0.95, swimmer: 1, vibrator: 1.15, orbiter: 1 };
/** Who can be heard without doing anything, and from how many metres. */
type Neighbour = keyof typeof NEAR_CLIPS extends `near.${infer V}` ? V : never;
const NEAR: Record<Neighbour, number> = { gulper: 20, watcher: 6, belly: 13, slider: 24, dancer: 20, swimmer: 18, vibrator: 26, orbiter: 34 };
const hums = (variant: NpcVariant): variant is Neighbour => variant in NEAR;
/** At most so many of those at once. */
const NEAR_MAX = 4;

const FALLING: ReadonlySet<Action> = new Set<Action>(['freefall', 'jump', 'doubleJump', 'tripleJump', 'backflip', 'sideflip', 'longJump', 'steepJump', 'wallKick', 'bonk', 'ragdoll', 'dive']);
const SLIDING: Partial<Record<Action, number>> = { slide: 1, bellySlide: 0.8, crouchSlide: 1.1, surf: 1.3, wallSlide: 0.9, slideKick: 1 };
const COIN_SCALE = [0, 2, 4, 5, 7, 9, 11, 12];

/** In the water, or convinced of it. Paddling does not count. */
const swimming = (p: PlayerView): boolean => p.inWater && !p.grounded;
/** Height of the ears over the feet. */
const EARS = 130;
/** On something, not flying over it. */
const settled = (p: PlayerView): boolean => p.grounded || p.inWater || p.action === 'surf';

export class Show {
  readonly mixer: Mixer;
  private readonly band: Band;
  private readonly conductor: Conductor;
  private readonly bank: Bank;
  private readonly r: Rng;
  private begun = false;

  /** Where the player is, and the place whose band is playing: where they last stood. Whoever is thrown over the whole island does not get a new band for every second of it. */
  private here: RegionId = 'meadow';
  private home: RegionId = 'meadow';
  private readonly rehearsed = new Set<BandId>();
  private heroVoice: Voice | null = null;
  private heroRank = 0;
  private action: Action = 'idle';
  /** How far into a fall we were last frame: fewer than that means a new one began. */
  private ticks = Infinity;
  private quietSince: number | null = null;
  private snoreAt = 0;
  private falling = 0;
  private screaming = false;
  private readonly last = new Map<string, number>();
  private readonly streak = new Map<string, number>();
  private blj = { heat: 0, next: 0 };
  private readonly spots = new Map<string, number>();
  private filled = { with: 0, at: 0 };
  /** Speed that whoever holds the player is keeping back. */
  private pentUp = 0;
  /** The victory band waits for the end of the fanfare. */
  private fanfareUntil = 0;
  private yahooAt = 0;
  private pan = { x: -1, z: 0 };

  constructor(ctx: BaseAudioContext, bank: Bank, seed: number) {
    this.r = seeded(seed);
    this.bank = bank;
    this.mixer = new Mixer(ctx, bank);
    this.band = new Band(this.mixer, bank);
    // Dice of its own: what the player does must not even change which note comes a thousandth late.
    this.conductor = new Conductor(this.home, seeded(seed + 1));
  }

  private get now(): number { return this.mixer.ctx.currentTime; }

  /** True at most once every `seconds` for a name. */
  private due(name: string, seconds: number): boolean {
    const last = this.last.get(name);
    if (last !== undefined && this.now - last < seconds) return false;
    this.last.set(name, this.now);
    return true;
  }
  /** How many of these there have been in a row, 0 for the first, with no more than `gap` seconds between. */
  private run(name: string, gap: number): number {
    const last = this.last.get(`run ${name}`);
    const n = last !== undefined && this.now - last < gap ? this.streak.get(name)! + 1 : 0;
    this.last.set(`run ${name}`, this.now);
    this.streak.set(name, n);
    return n;
  }

  private fx(name: Effect, options: Omit<PlayOptions, 'bus'> = {}): void { this.mixer.play(`fx.${name}`, { bus: 'fx', ...options }); }

  /** The hero has one mouth. A line of lower rank than the one being said is swallowed; anything else interrupts. */
  private say(line: HeroLine, rank: number, options: Omit<PlayOptions, 'bus'> = {}): void {
    if (this.screaming && rank < 3) return;
    const current = this.heroVoice;
    const outranked = current !== null && current.endsAt > this.now && this.heroRank > rank;
    if (outranked && current.startsAt <= this.now) return;
    const voice = this.mixer.play(`hero.${line}`, { bus: 'hero', ...options });
    // Something more important is still to come: this fits in before it.
    if (outranked) return;
    current?.stop(0.025);
    this.heroVoice = voice;
    this.heroRank = rank;
  }

  /** Where something is: how much quieter and on which side. null when too far away to matter. Positions in sim units. */
  private place(pos: Vec3, frame: FrameView, reach = 90): { db: number; pan: number; metres: number } | null {
    const dx = wrapPU(pos.x - frame.playerPos.x / UNIT) * UNIT;
    const dy = pos.y * UNIT - frame.playerPos.y;
    const dz = wrapPU(pos.z - frame.playerPos.z / UNIT) * UNIT;
    const metres = Math.hypot(dx, dy, dz);
    if (metres > reach) return null;
    const side = (dx * this.pan.x + dz * this.pan.z) / Math.max(4, metres);
    return { db: -20 * Math.log10(1 + (metres / 7) ** 1.3), pan: clamp(side * 0.75, -0.75, 0.75), metres };
  }

  // -------------------------------------------------------------- events

  onEvents(events: SimEvent[], frame: FrameView): void {
    for (const event of events) this.hear(event, frame);
  }

  private hear(event: SimEvent, frame: FrameView): void {
    switch (event.type) {
      case 'jump': return this.jump(event, frame);
      case 'land': return this.land(event, frame);
      case 'step': {
        if (!this.due('step', 0.055)) return;
        const hurry = clamp((Math.abs(event.speed) - 28) / 250, 0, 1);
        this.mixer.play(`step.${event.surface}`, { bus: 'fx', db: between(this.r, -2, 0) + 3 * hurry, rate: between(this.r, 0.94, 1.06) * (1 + 0.7 * hurry), pan: between(this.r, -0.12, 0.12) });
        return;
      }
      case 'bonk': {
        const hard = event.speed > 60;
        this.fx(hard ? 'bonk.big' : 'bonk', { db: clamp((Math.abs(event.speed) - 60) / 60, -4, 3) });
        this.say(this.r() < 0.6 ? 'ow' : 'oof', 3, { delay: 0.05 });
        return;
      }
      case 'punch':
        this.fx('swing', { rate: 1 + 0.12 * (event.combo % 3) });
        if (event.combo % 3 === 2) this.say('hyah', 2); else if (this.r() < 0.55) this.say('hup', 1, { db: -3, rate: 1 + 0.1 * (event.combo % 3) });
        return;
      case 'pound':
        this.fx('pound', { db: clamp((Math.abs(event.impact) - 50) / 15, -3, 4), rate: clamp(1.15 - Math.abs(event.impact) / 500, 0.6, 1.1) });
        return;
      case 'dive': this.fx('swoop'); return this.say('yah', 2);
      case 'ledge': return this.fx('ledge');
      case 'splash': {
        // Swimming along the surface breaks it all the time.
        const big = Math.abs(event.speed) > 45;
        if (!this.due(big ? 'big splash' : 'splash', 0.22)) return;
        const at = this.place(event.pos, frame);
        if (at) this.fx(big ? 'splash.big' : 'splash', { db: at.db + (event.entering ? 0 : -5), pan: at.pan, rate: event.entering ? 1 : 1.25 });
        return;
      }
      case 'bounce': this.fx('boing', { rate: clamp(1.3 - Math.abs(event.speed) / 260, 0.55, 1.3) }); return this.say('hoohoo', 1, { db: -2 });
      case 'grab': this.fx('grab'); if (this.r() < 0.5) this.say('hup', 1, { db: -4, rate: 0.85 }); return;
      case 'throw':
        if (frame.sim.entities.find(e => e.id === event.id)?.kind === 'cannon') {
          this.fx('cannon');
          // With enough saved up, glitch.npcStorage does the shouting.
          return this.pentUp > PENT_UP ? undefined : this.say('yahoo', 2, { delay: 0.1, rate: 0.9 });
        }
        this.fx('throw');
        return this.say('hyah', 1, { rate: 1.05 });
      case 'crateBreak': {
        const at = this.place(event.pos, frame);
        if (at) this.fx('crate', { db: at.db, pan: at.pan });
        return;
      }
      case 'coin': {
        const n = this.run('coin', 1.2);
        this.fx('coin', { rate: 2 ** (COIN_SCALE[n % 8]! / 12 + Math.min(1, Math.floor(n / 8))) });
        return;
      }
      case 'star':
        this.mixer.duck(-8, 1.6);
        this.fx('star');
        this.say('mmm', 4, { delay: 2.05 });
        return;
      case 'allStars':
        this.mixer.duck(-9, 5);
        this.fanfareUntil = this.now + 5.6;
        this.fx('fanfare', { delay: 1.9 });
        return this.say('wahoo', 5, { delay: 4.3, rate: 0.9 });
      case 'npc': return this.npc(event, frame);
      case 'glitch': return this.glitch(event);
      case 'universe':
        // The very fast cross several a tick.
        if (!this.due('universe', 0.45)) return;
        this.fx('universe', { rate: 1 + 0.07 * Math.min(12, this.run('universe', 1.5)) });
        return;
      case 'respawn':
        this.stopScream();
        if (event.reason === 'burnt') { this.fx('sizzle'); this.say('ow', 4, { rate: 1.2 }); return; }
        if (event.reason === 'fell') this.fx('fall', { db: -2 }); else this.fx('ui.back');
        return;
    }
  }

  private jump({ action, speed }: Event<'jump'>, frame: FrameView): void {
    this.stopScream();
    const { forwardVel, glitches } = frame.sim.player;
    if (action === 'longJump' && forwardVel < -15) {
      // One bing per jump, until it is not one bing any more. See bljNoise().
      if (this.blj.heat < 0.1) this.blj.next = this.now;
      this.blj.heat = 1;
      this.fx('spring', { db: -2 });
      return;
    }
    const { action: doing, actionArg } = frame.sim.player;
    if (action === 'wallKick' && doing === 'wallKick' && actionArg > 0) {
      // Off the same wall again: soles that find next to nothing to push against, and less every time. No spring, no word.
      this.fx('slip', { rate: 1 + 0.12 * Math.min(actionArg, 5) });
      return;
    }
    this.fx('spring', { rate: 1 + clamp(speed / 900, 0, 0.9) });
    const line = JUMP_LINES[action];
    // These two climb a ladder: higher every time one follows another.
    const trick = action === 'wallKick' ? (glitches.has('firstie') ? 'firstie' : null) : glitches.has('bhop') && action !== 'jumpKick' ? 'bhop' : null;
    if (trick) {
      this.mixer.play(`glitch.${trick}`, { bus: 'fx', rate: 2 ** (Math.min(24, this.run(trick, 2) * (trick === 'firstie' ? 1.5 : 0.7)) / 12) });
      return;
    }
    if (!line || this.r() > line.chance) return;
    this.say(line.line, action === 'tripleJump' ? 2 : 1, { rate: 1 + clamp((speed - 40) / 2500, 0, 0.5) });
  }

  private land({ impact, surface }: Event<'land'>, frame: FrameView): void {
    const hard = Math.abs(impact);
    const fell = this.screaming;
    this.stopScream();
    const { action, prevAction } = frame.sim.player;
    // Dropped in from the sky, limp: the whistle ends here.
    if (hard > 30 && (action === 'respawn' || prevAction === 'respawn')) { this.fx('splat'); this.say('oof', 3, { delay: 0.12 }); return; }
    if (fell) {
      this.fx('land.splat');
      this.say('oof', 3, { delay: 0.38, rate: 0.85 });
      return;
    }
    if (!this.due('land', hard < 12 ? 0.14 : 0.07)) return;
    this.fx(hard > 48 ? 'land.hard' : 'land.soft', { db: clamp((hard - 40) / 8, -6, 3) });
    this.mixer.play(`step.${surface}`, { bus: 'fx', rate: 0.8, db: 1 });
    if (hard > 62 && this.r() < 0.6) this.say('oof', 1);
  }

  private npc({ id, variant, what }: Event<'npc'>, frame: FrameView): void {
    const who = frame.sim.entities.find(e => e.id === id);
    if (!who) throw new Error(`Audio: npc event from entity ${id} (${variant}), which does not exist`);
    const at = this.place(who.pos, frame);
    if (!at) return;
    // Bigger people, lower voices.
    const rate = clamp(who.scale, 0.4, 2.5) ** -0.3 * between(this.r, 0.95, 1.05);
    if (DEEDS.has(what)) { this.mixer.play(`deed.${what as Deed}`, { bus: 'npc', db: at.db + 2, pan: at.pan, rate: rate * HEFT[variant] }); return; }
    // Throws if that is something the cast has never been recorded saying (SAYS in cast.ts).
    this.mixer.play(`npc.${variant}.${what}` as NpcLine, { bus: 'npc', db: at.db + 1, pan: at.pan, rate });
  }

  private glitch({ id, power }: Event<'glitch'>): void {
    // These are heard where they happen: at the jump, at the crossing, on being let go.
    if (id === 'blj' || id === 'parallel' || id === 'firstie' || id === 'bhop' || id === 'npcStorage') return;
    if (this.due(`glitch ${id}`, EVERY[id])) this.sign(id, power);
    if (id !== 'overflow') return;
    this.stopScream();
    // The sneeze is his, so he can say nothing else meanwhile. Then, small, as if nothing had happened:
    this.heroVoice?.stop();
    this.say('bing', 5, { delay: 2.4, db: -6, rate: 0.9 });
  }
  private sign(id: Signed, power: number): void {
    // Power 1 is a small one, and there is no largest.
    const size = clamp(Math.log2(1 + power), 0, 8);
    this.mixer.play(`glitch.${id}`, { bus: 'fx', db: Math.min(3, size * 0.5), rate: 1 + size * 0.03 });
  }

  // -------------------------------------------------------------- every frame

  update(frame: FrameView): void {
    const { sim, paused } = frame;
    const { player } = sim;
    const { mixer, conductor, now } = this;
    mixer.setRoom({ paused, muffled: player.action === 'swallowed' ? 0.95 : 0.55 * this.submerged(frame) });

    this.here = this.region(frame);
    if (settled(player)) this.home = this.here;
    const everything = sim.starTotal > 0 && sim.starCount === sim.starTotal;
    const band: BandId = everything && now >= this.fanfareUntil ? 'manic' : this.home;
    // A band waits until all of it is there: the first one so that the tune begins at the beginning, the others so that nobody is missing.
    if (this.canPlay(band)) { conductor.follow(band); this.begun = true; }
    if (this.begun) {
      const { cues, entries } = conductor.advance(now, now + LOOKAHEAD);
      this.band.perform(cues, entries);
    }

    if (!paused) {
      this.turnHead(frame);
      this.follow(frame);
      this.wind(frame);
      this.glitchesHeld(frame);
      this.bljNoise(frame);
      this.neighbours(frame);
      this.surroundings();
    }
    mixer.endFrame();
  }

  private canPlay(band: BandId): boolean {
    if (!this.rehearsed.has(band) && samplesOf(band).every(id => this.bank.has(id))) this.rehearsed.add(band);
    return this.rehearsed.has(band);
  }

  /** 0 with the ears out of the water, 1 with them well under it, in quarters. */
  private submerged({ sim, playerPos }: FrameView): number {
    const x = playerPos.x / UNIT, y = playerPos.y / UNIT, z = playerPos.z / UNIT;
    const water = sim.level.waters.find(w => x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ && y >= w.floorY - 60 && y <= w.surfaceY);
    return water ? Math.round(clamp((water.surfaceY - y - EARS) / 60) * 4) / 4 : 0;
  }

  /** The first region around the player. Between regions the last one lingers. */
  private region({ sim, playerPos }: FrameView): RegionId {
    const x = playerPos.x / UNIT, y = playerPos.y / UNIT, z = playerPos.z / UNIT;
    const here = sim.level.regions.find(({ min, max }) => x >= min.x && x <= max.x && y >= min.y && y <= max.y && z >= min.z && z <= max.z);
    return here ? here.id : this.here;
  }

  /** Which way right is, as the camera sees it. */
  private turnHead({ camYaw }: FrameView): void {
    this.pan.x = -Math.cos(camYaw);
    this.pan.z = Math.sin(camYaw);
  }

  /** Things nobody sends an event for: they are read off what the hero is doing. */
  private follow({ sim, dt }: FrameView): void {
    const { player } = sim;
    const { action } = player;
    if (action === 'freefall' && player.actionArg === 1 && player.actionTicks < this.ticks) { this.fx('sizzle'); this.say('ow', 3, { rate: between(this.r, 1.1, 1.35) }); }
    this.ticks = action === 'freefall' ? player.actionTicks : Infinity;
    if (action !== this.action) {
      if (action === 'brake' || action === 'turnaround') this.fx('skid', { db: action === 'brake' ? -3 : 0 });
      if (action === 'swimDash' || (action === 'swim' && this.r() < 0.5)) this.say('gargle', 1, { rate: between(this.r, 0.95, 1.15) });
      this.action = action;
    }
    const slide = SLIDING[action];
    if (slide !== undefined) {
      const speed = Math.hypot(player.vel.x, player.vel.y, player.vel.z);
      this.mixer.hold('slide', 'fx.loop.slide', { bus: 'fx', db: clamp(20 * Math.log10((speed + 1) / 70), -40, 3), rate: slide * clamp(0.7 + speed / 260, 0.7, 2.2) });
    }
    if (swimming(player)) this.mixer.hold('bubbles', 'fx.loop.bubble', { bus: 'fx', db: player.glitches.has('airSwim') ? 2 : -3, rate: player.glitches.has('airSwim') ? 1.25 : 1 });

    // Falls for a while, starts to scream, and then does not stop.
    const down = !player.grounded && !player.inWater && player.vel.y < -40 && FALLING.has(action);
    this.falling = down ? this.falling + dt : 0;
    if (this.falling > 1.5) {
      if (!this.screaming) { this.screaming = true; this.heroVoice?.stop(); this.heroVoice = null; }
      this.mixer.hold('scream', 'hero.scream', { bus: 'hero', db: -2, rate: Math.max(0.55, 1.12 - 0.045 * (this.falling - 1.5)) });
    } else if (this.screaming && !down) this.screaming = false;

    if (action === 'idle') {
      this.quietSince ??= this.now;
      const quiet = this.now - this.quietSince;
      if (quiet > 9 && quiet < 24 && this.now > this.snoreAt) { this.say('mutter', 0); this.snoreAt = this.now + between(this.r, 6, 9); }
      if (quiet > 26 && this.now > this.snoreAt) { this.say('snore', 0); this.snoreAt = this.now + between(this.r, 3.6, 4.6); }
    } else {
      if (this.quietSince !== null && this.heroRank === 0) this.heroVoice?.stop(0.05);
      this.quietSince = null;
      this.snoreAt = 0;
    }
  }

  private stopScream(): void {
    this.falling = 0;
    this.screaming = false;
    this.mixer.cut('scream');
  }

  /** Air, then loose fittings, then a jet, then angels, who are also there for a T-pose. */
  private wind({ sim }: FrameView): void {
    const { vel, action, actionTicks } = sim.player;
    const posing = action === 'tpose' ? 7 * (clamp(actionTicks / 40) - 1) : -Infinity;
    const speed = Math.hypot(vel.x, vel.y, vel.z);
    if (speed < 40) return this.choir(posing);
    const octaves = Math.log2(speed / 40);
    /** Fades in between two speeds, and out again as the next layer takes over. */
    const swell = (from: number, full: number): number => 40 * (clamp(octaves / Math.log2(full / 40) , 0, 1) - 1) + (speed < from ? -60 : 0);
    this.mixer.hold('rush', 'fx.loop.rush', { bus: 'fx', db: swell(40, 300) * 0.8 - clamp(octaves - 6, 0, 4), rate: clamp(0.7 + octaves * 0.14, 0.7, 2.4) });
    this.mixer.hold('rattle', 'fx.loop.rattle', { bus: 'fx', db: swell(140, 800) - clamp((octaves - 5.5) * 5, 0, 14), rate: clamp(0.6 + octaves * 0.13, 0.7, 2.2) });
    this.mixer.hold('jet', 'fx.loop.jet', { bus: 'fx', db: swell(500, 4000), rate: clamp(0.4 + octaves * 0.1, 0.5, 2) });
this.choir(Math.max(posing, swell(2500, 14_000) * 1.2 - 2));
  }

  private glitchesHeld({ sim, dt }: FrameView): void {
    const { player } = sim;
    const { glitches, storedSpeed } = player;
    const { mixer } = this;
    if (glitches.has('slopeInvert')) mixer.hold('riser', 'hold.riser', { bus: 'fx', rate: 1 + clamp(Math.abs(player.forwardVel) / 800, 0, 1.5) });
    if (glitches.has('propFly')) mixer.hold('strain', 'hero.strain', { bus: 'hero', db: -4, rate: clamp(1 + player.vel.y / 160, 0.75, 1.7) });
    // A full balloon squeaks while it fills and then a little longer, not for the rest of the afternoon.
    if (storedSpeed !== this.filled.with) this.filled = { with: storedSpeed, at: this.now };
    if (player.holderId !== null) {
      this.pentUp = storedSpeed;
      // Wound a little tighter with every second in there.
      if (storedSpeed > 0) mixer.hold('ratchet', 'hold.ratchet', { bus: 'fx', rate: clamp(0.8 + Math.log2(1 + storedSpeed / 60) * 0.28, 0.8, 2.6) });
    } else {
      if (this.pentUp > PENT_UP) this.sign('npcStorage', this.pentUp / 100);
      this.pentUp = 0;
      if (storedSpeed > 0 && this.now - this.filled.at < 2.5) mixer.hold('balloon', 'hold.balloon', { bus: 'fx', db: clamp(storedSpeed / 60 - 4, -4, 2), rate: clamp(0.7 + Math.log2(1 + storedSpeed / 60) * 0.3, 0.7, 3) });
    }
    this.blj.heat *= Math.exp(-dt / 0.55);
  }

  /** A small choir somewhere above sings "aaah" on whatever chord the band is playing: for as long as he hangs there with his arms out, and at speeds that nobody planned for. */
  private choir(db: number): void {
    const chord = this.conductor.chordAt(this.now + 0.03);
    if (!chord) return;
    [...chord, chord[2]! + 12].forEach((midi, i) => {
      const part = i < 3 ? 'low' : 'high';
      this.mixer.hold(`aah ${i}`, `hold.aah.${part}`, { bus: 'fx', db, pan: [-0.5, 0.15, 0.5, -0.15][i]!, rate: 2 ** ((midi - AAH[part]) / 12) });
    });
  }

  /**
   * The backwards long jump. "Bing" is said as often as the speed says, not as often as he jumps: slow ones are a man saying bing, then he says it quicker and
   * higher, and when it cannot be said any quicker he just holds it and goes up. Each jump tops it up; it dies away in about a second.
   */
  private bljNoise({ sim }: FrameView): void {
    const { blj, mixer, now } = this;
    if (blj.heat < 0.03) return;
    const speed = Math.abs(sim.player.forwardVel);
    const rate = bljRate(speed), pitch = bljPitch(speed), shriek = bljShriek(speed);
    const db = 20 * Math.log10(blj.heat);
    if (shriek > 0) mixer.hold('blj', 'blj.iiing', { bus: 'blj', db: db - 10 * (1 - shriek), rate: pitch / IIING });
    if (shriek === 1) { blj.next = now; return; }
    const step = clamp(Math.round(4 * Math.log2(pitch)), 0, BLJ_STEPS - 1) as BljStep;
    while (blj.next < now + 0.07) {
      const delay = Math.max(0, blj.next - now);
      mixer.play(`blj.bing.${step}`, { bus: 'blj', db: db - 9 * shriek, rate: pitch / 2 ** (step / 4), delay });
      blj.next = now + delay + 1 / rate;
      // So slow that every jump can have its own.
      if (rate < 6) { blj.heat = 0; return; }
    }
  }

  /** The people who make a noise just by being there. */
  private neighbours(frame: FrameView): void {
    const near: { who: EntityView; clip: ClipId; db: number; pan: number; metres: number }[] = [];
    for (const who of frame.sim.entities) {
      if (who.kind !== 'npc' || !who.active) continue;
      if (who.variant === 'looper') { this.looper(who, frame); continue; }
      const variant = who.variant as NpcVariant;
      if (!hums(variant)) continue;
      const at = this.place(who.pos, frame, NEAR[variant]);
      // Gone by the edge of their reach, without a step.
      if (at) near.push({ who, clip: `near.${variant}`, ...at, db: at.db - 14 * (at.metres / NEAR[variant]) ** 2 });
    }
    near.sort((a, b) => a.metres - b.metres).slice(0, NEAR_MAX).forEach(({ who, clip, db, pan }) => {
      const worked = who.variant === 'vibrator' ? clamp(0.85 + who.stateTicks / 500, 0.85, 1.9) : 1;
      this.mixer.hold(`near ${who.id}`, clip, { bus: 'npc', db: db + 3, pan, rate: worked * clamp(who.scale, 0.4, 2.5) ** -0.25 });
    });
  }

  /** Someone in the distance is doing backwards long jumps up a staircase. Small yahoos, closer together the faster it goes. */
  private looper(who: EntityView, frame: FrameView): void {
    const at = this.place(who.pos, frame, 130);
    if (!at || this.now < this.yahooAt) return;
    const speed = Math.hypot(wrapPU(who.pos.x - who.prevPos.x), who.pos.y - who.prevPos.y, wrapPU(who.pos.z - who.prevPos.z));
    this.yahooAt = this.now + clamp(1.5 / (1 + speed / 35), 0.07, 1.5);
    // Quieter with distance, but never quite gone: it is there to be wondered about.
    this.mixer.play('looper.yahoo', { bus: 'npc', db: Math.max(at.db, -16), pan: at.pan, rate: clamp(1 + speed / 350, 1, 2.6), seconds: Math.max(0.12, (this.yahooAt - this.now) * 1.6) });
  }

  private surroundings(): void {
    const { bed, spots } = PLACES[this.here];
    this.mixer.hold(bed, bed, { bus: 'place' });
    for (const { clip, every } of spots) {
      const next = this.spots.get(clip);
      if (next !== undefined && this.now < next) continue;
      this.spots.set(clip, this.now + between(this.r, ...every));
      // Not at once on walking in.
      if (next !== undefined && this.now - next < 1) this.mixer.play(clip, { bus: 'place', db: between(this.r, -8, 0), pan: pick(this.r, [-0.7, -0.45, 0.4, 0.7]), rate: between(this.r, 0.92, 1.1) });
    }
  }

  ui(kind: 'move' | 'ok' | 'back'): void { this.mixer.play(`fx.ui.${kind}`, { bus: 'ui' }); }

  /** For tests: nodes that are alive because of us. */
  get counts(): { voices: number; loops: number; notes: number; stages: number } { return { ...this.mixer.counts, ...this.band.counts }; }
}
