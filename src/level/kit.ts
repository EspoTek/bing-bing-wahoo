/**
 * The geometry kit. A Brush is a place (transform), a look (material, shade, surface) and a Sink to pour triangles into.
 * Every primitive makes the drawable mesh AND the one-sided collision triangles from the same points, so they cannot disagree
 * unless a look says `collide: false` or `draw: false`.
 *
 *   w.brush.at(x, y, z, yaw).with({ mat: 'planks' }).box(200, 300, 100)
 *
 * Brushes are immutable: at/tilt/scale/deform/with give a new one. Local space: base of most primitives at y = 0, centred on x and z,
 * +Z is "forward", y up. UVs are laid out in local space BEFORE deforming, so textures bend along with what they are on.
 */
import type { CollisionTri, LevelMesh, MaterialId, SurfaceId, Vec3 } from '../contracts.ts';
import { clamp, lerp, smoothstep, TAU } from '../math.ts';
import { add, cross, dot, hash3, len, mix, mul, norm, sub, v } from './geo.ts';

export interface Look {
  mat: MaterialId;
  surface: SurfaceId;
  /** Conveyor push, world space. */
  push?: Vec3;
  collide: boolean;
  draw: boolean;
  /** Helpers with nothing to see where they are (the walls round the world): the camera passes through them. Plain `draw: false` still stops it. */
  invisible: boolean;
  /** Units per texture repeat. */
  tex: number;
  /** Baked brightness, and a colour laid over the material. */
  shade: number;
  tint: readonly [number, number, number];
  /** 0..1: how dirty and dark it gets where it meets the ground. */
  grime: number;
  /** Random brightness per face, plus or minus. */
  jag: number;
  /** Round normals (true) or facets (false), for the curved primitives. */
  smooth: boolean;
  /** Extra shade from the world position: pits that go black, rooms with one light. */
  fade?: (p: Vec3) => number;
}

const PLAIN: Look = { mat: 'concrete', surface: 'default', collide: true, draw: true, invisible: false, tex: 256, shade: 1, tint: [1, 1, 1], grime: 0.42, jag: 0.06, smooth: false };

interface Bucket { material: MaterialId; p: number[]; n: number[]; uv: number[]; c: number[]; i: number[] }

