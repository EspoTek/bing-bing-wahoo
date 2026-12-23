/**
 * People who have never seen the game, and what goes wrong for them by accident.
 *
 *   node tests/tas/naive.ts [players=10] [minutes=20] [first seed=1]
 *
 * Each has a keyboard, a mouse, a way of mashing and a patience of their own. They look round, walk towards a star (or the light over it), a coin or something
 * tall that is in their picture, go from one coin to the next while there is one, jump at what is higher than they are, jump at the edge of what they stand on, and
 * hop on the way. When they cannot get at a star they try everything they know: which is buttons, not techniques. Nothing here knows that a glitch exists, or
 * which stars are honest. Prints what fired, for how many of them, when first, and where; where they got stuck; which stars they got, and how many after 5, 10 and 20 minutes.
 */
import { NO_INPUT, type EntityView, type GlitchId, type InputFrame, type Vec3 } from '../../src/contracts.ts';
import { clamp, Rng, turnTo, wrapAngle, yawOf } from '../../src/math.ts';
import { buildLevel } from '../../src/level/index.ts';
import { Sim } from '../../src/sim/index.ts';
import { Masher } from '../../src/sim/testkit.ts';
import { HONEST } from '../../src/tas/routes/honest.ts';

const EIGHTH = Math.PI / 4;
/** The picture: tangents of half its width and half its height, how far the camera looks down by itself, how far behind them it is and how high over their feet it aims. */
const WIDE = 1.03, HIGH = 0.577, DOWN = 0.27, BEHIND = 640, EYE = 115;
/** Something lower than this over the feet is walked to. */
const STEP = 60;
/** Things tall enough to walk to for their own sake. */
const SIGHTS: Record<string, readonly [number, number]> = {
  stairs: [-850, 380], mushrooms: [1700, 1600], record: [1500, -900], rod: [-1000, -1500], mountain: [1500, -3700], cave: [-6000, -3150], castle: [5150, -1900], plaza: [8300, 700],
  lighthouse: [10300, 2900], head: [5900, 5700], lake: [-3700, 3700], bath: [-3500, 7700], concrete: [500, 7200], camp: [-4300, -2500], grater: [4700, 2400], highland: [-7500, -1050], well: [9150, 1350], 'village steps': [8950, -3300], 'castle yard': [7000, -5650], ramp: [1000, 8500], 'diving board': [-10900, -1500],
};

type Tactic = 'hop' | 'mash' | 'run up' | 'crouch jump' | 'crouch mash' | 'punch' | 'everything' | 'circle';
type Aim = { kind: 'star' | 'coin' | 'crate' | 'sight'; name: string; pos: Vec3; it: EntityView | null };

export class Newcomer {
  readonly sim: Sim;
  private readonly rng: Rng;
  private readonly hz: number;
  /** How soon they give up, how often they mess about, how often they lean on crouch. */
  private readonly patience: number;
  private readonly silly: number;
  private readonly crouchy: number;
  private cam: number;
  /** How far down the camera looks. */
  private tilt = DOWN;
  private aim: Aim | null = null;
  private mood: 'look' | 'go' | 'want' | 'fool' = 'look';
  private until = 60;
  /** The best of what they have seen while looking round. */
  private fancy: { aim: Aim; pull: number } | null = null;
  private tactic: Tactic = 'hop';
  private tacticUntil = 0;
  private keys = 0;
  private slow = 0;
  private jumpFor = 0;
  private readonly tired = new Map<string, number>();
  private masher: Masher;
  private readonly down = { jump: false, crouch: false, attack: false };
  private best = Infinity;
  private bestAt = 0;
  /** Jumping at something over their heads: from how far, how long the button is held, how often it has gone wrong, and until when they are walking away for another go. */
  private leap = { from: 300, hold: 12, tries: 0, back: 0 };
  /** Ticks they have been in the water. After a while everybody has found the button that goes down. */
  private wet = 0;

  constructor(sim: Sim, seed: number) {
    this.sim = sim;
    this.rng = new Rng(seed * 104729);
    this.hz = this.rng.range(4, 9);
    this.patience = this.rng.range(0.5, 1.6);
    this.silly = this.rng.range(0.05, 0.3);
    this.crouchy = this.rng.range(0.15, 0.6);
    this.masher = new Masher(this.hz, seed);
    this.cam = sim.level.spawn.camYaw;
  }

