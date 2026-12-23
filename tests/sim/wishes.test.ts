/** Things the route runners ran into: each was a bug once. */
import { describe, expect, it } from 'vitest';
import { Hands, TestWorld } from '../../src/sim/testkit.ts';

const N = 0, S = Math.PI, E = Math.PI / 2;

describe('asked for by people with routes to run', () => {
  it('crouch and jump at any small distance from each other, standing still: a backflip, not a ground pound', () => {
    for (const gap of [0, 1, 2, 3, 4, 6]) {
      const h = new Hands(new TestWorld().floor().sim());
      h.run(20);
      if (gap) h.run(gap, { crouch: true });
      h.run(6, { crouch: true, jump: true });
      expect(h.sim.player.action, `jump ${gap} ticks after crouch`).toBe('backflip');
      // And a new press of crouch up there still means what it always meant.
      h.run(2, { jump: true }); h.run(1, { crouch: true });
      expect(h.sim.player.action).toBe('groundPound');
    }
  });
  it('a pound stops everything, whatever it comes down on', () => {
    for (const under of ['floor', 'slope', 'water'] as const) {
      const t = new TestWorld();
      if (under === 'slope') t.ramp(0, 0, -7000, 14000, 14000, 14000 * Math.tan(0.9)); // 52 degrees
      else t.floor({ y: under === 'water' ? -900 : 0 });
      if (under === 'water') t.water(-14000, 14000, -14000, 14000, 0, -900);
      const h = new Hands(t.sim()), p = h.sim.player, floor = under === 'slope' ? h.sim.world.floorBelow(0, 50000, 0)!.y : 0;
      h.sim.teleport({ x: 0, y: floor + 400, z: 0 }, E);
      p.setForward(-5000);
      h.run(1, { crouch: true });
      expect(p.action).toBe('groundPound');
      h.run(90, {}, () => p.action !== 'groundPound');
      h.run(3);
      expect(p.speed, under).toBeLessThan(80);
      h.run(1, { attack: true });
      expect(p.speed, `${under}, and nothing comes back later`).toBeLessThan(80);
    }
  });
  it('a new press of crouch stops a long jump in the air; holding it, or pressing it just before landing, does not', () => {
    const h = new Hands(new TestWorld().floor().sim()), p = h.sim.player;
    h.run(20, { yaw: N }); h.run(1, { yaw: N, crouch: true }); h.run(8, { yaw: N, crouch: true, jump: true });
    expect(p.action).toBe('longJump');
    h.run(2, { yaw: N }); h.run(1, { yaw: N, crouch: true });
    expect(p.action).toBe('groundPound');
    const k = new Hands(new TestWorld().floor().sim()), q = k.sim.player;
    k.run(20, { yaw: N }); k.run(1, { yaw: N, crouch: true }); k.run(8, { yaw: N, crouch: true, jump: true });
    k.run(60, { yaw: N }, () => q.vel.y < 0 && q.pos.y < 90);
    k.run(20, { yaw: N, crouch: true }, () => q.grounded);
    expect(q.action).toBe('crouchSlide');
    expect(q.speed).toBeGreaterThan(30);
  });
  it('blj: a lift going up catches up with every jump', () => {
    const t = new TestWorld().floor().box(0, 0, 1000, 6000, 3000, 1200), slab = new TestWorld().box(0, -40, 0, 600, 40, 700).tris;
    t.entity({ kind: 'platform', pos: { x: 0, y: 10, z: 0 }, variant: 'lift', tris: slab, meshes: [], motion: { type: 'path', points: [{ x: 0, y: 10, z: 0 }, { x: 0, y: 1300, z: 0 }], ticksPerLeg: 130, pauseTicks: 10 } });
    const h = new Hands(t.sim()), p = h.sim.player;
    h.sim.teleport({ x: 0, y: 12, z: 330 }, S);
    h.run(140, { yaw: N, crouch: true, mash: { jump: 8 } });
    expect(p.forwardVel).toBeLessThan(-90);
  });
  it('a ramp turns speed instead of eating it', () => {
    const t = new TestWorld().floor().ramp(0, 0, 1000, 4000, 600, 600 * Math.tan(1.2)); // 69 degrees
    const h = new Hands(t.sim()), p = h.sim.player;
    h.sim.teleport({ x: 0, y: 0, z: 200 }, N);
    p.setForward(250); p.setAction('walk');
    let up = 0;
    h.run(12, { yaw: N }, () => { up = Math.max(up, p.vel.y); return false; });
    expect(up).toBeGreaterThan(190);
  });
  it('touching the end of something and flying on is not landing on what is far below', () => {
    let lost = 0;
    for (let z = -300; z <= 0; z += 13) for (const surface of ['default', 'surf'] as const) {
      // A ledge that ends at z 0, 3000 over the ground, reached at 200 a tick.
      const t = new TestWorld().floor().quad({ x: -500, y: 3000, z: -900 }, { x: -500, y: 3000, z: 0 }, { x: 500, y: 3000, z: 0 }, { x: 500, y: 3000, z: -900 }, surface);
      const h = new Hands(t.sim()), p = h.sim.player;
      h.sim.teleport({ x: 0, y: 3030, z }, N);
      p.setForward(200); p.vel.y = -60;
      h.run(3);
      if (p.pos.y < 2000) lost++;
    }
    expect(lost).toBe(0);
  });
  it('whoever jumps with half of the body through a ceiling falls out of it at once', () => {
    for (let v = 150; v < 330; v += 7) for (const y of [900, 933, 967]) {
      const h = new Hands(new TestWorld().floor().box(0, y, 0, 3000, 250, 3000).sim()), p = h.sim.player;
      h.sim.teleport({ x: 0, y: 200, z: 0 }, N);
      p.vel.y = v; p.setAction('tripleJump');
      let hanging = 0, longest = 0;
      h.run(200, { yaw: N, jump: true }, () => { hanging = p.pos.y === p.prevPos.y ? hanging + 1 : 0; longest = Math.max(longest, hanging); return p.grounded; });
      expect(longest, `${v} up at a ceiling at ${y}`).toBeLessThan(6);
    }
  });
  it('one wall is not a ladder; two that face each other are; ice is neither', () => {
    const climb = (walls: (t: TestWorld) => void, hz: number, back = false): number => {
      const t = new TestWorld().floor(); walls(t);
      const h = new Hands(t.sim(), hz), p = h.sim.player; let top = 0;
      h.run(1200, () => ({ yaw: back && p.wallNormal ? Math.atan2(-p.wallNormal.x, -p.wallNormal.z) : back ? p.yaw : N, mash: { jump: hz } }), () => { top = Math.max(top, p.pos.y); return false; });
      return top;
    };
    const wall = (surface: 'default' | 'ice') => (t: TestWorld): void => { t.box(0, 0, 700, 4000, 9000, 1000, surface); };
    for (const hz of [5, 8, 10]) {
      expect(climb(wall('default'), hz), `${hz} Hz`).toBeLessThan(900);
      expect(climb(wall('ice'), hz)).toBeLessThan(700);
    }
    const alley = (surface: 'default' | 'ice') => (t: TestWorld): void => { t.box(0, 0, 700, 4000, 9000, 1000, surface).box(0, 0, -700, 4000, 9000, 1000, surface); };
    expect(climb(alley('default'), 8, true)).toBeGreaterThan(2500);
    expect(climb(alley('ice'), 8, true)).toBeLessThan(700);
  });
  it('nobody stays down for ever: under a crate, between crates, in a heap of them', () => {
    // A slab comes down to 110 over the ground, on to a body that needs 160.
    const slab = new TestWorld().box(0, 0, 0, 900, 40, 900).tris;
    const t = new TestWorld().floor().entity({ kind: 'platform', pos: { x: 0, y: 400, z: 0 }, variant: 'press', tris: slab, meshes: [], motion: { type: 'path', points: [{ x: 0, y: 400, z: 0 }, { x: 0, y: 110, z: 0 }], ticksPerLeg: 20, pauseTicks: 400 } });
    const h = new Hands(t.sim()), p = h.sim.player;
    h.sim.teleport({ x: 0, y: 0, z: 0 }, N);
    h.run(405, () => { if (p.action !== 'ragdoll') p.goLimp(20, 1); return {}; });
    h.run(130);
    expect(['getUp', 'idle']).toContain(p.action);
    h.run(60, { yaw: N });
    expect(p.pos.z, 'and walks out from under it').toBeGreaterThan(700);
  });
  it('pounding a trampoline again and again gets no higher', () => {
    const t = new TestWorld().floor({ surface: 'bounce' }), h = new Hands(t.sim()), p = h.sim.player, tops: number[] = []; let top = 0, was = 0;
    h.run(1500, () => ({ crouch: p.vel.y <= 0 && p.vel.y > -8 && p.action !== 'groundPound' && p.pos.y > 100 }), () => {
      top = Math.max(top, p.pos.y);
      if (p.vel.y > was + 20) { tops.push(top); top = 0; }
      was = p.vel.y;
      return false;
    });
    expect(tops.length).toBeGreaterThan(6);
    expect(Math.max(...tops)).toBeLessThan(2200);
    expect(Math.max(...tops)).toBeGreaterThan(1300);
  });
  it('crouch just after a jump that began in the air does not put anybody back on the ground', () => {
    for (const gap of [1, 2]) {
      const h = new Hands(new TestWorld().floor().sim()), p = h.sim.player;
      h.sim.teleport({ x: 0, y: 3000, z: 0 }, N);
      p.setForward(40);
      h.run(1, { resumed: true, yaw: N });
      h.run(gap, { yaw: N, jump: true });
      expect(p.action).toBe('jump');
      h.run(1, { yaw: N, jump: true, crouch: true });
      expect(p.action).toBe('longJump');
      expect(p.pos.y).toBeGreaterThan(2900);
    }
  });
  it('a dive takes along the crate in its way, at any speed, and only that one', () => {
    for (const speed of [30, 80, 300, 1200, 6000]) for (const aside of [0, 400]) {
      const h = new Hands(new TestWorld().floor({ size: 16384 }).entity({ kind: 'crate', pos: { x: aside, y: 0, z: 900 } }).sim()), p = h.sim.player;
      h.sim.teleport({ x: 0, y: 0, z: 700 - speed * 2.4 }, N);
      p.setForward(speed); p.setAction('walk');
      h.run(1, { yaw: N, attack: true });
      expect(p.action).toBe('dive');
      h.run(30, { yaw: N }, () => p.heldId !== null || p.pos.z > 1500);
      expect(p.heldId !== null, `${speed}, ${aside} to the side`).toBe(aside === 0);
      if (aside === 0 && speed > 60) expect(p.speed).toBeGreaterThan(speed * 0.8);
    }
  });
  it('nobody is too fast to get up a hill', () => {
    for (const speed of [300, 2000, 15000]) {
      const h = new Hands(new TestWorld().floor({ size: 16000 }).ramp(0, 0, 500, 20000, 9000, 9000 * Math.tan(0.7)).sim()), p = h.sim.player; // 40 degrees
      p.setForward(speed); p.setAction('walk');
      let up = 0;
      h.run(12, { yaw: N }, () => { up = Math.max(up, p.pos.y); return false; });
      expect(up, `at ${speed}`).toBeGreaterThan(900);
    }
  });
  it('hands do not find ledges inside of walls: not the top of something that is built into something bigger, and not the floor behind a wall', () => {
    // As at the side of the hub stairs, where beginners used to end up inside the masonry.
    for (const build of [
      (t: TestWorld) => t.box(0, 0, 400, 2000, 900, 400).box(0, 0, 390, 1900, 330, 360),
      (t: TestWorld) => t.paper(-2000, 200, 2000, 200).box(0, 0, 700, 4000, 330, 990),
    ]) {
      const t = new TestWorld().floor(); build(t);
      const h = new Hands(t.sim()), p = h.sim.player;
      h.run(300, { yaw: N, mash: { jump: 3 } }, () => p.action === 'ledgeHang');
      expect(p.action).not.toBe('ledgeHang');
      expect(p.pos.z).toBeLessThan(200);
    }
  });
  it('a wall that leans over is slid along, not stuck to', () => {
    // A roof that comes down to the ground towards +X.
    const t = new TestWorld().floor().quad({ x: 0, y: 500, z: -3000 }, { x: 260, y: -10, z: -3000 }, { x: 260, y: -10, z: 3000 }, { x: 0, y: 500, z: 3000 });
    t.quad({ x: 0, y: 500, z: -3000 }, { x: 0, y: 500, z: 3000 }, { x: 900, y: 500, z: 3000 }, { x: 900, y: 500, z: -3000 });
    const h = new Hands(t.sim()), p = h.sim.player;
    h.sim.teleport({ x: -100, y: 0, z: -1000 }, E);
    h.run(60, { yaw: E - 0.7 });
    expect(p.pos.x).toBeLessThan(200);
    expect(p.pos.z).toBeGreaterThan(-200);
  });
});
