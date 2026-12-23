/** Builds one skinned mesh out of lofts (tubes, lathes, blobs, shells) and boxes. Everything on a character is one of those. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Atlas } from './atlas.ts';
import { clamp } from '../../math.ts';
import type { V3 } from './math.ts';
import type { Rig } from './rig.ts';

/** Which bones a point follows, and how much. Normalised by the builder; at most four. */
export type Weights = readonly (readonly [bone: string, weight: number])[];
type Weighting = Weights | ((x: number, y: number, z: number) => Weights);

export interface Ring {
  at: V3;
  /** Half axes: the ring is at + a*cos + b*sin. */
  a: V3; b: V3;
  w: Weighting;
  /** Texture coordinate along the loft; defaults to distance along it. */
  v?: number;
  /** Multiplies the texture: baked shade or a tint. */
  tint?: number | V3;
}

export interface LoftOptions {
  tile: string;
  segs: number;
  cap?: 'none' | 'start' | 'end' | 'both';
  /** Part of a ring instead of all of it, radians: an open-fronted vest. */
  arc?: readonly [number, number];
  /** Also build the inside. */
  twoSided?: boolean;
  /** Radius multiplier by angle and ring index. */
  shape?: (angle: number, ring: number) => number;
  u?: readonly [number, number];
  /** Hard edges. */
  flat?: boolean;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class MeshBuilder {
  readonly positions: number[] = [];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly skinIndex: number[] = [];
  readonly skinWeight: number[] = [];
  readonly indices: number[] = [];
  /** Vertices smooth their normals only with vertices of the same group. */
  private readonly groups: number[] = [];
  private group = 0;

  constructor(readonly rig: Rig, readonly atlas: Atlas) {}

  get vertexCount(): number { return this.positions.length / 3; }

  vertex(x: number, y: number, z: number, tile: string, u: number, v: number, weighting: Weighting, tint: number | V3 = 1): number {
    const w = typeof weighting === 'function' ? weighting(x, y, z) : weighting;
    const used = w.filter(([, k]) => k > 0.001);
    if (used.length === 0 || used.length > 4) throw new Error(`MeshBuilder: a vertex needs 1 to 4 bones, got ${used.length}`);
    const total = used.reduce((s, [, k]) => s + k, 0);
    for (let i = 0; i < 4; i++) {
      const e = used[i];
      this.skinIndex.push(e ? this.rig.id(e[0]) : 0);
      this.skinWeight.push(e ? e[1] / total : 0);
    }
    this.positions.push(x, y, z);
    this.uvs.push(this.atlas.u(tile, u), this.atlas.v(tile, v));
    // Tints are written as seen (gamma); three's vertex colours are linear.
    if (typeof tint === 'number') { const l = Math.pow(tint, 2.2); this.colors.push(l, l, l); } else this.colors.push(...tint.map(c => Math.pow(c, 2.2)));
    this.groups.push(this.group);
    return this.vertexCount - 1;
  }

  triangle(a: number, b: number, c: number): void { this.indices.push(a, b, c); }
  /** Start a new smoothing group; geometry in different groups meets in a hard edge. */
  newGroup(): void { this.group++; }

  loft(rings: readonly Ring[], options: LoftOptions): void {
    const { tile, segs, cap = 'none', arc, twoSided = false, shape, u: [u0, u1] = [0, 1] as const, flat = false } = options;
    if (rings.length < 2) throw new Error('MeshBuilder: a loft needs two rings');
    // Outward is decided by which way the rings advance.
    let advance = 0;
    for (let i = 1; i < rings.length; i++) advance += dot(cross(rings[i]!.a, rings[i]!.b), sub(rings[i]!.at, rings[i - 1]!.at));
    const flip = advance < 0;
    let length = 0;
    const along = rings.map((r, i) => (i === 0 ? 0 : (length += Math.hypot(...sub(r.at, rings[i - 1]!.at)))));
    const [from, to] = arc ?? [0, Math.PI * 2];

    const side = (inside: boolean) => {
      this.newGroup();
      const emit = (i: number, j: number): number => {
        const r = rings[i]!, angle = from + ((to - from) * j) / segs, k = shape ? shape(angle, i) : 1;
        const c = Math.cos(angle) * k, s = Math.sin(angle) * k;
        const v = r.v ?? (length > 0 ? along[i]! / length : 0);
        const shade = r.tint ?? 1;
        const tint = inside ? (typeof shade === 'number' ? shade * 0.5 : [shade[0] * 0.5, shade[1] * 0.5, shade[2] * 0.5] as V3) : shade;
        return this.vertex(r.at[0] + r.a[0] * c + r.b[0] * s, r.at[1] + r.a[1] * c + r.b[1] * s, r.at[2] + r.a[2] * c + r.b[2] * s, tile, u0 + ((u1 - u0) * j) / segs, v, r.w, tint);
      };
      const quad = (a: number, b: number, c: number, d: number) => {
        if (flip !== inside) { this.triangle(a, c, b); this.triangle(a, d, c); } else { this.triangle(a, b, c); this.triangle(a, c, d); }
      };
      if (flat) {
        for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < segs; j++) { this.newGroup(); quad(emit(i, j), emit(i, j + 1), emit(i + 1, j + 1), emit(i + 1, j)); }
        return;
      }
      const grid = rings.map((_, i) => Array.from({ length: segs + 1 }, (_, j) => emit(i, j)));
      for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < segs; j++) quad(grid[i]![j]!, grid[i]![j + 1]!, grid[i + 1]![j + 1]!, grid[i + 1]![j]!);
    };
    side(false);
    if (twoSided) side(true);

