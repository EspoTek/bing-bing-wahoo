/** The honest moves: how far, how high, how quickly. These are what the level is built to. */
import { describe, expect, it } from 'vitest';
import { Hands, TestWorld, type Doing } from '../../src/sim/testkit.ts';

const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2;
const flat = (): Hands => new Hands(new TestWorld().floor().sim());

/** Fly until landing. */
function flight(h: Hands, air: Doing): { height: number; distance: number; ticks: number } {
  const { player } = h.sim, x = player.pos.x, z = player.pos.z;
  let height = 0;
  const ticks = h.run(300, air, s => { height = Math.max(height, s.player.pos.y); return s.player.grounded; });
  return { height, distance: Math.hypot(player.pos.x - x, player.pos.z - z), ticks };
}
const running = (): Hands => { const h = flat(); h.run(30, { yaw: N }); return h; };

describe('running', () => {
  it('reaches full speed in half a second and stops in under half', () => {
    const h = flat();
    const up = h.run(60, { yaw: N }, s => s.player.forwardVel >= 32);
    expect(up).toBeLessThanOrEqual(16);
    const z = h.sim.player.pos.z, down = h.run(60, {}, s => s.player.forwardVel === 0);
    expect(down).toBeLessThanOrEqual(14);
    expect(h.sim.player.pos.z - z).toBeLessThan(200);
    expect(h.sim.player.action).toBe('idle');
  });
  it('turns ninety degrees in a quarter of a second, and round from standing at once', () => {
    const h = running();
    h.run(8, { yaw: E });
    expect(Math.abs(h.sim.player.yaw - E)).toBeLessThan(0.05);
    const s = flat();
    s.run(1, { yaw: S });
    expect(Math.cos(s.sim.player.yaw - S)).toBeCloseTo(1, 5);
  });
  it('skids round when reversed', () => {
    const h = running();
    h.run(2, { yaw: S });
    expect(h.sim.player.action).toBe('turnaround');
    expect(h.run(40, { yaw: S }, s => s.player.vel.z < -30)).toBeLessThan(22);
  });
  it('walks up steps, along walls, and does not walk through them', () => {
    const t = new TestWorld().floor().stairs(0, 0, 300, 10, 30, 60).paper(900, -5000, 900, 5000).box(-600, 0, 0, 300, 500, 300);
    const h = new Hands(t.sim());
    h.run(50, { yaw: N });
    expect(h.sim.player.pos.y).toBe(300);
    h.sim.teleport({ x: 700, y: 0, z: -2000 }, 0);
    h.run(60, { yaw: 0.5 });
    expect(h.sim.player.pos.x).toBeCloseTo(850, 1);
    expect(h.sim.player.pos.z).toBeGreaterThan(-800);
    h.sim.teleport({ x: 0, y: 0, z: 0 }, W);
    h.run(60, { yaw: W });
    expect(h.sim.player.pos.x).toBeCloseTo(-400, 1);
  });
  it('crawls slowly and sticks to what a runner slides down', () => {
    const t = new TestWorld().floor().ramp(0, 0, 200, 2000, 1000, 1100);
    const h = new Hands(t.sim());
    h.run(4, { crouch: true });
    h.run(150, { yaw: N, crouch: true });
    expect(h.sim.player.action).toBe('crawl');
    expect(h.sim.player.pos.y).toBeGreaterThan(300);
    const r = new Hands(t.sim());
    r.run(150, { yaw: N });
    expect(r.sim.player.pos.y).toBeLessThan(500);
    expect(r.events.some(e => e.type === 'land' || e.type === 'step')).toBe(true);
  });
});

