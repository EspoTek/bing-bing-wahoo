/** The island. Each district shapes the land first, then the land is baked, then each district builds on it. */
import type { LevelData } from '../contracts.ts';
import * as castle from './districts/castle.ts';
import * as cave from './districts/cave.ts';
import * as coast from './districts/coast.ts';
import * as construct from './districts/construct.ts';
import * as guts from './districts/guts.ts';
import * as lake from './districts/lake.ts';
import * as meadow from './districts/meadow.ts';
import * as mountain from './districts/mountain.ts';
import * as sky from './districts/sky.ts';
import * as surf from './districts/surf.ts';
import * as village from './districts/village.ts';
import * as wilds from './districts/wilds.ts';
import { yawTo } from './geo.ts';
import { HALF, SEA_BED } from './terrain.ts';
import { World } from './world.ts';

/**
 * Order matters twice over. Land: later shapes go on top of earlier ones. Regions: the first one that contains the player wins, so
 * the sky comes after everything that reaches up into it. `wilds` is last because it plants trees where nobody else has claimed the ground.
 */
export const DISTRICTS: Record<string, { land(w: World): void; build(w: World): void }> = { coast, mountain, cave, castle, village, surf, lake, guts, construct, sky, meadow, wilds };

export function buildLevel(onDistrict?: (name: string, w: World) => void): LevelData {
  const w = new World(), all = Object.entries(DISTRICTS);
  for (const [, d] of all) d.land(w);
  w.bakeLand();
  onDistrict?.('land', w);
  for (const [name, d] of all) { d.build(w); onDistrict?.(name, w); }
  // The sea comes last, because the first box that contains a point wins and the lake is deeper than the sea is high.
  w.waters.push({ minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF, surfaceY: 0, floorY: SEA_BED });
  w.region('meadow', -HALF, -20000, -HALF, HALF, 1e6, HALF);
  // A little to the left of the first star, so that it is not hidden behind the player, the staircase is in the picture on one side and the mushrooms on the other.
  const { x, z } = meadow.SPAWN, yaw = yawTo(meadow.SPAWN, meadow.FIRST) + 0.16;
  return {
    tris: w.tris, meshes: w.meshes(), waters: w.waters, entities: w.entities, regions: w.regions,
    spawn: { pos: { x, y: w.ground(x, z), z }, yaw, camYaw: yaw }, killY: -6000, halfSize: HALF,
  };
}
