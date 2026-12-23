import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { MATERIALS, type GlitchId, type LevelData } from '../../src/contracts.ts';
import { buildLevel } from '../../src/level/index.ts';
import { COIN_LIFT, STAR_LIFT } from '../../src/level/world.ts';
import { normal, Probe, stars } from './probe.ts';

let level: LevelData, probe: Probe;
beforeAll(() => { level = buildLevel(); probe = new Probe(level.tris); });
const HALF = 15000;
/** Where the routes are written down. Not in the level, which people get to see. */
const ROUTES = readFileSync(new URL('../../docs/LEVEL.md', import.meta.url), 'utf8');

describe('geometry', () => {
  it('has no broken or empty collision triangles', () => {
    for (const t of level.tris) for (const p of [t.a, t.b, t.c]) if (!Number.isFinite(p.x + p.y + p.z)) throw new Error(`NaN in ${JSON.stringify(t)}`);
    expect(level.tris.filter(t => !(normal(t).area > 0.4)).slice(0, 3)).toEqual([]);
  });
  it('has sound meshes', () => {
    const all = [...level.meshes, ...level.entities.flatMap(e => (e.kind === 'platform' ? e.meshes : []))];
    for (const m of all) {
      const n = m.positions.length / 3;
      expect(MATERIALS).toContain(m.material);
      expect([m.normals.length / 3, m.uvs.length / 2, m.colors.length / 3], m.name).toEqual([n, n, n]);
      expect(m.indices.length % 3).toBe(0);
      for (const a of [m.positions, m.normals, m.uvs]) if (a.some(x => !Number.isFinite(x))) throw new Error(`NaN in ${m.name}`);
      if (m.colors.some(c => !(c >= 0 && c <= 1))) throw new Error(`Colour out of range in ${m.name}`);
      if (m.indices.some(i => i >= n)) throw new Error(`Index out of range in ${m.name}`);
      for (let i = 0; i < n; i++) if (Math.abs(Math.hypot(m.normals[i * 3]!, m.normals[i * 3 + 1]!, m.normals[i * 3 + 2]!) - 1) > 0.01) throw new Error(`Normal of length not one in ${m.name}`);
    }
  });
  it('draws every triangle from the side it is solid on, but for a few folds in ears and tongue', () => {
    const wrong = new Map<string, number>();
    for (const m of level.meshes) for (let i = 0; i < m.indices.length; i += 3) {
      const p = [0, 1, 2].map(k => m.indices[i + k]! * 3), g = (a: Float32Array, k: number) => ({ x: a[p[k]!]!, y: a[p[k]! + 1]!, z: a[p[k]! + 2]! });
      const n = normal({ a: g(m.positions, 0), b: g(m.positions, 1), c: g(m.positions, 2), surface: 'default' }), q = g(m.normals, 0);
      if (n.area > 5 && n.x * q.x + n.y * q.y + n.z * q.z < -0.2) wrong.set(m.material, (wrong.get(m.material) ?? 0) + 1);
    }
    for (const [material, n] of wrong) expect(['flesh', 'gum'].includes(material) ? n < 60 : n === 0, `${n} of ${material}`).toBe(true);
  });
  it('stays inside its budgets', () => {
    const drawn = level.meshes.reduce((s, m) => s + m.indices.length / 3, 0);
    expect(drawn).toBeLessThan(70000);
    expect(level.tris.length).toBeLessThan(50000);
    expect(level.meshes.length).toBeLessThan(1000);
  });
  it('is the same every time', () => {
    const b = buildLevel();
    expect(b.tris.length).toBe(level.tris.length);
    expect(b.entities).toEqual(level.entities);
    expect(b.tris[31000]).toEqual(level.tris[31000]);
  });
});

describe('the edge of the world', () => {
  it('has nothing beyond it', () => {
    const out = (x: number) => Math.abs(x) > HALF + 0.01;
    expect(level.tris.filter(t => [t.a, t.b, t.c].some(p => out(p.x) || out(p.z))).slice(0, 2)).toEqual([]);
    for (const m of level.meshes) for (let i = 0; i < m.positions.length; i += 3) if (out(m.positions[i]!) || out(m.positions[i + 2]!)) throw new Error(`${m.name} sticks out at ${m.positions[i]}, ${m.positions[i + 2]}`);
    for (const w of level.waters) expect(Math.max(...[w.minX, w.maxX, w.minZ, w.maxZ].map(Math.abs))).toBeLessThanOrEqual(HALF);
  });
  it('has a wall on each side, facing in, from under the sea to far above it', () => {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const wall = level.tris.filter(t => [t.a, t.b, t.c].every(p => (x ? p.x === x * HALF : p.z === z * HALF)) && t.invisible);
      expect(wall.length).toBe(2);
      for (const t of wall) { const n = normal(t); expect(n.x * x + n.z * z).toBeCloseTo(-1); }
      expect(Math.min(...wall.flatMap(t => [t.a.y, t.b.y, t.c.y]))).toBeLessThan(-1600);
      expect(Math.max(...wall.flatMap(t => [t.a.y, t.b.y, t.c.y]))).toBeGreaterThanOrEqual(60000);
    }
  });
  it('has a floor everywhere inside, and bottomless-looking pits in two places only', () => {
    const holes: string[] = [], pits = new Set<string>();
    for (let x = -14950; x <= 14950; x += 97) for (let z = -14950; z <= 14950; z += 97) {
      const low = probe.column(x, z).find(h => h.ny > 0.24);
      if (!low) holes.push(`${x},${z}`); else if (low.tri.surface === 'void') pits.add(x > 3000 ? 'moat' : 'hall');
    }
    expect(holes).toEqual([]);
    expect([...pits].sort()).toEqual(['hall', 'moat']);
  });
});

