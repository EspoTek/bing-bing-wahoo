/**
 * What every trick throws into the air, three moments each, from a camera of its own (render/effects.ts, `trick`). SPEED: how fast he is, units per tick.
 * [IDS="blj signFlip universe"] [SPEED=300] node tools/look.mjs tools/fx-sheet.mjs --size 1280x720     Picture: shots/fx-sheet.png
 */
import { setup, sheet } from './sheet.mjs';
const IDS = (process.env.IDS ?? 'blj tunnel upwarp ledgeMagnet firstie signFlip poundStorage airSwim propFly cloneCrate pauseBuffer cornerPop slopeInvert ragdollCancel tposeGlide airStrafe bhop surfBoost npcStorage overflow universe').split(' ');
const SPEED = Number(process.env.SPEED ?? 300);
export default async ({ evaluate, log }) => {
  await setup(evaluate);
  await evaluate(() => { hero(-600, 410, -600, 0); go(40); look({}, 2.5, 6.5, 2.2, 1); });
  const cells = IDS.flatMap(id => [1, 2, 5].map((n, i) => [`${id} ${i}`, `() => {
    if (${i} === 0) {
      go(70); const { player } = B.sim, p = player.pos, was = player.vel.z; player.vel.z = ${SPEED};
      B.renderer.onEvents([${id === 'universe' ? '{ type: "universe", x: 0, z: 0 }' : `{ type: 'glitch', id: '${id}', power: 3, pos: { ...p } }`}], { sim: B.sim, playerPos: { x: p.x / 100, y: p.y / 100, z: p.z / 100 }, universe: { x: 0, z: 0 } });
      player.vel.z = was;
    }
    go(${n * 2});
  }`]));
  const path = new URL('../shots/fx-sheet.png', import.meta.url).pathname;
  await sheet(evaluate, path, 6, cells, 360, 203); log(path);
};
