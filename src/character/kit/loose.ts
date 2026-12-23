/**
 * Loose parts: verlet chains (moustache, hat, tails, tongues, ropes of any kind) and the whole-body ragdoll. Both live in a space that moves with the
 * character but keeps the world's axes, so turning, stopping and flipping throw them about. Nothing here affects the game.
 */
import { Quaternion, Vector3 } from 'three';
import { clamp } from '../../math.ts';
import type { V3 } from './math.ts';
import type { Rig } from './rig.ts';

/** Where character space sits in that space: turn first, then shift. */
export interface Placement { q: Quaternion; p: Vector3 }

export interface ChainDef {
  /** Bones in order, each the parent of the next; the first hangs on something solid. */
  bones: readonly string[];
  /** Where the last bone ends, bind pose. */
  tip: V3;
  /** 0 = string, 1 = stick: pull back to the posed shape per step. May differ along the chain (first, last). */
  stiffness: readonly [number, number];
  /** How much gravity counts, and how fast motion dies (0..1 per step). */
  gravity: number; drag: number;
  /** How much passing air pushes it back. */
  wind: number;
  /** How much it flaps in that air: 0 not at all, 1 like paper. */
  flutter?: number;
  /** It lies on something solid: this way out of it, bind pose. The chain never goes further in than it is posed. */
  out?: V3;
}

const STEP = 1 / 60;
const inv = new Quaternion(), qa = new Quaternion(), d1 = new Vector3(), d2 = new Vector3(), v1 = new Vector3(), v2 = new Vector3();

export class Chain {
  private readonly ids: number[];
  private readonly tip = new Vector3();
  private readonly lengths: number[];
  private readonly now: Vector3[];
  private readonly old: Vector3[];
  private readonly want: Vector3[];
  private settled = false;
  private readonly outward = new Vector3();

  constructor(private readonly rig: Rig, private readonly def: ChainDef) {
    this.ids = def.bones.map(b => rig.id(b));
    for (let i = 1; i < this.ids.length; i++) if (rig.parentOf(this.ids[i]!) !== this.ids[i - 1]) throw new Error(`Chain: ${def.bones[i]} must be a child of ${def.bones[i - 1]}`);
    this.tip.set(...def.tip);
    const points = [...this.ids.map(i => rig.bind[i]!), this.tip];
    this.lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]!));
    const make = () => points.map(() => new Vector3());
    this.now = make(); this.old = make(); this.want = make();
  }

  /** Forget all motion: be where the pose is. */
  settle(): void { this.settled = false; }

  update(dt: number, place: Placement, kick: Vector3, wind: Vector3): void {
    const { rig, ids, now, old, want, def } = this, n = now.length;
    for (let i = 0; i < ids.length; i++) want[i]!.copy(rig.wp[ids[i]!]!).applyQuaternion(place.q).add(place.p);
    rig.pointOn(ids[ids.length - 1]!, this.tip, want[n - 1]!).applyQuaternion(place.q).add(place.p);
    if (!this.settled) { this.settled = true; for (let i = 0; i < n; i++) { now[i]!.copy(want[i]!); old[i]!.copy(want[i]!); } }
    now[0]!.copy(want[0]!); old[0]!.copy(want[0]!);
    if (def.out) this.outward.set(...def.out).applyQuaternion(rig.wq[rig.parentOf(ids[0]!)]!).applyQuaternion(place.q);
    const steps = clamp(Math.round(dt / STEP), 1, 3);
    for (let i = 1; i < n; i++) old[i]!.addScaledVector(kick, STEP * (i / (n - 1)));
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i < n; i++) {
        const p = now[i]!, o = old[i]!, f = i / (n - 1);
        v1.copy(p).sub(o).multiplyScalar(1 - def.drag);
        const speed = v1.length();
        if (speed > 0.25) v1.multiplyScalar(0.25 / speed);
        o.copy(p);
        p.add(v1);
        p.y -= 9.8 * def.gravity * STEP * STEP * 3;
        p.addScaledVector(wind, -def.wind * STEP * STEP * f);
        if (def.flutter) p.y += (Math.random() - 0.5) * def.flutter * wind.length() * 0.012 * f;
        p.lerp(want[i]!, def.stiffness[0] + (def.stiffness[1] - def.stiffness[0]) * f);
      }
      if (def.out) for (let i = 1; i < n; i++) { const deep = v1.copy(now[i]!).sub(want[i]!).dot(this.outward); if (deep < 0) now[i]!.addScaledVector(this.outward, -deep); }
      for (let i = 1; i < n; i++) {
        v1.copy(now[i]!).sub(now[i - 1]!);
        const l = v1.length() || 1e-6, rest = want[i]!.distanceTo(want[i - 1]!) || this.lengths[i - 1]!;
        now[i]!.addScaledVector(v1, ((rest - l) / l) * 0.9);
      }
    }
    // Back onto the bones.
    inv.copy(place.q).invert();
    for (let i = 0; i < ids.length; i++) {
      d1.copy(want[i + 1]!).sub(want[i]!).normalize(); d2.copy(now[i + 1]!).sub(now[i]!).normalize();
      qa.setFromUnitVectors(d1, d2);
      const q = rig.wq[ids[i]!]!;
      q.premultiply(place.q).premultiply(qa).premultiply(inv);
      rig.wp[ids[i]!]!.copy(now[i]!).sub(place.p).applyQuaternion(inv);
    }
  }
}