  /** Is this in the picture, with nothing in front of it? */
  private inPicture(p: Vec3): boolean {
    const me = this.sim.player.pos, s = Math.sin(this.cam), c = Math.cos(this.cam), st = Math.sin(this.tilt), ct = Math.cos(this.tilt);
    const eye = { x: me.x - s * ct * BEHIND, y: me.y + EYE + st * BEHIND, z: me.z - c * ct * BEHIND }, x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z;
    const flat = x * s + z * c, depth = flat * ct - y * st;
    if (depth < 50 || Math.abs(z * s - x * c) > depth * WIDE || Math.abs(y * ct + flat * st) > depth * HIGH) return false;
    const hit = this.sim.raycast(eye, p);
    return hit === null || hit > Math.hypot(x, y, z) - 120;
  }
  private sees(e: EntityView): boolean {
    const me = this.sim.player.pos, d = Math.hypot(e.pos.x - me.x, e.pos.z - me.z);
    if (d > (e.kind === 'star' ? 9000 : 1800)) return false;
    if (d < 250 && Math.abs(e.pos.y - me.y) < 300) return true;
    if (this.inPicture(e.pos)) return true;
    // Over every star stands a light, higher the further away it is; its upper half is too thin to count.
    return e.kind === 'star' && d > 1000 && [0.2, 0.5].some(k => this.inPicture({ x: e.pos.x, y: e.pos.y + k * (1100 + 0.09 * d), z: e.pos.z }));
  }
  /** Something to want in this picture: the nearest star mostly, sometimes a coin. */
  private spot(): { aim: Aim; pull: number } | null {
    const { sim, rng } = this, now = sim.tick, me = sim.player.pos, level = sim.level.entities;
    let best: { aim: Aim; pull: number } | null = null;
    for (const [i, e] of sim.entities.entries()) {
      if (!e.active || (e.kind !== 'star' && e.kind !== 'coin' && e.kind !== 'crate')) continue;
      const s = level[i], name = s?.kind === 'star' ? s.id : `${e.kind} ${i}`;
      if ((this.tired.get(name) ?? 0) > now || !this.sees(e)) continue;
      const pull = { star: 3, coin: 1, crate: 0.5 }[e.kind] * rng.range(0.4, 1) / (600 + Math.hypot(e.pos.x - me.x, e.pos.y - me.y, e.pos.z - me.z));
      if (!best || pull > best.pull) best = { aim: { kind: e.kind, name, pos: e.pos, it: e }, pull };
    }
    return best;
  }
  /** Nothing to want: off to something tall, sooner to a near one. */
  private sight(): Aim {
    const now = this.sim.tick, me = this.sim.player.pos, fresh = Object.entries(SIGHTS).filter(([name]) => (this.tired.get(name) ?? 0) < now), list = fresh.length > 0 ? fresh : Object.entries(SIGHTS);
    const [name, [x, z]] = list.map(e => ({ e, pull: this.rng.next() / (1500 + Math.hypot(e[1][0] - me.x, e[1][1] - me.z)) })).reduce((a, b) => (b.pull > a.pull ? b : a)).e;
    this.tired.set(name, now + 9000);
    return { kind: 'sight', name, pos: { x, y: 0, z }, it: null };
  }
  private set(mood: 'look' | 'go' | 'want' | 'fool', seconds: number): void {
    this.mood = mood; this.until = this.sim.tick + seconds * 30; this.tacticUntil = 0; this.best = Infinity; this.bestAt = this.sim.tick;
    if (mood === 'look') { this.aim = null; this.fancy = null; this.tilt = this.rng.next() < 0.3 ? -0.15 : DOWN; }
  }
  private after(aim: Aim): void {
    this.aim = aim;
    this.tilt = DOWN;
    this.set('go', (aim.kind === 'coin' ? this.rng.range(6, 12) : this.rng.range(9, 25)) * this.patience);
    this.leap = { from: this.rng.range(180, 420), hold: this.rng.int(9, 20), tries: 0, back: 0 };
  }
  /** Got it, or gave it up: what else is there in the picture? */
  private onward(): void {
    const next = this.rng.next() < 0.85 ? this.spot() : null;
    if (next) this.after(next.aim); else this.set('look', this.rng.range(0.7, 2.4));
  }
  private get target(): number { const { pos } = this.sim.player, a = this.aim!.pos; return yawOf(a.x - pos.x, a.z - pos.z); }
  /** Is there nothing to stand on just ahead? */
  private atEdge(): boolean {
    const { pos, vel, speed } = this.sim.player;
    if (speed < 12) return false;
    const f = this.sim.world.floorBelow(pos.x + vel.x / speed * 70, pos.y + 60, pos.z + vel.z / speed * 70);
    return !f || f.y < pos.y - 100;
  }