    const lid = (i: number, end: boolean) => {
      if (flat) this.newGroup();
      const r = rings[i]!, v = r.v ?? (length > 0 ? along[i]! / length : 0), tint = r.tint ?? 1;
      const centre = this.vertex(...r.at, tile, (u0 + u1) / 2, v, r.w, tint);
      const rim = Array.from({ length: segs + 1 }, (_, j) => {
        const angle = from + ((to - from) * j) / segs, k = shape ? shape(angle, i) : 1, c = Math.cos(angle) * k, s = Math.sin(angle) * k;
        return this.vertex(r.at[0] + r.a[0] * c + r.b[0] * s, r.at[1] + r.a[1] * c + r.b[1] * s, r.at[2] + r.a[2] * c + r.b[2] * s, tile, u0 + ((u1 - u0) * j) / segs, v, r.w, tint);
      });
      for (let j = 0; j < segs; j++) if (end !== flip) this.triangle(centre, rim[j]!, rim[j + 1]!); else this.triangle(centre, rim[j + 1]!, rim[j]!);
    };
    if (cap === 'start' || cap === 'both') lid(0, false);
    if (cap === 'end' || cap === 'both') lid(rings.length - 1, true);
  }

  /** A closed ellipsoid-ish lump, texture seam at the back. `bulge` moves its points: radius multiplier by direction. */
  blob(at: V3, radii: V3, w: Weighting, options: { tile: string; segs?: number; rings?: number; bulge?: (x: number, y: number, z: number) => number; tint?: number | V3 }): void {
    const { tile, segs = 8, rings = 6, bulge, tint = 1 } = options;
    this.newGroup();
    const grid: number[][] = [];
    for (let i = 0; i <= rings; i++) {
      const phi = (i / rings) * Math.PI, y = -Math.cos(phi), r = Math.sin(phi);
      grid.push(Array.from({ length: segs + 1 }, (_, j) => {
        const a = (j / segs + 0.5) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r, k = bulge ? bulge(x, y, z) : 1;
        return this.vertex(at[0] + x * radii[0] * k, at[1] + y * radii[1] * k, at[2] + z * radii[2] * k, tile, j / segs, i / rings, w, tint);
      }));
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = grid[i]![j]!, b = grid[i]![j + 1]!, c = grid[i + 1]![j + 1]!, d = grid[i + 1]![j]!;
      if (i > 0) this.triangle(a, b, c);
      if (i < rings - 1) this.triangle(a, c, d);
    }
  }

  /** A hard-edged box with its own axes (half extents as vectors). */
  box(at: V3, hx: V3, hy: V3, hz: V3, w: Weighting, tile: string, tint: number | V3 = 1): void {
    const face = (n: V3, s: V3, t: V3) => {
      this.newGroup();
      const p = (i: number, j: number) => this.vertex(at[0] + n[0] + s[0] * i + t[0] * j, at[1] + n[1] + s[1] * i + t[1] * j, at[2] + n[2] + s[2] * i + t[2] * j, tile, i / 2 + 0.5, j / 2 + 0.5, w, tint);
      const a = p(-1, -1), b = p(1, -1), c = p(1, 1), d = p(-1, 1);
      if (dot(cross(s, t), n) > 0) { this.triangle(a, b, c); this.triangle(a, c, d); } else { this.triangle(a, c, b); this.triangle(a, d, c); }
    };
    const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
    face(hx, hy, hz); face(neg(hx), hy, hz); face(hy, hx, hz); face(neg(hy), hx, hz); face(hz, hx, hy); face(neg(hz), hx, hy);
  }

  /**
   * A bendy tube through points, following one bone per stretch between joints, blended over `blend` metres around each joint
   * so that it bends like a hose.
   */
  tube(points: readonly { at: V3; r: number | readonly [number, number]; tint?: number | V3; v?: number }[], up: V3, weighting: Weighting, options: LoftOptions): void {
    const rings = points.map((p, i): Ring => {
      const before = points[Math.max(i - 1, 0)]!.at, after = points[Math.min(i + 1, points.length - 1)]!.at;
      const d = sub(after, before), side = cross(up, d), up2 = cross(d, side);
      const ls = Math.hypot(...side), lu = Math.hypot(...up2);
      if (ls < 1e-9) throw new Error('MeshBuilder: tube runs parallel to its up vector');
      const [ra, rb] = typeof p.r === 'number' ? [p.r, p.r] : p.r;
      return {
        at: p.at, a: [side[0] / ls * ra, side[1] / ls * ra, side[2] / ls * ra], b: [up2[0] / lu * rb, up2[1] / lu * rb, up2[2] / lu * rb],
        w: weighting, ...(p.tint === undefined ? {} : { tint: p.tint }), ...(p.v === undefined ? {} : { v: p.v }),
      };
    });
    this.loft(rings, options);
  }

  finish(): BufferGeometry {
    const g = new BufferGeometry();
    const n = this.vertexCount;
    const position = new Float32Array(this.positions), normal = new Float32Array(n * 3);
    const shared = new Map<string, number>();
    const leader = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const key = `${this.groups[i]}|${Math.round(position[i * 3]! * 1e4)}|${Math.round(position[i * 3 + 1]! * 1e4)}|${Math.round(position[i * 3 + 2]! * 1e4)}`;
      const seen = shared.get(key);
      if (seen === undefined) shared.set(key, i);
      leader[i] = seen ?? i;
    }
    accumulateNormals(position, normal, this.indices, leader);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) normal[i * 3 + k] = normal[leader[i]! * 3 + k]!;
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(normal, 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.skinIndex), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.skinWeight), 4));
    g.setIndex(this.indices);
    return g;
  }
}

