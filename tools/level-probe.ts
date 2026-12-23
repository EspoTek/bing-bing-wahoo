/**
 * Questions about the level that a picture does not answer.
 *
 *   node tools/level-probe.ts at x,y,z [x,y,z...]         floor, ceiling, walls touched there, and rays in eight directions
 *   node tools/level-probe.ts line x0,z0 x1,z1 [points]   heights, slopes and headroom along a line
 *   node tools/level-probe.ts column x,z                  every floor on a vertical line
 *   node tools/level-probe.ts list                        everything that was placed, regions and water
 *   node tools/level-probe.ts heavy [drawn]               which lines of the districts cost the most triangles (collision, or drawn ones)
 */
import type { Vec3 } from '../src/contracts.ts';
import { buildLevel } from '../src/level/index.ts';
import { Brush, Sink } from '../src/level/kit.ts';
import { CollisionWorld } from '../src/sim/collision.ts';

const numbers = (text: string | undefined): number[] => {
  const list = (text ?? '').split(',').map(Number);
  if (!text || list.some(n => !Number.isFinite(n))) throw new Error(`Not a place: ${text}. See the top of tools/level-probe.ts`);
  return list;
};
const round = (p: Vec3): string => [p.x, p.y, p.z].map(Math.round).join(', ');
const world = (): CollisionWorld => { const { tris, waters } = buildLevel(); return new CollisionWorld(tris, waters); };

const COMMANDS: Record<string, (...args: string[]) => void> = {
  at(...places) {
    const w = world();
    for (const place of places) {
      const [x, y, z] = numbers(place) as [number, number, number], floor = w.floorBelow(x, y + 100, z), roof = w.ceilingAbove(x, y + 30, z), pushed = w.resolveWalls(x, y, z, [[150, 50], [110, 50], [60, 50], [30, 30]]);
      console.log(place, floor ? `floor ${Math.round(floor.y)} ny ${floor.ny.toFixed(2)} ${floor.surface}` : 'no floor', roof ? `ceiling ${Math.round(roof.y)}` : 'open above');
      if (pushed.contacts.length) console.log(`  pushed to ${Math.round(pushed.x)}, ${Math.round(pushed.z)} by ${pushed.contacts.map(c => `n ${c.nx.toFixed(2)},${c.nz.toFixed(2)} touched at ${c.height}, top ${Math.round(c.top)}`).join(' | ')}`);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, hit = w.ray(x, y + 60, z, x + Math.sin(a) * 2000, y + 60, z + Math.cos(a) * 2000);
        if (hit) console.log(`  yaw ${i * 45}: ${Math.round(hit.distance)} to n ${hit.nx.toFixed(2)},${hit.nz.toFixed(2)}, top ${Math.round(hit.top)}`);
      }
    }
  },
  line(from, to, points = '30') {
    const w = world(), [x0, z0] = numbers(from) as [number, number], [x1, z1] = numbers(to) as [number, number];
    for (let i = 0; i <= Number(points); i++) {
      const t = i / Number(points), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, floor = w.floorBelow(x, 1e5, z), roof = floor && w.ceilingAbove(x, floor.y + 30, z);
      console.log(Math.round(x), Math.round(z), floor ? `${Math.round(floor.y)} ny ${floor.ny.toFixed(2)} ${floor.surface}` : 'none', roof ? `room ${Math.round(roof.y - floor.y)}` : '');
    }
  },
  column(place) {
    const w = world(), [x, z] = numbers(place) as [number, number];
    for (let limit = 1e5; ;) {
      const floor = w.floorBelow(x, limit, z);
      if (!floor) return;
      const roof = w.ceilingAbove(x, floor.y + 1, z);
      console.log(`${Math.round(floor.y)} ny ${floor.ny.toFixed(2)} ${floor.surface}`, roof ? `room ${Math.round(roof.y - floor.y)}` : 'open above');
      limit = floor.y - 1;
    }
  },
  list() {
    const { entities, regions, waters } = buildLevel(), kinds: Record<string, number> = {};
    for (const e of entities) {
      kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
      if (e.kind === 'star') console.log(`star      ${e.id}: ${round(e.pos)}${e.universe ? ` in universe (${e.universe.x}, ${e.universe.z})` : ''}`);
      else if (e.kind === 'platform') console.log(`platform  ${e.variant}: ${round(e.pos)} ${e.motion.type === 'path' ? `by ${e.motion.points.map(round).join(' -> ')}, ${e.motion.ticksPerLeg} ticks a leg` : JSON.stringify(e.motion)}`);
      else if (e.kind === 'npc') console.log(`npc       ${e.variant}: ${round(e.pos)} yaw ${e.yaw.toFixed(2)}${e.path ? `, path of ${e.path.length}` : ''}${e.starId ? `, star ${e.starId}` : ''}`);
      else if (e.kind === 'cannon') console.log(`cannon    ${round(e.pos)} yaw ${e.yaw.toFixed(2)} pitch ${e.pitch} power ${e.power}`);
      else if (e.kind === 'crate') console.log(`crate     ${round(e.pos)}`);
    }
    for (const r of regions) console.log(`region    ${r.id}: ${round(r.min)} .. ${round(r.max)}`);
    for (const w of waters) console.log(`water     ${JSON.stringify(w)}`);
    console.log(JSON.stringify(kinds));
  },
  heavy(drawn) {
    Error.stackTraceLimit = 25;
    const cost = new Map<string, number>();
    /** Whoever in the districts asked for the triangles that are being made. */
    const charge = (n: number): void => {
      const lines = new Error().stack!.split('\n').filter(l => l.includes('/level/') && !l.includes('kit.ts')), place = (l: string): string => l.replace(/.*level\//, '').replace(/:\d+\)?$/, '');
      const near = lines[0]!, district = lines.find(l => l.includes('districts/')) ?? near, key = near === district ? place(district) : `${place(district)} via ${/at (?:Module\.)?(\w+)/.exec(near)?.[1]}`;
      cost.set(key, (cost.get(key) ?? 0) + n);
    };
    if (drawn === 'drawn') {
      const { bucket } = Sink.prototype, known = new WeakSet<object>();
      Sink.prototype.bucket = function (this: Sink, ...args: Parameters<typeof bucket>) {
        const made = bucket.apply(this, args), { i } = made as unknown as { i: number[] };
        if (!known.has(made)) { known.add(made); i.push = (...items) => { charge(items.length / 3); return Array.prototype.push.apply(i, items); }; }
        return made;
      };
    } else {
      const brush = Brush.prototype as unknown as { sink: Sink; collidePoly(points: unknown[]): void }, { collidePoly } = brush;
      brush.collidePoly = function (points) { const n = this.sink.tris.length; collidePoly.call(this, points); if (this.sink.tris.length > n) charge(this.sink.tris.length - n); };
    }
    buildLevel();
    for (const [key, n] of [...cost].sort((a, b) => b[1] - a[1]).slice(0, 70)) console.log(String(n).padStart(6), key);
  },
};

const [command = '', ...args] = process.argv.slice(2);
if (!COMMANDS[command]) throw new Error(`level-probe: ${Object.keys(COMMANDS).join(', ')}? See the top of the file`);
COMMANDS[command](...args);
