/**
 * A pretend person at the controls, for routes. Looks at the sim, moves the stick, presses buttons; never touches the sim itself.
 *
 *   const recipe = function* (p: Pilot): Plan {
 *     yield* p.wake();
 *     yield* p.path([[330, 2100], [60, 900]]);
 *     yield* p.tries(3, function* () { yield* p.jump({ x: 100, y: 700, z: 0 }, { from: [60, 900], kind: 'double' }); });
 *   };
 *
 * Every primitive is a generator that yields one InputFrame per tick, so they compose with `yield*`. One that goes wrong throws a
 * `Fumble`; `tries` catches it and starts again, as a person would. What a person cannot do is ruled out in `frame` and in `Fingers`:
 *   - at most 10 presses a second per button, or the mouse wheel: jump on every tick for 6 ticks, then the finger goes back for 8;
 *   - the stick wanders a few degrees, all the time; `keyboard` allows only eight directions, relative to a camera that turns no faster
 *     than a mouse is moved;
 *   - surprises are answered after 4 to 7 ticks (`until`), things seen coming (an edge, a landing, a wall) a tick or so early or late (`coming`);
 *   - distances are misjudged by up to a tenth, differently every time.
 */
import type { InputFrame, Vec3 } from '../contracts.ts';
import { clamp, Rng, turnTo, wrapAngle, yawOf } from '../math.ts';
import { Star } from '../sim/entities/star.ts';
import type { Sim } from '../sim/index.ts';
import type { Player } from '../sim/player.ts';
import { Hands, type Doing } from '../sim/testkit.ts';
import * as T from '../sim/tuning.ts';
import type { Route } from './index.ts';

export type Plan<R = void> = Generator<InputFrame, R, void>;
/** Somewhere on the map. */
export type Spot = readonly [x: number, z: number] | { readonly x: number; readonly z: number };
export interface Want extends Omit<Doing, 'yaw' | 'camYaw'> {
  /** Where the stick points: a direction in radians, or a place to point at. */
  to?: Spot | number;
  /** Jump on the mouse wheel. */
  wheel?: boolean;
}
type Moment = Want | (() => Want);

/** Something did not come off. `tries` starts again. */
export class Fumble extends Error {}

export type JumpKind = 'jump' | 'tap' | 'double' | 'triple' | 'long' | 'sideflip' | 'backflip';
export interface JumpHow {
  kind?: JumpKind;
  /** Where the feet should leave the ground. Without it: right here, right now. */
  from?: Spot;
  /** How close to the target counts, sideways and in height. */
  near?: number;
  dy?: number;
  /** Ticks to hold the button; without it, all the way up. */
  hold?: number;
}

export interface Going {
  /** How close counts as there. */
  near?: number;
  /** Come to a stop there, instead of running on. */
  stop?: boolean;
  /** How far the stick is pushed. */
  push?: number;
  max?: number;
  /** Standing lower than this means having fallen off something: a `Fumble`. */
  low?: number;
}

const REACT = [4, 7] as const;
const WHEEL_BURST = 6, WHEEL_REST = 8;
/** Ticks between two presses of one finger. */
const FINGER_GAP = 3;
/** How long a tapped jump at a run stays up. */
const TAP_TICKS = 17;

export const xz = (s: Spot): { x: number; z: number } => ('x' in s ? s : { x: s[0], z: s[1] });

export class Pilot {
  readonly sim: Sim;
  readonly rng: Rng;
  /** Eight directions and nothing in between. */
  readonly keyboard: boolean;
  /** What went wrong so far, and was tried again. */
  readonly fumbles: string[] = [];
  private readonly hands: Hands;
  private readonly lastPress = { jump: -99, crouch: -99, attack: -99 };
  private wobble = 0;
  private cam: number;
  private wheelLeft = WHEEL_BURST;
  private wheelRest = 0;
  private wheelHeld = 0;

  constructor(sim: Sim, seed: number, keyboard = false) {
    this.sim = sim;
    this.rng = new Rng(seed * 7919 + 13);
    this.keyboard = keyboard;
    this.hands = new Hands(sim, seed);
    this.cam = sim.level.spawn.camYaw;
  }

