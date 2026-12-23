/**
 * Walks the island on the real sim: places without a star can be reached honestly, link by link, and glitch stars cannot. That every star can be
 * had is proven from the spawn in tests/tas; here are the pieces of the chains, one at a time.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { indexPU, PU, type LevelData, type Vec3 } from '../../src/contracts.ts';
import { buildLevel } from '../../src/level/index.ts';
import { GRAND } from '../../src/level/districts/castle.ts';
import { STAIRS } from '../../src/level/districts/meadow.ts';
import { Rng } from '../../src/math.ts';
import { Sim } from '../../src/sim/index.ts';
import { Hands } from '../../src/sim/testkit.ts';
import { hop } from './hop.ts';
import { Probe, stars } from './probe.ts';

let level: LevelData, probe: Probe, sim: Sim, at: Record<string, Vec3>;
beforeAll(() => { level = buildLevel(); probe = new Probe(level.tris); sim = new Sim(level); at = Object.fromEntries(stars(level).map(s => [s.id, s.pos])); });
/** The floor at (x, z), looking down from y. */
const g = (x: number, z: number, y = 1e5): Vec3 => { const h = probe.floor(x, y, z); if (!h) throw new Error(`No floor at ${x}, ${z} under ${y}`); return { x, y: h.y, z }; };
const S = (id: string): Vec3 => { const q = at[id]; if (!q) throw new Error(`No star ${id}`); return g(q.x, q.z, q.y); };
/** Points to pass, each with how close counts. */
const HONEST: Record<string, () => (Vec3 | [Vec3, number])[][]> = {
  'the highland': () => [[g(-3300, -2300), g(-4700, -1900), g(-6100, -1200), g(-7500, -1050), g(-8700, -1500), g(-10800, -1250)]],
  'the roof of the blank building': () => [[g(-2210, 8150, 400), g(-2210, 9000, 1200), g(-2210, 9950), g(-1900, 9950), g(-1470, 8300), g(-1470, 7950), g(-1850, 7940)]],
  'the cabin': () => [[g(1800, -6700), g(0, -6850), g(-1500, -7100), g(-2050, -7300)]],
  'the roofs of the village, by the window boxes': () => [[g(7980, -300), g(7790, -435, 1000), g(7790, -175, 1200), g(7790, -460, 1450), g(7600, -480), g(7600, -960), g(7640, -1175, 1850)], [g(7600, -1170, 1850), g(7790, -1180, 1900)]],
};
describe('honest routes', () => {
  it.each(Object.keys(HONEST))('%s', name => {
    for (const chain of HONEST[name]!()) for (let i = 1; i < chain.length; i++) {
      const p = chain[i - 1]!, q = chain[i]!, from = Array.isArray(p) ? p[0] : p, [to, near] = Array.isArray(q) ? q : [q, 170];
      const done = hop(sim, { from, to, near });
      expect(done, `from ${JSON.stringify(from)} to ${JSON.stringify(to)}`).not.toBeNull();
      // Somebody who hammers jump between two walls is bound to hit the first frame now and then. That is how they find out.
      expect(done!.glitches.filter(id => !(done!.move === 'kicks' && id === 'firstie'))).toEqual([]);
    }
  });
  it('the lift, the gondola and the cannon in the well go where they should', () => {
    for (const [variant, high] of [['lift', 2950], ['gondola', 3950]] as const) {
      const s = new Sim(level), h = new Hands(s), e = level.entities.find(q => q.kind === 'platform' && q.variant === variant)!;
      s.teleport({ x: e.pos.x, y: e.pos.y + 40, z: e.pos.z + 20 }, 0);
      let top = 0; h.run(420, {}, () => { top = Math.max(top, s.player.pos.y); return false; });
      expect(top, variant).toBeGreaterThan(high);
    }
    const s = new Sim(level), h = new Hands(s), p = s.player;
    s.teleport({ x: 9150, y: 700, z: 1350 }, 0);
    h.run(90, {}); expect(p.action).toBe('grabbed');
    h.run(3, { jump: true }); h.run(200, {}, () => p.grounded);
    expect(p.pos.y).toBeGreaterThan(600);
  });
});

