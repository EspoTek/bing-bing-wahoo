/** What events and glitches do to him: laid over whatever the current action is performing. */
import { UNIT, wrapPU, type GlitchId, type PlayerView, type SimEvent } from '../../contracts.ts';
import { clamp, smooth, turnTo } from '../../math.ts';
import { between, chance, pick, type Expression, type PuffPart, type Puppet } from '../kit/index.ts';
import { FOOTING, shudder, type Act } from './act.ts';
import { legs } from './actions.ts';
import { LAPSES, type Lapse } from './fidgets.ts';
import { P } from './poses.ts';

/** From top to bottom: how far down him each part is, 0..1. For things that go through him from one end to the other. */
const DOWN_HIM: readonly (readonly [number, PuffPart])[] = [[0, 'head'], [0.18, 'neck'], [0.32, 'chest'], [0.45, 'torso'], [0.52, 'belly'], [0.68, 'bum'], [0.85, 'legL'], [0.85, 'legR'], [1, 'footL'], [1, 'footR']];
/** A number got too big: which part of him gets it, in this order, and how big it makes them. Seconds: from one to the next, holding all of it, and what is left to think about it. */
const TOO_MUCH: readonly (readonly [PuffPart, number])[] = [['footL', 2.7], ['footR', 2.7], ['bum', 2.7], ['belly', 2.2], ['handL', 3], ['handR', 3], ['ears', 2.1], ['nose', 2.8], ['head', 1.75]];
const EACH = 0.13, FULL = 0.4, AFTER = 1.1;
const BURSTS = TOO_MUCH.length * EACH + FULL;

export class Reactions {
  /** Shiver of the whole body, metres; decays. */
  private shiver = 0;
  /** Turned round by a sign flip, radians; unwinds. */
  private twist = 0;
  private twistSpeed = 0;
  /** The same for his head, which hears of it later, and for how long it has not yet. */
  private head = 0;
  private headSpeed = 0;
  private unaware = 0;
  private flipping = false;
  private presenting = false;
  /** What is being performed on account of which glitch, and since when. */
  private readonly acts = new Map<GlitchId, number>();
  /** 0..1: how nearly two walls have him, and how the physics turned him on the last tick. */
  private squeeze = 0;
  private lastTurn = 0;
  private lastTick = -1;
  private stored = 0;
  /** Longer along the way he is going, on top of what speed does; for the moment of a dive. */
  stretch = 0;
  /** Seconds until he looks round at the camera while running, and how long he has been doing it. */
  private nextGlance = between(1.6, 3);
  private glancing = 0;
  private glanceFace: Expression = 'smug';
  private lapse: Lapse | null = null;
  private lapseFor = 0;
  private nextLapse = between(12, 25);
  private asideDir = 1;

  constructor(private readonly p: Puppet) {}

  // ---------------------------------------------------------------- events