// ---------------------------------------------------------------- ragdoll

const PARTS = ['hipL', 'hipR', 'shoulderL', 'shoulderR', 'neck', 'skull', 'elbowL', 'elbowR', 'wristL', 'wristR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'] as const;
type Part = (typeof PARTS)[number];
const RADIUS: Record<Part, number> = {
  hipL: 0.16, hipR: 0.16, shoulderL: 0.12, shoulderR: 0.12, neck: 0.12, skull: 0.24, elbowL: 0.05, elbowR: 0.05, wristL: 0.06, wristR: 0.06, kneeL: 0.05, kneeR: 0.05, ankleL: 0.07, ankleR: 0.07,
};
/** pairs and how hard they hold; soft ones make him stretch and fold the wrong way. */
const STICKS: readonly [Part, Part, number][] = [
  ['hipL', 'hipR', 1], ['shoulderL', 'shoulderR', 0.9], ['hipL', 'shoulderL', 0.55], ['hipR', 'shoulderR', 0.55], ['hipL', 'shoulderR', 0.4], ['hipR', 'shoulderL', 0.4],
  ['neck', 'shoulderL', 0.9], ['neck', 'shoulderR', 0.9], ['neck', 'hipL', 0.2], ['neck', 'hipR', 0.2], ['skull', 'neck', 0.8], ['skull', 'shoulderL', 0.06], ['skull', 'shoulderR', 0.06],
  ['shoulderL', 'elbowL', 0.6], ['elbowL', 'wristL', 0.6], ['shoulderR', 'elbowR', 0.6], ['elbowR', 'wristR', 0.6],
  ['hipL', 'kneeL', 0.7], ['kneeL', 'ankleL', 0.7], ['hipR', 'kneeR', 0.7], ['kneeR', 'ankleR', 0.7],
];

/** Twelve-ish beads and some rubber bands. */
export class Ragdoll {
  private readonly now = PARTS.map(() => new Vector3());
  private readonly old = PARTS.map(() => new Vector3());
  private readonly ids: Record<string, number>;
  private readonly sticks: { a: number; b: number; length: number; hold: number }[];
  private readonly skullUp: number;
  private readonly wq = new Map<number, Quaternion>();
  private readonly wp = new Map<number, Vector3>();
  private readonly stretch = new Map<number, number>();
  private awake = false;

  constructor(private readonly rig: Rig) {
    const names = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
    this.ids = Object.fromEntries(names.map(n => [n, rig.id(n)]));
    for (const n of names) { this.wq.set(this.ids[n]!, new Quaternion()); this.wp.set(this.ids[n]!, new Vector3()); this.stretch.set(this.ids[n]!, 1); }
    this.skullUp = 0.26;
    this.fromRig({ q: new Quaternion(), p: new Vector3() });
    this.sticks = STICKS.map(([a, b, hold]) => {
      const i = PARTS.indexOf(a), k = PARTS.indexOf(b);
      return { a: i, b: k, length: this.now[i]!.distanceTo(this.now[k]!), hold };
    });
  }

