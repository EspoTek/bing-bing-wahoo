import { describe, expect, it } from 'vitest';
import type { CollisionTri } from '../../src/contracts.ts';
import { v } from '../../src/level/geo.ts';
import { all, bend, bulge, jitter, lean, Sink, twist, type Brush } from '../../src/level/kit.ts';

const build = (make: (b: Brush) => void, warp = (p: ReturnType<typeof v>) => p): Sink => { const s = new Sink('t', null, 1e6); make(s.brush().at(300, 0, -200, 0.7).deform(warp)); return s; };
/** Signed volume: right when every face looks outwards. Things that are open underneath stand on y = 0, where a missing base counts for nothing. */
const volume = (tris: readonly CollisionTri[]): number => tris.reduce((s, { a, b, c }) => s + (a.x * (b.y * c.z - b.z * c.y) - a.y * (b.x * c.z - b.z * c.x) + a.z * (b.x * c.y - b.y * c.x)) / 6, 0);
/** Every edge is walked once in each direction. Corners are matched to the nearest unit. */
const leaks = (tris: readonly CollisionTri[]): number => {
  const seen = new Map<string, number>(), key = (p: { x: number; y: number; z: number }) => `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`;
  for (const { a, b, c } of tris) for (const [p, q] of [[a, b], [b, c], [c, a]] as const) { const k = `${key(p)}|${key(q)}`, r = `${key(q)}|${key(p)}`; if (seen.get(r)) seen.set(r, seen.get(r)! - 1); else seen.set(k, (seen.get(k) ?? 0) + 1); }
  return [...seen.values()].reduce((a, b) => a + b, 0);
};
/** Name, how to make it, its volume, and how many edges of it hang open (the foot of what stands on the ground). */
const CLOSED: [string, (b: Brush) => void, number, number?][] = [
  ['box', b => b.box(100, 200, 50), 1e6], ['box in pieces', b => b.box(100, 200, 50, { seg: [2, 3, 4] }), 1e6],
  ['tapered box', b => b.box(100, 100, 100, { top: [0.5, 0.5] }), 583333], ['prism', b => b.prism([[-50, -50], [50, -50], [50, 50], [-50, 50]], 0, 100), 1e6],
  ['cylinder', b => b.cyl(50, 50, 100, 24), 776457], ['cone', b => b.cyl(50, 0, 100, 24), 258819], ['ball', b => b.ball(50, 50, 50, 24, 16), 509000],
  ['smooth ball', b => b.with({ smooth: true }).ball(50, 50, 50, 24, 16), 509000], ['ramp', b => b.ramp(100, 200, 100), 1e6, 4], ['ramp with a foot', b => b.at(0, 50, 0).ramp(100, 200, 100, 50), 2e6, 4],
  ['tube', b => b.tube([v(0, 0, 0), v(0, 0, 100), v(0, 50, 200)], 30, 12), 571000], ['upright tube', b => b.tube([v(0, 0, 0), v(0, 100, 0), v(0, 200, 0)], 30, 12), 540000],
  ['arch', b => b.arch(200, 200, 50, 100, 150, 8), 1313000, 48],
];
describe('kit', () => {
  it.each(CLOSED)('%s faces outwards and holds water', (_name, make, expected, open = 0) => {
    const s = build(make);
    expect(volume(s.tris) / expected).toBeCloseTo(1, 1);
    expect(leaks(s.tris)).toBeLessThanOrEqual(open);
  });
  it.each(CLOSED)('%s survives being bent, twisted and shaken', (_name, make) => {
    const s = build(make, all(jitter(3), bend(200, 0.5), twist(200, 0.4), bulge(200, 0.2), lean(0.1, 0.05)));
    expect(volume(s.tris)).toBeGreaterThan(0);
    expect(s.tris.every(t => [t.a, t.b, t.c].every(p => Number.isFinite(p.x + p.y + p.z)))).toBe(true);
  });
  it('turns things inside out on request', () => {
    expect(volume(build(b => b.ball(50, 50, 50, 12, 8, { inward: true })).tris)).toBeLessThan(0);
    expect(volume(build(b => b.lathe([[50, 0], [50, 100]], 12, { inward: true })).tris)).toBeLessThan(0);
  });
  it('makes stairs of treads only, unless they are too high to step up', () => {
    const treads = build(b => b.stairs(200, 5, 40, 60)).tris.filter(t => Math.abs(t.a.y - t.b.y) < 0.01 && Math.abs(t.a.y - t.c.y) < 0.01);
    expect(treads.map(t => t.a.y).filter((_, i) => i % 2 === 0)).toEqual([40, 80, 120, 160, 200]);
    expect(build(b => b.stairs(200, 5, 90, 60)).tris.length).toBe(build(b => b.stairs(200, 5, 40, 60)).tris.length + 10);
  });
  it('makes a paper wall of two faces in one plane', () => {
    const s = build(b => b.sheet(200, 300));
    expect(s.tris.length).toBe(4);
    expect(volume(s.tris)).toBeCloseTo(0, 0);
  });
  it('draws a window and keeps it shut; draws a door and leaves it open', () => {
    const wide = (kind: 'open' | 'glass') => build(b => b.wall(400, 300, 20, [{ x: 0, y: 0, w: 100, h: 200, kind }])).tris;
    const front = (tris: readonly CollisionTri[]) => tris.reduce((s, { a, b, c }) => s + 0.5 * Math.hypot((b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y), (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z), (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)), 0);
    expect(front(wide('glass'))).toBeCloseTo(2 * 400 * 300 + 2 * 300 * 20 + 400 * 20, -1);
    expect(front(wide('open'))).toBeCloseTo(2 * (400 * 300 - 100 * 200) + 2 * 300 * 20 + 400 * 20 + 2 * 200 * 20 + 2 * 100 * 20, -1);
  });
});
