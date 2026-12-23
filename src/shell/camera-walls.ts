/** Where the camera can stand: over, under or in front of whatever is behind the player. Sees the level only through `sim.raycast`. */
import type { FrameView, Vec3 } from '../contracts.ts';
import { clamp, lerp, smooth } from '../math.ts';
import { basis, behind, distance, hitOrNull, mix, toward, truePoint, type Basis } from './camera-math.ts';

/** Metres, seconds, radians. */
export const WALLS = {
  /** Gap kept to walls. */
  radius: 0.22,
  /** How fast to come in: out of a wall, and ahead of one that is coming. How fast to go back out, and how long to wait before that. */
  snapIn: 18, pullIn: 7, letOut: 2.4, letOutWait: 0.3, minDistance: 0.75,
  /** Seconds from now at which it is looked where the player and the camera will be: something that is in the way at the first two of them is coming, one that is
   * not is only passing. Before going back out, all of them must be clear. */
  ahead: [0.2, 0.36, 0.6],
  /** This much room behind the player is enough to stay level. With less, the camera climbs the wall and looks over their head. */
  close: 2.4,
  /** How steep it may stand then, and how much of that climb its gaze does not follow, so that the room ahead stays in sight. */
  overhead: 1.5, gazeAhead: 0.36,
  /** Climbed this far, or this near to him, it is worth looking for a better place to stand (`ChaseCamera.squeeze`). */
  steep: 0.5, tight: 1.9,
  /** Something with a clear line this far to one side of it is a pole, and may be in the way for so many seconds. */
  pole: 0.8, poleTime: 0.3,
  /** How fast to tilt, up a wall at his back, and back down. */
  liftIn: 5, climbIn: 9, liftOut: 1.6,
  /** Metres a second: at silly speeds walls come and go every frame, so stop caring about them. From, to. */
  carefree: [75, 180],
} as const;

/** Extra tilts that may give a clear view over whatever is behind the player, or under a low roof. */
const LIFTS = [0, 0.3, 0.6, -0.3];

export interface Wish {
  /** The player's head, which must stay in sight. */
  pivot: Vec3;
  /** Direction from the camera to them, the lift included. */
  view: Basis;
  /** Where the camera would stand in open country, looking along `view`. */
  stand(view: Basis): Vec3;
  /** How the player really moves, metres a second. In the air, only sideways: a jump is no promise. */
  going: Vec3;
  /** How much of that the camera goes along with: 1, unless it has been told to stay put. */
  along: number;
  /** 0..1: may the camera climb? */
  climb: number;
}

export class Walls {
  /** Extra tilt of the line from camera to player. */
  lift = 0;
  /** How far the camera is from the player's head while something keeps it from going where it would like to be; null when nothing does. */
  private held: number | null = null;
  private clearFor = 0;
  private blockedFor = 0;

  reset(): void { this.lift = this.clearFor = this.blockedFor = 0; this.held = null; }

  /** Is there so little room behind him that the picture is mostly hat, or mostly wall? */
  get squeezed(): boolean { return this.lift > WALLS.steep || (this.held !== null && this.held < WALLS.tight); }

  /** The part of the lift that the gaze does not follow: from right above his head it looks ahead, not at its own feet. */
  get gazeAhead(): number { return Math.max(0, this.lift) * WALLS.gazeAhead * smooth((this.lift - 0.45) / 0.55); }

  place(dt: number, frame: FrameView, wish: Wish): Vec3 {
    const { pivot, view, going } = wish, wanted = this.stand(wish, view), length = distance(pivot, wanted), [soon, later, last] = WALLS.ahead;
    const care = 1 - smooth((Math.hypot(going.x, going.y, going.z) - WALLS.carefree[0]) / (WALLS.carefree[1] - WALLS.carefree[0]));
    let room = this.room(frame, pivot, wanted, view);
    if (room < length * 0.9) {
      this.blockedFor += dt;
      // Passing: a trunk, a lamp post, a corner. The camera itself must not be inside it.
      if (this.blockedFor < WALLS.poleTime && hitOrNull(frame, wanted, pivot) !== null
        && (this.isPole(frame, pivot, wanted, view) || (this.roomIn(soon, frame, wish, wanted) === length && this.roomIn(later, frame, wish, wanted) === length))) room = length;
    } else this.blockedFor = Math.max(0, this.blockedFor - dt);

    const blocked = room < length * 0.9;
    // Something behind the player: look over it if that helps (hills, stairs, low walls, their own head), otherwise come closer.
    const lift = (blocked || Math.abs(this.lift) > 0.02) && care > 0 ? this.liftNeeded(frame, wish) * care * wish.climb : 0;
    const climbing = blocked && lift - this.lift > 0.25;
    if (blocked) this.lift += (lift - this.lift) * toward(lift > 0.7 ? WALLS.climbIn : WALLS.liftIn, dt);
    else if (this.clearFor > 0.4) this.lift += (lift - this.lift) * toward(WALLS.liftOut, dt);

    // How near: because of what is in the way now, and of what is coming (but not very near for that: with little room the camera climbs instead).
    const within = (free: number) => lerp(length, clamp(free, Math.min(WALLS.minDistance, length), length), care), least = Math.min(WALLS.close, length);
    const now = within(room), coming = within(Math.max(least, this.roomIn(soon, frame, wish, wanted), this.roomIn(later, frame, wish, wanted)));
    const near = Math.min(now, coming), at = Math.min(length, this.held ?? length);
    if (near < at) {
      this.clearFor = 0;
      this.held = at + (near - at) * toward(now < at ? WALLS.snapIn : WALLS.pullIn, dt);
    } else if (this.held !== null) {
      // Not out again for something that is only passing the other way: a gap in a fence.
      const out = Math.max(at, Math.min(near, within(Math.max(least, Math.min(...[soon, later, last].map(t => this.roomIn(t, frame, wish, wanted)))))));
      this.clearFor = out > at + 0.05 ? this.clearFor + dt : 0;
      this.held = climbing || this.clearFor > WALLS.letOutWait ? at + (out - at) * toward(climbing ? WALLS.climbIn : WALLS.letOut, dt) : at;
      if (length - this.held < 0.05) this.held = null;
    } else this.clearFor += dt;
    return length > 0 ? mix(pivot, wanted, (this.held ?? length) / length) : wanted;
  }