  private readonly source: Record<Part, string> = {
    hipL: 'legL', hipR: 'legR', shoulderL: 'armL', shoulderR: 'armR', neck: 'neck', skull: 'head', elbowL: 'foreL', elbowR: 'foreR', wristL: 'handL', wristR: 'handR', kneeL: 'shinL', kneeR: 'shinR', ankleL: 'footL', ankleR: 'footR',
  };
  private fromRig(place: Placement): void {
    PARTS.forEach((part, i) => {
      const id = this.ids[this.source[part]]!, p = this.now[i]!.copy(this.rig.wp[id]!);
      if (part === 'skull') p.add(v1.set(0, this.skullUp, 0).applyQuaternion(this.rig.wq[id]!));
      p.applyQuaternion(place.q).add(place.p);
      this.old[i]!.copy(p);
    });
  }

  /** Start from the pose he is in, with a shove in every joint. */
  wake(place: Placement, shove: number): void {
    this.awake = true;
    this.fromRig(place);
    for (const o of this.old) o.add(v1.set(Math.random() - 0.5, Math.random() - 0.7, Math.random() - 0.5).multiplyScalar(shove * STEP));
  }
  sleep(): void { this.awake = false; }

  /**
   * `kick` is the body's change of velocity, m/s; `floor` the ground's height in this space; `weight` how much of the skeleton follows.
   * The hips stay loosely tied to the physics position so that he is always where the game thinks he is.
   */
  update(dt: number, place: Placement, kick: Vector3, wind: Vector3, floor: number, weight: number, spaz: number): void {
    if (!this.awake) this.wake(place, 2.5);
    const { now, old } = this, steps = clamp(Math.round(dt / STEP), 1, 3);
    for (const o of old) o.addScaledVector(kick, STEP * (0.7 + Math.random() * 0.5));
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < now.length; i++) {
        const p = now[i]!, o = old[i]!;
        v1.copy(p).sub(o).multiplyScalar(0.985);
        const speed = v1.length();
        if (speed > 0.3) v1.multiplyScalar(0.3 / speed);
        o.copy(p); p.add(v1);
        p.y -= 22 * STEP * STEP;
        p.addScaledVector(wind, -0.8 * STEP * STEP);
        if (spaz > 0) p.add(v2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spaz * 0.05));
      }
      // Tie the hips to where he really is.
      v1.copy(now[0]!).add(now[1]!).multiplyScalar(0.5);
      v2.set(0, Math.max(floor + 0.2, 0.3), 0).sub(v1).multiplyScalar(0.22);
      now[0]!.add(v2); now[1]!.add(v2);
      for (let pass = 0; pass < 3; pass++) for (const { a, b, length, hold } of this.sticks) {
        v1.copy(now[b]!).sub(now[a]!);
        const l = v1.length() || 1e-6;
        v1.multiplyScalar(((l - length) / l) * 0.5 * hold);
        now[a]!.add(v1); now[b]!.sub(v1);
      }
      for (let i = 0; i < now.length; i++) {
        const low = floor + RADIUS[PARTS[i]!], p = now[i]!;
        if (p.y < low) { p.y = low; old[i]!.x += (p.x - old[i]!.x) * 0.35; old[i]!.z += (p.z - old[i]!.z) * 0.35; }
      }
    }
    this.toRig(place, weight);
  }

  private toRig(place: Placement, weight: number): void {
    const { rig, ids, now } = this;
    const at = (p: Part) => now[PARTS.indexOf(p)]!;
    const hipMid = A1.copy(at('hipL')).add(at('hipR')).multiplyScalar(0.5), shoulderMid = A2.copy(at('shoulderL')).add(at('shoulderR')).multiplyScalar(0.5);
    const up = A3.copy(shoulderMid).sub(hipMid);
    const trunk = up.length();
    basis(at('hipL'), at('hipR'), up, this.wq.get(ids.hips!)!);
    basis(at('shoulderL'), at('shoulderR'), up, this.wq.get(ids.chest!)!);
    this.wq.get(ids.spine!)!.copy(this.wq.get(ids.hips!)!).slerp(this.wq.get(ids.chest!)!, 0.5);
    const bindHip = rig.bind[ids.legL!]!, bindShoulder = rig.bind[ids.armL!]!;
    const trunkBind = bindShoulder.y - bindHip.y, long = clamp(trunk / trunkBind, 0.4, 3);
    for (const n of ['hips', 'spine', 'chest'] as const) {
      const f = (rig.bind[ids[n]!]!.y - bindHip.y) / trunkBind;
      this.wp.get(ids[n]!)!.copy(hipMid).lerp(shoulderMid, f);
      this.stretch.set(ids[n]!, long);
    }
    const chestQ = this.wq.get(ids.chest!)!, hipsQ = this.wq.get(ids.hips!)!;
    // Head and neck: point at the skull, face roughly where the chest faces.
    d1.set(0, 1, 0).applyQuaternion(chestQ); d2.copy(at('skull')).sub(at('neck')).normalize();
    this.wq.get(ids.head!)!.copy(qa.setFromUnitVectors(d1, d2)).multiply(chestQ);
    this.wq.get(ids.neck!)!.copy(chestQ).slerp(this.wq.get(ids.head!)!, 0.5);
    this.wp.get(ids.neck!)!.copy(at('neck'));
    this.wp.get(ids.head!)!.copy(at('skull')).addScaledVector(d2, -this.skullUp);
    const limb = (bone: string, from: Part, to: Part, bindDir: Vector3, parentQ: Quaternion, end: string) => {
      const id = ids[bone]!;
      d1.copy(bindDir).applyQuaternion(parentQ); d2.copy(at(to)).sub(at(from));
      const l = d2.length() || 1e-6;
      d2.multiplyScalar(1 / l);
      this.wq.get(id)!.copy(qa.setFromUnitVectors(d1, d2)).multiply(parentQ);
      this.wp.get(id)!.copy(at(from));
      this.stretch.set(id, clamp(l / rig.bind[id]!.distanceTo(rig.bind[ids[end]!]!), 0.3, 4));
      return this.wq.get(id)!;
    };
    for (const s of ['L', 'R'] as const) {
      const out = s === 'L' ? LEFT : RIGHT;
      const a = limb(`arm${s}`, `shoulder${s}`, `elbow${s}`, out, chestQ, `fore${s}`), f = limb(`fore${s}`, `elbow${s}`, `wrist${s}`, out, a, `hand${s}`);
      this.wq.get(ids[`hand${s}`]!)!.copy(f); this.wp.get(ids[`hand${s}`]!)!.copy(at(`wrist${s}`));
      const t = limb(`leg${s}`, `hip${s}`, `knee${s}`, DOWN, hipsQ, `shin${s}`), c = limb(`shin${s}`, `knee${s}`, `ankle${s}`, DOWN, t, `foot${s}`);
      this.wq.get(ids[`foot${s}`]!)!.copy(c); this.wp.get(ids[`foot${s}`]!)!.copy(at(`ankle${s}`));
    }
    // Blend over the posed skeleton. Bones without a bead (fingers, face, belly) follow their parent.
    inv.copy(place.q).invert();
    for (let i = 0; i < rig.count; i++) {
      rig.solveBone(i);
      const q = this.wq.get(i);
      if (!q) continue;
      rig.wq[i]!.slerp(q.premultiply(inv), weight);
      rig.wp[i]!.lerp(this.wp.get(i)!.sub(place.p).applyQuaternion(inv), weight);
      const long = 1 + (this.stretch.get(i)! - 1) * weight, name = rig.names[i]!;
      if (/^(arm|fore)/.test(name)) rig.ws[i]!.x *= long; else if (/^(leg|shin|spine|chest|hips)/.test(name)) rig.ws[i]!.y *= long;
    }
  }
}

const A1 = new Vector3(), A2 = new Vector3(), A3 = new Vector3(), LEFT = new Vector3(1, 0, 0), RIGHT = new Vector3(-1, 0, 0), DOWN = new Vector3(0, -1, 0);
const bx = new Vector3(), by = new Vector3(), bz = new Vector3();
function basis(left: Vector3, right: Vector3, up: Vector3, out: Quaternion): void {
  bx.copy(left).sub(right).normalize(); by.copy(up).normalize(); bz.crossVectors(bx, by).normalize(); by.crossVectors(bz, bx);
  const m00 = bx.x, m10 = bx.y, m20 = bx.z, m01 = by.x, m11 = by.y, m21 = by.z, m02 = bz.x, m12 = bz.y, m22 = bz.z, t = m00 + m11 + m22;
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); out.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s); }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); out.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s); }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); out.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s); }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); out.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s); }
}