  onEvent(e: SimEvent, a: Act): void {
    const { p } = this;
    switch (e.type) {
      // His feet are the last to leave.
      case 'jump':
        // One more backwards long jump: down on the seat, and up again off it.
        if (e.action === 'longJump' && a.v.forwardVel < 0) { p.bump(-7); p.cue(); break; }
        p.bump(3 + clamp(e.speed / 60, 0, 5)); p.inflate('legLongL', 1.9, 0.07); p.inflate('legLongR', 1.9, 0.07); p.cue(); break;
      case 'land': {
        const hit = Math.abs(e.impact);
        p.bump(-1.6 - clamp(hit * 0.085, 0, 9)); p.cue();
        // The head lands a little later than the rest.
        p.inflate('neckLong', 1 + clamp(hit / 45, 0.3, 1.6), 0.09); p.inflate('bum', 1 + clamp(hit / 90, 0.2, 0.9), 0.08);
        if (hit > 55) { p.face.flash('pain', 0.3); p.shake(0.3); }
        break;
      }
      case 'step': p.bump(-0.55); break;
      case 'bonk': p.bump(-5); p.cue(); p.face.flash('pain', 0.45); p.inflate('head', 0.7, 0.12); this.shiver = 0.06; break;
      case 'punch': p.bump(1.4); p.cue(); break;
      case 'pound': p.bump(-9); p.cue(); this.shiver = 0.05; break;
      case 'dive': p.bump(3); p.cue(); this.stretch = 0.55; break;
      case 'ledge': p.bump(5); p.cue(); break;
      case 'splash': p.face.flash(e.entering ? 'stuffed' : 'ooh', 0.35); p.bump(e.entering ? -3 : 3); break;
      case 'bounce': p.bump(8); p.inflate('belly', 1.7, 0.18); p.face.flash('ooh', 0.4); break;
      case 'grab': p.bump(-1.5); p.inflate('handL', 1.4, 0.15); p.inflate('handR', 1.4, 0.15); break;
      case 'throw': p.bump(2.5); p.inflate('armLongL', 1.6, 0.12); p.inflate('armLongR', 1.6, 0.12); p.face.flash('rage', 0.3); break;
      // Going backwards he has a face for the occasion already.
      case 'coin': if (!a.back) p.face.flash('hunger', 0.4); break;
      case 'star': p.face.flash('joy', 0.4); break;
      case 'allStars': p.face.flash('enlightenment', 6); break;
      case 'npc':
        if (e.what === 'shove' || e.what === 'steal') p.face.flash('betrayal', 1.1);
        if (e.id === a.v.holderId && (e.what === 'spit' || e.what === 'launch' || e.what === 'scream')) p.face.flash('scream', 0.8);
        break;
      case 'universe': p.face.flash('ooh', 0.7); p.bump(5); break;
      case 'glitch': {
        const { hit, act } = GLITCHES[e.id];
        p.bump(hit.bump ?? 0); this.shiver = Math.max(this.shiver, hit.shiver ?? 0);
        for (const [part, size, seconds] of hit.puffs ?? []) p.inflate(part, size, seconds);
        if (hit.face) p.face.flash(...hit.face);
        hit.also?.(this, a, e.pos);
        if (act) this.acts.set(e.id, a.now);
        p.cue();
        break;
      }
      case 'crateBreak': case 'respawn': break;
    }
  }

  /** All of a sudden he faces the other way. The hips know. */
  turnRound(): void { this.twist = this.head = chance(0.5) ? Math.PI : -Math.PI; this.twistSpeed = this.headSpeed = 0; this.unaware = 0.17; this.flipping = true; }

  // ---------------------------------------------------------------- pose clock

  overlay(a: Act): void {
    const { p } = this, { s, v } = a, on = v.glitches, airborne = !v.grounded && !v.inWater && v.holderId === null;
    this.fill(a);
    if (v.heldId !== null) this.carry(a);
    if (a.now < a.footingUntil && airborne) this.footing(a);
    if (on.has('airStrafe') && airborne && !a.back) {
      // Banking, like anything with wings.
      s.layer(P.glider); s.spinAbout(0, 0, 1, clamp(a.turning * -16, -52, 52)); s.pivot = 0.75; s.fps = 15;
      s.turn('head', 0, clamp(a.turning * 12, -50, 50), 0); p.puff('handL', 1.3); p.puff('handR', 1.3);
      p.face.mix('smug', 0.6);
    } else if (on.has('bhop') && airborne && !a.back && v.vel.y > -40) {
      s.layer(P.bunny); s.fps = 15; p.puff('ears', 1.9); p.puff('nose', 1 + 0.12 * Math.sin(a.now * 40));
      p.face.mix('ooh', 0.35); p.face.add({ teethTop: 1.4, upper: 0.09, googly: -0.2 });
    }
    if (on.has('slopeInvert') && !a.back) {
      // Up the hill on his seat, feet first, against everything he has ever been told.
      for (const side of ['L', 'R'] as const) {
        const w = a.now * 15 + (side === 'R' ? 2 : 0);
        s.leg(side, [0.35, 0.3 + 0.12 * Math.sin(w), 1], [0.1, 0.28 + 0.16 * Math.sin(w), 1], [-50, 16, 0]).stretch(`leg${side}`, 1.5).stretch(`shin${side}`, 1.6);
        s.arm(side, [0.75, -0.55, -0.9], [0.35, -0.7, -1], [0, -50, 0]).stretch(`arm${side}`, 1.5).stretch(`fore${side}`, 1.6).hold(side, -0.2);
      }
      p.puff('footL', 1.5); p.puff('footR', 1.5); p.puff('bum', 1.4);
      a.lookBack(); p.face.express('confusion', 1.2);
    }
    if (this.squeeze > 0.1) this.pressed(a, this.squeeze);

    for (const [id, since] of this.acts) {
      const { act } = GLITCHES[id], t = a.now - since;
      if (!act || t > act.seconds) this.acts.delete(id); else act.run(a, t);
    }

    s.jitter *= 1 + clamp(v.chaos, 0, 10) * 0.06;
    this.lapses(a);
    this.glance(a);
  }

