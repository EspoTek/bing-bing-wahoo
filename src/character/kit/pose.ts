/**
 * Poses are data. Limbs are given as DIRECTIONS, not joint angles, because that is how one thinks about a pose:
 *
 *   pose({ armL: [1, 0.3, 0], foreL: [0.2, 1, 0], legR: [0, -0.6, 1], shinR: [0, -1, -0.2], chest: [15, 0, 0] })
 *
 *   direction = [out, up, forward]. "out" is away from the body on either side, so the same numbers mirror. Any length.
 *   Arms and forearms are in CHEST space (they come along when he leans), or in body space with `arms: 'body'`. Legs, shins and feet are in BODY space (feet stay flat).
 *   Trunk joints and feet are [pitch, yaw, roll] in degrees: pitch + nods forward, yaw + turns to his left, roll + tips to his right.
 *   Feet mirror too: yaw + turns the toes out. Hands are [twist, bend, side] in degrees: bend + closes towards the palm.
 *   Anything left out comes from REST.
 */
import { Quaternion, Vector3 } from 'three';
import { clamp, DEG } from '../../math.ts';
import { chance, fromRotvec, setEuler, toRotvec, type V3 } from './math.ts';

export const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const;
type Joint = (typeof JOINTS)[number];
const J = Object.fromEntries(JOINTS.map((n, i) => [n, i])) as Record<Joint, number>;
const COUNT = JOINTS.length;
const MIRROR = JOINTS.map(n => J[(n.endsWith('L') ? `${n.slice(0, -1)}R` : n.endsWith('R') ? `${n.slice(0, -1)}L` : n) as Joint]);

/** How bent the fingers are: 0 flat, 1 fist, negative bends back. One number, or [thumb, index, middle, little]. */
export type Fingers = number | readonly [number, number, number, number];

export interface PoseData {
  hips?: V3; spine?: V3; chest?: V3; neck?: V3; head?: V3;
  armL?: V3; foreL?: V3; handL?: V3; fingersL?: Fingers;
  armR?: V3; foreR?: V3; handR?: V3; fingersR?: Fingers;
  legL?: V3; shinL?: V3; footL?: V3;
  legR?: V3; shinR?: V3; footR?: V3;
  /** Hips moved (metres, before turning), whole body turned (degrees), whole body moved (metres, after turning: use this one to lay him on the floor). */
  root?: V3; tilt?: V3; shift?: V3;
  /** Uniform size of a joint's own flesh, and length along the limb. */
  grow?: Partial<Record<Joint, number>>; stretch?: Partial<Record<Joint, number>>;
  /** false: do not put the lowest foot on the ground. */
  plant?: boolean;
  /** 'body': arms and forearms are given in BODY space too, whichever way the chest is turned. For hands that must be somewhere: a punch, a crate. */
  arms?: 'body';
}

export const REST: Required<Omit<PoseData, 'grow' | 'stretch' | 'arms'>> = {
  hips: [0, 0, 0], spine: [2, 0, 0], chest: [3, 0, 0], neck: [4, 0, 0], head: [-4, 0, 0],
  armL: [0.42, -1, 0.02], foreL: [0.24, -1, 0.35], handL: [0, 8, 0], fingersL: 0.25,
  armR: [0.42, -1, 0.02], foreR: [0.24, -1, 0.35], handR: [0, 8, 0], fingersR: 0.25,
  legL: [0.16, -1, 0.05], shinL: [0.06, -1, -0.05], footL: [0, 14, 0],
  legR: [0.16, -1, 0.05], shinR: [0.06, -1, -0.05], footR: [0, 14, 0],
  root: [0, 0, 0], tilt: [0, 0, 0], shift: [0, 0, 0], plant: true,
};

/** Long axis of each joint's flesh in the bind pose. */
const LONG: readonly ('x' | 'y' | 'z')[] = JOINTS.map(n => (/^(arm|fore|hand)/.test(n) ? 'x' : n.startsWith('foot') ? 'z' : 'y'));

export class Pose {
  readonly q = Array.from({ length: COUNT }, () => new Quaternion());
  readonly s = Array.from({ length: COUNT }, () => new Vector3(1, 1, 1));
  readonly fingers = new Float32Array(8);
  readonly root = new Vector3();
  readonly tilt = new Quaternion();
  readonly shift = new Vector3();
  plant = 1;
  /** Which joints the data actually named; layer() touches only those. */
  readonly named = new Uint8Array(COUNT);
  namedRoot = false; namedTilt = false; namedShift = false; namedFingersL = false; namedFingersR = false;

