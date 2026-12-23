/** One plausible pair of hands per glitch: sloppy timing, 8 presses a second, no knowledge of the state beyond what a person could see. */
import { describe, expect, it } from 'vitest';
import { NO_INPUT, PU, type GlitchId, type SimEvent } from '../../src/contracts.ts';
import { Hands, TestWorld, type Doing } from '../../src/sim/testkit.ts';
import * as T from '../../src/sim/tuning.ts';

const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2;
const powers = (h: Hands, id: GlitchId): number[] => h.events.flatMap((e: SimEvent) => (e.type === 'glitch' && e.id === id ? [e.power] : []));

describe('glitches a person can do', () => {
  it('blj: up the stairs backwards, mashing jump at 8 Hz', () => {
    const t = new TestWorld().floor().stairs(0, 0, 0, 60, 30, 60);
    t.spawn = { x: 0, y: 300, z: 570 };
    const h = new Hands(t.sim());
    h.run(6, { yaw: S }); // facing down the stairs
    h.run(60, { yaw: N, crouch: true, mash: { jump: 8 } }, s => s.player.forwardVel < -250);
    expect(h.sim.player.forwardVel).toBeLessThan(-250);
    expect(h.glitched('blj')).toBe(true);
  });

  it('blj: creeps on flat ground, without a stick, from a standstill', () => {
    const h = new Hands(new TestWorld().floor().sim());
    h.run(1000, { crouch: true, mash: { jump: 8 } });
    expect(h.sim.player.forwardVel).toBeLessThan(-50);
    expect(h.glitched('blj')).toBe(true);
  });

  it('blj: has no limit when something solid is behind and something low above', () => {
    const h = new Hands(new TestWorld().floor().ceiling(0, 200, 0, 4000, 4000).box(0, 0, -3000, 3000, 2000, 4000).sim());
    h.run(5, { yaw: N });
    h.run(240, { yaw: S, crouch: true, mash: { jump: 8 } }, s => s.player.forwardVel < -5000);
    expect(h.sim.player.forwardVel).toBeLessThan(-5000);
  });

  it('blj: with a wall behind it stays on the spot, however crooked the stick', () => {
    for (const off of [-12, -4, 3, 9]) {
      const yaw = S + off * Math.PI / 180;
      const h = new Hands(new TestWorld().floor({ surface: 'sticky' }).box(0, 0, -3000, 9000, 2000, 5000).sim(), 5 + off);
      h.sim.teleport({ x: 0, y: 0, z: -400 }, yaw + Math.PI);
      h.run(5, {});
      h.run(150, { yaw, crouch: true, mash: { jump: 9 } }, s => s.player.forwardVel < -8000);
      expect(h.sim.player.forwardVel, `${off} degrees`).toBeLessThan(-8000);
      expect(Math.abs(h.sim.player.pos.x), `${off} degrees`).toBeLessThan(150);
    }
  });

  it('tunnel: through paper at 200, not at a run; through a metre of concrete only much faster', () => {
    const at = (speed: number, thick: number): number => {
      const t = new TestWorld().floor();
      if (thick === 0) t.paper(-2000, 1000, 2000, 1000); else t.box(0, 0, 1000 + thick / 2, 4000, 1000, thick);
      const h = new Hands(t.sim());
      h.sim.player.setForward(speed);
      h.sim.player.setAction('walk');
      h.run(40, { yaw: N });
      return h.sim.player.pos.z > 1000 + thick ? (h.glitched('tunnel') ? 1 : -1) : 0;
    };
    expect(at(32, 0)).toBe(0);
    expect(at(150, 0)).toBe(0);
    expect(at(260, 0)).toBe(1);
    expect(at(260, 100)).toBe(0);
    expect(at(850, 100)).toBe(1);
  });

  it('upwarp: stairs are a lift at speed', () => {
    const t = new TestWorld().floor().stairs(0, 0, 200, 40, 75, 60, { end: 4000 });
    const h = new Hands(t.sim());
    h.sim.player.setForward(300);
    h.sim.player.setAction('walk');
    h.run(20, { yaw: N });
    expect(h.sim.player.pos.y).toBeGreaterThan(1500);
    expect(h.glitched('upwarp')).toBe(true);
  });

  it('parallel: only a quarter step longer than the void gets out of the world', () => {
    const go = (speed: number): Hands => {
      const h = new Hands(new TestWorld().floor({ size: 15000 }).worldWalls().sim());
      h.sim.player.setForward(-speed);
      h.sim.player.setAction('longJump');
      h.sim.player.vel.y = 30;
      h.run(6, { crouch: true });
      return h;
    };
    const stays = go(9000), leaves = go(13500);
    expect(Math.abs(stays.sim.player.pos.z)).toBeLessThan(PU / 2);
    expect(Math.abs(leaves.sim.player.pos.z)).toBeGreaterThan(PU / 2);
    expect(leaves.glitched('parallel')).toBe(true);
    expect(leaves.events.some(e => e.type === 'universe' && e.z !== 0)).toBe(true);
  });

  /** Off the edge of a table at some speed, towards a wall 3,000 away whose top is `up` higher than the table. What happens there? */
  const flyAt = (speed: number, up: number, air: Doing = { yaw: N }, thick = 1000): { h: Hands; caught: boolean } => {
    const t = new TestWorld().floor({ y: -3000 }).box(0, -3000, -1000, 3000, 3000, 2000).box(0, -3000, 3000 + thick / 2, 8000, 3000 + up, thick);
    t.spawn = { x: 0, y: 0, z: -1200 };
    const h = new Hands(t.sim()), p = h.sim.player;
    p.setForward(speed); p.setAction('walk');
    h.run(100, { yaw: N }, () => !p.grounded);
    return { h, caught: h.run(100, air, () => p.action === 'ledgeHang' || p.pos.z > 3000 || p.pos.y < -2500 || p.action === 'ragdoll') < 100 && p.action === 'ledgeHang' };
  };
  it('ledgeMagnet: whoever flies at a building at speed sticks to the edge of its roof, from the more metres away the faster', () => {
    for (const [speed, up] of [[150, -100], [250, 900], [400, 2000], [1000, 5500], [3000, 16000]] as const) {
      const { h, caught } = flyAt(speed, up), p = h.sim.player;
      expect(caught, `${speed} at ${up}`).toBe(true);
      expect(h.glitched('ledgeMagnet')).toBe(true);
      expect(p.pos.y).toBeCloseTo(up - 155, 0);
      expect(p.pos.z).toBeCloseTo(2950, 0);
      // The speed is not lost. It takes a moment to understand what has happened, and people do not let go of the stick meanwhile.
      h.run(15, { yaw: N });
      expect(p.action).toBe('ledgeHang');
      h.run(2, { yaw: N, jump: true });
      expect(p.action).toBe('jump');
      expect(p.speed).toBeGreaterThan(speed * 0.8);
      expect(p.pos.y).toBeGreaterThan(up);
    }
  });
  it('ledgeMagnet: leaning on the stick is enough to get up there in the end', () => {
    const { h, caught } = flyAt(400, 900), p = h.sim.player;
    expect(caught).toBe(true);
    h.run(60, { yaw: N }, () => p.grounded);
    expect(p.pos.y).toBe(900);
    expect(p.speed).toBeLessThan(40);
  });
  it('ledgeMagnet: not for the honest, not from above, not with crouch held, not without the stick, and not through walls', () => {
    for (let up = -2600; up < 0; up += 40) expect(flyAt(48, up).h.glitched('ledgeMagnet')).toBe(false);
    expect(flyAt(400, 900, { yaw: N, crouch: true }).caught).toBe(false);
    expect(flyAt(400, 900, {}).caught).toBe(false);
    expect(flyAt(400, 900, { yaw: S }).caught).toBe(false);
    // Over it, or low enough on to it to land there.
    for (const up of [-600, -120, -50]) {
      const { h, caught } = flyAt(400, up);
      expect(caught, `top at ${up}`).toBe(false);
      expect(h.sim.player.pos.z).toBeGreaterThan(3000);
    }
    // A house with an upper floor, and a roof too far up: the floor behind the wall is not a ledge.
    const t = new TestWorld().floor().box(0, 0, 3100, 4000, 3000, 200).box(0, 0, 4200, 4000, 700, 2000);
    const h = new Hands(t.sim()), p = h.sim.player;
    p.setForward(150); p.setAction('walk');
    h.run(1, { yaw: N }); h.run(3, { yaw: N, jump: true });
    h.run(60, { yaw: N }, () => p.action === 'ledgeHang' || p.action === 'ragdoll');
    expect(p.action).toBe('ragdoll');
  });

  it('firstie: a quick kick off the wall is a faster one, all the way up a shaft', () => {
    const t = new TestWorld().floor().box(-500, 0, 0, 400, 6000, 2000).box(500, 0, 0, 400, 6000, 2000);
    const h = new Hands(t.sim());
    h.run(8, { yaw: E });
    // Mash jump, always leaning towards the wall that comes next.
    let next = E;
    h.run(200, s => {
      if (s.player.action === 'wallKick' && s.player.actionTicks === 0) next = s.player.vel.x > 0 ? E : W;
      return { yaw: next, mash: { jump: 7 } };
    }, s => s.player.pos.y > 2500);
    expect(h.glitched('firstie')).toBe(true);
    expect(h.sim.player.pos.y).toBeGreaterThan(2500);
    expect(h.sim.player.speed).toBeGreaterThan(50);
  });

  it('signFlip: diving turns backwards speed into forwards speed, any way the stick points', () => {
    const h = new Hands(new TestWorld().floor().sim());
    h.sim.player.setForward(-300);
    h.sim.player.setAction('longJump');
    h.sim.player.vel.y = 25;
    h.run(4, { yaw: S, crouch: true });
    h.tap('attack', { yaw: E });
    expect(h.glitched('signFlip')).toBe(true);
    expect(h.sim.player.forwardVel).toBeGreaterThan(250);
    expect(h.sim.player.vel.x).toBeGreaterThan(250);
  });

  it('poundStorage: cancelled ground pounds are owed, doubled, to the next jump', () => {
    const height = (pounds: number): number => {
      const h = new Hands(new TestWorld().floor().sim());
      h.run(20, { yaw: N });
      h.run(9, { yaw: N, jump: true });
      for (let i = 0; i < pounds; i++) { h.tap('crouch', { yaw: N }); h.tap('attack', { yaw: N }); }
      h.run(100, {}, s => s.player.grounded);
      if (pounds > 0) expect(h.sim.player.storedSpeed).toBeGreaterThan(40);
      h.run(1, {});
      let top = 0;
      h.run(200, { jump: true }, s => { top = Math.max(top, s.player.pos.y); return s.player.vel.y < 0; });
      if (pounds > 0) expect(h.glitched('poundStorage')).toBe(true);
      return top;
    };
    const none = height(0), one = height(1), three = height(3);
    expect(one).toBeGreaterThan(none + 250);
    expect(three).toBeGreaterThan(one * 2);
  });

  it('airSwim: dash up out of the water and keep swimming', () => {
    const t = new TestWorld().floor({ y: -1500 }).water(-4000, 4000, -4000, 4000, 0, -1500);
    t.spawn = { x: 0, y: -200, z: 0 };
    const h = new Hands(t.sim());
    h.run(20, { crouch: true });
    h.run(20, { yaw: N, jump: true });
    h.tap('attack', { yaw: N, jump: true }, 2);
    h.run(150, { yaw: N, jump: true, mash: { attack: 3 } });
    expect(h.glitched('airSwim')).toBe(true);
    expect(h.sim.player.inWater).toBe(true);
    expect(h.sim.player.pos.y).toBeGreaterThan(700);
    const y = h.sim.player.pos.y;
    h.run(60, {});
    expect(h.sim.player.pos.y).toBeGreaterThan(y - 150); // slowly sinking
  });

  it('propFly: crouch in the air with a crate, hold attack, go up', () => {
    const t = new TestWorld().floor().entity({ kind: 'crate', pos: { x: 0, y: 0, z: 200 } });
    const h = new Hands(t.sim());
    h.run(4, { yaw: N });
    h.tap('attack');
    expect(h.sim.player.heldId).not.toBeNull();
    h.run(8, { yaw: N, jump: true });
    h.tap('crouch', { yaw: N });
    h.run(120, { yaw: N, attack: true });
    expect(h.glitched('propFly')).toBe(true);
    expect(h.sim.player.pos.y).toBeGreaterThan(1500);
    expect(h.sim.player.pos.z).toBeGreaterThan(1500);
  });

  it('propFly: also by grabbing the crate one stands on', () => {
    const t = new TestWorld().floor().entity({ kind: 'crate', pos: { x: 0, y: 0, z: 0 } });
    t.spawn = { x: 0, y: 110, z: 0 };
    const h = new Hands(t.sim());
    h.run(2, {});
    h.run(45, { yaw: E, attack: true });
    h.run(45, { attack: true });
    expect(h.sim.player.pos.y).toBeGreaterThan(800);
    expect(h.sim.player.pos.x).toBeGreaterThan(800);
    h.run(200, {}, s => s.player.grounded);
    expect(h.sim.player.pos.y).toBeCloseTo(110, 3);
    expect(h.sim.player.heldId).toBeNull();
  });

  it('cloneCrate: mashing attack next to a crate makes more crates, up to 24', () => {
    const t = new TestWorld().floor().entity({ kind: 'crate', pos: { x: 0, y: 0, z: 130 } });
    const h = new Hands(t.sim());
    h.run(1500, { mash: { attack: 8 } });
    expect(h.glitched('cloneCrate')).toBe(true);
    const crates = h.sim.entities.filter(e => e.kind === 'crate' && e.active).length;
    expect(crates).toBeGreaterThan(8);
    expect(h.sim.entities.length).toBeLessThanOrEqual(25);
  });

  it('pauseBuffer: unpausing in mid-air is ground enough to jump from', () => {
    const h = new Hands(new TestWorld().floor().sim());
    h.run(20, { yaw: N });
    for (let i = 0; i < 6; i++) {
      h.run(12, { yaw: N, jump: true });
      h.run(9, { yaw: N, resumed: true });
    }
    expect(h.glitched('pauseBuffer')).toBe(true);
    expect(h.sim.player.pos.y).toBeGreaterThan(1200);
  });

  it('cornerPop: leaning into a corner, harder if hammering', () => {
    const top = (mash: boolean): number => {
      const t = new TestWorld().floor().box(700, 0, 0, 1000, 800, 3000).box(0, 0, 700, 3000, 800, 1000);
      const h = new Hands(t.sim());
      let y = 0;
      h.run(150, { yaw: Math.PI / 4, ...(mash ? { mash: { attack: 8 } } : {}) }, s => { y = Math.max(y, s.player.pos.y); return false; });
      expect(h.glitched('cornerPop')).toBe(true);
      return y;
    };
    const calm = top(false), angry = top(true);
    expect(calm).toBeGreaterThan(900);
    expect(angry).toBeGreaterThan(calm * 1.5);
  });

  it('slopeInvert: braking while sliding uphill is accelerating', () => {
    const speedAfter = (yaw: number | undefined): Hands => {
      const h = new Hands(new TestWorld().floor().ramp(0, 0, 600, 3000, 12000, 3000).sim());
      h.run(40, { yaw: N }, s => s.player.pos.z > 700);
      h.run(1, { yaw: N, crouch: true });
      h.run(60, { yaw, crouch: true });
      return h;
    };
    const braking = speedAfter(S), coasting = speedAfter(undefined);
    expect(coasting.sim.player.speed).toBeLessThan(30);
    expect(braking.sim.player.speed).toBeGreaterThan(80);
    expect(braking.glitched('slopeInvert')).toBe(true);
  });

  it('ragdollCancel: jump while bouncing off a wall gives all the speed back', () => {
    const h = new Hands(new TestWorld().floor().paper(-3000, 2000, 3000, 2000).sim());
    h.sim.player.setForward(140);
    h.sim.player.setAction('walk');
    h.run(60, { yaw: N }, s => s.player.action === 'ragdoll');
    expect(h.sim.player.action).toBe('ragdoll');
    h.run(60, { yaw: E, mash: { jump: 8 } }, () => h.glitched('ragdollCancel'));
    expect(h.glitched('ragdollCancel')).toBe(true);
    expect(h.sim.player.vel.x).toBeGreaterThan(100);
  });

  it('tposeGlide: all three buttons in a panic', () => {
    const h = new Hands(new TestWorld().floor().sim());
    h.run(20, { yaw: N });
    h.run(10, { yaw: N, jump: true });
    h.run(1, { yaw: N });
    h.run(2, { yaw: N, crouch: true });
    h.run(2, { yaw: N, crouch: true, attack: true });
    h.run(2, { yaw: N, crouch: true, attack: true, jump: true });
    expect(h.sim.player.action).toBe('tpose');
    expect(h.glitched('tposeGlide')).toBe(true);
    const speed = h.sim.player.speed, y = h.sim.player.pos.y;
    h.run(20, {});
    expect(h.sim.player.action).toBe('tpose');
    expect(h.sim.player.speed).toBeCloseTo(speed, 5);
    expect(h.sim.player.pos.y).toBeGreaterThan(y - 200);
  });

  /** Jump on every landing, stick 65 degrees off the direction of travel, first one way and then the other. */
  const strafe = (h: Hands, ticks: number): void => {
    let side = 1;
    h.run(ticks, (s, i) => {
      if (i % 40 === 0) side = -side;
      const p = s.player;
      return { yaw: Math.atan2(p.vel.x, p.vel.z) + side * 65 * Math.PI / 180, mash: { jump: 8 } };
    });
  };
  it('airStrafe and bhop: speed from nothing but turning, kept by jumping on landing', () => {
    const h = new Hands(new TestWorld().floor({ size: 16000 }).sim());
    h.run(20, { yaw: N });
    h.run(2, { yaw: N, crouch: true });
    h.run(20, { yaw: N, crouch: true, jump: true });
    strafe(h, 180);
    expect(h.glitched('airStrafe')).toBe(true);
    expect(h.glitched('bhop')).toBe(true);
    expect(h.sim.player.speed).toBeGreaterThan(110);
  });

  it('surf and surfBoost: a steep ramp is never landed on, and leaving it well adds speed', () => {
    const t = new TestWorld().floor({ y: -4000 });
    // A long ramp that faces +X, 60 degrees steep, running along +Z and downhill.
    const v = (x: number, y: number, z: number) => ({ x, y, z });
    t.quad(v(0, 1500, 0), v(0, 500, 5000), v(1000, -1230, 5000), v(1000, -230, 0), 'surf');
    t.spawn = v(300, 1500, 100);
    const h = new Hands(t.sim());
    h.run(1, {});
    h.sim.player.setForward(30);
    // Forwards, and into the slope whenever it gets low. Nobody has to know the angle.
    h.run(300, s => ({ yaw: s.player.pos.x > 450 ? W * 0.75 : W * 0.35 }), s => s.player.pos.z > 4400);
    expect(h.sim.player.action).toBe('surf');
    expect(h.sim.player.pos.z).toBeGreaterThan(4400);
    expect(h.sim.player.speed).toBeGreaterThan(70);
    h.run(60, { yaw: E }, s => s.player.action !== 'surf');
    expect(h.glitched('surfBoost')).toBe(true);
  });

  it('npcStorage: speed grows while something has hold of the player', () => {
    const cannon = { kind: 'cannon', pos: { x: 0, y: 0, z: 600 }, yaw: 0, pitch: 0.6, power: 60 } as const;
    const fire = (mash: boolean): number => {
      const h = new Hands(new TestWorld().floor().entity(cannon).sim());
      h.run(60, { yaw: N }, s => s.player.action === 'grabbed');
      expect(h.sim.player.holderId).not.toBeNull();
      h.run(50, mash ? { mash: { attack: 9 } } : {});
      h.run(1, { jump: true });
      expect(h.sim.player.holderId).toBeNull();
      expect(h.glitched('npcStorage')).toBe(true);
      return Math.hypot(h.sim.player.vel.x, h.sim.player.vel.y, h.sim.player.vel.z);
    };
    const patient = fire(false), frantic = fire(true);
    expect(patient).toBeGreaterThan(140);
    expect(frantic).toBeGreaterThan(patient * 1.4);
  });

  it('npcStorage: however long somebody hammers in a cannon, no more comes out than a number holds, and it comes down again', () => {
    const cannon = { kind: 'cannon', pos: { x: 0, y: 0, z: 600 }, yaw: 0, pitch: 1.5, power: 90 } as const;
    for (const presses of [60, 130, 2000]) {
      const h = new Hands(new TestWorld().floor({ size: 16384 }).entity(cannon).sim()), { player } = h.sim;
      h.run(60, { yaw: N }, s => s.player.action === 'grabbed');
      for (let i = 0; i < presses; i++) h.sim.step({ ...NO_INPUT, jump: false, attackPressed: true, crouchPressed: true });
      expect(player.storedSpeed).toBeLessThanOrEqual(T.OVERFLOW);
      h.run(1, { jump: true });
      expect(player.holderId).toBeNull();
      expect(Math.hypot(player.vel.x, player.vel.y, player.vel.z)).toBeLessThanOrEqual(T.OVERFLOW + 1e-6);
      expect(h.run(30 * 60, {}, s => s.player.grounded), `${presses} presses`).toBeLessThan(30 * 40);
    }
  });

  it('nobody is ever too high to come down, however they got there and whatever they are doing', () => {
    const sim = new TestWorld().floor({ size: 16384 }).entity({ kind: 'crate', pos: { x: 0, y: 0, z: 0 } }).sim(), h = new Hands(sim), p = sim.player;
    for (const y of [40_000, 200_000, 700_000, 1_100_000, 50_000_000]) {
      const down = (what: string): void => {
        // As fast as a number goes, and a minute at the most for the ends of it.
        expect(h.run(100_000, {}, s => s.player.grounded), `${what} from ${y}`).toBeLessThan(y / T.OVERFLOW + 30 * 60);
      };
      sim.teleport({ x: 500, y, z: 0 }, 0);
      down('falling');
      if (y > 1e6) continue; // the rest cannot take anybody up there
      sim.teleport({ x: 500, y, z: 0 }, 0);
      p.swimming = true; p.setAction('swim');
      down('swimming');
      sim.teleport({ x: 500, y, z: 0 }, 0);
      p.setAction('tpose');
      down('T-posing');
    }
  });

  it('overflow: a number that does not fit comes back wrong', () => {
    const h = new Hands(new TestWorld().floor({ size: 16384 }).sim());
    // One more jump of a blj, and 45,000 backwards is 20,536 forwards.
    h.sim.player.setForward(-30000);
    h.sim.player.setAction('crouchSlide');
    h.run(1, { crouch: true, jump: true });
    expect(h.glitched('overflow')).toBe(true);
    expect(h.sim.player.vel.z).toBeGreaterThan(19000);
    expect(h.sim.player.vel.z).toBeLessThan(2 ** 15);
    expect(h.sim.player.forwardVel).toBeCloseTo(h.sim.player.vel.z, 3);
  });

  it('power grows, and continuous glitches do not spam', () => {
    const h = new Hands(new TestWorld().floor({ surface: 'sticky', size: 16384 }).sim());
    h.run(100, { yaw: S, crouch: true, mash: { jump: 8 } });
    const p = powers(h, 'blj');
    expect(p.length).toBeGreaterThan(2);
    expect(p.length).toBeLessThan(9);
    for (let i = 1; i < p.length; i++) expect(p[i]).toBeGreaterThan(p[i - 1]!);
  });
});