/** Star, and the best places to try for it from. */
const CLOSED: Record<string, () => Vec3[]> = {
  nail: () => [3200, 2900].map(d => g(STAIRS.x + Math.sin(STAIRS.yaw) * d, STAIRS.z + Math.cos(STAIRS.yaw) * d)),
  belfry: () => [g(6300, -6900, 3100), g(6700, -6900, 3100)], paper: () => [g(8950, 200)], stack: () => [g(10800, 3330, 2400)], spat: () => [g(9500, 9000)],
  plinth: () => [{ x: 2600, y: 440, z: 8800 }, g(2500, 9000), g(1200, 10300, 1400)], tower: () => [g(2700, 10250)], sack: () => [g(-1850, 9600, 700), g(-1560, 9900, 400), g(-1700, 9750, 400)], runway: () => [g(1000, 11500, 1700)],
  duck: () => [{ x: -11200, y: -80, z: 11300 }], upslide: () => [g(-3700, -3800), g(-3850, -4900)], grater: () => [g(4600, 2400), g(4900, 2650)],
  shaft: () => [g(9080, -7450, 1800), g(9300, -7300, 1800)], cleft: () => [330, 600].map(d => g(-6300 + Math.sin(-0.42) * d, -8350 + Math.cos(-0.42) * d, 900)),
};
const closed = (id: string, places: Vec3[]): void => {
  for (const from of places) {
    const s = new Sim(level), done = hop(s, { from, to: S(id), near: 200, dy: 200 });
    if (done) expect(done.glitches, `reached with ${done.move} after ${done.wait}`).not.toEqual([]);
  }
};
describe('stars no honest move reaches', () => {
  it.each(Object.keys(CLOSED))('%s', id => closed(id, CLOSED[id]!()));
});

describe('what people do who have only just found out', () => {
  it('walk out on the diving board and hold forward: nearly everybody goes down the gutter to its end, and most of them on to the first ramp', () => {
    const yaw = -0.15, tip = { x: -11832, z: -686 }; let end = 0, on = 0;
    for (let n = 1; n <= 12; n++) {
      const r = new Rng(n * 77), s = new Sim(level), h = new Hands(s, n), p = s.player, side = r.range(-90, 90), back = r.range(500, 900), aim = yaw + r.range(-0.12, 0.12), at = r.next() < 0.75 ? r.range(-40, 260) : -999, hold = r.int(2, 14);
      s.teleport({ x: tip.x - Math.sin(yaw) * back + Math.cos(yaw) * side, y: 2650, z: tip.z - Math.cos(yaw) * back - Math.sin(yaw) * side }, yaw); h.run(20, {});
      let jump = 0, last = -1e9;
      h.run(300, () => {
        const left = (tip.x - p.pos.x) * Math.sin(yaw) + (tip.z - p.pos.z) * Math.cos(yaw);
        if (p.grounded && left < at && jump === 0) jump = hold; if (jump > 0) jump--;
        return { yaw: p.action === 'surf' && p.speed > 20 ? Math.atan2(p.vel.x, p.vel.z) * 0.7 + aim * 0.3 : aim, jump: jump > 0 };
      }, () => { if (p.action === 'surf') last = p.pos.z; return p.swimming; });
      if (last > 1100) end++; if (last > 1950) on++;
    }
    expect(end).toBeGreaterThanOrEqual(11); expect(on).toBeGreaterThanOrEqual(8);
  });
  it.each([['the bathroom behind the painted tunnel', STAIRS, { x: -8890, z: -585 }], ['the front door of the castle', GRAND, { x: 7000, z: -6000 }]] as const)('go backwards up the stairs and do not stop: through %s', (_name, s, wall) => {
    const X = Math.sin(s.yaw), Z = Math.cos(s.yaw); let through = 0;
    for (let n = 1; n <= 12; n++) {
      const r = new Rng(n * 31), sim = new Sim(level), h = new Hands(sim, n), way = { yaw: s.yaw + r.range(-0.04, 0.04), crouch: true, mash: { jump: r.range(6.5, 10) } };
      sim.teleport({ x: s.x + X * 120, y: g(s.x + X * 120, s.z + Z * 120, 700).y + 60, z: s.z + Z * 120 }, s.yaw + Math.PI); h.run(5, {}); h.run(3, { crouch: true }); h.run(260, way, () => h.glitched('tunnel'));
      const t = h.events.find(e => e.type === 'glitch' && e.id === 'tunnel'); if (t?.type === 'glitch' && Math.hypot(t.pos.x - wall.x, t.pos.z - wall.z) < 700) through++;
    }
    expect(through).toBeGreaterThanOrEqual(6);
  });
});