  /** Just unpaused, in mid-air, and there is a floor. He does not see one. */
  private footing(a: Act): void {
    const { s } = a, { p } = this, t = FOOTING - (a.footingUntil - a.now);
    s.spin.identity(); s.take(t < 0.3 ? P.foothold : P.shrug); s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 0;
    p.puff('footL', 1.5); p.puff('footR', 1.5);
    if (t < 0.16) p.face.express('ooh').add({ gazeLY: -0.7, gazeRY: -0.7, gazeLX: -0.1, googly: -0.6 });
    else if (t < 0.3) { a.stare(); s.headTurn = 0.9; s.neckLimit = 165; p.face.express('seriousness').add({ eyeL: 0.3, eyeR: 0.3, lidL: 0.4, lidR: 0.4 }); }
    else { a.stare(); s.headTurn = 0.9; s.neckLimit = 165; p.face.express('smug').add({ browL: 0.06, browR: 0.09, bend: -0.5 }); }
  }

  /** Two walls, one man: out of the bottom of him and into the top, like a spot. `k` 0..1. */
  private pressed(a: Act, k: number): void {
    const { p } = this, { s } = a, throb = 1 + 0.06 * k * Math.sin(a.now * (14 + 26 * k));
    s.layer(P.plank, 0.4 + 0.6 * k); s.root.set(0, 0.1 * k, 0); s.plant = 0; s.fps = 24; s.jitter = 1 + 4 * k;
    for (const part of ['torso', 'belly', 'bum'] as const) p.puff(part, 1 - 0.42 * k);
    p.puff('legLongL', 1 + 0.35 * k); p.puff('legLongR', 1 + 0.35 * k); p.puff('armL', 1 - 0.3 * k); p.puff('armR', 1 - 0.3 * k);
    p.puff('chest', 1 + 0.12 * k); p.puff('neck', 1 + 0.6 * k); p.puff('head', (1 + 0.75 * k) * throb); p.puff('nose', 1 + 0.6 * k);
    p.face.express('strain', 0.5 + 0.6 * k).mix('stuffed', k * 0.75).add({ red: 0.7 * k, popL: 0.05 * k, popR: 0.07 * k, eyeL: 0.35 * k, eyeR: 0.25 * k, cranium: 0.2 * k });
    if (k > 0.45) { a.stare(); s.headTurn = 1; s.neckLimit = 178; }
  }

  /** Stored speed is kept in the stomach, then wherever there is room. */
  private fill(a: Act): void {
    const { p } = this, stored = Math.max(a.v.storedSpeed, 0), full = clamp(Math.log2(1 + stored / 45), 0, 4);
    if (stored < this.stored * 0.6 && this.stored > 40) { p.bump(9); this.shiver = 0.04; p.face.flash('ooh', 0.35); p.inflate('legLongL', 2.2, 0.12); p.inflate('legLongR', 2.2, 0.12); }
    this.stored = stored;
    if (full < 0.05) return;
    // First a paunch, then a ball with a man round it: the arms and legs get shorter, the head goes down into it, and it sways on its feet.
    const tight = clamp((full - 0.6) / 2.2, 0, 1), wobble = 1 + 0.03 * Math.sin(a.now * 19) * full;
    p.puff('belly', (1 + 0.5 * full) * wobble); p.puff('torso', 1 + 0.3 * full); p.puff('bum', 1 + 0.42 * full); p.puff('head', 1 + 0.1 * full); p.puff('neckLong', 1 - 0.7 * tight);
    for (const part of ['armL', 'armR', 'legL', 'legR'] as const) p.puff(part, 1 + 0.5 * full);
    for (const part of ['armLongL', 'armLongR', 'legLongL', 'legLongR'] as const) p.puff(part, 1 - 0.4 * tight);
    for (const part of ['handL', 'handR', 'footL', 'footR'] as const) p.puff(part, 1 + 0.22 * full);
    a.s.layer(P.star, clamp(full / 2.2, 0, 0.85) * 0.8);
    if (a.v.grounded && tight > 0) a.s.spinAbout(0, 0, 1, Math.sin(a.now * 3.1) * 9 * tight);
    p.face.mix('stuffed', clamp(0.4 + full * 0.35, 0, 1)); p.face.add({ cheekL: 0.13 * full, cheekR: 0.13 * full, eyeL: 0.25 * tight, eyeR: 0.35 * tight, popL: 0.05 * tight, popR: 0.07 * tight, red: 0.4 * tight });
    a.s.jitter += full * 0.8;
  }

