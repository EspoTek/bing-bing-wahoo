/**
 * The world as physics sees it: one-sided triangles in a grid that repeats every PU units, plus a few moving bodies.
 *
 * Everything takes TRUE coordinates and wraps x and z itself, so the same query works in every parallel universe.
 * Nothing here is swept: these are tests of a position. Skipping over things is what makes the glitches work, and it is up to
 * steps.ts to decide which positions are legal.
 *
 * Triangles are sorted by their normal: floor (up), ceiling (down), wall (the rest). Only the front of a triangle exists.
 */
import { PU, wrapPU, type CollisionTri, type SurfaceId, type Vec3, type WaterBox } from '../contracts.ts';

const FLOOR = 0, WALL = 1, CEIL = 2;
/** |normal.y| below this is a wall: steeper than about 76 degrees. Leaning houses still have walls. */
const WALL_NY = 0.24;
/** Below this a wall is upright, and nothing is over or under it. */
const LEAN = 1e-4;
const CELL = 256;
const N = PU / CELL;
const HALF = PU / 2;
/** Walls are listed in every cell they can push a player from. */
const WALL_MARGIN = 60;
/** Floors reach this far past their edges, so that seams between meshes are not holes. */
const SEAM = 0.5;
/** Rays look no further than this. */
const MAX_RAY = PU;

// One triangle in FaceSet.data: a b c (0-8), normal (9-11), plane offset (12), lowest and highest y (13, 14).
const STRIDE = 15;

/** Triangles unpacked for speed. */
class FaceSet {
  readonly data: Float64Array;
  readonly kind: Uint8Array;
  readonly tris: readonly CollisionTri[];
  /** Indices by kind, tallest first, so that queries can stop early. */
  readonly byKind: readonly [Int32Array, Int32Array, Int32Array];
  constructor(tris: readonly CollisionTri[]) {
    this.tris = tris;
    const d = this.data = new Float64Array(tris.length * STRIDE);
    this.kind = new Uint8Array(tris.length);
    tris.forEach(({ a, b, c }, i) => {
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      d.set([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, nx, ny, nz, -(nx * a.x + ny * a.y + nz * a.z), Math.min(a.y, b.y, c.y), Math.max(a.y, b.y, c.y)], i * STRIDE);
      this.kind[i] = ny > WALL_NY ? FLOOR : ny < -WALL_NY ? CEIL : WALL;
    });
    const pick = (kind: number): Int32Array => {
      const list: number[] = [];
      for (let i = 0; i < tris.length; i++) if (this.kind[i] === kind) list.push(i);
      return Int32Array.from(list.sort((p, q) => d[q * STRIDE + 14]! - d[p * STRIDE + 14]! || p - q));
    };
    this.byKind = [pick(FLOOR), pick(WALL), pick(CEIL)];
  }
}

/** Triangles without an area have no front to collide with. */
const flatten = (tris: readonly CollisionTri[]): CollisionTri[] => tris.filter(t => {
  const ux = t.b.x - t.a.x, uy = t.b.y - t.a.y, uz = t.b.z - t.a.z, vx = t.c.x - t.a.x, vy = t.c.y - t.a.y, vz = t.c.z - t.a.z;
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-3;
});

/**
 * A solid thing that moves: a platform or a crate. Always in universe 0; seen from all of them.
 * Its triangles never move. Questions are asked in its own space instead, which costs nothing until somebody is near.
 */