  next(): InputFrame {
    const { sim, rng } = this, p = sim.player, now = sim.tick;
    let forward: number | null = null, jump = false, crouch = false, attack = false, resumed = false, keys: number | null = null;
    this.wet += p.swimming ? 1 : 0;
    if (now >= this.until) {
      if (this.mood === 'want' && this.aim) this.tired.set(this.aim.name, now + 5400);
      if (this.mood === 'go' && this.aim?.kind === 'coin') this.tired.set(this.aim.name, now + 3600);
      if (this.mood !== 'look' && rng.next() < this.silly) this.set('fool', rng.range(3, 9));
      else if (this.mood === 'look') this.after(this.fancy && rng.next() < 0.85 ? this.fancy.aim : this.sight());
      else this.set('look', rng.range(0.7, 2.4));
    }
    if (this.mood === 'look') {
      if (now % 8 === 0) { const s = this.spot(); if (s && (!this.fancy || s.pull > this.fancy.pull)) this.fancy = s; }
      this.cam = wrapAngle(this.cam + 0.09);
    }
    if (this.mood === 'go' && this.aim) {
      const { aim, leap, target: to } = this, d = Math.hypot(aim.pos.x - p.pos.x, aim.pos.z - p.pos.z), up = aim.pos.y - (aim.kind === 'star' ? 130 : aim.kind === 'coin' ? 75 : 0) - p.pos.y, held = aim.it?.state === 'stolen';
      this.cam = wrapAngle(this.cam + clamp(turnTo(this.cam, to), -0.12, 0.12));
      forward = to;
      if (d < this.best - 60) { this.best = d; this.bestAt = now; }
      if (aim.kind === 'crate') { if (d < 130) { attack = now % 8 < 3; if (p.heldId !== null) { this.tired.set(aim.name, now + 3600); this.set('fool', rng.range(5, 14)); } } }
      else if (aim.it ? !aim.it.active : d < 90) { this.onward(); }
      else if (held) { this.until = Math.max(this.until, now + 60); attack = d < 330 && now % 45 < 3; if (now - this.bestAt > 900) this.set('look', 1); }
      else if (aim.kind === 'star' && ((d < 420 && up > 600 && p.grounded) || now - this.bestAt > 300)) this.set('want', rng.range(8, 26) * this.patience);
      else if (now - this.bestAt > 300) this.until = now;
      if (p.swimming) {
        // Down is where nobody looks first.
        if (up < -150 && this.wet > 240) crouch = true; else if (up > 0 || d > 400) jump = now % 20 < 4;
      } else if (up > STEP && up < 620 && !held && aim.kind !== 'sight') {
        // It is over their heads, and there is a button for that.
        if (now < leap.back) forward = to + Math.PI;
        else if (p.grounded) {
          if (d < 90 || (d < leap.from && now - this.bestAt > 60 && p.speed < 9)) {
            leap.tries++; leap.from = rng.range(150, 520); leap.hold = rng.int(9, 20); leap.back = now + rng.int(12, 30);
            if (leap.tries > 5 * this.patience) { if (aim.kind === 'star') this.set('want', rng.range(8, 26) * this.patience); else this.until = now; }
          } else if (d < leap.from && this.jumpFor <= 0 && !this.down.jump) this.jumpFor = leap.hold;
        }
      }
      // An edge, and what they want is not down there.
      if (p.grounded && !p.swimming && up > -120 && aim.kind !== 'sight' && this.jumpFor <= 0 && !this.down.jump && this.atEdge() && rng.next() < 0.6) this.jumpFor = rng.int(8, 18);
      // In the air they take the finger off when they are over it.
      if (!p.grounded && !p.swimming && aim.kind !== 'sight' && d < p.speed * 5 && up < 250) forward = d < p.speed * 2.5 ? to + Math.PI : null;
      this.slow = p.speed < 9 && p.grounded && now >= leap.back ? this.slow + 1 : 0;
      if (this.slow > 10) { this.slow = -12; this.jumpFor = 9; if (rng.next() < 0.4) this.keys = rng.int(-2, 2); }
      if (this.slow < 0) keys = this.keys;
      if (this.jumpFor <= 0 && rng.next() < 0.018) this.jumpFor = rng.int(2, 13);
      jump ||= this.jumpFor > 0;
    }
    if (this.mood === 'want' || this.mood === 'fool') {
      if (now >= this.tacticUntil) {
        this.tacticUntil = now + rng.int(25, 100);
        const all: Tactic[] = ['hop', 'mash', 'run up', 'punch', 'everything', 'circle'];
        this.tactic = rng.next() < this.crouchy ? (rng.next() < 0.5 ? 'crouch jump' : 'crouch mash') : all[rng.int(0, all.length - 1)]!;
        this.keys = rng.int(-3, 4);
      }
      // Half way through that somebody notices the coin next to it, and what it is lying on.
      if (this.mood === 'want' && now % 45 === 0 && rng.next() < 0.3) { const s = this.spot(); if (s?.aim.kind === 'coin') { this.after(s.aim); return this.next(); } }
      const at = this.mood === 'want' && this.aim ? this.target : this.cam, t = this.tacticUntil - now, m = this.masher.take(now).held;
      if (this.mood === 'want') this.cam = wrapAngle(this.cam + clamp(turnTo(this.cam, at), -0.1, 0.1));
      switch (this.tactic) {
        case 'hop': forward = at; jump = now % 34 < 12; break;
        case 'mash': forward = at; jump = m; break;
        case 'run up': forward = t > 40 ? at + Math.PI : at; jump = t < 22; break;
        case 'crouch jump': forward = t > 30 ? at : null; crouch = t < 30; jump = t < 26 && t > 8; break;
        case 'crouch mash': keys = this.keys; crouch = true; jump = m; break;
        case 'punch': forward = at; attack = m; jump = now % 40 < 10; break;
        case 'everything': keys = this.keys; jump = m; crouch = now % 11 < 5; attack = now % 7 < 3; break;
        case 'circle': keys = Math.floor(now / 9) % 8; jump = m; break;
      }
    }
    if (this.jumpFor > 0) this.jumpFor--;
    // Somebody at the door, about every five minutes. The first thing after it is whatever they were doing.
    if (rng.next() < 1 / 9000) resumed = true;
    const f: InputFrame = { ...NO_INPUT, camYaw: this.cam, resumed, jump, crouch, attack };
    if (keys !== null || forward !== null) {
      const k = keys ?? Math.round(turnTo(this.cam, forward!) / EIGHTH), yaw = this.cam + k * EIGHTH;
      f.moveX = Math.sin(yaw); f.moveZ = Math.cos(yaw);
    }
    for (const b of ['jump', 'crouch', 'attack'] as const) { f[`${b}Pressed`] = f[b] && (!this.down[b] || resumed); this.down[b] = f[b]; }
    return f;
  }
}