describe('jumps', () => {
  const near = (value: number, target: number, slack: number): void => {
    expect(value).toBeGreaterThan(target - slack);
    expect(value).toBeLessThan(target + slack);
  };
  it('single: 240 standing, 340 running and 800 far; a tap is a third of that', () => {
    const a = flat(); a.run(1, { jump: true });
    near(flight(a, { jump: true }).height, 242, 5);
    const b = running(); b.run(1, { yaw: N, jump: true });
    const r = flight(b, { yaw: N, jump: true });
    near(r.height, 338, 8); near(r.distance, 800, 40);
    const c = running(); c.run(1, { yaw: N, jump: true });
    near(flight(c, { yaw: N }).height, 110, 20);
  });
  it('double 480 and triple 630, with a press a little before each landing', () => {
    const h = running();
    const heights: number[] = [], actions: string[] = [];
    for (let i = 0; i < 3; i++) {
      let top = 0;
      h.run(1, { yaw: N });
      h.run(1, { yaw: N, jump: true });
      // Let go near the end of the flight, press again three ticks before the ground.
      h.run(200, (s, i) => ({ yaw: N, jump: i < 6 || s.player.vel.y > 0 }), s => { top = Math.max(top, s.player.pos.y); if (s.player.actionTicks === 2) actions.push(s.player.action); return s.player.vel.y < 0 && s.player.pos.y + 3 * s.player.vel.y < 0; });
      heights.push(top);
    }
    expect(actions).toEqual(['jump', 'doubleJump', 'tripleJump']);
    near(heights[1]!, 480, 10); near(heights[2]!, 630, 10);
  });
  it('backflip and sideflip: 510', () => {
    const b = flat(); b.run(5, { crouch: true }); b.run(1, { crouch: true, jump: true });
    expect(b.sim.player.action).toBe('backflip');
    near(flight(b, { jump: true }).height, 512, 8);
    const s = running(); s.run(3, { yaw: S }); s.run(1, { yaw: S, jump: true });
    expect(s.sim.player.action).toBe('sideflip');
    const f = flight(s, { yaw: S, jump: true });
    near(f.height, 512, 8);
    expect(s.sim.player.vel.z).toBeLessThan(-25);
  });
  it('long jump: 1100 far, whichever finger comes first', () => {
    for (const first of ['crouch', 'jump', 'both']) {
      const h = running();
      if (first === 'crouch') h.run(2, { yaw: N, crouch: true });
      if (first === 'jump') h.run(1, { yaw: N, jump: true });
      h.run(1, { yaw: N, crouch: true, jump: true });
      expect(h.sim.player.action).toBe('longJump');
      const f = flight(h, { yaw: N, crouch: true, jump: true });
      near(f.distance, 1130, 80);
    }
  });
  it('coyote time, and a wall kick', () => {
    const t = new TestWorld().floor({ y: -2000 }).box(0, -500, 0, 1000, 500, 1000).box(0, -500, 1600, 1000, 3000, 400);
    const h = new Hands(t.sim());
    h.run(60, { yaw: N }, s => s.player.action === 'freefall');
    h.run(2, { yaw: N });
    h.run(1, { yaw: N, jump: true });
    expect(h.sim.player.action).toBe('jump');
    h.run(60, { yaw: N, jump: true }, s => s.player.wallNormal !== null);
    h.run(12, { yaw: N });
    expect(h.sim.player.action).toBe('wallSlide');
    h.run(1, { yaw: N, jump: true });
    expect(h.sim.player.action).toBe('wallKick');
    expect(h.sim.player.vel.y).toBeGreaterThan(50);
    expect(h.sim.player.vel.z).toBeLessThan(-20);
  });
  it('grabs a ledge, climbs it, or hops up fast', () => {
    const t = new TestWorld().floor().box(0, 0, 500, 1000, 370, 400);
    const h = new Hands(t.sim());
    h.run(8, { yaw: N });
    h.run(1, { yaw: N, jump: true });
    h.run(60, { yaw: N, jump: true }, s => s.player.action === 'ledgeHang');
    expect(h.sim.player.action).toBe('ledgeHang');
    h.run(40, { yaw: N }, s => s.player.grounded);
    expect(h.sim.player.pos.y).toBe(370);
    expect(h.events.some(e => e.type === 'ledge')).toBe(true);
  });
  it('dives, slides on the belly and rolls out of it', () => {
    const h = running();
    h.run(8, { yaw: N, jump: true });
    h.run(1, { yaw: N, attack: true });
    expect(h.sim.player.action).toBe('dive');
    expect(h.sim.player.forwardVel).toBeCloseTo(47, 0);
    h.run(60, { yaw: N }, s => s.player.action === 'bellySlide');
    expect(h.sim.player.action).toBe('bellySlide');
    h.run(4, { yaw: N });
    h.run(1, { yaw: N, jump: true });
    expect(h.sim.player.action).toBe('rollout');
  });
  it('slide kick, jump kick, punches', () => {
    const h = running();
    h.run(2, { yaw: N, crouch: true });
    h.run(1, { yaw: N, crouch: true, attack: true });
    expect(h.sim.player.action).toBe('slideKick');
    const k = flat();
    k.run(4, { jump: true }); k.run(1, { jump: true, attack: true });
    expect(k.sim.player.action).toBe('jumpKick');
    const p = flat(), seen = new Set<number>();
    p.run(30, { mash: { attack: 7 } }, s => { if (s.player.action === 'punch') seen.add(s.player.actionArg); return false; });
    expect([...seen]).toEqual([0, 1, 2]);
  });
  it('a ground pound stops everything', () => {
    const h = flat();
    h.sim.player.setForward(900);
    h.sim.player.setAction('walk');
    h.run(1, { yaw: N, jump: true });
    h.run(10, { yaw: N });
    h.run(1, { crouch: true });
    h.run(300, {}, s => s.player.action === 'poundLand');
    expect(h.sim.player.speed).toBe(0);
    expect(h.events.some(e => e.type === 'pound')).toBe(true);
  });
});