export class Body {
  /** False: nothing touches it (a crate in someone's hands). */
  solid = true;
  x = 0; y = 0; z = 0; yaw = 0;
  /** Where it was one tick ago, for carrying whoever stands on it. */
  prevX = 0; prevY = 0; prevZ = 0; prevYaw = 0;
  sin = 0; cos = 1;
  readonly faces: FaceSet;
  /** Size of the upright cylinder around it: radius, and how far down and up from its origin. */
  readonly radius: number;
  readonly bottom: number;
  readonly top: number;
  /** Entity this belongs to. */
  readonly id: number;
  constructor(id: number, local: readonly CollisionTri[]) {
    this.id = id;
    this.faces = new FaceSet(flatten(local));
    const points = local.flatMap(t => [t.a, t.b, t.c]);
    this.radius = Math.max(...points.map(p => Math.hypot(p.x, p.z)));
    this.bottom = Math.min(...points.map(p => p.y));
    this.top = Math.max(...points.map(p => p.y));
  }
  /** Put it somewhere. The step from prev* to here is what riders are carried by. */
  moveTo(x: number, y: number, z: number, yaw: number): void {
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.sin = Math.sin(yaw); this.cos = Math.cos(yaw);
  }
  /** How this body's last step moves something that stands on it at a true position. */
  carry(x: number, z: number): { dx: number; dy: number; dz: number; turn: number } {
    const turn = this.yaw - this.prevYaw, c = Math.cos(turn), s = Math.sin(turn);
    const rx = wrapPU(x - this.prevX), rz = wrapPU(z - this.prevZ);
    return { dx: this.x - this.prevX + rx * c + rz * s - rx, dy: this.y - this.prevY, dz: this.z - this.prevZ - rx * s + rz * c - rz, turn };
  }
  /** Forget the last step: this is where it has always been. */
  settle(): void { this.prevX = this.x; this.prevY = this.y; this.prevZ = this.z; this.prevYaw = this.yaw; }

  /** Is a point within `margin` of the cylinder around this? */
  near(x: number, z: number, margin: number): boolean {
    const r = this.radius + margin, dx = wrapPU(x - this.x);
    if (!this.solid || dx > r || dx < -r) return false;
    const dz = wrapPU(z - this.z);
    return dx * dx + dz * dz <= r * r;
  }
  // World to body space and back, for x and z. Heights just shift.
  inX(x: number, z: number): number { return wrapPU(x - this.x) * this.cos - wrapPU(z - this.z) * this.sin; }
  inZ(x: number, z: number): number { return wrapPU(x - this.x) * this.sin + wrapPU(z - this.z) * this.cos; }
  outX(x: number, z: number): number { return x * this.cos + z * this.sin; }
  outZ(x: number, z: number): number { return z * this.cos - x * this.sin; }
}

/** What a floor or ceiling query found. */
export interface Surface {
  y: number;
  nx: number; ny: number; nz: number;
  surface: SurfaceId;
  push: Vec3 | null;
  body: Body | null;
}

export interface WallContact {
  /** Horizontal unit vector away from the wall. */
  nx: number; nz: number;
  /** Highest probe that touched, above the feet. */
  height: number;
  /** Top of the triangle that was touched. */
  top: number;
  surface: SurfaceId;
}
interface WallResult { x: number; z: number; contacts: WallContact[] }
/** Height above the feet, and radius, at which walls are felt. */
export type WallProbe = readonly [height: number, radius: number];

export interface RayHit {
  distance: number;
  x: number; y: number; z: number;
  nx: number; ny: number; nz: number;
  /** False: hit from behind, so the ray started inside something. */
  front: boolean;
  /** Top of the triangle that was hit. */
  top: number;
  surface: SurfaceId;
}
interface RayFilter {
  /** Only walls, or everything. */
  walls?: boolean;
  /** Pass through the backs of triangles. */
  frontOnly?: boolean;
  /** What stops a camera: not what nobody can see, and not crates. */
  visibleOnly?: boolean;
}