  // ------------------------------------------------------------ eyes
  get me(): Player { return this.sim.player; }
  get pos(): Vec3 { return this.sim.player.pos; }
  get speed(): number { return this.sim.player.speed; }
  dist(to: Spot): number { const { x, z } = xz(to); return Math.hypot(x - this.pos.x, z - this.pos.z); }
  yawTo(to: Spot): number { const { x, z } = xz(to); return yawOf(x - this.pos.x, z - this.pos.z); }
  star(id: string): Vec3 {
    const s = this.sim.level.entities.find(e => e.kind === 'star' && e.id === id);
    if (!s) throw new Error(`No star called ${id}`);
    return s.pos;
  }
  /** The star itself, which may have been carried off. */
  starNow(id: string): Star {
    const s = this.sim.entities.find((e): e is Star => e instanceof Star && e.starId === id);
    if (!s) throw new Error(`No star called ${id}`);
    return s;
  }
  /** Floor at (x, z), looking down from `under`. */
  floor(x: number, z: number, under = 1e5): Vec3 {
    const f = this.sim.world.floorBelow(x, under, z);
    if (!f) throw new Error(`No floor at ${x}, ${z} under ${under}`);
    return { x, y: f.y, z };
  }
  has(id: string): boolean { return this.sim.collected.has(id); }
  /** The moving platform of this name nearest to `by`, as it is now. */
  platform(variant: string, by: Spot = this.pos): Vec3 {
    const { x, z } = xz(by), all = this.sim.entities.filter(e => e.kind === 'platform' && e.variant === variant);
    if (all.length === 0) throw new Error(`No platform called ${variant}`);
    return all.reduce((a, b) => (Math.hypot(b.pos.x - x, b.pos.z - z) < Math.hypot(a.pos.x - x, a.pos.z - z) ? b : a)).pos;
  }
  /** Ticks until the feet come down to height y, if nothing is in the way. */
  fallTime(y: number): number {
    const g = this.me.action === 'longJump' ? T.LONG_GRAVITY : this.me.action === 'tpose' ? T.GRAVITY / 8 : T.GRAVITY;
    const terminal = this.me.action === 'tpose' ? 22 : T.TERMINAL;
    let v = this.me.vel.y, h = this.pos.y, n = 0;
    while ((v > 0 || h > y) && n < 900) { h += v; v = Math.max(-terminal, v - g); n++; }
    return n;
  }
  fumble(why: string): never {
    const { x, y, z } = this.pos;
    throw new Fumble(`${why}, at ${Math.round(x)}, ${Math.round(y)}, ${Math.round(z)} (${this.me.action}), tick ${this.sim.tick}`);
  }