describe('water', () => {
  const pool = (): Hands => {
    const t = new TestWorld().floor({ y: -1000 }).box(0, -1000, -1500, 3000, 1000, 1000).water(-4000, 4000, -4000, 4000, -60, -1000);
    t.spawn = { x: 0, y: 0, z: -1200 };
    return new Hands(t.sim());
  };
  it('falls in, floats up, jumps out', () => {
    const h = pool();
    h.run(60, { yaw: N }, s => s.player.action === 'swimIdle' || s.player.action === 'swim');
    expect(h.sim.player.inWater).toBe(true);
    expect(h.events.some(e => e.type === 'splash' && e.entering)).toBe(true);
    h.run(60, { jump: true });
    h.run(90, { yaw: S });
    expect(h.sim.player.pos.y).toBeCloseTo(-140, 0);
    expect(h.sim.player.glitches.has('airSwim')).toBe(false);
    h.run(1, { yaw: S, jump: true });
    expect(h.sim.player.action).toBe('jump');
    expect(h.sim.player.inWater).toBe(true);
    h.run(60, { yaw: S, jump: true }, s => s.player.grounded);
    expect(h.sim.player.pos.y).toBe(0);
    expect(h.sim.player.inWater).toBe(false);
  });
});

describe('surfaces and platforms', () => {
  it('is carried by platforms, sideways, up and round', () => {
    const top = (): ReturnType<TestWorld['level']>['tris'] => new TestWorld().box(0, 0, 0, 400, 40, 400).tris;
    const t = new TestWorld().floor({ y: -500 }).entity(
      { kind: 'platform', pos: { x: 0, y: -40, z: 0 }, variant: 'a', tris: top(), meshes: [], motion: { type: 'path', points: [{ x: 0, y: -40, z: 0 }, { x: 1000, y: 260, z: 0 }], ticksPerLeg: 100, pauseTicks: 20 } },
      { kind: 'platform', pos: { x: 3000, y: -40, z: 0 }, variant: 'b', tris: top(), meshes: [], motion: { type: 'spin', radPerTick: 0.05 } },
    );
    const h = new Hands(t.sim());
    h.run(119, {});
    expect(h.sim.player.pos.x).toBeCloseTo(1000, 0);
    expect(h.sim.player.pos.y).toBeCloseTo(300, 0);
    h.sim.teleport({ x: 3100, y: 0, z: 0 }, 0);
    h.run(63, {});
    expect(Math.hypot(h.sim.player.pos.x - 3000, h.sim.player.pos.z)).toBeCloseTo(100, 0);
    expect(h.sim.player.grounded).toBe(true);
    const yaw = h.sim.player.yaw;
    h.run(1, {});
    expect(h.sim.player.yaw).not.toBe(yaw);
  });
  it('bounces, burns, pushes, slips and respawns', () => {
    const t = new TestWorld().floor({ size: 500 }).floor({ x: 2000, size: 300, surface: 'bounce' }).floor({ x: 4000, size: 300, surface: 'lava' })
      .floor({ x: 6000, size: 300, surface: 'conveyor', push: { x: 0, y: 0, z: 8 } }).floor({ x: 8000, size: 300, surface: 'void' }).ramp(10000, 0, 0, 1000, 3000, 3000, 'slippery').floor({ x: 10000, z: -2000, size: 2000 });
    const h = new Hands(t.sim());
    const at = (x: number, y = 200): void => { h.events.length = 0; h.sim.teleport({ x, y, z: 0 }, 0); };
    at(2000); h.run(30, {});
    expect(h.sim.player.pos.y).toBeGreaterThan(300);
    at(4000); h.run(30, {});
    expect(h.sim.player.pos.y).toBeGreaterThan(300);
    h.run(400, {});
    expect(h.events.some(e => e.type === 'respawn' && e.reason === 'burnt')).toBe(true);
    at(6000, 0); h.run(20, {});
    expect(h.sim.player.pos.z).toBeCloseTo(160, 0);
    at(8000); h.run(20, {});
    expect(h.events.some(e => e.type === 'respawn' && e.reason === 'fell')).toBe(true);
    h.events.length = 0; h.sim.teleport({ x: 10000, y: 2100, z: 2000 }, 0); h.run(20, {});
    expect(h.sim.player.action).toBe('slide');
    expect(h.sim.player.vel.z).toBeLessThan(-20);
    h.events.length = 0; h.sim.teleport({ x: 0, y: -4000, z: 0 }, 0); h.run(40, {});
    expect(h.events.some(e => e.type === 'respawn')).toBe(true);
    expect(h.sim.player.action).toBe('respawn');
    h.run(150, {});
    expect(h.sim.player.action).toBe('idle');
    expect(h.sim.player.pos.y).toBe(0);
  });
});