/** One list of triangles per cell, packed. */
class CellLists {
  readonly start = new Int32Array(N * N + 1);
  readonly items: Int32Array;
  constructor(faces: FaceSet, kind: number, margin: number) {
    const d = faces.data, members = faces.byKind[kind]!;
    const cells = (i: number, visit: (cell: number) => void): void => {
      const o = i * STRIDE;
      const x0 = cellOf(Math.min(d[o]!, d[o + 3]!, d[o + 6]!) - margin), x1 = cellOf(Math.max(d[o]!, d[o + 3]!, d[o + 6]!) + margin);
      const z0 = cellOf(Math.min(d[o + 2]!, d[o + 5]!, d[o + 8]!) - margin), z1 = cellOf(Math.max(d[o + 2]!, d[o + 5]!, d[o + 8]!) + margin);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) visit(cx * N + cz);
    };
    for (const i of members) cells(i, cell => { this.start[cell + 1]!++; });
    for (let c = 0; c < N * N; c++) this.start[c + 1]! += this.start[c]!;
    this.items = new Int32Array(this.start[N * N]!);
    const next = this.start.slice();
    for (const i of members) cells(i, cell => { this.items[next[cell]!++] = i; });
  }
}
/** Cell row or column of a wrapped coordinate; triangles that touch the seam stay in the last cell. */
const cellOf = (v: number): number => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));

/** Is (x, z) over this floor or under this ceiling, give or take `slack`? */
function covers(d: Float64Array, o: number, x: number, z: number, slack = SEAM): boolean {
  const s = d[o + 10]! > 0 ? 1 : -1;
  const ax = d[o]!, az = d[o + 2]!, bx = d[o + 3]!, bz = d[o + 5]!, cx = d[o + 6]!, cz = d[o + 8]!;
  let ex = bx - ax, ez = bz - az;
  if (s * (ez * (x - ax) - ex * (z - az)) < -slack * (Math.abs(ex) + Math.abs(ez))) return false;
  ex = cx - bx; ez = cz - bz;
  if (s * (ez * (x - bx) - ex * (z - bz)) < -slack * (Math.abs(ex) + Math.abs(ez))) return false;
  ex = ax - cx; ez = az - cz;
  return s * (ez * (x - cx) - ex * (z - cz)) >= -slack * (Math.abs(ex) + Math.abs(ez));
}
const heightAt = (d: Float64Array, o: number, x: number, z: number): number =>
  0 - (d[o + 9]! * x + d[o + 11]! * z + d[o + 12]!) / d[o + 10]!; // 0 -, so that sea level is not -0

/** Best face of a scan so far. One is enough: queries do not nest. */
const best = { y: 0, set: null as FaceSet | null, index: -1, body: null as Body | null };

function scanFloors(set: FaceSet, body: Body | null, items: Int32Array, from: number, to: number, x: number, limit: number, z: number): void {
  const d = set.data, lift = body ? body.y : 0;
  for (let k = from; k < to; k++) {
    const i = items[k]!, o = i * STRIDE;
    if (d[o + 14]! + lift <= best.y) break;
    if (d[o + 13]! + lift > limit || d[o + 10]! < LEAN || !covers(d, o, x, z)) continue;
    const y = heightAt(d, o, x, z) + lift;
    if (y <= limit && y > best.y) { best.y = y; best.set = set; best.index = i; best.body = body; }
  }
}
function scanCeilings(set: FaceSet, body: Body | null, items: Int32Array, from: number, to: number, x: number, limit: number, z: number): void {
  const d = set.data, lift = body ? body.y : 0;
  for (let k = from; k < to; k++) {
    const i = items[k]!, o = i * STRIDE;
    if (d[o + 14]! + lift <= limit) break;
    if (d[o + 13]! + lift >= best.y || !covers(d, o, x, z)) continue;
    const y = heightAt(d, o, x, z) + lift;
    if (y > limit && y < best.y) { best.y = y; best.set = set; best.index = i; best.body = body; }
  }
}
function found(): Surface | null {
  const { set, index, body, y } = best;
  if (!set) return null;
  const o = index * STRIDE, t = set.tris[index]!, nx = set.data[o + 9]!, nz = set.data[o + 11]!;
  return { y, nx: body ? body.outX(nx, nz) : nx, ny: set.data[o + 10]!, nz: body ? body.outZ(nx, nz) : nz, surface: t.surface, push: t.push ?? null, body };
}

/** How far a body may be from a pill that is being pushed about before it is worth asking about. Far more than one pass can push. */
const NEARBY = 2000;

