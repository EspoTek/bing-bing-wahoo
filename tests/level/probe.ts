/** Straight up-and-down looks through the level's collision, independent of the sim, for the tests. */
import type { CollisionTri, LevelData } from '../../src/contracts.ts';

const CELL = 256;
export interface Hit { y: number; ny: number; tri: CollisionTri }
export class Probe {
  private cells = new Map<number, CollisionTri[]>();
  constructor(tris: readonly CollisionTri[]) {
    for (const t of tris) {
      const x0 = Math.floor(Math.min(t.a.x, t.b.x, t.c.x) / CELL), x1 = Math.floor(Math.max(t.a.x, t.b.x, t.c.x) / CELL), z0 = Math.floor(Math.min(t.a.z, t.b.z, t.c.z) / CELL), z1 = Math.floor(Math.max(t.a.z, t.b.z, t.c.z) / CELL);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 1000 + j, c = this.cells.get(k); if (c) c.push(t); else this.cells.set(k, [t]); }
    }
  }
  /** Everything the vertical line through (x, z) meets, lowest first. */
  column(x: number, z: number): Hit[] {
    const out: Hit[] = [];
    for (const tri of this.cells.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? []) {
      const { a, b, c } = tri, det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(det) < 1e-6) continue;
      const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det, w = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
      if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
      out.push({ y: u * a.y + w * b.y + (1 - u - w) * c.y, ny: normal(tri).y, tri });
    }
    return out.sort((p, q) => p.y - q.y);
  }
  below(x: number, y: number, z: number): Hit | null { return this.column(x, z).filter(h => h.y <= y + 0.5).at(-1) ?? null; }
  /** Something to stand on, no higher than y. */
  floor(x: number, y: number, z: number): Hit | null { return this.column(x, z).filter(h => h.y <= y + 0.5 && h.ny > 0.24).at(-1) ?? null; }
  above(x: number, y: number, z: number): Hit | null { return this.column(x, z).find(h => h.y > y + 0.5) ?? null; }
}
export function normal({ a, b, c }: CollisionTri): { x: number; y: number; z: number; area: number } {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l, area: l / 2 };
}
export const stars = (level: LevelData) => level.entities.filter(e => e.kind === 'star');