  // ------------------------------------------------------------ hands
  /** One tick of wanting this. Everything a hand gets wrong is in here. */
  frame(w: Want): InputFrame {
    const { to, wheel, ...doing } = w, now = this.sim.tick;
    let yaw = to === undefined ? undefined : typeof to === 'number' ? to : this.yawTo(to);
    this.wobble = this.wobble * 0.85 + this.rng.range(-1, 1) * 0.045;
    if (yaw !== undefined) {
      this.cam = wrapAngle(this.cam + clamp(turnTo(this.cam, yaw), -0.16, 0.16));
      yaw += this.wobble;
      if (this.keyboard) { yaw = this.cam + Math.round(turnTo(this.cam, yaw) / (Math.PI / 4)) * (Math.PI / 4); if (doing.push !== undefined) doing.push = doing.push < 0.35 ? 0 : 1; }
    }
    for (const b of ['jump', 'crouch', 'attack'] as const) if (doing[b] && now - this.lastPress[b] < FINGER_GAP && !this.sim.player.input[b]) doing[b] = false;
    const f = this.hands.frame({ ...doing, camYaw: this.cam, ...(yaw === undefined ? {} : { yaw }) });
    if (wheel) {
      if (this.wheelLeft > 0) { this.wheelLeft--; f.jump = f.jumpPressed = true; this.wheelHeld = 4; if (this.wheelLeft === 0) this.wheelRest = WHEEL_REST; }
      else if (--this.wheelRest <= 0) this.wheelLeft = WHEEL_BURST;
    } else if (this.wheelLeft < WHEEL_BURST && --this.wheelRest <= 0) this.wheelLeft = WHEEL_BURST;
    if (this.wheelHeld > 0) { this.wheelHeld--; f.jump = true; }
    for (const b of ['jump', 'crouch', 'attack'] as const) if (f[`${b}Pressed`]) this.lastPress[b] = now;
    return f;
  }
  /** Do this for some ticks. */
  *hold(ticks: number, w: Moment = {}): Plan {
    for (let i = 0; i < ticks; i++) yield this.frame(typeof w === 'function' ? w() : w);
  }
  /** Do this until something is seen to happen, and then for the moment it takes to react. False if it never does. */
  *until(seen: () => boolean, w: Moment = {}, max = 300): Plan<boolean> {
    for (let i = 0; i < max; i++) {
      if (seen()) { yield* this.hold(this.rng.int(...REACT), w); return true; }
      yield this.frame(typeof w === 'function' ? w() : w);
    }
    return false;
  }
  /** Do this until something that is seen coming is there. The judgement (in ticks, early or late) belongs in `when`. */
  *coming(when: () => boolean, w: Moment = {}, max = 300): Plan<boolean> {
    for (let i = 0; i < max; i++) { if (when()) return true; yield this.frame(typeof w === 'function' ? w() : w); }
    return false;
  }
  /** Press and let go. */
  *press(button: 'jump' | 'crouch' | 'attack', w: Want = {}, ticks = 2): Plan {
    // A finger that has only just pressed needs a moment.
    while (this.sim.tick - this.lastPress[button] < FINGER_GAP || this.me.input[button]) yield this.frame({ ...w, [button]: false });
    yield* this.hold(ticks, { ...w, [button]: true });
  }
  /** Again from the top when it goes wrong. */
  *tries<R>(n: number, attempt: (i: number) => Plan<R>): Plan<R> {
    for (let i = 0; ; i++) {
      try { return yield* attempt(i); } catch (e) {
        if (!(e instanceof Fumble) || i >= n - 1) throw e;
        this.fumbles.push(e.message);
        // Falls down, swears, gets up.
        yield* this.settle();
      }
    }
  }
  /** Hands off until the ground (or the water) has them. */
  *settle(): Plan {
    yield* this.hold(8);
    yield* this.coming(() => (this.me.grounded && !['bonk', 'ragdoll', 'getUp', 'respawn'].includes(this.me.action)) || this.me.inWater || this.me.action === 'ledgeHang', {}, 900);
    if (this.me.action === 'ledgeHang') { yield* this.press('crouch'); yield* this.settle(); }
  }

  // ------------------------------------------------------------ feet
  /** Out of the sky and on to the feet. */
  *wake(): Plan { yield* this.until(() => this.me.action !== 'respawn' && this.me.grounded, {}, 400); }

  /**
   * Run to a place. Runs on through it, unless told to `stop` there. Hops if something small is in the way.
   */
  *go(to: Spot, o: Going = {}): Plan {
    const { near = o.stop ? 60 : 130, stop = false, push = 1, max = 600, low = -Infinity } = o;
    let best = Infinity, since = 0, hops = 0;
    for (let i = 0; i < max; i++) {
      const d = this.dist(to), braking = this.speed * this.speed * 0.13 + this.speed;
      if (d < near && (!stop || this.speed < 6)) return;
      if (this.me.grounded && this.pos.y < low) this.fumble('Fell off');
      if (this.me.swimming) {
        // In the water to the shore; in mid-air first down out of it.
        const wet = this.sim.world.waterAt(this.pos.x, this.pos.y, this.pos.z) !== null;
        yield this.frame(wet ? { to, jump: this.pos.y < -160 || this.speed < 5, mash: { attack: 1.7 } } : { to, crouch: true });
        best = d; since = 0;
        continue;
      }
      if (d < best - 8) { best = d; since = 0; } else since++;
      if (this.me.action === 'ledgeHang') { yield* this.climb(); continue; }
      if (since > 40) {
        if (++hops > 6) this.fumble(`No way through to ${xz(to).x}, ${xz(to).z}`);
        // Over it, then round it, one side and then the other, further each time.
        if (hops % 3 === 1) { yield* this.press('jump', { to }, 9); since = 15; continue; }
        const side = this.yawTo(to) + (hops % 3 === 2 ? 1 : -1) * 1.9;
        yield* this.hold(8 + hops * 5, { to: side });
        best = this.dist(to); since = 0;
        continue;
      }
      if (stop && d < Math.max(braking, near * 0.6)) yield this.frame({});
      else yield this.frame({ to, push: stop && d < 260 ? Math.min(push, Math.max(0.4, d / 260)) : push });
    }
    this.fumble(`Still not at ${xz(to).x}, ${xz(to).z} after ${max} ticks`);
  }
  /** Through all of these. */
  *path(points: readonly Spot[], o: Going = {}): Plan {
    const { stop, ...rest } = o;
    for (const [i, p] of points.entries()) yield* this.go(p, { ...rest, stop: stop === true && i === points.length - 1 });
  }
  /** Let go of the stick and come to a stop. */
  *stand(): Plan { yield* this.coming(() => this.me.grounded && this.speed < 3, {}, 200); yield* this.hold(this.rng.int(2, 5)); }
  /** Stand still, facing this way. */
  *face(to: Spot | number): Plan {
    yield* this.stand();
    yield* this.hold(2, { to, push: 0.35 });
    yield* this.stand();
  }
  /** From hanging to standing. */
  *climb(): Plan {
    yield* this.hold(this.rng.int(...REACT));
    yield* this.press('jump');
    yield* this.coming(() => this.me.action !== 'ledgeHang' && this.me.action !== 'ledgeClimb', {}, 30);
  }

