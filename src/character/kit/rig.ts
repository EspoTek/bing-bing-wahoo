/**
 * The skeleton. Unlike THREE.Bone hierarchies, scale here is PER BONE and never reaches the children as shear:
 * a bone's scale changes only the skin attached to it and how far away its children sit. So a hand can be four times its size on
 * an arm like a stick. Bones marked `inherit` (fingers, everything on a face) do take their parent's scale.
 */
import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';
import type { V3 } from './math.ts';

export interface BoneDef {
  name: string;
  parent: string | null;
  /** Bind position in character space. */
  at: V3;
  inherit?: boolean;
}

/** Skinning matrices come straight from the Rig; three only uploads them, and only when they changed. */
class RigSkeleton extends Skeleton {
  dirty = true;
  constructor(count: number) {
    const nobody = new Bone();
    super(new Array<Bone>(count).fill(nobody), Array.from({ length: count }, () => new Matrix4()));
    this.computeBoneTexture();
  }
  override update(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.boneTexture!.needsUpdate = true;
  }
}

const _v = new Vector3(), _m = new Matrix4();

export class Rig {
  readonly count: number;
  readonly names: readonly string[];
  readonly skeleton: RigSkeleton;
  readonly bind: readonly Vector3[];
  /** Offset from the parent in the bind pose. The face moves its features by changing these. */
  readonly rest: readonly Vector3[];

  // Local pose.
  readonly q: readonly Quaternion[];
  readonly offset: readonly Vector3[];
  readonly scale: readonly Vector3[];
  /** Second scale, multiplied in: inflation, on its own clock. */
  readonly puff: readonly Vector3[];

  // Result of solve(), in character space.
  readonly wq: readonly Quaternion[];
  readonly wp: readonly Vector3[];
  readonly ws: readonly Vector3[];

  private readonly ids = new Map<string, number>();
  private readonly parents: Int16Array;
  private readonly inherits: Uint8Array;

  constructor(defs: readonly BoneDef[]) {
    const n = (this.count = defs.length);
    this.names = defs.map(d => d.name);
    this.parents = new Int16Array(n);
    this.inherits = new Uint8Array(n);
    this.bind = defs.map(d => new Vector3(...d.at));
    this.rest = defs.map((d, i) => {
      if (this.ids.has(d.name)) throw new Error(`Rig: two bones called ${d.name}`);
      this.ids.set(d.name, i);
      this.parents[i] = d.parent === null ? -1 : this.id(d.parent);
      this.inherits[i] = d.inherit ? 1 : 0;
      return d.parent === null ? this.bind[i]!.clone() : this.bind[i]!.clone().sub(this.bind[this.parents[i]!]!);
    });
    const vectors = (v: number) => Array.from({ length: n }, () => new Vector3(v, v, v));
    const quaternions = () => Array.from({ length: n }, () => new Quaternion());
    this.q = quaternions(); this.wq = quaternions();
    this.offset = vectors(0); this.scale = vectors(1); this.puff = vectors(1);
    this.wp = vectors(0); this.ws = vectors(1);
    this.skeleton = new RigSkeleton(n);
    this.solve();
    this.write();
  }

  id(name: string): number {
    const i = this.ids.get(name);
    if (i === undefined) throw new Error(`Rig: no bone called ${name}. Bones: ${[...this.ids.keys()].join(' ')}`);
    return i;
  }
  has(name: string): boolean { return this.ids.has(name); }
  parentOf(i: number): number { return this.parents[i]!; }
  /** A bone and everything that hangs on it, however far down, parents first. */
  under(i: number): number[] {
    const out = [i];
    for (let k = i + 1; k < this.count; k++) if (out.includes(this.parents[k]!)) out.push(k);
    return out;
  }

  /** Forward kinematics for bones from..to (all by default). Parents always come before children. */
  solve(from = 0, to = this.count): void {
    for (let i = from; i < to; i++) this.solveBone(i);
  }

  solveBone(i: number): void {
    const p = this.parents[i]!;
    const ws = this.ws[i]!.copy(this.scale[i]!).multiply(this.puff[i]!);
    if (p < 0) {
      this.wq[i]!.copy(this.q[i]!);
      this.wp[i]!.copy(this.rest[i]!).add(this.offset[i]!);
      return;
    }
    if (this.inherits[i]) ws.multiply(this.ws[p]!);
    this.wq[i]!.multiplyQuaternions(this.wq[p]!, this.q[i]!);
    this.wp[i]!.copy(this.rest[i]!).multiply(this.ws[p]!).add(this.offset[i]!).applyQuaternion(this.wq[p]!).add(this.wp[p]!);
  }

  /** Turn the solved bones into skinning matrices. */
  write(): void {
    const out = this.skeleton.boneMatrices as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const { x, y, z, w } = this.wq[i]!, s = this.ws[i]!, p = this.wp[i]!, b = this.bind[i]!;
      const x2 = x + x, y2 = y + y, z2 = z + z;
      const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      const o = i * 16;
      const a0 = (1 - (yy + zz)) * s.x, a1 = (xy + wz) * s.x, a2 = (xz - wy) * s.x;
      const b0 = (xy - wz) * s.y, b1 = (1 - (xx + zz)) * s.y, b2 = (yz + wx) * s.y;
      const c0 = (xz + wy) * s.z, c1 = (yz - wx) * s.z, c2 = (1 - (xx + yy)) * s.z;
      out[o] = a0; out[o + 1] = a1; out[o + 2] = a2; out[o + 3] = 0;
      out[o + 4] = b0; out[o + 5] = b1; out[o + 6] = b2; out[o + 7] = 0;
      out[o + 8] = c0; out[o + 9] = c1; out[o + 10] = c2; out[o + 11] = 0;
      out[o + 12] = p.x - (a0 * b.x + b0 * b.y + c0 * b.z);
      out[o + 13] = p.y - (a1 * b.x + b1 * b.y + c1 * b.z);
      out[o + 14] = p.z - (a2 * b.x + b2 * b.y + c2 * b.z);
      out[o + 15] = 1;
    }
    this.skeleton.dirty = true;
  }

  /** After write(): put these bones' flesh through one more matrix, in character space. */
  reshape(bones: readonly number[], by: Matrix4): void {
    const out = this.skeleton.boneMatrices as Float32Array;
    for (const i of bones) _m.fromArray(out, i * 16).premultiply(by).toArray(out, i * 16);
  }

  /** A point given in bind-pose character space, carried along by a bone. */
  pointOn(i: number, bindPoint: Vector3, out: Vector3): Vector3 {
    return out.copy(_v.copy(bindPoint).sub(this.bind[i]!).multiply(this.ws[i]!).applyQuaternion(this.wq[i]!)).add(this.wp[i]!);
  }
}
