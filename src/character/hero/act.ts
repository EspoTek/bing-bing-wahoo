/** What an action, a fidget or a reaction gets to work with on every pose tick. */
import { Quaternion, Vector3 } from 'three';
import type { FrameView, PlayerView } from '../../contracts.ts';
import { clamp, smoothstep } from '../../math.ts';
import { jointIndex, type Expression, type Pose, type Puppet, type Stage, type V3 } from '../kit/index.ts';
import { heroLook } from './look.ts';

/** For how long after a pause the air holds him, seconds: PAUSE_WINDOW of the sim. */
export const FOOTING = 0.5;

export class Act {
  s!: Stage;
  p!: Puppet;
  v!: PlayerView;
  frame!: FrameView;
  /** Seconds since the action began, since the last pose tick, and since boot. */
  t = 0; dt = 0; now = 0;
  /** First pose tick of this action. */
  first = true;
  /** |forwardVel|, its sign, and vertical speed; units per tick. */
  speed = 0; back = false; vy = 0;
  /** All that speed, and something in the way: he is not going anywhere. */
  pinned = false;
  /** Gait phase in cycles, advanced by distance; only its fraction matters. */
  phase = 0;
  /** How many times in a row the same action has begun again: backwards long jumps count up here. */
  again = 0;
  /** Seconds he has been doing nothing. */
  idleFor = 0;
  /** A number that is redrawn every time an action begins, 0..1. */
  dice = 0;
  /** Which way he slides when he has given up on legs; redrawn whenever he slows down. */
  slideStyle = 0;
  /** How fast he is turning, radians per second. */
  turning = 0;
  /** Where he came from when he last went through a wall, and until when that bothers him. */
  readonly wallWas = new Vector3();
  wallUntil = -1;
  /** When an edge pulled him in from far away, and until when there is something under his feet in mid-air. */
  yankedAt = -9; footingUntil = -1;

  face(name: Expression, amount = 1): this { this.p.face.express(name, amount); return this; }
  take(p: Pose): this { this.s.take(p); return this; }
  /** Look straight into the camera. */
  stare(): this { this.p.lookAt = this.p.seenFrom; return this; }
  /** Look into the camera behind his back, over the shoulder he picked when this action began. The body carries on. */
  lookBack(): this { this.stare(); this.s.headTurn = 1; this.s.neckLimit = 158; this.s.overShoulder = this.dice < 0.5 ? 1 : -1; return this; }
  /**
   * Put a hand somewhere, however far that is, by way of an elbow: both in BODY space as [out, up, forward], metres from where the physics has his feet.
   * Goes by the trunk as posed so far, so call it last. `turn`: the hand's [twist, bend, side].
   */
  grip(side: 'L' | 'R', elbow: V3, hand: V3, turn: V3): this {
    const { s } = this, { rig } = this.p, { upper, fore } = heroLook.body.arm, out = side === 'L' ? 1 : -1;
    // Where the shoulder is. The hips are as high as the last pose tick put them.
    N.copy(rig.rest[rig.id('hips')]!).add(rig.offset[rig.id('hips')]!).add(s.shift); Q.identity();
    for (const [joint, next] of TRUNK) { Q.multiply(s.q[jointIndex(joint)]!); N.add(D.copy(rig.rest[rig.id(next)]!).multiply(U.set(next === 'armL' ? out : 1, 1, 1)).applyQuaternion(Q)); }
    Q.invert();
    const from = (p: V3): V3 => { D.set(p[0] * out, p[1], p[2]).sub(N).applyQuaternion(Q); return [D.x * out, D.y, D.z]; }, a = from(elbow), b = from(hand);
    const c: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    s.arm(side, a, c, turn);
    s.stretch(`arm${side}`, clamp(Math.hypot(...a) / upper, 0.3, 9)).stretch(`fore${side}`, clamp(Math.hypot(...c) / fore, 0.3, 9));
    return this;
  }
  /** A direction in world axes, as [own left, up, ahead]. */
  ahead(v: { x: number; y: number; z: number }): V3 { const c = Math.cos(this.v.yaw), s = Math.sin(this.v.yaw); return [v.x * c - v.z * s, v.y, v.x * s + v.z * c]; }
  /** Stand (or lie) at right angles to the ground instead of upright. */
  alongFloor(weight = 1): this {
    N.set(...this.ahead(this.v.floorNormal));
    if (N.y < 0.05) return this;
    Q.setFromUnitVectors(UP, N.normalize());
    this.s.spin.premultiply(I.identity().slerp(Q, weight));
    this.s.pivot = 0;
    return this;
  }
}

/** 0 at 300 units per tick, 1 at 1,000, 2 at 10,000... on a log scale. */
export const absurdity = (speed: number): number => (speed <= 300 ? 0 : speed < 1000 ? smoothstep(300, 1000, speed) : 1 + Math.log10(speed / 1000));
export const shudder = (amount: number): number => (Math.random() - 0.5) * 2 * amount;

const TRUNK = [['hips', 'spine'], ['spine', 'chest'], ['chest', 'armL']] as const;
const D = new Vector3(), U = new Vector3();
const N = new Vector3(), UP = new Vector3(0, 1, 0), Q = new Quaternion(), I = new Quaternion();