describe('things', () => {
  it('stars: collected once, danced for only when nothing else is going on; the last one breaks the game', () => {
    const t = new TestWorld().floor().entity(
      { kind: 'star', id: 'a', pos: { x: 0, y: 130, z: 500 } }, { kind: 'star', id: 'b', pos: { x: 0, y: 130, z: 3000 } },
      { kind: 'star', id: 'far', pos: { x: 0, y: 130, z: 0 }, universe: { x: 1, z: 0 } }, { kind: 'coin', pos: { x: 0, y: 75, z: 800 } });
    const h = new Hands(t.sim());
    h.run(17, { yaw: N });
    const danced = h.run(20, {}, s => s.player.action === 'starDance');
    expect(danced).toBeLessThan(20);
    expect(h.sim.collected).toEqual(new Set(['a']));
    expect(h.sim.starTotal).toBe(3);
    h.run(60, { yaw: N });
    expect(h.sim.player.action).toBe('walk');
    expect(h.sim.coins).toBe(1);
    // At a thousand a tick it is still a star in the way.
    h.sim.player.setForward(1000);
    h.run(3, { yaw: N });
    expect(h.sim.collected.has('b')).toBe(true);
    expect(h.sim.player.speed).toBeGreaterThan(900);
    expect(h.sim.unhinged).toBe(false);
    h.sim.teleport({ x: 32768, y: 0, z: 0 }, 0);
    h.run(2, {});
    expect(h.sim.collected.size).toBe(3);
    expect(h.sim.unhinged).toBe(true);
    expect(h.events.some(e => e.type === 'allStars')).toBe(true);
    // Unhinged: jump on air, as often as you like.
    for (let i = 0; i < 6; i++) { h.run(10, { jump: true }); h.run(1, {}); }
    expect(h.sim.player.pos.y).toBeGreaterThan(1200);
  });
  it('crates: carried, thrown, stood on, broken, back home', () => {
    const t = new TestWorld().floor().entity({ kind: 'crate', pos: { x: 0, y: 0, z: 160 } }).box(0, 0, 6000, 4000, 1000, 400);
    const h = new Hands(t.sim());
    h.run(1, { yaw: N });
    h.run(1, { attack: true });
    expect(h.sim.player.heldId).toBe(0);
    h.run(20, { yaw: N });
    h.run(1, { yaw: N, attack: true });
    expect(h.sim.player.heldId).toBeNull();
    const crate = h.sim.entities[0]!;
    h.run(60, {});
    expect(crate.pos.y).toBe(0);
    expect(crate.pos.z).toBeGreaterThan(h.sim.player.pos.z + 200);
    h.sim.teleport({ x: crate.pos.x, y: 110, z: crate.pos.z }, 0);
    h.run(10, {});
    expect(h.sim.player.pos.y).toBe(110);
    h.run(10, { jump: true });
    h.run(1, { crouch: true });
    h.run(60, {}, s => s.player.grounded);
    h.run(2, {});
    expect(crate.active).toBe(false);
    expect(h.events.some(e => e.type === 'crateBreak')).toBe(true);
    h.sim.teleport({ x: 3000, y: 0, z: 3000 }, 0);
    h.run(260, {});
    expect(crate.active).toBe(true);
    expect(crate.pos.z).toBe(160);
  });
  it('a cannon is aimed with the stick and fired with jump', () => {
    const t = new TestWorld().floor().entity({ kind: 'cannon', pos: { x: 0, y: 0, z: 400 }, yaw: 0, pitch: 0.5, power: 90 });
    const h = new Hands(t.sim());
    h.run(60, { yaw: N }, s => s.player.action === 'grabbed');
    h.run(20, { yaw: E, camYaw: 0 }); // screen left, for a camera that looks along +Z
    h.run(1, { jump: true });
    expect(h.sim.player.action).toBe('freefall');
    expect(h.sim.player.vel.x).toBeGreaterThan(40);
    expect(h.sim.player.vel.y).toBeGreaterThan(40);
  });
});