  /** Running along, he looks round to see whether you are still there. Only the head: the body goes on showing where he is going. */
  private glance(a: Act): void {
    const { v, s } = a, { x, z } = this.p.object.position, eye = this.p.seenFrom;
    const behind = Math.sin(v.yaw) * (x - eye.x) + Math.cos(v.yaw) * (z - eye.z) > 0.6 * Math.hypot(x - eye.x, z - eye.z);
    if (v.action !== 'walk' || a.back || a.speed < 20 || !behind || v.heldId !== null || this.lapse) { this.glancing = 0; return; }
    if (this.glancing === 0) {
      this.nextGlance -= a.dt;
      if (this.nextGlance > 0) return;
      a.dice = Math.random();
      this.glanceFace = pick(a.speed > 100 ? (['scream', 'seriousness', 'manic', 'slasher'] as const) : (['smug', 'joy', 'seriousness', 'seriousness', 'ooh', 'hunger'] as const));
    }
    this.glancing += a.dt;
    if (this.glancing > 0.85) { this.glancing = 0; this.nextGlance = between(3, 8); return; }
    a.lookBack(); s.turn('neck', -6).turn('head', 6);
    this.p.puff('neckLong', 1.5); this.p.puff('head', 1.12);
    this.p.face.express(this.glanceFace);
  }

  /** A crate is 1.1 m each way. In his arms its bottom is 62 cm up and its middle 62 cm in front of him; being ridden, it is under his feet. */
  private carry(a: Act): void {
    const { p } = this, { s, v } = a;
    if (v.action === 'tpose' || v.action === 'ragdoll') return;
    const crate = a.frame.sim.entities.find(e => e.id === v.heldId);
    if (!crate) throw new Error(`The hero holds entity ${v.heldId}, which does not exist`);
    s.spin.identity();
    const tired = crate.data.tired!;
    if (crate.state !== 'ridden') {
      // Right round it: elbows at the near corners, palms on the sides, fingers round the far ones.
      s.layer(P.carry); p.lookAt = null;
      // Too much of a load for strides.
      if (v.action === 'walk') { s.root.set(0, 0, 0); legs(a, a.phase * 1.6, 0.4, 0.5); }
      for (const side of ['L', 'R'] as const) a.grip(side, [0.66, 0.98, -0.02], [0.63, 1.0, 1.22], [-85, 88, 0]);
      p.puff('handL', 1.25); p.puff('handR', 1.25); p.puff('armL', 0.85); p.puff('armR', 0.85);
      p.face.mix('strain', 0.35); p.face.add({ cheekL: 0.2, mouthX: 0.15 });
      return;
    }
    s.plant = 0; s.jitter = 0; s.stiffness = 1; s.damping = 0;
    p.puff('handL', 1.4);
    if (tired >= 1 && v.vel.y <= 0) {
      // Nothing more to be done. The captain stays on board.
      s.take(P.attention); s.plant = 0; s.fps = 12;
      a.grip('L', [0.62, 0.3, 0], [0.64, -1.02, 0], [0, 85, 0]).grip('R', [0.7, 1.0, 0.1], [0.42, 1.2, 0.16], [-60, 0, 0]);
      p.puff('armL', 0.7); p.face.express('seriousness');
      if (a.now % 3.4 > 1.7) a.lookBack();
      return;
    }
    // He holds it up by its bottom edges, with himself on top. It works as long as nobody thinks about it.
    const heave = (a.now * (1.5 + tired)) % 1, up = heave < 0.35 ? 1 : 0;
    s.take(P.haul); s.plant = 0; s.fps = 12; s.root.set(0, -0.13 - 0.08 * up, 0);
    if (tired > 0) { s.fps = 24; s.jitter = 1 + tired * 5; s.root.x = shudder(0.03 * tired); }
    for (const side of ['L', 'R'] as const) a.grip(side, [0.64, 0.08, 0.05], [0.64, -1.02, 0.05], [0, 85, 0]);
    p.puff('handR', 1.4); p.puff('armL', 0.75 + 0.25 * up); p.puff('armR', 0.75 + 0.25 * up); p.puff('bum', 1.2 + 0.25 * up); p.puff('head', 1 + 0.1 * up + 0.2 * tired);
    p.face.express(tired > 0 ? 'strain' : up ? 'strain' : 'smug', 1 + tired * 0.5);
    if (tired > 0) p.face.add({ red: 0.6 * tired, popL: 0.08 * tired, popR: 0.06 * tired });
  }