  /** The place in open country; right above his head not as far away as that. */
  private stand({ pivot, stand }: Wish, view: Basis, lift = this.lift): Vec3 {
    const far = stand(view), length = distance(pivot, far), most = lerp(length, WALLS.close * 1.1, smooth((lift - 0.6) / 0.4));
    return length > most ? mix(pivot, far, most / length) : far;
  }

  /** The room there will be in so many seconds, if the player goes on like this. Whoever runs into a wall stops there. */
  private roomIn(seconds: number, frame: FrameView, wish: Wish, wanted: Vec3): number {
    const { pivot, view, going, along } = wish, whole = distance(pivot, wanted), speed = Math.hypot(going.x, going.y, going.z);
    if (speed < 2) return whole;
    const far = speed * seconds, wall = hitOrNull(frame, pivot, { x: pivot.x + going.x * seconds, y: pivot.y + going.y * seconds, z: pivot.z + going.z * seconds });
    const k = (wall === null ? far : Math.max(0, wall - 0.5)) / speed;
    const by = (p: Vec3, share: number) => ({ x: p.x + going.x * k * share, y: p.y + going.y * k * share, z: p.z + going.z * k * share });
    const from = by(pivot, 1), hit = hitOrNull(frame, from, by(wanted, along));
    // What can be looked over (the hill he is running down from) is no reason to come closer.
    if (hit === null || hitOrNull(frame, from, by(this.stand(wish, basis(view.yaw, Math.min(view.pitch + LIFTS[1]!, WALLS.overhead))), along)) === null) return whole;
    return Math.max(0, hit - WALLS.radius);
  }

  /** Whether what stands in the way is so narrow that running on will clear it: a trunk, a lamp post. */
  private isPole(frame: FrameView, from: Vec3, to: Vec3, v: Basis): boolean {
    return [-WALLS.pole, WALLS.pole].some(a => {
      const beside = (p: Vec3) => ({ x: p.x + v.right.x * a, y: p.y, z: p.z + v.right.z * a });
      return hitOrNull(frame, beside(from), beside(to)) === null;
    });
  }

  /** An extra tilt with a clear view. If nothing is clear, the roomiest; and if that is no room at all, up the wall and over his head. */
  private liftNeeded(frame: FrameView, wish: Wish): number {
    const { pivot, view } = wish, own = view.pitch - this.lift;
    let best = 0, most = 0;
    for (const extra of LIFTS) {
      // Nobody who looks up wants to be tilted further.
      if (extra < 0 && own < 0.05) continue;
      const tilted = basis(view.yaw, clamp(own + extra, -WALLS.overhead, WALLS.overhead)), there = this.stand(wish, tilted, extra);
      const room = this.room(frame, pivot, there, tilted);
      if (room > distance(pivot, there) * 0.95) return extra;
      if (room > most + 0.7 || extra === 0) { most = room; best = extra; }
    }
    if (most >= WALLS.close) return best;
    const level = basis(view.yaw, 0), back = this.room(frame, pivot, behind(pivot, level, WALLS.close), level);
    const steep = Math.min(WALLS.overhead, Math.acos(clamp((back - 0.08) / WALLS.close, 0, 1)));
    if (steep <= own + best) return best;
    const over = basis(view.yaw, steep);
    return this.room(frame, pivot, behind(pivot, over, WALLS.close), over) > most + 0.3 ? steep - own : best;
  }

  /** Free distance from the player's head towards a camera position, for a camera with some thickness. */
  room(frame: FrameView, from: Vec3, to: Vec3, v: Basis): number {
    const whole = distance(from, to), r = WALLS.radius;
    let room = whole;
    for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] as const) {
      const hit = hitOrNull(frame, from, { x: to.x + v.right.x * a + v.up.x * b, y: to.y + v.right.y * a + v.up.y * b, z: to.z + v.right.z * a + v.up.z * b });
      if (hit !== null) room = Math.min(room, hit - r);
    }
    // Stairs are treads with nothing between them, so a line can slip in underneath. Step back out until there is no floor overhead.
    for (let k = Math.min(1, room / whole); k > 0.15; k -= 0.15) {
      const at = mix(from, to, k), above = truePoint(frame, at, 1.2), here = truePoint(frame, at);
      // A floor overhead with a ceiling on its underside is a roof, and fine to stand under.
      if (frame.sim.raycast(above, truePoint(frame, at, -r)) === null || frame.sim.raycast(here, above) !== null) return whole * k;
      room = whole * (k - 0.15);
    }
    return Math.max(0, room);
  }
}