  copy(o: Pose): this {
    for (let i = 0; i < COUNT; i++) { this.q[i]!.copy(o.q[i]!); this.s[i]!.copy(o.s[i]!); }
    this.fingers.set(o.fingers); this.root.copy(o.root); this.tilt.copy(o.tilt); this.shift.copy(o.shift); this.plant = o.plant;
    return this;
  }

  /** Aim an arm: directions in chest space as [out, up, forward], and the hand's [twist, bend, side]. */
  arm(side: 'L' | 'R', arm: V3, fore: V3, hand: V3 = REST.handL): this {
    // Worked out for the left; the right is its reflection.
    const qa = this.q[J[`arm${side}`]]!, qf = this.q[J[`fore${side}`]]!, qh = this.q[J[`hand${side}`]]!;
    D1.set(...arm).normalize(); D2.set(...fore).normalize();
    qa.setFromUnitVectors(X, D1);
    qf.copy(qa).invert().multiply(Q1.setFromUnitVectors(D1, D2).multiply(qa));
    setEuler(qh, hand[0], hand[2], -hand[1]);
    if (side === 'R') { mirrorQ(qa); mirrorQ(qf); mirrorQ(qh); }
    return this;
  }
  /** Aim a leg: directions in body space, and the foot's own [pitch, yaw, roll]. Set the hips first. */
  leg(side: 'L' | 'R', leg: V3, shin: V3, foot: V3 = REST.footL): this {
    const right = side === 'R', ql = this.q[J[`leg${side}`]]!, qs = this.q[J[`shin${side}`]]!, qf = this.q[J[`foot${side}`]]!;
    D1.set(...leg).normalize(); D2.set(...shin).normalize();
    const hips = right ? mirrorQ(Q3.copy(this.q[J.hips]!)) : Q3.copy(this.q[J.hips]!);
    Q1.setFromUnitVectors(DOWN, D1);
    Q2.setFromUnitVectors(D1, D2).multiply(Q1);
    ql.copy(hips).invert().multiply(Q1);
    qs.copy(Q1).invert().multiply(Q2);
    qf.copy(Q2).invert().multiply(setEuler(Q1, ...foot));
    if (right) { mirrorQ(ql); mirrorQ(qs); mirrorQ(qf); }
    return this;
  }
  /** Close or open a hand. */
  hold(side: 'L' | 'R', fingers: Fingers): this {
    for (let i = 0; i < 4; i++) this.fingers[(side === 'L' ? 0 : 4) + i] = typeof fingers === 'number' ? fingers : fingers[i]!;
    return this;
  }
}

const D1 = new Vector3(), D2 = new Vector3(), D3 = new Vector3();
const Q1 = new Quaternion(), Q2 = new Quaternion(), Q3 = new Quaternion();
const X = new Vector3(1, 0, 0), DOWN = new Vector3(0, -1, 0);

const mirrorQ = (q: Quaternion) => q.set(q.x, -q.y, -q.z, q.w);

/** Compile pose data. Do it once, at load, and reuse the result. */
export function pose(data: PoseData, base: PoseData = REST): Pose {
  const d = { ...REST, ...base, ...data }, out = new Pose();
  for (const n of JOINTS) out.named[J[n]] = data[n] ? 1 : 0;
  // A limb is one thing: naming half of it names all of it.
  for (const [a, b] of [['armL', 'foreL'], ['armR', 'foreR'], ['legL', 'shinL'], ['legR', 'shinR']] as const) if (data[a] || data[b]) out.named[J[a]] = out.named[J[b]] = 1;
  if (data.legL || data.shinL) out.named[J.footL] = 1;
  if (data.legR || data.shinR) out.named[J.footR] = 1;
  out.namedRoot = data.root !== undefined; out.namedTilt = data.tilt !== undefined; out.namedShift = data.shift !== undefined;
  out.namedFingersL = data.fingersL !== undefined; out.namedFingersR = data.fingersR !== undefined;

  for (const n of ['hips', 'spine', 'chest', 'neck', 'head'] as const) setEuler(out.q[J[n]]!, ...d[n]);
  const chest = new Quaternion();
  if (d.arms === 'body') chest.copy(out.q[J.hips]!).multiply(out.q[J.spine]!).multiply(out.q[J.chest]!).invert();
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1, inChest = ([x, y, z]: V3): V3 => { const v = new Vector3(x * s, y, z).applyQuaternion(chest); return [v.x * s, v.y, v.z]; };
    out.arm(side, inChest(d[`arm${side}`]), inChest(d[`fore${side}`]), d[`hand${side}`]);
    out.leg(side, d[`leg${side}`], d[`shin${side}`], d[`foot${side}`]);
    out.hold(side, d[`fingers${side}`]);
  }
  for (const [n, k] of Object.entries(d.grow ?? {})) out.s[J[n as Joint]]!.setScalar(k);
  for (const [n, k] of Object.entries(d.stretch ?? {})) out.s[J[n as Joint]]![LONG[J[n as Joint]]!] *= k;
  out.root.set(...d.root); setEuler(out.tilt, ...d.tilt); out.shift.set(...d.shift);
  out.plant = d.plant ? 1 : 0;
  return out;
}