  /** Something small goes wrong, seldom. */
  private lapses(a: Act): void {
    const quiet = ['tpose', 'ragdoll', 'respawn', 'starDance', 'swallowed', 'grabbed', 'bonk'].includes(a.v.action);
    if (this.lapse) {
      this.lapseFor += a.dt;
      if (quiet || this.lapseFor > this.lapse.seconds) { this.lapse = null; this.nextLapse = between(14, 42) / (1 + clamp(a.v.chaos, 0, 8) * 0.6); return; }
      this.lapse.run(a, this.lapseFor);
      return;
    }
    if (quiet) return;
    this.nextLapse -= a.dt;
    if (this.nextLapse < 0) this.slip(pick(LAPSES).name);
  }
  /** Start a lapse by name. */
  slip(name: string): void {
    const l = LAPSES.find(x => x.name === name);
    if (!l) throw new Error(`Reactions: no lapse "${name}"`);
    this.lapse = l; this.lapseFor = 0; this.asideDir = chance(0.5) ? 1 : -1;
  }

  // ---------------------------------------------------------------- frame clock

  /** `facing`: an angle off the physics yaw that he wants to stand at (0 = none), or null to be back on it at once. */
  frame(dt: number, facing: number | null, v: PlayerView): void {
    const { p } = this;
    // Control comes first: the moment he is asked to move, he faces where he goes.
    if (facing === null && this.presenting) this.twist = this.twistSpeed = 0;
    this.presenting = facing !== null && (this.presenting || facing !== 0);
    const goal = facing ?? 0;
    const steps = Math.max(1, Math.ceil(dt / 0.017)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.twistSpeed += (turnTo(this.twist, goal) * 300 - this.twistSpeed * 18) * h; this.twist += this.twistSpeed * h;
      if (!this.flipping) continue;
      if ((this.unaware -= h) > 0) continue;
      this.headSpeed += (-this.head * 260 - this.headSpeed * 11) * h; this.head += this.headSpeed * h;
    }
    if (this.flipping && this.unaware < 0 && Math.abs(this.head) + Math.abs(this.headSpeed) * 0.05 < 0.03) this.flipping = false;
    p.twist = this.twist; p.wring = this.flipping ? clamp(this.head - this.twist, -3.4, 3.4) : 0;
    this.rattled(v);
    this.stretch *= Math.exp(-dt * 9);
    this.shiver = this.shiver < 0.001 ? 0 : this.shiver * Math.exp(-dt * 7);
    p.nudge.set(shudder(this.shiver), shudder(this.shiver * 0.5), shudder(this.shiver));
    if (this.lapse?.name === 'aside') {
      // 30 cm to the side, a moment's thought, and back.
      const t = this.lapseFor / this.lapse.seconds;
      p.nudge.x += this.asideDir * 0.3 * (t < 0.15 ? t / 0.15 : t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.15));
    }
  }

  /** Leaning into a corner, he is turned one way and the other from tick to tick: nothing else does that to him. The longer it goes on, the more of him is in his head. */
  private rattled(v: PlayerView): void {
    if (v.actionTicks === this.lastTick) return;
    this.lastTick = v.actionTicks;
    const turn = turnTo(v.prevYaw, v.yaw), shaken = v.wallNormal !== null && turn * this.lastTurn < 0 && Math.abs(turn) > 0.002;
    this.lastTurn = turn;
    this.squeeze = clamp(this.squeeze + (shaken ? 1 / 38 : -1 / 8), 0, 1);
  }
}

/** What a glitch does to him: at the moment it happens, and for a few seconds after it (on the pose clock, over whatever the action performs). Big, short, and never explained. */
interface Trick {
  hit: { /** The squash spring: - squashes, + stretches. */ bump?: number; /** Metres. */ shiver?: number; puffs?: readonly (readonly [PuffPart, number, number])[]; face?: [Expression, number]; also?(r: Reactions, a: Act, at: { x: number; y: number; z: number }): void };
  act?: { seconds: number; run(a: Act, t: number): void };
}