function main(): void {
  const [players = 10, minutes = 20, first = 1] = process.argv.slice(2).map(Number), level = buildLevel(), began = performance.now();
  const area = (p: Vec3): string => level.regions.find(r => p.x >= r.min.x && p.x <= r.max.x && p.y >= r.min.y && p.y <= r.max.y && p.z >= r.min.z && p.z <= r.max.z)?.id ?? 'outside';
  interface Fired { who: Set<number>; times: number; soonest: number[]; power: number; where: Map<string, number> }
  const glitches = new Map<GlitchId, Fired>(), stars = new Map<string, number[]>(), when: { t: number; id: string }[][] = [], stuck = new Map<string, number>(), falls = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n = 1): void => { m.set(k, (m.get(k) ?? 0) + n); };
  for (let n = 0; n < players; n++) {
    const sim = new Sim(level, { seed: first + n }), who = new Newcomer(sim, first + n), own = new Map<GlitchId, number>(), mine: { t: number; id: string }[] = [];
    when.push(mine);
    let still = { ...sim.player.pos }, since = 0, last = { ...still };
    while (sim.tick < minutes * 1800) {
      const f = who.next();
      for (const e of sim.step(f)) {
        if (e.type === 'glitch') {
          let g = glitches.get(e.id);
          if (!g) glitches.set(e.id, g = { who: new Set(), times: 0, soonest: [], power: 0, where: new Map() });
          if (!own.has(e.id)) { own.set(e.id, sim.tick); g.soonest.push(sim.tick); g.who.add(n); }
          g.times++; g.power = Math.max(g.power, e.power);
          bump(g.where, `${area(e.pos)} ${Math.round(e.pos.x / 500) * 500},${Math.round(e.pos.z / 500) * 500}`);
        } else if (e.type === 'star') { stars.set(e.starId, [...(stars.get(e.starId) ?? []), sim.tick]); mine.push({ t: sim.tick / 1800, id: e.starId }); }
        else if (e.type === 'respawn') bump(falls, `${e.reason} at ${Math.round(last.x / 500) * 500},${Math.round(last.z / 500) * 500}`);
      }
      last = { ...sim.player.pos };
      // Trying to go somewhere, and not getting anywhere.
      if (Math.hypot(f.moveX, f.moveZ) < 0.1 || Math.hypot(last.x - still.x, last.y - still.y, last.z - still.z) > 260) { still = { ...last }; since = 0; } else if (++since === 240) bump(stuck, `${Math.round(last.x / 100) * 100}, ${Math.round(last.y)}, ${Math.round(last.z / 100) * 100}`);
    }
    console.log(`player ${first + n}: ${sim.starCount} stars (${mine.map(m => `${m.id} ${m.t.toFixed(1)}`).join(', ')}), ${sim.coins} coins, ${own.size} glitches: ${[...own].sort((a, b) => a[1] - b[1]).map(([id, t]) => `${id} ${(t / 1800).toFixed(1)}`).join(', ')} [${((performance.now() - began) / 1000).toFixed(0)} s]`);
  }
  const top = (m: Map<string, number>, n: number): string => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} (${v})`).join('; ');
  console.log('\nglitch: players, minutes to the first for each of them, events, strongest, where');
  for (const [id, g] of [...glitches].sort((a, b) => b[1].who.size - a[1].who.size)) console.log(`${id}: ${g.who.size}/${players}, ${g.soonest.map(t => (t / 1800).toFixed(1)).sort((a, b) => Number(a) - Number(b)).join(' ')}, x${g.times}, ${g.power.toFixed(1)}, ${top(g.where, 4)}`);
  console.log(`\nnever: ${(['blj', 'tunnel', 'parallel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'poundStorage', 'airSwim', 'propFly', 'cloneCrate', 'pauseBuffer', 'cornerPop', 'slopeInvert', 'ragdollCancel', 'tposeGlide', 'airStrafe', 'bhop', 'surfBoost', 'npcStorage', 'overflow'] as const).filter(id => !glitches.has(id)).join(', ')}`);
  const middle = (n: number[]): number => n.sort((x, y) => x - y)[n.length >> 1]!, by = (m: number, honest: boolean): number => middle(when.map(w => w.filter(s => s.t <= m && (!honest || s.id in HONEST)).length));
  for (const m of [5, 10, 20]) if (m <= minutes) console.log(`after ${m} minutes: ${by(m, false)} stars, ${by(m, true)} of them honest (the one in the middle of ${players})`);
  console.log(`stars: ${[...stars].sort((a, b) => b[1].length - a[1].length).map(([id, t]) => `${id} ${t.length} (from ${(Math.min(...t) / 1800).toFixed(1)})`).join(', ')}`);
  console.log(`stuck for 8 s: ${top(stuck, 25)}`);
  console.log(`respawned: ${top(falls, 15)}`);
}
if (process.argv[1] === import.meta.filename) main();