export class CollisionWorld {
  readonly bodies: Body[] = [];
  private readonly nearby: Body[] = [];
  private readonly faces: FaceSet;
  private readonly lists: readonly [CellLists, CellLists, CellLists];
  private readonly waters: readonly WaterBox[];

  constructor(tris: readonly CollisionTri[], waters: readonly WaterBox[]) {
    for (const t of tris) for (const p of [t.a, t.b, t.c]) {
      if (!(Math.abs(p.x) <= HALF && Math.abs(p.z) <= HALF && Number.isFinite(p.y))) {
        throw new Error(`Collision triangle reaches (${p.x}, ${p.y}, ${p.z}), outside one universe (x and z within ${HALF})`);
      }
    }
    this.faces = new FaceSet(flatten(tris));
    this.lists = [new CellLists(this.faces, FLOOR, 1), new CellLists(this.faces, WALL, WALL_MARGIN), new CellLists(this.faces, CEIL, 1)];
    this.waters = waters;
  }

  // ------------------------------------------------------------ floors and ceilings

  /**
   * The highest floor that is no higher than `limit`. Where there is none, a cliff will do: a wall that leans back a little is
   * nothing to stand on, but it does mean that there is ground here and not the end of the world.
   */
  floorBelow(x: number, limit: number, z: number, ignore: Body | null = null): Surface | null {
    return this.highestBelow(FLOOR, x, limit, z, ignore) ?? this.highestBelow(WALL, x, limit, z, ignore);
  }
  private highestBelow(kind: typeof FLOOR | typeof WALL, x: number, limit: number, z: number, ignore: Body | null): Surface | null {
    x = wrapPU(x); z = wrapPU(z);
    best.y = -Infinity; best.set = null;
    const { start, items } = this.lists[kind], cell = cellOf(x) * N + cellOf(z);
    scanFloors(this.faces, null, items, start[cell]!, start[cell + 1]!, x, limit, z);
    for (const b of this.bodies) {
      if (b === ignore || b.y + b.top <= best.y || b.y + b.bottom > limit || !b.near(x, z, SEAM)) continue;
      const list = b.faces.byKind[kind]!;
      scanFloors(b.faces, b, list, 0, list.length, b.inX(x, z), limit, b.inZ(x, z));
    }
    return found();
  }

  /** The lowest ceiling above `limit`. */
  ceilingAbove(x: number, limit: number, z: number, ignore: Body | null = null): Surface | null {
    x = wrapPU(x); z = wrapPU(z);
    best.y = Infinity; best.set = null;
    const { start, items } = this.lists[CEIL], cell = cellOf(x) * N + cellOf(z);
    scanCeilings(this.faces, null, items, start[cell]!, start[cell + 1]!, x, limit, z);
    for (const b of this.bodies) {
      if (b === ignore || b.y + b.top <= limit || b.y + b.bottom >= best.y || !b.near(x, z, 0)) continue;
      const list = b.faces.byKind[CEIL];
      scanCeilings(b.faces, b, list, 0, list.length, b.inX(x, z), limit, b.inZ(x, z));
    }
    return found();
  }

