/** Vectors, curves and noise. No clock, no Math.random: the island is the same every time. */
import type { Vec3 } from '../contracts.ts';
import { clamp, lerp } from '../math.ts';

export const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3): Vec3 => v(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3): Vec3 => v(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul = (a: Vec3, s: number): Vec3 => v(a.x * s, a.y * s, a.z * s);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a: Vec3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); // five times as fast as hypot, and called for every triangle
export const norm = (a: Vec3): Vec3 => { const l = len(a); if (l === 0) throw new Error('norm of a zero vector'); return mul(a, 1 / l); };
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => v(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
/** Direction of a yaw: 0 faces +Z, growing towards +X. */
export const dir = (yaw: number): Vec3 => v(Math.sin(yaw), 0, Math.cos(yaw));
export const yawTo = (from: { x: number; z: number }, to: { x: number; z: number }): number => Math.atan2(to.x - from.x, to.z - from.z);

/** Repeatable 0..1 number for three integers. */
export function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 - 58);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Smooth value noise, -1..1, features about one unit across. */
export function noise2(x: number, z: number, seed = 0): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = x - xi, fz = z - zi;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const g = (i: number, j: number): number => hash3(xi + i, seed, zi + j);
  return lerp(lerp(g(0, 0), g(1, 0), ux), lerp(g(0, 1), g(1, 1), ux), uz) * 2 - 1;
}

/** Closest point on a polyline in plan: distance to it, and how far along (segment index + fraction). */
export function alongPath(points: readonly { x: number; z: number }[], x: number, z: number): { d: number; t: number } {
  let best = Infinity, at = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!, b = points[i + 1]!;
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (d < best) { best = d; at = i + t; }
  }
  return { d: best, t: at };
}

/** Catmull-Rom through the points, `per` pieces per span. */
export function spline(points: readonly Vec3[], per: number): Vec3[] {
  const out: Vec3[] = [];
  const p = (i: number): Vec3 => points[clamp(i, 0, points.length - 1)]!;
  for (let i = 0; i + 1 < points.length; i++) {
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
      out.push(v(f(a.x, b.x, c.x, d.x), f(a.y, b.y, c.y, d.y), f(a.z, b.z, c.z, d.z)));
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}
