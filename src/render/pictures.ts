/** Every painting in the game by name, as bytes: what the painters (painter.worker.ts) are asked for. Pure. */
import type { MaterialId } from '../contracts.ts';
import { paintBox, paintClouds, paintSheet, paintSun, paintWater, SHEET_ROWS } from './scenery.ts';
import { paintReflection, PAINTINGS } from './textures.ts';
import type { Picture } from './paint.ts';

type Bytes = Uint8Array<ArrayBuffer>;
/** Every material's picture is this many pixels across, once it is a texture. */
export const TILE = 128;
/** Smaller ones are blown up, a pixel to a block of pixels, which looks the same and lets them all share one texture array. */
function tile(p: Picture): Bytes {
  if (TILE % p.w || p.w !== p.h) throw new Error(`tile: a material is painted ${p.w}x${p.h}, which does not go into ${TILE}`);
  const from = new Uint32Array(p.bytes().buffer), k = TILE / p.w, to = new Uint32Array(TILE * TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) to[y * TILE + x] = from[Math.floor(y / k) * p.w + Math.floor(x / k)]!;
  return new Uint8Array(to.buffer);
}

const SKY = 128;
/** The other pictures: size, and how they are painted. */
export const SCENERY = {
  sky: { w: SKY * 3, h: SKY * 2, paint: () => paintBox(SKY) },
  sun: { w: 192, h: 128, paint: paintSun },
  clouds: { w: 256, h: 64, paint: paintClouds },
  water: { w: 64, h: 64, paint: paintWater },
  sheet: { w: 128, h: 32 * SHEET_ROWS, paint: paintSheet },
  reflection: { w: 64, h: 64, paint: () => paintReflection().bytes() },
} as const;
export type SceneryId = keyof typeof SCENERY;

/** A layer of the world's texture array: they are in the order of the contract. */
export function paintLayer(id: MaterialId): Bytes { return tile(PAINTINGS[id]()); }
export function paintScenery(id: SceneryId): Bytes { return SCENERY[id].paint(); }