  /** The first water box that contains a point. */
  waterAt(x: number, y: number, z: number): WaterBox | null {
    x = wrapPU(x); z = wrapPU(z);
    for (const w of this.waters) if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ && y >= w.floorY - 60 && y <= w.surfaceY) return w;
    return null;
  }

  // ------------------------------------------------------------ walls

  /** Push an upright pill out of every wall it touches from the front. */
  resolveWalls(x: number, feetY: number, z: number, probes: readonly WallProbe[], ignore: Body | null = null): WallResult {
    const result: WallResult = { x: wrapPU(x), z: wrapPU(z), contacts: [] };
    const baseX = x - result.x, baseZ = z - result.z;
    const { nearby } = this;
    nearby.length = 0;
    for (const b of this.bodies) if (b !== ignore && b.near(result.x, result.z, NEARBY)) nearby.push(b);
    for (let pass = 0; pass < 3; pass++) {
      const before = result.contacts.length;
      let moved = false;
      const { start, items } = this.lists[WALL], cell = cellOf(result.x) * N + cellOf(result.z);
      for (const [height, radius] of probes) {
        const y = feetY + height;
        for (let k = start[cell]!; k < start[cell + 1]!; k++) if (pushOut(this.faces, items[k]!, y, height, radius, result)) moved = true;
        for (const b of nearby) {
          if (y < b.y + b.bottom || y > b.y + b.top || !b.near(result.x, result.z, radius)) continue;
          const own: WallResult = { x: b.inX(result.x, result.z), z: b.inZ(result.x, result.z), contacts: [] }, x0 = own.x, z0 = own.z;
          for (const i of b.faces.byKind[WALL]) if (pushOut(b.faces, i, y - b.y, height, radius, own)) moved = true;
          result.x += b.outX(own.x - x0, own.z - z0); result.z += b.outZ(own.x - x0, own.z - z0);
          for (const c of own.contacts) addContact(result.contacts, { ...c, nx: b.outX(c.nx, c.nz), nz: b.outZ(c.nx, c.nz), top: c.top + b.y });
        }
      }
      if (!moved || (pass > 0 && result.contacts.length === before)) break;
    }
    result.x += baseX; result.z += baseZ;
    return result;
  }

  // ------------------------------------------------------------ rays

  /**
   * Walk a line through the grid and the bodies. `visit` is told about every triangle worth testing; `enter` and `leave` are the part of
   * the line inside the current cell. It returns the fraction beyond which nothing matters any more.
   */
  private walk(ray: Ray, fx: number, fy: number, fz: number, filter: RayFilter, visit: (set: FaceSet, i: number, enter: number, leave: number) => void): void {
    const { dx, dz } = ray, kinds = filter.walls ? WALLS_ONLY : ALL_KINDS;
    let ix = Math.floor((fx + HALF) / CELL), iz = Math.floor((fz + HALF) / CELL), enter = 0;
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    let nextX = dx === 0 ? Infinity : ((ix + (dx > 0 ? 1 : 0)) * CELL - HALF - fx) / dx;
    let nextZ = dz === 0 ? Infinity : ((iz + (dz > 0 ? 1 : 0)) * CELL - HALF - fz) / dz;
    for (;;) {
      const wrapsX = Math.floor(ix / N), wrapsZ = Math.floor(iz / N), leave = Math.min(nextX, nextZ);
      ray.ox = fx - wrapsX * PU; ray.oy = fy; ray.oz = fz - wrapsZ * PU;
      const cell = (ix - wrapsX * N) * N + (iz - wrapsZ * N);
      for (const kind of kinds) {
        const { start, items } = this.lists[kind]!;
        for (let k = start[cell]!; k < start[cell + 1]!; k++) visit(this.faces, items[k]!, enter, leave);
      }
      if (leave >= ray.best) break;
      enter = leave;
      if (nextX < nextZ) { ix += stepX; nextX += CELL / Math.abs(dx); } else { iz += stepZ; nextZ += CELL / Math.abs(dz); }
    }
    for (const b of this.bodies) {
      // Straight line against the cylinder around the body, in the copy nearest to where the ray starts.
      const rx = wrapPU(b.x - fx), rz = wrapPU(b.z - fz), l2 = dx * dx + dz * dz;
      const along = l2 > 0 ? Math.max(0, Math.min(1, (rx * dx + rz * dz) / l2)) : 0;
      if (filter.visibleOnly && b.radius < 100) continue; // the camera does not mind crates
      if (!b.solid || (rx - dx * along) ** 2 + (rz - dz * along) ** 2 > b.radius ** 2) continue;
      ray.body = b;
      ray.ox = rz * b.sin - rx * b.cos; ray.oy = fy - b.y; ray.oz = -rx * b.sin - rz * b.cos;
      ray.dx = dx * b.cos - dz * b.sin; ray.dz = dx * b.sin + dz * b.cos;
      for (let i = 0; i < b.faces.tris.length; i++) if (!filter.walls || b.faces.kind[i] === WALL) visit(b.faces, i, 0, Infinity);
    }
  }

  /** First thing on the straight line, or null. Works across universes. */
  ray(fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, filter: RayFilter = {}): RayHit | null {
    finite(fx, fy, fz, tx, ty, tz);
    const length = Math.hypot(tx - fx, ty - fy, tz - fz);
    if (length === 0) return null;
    const k = Math.min(1, MAX_RAY / length), dx = (tx - fx) * k, dy = (ty - fy) * k, dz = (tz - fz) * k;
    const ray: Ray = { ox: 0, oy: 0, oz: 0, dx, dy, dz, body: null, best: 1, set: null, hitBody: null, index: -1, front: true };
    this.walk(ray, fx, fy, fz, filter, (set, i) => {
      const t = hitFace(ray, set, i, 1e-5);
      if (t === MISS || Math.abs(t) >= ray.best) return;
      const front = t > 0 || Object.is(t, 0);
      if ((filter.frontOnly && !front) || (filter.visibleOnly && set.tris[i]!.invisible)) return;
      ray.best = Math.abs(t); ray.set = set; ray.hitBody = ray.body; ray.index = i; ray.front = front;
    });
    if (!ray.set) return null;
    const t = ray.best, o = ray.index * STRIDE, d = ray.set.data, b = ray.hitBody, nx = d[o + 9]!, nz = d[o + 11]!;
    return {
      distance: t * length * k, x: fx + dx * t, y: fy + dy * t, z: fz + dz * t,
      nx: b ? b.outX(nx, nz) : nx, ny: d[o + 10]!, nz: b ? b.outZ(nx, nz) : nz,
      front: ray.front, top: d[o + 14]! + (b ? b.y : 0), surface: ray.set.tris[ray.index]!.surface,
    };
  }

  /**
   * How many solids one gets into on the way from one place to another, minus how many one gets out of. Every front that is crossed is a
   * way in and every back a way out, so more than 0 means that somebody who started in the open would end up inside something.
   * Overlapping solids, caves and sheets that are solid from both sides all come out right.
   */
  entered(fx: number, fy: number, fz: number, tx: number, ty: number, tz: number): number {
    finite(fx, fy, fz, tx, ty, tz);
    // Whole universes along the way add nothing: what one enters there, one leaves there. The odd offsets keep off shared edges.
    const dx = wrapPU(tx - fx), dy = ty - fy, dz = wrapPU(tz - fz);
    const ray: Ray = { ox: 0, oy: 0, oz: 0, dx, dy, dz, body: null, best: 1, set: null, hitBody: null, index: -1, front: true };
    let depth = 0;
    this.walk(ray, fx + 0.0137, fy + 0.0093, fz + 0.0071, {}, (set, i, enter, leave) => {
      const t = hitFace(ray, set, i, 0);
      if (t === MISS) return;
      const at = Math.abs(t);
      if (at < enter || at >= leave || at > 1) return; // listed in several cells, counted in one
      depth += t > 0 || Object.is(t, 0) ? 1 : -1;
    });
    return depth;
  }
  /** Is this place inside something solid? Then there are more ways out than in between here and the sky. */
  inside(x: number, y: number, z: number): boolean { return this.entered(x, y, z, x, y + 60000, z) < 0; }
}