/** Where triangles end up: one for the island, one per moving platform. */
export class Sink {
  readonly tris: CollisionTri[] = [];
  private buckets = new Map<string, Bucket>();
  readonly name: string;
  /** Terrain height, for the dirt at the bottom of things. Null for platforms, which are not on the ground. */
  readonly ground: ((x: number, z: number) => number) | null;
  private cell: number;
  constructor(name: string, ground: ((x: number, z: number) => number) | null, cell = 3000) { this.name = name; this.ground = ground; this.cell = cell; }
  bucket(material: MaterialId, x: number, z: number): Bucket {
    const key = `${material}@${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, b = { material, p: [], n: [], uv: [], c: [], i: [] });
    return b;
  }
  brush(look: Partial<Look> = {}): Brush { return new Brush(this, p => p, { ...PLAIN, ...look }, 1); }
  meshes(): LevelMesh[] {
    return [...this.buckets].map(([key, b]) => ({
      name: `${this.name}:${key}`, material: b.material,
      positions: new Float32Array(b.p), normals: new Float32Array(b.n), uvs: new Float32Array(b.uv), colors: new Float32Array(b.c), indices: new Uint32Array(b.i),
    }));
  }
}

type UV = readonly [number, number];
type P2 = readonly [number, number];
export type Warp = (p: Vec3) => Vec3;

/** Normal by Newell's method: works for any planar-ish polygon, length = twice the area. */
export function newell(pts: readonly Vec3[]): Vec3 {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    x += (a.y - b.y) * (a.z + b.z); y += (a.z - b.z) * (a.x + b.x); z += (a.x - b.x) * (a.y + b.y);
  }
  return v(x, y, z);
}

export interface Opening { x: number; y: number; w: number; h: number; /** glass: you see through it and cannot pass. */ kind: 'open' | 'glass' }
export interface SweepOptions { inward?: boolean; caps?: boolean; /** Section size along the path, t = 0..1. */ grow?: (t: number) => number; /** Twist in radians along the path. */ roll?: (t: number) => number }

export class Brush {
  readonly sink: Sink;
  readonly place: Warp;
  readonly look: Look;
  /** Scale so far, so that textures keep their size. */
  readonly size: number;
  constructor(sink: Sink, place: Warp, look: Look, size: number) { this.sink = sink; this.place = place; this.look = look; this.size = size; }

  // ------------------------------------------------------------ where and how
  at(x: number, y: number, z: number, yaw = 0): Brush {
    const c = Math.cos(yaw), s = Math.sin(yaw), f = this.place;
    return new Brush(this.sink, p => f(v(x + p.x * c + p.z * s, y + p.y, z - p.x * s + p.z * c)), this.look, this.size);
  }
  /** Pitch lifts +Z, roll lifts +X. */
  tilt(pitch: number, roll = 0): Brush {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll), f = this.place;
    return new Brush(this.sink, p => {
      const x = p.x * cr - p.y * sr, y = p.y * cr + p.x * sr;
      return f(v(x, y * cp + p.z * sp, -y * sp + p.z * cp));
    }, this.look, this.size);
  }
  scale(k: number): Brush { const f = this.place; return new Brush(this.sink, p => f(mul(p, k)), this.look, this.size * k); }
  deform(warp: Warp): Brush { const f = this.place; return new Brush(this.sink, p => f(warp(p)), this.look, this.size); }
  with(look: Partial<Look>): Brush { return new Brush(this.sink, this.place, { ...this.look, ...look }, this.size); }
  /** Local point in world space. */
  world(p: Vec3): Vec3 { return this.place(p); }

  // ------------------------------------------------------------ raw faces
  private uv(p: Vec3, n: Vec3): UV {
    const k = this.size / this.look.tex, ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    if (ay >= ax && ay >= az) return [p.x * k, p.z * k];
    if (ax > az) return [-p.z * Math.sign(n.x) * k, p.y * k];
    return [p.x * Math.sign(n.z) * k, p.y * k];
  }
  private shadeAt(p: Vec3, ny: number, dirt: number): number {
    const { look, sink } = this;
    let s = look.shade * dirt * (ny < -0.4 ? 0.62 : 1);
    if (sink.ground && look.grime > 0) {
      const up = p.y - sink.ground(p.x, p.z);
      if (up > -120) s *= 1 - look.grime * (1 - smoothstep(-20, 340, up));
    }
    if (look.fade) s *= look.fade(p);
    return s;
  }
  private collidePoly(world: readonly Vec3[]): void {
    const { look } = this;
    for (let i = 1; i + 1 < world.length; i++) {
      const a = world[0]!, b = world[i]!, c = world[i + 1]!;
      if (len(cross(sub(b, a), sub(c, a))) < 2) continue; // collapsed corner of a cone or pole
      this.sink.tris.push({ a, b, c, surface: look.surface, ...(look.push ? { push: look.push } : {}), ...(look.invisible ? { invisible: true } : {}) });
    }
  }
  /** One convex polygon. `out` is a local direction the front must face; points are reversed if they go round the other way. */
  face(points: readonly Vec3[], out?: Vec3, uvs?: readonly UV[]): void {
    const { look } = this;
    let pts = points, tex = uvs, n = newell(pts);
    if (out && dot(n, out) < 0) { pts = [...pts].reverse(); tex = uvs && [...uvs].reverse(); n = mul(n, -1); }
    if (len(n) < 2) return;
    const world = pts.map(this.place);
    if (look.collide) this.collidePoly(world);
    if (!look.draw) return;
    const wn = newell(world);
    if (len(wn) < 2) return;
    const nn = norm(wn), mid = mul(world.reduce(add), 1 / world.length);
    const dirt = 1 + look.jag * (hash3(Math.round(mid.x), Math.round(mid.y), Math.round(mid.z)) * 2 - 1);
    const b = this.sink.bucket(look.mat, mid.x, mid.z), base = b.p.length / 3;
    for (let i = 0; i < world.length; i++) {
      const p = world[i]!, t = tex ? tex[i]! : this.uv(pts[i]!, n), s = this.shadeAt(p, nn.y, dirt);
      b.p.push(p.x, p.y, p.z); b.n.push(nn.x, nn.y, nn.z); b.uv.push(t[0], t[1]);
      b.c.push(clamp(s * look.tint[0]), clamp(s * look.tint[1]), clamp(s * look.tint[2]));
    }
    for (let i = 1; i + 1 < world.length; i++) if (len(cross(sub(world[i]!, world[0]!), sub(world[i + 1]!, world[0]!))) >= 2) b.i.push(base, base + i, base + i + 1);
  }
  /** Rows of points joined into quads, `at(i, j)` for i in 0..nu, j in 0..nv. `out(middle, i, j)` tells which side of a quad is the front. */
  patch(nu: number, nv: number, at: (i: number, j: number) => Vec3, out: (p: Vec3, i: number, j: number) => Vec3, uvAt?: (i: number, j: number) => UV): void {
    const local: Vec3[][] = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => at(i, j)));
    if (!this.look.smooth) {
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const q = [local[i]![j]!, local[i + 1]![j]!, local[i + 1]![j + 1]!, local[i]![j + 1]!];
        this.face(q, out(mix(q[0]!, q[2]!, 0.5), i, j), uvAt && [uvAt(i, j), uvAt(i + 1, j), uvAt(i + 1, j + 1), uvAt(i, j + 1)]);
      }
      return;
    }
    const { look } = this;
    const world = local.map(row => row.map(this.place));
    const normals = new Map<string, Vec3>();
    const key = (p: Vec3): string => `${Math.round(p.x * 2)},${Math.round(p.y * 2)},${Math.round(p.z * 2)}`;
    const quads: { ids: [number, number][]; n: Vec3 }[] = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      let ids: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const q = ids.map(([a, b]) => local[a]![b]!), n = newell(q);
      if (dot(n, out(mix(q[0]!, q[2]!, 0.5), i, j)) < 0) ids = ids.reverse();
      const w = ids.map(([a, b]) => world[a]![b]!), wn = newell(w);
      if (len(wn) < 2) continue;
      if (look.collide) this.collidePoly(w);
      quads.push({ ids, n: wn });
      for (const p of w) { const k = key(p), old = normals.get(k); normals.set(k, old ? add(old, wn) : wn); }
    }
    if (!look.draw) return;
    const mid = world[nu >> 1]![nv >> 1]!, b = this.sink.bucket(look.mat, mid.x, mid.z), base = b.p.length / 3;
    const index = new Map<number, number>();
    for (const { ids, n } of quads) {
      const out4 = ids.map(([i, j]) => {
        const id = i * (nv + 1) + j;
        let at4 = index.get(id);
        if (at4 === undefined) {
          index.set(id, at4 = index.size);
          const p = world[i]![j]!, sum = normals.get(key(p))!, nn = len(sum) > 0.001 ? norm(sum) : norm(n);
          const t = uvAt ? uvAt(i, j) : this.uv(local[i]![j]!, nn);
          const s = this.shadeAt(p, nn.y, 1 + look.jag * (hash3(Math.round(p.x), Math.round(p.y), Math.round(p.z)) * 2 - 1));
          b.p.push(p.x, p.y, p.z); b.n.push(nn.x, nn.y, nn.z); b.uv.push(t[0], t[1]);
          b.c.push(clamp(s * look.tint[0]), clamp(s * look.tint[1]), clamp(s * look.tint[2]));
        }
        return base + at4;
      });
      const w = ids.map(([a, c]) => world[a]![c]!);
      if (len(cross(sub(w[1]!, w[0]!), sub(w[2]!, w[0]!))) >= 2) b.i.push(out4[0]!, out4[1]!, out4[2]!);
      if (len(cross(sub(w[2]!, w[0]!), sub(w[3]!, w[0]!))) >= 2) b.i.push(out4[0]!, out4[2]!, out4[3]!);
    }
  }
  /** A quad cut into nu by nv pieces, so that it can bend. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, out: Vec3, nu = 1, nv = 1): void {
    if (nu === 1 && nv === 1) { this.face([a, b, c, d], out); return; }
    this.with({ smooth: false }).patch(nu, nv, (i, j) => mix(mix(a, b, i / nu), mix(d, c, i / nu), j / nv), () => out);
  }
  /** One visual sheet with collision on both sides and no thickness: the paper wall. Stands on y = 0, faces +-Z. */
  sheet(w: number, h: number, nu = 1, nv = 1): void {
    const [a, b, c, d] = [v(-w / 2, 0, 0), v(w / 2, 0, 0), v(w / 2, h, 0), v(-w / 2, h, 0)];
    this.quad(a, b, c, d, v(0, 0, 1), nu, nv);
    this.quad(a, b, c, d, v(0, 0, -1), nu, nv);
  }

  // ------------------------------------------------------------ solids
  /** Base centred on the origin. `top` scales the upper face, `seg` cuts it up for bending, `lid` is the look of the upper face. */
  box(w: number, h: number, d: number, o: { top?: P2; seg?: readonly [number, number, number]; lid?: Partial<Look>; bottom?: boolean; skip?: string } = {}): void {
    const [tx, tz] = o.top ?? [1, 1], [sx, sy, sz] = o.seg ?? [1, 1, 1], x = w / 2, z = d / 2, skip = o.skip ?? '';
    const c = (i: number, j: number, k: number): Vec3 => v(i * x * (j ? tx : 1), j * h, k * z * (j ? tz : 1));
    if (!skip.includes('f')) this.quad(c(-1, 0, 1), c(1, 0, 1), c(1, 1, 1), c(-1, 1, 1), v(0, 0, 1), sx, sy);
    if (!skip.includes('b')) this.quad(c(1, 0, -1), c(-1, 0, -1), c(-1, 1, -1), c(1, 1, -1), v(0, 0, -1), sx, sy);
    if (!skip.includes('r')) this.quad(c(1, 0, 1), c(1, 0, -1), c(1, 1, -1), c(1, 1, 1), v(1, 0, 0), sz, sy);
    if (!skip.includes('l')) this.quad(c(-1, 0, -1), c(-1, 0, 1), c(-1, 1, 1), c(-1, 1, -1), v(-1, 0, 0), sz, sy);
    if (!skip.includes('t')) (o.lid ? this.with(o.lid) : this).quad(c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1), v(0, 1, 0), sx, sz);
    if (o.bottom ?? true) this.quad(c(-1, 0, -1), c(1, 0, -1), c(1, 0, 1), c(-1, 0, 1), v(0, -1, 0), sx, sz);
  }
  /** Convex outline in plan (either way round), from y0 to y1, the top shrunk by `top`. */
  prism(outline: readonly P2[], y0: number, y1: number, o: { top?: number; lid?: Partial<Look>; bottom?: boolean } = {}): void {
    const k = o.top ?? 1, cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    const lo = outline.map(([x, z]) => v(x, y0, z)), hi = outline.map(([x, z]) => v(cx + (x - cx) * k, y1, cz + (z - cz) * k));
    for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length, mid = mix(lo[i]!, lo[j]!, 0.5);
      this.face([lo[i]!, lo[j]!, hi[j]!, hi[i]!], v(mid.x - cx, 0, mid.z - cz));
    }
    if (k > 0) (o.lid ? this.with(o.lid) : this).face(hi, v(0, 1, 0));
    if (o.bottom ?? true) this.face(lo, v(0, -1, 0));
  }
  /** Spun outline [radius, height], bottom to top; closed wherever the radius is 0. `inward` turns it inside out. */
  lathe(profile: readonly P2[], n: number, o: { inward?: boolean; from?: number; to?: number } = {}): void {
    const from = o.from ?? 0, to = o.to ?? TAU, rMax = Math.max(...profile.map(p => p[0]));
    const around = Math.max(1, Math.round(rMax * (to - from) * this.size / this.look.tex));
    const lengths = [0];
    for (let j = 1; j < profile.length; j++) lengths.push(lengths[j - 1]! + Math.hypot(profile[j]![0] - profile[j - 1]![0], profile[j]![1] - profile[j - 1]![1]));
    const side = o.inward ? -1 : 1;
    // Front = right-hand side of the outline going up, so concave profiles work as well.
    this.patch(n, profile.length - 1, ring, (p, _i, j) => {
      const dr = profile[j + 1]![0] - profile[j]![0], dy = profile[j + 1]![1] - profile[j]![1], r = Math.hypot(p.x, p.z) || 1;
      return v(p.x / r * dy * side, -dr * side, p.z / r * dy * side);
    }, (i, j) => [i / n * around, lengths[j]! * this.size / this.look.tex]);
    function ring(i: number, j: number): Vec3 { const a = lerp(from, to, i / n), [r, y] = profile[j]!; return v(Math.sin(a) * r, y, Math.cos(a) * r); }
  }
  /** Cylinder, cone or stump. */
  cyl(r0: number, r1: number, h: number, n = 10, o: { bottom?: boolean; lid?: Partial<Look> | false } = {}): void {
    this.lathe([[r0, 0], [r1, h]], n);
    const ring = (r: number, y: number): Vec3[] => Array.from({ length: n }, (_, i) => v(Math.sin(i / n * TAU) * r, y, Math.cos(i / n * TAU) * r));
    if (r1 > 0 && o.lid !== false) (o.lid ? this.with(o.lid) : this).face(ring(r1, h), v(0, 1, 0));
    if (r0 > 0 && (o.bottom ?? true)) this.face(ring(r0, 0), v(0, -1, 0));
  }
  /** Ellipsoid around the origin. `lump` pushes points in or out by that fraction. */
  ball(rx: number, ry: number, rz: number, nu = 10, nv = 6, o: { lump?: number; inward?: boolean; seed?: number } = {}): void {
    const lump = o.lump ?? 0, seed = o.seed ?? 1, s = o.inward ? -1 : 1, k = this.size / this.look.tex;
    const uScale = Math.max(1, Math.round(Math.max(rx, rz) * TAU * k)), vScale = Math.PI * ry * k;
    this.patch(nu, nv, (i, j) => {
      const a = (i % nu) / nu * TAU, b = (j / nv - 0.5) * Math.PI, pole = j === 0 || j === nv;
      const r = 1 + lump * (hash3(pole ? 0 : i % nu, j, seed) * 2 - 1), c = pole ? 0 : Math.cos(b);
      return v(Math.sin(a) * c * rx * r, Math.sin(b) * ry * r, Math.cos(a) * c * rz * r);
    }, p => v(s * p.x / rx / rx, s * p.y / ry / ry, s * p.z / rz / rz), (i, j) => [i / nu * uScale, j / nv * vScale]);
  }
  /** Up towards +Z from the origin. Goes `under` below its own foot so that it can sit in uneven ground. */
  ramp(w: number, run: number, rise: number, under = 0, lid?: Partial<Look>): void {
    const x = w / 2;
    (lid ? this.with(lid) : this).face([v(-x, 0, 0), v(x, 0, 0), v(x, rise, run), v(-x, rise, run)], v(0, 1, 0));
    this.flanks(x, run, rise, under);
  }
  private flanks(x: number, run: number, rise: number, under: number): void {
    for (const s of [-1, 1]) this.face(under > 0 ? [v(s * x, -under, 0), v(s * x, -under, run), v(s * x, rise, run), v(s * x, 0, 0)] : [v(s * x, 0, 0), v(s * x, 0, run), v(s * x, rise, run)], v(s, 0, 0));
    this.face([v(-x, -under, run), v(x, -under, run), v(x, rise, run), v(-x, rise, run)], v(0, 0, 1));
    if (under > 0) this.face([v(-x, -under, 0), v(x, -under, 0), v(x, 0, 0), v(-x, 0, 0)], v(0, 0, -1));
  }
  /**
   * Stairs up towards +Z. Collision is the treads only: with a rise under 78 a foot snaps up each one, so running, walking and
   * flying backwards into them are all smooth and nobody ever stubs a toe. Higher steps get real risers.
   */
  stairs(w: number, steps: number, rise: number, run: number, o: { under?: number; risers?: Partial<Look>; /** Not a solid wedge but a flight this thick, open underneath. */ slab?: number } = {}): void {
    const x = w / 2, risers = this.with({ ...o.risers, collide: rise > 78 }), teeth = this.with({ collide: false });
    for (let i = 0; i < steps; i++) {
      const y0 = i * rise, y1 = y0 + rise, z0 = i * run, z1 = z0 + run;
      this.face([v(-x, y1, z0), v(x, y1, z0), v(x, y1, z1), v(-x, y1, z1)], v(0, 1, 0));
      risers.face([v(-x, y0, z0), v(x, y0, z0), v(x, y1, z0), v(-x, y1, z0)], v(0, 0, -1));
      for (const s of [-1, 1]) teeth.face([v(s * x, y0, z0), v(s * x, y1, z0), v(s * x, y1, z1)], v(s, 0, 0));
    }
    const run1 = steps * run, rise1 = steps * rise, t = o.slab;
    if (t === undefined) { this.flanks(x, run1, rise1, o.under ?? 0); return; }
    // Where nobody can stand under it, it is solid down to the ground: people walk into a wedge like that and do not find out of it.
    const low = Math.min(steps, Math.ceil((175 + t) / rise)); this.with({ mat: this.look.mat }).flanks(x, low * run, low * rise, o.under ?? 60);
    for (const s of [-1, 1]) this.face([v(s * x, -t, 0), v(s * x, 0, 0), v(s * x, rise1, run1), v(s * x, rise1 - t, run1)], v(s, 0, 0));
    this.face([v(-x, -t, 0), v(x, -t, 0), v(x, rise1 - t, run1), v(-x, rise1 - t, run1)], v(0, -1, 0.1));
    this.face([v(-x, rise1 - t, run1), v(x, rise1 - t, run1), v(x, rise1, run1), v(-x, rise1, run1)], v(0, 0, 1));
  }
  /** Winding stairs round the Y axis, wedge treads between two radii. */
  spiral(r0: number, r1: number, steps: number, rise: number, radPerStep: number, start = 0): void {
    const risers = this.with({ collide: rise > 78 }), p = (r: number, a: number, y: number): Vec3 => v(Math.sin(a) * r, y, Math.cos(a) * r);
    for (let i = 0; i < steps; i++) {
      const a = start + i * radPerStep, b = a + radPerStep, y0 = i * rise, y1 = y0 + rise, under = y1 - Math.max(rise, 40);
      this.face([p(r0, a, y1), p(r1, a, y1), p(r1, b, y1), p(r0, b, y1)], v(0, 1, 0));
      this.face([p(r0, a, under), p(r1, a, under), p(r1, b, under), p(r0, b, under)], v(0, -1, 0));
      risers.face([p(r0, a, y0), p(r1, a, y0), p(r1, a, y1), p(r0, a, y1)], sub(p(r1, a, 0), p(r1, b, 0)));
      for (const [r, s] of [[r0, -1], [r1, 1]] as const) if (r > 0) risers.face([p(r, a, under), p(r, b, under), p(r, b, y1), p(r, a, y1)], mul(p(1, (a + b) / 2, 0), s));
    }
  }
  /** A wall panel standing on y = 0 across X, `t` thick, with doors and windows cut in it. Doors start at the height given. */
  wall(w: number, h: number, t: number, openings: readonly Opening[] = [], inside?: Partial<Look>): void {
    const pass = (brush: Brush, holes: readonly Opening[]): void => {
      const xs = [...new Set([-w / 2, w / 2, ...holes.flatMap(o => [o.x - o.w / 2, o.x + o.w / 2])])].sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i]!, x1 = xs[i + 1]!, mid = (x0 + x1) / 2;
        let y = 0;
        const gaps = holes.filter(o => Math.abs(o.x - mid) < o.w / 2).sort((a, b) => a.y - b.y);
        const piece = (y0: number, y1: number): void => {
          if (y1 - y0 < 1) return;
          brush.face([v(x0, y0, t / 2), v(x1, y0, t / 2), v(x1, y1, t / 2), v(x0, y1, t / 2)], v(0, 0, 1));
          (inside ? brush.with(inside) : brush).with({ collide: brush.look.collide, draw: brush.look.draw })
            .face([v(x0, y0, -t / 2), v(x1, y0, -t / 2), v(x1, y1, -t / 2), v(x0, y1, -t / 2)], v(0, 0, -1));
        };
        for (const g of gaps) { piece(y, g.y); y = g.y + g.h; }
        piece(y, h);
      }
    };
    pass(this.with({ collide: false }), openings);
    pass(this.with({ draw: false }), openings.filter(o => o.kind === 'open'));
    for (const o of openings) {
      const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, y0 = o.y, y1 = o.y + o.h, z = t / 2, b = this.with({ collide: o.kind === 'open', shade: this.look.shade * 0.8 });
      b.face([v(x0, y0, -z), v(x0, y0, z), v(x0, y1, z), v(x0, y1, -z)], v(1, 0, 0));
      b.face([v(x1, y0, -z), v(x1, y0, z), v(x1, y1, z), v(x1, y1, -z)], v(-1, 0, 0));
      b.face([v(x0, y1, -z), v(x1, y1, -z), v(x1, y1, z), v(x0, y1, z)], v(0, -1, 0));
      b.face([v(x0, y0, -z), v(x1, y0, -z), v(x1, y0, z), v(x0, y0, z)], v(0, 1, 0));
      if (o.kind === 'glass') this.with({ mat: 'glass', collide: false, tint: [1, 1, 1], tex: 220 }).at(o.x, o.y, 0).sheet(o.w, o.h);
    }
    for (const s of [-1, 1]) this.face([v(s * w / 2, 0, -t / 2), v(s * w / 2, 0, t / 2), v(s * w / 2, h, t / 2), v(s * w / 2, h, -t / 2)], v(s, 0, 0));
    this.face([v(-w / 2, h, -t / 2), v(w / 2, h, -t / 2), v(w / 2, h, t / 2), v(-w / 2, h, t / 2)], v(0, 1, 0));
  }
  /** A block w x h x d with a round-topped passage along Z. */
  arch(w: number, h: number, d: number, ow: number, oh: number, n = 6): void {
    const spring = Math.max(oh - ow / 2, oh * 0.35), curve: P2[] = [[-ow / 2, 0]];
    for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n); curve.push([Math.cos(a) * ow / 2, spring + Math.sin(a) * (oh - spring)]); }
    curve.push([ow / 2, 0]);
    for (const s of [-1, 1]) {
      const z = s * d / 2;
      this.face([v(-w / 2, 0, z), v(-ow / 2, 0, z), v(-ow / 2, h, z), v(-w / 2, h, z)], v(0, 0, s));
      this.face([v(w / 2, 0, z), v(ow / 2, 0, z), v(ow / 2, h, z), v(w / 2, h, z)], v(0, 0, s));
      for (let i = 1; i + 2 < curve.length; i++) {
        const [x0, y0] = curve[i]!, [x1, y1] = curve[i + 1]!;
        this.face([v(x0, y0, z), v(x1, y1, z), v(x1, h, z), v(x0, h, z)], v(0, 0, s));
      }
      this.face([v(s * w / 2, 0, -d / 2), v(s * w / 2, 0, d / 2), v(s * w / 2, h, d / 2), v(s * w / 2, h, -d / 2)], v(s, 0, 0));
    }
    const under = this.with({ shade: this.look.shade * 0.75 });
    for (let i = 0; i + 1 < curve.length; i++) {
      const [x0, y0] = curve[i]!, [x1, y1] = curve[i + 1]!;
      under.face([v(x0, y0, -d / 2), v(x1, y1, -d / 2), v(x1, y1, d / 2), v(x0, y0, d / 2)], v(-(x0 + x1) / 2 || 0, spring * 0.5 - (y0 + y1) / 2, 0));
    }
    this.face([v(-w / 2, h, -d / 2), v(w / 2, h, -d / 2), v(w / 2, h, d / 2), v(-w / 2, h, d / 2)], v(0, 1, 0));
  }
  /**
   * A closed outline ([sideways, up], anticlockwise with sideways to the right and the path coming at you) dragged along a path.
   * Used for slides, tongues, rails, rainbows. Faces the outside of the outline unless `inward`.
   */
  sweep(path: readonly Vec3[], section: readonly P2[], o: SweepOptions = {}): void {
    const last = path.length - 1, m = section.length, frames: Vec3[][] = [];
    const ahead = Array.from({ length: last + 1 }, (_, k) => norm(sub(path[Math.min(k + 1, last)]!, path[Math.max(k - 1, 0)]!))), slanted = ahead.find(f => Math.abs(f.y) < 0.9);
    // A path that sets off straight up starts with the up it will have once it leans, or the first bend would wring it out.
    let u = slanted ? sub(v(0, 1, 0), mul(slanted, slanted.y)) : v(0, 0, 1);
    for (let k = 0; k <= last; k++) {
      const f = ahead[k]!, t = k / last, g = o.grow ? o.grow(t) : 1, r = o.roll ? o.roll(t) : 0;
      // Up is up, except where the path is nearly vertical: there it is dragged along, so that loops do not flip.
      u = Math.abs(f.y) < 0.9 ? norm(sub(v(0, 1, 0), mul(f, f.y))) : norm(sub(u, mul(f, dot(u, f))));
      const s = cross(u, f), c = Math.cos(r), n = Math.sin(r);
      frames.push(section.map(([a, b]) => add(path[k]!, add(mul(s, (a * c - b * n) * g), mul(u, (b * c + a * n) * g)))));
    }
    let around = [0], along = [0];
    for (let j = 0; j < m; j++) around.push(around[j]! + Math.hypot(section[(j + 1) % m]![0] - section[j]![0], section[(j + 1) % m]![1] - section[j]![1]));
    for (let k = 0; k < last; k++) along.push(along[k]! + len(sub(path[k + 1]!, path[k]!)));
    const kk = this.size / this.look.tex;
    around = around.map(x => x * kk); along = along.map(x => x * kk);
    const flip = o.inward ? -1 : 1;
    this.patch(last, m, (k, j) => frames[k]![j % m]!, (_p, k, j) => {
      const a = frames[k]![j]!, b = frames[k]![(j + 1) % m]!, c = frames[k + 1]![(j + 1) % m]!;
      return mul(cross(sub(b, a), sub(c, b)), flip);
    }, (k, j) => [around[j]!, along[k]!]);
    if (o.caps ?? true) {
      this.face(frames[0]!, mul(sub(path[1]!, path[0]!), -flip));
      this.face(frames[last]!, mul(sub(path[last]!, path[last - 1]!), flip));
    }
  }
  /** Round pipe along a path. */
  tube(path: readonly Vec3[], r: number, n = 8, o: SweepOptions = {}): void {
    this.sweep(path, Array.from({ length: n }, (_, i): P2 => [Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r]), o);
  }
  /** Empty picture frame or billboard on z = 0: a rim round a flat panel, both sides. Stands on y = 0. */
  billboard(w: number, h: number, rim: number, panel: Partial<Look>, t = 40): void {
    for (const s of [-1, 1]) this.at(s * (w / 2 - rim / 2), 0, 0).box(rim, h, t);
    for (const y of [0, h - rim]) this.at(0, y, 0).box(w - rim * 2, rim, t, { skip: 'lr' });
    this.with(panel).at(0, rim, 0).box(w - rim * 2, h - rim * 2, t * 0.5, { skip: 'lrt', bottom: false });
  }
  /**
   * A cave: everything where `inside(x, z)` is negative gets a floor, a ceiling and a wall round it. The outline is rounded to where
   * `inside` is zero, so pass something distance-like. `sky(x, z)` leaves the ceiling out, `door(x, z)` leaves out bits of wall.
   * `tips` are the points of wedges: too narrow for the grid, so the last bit is drawn exactly, down to a real corner.
   * Returns the exact height of the floor made, for putting things on it.
   */
  cavern(o: {
    x0: number; z0: number; x1: number; z1: number; cell: number;
    inside: (x: number, z: number) => number; floor: (x: number, z: number) => number; ceil: (x: number, z: number) => number;
    floorLook?: (x: number, z: number, y: number) => Partial<Look>; ceilLook?: Partial<Look>; wallLook?: (x: number, z: number) => Partial<Look>;
    sky?: (x: number, z: number) => boolean; door?: (x: number, z: number) => boolean; hole?: (x: number, z: number) => boolean;
    /** How far the middle of a wall leans out. */
    bulge?: number;
    tips?: readonly { x: number; z: number }[];
  }): (x: number, z: number) => number {
    const nx = Math.round((o.x1 - o.x0) / o.cell), nz = Math.round((o.z1 - o.z0) / o.cell), cx = (i: number): number => o.x0 + (i + 0.5) * o.cell, cz = (j: number): number => o.z0 + (j + 0.5) * o.cell;
    const open = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < nx && j < nz && o.inside(cx(i), cz(j)) < 0;
    const cache = new Map<number, { x: number; z: number; f: Vec3; c: Vec3 }>();
    const at = (i: number, j: number): { x: number; z: number; f: Vec3; c: Vec3 } => {
      const id = i * 1000 + j;
      let hit = cache.get(id);
      if (!hit) {
        let x = o.x0 + i * o.cell, z = o.z0 + j * o.cell;
        const count = [open(i - 1, j - 1), open(i, j - 1), open(i - 1, j), open(i, j)].filter(Boolean).length;
        if (count > 0 && count < 4) {
          const e = 20, d = o.inside(x, z), gx = (o.inside(x + e, z) - o.inside(x - e, z)) / (2 * e), gz = (o.inside(x, z + e) - o.inside(x, z - e)) / (2 * e), g = Math.hypot(gx, gz);
          if (g > 0.05) { const m = clamp(d / g, -o.cell * 0.42, o.cell * 0.42); x -= gx / g * m; z -= gz / g * m; }
        }
        cache.set(id, hit = { x, z, f: v(x, o.floor(x, z), z), c: v(x, o.ceil(x, z), z) });
      }
      return hit;
    };
    type Corner = ReturnType<typeof at>;
    const up = v(0, 1, 0), down = v(0, -1, 0), ceil = this.with({ ...o.ceilLook }), floors: Vec3[][] = [], blunt: { p: Corner; r: Corner; tip: Corner; look: Brush }[] = [];
    const tips = (o.tips ?? []).map(t => ({ x: t.x, z: t.z, f: v(t.x, o.floor(t.x, t.z), t.z), c: v(t.x, o.ceil(t.x, t.z), t.z) }));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (!open(i, j)) continue;
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], mx = cx(i), mz = cz(j);
      if (!o.hole?.(mx, mz)) {
        const fb = o.floorLook ? this.with(o.floorLook(mx, mz, q[0]!.f.y)) : this;
        for (const t of [[q[0]!.f, q[1]!.f, q[2]!.f], [q[0]!.f, q[2]!.f, q[3]!.f]]) { fb.face(t, up); floors.push(t); }
      }
      if (!o.sky?.(mx, mz)) { ceil.face([q[0]!.c, q[1]!.c, q[2]!.c], down); ceil.face([q[0]!.c, q[2]!.c, q[3]!.c], down); }
      for (const [a, b, ni, nj] of [[0, 1, 0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]] as const) {
        if (open(i + ni, j + nj)) continue;
        const p = q[a]!, r = q[b]!, wx = (p.x + r.x) / 2, wz = (p.z + r.z) / 2;
        if (o.door?.(wx, wz)) continue;
        const g0 = 25, inward = v(o.inside(wx - g0, wz) - o.inside(wx + g0, wz), 0, o.inside(wx, wz - g0) - o.inside(wx, wz + g0)), tip = tips.find(t => Math.hypot(t.x - wx, t.z - wz) < o.cell * 2.6), lean = tip ? 0 : o.bulge ?? 0;
        if (tip && Math.abs((r.x - p.x) * (tip.z - p.z) - (r.z - p.z) * (tip.x - p.x)) > o.cell * o.cell * 0.12) { blunt.push({ p, r, tip, look: o.floorLook ? this.with(o.floorLook(mx, mz, p.f.y)) : this }); continue; }
        const side = o.wallLook ? this.with(o.wallLook(wx, wz)) : this;
        if (lean === 0) { side.face([p.f, r.f, r.c], inward); side.face([p.f, r.c, p.c], inward); continue; }
        const push = (s: Corner): Vec3 => {
          if (tips.some(t => Math.hypot(t.x - s.x, t.z - s.z) < o.cell * 3.2)) return mix(s.f, s.c, 0.45);
          const m = mix(s.f, s.c, 0.45), k = hash3(Math.round(s.x), 7, Math.round(s.z)), gx = o.inside(s.x + 20, s.z) - o.inside(s.x - 20, s.z), gz = o.inside(s.x, s.z + 20) - o.inside(s.x, s.z - 20), g = Math.hypot(gx, gz) || 1;
          return v(m.x + gx / g * lean * k, m.y, m.z + gz / g * lean * k);
        };
        const pm = push(p), rm = push(r);
        for (const [a, b, c] of [[p.f, r.f, rm], [p.f, rm, pm], [pm, rm, r.c], [pm, r.c, p.c]]) side.face([a!, b!, c!], inward);
      }
    }
    // The blunt end of a wedge is replaced by a fan to its tip; only the outermost two edges of the fan are walls.
    const uses = (c: Corner): number => blunt.filter(b => b.p === c || b.r === c).length;
    for (const { p, r, tip, look } of blunt) {
      look.face([p.f, r.f, tip.f], up); floors.push([p.f, r.f, tip.f]); if (!o.sky?.(tip.x, tip.z)) ceil.face([p.c, r.c, tip.c], down);
      for (const [c, other] of [[p, r], [r, p]] as const) if (uses(c) === 1) (o.wallLook ? this.with(o.wallLook(c.x, c.z)) : this).face([c.f, tip.f, tip.c, c.c], sub(other.f, c.f));
    }
    return (x, z) => {
      for (const [a, b, c] of floors as [Vec3, Vec3, Vec3][]) {
        const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z), s = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det, t = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
        if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) return s * a.y + t * b.y + (1 - s - t) * c.y;
      }
      throw new Error(`No cave floor at ${x}, ${z}`);
    };
  }
}

// ---------------------------------------------------------------- warps: nothing here is straight

/** Lean: x and z slide by this much per unit of height. */
export const lean = (dx: number, dz: number): Warp => p => v(p.x + dx * p.y, p.y, p.z + dz * p.y);
/** Fat in the middle: 1 + amount at half of height h. */
export const bulge = (h: number, amount: number): Warp => p => { const k = 1 + amount * Math.sin(clamp(p.y / h) * Math.PI); return v(p.x * k, p.y, p.z * k); };
/** Turns round the Y axis on the way up: `angle` at height h. */
export const twist = (h: number, angle: number): Warp => p => { const a = angle * p.y / h, c = Math.cos(a), s = Math.sin(a); return v(p.x * c + p.z * s, p.y, p.z * c - p.x * s); };
/** Bends the upright over towards yaw 0 (+Z): a column of height h ends up leaning by `angle`. */
export const bend = (h: number, angle: number): Warp => p => {
  if (p.y <= 0 || angle === 0) return p;
  const r = h / angle, a = Math.min(p.y, h) / r, over = Math.max(0, p.y - h), c = Math.cos(a), s = Math.sin(a);
  return v(p.x, (r - p.z) * s + over * c, r - (r - p.z) * c + over * s);
};
/** Shoves every point about, the same point always the same way, so that nothing comes apart. */
export const jitter = (amount: number, seed = 0): Warp => p => {
  const x = Math.round(p.x), y = Math.round(p.y), z = Math.round(p.z);
  return v(p.x + (hash3(x, y + seed, z) - 0.5) * 2 * amount, p.y + (hash3(x, y + seed + 91, z) - 0.5) * 2 * amount, p.z + (hash3(x + 37, y + seed, z) - 0.5) * 2 * amount);
};
/** Several warps, first one first. */
export const all = (...warps: Warp[]): Warp => p => warps.reduce((q, f) => f(q), p);