/** The same pose seen in a mirror. */
export function mirror(p: Pose): Pose {
  const out = new Pose();
  for (let i = 0; i < COUNT; i++) { mirrorQ(out.q[i]!.copy(p.q[MIRROR[i]!]!)); out.s[i]!.copy(p.s[MIRROR[i]!]!); out.named[i] = p.named[MIRROR[i]!]!; }
  for (let i = 0; i < 8; i++) out.fingers[i] = p.fingers[(i + 4) % 8]!;
  out.root.set(-p.root.x, p.root.y, p.root.z); mirrorQ(out.tilt.copy(p.tilt)); out.shift.set(-p.shift.x, p.shift.y, p.shift.z); out.plant = p.plant;
  out.namedRoot = p.namedRoot; out.namedTilt = p.namedTilt; out.namedShift = p.namedShift; out.namedFingersL = p.namedFingersR; out.namedFingersR = p.namedFingersL;
  return out;
}

export const T_POSE = pose({
  hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0],
  armL: [1, 0, 0], foreL: [1, 0, 0], handL: [0, 0, 0], fingersL: 0, armR: [1, 0, 0], foreR: [1, 0, 0], handR: [0, 0, 0], fingersR: 0,
  legL: [0, -1, 0], shinL: [0, -1, 0], footL: [0, 0, 0], legR: [0, -1, 0], shinR: [0, -1, 0], footR: [0, 0, 0],
});
const REST_POSE = pose({});

/** How well each joint keeps up: the far ends of him arrive late and overshoot. */
const LAG = JOINTS.map(n => (n.startsWith('hand') ? 0.72 : n.startsWith('fore') ? 0.85 : n === 'head' ? 0.8 : n === 'neck' ? 0.85 : n.startsWith('foot') ? 1.1 : 1));

/**
 * What the director fills in on every pose tick: the pose to be in, how fast the pose clock runs, how springy the move is.
 * It starts each tick as REST with the settings below.
 */
export class Stage extends Pose {
  /** Pose frames per second until the next tick: 6 to 24. */
  fps = 12;
  /** Per pose frame: share of the way covered, and share of the speed kept. 0.85 / 0.3 snaps and overshoots; 0.4 / 0.4 is lazy; 1 / 0 is dead exact. */
  stiffness = 0.85; damping = 0.3;
  /** Random mis-posing of every joint per frame, degrees. */
  jitter = 0.8;
  /** Extra whole-body turn, applied at once instead of through the spring: for spins. Around the height `pivot` (metres). */
  readonly spin = new Quaternion();
  pivot = 0.6;
  /** 0..1: how much of him is a ragdoll. */
  limp = 0;
  /** 0..1: pressed flat front to back, as against a wall. */
  flat = 0;
  /** How far the head (rather than only the eyes) turns to what he looks at, and how many degrees it is able to. */
  headTurn = 0.6; neckLimit = 75;
  /** Looking at something behind him: over his left shoulder (1), his right (-1), or whichever is nearer (0: with something right behind him the head cannot make up its mind). */
  overShoulder: -1 | 0 | 1 = 0;

  begin(): void {
    this.copy(REST_POSE);
    this.fps = 12; this.stiffness = 0.85; this.damping = 0.3; this.jitter = 0.8; this.pivot = 0.6; this.limp = 0; this.flat = 0; this.headTurn = 0.6; this.neckLimit = 75; this.overShoulder = 0;
    this.spin.identity();
  }