describe('set-ups', () => {
  it('sack: roof slide, wall, heap, jump on the bounce with the stick to the east', () => {
    const s = new Sim(level), h = new Hands(s, 7), p = s.player, to = () => Math.atan2(at.sack!.x - p.pos.x, at.sack!.z - p.pos.z);
    s.teleport({ x: -1850, y: 2085, z: 7940 }, 0);
    h.run(200, { yaw: 0 }, () => p.action === 'ragdoll');
    expect(p.action).toBe('ragdoll');
    h.run(60, { yaw: to(), mash: { jump: 7 } }, () => p.action !== 'ragdoll');
    expect(h.glitched('ragdollCancel')).toBe(true);
    h.run(80, () => ({ yaw: to(), jump: s.tick % 6 < 4 || p.action === 'jump' }), () => s.collected.has('sack'));
    expect(s.collected.has('sack')).toBe(true);
  });
  it('moon: three stored pounds on the lawn', () => {
    const tries = [3, 4].map(n => {
      const s = new Sim(level), h = new Hands(s), p = s.player, to = () => Math.atan2(at.moon!.x - p.pos.x, at.moon!.z - p.pos.z);
      const away = -0.69; // every dive carries a little way, so dive along the lawn, not off it
      s.teleport({ x: 3000, y: 6480, z: 2300 }, away);
      h.run(5, {}); h.run(16, { jump: true }); for (let i = 0; i < n; i++) { h.tap('crouch', { yaw: away }); h.tap('attack', { yaw: away }); }
      h.run(120, {}, () => p.grounded); h.run(1, {});
      h.run(400, () => ({ yaw: to(), jump: true, push: Math.hypot(at.moon!.x - p.pos.x, at.moon!.z - p.pos.z) < 70 ? 0 : 1 }), () => s.collected.has('moon') || p.pos.y < 6000);
      return s.collected.has('moon');
    });
    expect(tries).toContain(true);
  });
  it('nightcap: 190 or more backwards at the foot of the cone goes over the top of it, and comes down somewhere on the mountain', () => {
    // The whole of it, from the cabin to the deckchair, is a route: src/tas/chains/nightcap.ts.
    for (const v of [210, 250, 300]) {
      const s = new Sim(level), h = new Hands(s), p = s.player, q = at.nightcap!, to = () => Math.atan2(q.x - p.pos.x, q.z - p.pos.z);
      s.teleport({ x: -1500, y: 4100, z: -7780 }, to() + Math.PI);
      h.run(20, {}, () => p.grounded); h.run(3, { yaw: to() + Math.PI, push: 0.1 }); p.setForward(-v);
      let over = false;
      h.run(200, () => ({ yaw: to(), jump: true }), () => { over ||= p.pos.y > q.y && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 2500; return over; });
      expect(over, `at ${v}`).toBe(true);
    }
  });
  it('parallel: glue, a hill at your back, four seconds of mashing, and out to the east or the north', () => {
    const away = (leave: (h: Hands) => void): { x: number; z: number } => {
      const s = new Sim(level), h = new Hands(s, 10), p = s.player;
      s.teleport({ x: 8650, y: 380, z: -4000 }, 0);
      h.run(5, {}); h.run(150, { yaw: Math.PI, crouch: true, mash: { jump: 10 } }, () => p.forwardVel < -11600);
      expect(p.forwardVel).toBeLessThan(-11600);
      h.run(2, {}); leave(h);
      return { x: indexPU(p.pos.x), z: indexPU(p.pos.z) };
    };
    expect(away(h => { h.tap('attack', { yaw: Math.PI / 2 }); h.run(3, { yaw: Math.PI / 2 }); })).toEqual({ x: 1, z: 0 });
    const north = away(h => { h.run(9, { jump: true }); });
    expect(north.x).toBe(0); expect(north.z).toBeLessThan(0);
  });
  it('the parallel stars are where the pedestals are, over there and only over there', () => {
    for (const star of stars(level)) if (star.universe) for (const [u, there] of [[{ x: 0, z: 0 }, false], [star.universe, true]] as const) {
      const s = new Sim(level), h = new Hands(s);
      s.teleport({ x: star.pos.x + PU * u.x, y: star.pos.y - 20, z: star.pos.z + PU * u.z }, 0);
      h.run(20, {});
      expect(s.collected.has(star.id), `${star.id} in ${JSON.stringify(u)}`).toBe(there);
    }
  });
});
