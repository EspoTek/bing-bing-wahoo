/** A house: four real walls, a gable roof you can stand on, a floor. Leans. Stands on the brush, front towards +Z. */
import type { MaterialId } from '../contracts.ts';
import { v } from './geo.ts';
import { all, bend, jitter, lean, twist, type Brush, type Opening } from './kit.ts';

export interface HouseOptions {
  w: number; d: number; h: number; /** Height of the gable over the walls. */ gable: number;
  wall: MaterialId; tint?: readonly [number, number, number]; roof?: MaterialId; roofTint?: readonly [number, number, number];
  /** Thickness of the walls: 4 is paper. */
  t?: number;
  lean?: readonly [number, number]; turn?: number; seed?: number;
  front?: readonly Opening[]; back?: readonly Opening[]; left?: readonly Opening[]; right?: readonly Opening[];
  /** Beams on the outside, like gingerbread. */
  beams?: boolean; chimney?: boolean; floor?: MaterialId; inside?: MaterialId;
}
export const glass = (x: number, y: number, w = 130, h = 140): Opening => ({ x, y, w, h, kind: 'glass' });
export const doorway = (x: number, w = 130, h = 225): Opening => ({ x, y: 0, w, h, kind: 'open' });

/** Returns the brush the house was built with (already leaning), to hang things on. */
export function house(at: Brush, o: HouseOptions): Brush {
  const { w, d, h, gable } = o, t = o.t ?? 32, seed = o.seed ?? 1;
  const b = at.deform(all(jitter(Math.min(8, t * 0.2), seed), twist(h + gable, o.turn ?? 0), lean(...(o.lean ?? [0, 0])))), tint = o.tint ?? [1, 1, 1];
  const wall = b.with({ mat: o.wall, tint, tex: 320 }), inside = { mat: o.inside ?? 'wallpaper', tint: [1, 1, 1], grime: 0, shade: 0.72 } as const;
  wall.at(0, 0, d / 2 - t / 2).wall(w, h, t, o.front, inside);
  wall.at(0, 0, -d / 2 + t / 2, Math.PI).wall(w, h, t, o.back, inside);
  wall.at(w / 2 - t / 2, 0, 0, Math.PI / 2).wall(d - t * 2, h, t, o.right, inside);
  wall.at(-w / 2 + t / 2, 0, 0, -Math.PI / 2).wall(d - t * 2, h, t, o.left, inside);
  // Skirt, so that no daylight shows under it on a slope.
  b.with({ mat: 'rock' }).at(0, -90, 0).box(w + 26, 96, d + 26, { bottom: false, lid: { mat: o.floor ?? 'planks', shade: 0.75, grime: 0 } });
  // Gable ends and the ceiling between.
  for (const s of [-1, 1]) wall.face([v(s * w / 2, h, -d / 2), v(s * w / 2, h, d / 2), v(s * w / 2, h + gable, 0)], v(s, 0, 0));
  b.with({ mat: 'planks', shade: 0.55, grime: 0 }).face([v(-w / 2, h, -d / 2), v(w / 2, h, -d / 2), v(w / 2, h, d / 2), v(-w / 2, h, d / 2)], v(0, -1, 0));
  // Roof: two slabs meeting at a sagging ridge.
  const over = 58, run = d / 2 + over, slope = gable / (d / 2), drop = over * slope, X = w / 2 + 46, th = 30;
  const roof = b.with({ mat: o.roof ?? 'roof', tint: o.roofTint ?? [1, 1, 1], surface: 'notSlippery', tex: 280 }).deform(q => v(q.x, q.y - 22 * (1 - Math.min(1, (q.x / X) ** 2)), q.z));
  for (const s of [-1, 1]) {
    const e = (x: number, up: number, z: number) => v(x, up, s * z);
    roof.quad(e(-X, h - drop + th, run), e(X, h - drop + th, run), e(X, h + gable + th, 0), e(-X, h + gable + th, 0), v(0, 1, s * slope), 3, 1);
    roof.with({ shade: 0.6 }).quad(e(-X, h - drop, run), e(X, h - drop, run), e(X, h + gable, 0), e(-X, h + gable, 0), v(0, -1, -s * slope), 3, 1);
    roof.quad(e(-X, h - drop, run), e(X, h - drop, run), e(X, h - drop + th, run), e(-X, h - drop + th, run), v(0, 0, s), 3, 1);
    for (const x of [-X, X]) roof.face([e(x, h - drop, run), e(x, h - drop + th, run), e(x, h + gable + th, 0), e(x, h + gable, 0)], v(x, 0, 0));
  }
  if (o.beams) {
    const beam = b.with({ mat: 'bark', tex: 300, collide: false });
    for (const z of [1, -1]) {
      for (const x of [-w / 2 + 14, w / 2 - 14]) beam.at(x, 0, z * (d / 2 + 3)).box(30, h, 26, { bottom: false });
      for (const y of [h * 0.48, h - 24]) beam.at(0, y, z * (d / 2 + 3)).box(w, 24, 26, { skip: 'lr' });
      beam.at(-w * 0.36, h * 0.52, z * (d / 2 + 3)).tilt(0, 0.9 * z).box(w * 0.22, 22, 24);
    }
  }
  if (o.chimney ?? true) b.with({ mat: 'brickRed' }).at(w * 0.26, h + gable * 0.35, -d * 0.18).deform(bend(gable, 0.15)).box(72, gable + 60, 72, { top: [1.15, 1.15], bottom: false });
  return b;
}
