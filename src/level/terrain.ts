/**
 * The land: one heightfield over the whole square, sea bed included, so that there is a floor everywhere.
 * Districts shape it first (raise, plateau, road, hole, paint), then it is baked into a jittered 300-unit grid, and from then on
 * `ground(x, z)` is the exact height of the triangles the player will stand on.
 */
import type { MaterialId, SurfaceId, Vec3 } from '../contracts.ts';
import { clamp, lerp, smoothstep } from '../math.ts';
import { alongPath, hash3, noise2, v } from './geo.ts';
import type { Brush } from './kit.ts';

export const HALF = 15000;
export const CELL = 300;
export const SEA_BED = -1600;
const N = (HALF * 2) / CELL;
/** What becomes of a cell: sea bed and part of a big square; done; first of four that are one, to the eye and to the feet; taken by one of those; the same, to the feet only. */
const DEEP = 1, DONE = 2, WIDE = 3, TAKEN = 4, FIRM = 5, LOOKS = 6;
/** Bumps smaller than this may be ironed out. */
const UNEVEN = 20;

type Shape = (x: number, z: number, h: number) => number;
export interface Paint { mat: MaterialId; surface?: SurfaceId; tint?: readonly [number, number, number] }
/** Looks at a triangle: middle, height, and how flat it is (normal.y). Return null to leave it to the next one. */
type Painter = (x: number, z: number, y: number, flat: number) => Paint | null;

export interface Oval { x: number; z: number; rx: number; rz?: number; /** Radians, turning +X towards -Z. */ rot?: number }
/** Below 1 inside an oval, 1 on its rim. */
export function ovalAt(o: Oval, x: number, z: number): number {
  const c = Math.cos(o.rot ?? 0), s = Math.sin(o.rot ?? 0), dx = x - o.x, dz = z - o.z;
  return Math.hypot((dx * c - dz * s) / o.rx, (dx * s + dz * c) / (o.rz ?? o.rx));
}

export class Land {
  private shapes: Shape[] = [];
  private painters: Painter[] = [];
  private holes: { x0: number; z0: number; x1: number; z1: number }[] = [];
  private px = new Float32Array((N + 1) * (N + 1));
  private py = new Float32Array((N + 1) * (N + 1));
  private pz = new Float32Array((N + 1) * (N + 1));
  private baked = false;