  // ------------------------------------------------------------ jumps
  /** Where to push the stick in mid-air to come down on `to`. `judge`: the part by which the distance is misjudged. */
  aim(to: Vec3, judge = 1, brake = 1): Want {
    const { vel } = this.me, t = Math.max(1, this.fallTime(to.y) - 1), dx = (to.x - this.pos.x) * judge, dz = (to.z - this.pos.z) * judge, d = Math.hypot(dx, dz);
    // Land a little short: feet slide on.
    const short = d > 1 ? Math.min(d, this.speed * brake) / d : 0;
    const ax = (dx * (1 - short)) / t - vel.x, az = (dz * (1 - short)) / t - vel.z, a = Math.hypot(ax, az);
    if (a < 0.6) return {};
    return { to: yawOf(ax, az), push: clamp(a / T.AIR_ACCEL, 0.3, 1) };
  }
  /** Through the air on to `to`, until the feet (or the hands) have something. `hold`: ticks to keep jump down, all the way up if left out. */
  *fly(to: Vec3, o: { hold?: number; until?: () => boolean } = {}): Plan {
    const { hold = Infinity, until } = o, judge = 1 + this.rng.range(-0.08, 0.08);
    for (let i = 0; i < 900; i++) {
      if (this.me.action === 'ledgeHang') { yield* this.climb(); return; }
      if (this.me.grounded || this.me.swimming || until?.()) return;
      const up = i < hold && this.me.vel.y > 0;
      // On the way to a ledge the stick stays on it: that is what makes the hands reach.
      const low = this.pos.y < to.y - 20 && this.me.vel.y < 12 && this.dist(to) < 400;
      yield this.frame({ ...(low ? { to } : this.aim(to, judge)), jump: up });
    }
    this.fumble('Never came down');
  }
  /** Get off the ground with a certain jump. The stick is on `to`. */
  private *takeOff(to: Vec3, kind: JumpKind, from: Spot | null): Plan {
    const { me } = this;
    if (kind === 'sideflip') {
      // Run away from it, change your mind.
      const back = this.yawTo(to) + Math.PI;
      yield* this.coming(() => this.speed > 20 && Math.abs(turnTo(me.yaw, back)) < 0.4, { to: back }, 40);
      yield* this.hold(this.rng.int(2, 4), { to });
      yield* this.press('jump', { to });
      return;
    }
    if (kind === 'backflip') {
      yield* this.face(this.yawTo(to) + Math.PI);
      yield* this.hold(this.rng.int(3, 6), { crouch: true });
      yield* this.hold(2, { crouch: true, jump: true });
      return;
    }
    // Hop up to the edge; the last landing is where the big one starts.
    const hops = kind === 'double' ? 1 : kind === 'triple' ? 2 : 0;
    const reach = (n: number): number => this.speed * TAP_TICKS * (n === 2 ? 2.25 : n);
    const edge = from ? xz(from) : null, slack = this.rng.range(0, 1.6);
    const left = (): number => (edge ? (edge.x - this.pos.x) * Math.sin(this.yawTo(to)) + (edge.z - this.pos.z) * Math.cos(this.yawTo(to)) : 0);
    // Run at the edge itself while it is far away, at the target once it is near.
    const run = (): Want => ({ to: edge && this.dist(edge) > 120 && left() > 60 ? edge : to });
    if (edge && !(yield* this.coming(() => left() <= reach(hops) + this.speed * slack && (this.speed > 24 || left() <= 20), run, 400))) this.fumble('Never got to the edge');
    for (let i = 0; i < hops; i++) {
      yield* this.press('jump', { to }, 1);
      yield* this.hold(3, { to });
      const lead = this.rng.int(0, 2);
      if (!(yield* this.coming(() => me.grounded || (me.vel.y < 0 && this.fallTime(me.floorY) <= lead), { to }, 90))) this.fumble('Lost in a hop');
    }
    if (kind === 'long') yield* this.coming(() => this.speed > 13, { to }, 10); // slower than that it is a backflip
    if (kind === 'long') { yield* this.hold(1, { to, crouch: true }); yield* this.hold(this.rng.int(3, 8), { to, crouch: true, jump: true }); return; }
    yield* this.press('jump', { to }, kind === 'tap' ? 1 : 2);
    if (kind === 'tap') yield* this.hold(2, { to });
  }
  /** One jump, from the edge to the landing. A `Fumble` unless it ends up there. */
  *jump(to: Vec3, o: JumpHow = {}): Plan {
    const { kind = 'jump', from, near = 200, dy = 130, hold } = o;
    yield* this.takeOff(to, kind, from ?? null);
    yield* this.coming(() => !this.me.grounded, { to, jump: true }, 6);
    yield* this.fly(to, hold === undefined ? {} : { hold });
    if (this.dist(to) > near || Math.abs(this.pos.y - to.y) > dy) this.fumble(`Missed ${Math.round(to.x)}, ${Math.round(to.y)}, ${Math.round(to.z)} with a ${kind}`);
  }

