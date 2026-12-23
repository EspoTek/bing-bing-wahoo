// node tests/level/map.ts   The map in letters for docs/LEVEL.md: one column is 400 units, one row 800.
import { buildLevel } from '../../src/level/index.ts';
import { Probe, stars } from './probe.ts';
const l = buildLevel(), p = new Probe(l.tris), W = 70, H = 35, X = (i: number) => -14000 + i * 400 + 200, Z = (j: number) => -14000 + j * 800 + 400;
const grid: string[][] = Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => { const y = p.floor(X(i), 1e6, Z(j))!.y, wet = l.waters.some(w => X(i) > w.minX && X(i) < w.maxX && Z(j) > w.minZ && Z(j) < w.maxZ && y < w.surfaceY); return wet ? '~' : y < 150 ? '.' : y < 800 ? ' ' : y < 1600 ? '-' : y < 2700 ? '=' : '#'; }));
const put = (x: number, z: number, s: string) => { const i = Math.round((x + 14000 - 200) / 400), j = Math.round((z + 14000 - 400) / 800); if (grid[j]) grid[j]![i] = s; };
const names = 'abcdefghijklmnopqrstuvwxyzABCD'; stars(l).forEach((s, i) => put(s.pos.x, s.pos.z, names[i]!)); put(l.spawn.pos.x, l.spawn.pos.z, '@');
console.log(grid.map(r => r.join('')).join('\n')); console.log(stars(l).map((s, i) => `${names[i]} ${s.id}`).join(', '));