const A = new Vector3(), B = new Vector3(), C = new Vector3();
/** Adds area-weighted face normals up and normalises them. `leader` maps a vertex to the one that collects for it. */
function accumulateNormals(position: Float32Array, normal: Float32Array, indices: ArrayLike<number>, leader: Uint32Array, from = 0, to = indices.length): void {
  for (let t = from; t < to; t += 3) {
    const i = indices[t]!, j = indices[t + 1]!, k = indices[t + 2]!;
    A.fromArray(position, i * 3); B.fromArray(position, j * 3).sub(A); C.fromArray(position, k * 3).sub(A);
    B.cross(C);
    for (const v of [leader[i]! * 3, leader[j]! * 3, leader[k]! * 3]) { normal[v]! += B.x; normal[v + 1]! += B.y; normal[v + 2]! += B.z; }
  }
  for (let v = 0; v < normal.length; v += 3) {
    const l = Math.hypot(normal[v]!, normal[v + 1]!, normal[v + 2]!);
    if (l > 0) { normal[v]! /= l; normal[v + 1]! /= l; normal[v + 2]! /= l; }
  }
}

/** Weights for a chain of bones along one axis: which stretch `s` is in, blended around the joints. */
export function alongChain(s: number, joints: readonly number[], bones: readonly string[], blend: number): Weights {
  // joints[i] is where bones[i] starts (the first is where the chain starts).
  const out: [string, number][] = [];
  for (let i = 0; i < bones.length; i++) {
    const start = i === 0 ? 1 : clamp((s - joints[i]!) / blend + 0.5, 0, 1);
    const end = i === bones.length - 1 ? 0 : clamp((s - joints[i + 1]!) / blend + 0.5, 0, 1);
    const k = start * (1 - end);
    if (k > 0.001) out.push([bones[i]!, k]);
  }
  return out;
}