/** A line to or from nowhere would be walked along for ever. */
function finite(fx: number, fy: number, fz: number, tx: number, ty: number, tz: number): void {
  if (!Number.isFinite(fx + fy + fz + tx + ty + tz)) throw new Error(`A ray from (${fx}, ${fy}, ${fz}) to (${tx}, ${ty}, ${tz})`);
}

const WALLS_ONLY = [WALL] as const, ALL_KINDS = [FLOOR, WALL, CEIL] as const;

/** A ray in the space of whatever it is being tested against. */
interface Ray {
  ox: number; oy: number; oz: number; dx: number; dy: number; dz: number;
  body: Body | null;
  /** Nearest hit so far, as a fraction of the ray. */
  best: number; set: FaceSet | null; hitBody: Body | null; index: number; front: boolean;
}
const MISS = Infinity;
/** Moller-Trumbore. How far along the ray the triangle is, as a fraction: negative when hit from behind (-0 included), MISS if it is not. */
function hitFace(ray: Ray, set: FaceSet, i: number, slack: number): number {
  const d = set.data, o = i * STRIDE;
  const { oy, dx, dy, dz } = ray;
  if (Math.max(oy, oy + dy) < d[o + 13]! || Math.min(oy, oy + dy) > d[o + 14]!) return MISS;
  const ax = d[o]!, ay = d[o + 1]!, az = d[o + 2]!;
  const e1x = d[o + 3]! - ax, e1y = d[o + 4]! - ay, e1z = d[o + 5]! - az, e2x = d[o + 6]! - ax, e2y = d[o + 7]! - ay, e2z = d[o + 8]! - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-9) return MISS;
  const sx = ray.ox - ax, sy = oy - ay, sz = ray.oz - az;
  const u = (sx * px + sy * py + sz * pz) / det;
  if (u < -slack || u > 1 + slack) return MISS;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) / det;
  if (v < -slack || u + v > 1 + slack) return MISS;
  const t = (e2x * qx + e2y * qy + e2z * qz) / det;
  return t < 0 ? MISS : det > 0 ? t : -t;
}