describe('too steep to stand on', () => {
  const chute = () => { const w = new TestWorld().floor(); w.ramp(0, 0, 400, 1200, 3300, 1905, 'ice'); return w.sim(); };
  const best = (d: Doing, speed = 0): number => {
    const sim = chute(), hands = new Hands(sim, 2);
    let high = 0;
    sim.player.setForward(speed);
    hands.run(300, { yaw: 0, ...d }, () => { high = Math.max(high, sim.player.pos.y); return false; });
    return high;
  };
  it('mashing jump, attack, or both with a stick that says up goes nowhere', () => {
    expect(best({ mash: { jump: 8 } })).toBeLessThan(700);
    expect(best({ mash: { attack: 8 } })).toBeLessThan(700);
    expect(best({ mash: { jump: 7, attack: 5 } })).toBeLessThan(1000);
  });
  it('a jump off it is a steep jump: downhill, facing downhill', () => {
    const sim = chute(), hands = new Hands(sim);
    sim.teleport({ x: 0, y: 580, z: 1400 }, 0);
    hands.run(6, { yaw: 0 });
    expect(sim.player.slipping).toBe(true);
    hands.run(4, { yaw: 0, jump: true });
    expect(sim.player.action).toBe('steepJump');
    expect(sim.player.vel.z).toBeLessThan(-8);
    expect(Math.cos(sim.player.yaw)).toBeLessThan(-0.9);
  });
  it('unless it is fast, or backwards', () => {
    expect(best({ mash: { jump: 8 } }, 110)).toBeGreaterThan(1500);
    const sim = chute(), hands = new Hands(sim);
    sim.teleport({ x: 0, y: 100, z: 420 }, Math.PI);
    sim.player.setForward(-20);
    let high = 0;
    hands.run(300, { yaw: 0, crouch: true, mash: { jump: 8 } }, () => { high = Math.max(high, sim.player.pos.y); return false; });
    expect(high).toBeGreaterThan(1800);
    expect(hands.glitched('blj')).toBe(true);
  });
});