describe('what is in it', () => {
  it('has thirty stars with names of their own, and says nothing about how to get them: that is in docs/LEVEL.md', () => {
    const list = stars(level);
    expect(list.length).toBe(30);
    expect(new Set(list.map(s => s.id)).size).toBe(30);
    for (const s of list) { expect(Object.keys(s).filter(k => !['kind', 'id', 'pos', 'universe'].includes(k)), s.id).toEqual([]); expect(ROUTES, s.id).toMatch(new RegExp(`^\\| ${s.id} \\|`, 'm')); }
    expect(list.filter(s => s.universe).map(s => `${s.universe!.x},${s.universe!.z}`).sort()).toEqual(['0,-1', '1,0', '3,2']);
  });
  it('gives every glitch at least one star to be good for', () => {
    const ids: GlitchId[] = ['blj', 'tunnel', 'parallel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'poundStorage', 'airSwim', 'propFly', 'cloneCrate', 'pauseBuffer', 'cornerPop', 'slopeInvert', 'ragdollCancel', 'tposeGlide', 'airStrafe', 'bhop', 'surfBoost', 'npcStorage', 'overflow'];
    expect(ids.filter(id => !ROUTES.includes(id))).toEqual([]);
  });
  it('puts everybody and everything over a floor and in the open', () => {
    const wrong: string[] = [];
    for (const e of level.entities) {
      if (e.kind === 'platform') continue;
      const name = e.kind === 'star' ? `star ${e.id}` : e.kind === 'npc' ? `npc ${e.variant}` : e.kind, { x, y, z } = e.pos, at = `${name} at ${Math.round(x)},${Math.round(y)},${Math.round(z)}`;
      const lift = e.kind === 'star' ? STAR_LIFT : e.kind === 'coin' ? COIN_LIFT : 0, floats = e.kind === 'npc' && (e.variant === 'swimmer' || e.variant === 'orbiter');
      const under = probe.below(x, y + (lift ? 0 : 30), z), over = probe.above(x, y + (lift ? 0 : 30), z);
      if (!under) wrong.push(`${at}: nothing under it`);
      else if (under.ny < 0) wrong.push(`${at}: the thing under it is a ceiling`);
      else if (!lift && !floats && Math.abs(under.y - y) > 32) wrong.push(`${at}: floor is ${Math.round(y - under.y)} below`);
      if (over && over.ny > 0 && over.y - y < 3000) wrong.push(`${at}: inside something, whose top is ${Math.round(over.y - y)} above`);
    }
    expect(wrong).toEqual([]);
  });
  it('gives thieves a star to steal and loopers a staircase', () => {
    const ids = new Set(stars(level).map(s => s.id)), npcs = level.entities.filter(e => e.kind === 'npc');
    expect(npcs.filter(n => n.variant === 'thief').map(n => ids.has(n.starId!))).toEqual([true, true]);
    const loopers = npcs.filter(n => n.variant === 'looper');
    expect(loopers.length).toBe(2);
    for (const l of loopers) { expect(l.path!.length).toBe(2); expect(l.path![1]!.y - l.path![0]!.y).toBeGreaterThan(400); }
    for (const variant of ['gulper', 'thief', 'slider', 'screamer', 'belly', 'looper', 'dancer', 'watcher', 'swimmer', 'vibrator', 'orbiter']) expect(npcs.some(n => n.variant === variant), variant).toBe(true);
  });
  it('starts paths of platforms where the platform is', () => {
    for (const e of level.entities) if (e.kind === 'platform' && e.motion.type === 'path') expect(e.motion.points[0]).toEqual(e.pos);
  });
  it('drops the player on the ground, looking at the first star', () => {
    const { pos, yaw } = level.spawn, first = stars(level).find(s => s.id === 'first')!;
    expect(probe.below(pos.x, pos.y + 20, pos.z)!.y).toBeCloseTo(pos.y, 0);
    expect(probe.above(pos.x, pos.y + 20, pos.z)).toBeNull();
    expect(Math.abs(Math.atan2(first.pos.x - pos.x, first.pos.z - pos.z) - yaw)).toBeLessThan(0.2);
    expect(Math.hypot(first.pos.x - pos.x, first.pos.z - pos.z)).toBeLessThan(1800);
  });
  it('knows where everything is by name', () => {
    const at = (p: { x: number; y: number; z: number }) => level.regions.find(r => p.x >= r.min.x && p.x <= r.max.x && p.y >= r.min.y && p.y <= r.max.y && p.z >= r.min.z && p.z <= r.max.z)?.id;
    expect(at(level.spawn.pos)).toBe('meadow');
    const want: Record<string, string> = { terrace: 'castle', shaft: 'castle', plaza: 'village', paper: 'village', geode: 'cave', cleft: 'cave', nostril: 'guts', plughole: 'lake', slide: 'meadow', tower: 'construct', sack: 'construct', duck: 'surf', toilet: 'sky', moon: 'sky', nightcap: 'mountain', upslide: 'mountain' };
    expect(Object.fromEntries(stars(level).filter(s => s.id in want).map(s => [s.id, at(s.pos)]))).toEqual(want);
  });
});