/** Walls that face the same way are one wall. */
export function addContact(list: WallContact[], c: WallContact): void {
  const same = list.find(w => w.nx * c.nx + w.nz * c.nz > 0.98);
  if (same) { same.height = Math.max(same.height, c.height); same.top = Math.max(same.top, c.top); } else list.push(c);
}

/** One wall against one probe circle. True if the circle was moved. */
function pushOut(set: FaceSet, i: number, y: number, height: number, radius: number, r: WallResult): boolean {
  const d = set.data, o = i * STRIDE;
  if (y < d[o + 13]! || y > d[o + 14]!) return false;
  let nx = d[o + 9]!, nz = d[o + 11]!;
  const offset = nx * r.x + d[o + 10]! * y + nz * r.z + d[o + 12]!;
  if (offset < 0) return false;
  const flat = Math.hypot(nx, nz);
  if (offset >= radius * flat) return false;
  // The wall at this height is a line from p to q.
  let px = 0, pz = 0, qx = 0, qz = 0, ends = 0;
  for (let e = 0; e < 9; e += 3) {
    const f = (e + 3) % 9, y0 = d[o + e + 1]!, y1 = d[o + f + 1]!;
    if ((y0 <= y) === (y1 <= y)) continue;
    const t = (y - y0) / (y1 - y0);
    qx = px; qz = pz;
    px = d[o + e]! + (d[o + f]! - d[o + e]!) * t; pz = d[o + e + 2]! + (d[o + f + 2]! - d[o + e + 2]!) * t;
    ends++;
  }
  if (ends < 2) return false;
  const lx = qx - px, lz = qz - pz, l2 = lx * lx + lz * lz;
  const along = l2 > 0 ? ((r.x - px) * lx + (r.z - pz) * lz) / l2 : 0;
  let gap = offset / flat;
  nx /= flat; nz /= flat;
  if (along < 0 || along > 1) {
    // Past the end of the line: round the corner.
    const ex = r.x - (along < 0 ? px : qx), ez = r.z - (along < 0 ? pz : qz), e = Math.hypot(ex, ez);
    if (e >= radius) return false;
    if (e > 1e-3) { nx = ex / e; nz = ez / e; }
    gap = e;
  }
  r.x += nx * (radius - gap); r.z += nz * (radius - gap);
  addContact(r.contacts, { nx, nz, height, top: d[o + 14]!, surface: set.tris[i]!.surface });
  return radius - gap > 1e-6;
}
