/** Glitches feeding each other, with the hands of somebody who has been at it for an hour. And the promise that nobody is ever stuck. */
import { describe, expect, it } from 'vitest';
import { Hands, TestWorld } from '../../src/sim/testkit.ts';

const N = 0, E = Math.PI / 2, S = Math.PI;

describe('chains', () => {
  it('1: up the stairs backwards, dive, stick your arms out and cross the island', () => {
    const t = new TestWorld().floor({ y: -500, size: 16000 }).stairs(0, 0, 0, 60, 30, 60).box(0, -500, -300, 600, 500, 600);
    t.spawn = { x: 0, y: 0, z: -200 };
    const h = new Hands(t.sim()), p = h.sim.player;
    h.run(35, { yaw: N }); // up a few steps
    h.run(12, { yaw: S }); // turn round
    h.run(80, { yaw: N, crouch: true, mash: { jump: 8 } }, () => p.forwardVel < -300);
    h.run(3, {});
    h.tap('attack', { yaw: S });
    expect(h.glitched('signFlip')).toBe(true);
    h.run(1, { yaw: S, jump: true }); h.run(1, { yaw: S, jump: true, crouch: true }); h.run(2, { yaw: S, jump: true, crouch: true, attack: true });
    expect(p.action).toBe('tpose');
    const from = p.pos.z;
    h.run(60, {});
    expect(p.action).toBe('tpose');
    expect(Math.abs(p.pos.z - from)).toBeGreaterThan(15000);
  });

  it('2: hammer backwards against a sealed house until it lets you in, then leave through the roof', () => {
    // A lean-to with a low roof, against a house without a door. Its front is thin; the rest is not.
    const t = new TestWorld().floor().ceiling(0, 210, -1300, 1200, 600);
    t.box(0, 0, -1605, 1600, 900, 10).box(0, 0, -3400, 1600, 900, 600);
    t.box(-900, 0, -2400, 300, 900, 1600).box(900, 0, -2400, 300, 900, 1600).box(0, 900, -2400, 2100, 50, 1600);
    const h = new Hands(t.sim()), p = h.sim.player;
    h.sim.teleport({ x: 0, y: 0, z: -1300 }, 0);
    h.run(200, { yaw: S, crouch: true, mash: { jump: 8 } }, () => p.pos.z < -1610);
    expect(h.glitched('tunnel')).toBe(true);
    h.run(800, { yaw: S, crouch: true, mash: { jump: 8 } }, () => p.forwardVel < -850 && p.grounded);
    expect(p.pos.z).toBeGreaterThan(-3100);
    // Speed is height, and height is a way out.
    h.run(1, {});
    h.run(30, { jump: true });
    expect(p.pos.y).toBeGreaterThan(1500);
  });

  it('4: out of the lake without noticing, and a pocketful of ground pounds', () => {
    const t = new TestWorld().floor({ y: -1500 }).water(-3000, 3000, -3000, 3000, 0, -1500).box(0, 2000, 3000, 1500, 200, 1500);
    t.spawn = { x: 0, y: -300, z: 0 };
    const h = new Hands(t.sim()), p = h.sim.player;
    h.run(10, { yaw: N, jump: true });
    h.run(600, { jump: true, mash: { attack: 3 } }, () => p.pos.y > 2350);
    expect(p.pos.y).toBeGreaterThan(2350);
    expect(h.glitched('airSwim')).toBe(true);
    h.run(300, { yaw: p.pos.z > 3000 ? S : N, jump: true }, () => Math.abs(p.pos.z - 3000) < 300);
    h.run(300, { crouch: true }, () => p.grounded);
    expect(p.pos.y).toBe(2200);
    expect(p.inWater).toBe(false);
    h.run(8, { jump: true });
    for (let i = 0; i < 3; i++) { h.tap('crouch'); h.tap('attack'); }
    h.run(120, {}, () => p.grounded);
    h.run(1, {});
    const y = p.pos.y;
    let top = y;
    h.run(120, { jump: true }, () => { top = Math.max(top, p.pos.y); return p.vel.y < 0; });
    expect(top - y).toBeGreaterThan(2500);
  });

  it('7: popped from a corner into the ceiling, limp, and off sideways through the wall', () => {
    const t = new TestWorld().floor().box(700, 0, 0, 1000, 1500, 3000).box(0, 0, 700, 3000, 1500, 1000).ceiling(0, 1200, 0, 3000, 3000).paper(-900, -1500, -900, 1500);
    const h = new Hands(t.sim()), p = h.sim.player;
    h.run(120, { yaw: Math.PI / 4, mash: { attack: 9 } }, () => p.action === 'ragdoll');
    expect(h.glitched('cornerPop')).toBe(true);
    expect(p.action).toBe('ragdoll');
    h.run(200, { yaw: -E, mash: { jump: 8 } }, () => p.pos.x < -1500);
    expect(h.glitched('ragdollCancel')).toBe(true);
    expect(p.pos.x).toBeLessThan(-1500);
  });
});

describe('never stuck', () => {
  it('sealed in something with no way out, the game throws you out itself', () => {
    const t = new TestWorld().floor({ size: 8000 }).box(-90, 0, 0, 80, 170, 300).box(90, 0, 0, 80, 170, 300).box(0, 0, 90, 300, 170, 80).box(0, 0, -90, 300, 170, 80).box(0, 170, 0, 300, 30, 300);
    const h = new Hands(t.sim()), p = h.sim.player;
    h.run(200, { yaw: N, mash: { jump: 4 } }, () => p.pos.y > 300);
    expect(p.pos.y).toBeGreaterThan(300);
    h.run(200, {});
    expect(p.action).toBe('idle');
    expect(Math.hypot(p.pos.x, p.pos.z)).toBeGreaterThan(0);
  });
  it('in a hole that is too narrow to walk in and too deep to jump out of, it takes twice as long', () => {
    const t = new TestWorld().floor({ size: 8000 }).box(-130, 0, 0, 150, 900, 400, 'ice').box(130, 0, 0, 150, 900, 400, 'ice').box(0, 0, 130, 400, 900, 150, 'ice').box(0, 0, -130, 400, 900, 150, 'ice'); // nothing to kick off
    const h = new Hands(t.sim()), p = h.sim.player;
    const took = h.run(400, { yaw: N, mash: { jump: 3 } }, () => Math.hypot(p.pos.x, p.pos.z) > 250);
    expect(took).toBeGreaterThan(240);
    expect(took).toBeLessThan(330);
  });
  it('somebody just leaning on a wall is left alone', () => {
    const h = new Hands(new TestWorld().floor().paper(-500, 200, 500, 200).sim());
    h.run(900, { yaw: N });
    expect(h.sim.player.pos.y).toBe(0);
    expect(h.sim.player.action).toBe('walk');
  });
});