  /** Be in this pose. */
  take(p: Pose): this { this.copy(p); return this; }
  /** Put only the joints this pose names on top of what is there. */
  layer(p: Pose, weight = 1): this {
    for (let i = 0; i < COUNT; i++) if (p.named[i]) { this.q[i]!.slerp(p.q[i]!, weight); this.s[i]!.lerp(p.s[i]!, weight); }
    for (let i = 0; i < 8; i++) if (i < 4 ? p.namedFingersL : p.namedFingersR) this.fingers[i]! += (p.fingers[i]! - this.fingers[i]!) * weight;
    if (p.namedRoot) this.root.lerp(p.root, weight);
    if (p.namedTilt) this.tilt.slerp(p.tilt, weight);
    if (p.namedShift) this.shift.lerp(p.shift, weight);
    return this;
  }
  /** All of another pose, partly. */
  mix(p: Pose, weight: number): this {
    for (let i = 0; i < COUNT; i++) { this.q[i]!.slerp(p.q[i]!, weight); this.s[i]!.lerp(p.s[i]!, weight); }
    for (let i = 0; i < 8; i++) this.fingers[i]! += (p.fingers[i]! - this.fingers[i]!) * weight;
    this.root.lerp(p.root, weight); this.tilt.slerp(p.tilt, weight); this.shift.lerp(p.shift, weight); this.plant += (p.plant - this.plant) * weight;
    return this;
  }
  /** Turn a joint further, degrees, in its parent's axes. */
  turn(j: Joint, pitch: number, yaw = 0, roll = 0): this { this.q[J[j]]!.premultiply(setEuler(Q1, pitch, yaw, roll)); return this; }
  grow(j: Joint, k: number): this { this.s[J[j]]!.multiplyScalar(k); return this; }
  stretch(j: Joint, k: number): this { this.s[J[j]]![LONG[J[j]]!] *= k; return this; }
  /** Spin the whole body about any axis (character space), degrees. */
  spinAbout(x: number, y: number, z: number, degrees: number): this { this.spin.premultiply(Q1.setFromAxisAngle(D1.set(x, y, z).normalize(), degrees * DEG)); return this; }
}

/** Chases the stage: one spring step per pose frame. */
export class Poser {
  readonly shown = new Pose();
  private readonly held = new Pose();
  private readonly vq = Array.from({ length: COUNT }, () => new Vector3());
  private readonly vs = Array.from({ length: COUNT }, () => new Vector3());
  private readonly vf = new Float32Array(8);
  private readonly vRoot = new Vector3();
  private readonly vShift = new Vector3();
  private readonly vTilt = new Vector3();

  constructor() { this.held.copy(REST_POSE); this.shown.copy(REST_POSE); }

  step(stage: Stage): void {
    const { stiffness: k, damping: d, jitter } = stage;
    const hold = this.held, show = this.shown;
    for (let i = 0; i < COUNT; i++) {
      const ki = k >= 1 ? 1 : clamp(k * LAG[i]!, 0, 1), di = k >= 1 ? 0 : d / LAG[i]!;
      springQ(hold.q[i]!, this.vq[i]!, stage.q[i]!, ki, di);
      show.q[i]!.copy(hold.q[i]!);
      if (jitter > 0 && chance(0.6)) {
        D1.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(jitter * 2 * DEG);
        show.q[i]!.multiply(fromRotvec(D1, Q1));
      }
      springV(hold.s[i]!, this.vs[i]!, stage.s[i]!, ki, di); show.s[i]!.copy(hold.s[i]!);
      show.s[i]!.set(Math.max(show.s[i]!.x, 0.05), Math.max(show.s[i]!.y, 0.05), Math.max(show.s[i]!.z, 0.05));
    }
    for (let i = 0; i < 8; i++) { this.vf[i] = this.vf[i]! * d + (stage.fingers[i]! - hold.fingers[i]!) * k; show.fingers[i] = hold.fingers[i]! += this.vf[i]!; }
    springV(hold.root, this.vRoot, stage.root, Math.min(k * 1.1, 1), k >= 1 ? 0 : d * 0.6); show.root.copy(hold.root);
    springV(hold.shift, this.vShift, stage.shift, Math.min(k * 1.1, 1), k >= 1 ? 0 : d * 0.6); show.shift.copy(hold.shift);
    springQ(hold.tilt, this.vTilt, stage.tilt, k, k >= 1 ? 0 : d); show.tilt.copy(hold.tilt);
    show.plant = hold.plant = stage.plant;
  }
}

function springQ(cur: Quaternion, v: Vector3, target: Quaternion, k: number, d: number): void {
  toRotvec(Q2.copy(target).multiply(Q3.copy(cur).invert()), D3);
  v.multiplyScalar(d).addScaledVector(D3, k);
  const l = v.length();
  if (l > 2.8) v.multiplyScalar(2.8 / l);
  cur.premultiply(fromRotvec(v, Q2)).normalize();
}
function springV(cur: Vector3, v: Vector3, target: Vector3, k: number, d: number): void {
  D3.copy(target).sub(cur);
  v.multiplyScalar(d).addScaledVector(D3, k);
  cur.add(v);
}

export const jointIndex = (j: Joint): number => J[j];