/** Out of a hole much too small for him, like toothpaste: thin where he is still in it, and a bulge that travels down him to the other end. `k` 0..1. */
function toothpaste(a: Act, k: number): void {
  const at = -0.15 + 1.35 * k;
  for (const [down, part] of DOWN_HIM) {
    const y = a.back ? 1 - down : down, bulge = Math.exp(-(((y - at) / 0.16) ** 2));
    a.p.puff(part, (y > at ? 0.62 : 1) + (part === 'head' ? 0.5 : 1.1) * bulge);
  }
  const thin = 1 - k;
  for (const side of ['L', 'R'] as const) { a.p.puff(`legLong${side}`, 1 + 0.9 * thin); a.p.puff(`armLong${side}`, 1 + 0.6 * thin); }
  a.p.puff('neckLong', 1 + 1.4 * thin);
}

const GLITCHES: Record<GlitchId, Trick> = {
  // Every hop has its own: see `backwards` in actions.ts, and 'jump' above.
  blj: { hit: { shiver: 0.02 } },
  tunnel: {
    hit: { bump: 2, also(r, a, at) { r.stretch = 0.9; a.wallWas.set(wrapPU(at.x) * UNIT, at.y * UNIT + 0.9, wrapPU(at.z) * UNIT); } },
    act: {
      seconds: 1.6, run(a, t) {
        if (a.v.action === 'tpose') return;
        if (t < 0.36) { toothpaste(a, t / 0.36); a.p.face.express('strain', 1.2); return; }
        if (t < 0.5) { a.p.puff('bum', 2.1); a.p.puff('belly', 1.5); }
        // He would like another look at that wall.
        a.p.lookAt = a.wallWas; a.s.headTurn = 1; a.s.neckLimit = 178; a.p.puff('neckLong', 1.7);
        a.p.face.express(t < 1.1 ? 'confusion' : 'seriousness', t < 1.1 ? 1.2 : 1);
      },
    },
  },
  parallel: {
    hit: { bump: 6, face: ['ooh', 0.6] },
    act: {
      seconds: 2.2, run(a, t) {
        // Everything is where it was. That is the worrying part.
        if (t < 0.6 || a.speed > 150) return;
        const side = Math.floor((t - 0.6) / 0.4) % 2 ? 1 : -1;
        a.s.turn('neck', 0, 25 * side, 0).turn('head', 0, 45 * side, 0); a.p.puff('neckLong', 1.5); a.p.face.express(t < 1.8 ? 'confusion' : 'seriousness');
      },
    },
  },
  // The top of him is upstairs already. The feet are sent for.
  upwarp: { hit: { bump: 7, puffs: [['legLongL', 3.4, 0.11], ['legLongR', 3.4, 0.11], ['neckLong', 1.8, 0.15]], face: ['ooh', 0.35] } },
  ledgeMagnet: { hit: { bump: 5, also(_r, a) { a.yankedAt = a.now; } } },
  firstie: {
    hit: { bump: -5 },
    act: {
      seconds: 0.55, run(a, t) {
        if (a.v.action !== 'wallKick') return;
        const { s, p } = a;
        s.spin.identity(); s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 0;
        if (t < 0.12) { s.take(P.firstie); p.puff('bum', 1.6); p.face.express('manic', 1.1); return; }
        const k = clamp((t - 0.12) / 0.43, 0, 1);
        s.take(P.dart); p.puff('legLongL', 1.9 - 0.9 * k); p.puff('legLongR', 1.9 - 0.9 * k); p.puff('footL', 1.8); p.puff('footR', 1.8);
        a.lookBack(); p.face.express('manic', 1.1);
      },
    },
  },
  signFlip: {
    hit: { bump: 5, also(r) { r.turnRound(); } },
    act: {
      seconds: 0.62, run(a, t) {
        const { s, p } = a;
        if (t < 0.2) { s.spin.identity(); s.take(P.whirl); s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 0; s.pivot = 0.6; p.puff('handL', 1.5); p.puff('handR', 1.5); }
        p.lookAt = null; p.puff('neck', 0.75); p.puff('neckLong', 1.9 - t);
        p.face.express(t < 0.24 ? 'manic' : 'ooh', 1.1).add(t < 0.24 ? {} : { mouthX: 0.3, cheekL: 0.3, googly: 0.4 });
      },
    },
  },
  poundStorage: { hit: { bump: -5, puffs: [['belly', 1.5, 0.14], ['bum', 1.4, 0.14]], face: ['stuffed', 0.3] } },
  airSwim: { hit: { bump: 3, face: ['smug', 0.8] } },
  propFly: { hit: { bump: 3 } },
  cloneCrate: {
    hit: { bump: 3, puffs: [['neckLong', 2, 0.2]] },
    act: {
      seconds: 1, run(a, t) {
        // One. And... one.
        const look = Math.floor(t / 0.14) % 2 ? 1 : -1, sure = t > 0.72;
        a.s.turn('neck', 8, sure ? 0 : 16 * look, 0).turn('head', 6, sure ? 0 : 26 * look, sure ? 14 : 0); a.s.jitter = 0;
        a.p.face.express(sure ? 'hunger' : 'ooh', 1.1).add(sure ? {} : { gazeLX: 0.4 * look, gazeRX: 0.4 * look, eyeL: 0.3, eyeR: 0.3, googly: -0.6 });
      },
    },
  },
  // What he pushes himself off from is not there. It gives a little.
  pauseBuffer: { hit: { bump: 6, puffs: [['legLongL', 2.6, 0.13], ['legLongR', 2.6, 0.13], ['footL', 1.7, 0.2], ['footR', 1.7, 0.2]], face: ['smug', 0.45] } },
  cornerPop: { hit: { bump: 14, puffs: [['neckLong', 3, 0.25], ['head', 0.6, 0.1]], face: ['scream', 0.8] } },
  slopeInvert: { hit: { bump: 2 } },
  ragdollCancel: {
    hit: { bump: 9, also(_r, a) { a.p.stiffen(); } },
    act: {
      seconds: 0.65, run(a) {
        // Present and correct.
        const { s, p } = a;
        s.spin.identity(); s.take(P.parade); s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 0; s.limp = 0; s.headTurn = 0; p.lookAt = null;
        p.puff('chest', 1.45); p.puff('belly', 0.8); p.puff('handR', 1.6); p.face.express('seriousness').add({ chin: 0.25, browTilt: 0.3 });
      },
    },
  },
  tposeGlide: { hit: { face: ['seriousness', 0.5] } },
  airStrafe: { hit: { bump: 2 } },
  bhop: { hit: { bump: 4, puffs: [['ears', 1.5, 0.12]] } },
  surfBoost: {
    hit: { bump: 6 },
    act: {
      seconds: 1.1, run(a, t) {
        if (a.v.grounded || a.v.action !== 'freefall') return;
        const { s, p } = a;
        s.spin.identity(); s.take(P.hangTen); s.plant = 0; s.fps = 15; s.jitter = 0; s.stiffness = 0.95; s.damping = 0.15; s.headTurn = 0; p.lookAt = null;
        s.spinAbout(0, 0, 1, Math.sin(t * 9) * 12); p.puff('handL', 1.6); p.puff('handR', 1.6); p.puff('footL', 1.5); p.puff('footR', 1.5);
        a.lookBack(); p.face.express('joy', 1.2);
      },
    },
  },
  npcStorage: { hit: { bump: 5, shiver: 0.03 } },
  overflow: {
    hit: { bump: 3 },
    act: {
      seconds: BURSTS + AFTER, run(a, t) {
        const { s, p } = a;
        if (t >= BURSTS) {
          // Plop.
          if (t - a.dt < BURSTS) { p.bump(-11); p.face.flash('ooh', 0.12); }
          s.jitter = 0; p.face.express('seriousness'); return;
        }
        // It goes round looking for room: one part after another, and none of them gives it back.
        const n = t / EACH, full = clamp(n / TOO_MUCH.length, 0, 1);
        if (Math.floor(n) !== Math.floor((t - a.dt) / EACH) && n < TOO_MUCH.length) p.bump(3);
        s.layer(P.star, 0.3 + 0.6 * full); s.fps = 24; s.jitter = 1 + 3 * full;
        TOO_MUCH.forEach(([part, size], i) => p.puff(part, 1 + (size - 1) * smooth(n - i)));
        a.stare(); s.headTurn = 1; s.neckLimit = 178;
        p.face.express('ooh', 1.1).mix('stuffed', full).add({ eyeL: 0.4 * full, eyeR: 0.5 * full, browL: 0.05, browR: 0.05 });
      },
    },
  },
};