  /** From the middle of something small to the next thing: back up a few steps, run, and jump from `lead` past the middle. */
  *spring(to: Vec3, o: JumpHow & { at?: Spot; back?: number; lead?: number } = {}): Plan {
    const { at, back = 100, lead = 0, ...how } = o, { x, z } = xz(at ?? { ...this.pos }), yaw = yawOf(to.x - x, to.z - z), sx = Math.sin(yaw), sz = Math.cos(yaw);
    yield* this.go([x - sx * back, z - sz * back], { stop: true, near: 40, push: 0.7 });
    yield* this.jump(to, { ...how, from: [x + sx * lead, z + sz * lead] });
  }

  /**
   * Up between two walls, by kicking off one and then the other, until `done`. The first jump is towards `first`.
   * `sharp`: at the first moment of touching (firstie). Otherwise a beat later, as people do who do not know.
   * `leave`: somewhere to kick at instead of the other wall, once it is within reach.
   */
  *kicks(first: number, done: () => boolean, o: { sharp?: boolean; max?: number; leave?: () => Spot | null } = {}): Plan {
    const { sharp = false, max = 500 } = o, { me } = this;
    yield* this.press('jump', { to: first }, 3);
    let next = first, count = 0;
    for (let i = 0; i < max && !done(); i++) {
      if (me.action === 'ledgeHang') { yield* this.climb(); return; }
      if (me.grounded && i > 6) this.fumble(`Slid down again after ${count} kicks`);
      const w = me.wall, touching = w !== null && w.tall && this.sim.player.now - w.last <= 1;
      if (touching && (sharp || me.action === 'wallSlide')) {
        const exit = o.leave?.() ?? null, away = exit ? this.yawTo(exit) : yawOf(w.nx, w.nz);
        yield* this.hold(sharp ? this.rng.int(0, 3) : this.rng.int(6, 9), { to: next });
        yield* this.press('jump', { to: away }, 2);
        next = away; count++;
      } else yield this.frame({ to: next, jump: me.vel.y > 0 });
    }
    if (!done()) this.fumble(`Still kicking after ${count}`);
  }

