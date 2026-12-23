// node tests/level/eyes.ts "x,z,yaw|tx:tz[,y][,pitch]" ...   Which stars, lights and coins are in the picture of somebody who stands at x,z and looks along yaw (or at tx:tz)?
import { buildLevel } from '../../src/level/index.ts';
import { Sim } from '../../src/sim/index.ts';
const level = buildLevel(), sim = new Sim(level), B = 640, T = Math.tan(Math.PI / 6);
for (const arg of process.argv.slice(2)) {
  const [xs, zs, to, ys, ps] = arg.split(','), x = Number(xs), z = Number(zs), f = sim.world.floorBelow(x, ys ? Number(ys) : 1e5, z)!, down = ps ? Number(ps) : 0.27;
  const yaw = to!.includes(':') ? Math.atan2(Number(to!.split(':')[0]) - x, Number(to!.split(':')[1]) - z) : Number(to), s = Math.sin(yaw), c = Math.cos(yaw), st = Math.sin(down), ct = Math.cos(down);
  const eye = { x: x - s * ct * B, y: f.y + 115 + st * B, z: z - c * ct * B };
  const at = (p: { x: number; y: number; z: number }) => { const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, flat = dx * s + dz * c, d = flat * ct - dy * st; if (d < 50) return null; const h = sim.raycast(eye, p); return { sx: (dz * s - dx * c) / d / T / (16 / 9), sy: (dy * ct + flat * st) / d / T, far: Math.hypot(dx, dy, dz), clear: h === null || h > Math.hypot(dx, dy, dz) - 120 }; };
  console.log(`\nat ${x}, ${Math.round(f.y)}, ${z} looking ${yaw.toFixed(2)}`);
  let coins = 0;
  for (const e of level.entities) {
    if (e.kind !== 'star' && e.kind !== 'coin') continue; if (e.kind === 'star' && e.universe) continue;
    const q = at(e.pos), away = Math.hypot(e.pos.x - x, e.pos.z - z), light = e.kind === 'star' ? [0.2, 0.5].map(k => at({ ...e.pos, y: e.pos.y + k * (1100 + 0.09 * away) })) : [];
    const ok = (q: ReturnType<typeof at>) => q !== null && Math.abs(q.sx) < 1 && Math.abs(q.sy) < 1 && q.clear;
    if (e.kind === 'coin') { if (ok(q) && away < 2500) coins++; continue; }
    if (q && Math.abs(q.sx) < 1.15 && Math.abs(q.sy) < 1.6) console.log(`  ${e.id.padEnd(11)} x ${q.sx.toFixed(2)} y ${q.sy.toFixed(2)} ${Math.round(away)} away ${ok(q) ? 'SEEN' : light.some(ok) ? 'light' : q.clear ? 'out of the picture' : 'hidden'}`);
  }
  console.log(`  ${coins} coins`);
}
