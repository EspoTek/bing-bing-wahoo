// Standing with one's back (and so the camera) to something: how often is the picture useless, and for how long?
//   [CAM=file] node tests/level/corners.ts [step=700] [list]     Every `step` units of the island, 8 directions, runs on for a second, then lets go of everything for 4 s.
import { indexPU, NO_INPUT, TICK, UNIT, wrapPU, type FrameView } from '../../src/contracts.ts';
import { buildLevel } from '../../src/level/index.ts';
import { Sim } from '../../src/sim/index.ts';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const { ChaseCamera } = await import(pathToFileURL(resolve(process.env.CAM ?? 'src/shell/camera.ts')).href) as typeof import('../../src/shell/camera.ts');
const level = buildLevel(), sim = new Sim(level), step = Number(process.argv[2] ?? 700), list = process.argv[3], spots: [number, number, number][] = [];
if (process.env.SPOTS) for (const s of process.env.SPOTS.split(';')) spots.push(s.split(',').map(Number) as [number, number, number]);
else for (let x = -11000; x <= 11500; x += step) for (let z = -10500; z <= 11500; z += step) { let top = 5000; for (let k = 0; k < 4; k++) { const f = sim.world.floorBelow(x, top, z); if (!f || f.y < 60) break; const c = sim.world.ceilingAbove(x, f.y + 30, z); if (f.ny > 0.75 && (!c || c.y - f.y > 200)) spots.push([x, f.y, z]); top = f.y - 300; } }
let time = 0; const frame = (camera: { yaw: number }): FrameView => { const { pos: p, yaw } = sim.player; return { sim, dt: TICK, time, alpha: 1, playerPos: { x: wrapPU(p.x) * UNIT, y: p.y * UNIT, z: wrapPU(p.z) * UNIT }, playerYaw: yaw, camYaw: camera.yaw, universe: { x: indexPU(p.x), z: indexPU(p.z) }, paused: false }; };
let n = 0, steep = 0, close = 0, blind = 0, bad = 0, soon = 0; const worst: string[] = [];
for (const [x, y, z] of spots) for (let d = 0; d < 8; d++) {
  const yaw = d * Math.PI / 4, camera = new ChaseCamera(); sim.teleport({ x, y: y + 5, z }, yaw); camera.yaw = yaw;
  let pose = camera.update(frame(camera), 16 / 9), firstGood = -1, isBad = false, what = '';
  for (let i = 0; i < 150; i++) {
    // Away from whatever is in front of them, so that the camera ends up against it: turn round and stand.
    sim.step({ ...NO_INPUT, camYaw: camera.yaw, ...(i < 30 ? { moveX: Math.sin(yaw + Math.PI), moveZ: Math.cos(yaw + Math.PI) } : i < 34 ? { moveX: Math.sin(yaw) * 0.4, moveZ: Math.cos(yaw) * 0.4 } : {}) });
    time += TICK; pose = camera.update(frame(camera), 16 / 9);
    if (i < 34) continue;
    const p = frame(camera).playerPos, far = Math.hypot(pose.x - p.x, pose.y - p.y - 0.9, pose.z - p.z), T = (v: { x: number; y: number; z: number }, up = 0) => ({ x: v.x * 100, y: (v.y + up) * 100, z: v.z * 100 }), hidden = [0.5, 0.95, 1.45].filter(u => sim.raycast(T(pose), T(p, u)) !== null).length > 1;
    const s = pose.pitch > 0.95, c = far < 1.5; isBad = s || c || hidden; what = `${s ? `steep ${pose.pitch.toFixed(2)} ` : ''}${c ? `close ${far.toFixed(1)} ` : ''}${hidden ? 'hidden' : ''}`;
    if (!isBad && firstGood < 0) firstGood = i - 34; if (isBad) firstGood = -1;
    if (i === 149) { if (s) steep++; if (c) close++; if (hidden) blind++; }
  }
  if (sim.player.swimming) continue;
  n++; if (isBad) { bad++; worst.push(`${[sim.player.pos.x, sim.player.pos.y, sim.player.pos.z].map(Math.round)} yaw ${yaw.toFixed(2)}: ${what}`); } if (firstGood > 20) soon++;
}
console.log(`${spots.length} places, ${n} pictures. After 4 s of standing: useless ${(100 * bad / n).toFixed(1)}% (looking down at a hat ${(100 * steep / n).toFixed(1)}%, in his neck ${(100 * close / n).toFixed(1)}%, hidden ${(100 * blind / n).toFixed(1)}%); got better after more than 0.7 s: ${(100 * soon / n).toFixed(1)}%`);
if (list) for (const w of worst.slice(0, Number(list))) console.log('  ', w);