  // ------------------------------------------------------------ the dirty ones
  /**
   * Backwards long jumps towards `way`, until `enough`. Turn round, hold crouch, hammer jump, pull the stick back.
   * `hz`: presses a second; or the mouse `wheel`.
   */
  *blj(way: number, enough: () => boolean, o: { hz?: number; wheel?: boolean; max?: number; steer?: () => number } = {}): Plan {
    const { hz = 9, wheel = false, max = 400, steer = () => way } = o;
    yield* this.face(way + Math.PI);
    // The first press is a backflip, and that already goes backwards.
    yield* this.hold(this.rng.int(2, 4), { crouch: true });
    const mashing = (): Want => ({ crouch: true, ...(wheel ? { wheel: true } : { mash: { jump: hz } }), ...(this.me.grounded && this.speed < 4 ? {} : { to: steer() }) });
    if (!(yield* this.coming(enough, mashing, max))) this.fumble(`Only ${Math.round(this.me.forwardVel)} from mashing`);
  }
  /**
   * Hop after hop without ever touching the brakes, the stick held off to one side of the way and then to the other: every hop is faster.
   * Starts with a long jump, so be running. `way` is asked again all the time.
   */
  *hops(way: () => number, enough: () => boolean, o: { max?: number; hold?: number } = {}): Plan {
    const { max = 600, hold = 8 } = o, { me } = this;
    let side = this.rng.next() < 0.5 ? 1 : -1, lead = this.rng.int(0, 3), pressed = 0;
    yield* this.hold(1, { to: way(), crouch: true });
    yield* this.hold(4, { to: way(), crouch: true, jump: true });
    for (let i = 0; i < max; i++) {
      if (enough()) return;
      const going = yawOf(me.vel.x, me.vel.z), off = turnTo(going, way());
      if (me.grounded && this.speed < 20) this.fumble('Out of speed');
      if (Math.abs(off) > 0.22) side = Math.sign(off);
      // Jump a little before the feet are down, or a little after.
      const now = me.grounded || (me.vel.y < 0 && this.fallTime(me.floorY) <= lead);
      if (now && pressed <= 0) { pressed = hold; lead = this.rng.int(0, 3); } else pressed--;
      yield this.frame({ to: this.speed > 38 ? going + side * 0.95 : way(), jump: pressed > 0 });
    }
    this.fumble(`Only ${Math.round(this.speed)} from hopping`);
  }
  /** Crouch, attack and jump at once, in the air. */
  *tpose(w: Want = {}): Plan {
    yield* this.press('jump', w, 1);
    yield* this.hold(1, { ...w, jump: true, crouch: true });
    yield* this.hold(2, { ...w, jump: true, crouch: true, attack: true });
    if (this.me.action !== 'tpose') this.fumble('Fingers in a knot, but no T');
    yield* this.hold(2, w);
  }
  /** Ground pound and out of it with a dive: fall speed in the bank. In the air only. */
  *store(w: Want = {}): Plan {
    yield* this.press('crouch', w);
    yield* this.hold(this.rng.int(1, 3), w);
    yield* this.press('attack', w);
  }
  /** Pause, unpause. */
  *pause(w: Want = {}): Plan { yield this.frame({ ...w, resumed: true }); }