  // ------------------------------------------------------------ shaping, in the order called
  shape(f: Shape): void { this.shapes.push(f); }
  /** Flatten towards `h` inside the oval; `edge` is how many units the slope outside it takes. */
  plateau(o: Oval, h: number, edge: number, rough = 0): void {
    const r = Math.min(o.rx, o.rz ?? o.rx);
    this.shape((x, z, was) => {
      const wobble = rough ? rough * noise2(x / 700, z / 700, 5) : 0;
      return lerp(h, was, smoothstep(0, edge, (ovalAt(o, x, z) - 1) * r + wobble));
    });
  }
  /** Flatten a rectangle. */
  pad(x0: number, z0: number, x1: number, z1: number, h: number, edge: number): void {
    this.shape((x, z, was) => lerp(h, was, smoothstep(0, edge, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)))));
  }
  mound(x0: number, z0: number, r: number, h: number): void {
    this.shape((x, z, was) => was + h * (1 - smoothstep(0, r, Math.hypot(x - x0, z - z0))));
  }
  /** A path. Points with a height set the ground to it; without, the ground keeps its height and is only painted. */
  road(points: readonly { x: number; z: number; y?: number }[], width: number, edge: number, paint: Paint | null): void {
    const reach = width / 2 + edge + 60, xs = points.map(p => p.x), zs = points.map(p => p.z);
    const box = [Math.min(...xs) - reach, Math.max(...xs) + reach, Math.min(...zs) - reach, Math.max(...zs) + reach] as const;
    const far = (x: number, z: number): boolean => x < box[0] || x > box[1] || z < box[2] || z > box[3];
    if (points.every(p => p.y !== undefined)) {
      this.shape((x, z, was) => {
        if (far(x, z)) return was;
        const { d, t } = alongPath(points, x, z);
        if (d > width / 2 + edge) return was;
        const i = Math.min(Math.floor(t), points.length - 2), y = lerp(points[i]!.y!, points[i + 1]!.y!, t - i);
        return lerp(y, was, smoothstep(width / 2, width / 2 + edge, d));
      });
    }
    if (paint) this.paint((x, z) => (!far(x, z) && alongPath(points, x, z).d < width / 2 + 60 * noise2(x / 300, z / 300, 9) ? paint : null));
  }
  paint(f: Painter): void { this.painters.push(f); }
  /** Leave the ground out of a rectangle on the grid. Whatever fills it has to bring its own floor. */
  hole(x0: number, z0: number, x1: number, z1: number): void {
    for (const c of [x0, z0, x1, z1]) if (c % CELL !== 0) throw new Error(`Terrain hole edges lie on multiples of ${CELL}, got ${c}`);
    this.holes.push({ x0, z0, x1, z1 });
  }
  /** Height by the formula, before baking. */
  formula(x: number, z: number): number { return this.shapes.reduce((h, f) => f(x, z, h), 0); }

  // ------------------------------------------------------------ baking
  private inHole(x: number, z: number): boolean { return this.holes.some(h => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1); }
  bake(): void {
    const raw = new Float32Array((N + 1) * (N + 1));
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) raw[i * (N + 1) + j] = this.formula(i * CELL - HALF, j * CELL - HALF);
    const deep = (i: number, j: number): boolean => i < 0 || j < 0 || i > N || j > N || raw[i * (N + 1) + j]! <= SEA_BED + 0.5;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const id = i * (N + 1) + j;
      let x = i * CELL - HALF, z = j * CELL - HALF;
      let still = i === 0 || j === 0 || i === N || j === N || this.holes.some(h => x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1);
      // Deep sea is merged into big squares, which only fit together if their corners stay put.
      for (let a = -1; a <= 1 && !still; a++) for (let b = -1; b <= 1 && !still; b++) still = deep(i + a, j + b);
      if (!still) { x += (hash3(i, 1, j) - 0.5) * 120; z += (hash3(i, 2, j) - 0.5) * 120; }
      this.px[id] = x; this.pz[id] = z; this.py[id] = still ? raw[id]! : this.formula(x, z);
    }
    this.baked = true;
  }
  private corner(i: number, j: number): Vec3 { const id = i * (N + 1) + j; return v(this.px[id]!, this.py[id]!, this.pz[id]!); }
  /** Which way a cell is folded: along the flatter diagonal, so ridges and gullies stay whole. */
  private folded(i: number, j: number, w = 1): [Vec3, Vec3, Vec3, Vec3, Vec3, Vec3] {
    const a = this.corner(i, j), b = this.corner(i + w, j), c = this.corner(i + w, j + w), d = this.corner(i, j + w);
    return Math.abs(a.y - c.y) < Math.abs(b.y - d.y) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
  }
  /** Exact height of the terrain, or of the sea bed. Inside a hole: the height its rim would have. */
  ground = (x: number, z: number): number => {
    if (!this.baked) throw new Error('ground() before the land was baked');
    const ci = clamp(Math.floor((x + HALF) / CELL), 0, N - 1), cj = clamp(Math.floor((z + HALF) / CELL), 0, N - 1);
    for (const [di, dj] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const t = this.folded(i, j);
      for (const k of [0, 3]) {
        const a = t[k]!, b = t[k + 1]!, c = t[k + 2]!;
        const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
        const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det, w = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
        if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) return u * a.y + w * b.y + (1 - u - w) * c.y;
      }
    }
    return this.formula(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF));
  };
  /** Pour the land into a sink (once: it also rounds off the deep slopes): both what is drawn and what is stood on. */
  build(brush: Brush): void {
    const flat = new Uint8Array(N * N), height = (i: number, j: number): number => this.py[i * (N + 1) + j]!;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++)
      flat[i * N + j] = [height(i, j), height(i + 1, j), height(i, j + 1), height(i + 1, j + 1)].every(h => h <= SEA_BED + 0.5) ? DEEP : 0;
    // Big flat pieces of sea bed first, up to 3000 across.
    const sea = brush.with({ mat: 'sand', grime: 0, shade: 0.62, tex: 600 });
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      if (flat[i * N + j] !== DEEP) continue;
      let w = 1, d = 1;
      while (w < 10 && i + w < N && flat[(i + w) * N + j] === DEEP) w++;
      grow: while (d < 10 && j + d < N) { for (let k = 0; k < w; k++) if (flat[(i + k) * N + j + d] !== DEEP) break grow; d++; }
      for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) flat[(i + a) * N + j + b] = DONE;
      const x0 = i * CELL - HALF, z0 = j * CELL - HALF, x1 = x0 + w * CELL, z1 = z0 + d * CELL;
      sea.face([v(x0, SEA_BED, z0), v(x1, SEA_BED, z0), v(x1, SEA_BED, z1), v(x0, SEA_BED, z1)], v(0, 1, 0));
    }
    const up = v(0, 1, 0);
    this.coarsen(flat);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const code = flat[i * N + j]!, wide = code === WIDE;
      if (code === TAKEN || code === DONE) continue;
      const mx = (i + 0.5) * CELL - HALF, mz = (j + 0.5) * CELL - HALF;
      if (this.inHole(mx, mz)) continue;
      // Level ground: small triangles to look at, two big ones to stand on.
      if (code === FIRM) for (const k of [0, 3]) { const t = this.folded(i, j, 2); brush.with({ draw: false }).face([t[k]!, t[k + 1]!, t[k + 2]!], up); }
      const t = this.folded(i, j, wide ? 2 : 1), collide = code !== FIRM && code !== LOOKS;
      let cliff = false;
      for (const k of [0, 3]) {
        const a = t[k]!, b = t[k + 1]!, c = t[k + 2]!, x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
        const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y), ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z), nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        const steep = Math.abs(ny) / Math.hypot(nx, ny, nz);
        cliff ||= steep < 0.27;
        const look = this.look(x, z, y, steep);
        // Hollows are darker than ridges; anything under water goes blue-black with depth.
        const s = 1 - clamp(-y / 1700, 0, 0.42), r = 420, rough = (this.near(x + r, z) + this.near(x - r, z) + this.near(x, z + r) + this.near(x, z - r)) / 4 - y;
        brush.with({ collide, mat: look.mat, surface: look.surface ?? 'default', tint: look.tint ?? [1, 1, 1], grime: 0, jag: 0.055, shade: s * (0.93 - clamp(rough / 420, -0.07, 0.3)) }).face([a, b, c], up);
      }
      if (cliff) {
        // To the sim this is a wall, and a wall is not a floor: put one at the foot of it, so that whoever comes over the edge has something to fall on to.
        const w = wide ? 2 : 1, q = [this.corner(i, j), this.corner(i + w, j), this.corner(i + w, j + w), this.corner(i, j + w)], y = Math.min(...q.map(p => p.y)) - 1;
        brush.with({ draw: false, invisible: true }).face(q.map(p => v(p.x, y, p.z)), up);
      }
    }
  }
  private look(x: number, z: number, y: number, steep: number): Paint {
    for (let p = this.painters.length - 1; p >= 0; p--) { const look = this.painters[p]!(x, z, y, steep); if (look) return look; }
    throw new Error(`No painter for the ground at ${x}, ${z}`);
  }
  /**
   * Cells of twice the size where nobody can tell: the slope under the sea, and, to the feet only, level ground. Corners on their edges are moved
   * on to the edge, so nothing gapes.
   */
  private coarsen(flat: Uint8Array): void {
    const n = N + 1, wide = (i: number, j: number): boolean => {
      if (i < 0 || j < 0 || i + 2 > N || j + 2 > N) return false;
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) if (flat[(i + a) * N + j + b]) return false;
      for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) if (this.py[(i + a) * n + j + b]! > -260) return this.even(i, j);
      return true;
    };
    const middle = (m: number, a: number, b: number): void => { for (const f of [this.px, this.py, this.pz]) f[m] = (f[a]! + f[b]!) / 2; };
    const cells: [number, number][] = [];
    for (let i = 0; i < N; i += 2) for (let j = 0; j < N; j += 2) if (wide(i, j)) cells.push([i, j]);
    for (const [i, j] of cells) {
      const at = (a: number, b: number): number => (i + a) * n + j + b;
      middle(at(1, 0), at(0, 0), at(2, 0)); middle(at(1, 2), at(0, 2), at(2, 2)); middle(at(0, 1), at(0, 0), at(0, 2)); middle(at(2, 1), at(2, 0), at(2, 2));
      const [p, q] = Math.abs(this.py[at(0, 0)]! - this.py[at(2, 2)]!) < Math.abs(this.py[at(2, 0)]! - this.py[at(0, 2)]!) ? [at(0, 0), at(2, 2)] : [at(2, 0), at(0, 2)];
      middle(at(1, 1), p, q); // the fold of the big cell, so that ground() still tells the truth
      const plain = this.py[at(1, 1)]! < -260; // on land the big ones would leave slits: corners are snapped to the pixels one by one
      flat[i * N + j] = plain ? WIDE : FIRM; for (const [a, b] of [[1, 0], [0, 1], [1, 1]] as const) flat[(i + a) * N + j + b] = plain ? TAKEN : LOOKS;
    }
  }
  /** Are these two by two cells as good as flat, and away from any hole? */
  private even(i: number, j: number): boolean {
    const o = this.corner(i, j), p = this.corner(i + 2, j), q = this.corner(i, j + 2), r = this.corner(i + 2, j + 2);
    if (this.holes.some(h => r.x > h.x0 - CELL && o.x < h.x1 + CELL && r.z > h.z0 - CELL && o.z < h.z1 + CELL)) return false;
    for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) if (Math.abs(this.corner(i + a, j + b).y - lerp(lerp(o.y, p.y, a / 2), lerp(q.y, r.y, a / 2), b / 2)) > UNEVEN) return false;
    const [first, ...rest] = this.looks(i, j);
    return rest.every(l => l.surface === first!.surface);
  }
  /** What the eight triangles of two by two cells are painted with. */
  private looks(i: number, j: number): Paint[] {
    return [0, 1].flatMap(a => [0, 1].flatMap(b => {
      const t = this.folded(i + a, j + b);
      return [0, 3].map(k => { const e = t[k]!, f = t[k + 1]!, g = t[k + 2]!; return this.look((e.x + f.x + g.x) / 3, (e.z + f.z + g.z) / 3, (e.y + f.y + g.y) / 3, 0.99); });
    }));
  }
  /** Height at the nearest grid corner: cheap, for shading. */
  private near(x: number, z: number): number {
    return this.py[clamp(Math.round((x + HALF) / CELL), 0, N) * (N + 1) + clamp(Math.round((z + HALF) / CELL), 0, N)]!;
  }
}