  /** Where to push the stick to float over `to` and stay there. */
  hover(to: Spot, top = 32): Want {
    const { x, z } = xz(to), dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz), v = Math.min(top, d * 0.07), ax = d > 1 ? dx / d * v - this.me.vel.x : 0, az = d > 1 ? dz / d * v - this.me.vel.z : 0, a = Math.hypot(ax, az);
    return a < 2.5 ? {} : { to: yawOf(ax, az), push: clamp(a / 8, 0.35, 1) };
  }

  // ------------------------------------------------------------ people
  /** After whoever has the star, and after the star once they have dropped it. Cuts corners; dives when it looks close enough. */
  *chase(id: string, o: { low?: number; max?: number } = {}): Plan {
    const { low = -Infinity, max = 1500 } = o, star = this.starNow(id);
    let rest = 0, slow = 0;
    for (let i = 0; i < max && !this.has(id); i++) {
      if (this.me.grounded && this.pos.y < low) this.fumble('Fell off');
      // Something in the way, and no time to walk round it.
      slow = this.speed < 9 || (star.state === 'idle' && this.dist(star.pos) < 330) ? slow + 1 : 0;
      if (slow > (this.speed < 9 ? 9 : 30)) { yield* this.press('jump', { to: star.pos }, 8); slow = 0; }
      if (star.state !== 'stolen') { yield this.frame({ to: star.pos, push: this.dist(star.pos) < 40 ? 0 : 1, jump: this.me.vel.y > 0 }); continue; }
      // Where they will be, not where they are.
      const { pos, prevPos } = star, d = this.dist(pos), ahead = Math.min(14, d / 45), at = { x: pos.x + (pos.x - prevPos.x) * ahead, z: pos.z + (pos.z - prevPos.z) * ahead };
      if (d < 300 && rest <= 0 && this.speed > 24 && this.me.grounded) { yield* this.hold(this.rng.int(1, 3), { to: at }); yield* this.press('attack', { to: at }); rest = 40; continue; }
      rest--;
      // Up from the belly again.
      if (this.me.action === 'bellySlide') { yield* this.press('jump', { to: at }); continue; }
      yield this.frame({ to: at });
    }
    if (!this.has(id)) this.fumble('Not caught');
  }

  // ------------------------------------------------------------ crates
  /** The nearest crate that is there. */
  crate(by: Spot = this.pos): Vec3 {
    const { x, z } = xz(by), all = this.sim.entities.filter(e => e.kind === 'crate' && e.active);
    return all.reduce((a, b) => (Math.hypot(b.pos.x - x, b.pos.z - z) < Math.hypot(a.pos.x - x, a.pos.z - z) ? b : a)).pos;
  }
  /** Pick up the crate nearest to `by`. */
  *pickUp(by: Spot = this.pos): Plan {
    const { x, z } = this.crate(by);
    yield* this.go([x, z], { near: 230 });
    yield* this.coming(() => this.dist([x, z]) < 130, { to: [x, z], push: 0.6 }, 60);
    yield* this.press('attack', { to: [x, z], push: 0.3 });
    if (this.me.heldId === null) this.fumble('Grabbed at nothing');
  }
  /** Tap attack twice at a crate, `times` times: grabbed and thrown in the same breath, it leaves and stays. The throws go `towards` something. */
  *multiply(crate: Spot, towards: Spot, times: number): Plan {
    const { x, z } = xz(crate), way = yawOf(xz(towards).x - x, xz(towards).z - z), from = [x - Math.sin(way) * 105, z - Math.cos(way) * 105] as const;
    yield* this.go(from, { stop: true, near: 40, push: 0.6 });
    for (let i = 0; i < times; i++) {
      yield* this.hold(3, { to: way, push: 0.3 });
      yield* this.hold(this.rng.int(2, 4));
      yield* this.press('attack');
      yield* this.hold(this.rng.int(0, 2));
      yield* this.press('attack');
      yield* this.hold(this.rng.int(9, 13));
      if (this.me.heldId !== null) yield* this.press('attack', { to: way, push: 0.3 });
    }
  }
  /** Pick it up, jump, and get it under the feet. Hold attack from here on. */
  *ride(by: Spot = this.pos): Plan {
    yield* this.pickUp(by);
    yield* this.hold(this.rng.int(6, 10));
    yield* this.press('jump', {}, 6);
    yield* this.press('crouch');
    yield* this.hold(2, { attack: true });
    if (!this.me.riding) this.fumble('Not on the crate');
  }

  // ------------------------------------------------------------ water
  /** Swim to a place, strokes and dashes. `slow`: no dashes. */
  *swim(to: Vec3, o: { near?: number; max?: number; slow?: boolean; until?: () => boolean } = {}): Plan {
    const { near = 130, max = 900, slow = false, until } = o;
    for (let i = 0; i < max; i++) {
      const dy = to.y - this.pos.y, flat = this.dist(to);
      if (until?.() || (flat < near && Math.abs(dy) < near)) return;
      yield this.frame({
        ...(flat > 40 ? { to, push: flat < 200 ? 0.6 : 1 } : {}),
        jump: dy > 40, crouch: dy < -90, ...(slow || flat < 400 && Math.abs(dy) < 400 ? {} : { mash: { attack: 1.7 } }),
      });
    }
    this.fumble(`Still swimming to ${Math.round(to.x)}, ${Math.round(to.y)}, ${Math.round(to.z)}`);
  }
}

/** A recipe as a Route: from the spawn, over as soon as the star is in the bag. */
export function route(star: string, recipe: (p: Pilot) => Plan, keyboard = false): (seed?: number) => Route {
  return (seed = 1) => {
    let plan: Plan | null = null, pilot: Pilot | null = null;
    return {
      start(sim) { pilot = new Pilot(sim, seed, keyboard); plan = recipe(pilot); },
      get fumbles() { return pilot ? pilot.fumbles : []; },
      next(sim) {
        if (!plan) throw new Error(`Route ${star} was not started`);
        if (sim.collected.has(star)) return null;
        const r = plan.next();
        return r.done ? null : r.value;
      },
    };
  };
}
