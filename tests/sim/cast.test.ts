/** Every member of the cast: the whole of their act, as a gag and as a way of getting about. */
import { describe, expect, it } from 'vitest';
import { PU, wrapPU, type EntityView, type NpcVariant, type SimEvent, type Vec3 } from '../../src/contracts.ts';
import type { NpcSpawn } from '../../src/sim/entities/npc.ts';
import type { Sim } from '../../src/sim/index.ts';
import { Hands, TestWorld, type Doing } from '../../src/sim/testkit.ts';

const N = 0, E = Math.PI / 2, S = Math.PI;
const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
type Extra = Partial<Omit<NpcSpawn, 'kind' | 'variant'>>;

/** One of them, alone on a big floor, and hands. They are entity 0. */
function stage(variant: NpcVariant, extra: Extra = {}, build: (t: TestWorld) => void = () => {}, start: Vec3 = v(0, 0, -5000)) {
  const t = new TestWorld().floor().entity({ kind: 'npc', variant, pos: v(0, 0, 0), yaw: 0, ...extra });
  build(t);
  t.spawn = start;
  const sim = t.sim(), h = new Hands(sim), npc = sim.entities[0]!;
  return { sim, h, npc, p: sim.player };
}
type Stage = ReturnType<typeof stage>;
const said = (h: Hands, what: string): number => h.events.filter(e => e.type === 'npc' && e.what === what).length;
/** Run and note which states went by. */
function watch({ h, npc }: Stage, ticks: number, doing: Doing | ((sim: Sim, i: number) => Doing) = {}, until: () => boolean = () => false): string[] {
  const seen = [npc.state];
  h.run(ticks, doing, () => { if (seen[seen.length - 1] !== npc.state) seen.push(npc.state); return until(); });
  return seen;
}
const at = (e: EntityView, { p }: Stage): number => Math.hypot(wrapPU(p.pos.x - e.pos.x), wrapPU(p.pos.z - e.pos.z));

describe('everybody', () => {
  const kinds: [NpcVariant, Extra][] = [
    ['gulper', {}], ['screamer', {}], ['belly', {}], ['dancer', {}], ['watcher', {}],
    ['slider', { path: [v(0, 0, 0), v(0, 0, 100)] }], ['looper', { path: [v(0, 0, 100), v(0, 600, 1200)] }],
    ['thief', { path: [v(-400, 0, 0), v(400, 0, 0), v(0, 0, 600)], starId: 'far' }],
  ];
  it.each(kinds)('%s: hit, goes across the map, and comes home as if nothing had happened', (variant, extra) => {
    const s = stage(variant, extra, t => t.entity({ kind: 'star', id: 'far', pos: v(9000, 130, 9000) }));
    const { sim, h, npc, p } = s;
    h.run(1);
    // From behind, so that a gulper cannot make a meal of it.
    sim.teleport(v(npc.pos.x, 0, npc.pos.z - 95), 0);
    h.run(1);
    h.run(3, { attack: true });
    expect(p.prevAction === 'punch' || p.action === 'punch').toBe(true);
    expect(npc.state).toBe('flung');
    expect(Math.abs(npc.data.spin!)).toBeGreaterThan(0.2);
    expect(said(h, 'hurt')).toBeGreaterThan(0);
    let far = 0;
    sim.teleport(v(-9000, 0, -9000), 0);
    const states = watch(s, 700, {}, () => { far = Math.max(far, Math.hypot(npc.pos.x, npc.pos.z)); return npc.state !== 'flung' && npc.state !== 'returning'; });
    expect(far).toBeGreaterThan(2500);
    expect(states.slice(0, 2)).toEqual(['flung', 'returning']);
    expect(Math.hypot(npc.pos.x, npc.pos.z)).toBeLessThan(200);
    expect(npc.pos.y).toBeCloseTo(0, 0);
  });
  it('a dive, a slide kick and plain speed do it too', () => {
    for (const how of ['dive', 'slideKick', 'ram'] as const) {
      const { sim, h, npc, p } = stage('dancer');
      sim.teleport(v(0, 0, -700), 0);
      h.run(14, { yaw: N });
      if (how === 'dive') h.run(20, { yaw: N, attack: true }, () => npc.state === 'flung');
      if (how === 'slideKick') { h.run(2, { yaw: N, crouch: true }); h.run(20, { yaw: N, crouch: true, attack: true }, () => npc.state === 'flung'); }
      if (how === 'ram') { p.setForward(150); h.run(10, { yaw: N }, () => npc.state === 'flung'); }
      expect(npc.state, how).toBe('flung');
    }
  });
  it('whoever is hit gets all of the way home, whatever the sums come to', () => {
    for (let i = 1; i < 20; i++) {
      const home = v(13.7 * i, 0.1 * i, -31.3), { npc, h, sim } = stage('dancer', { pos: home });
      sim.teleport(v(home.x, 0, home.z - 95), 0);
      h.run(1); h.run(3, { attack: true });
      expect(npc.state).toBe('flung');
      h.run(1200, {}, () => npc.state !== 'flung' && npc.state !== 'returning');
      expect(npc.state, `${i}`).toBe('dance');
      expect(npc.pos).toEqual(home);
    }
  });
  it('one flying body takes the next one along', () => {
    const { sim, h } = stage('dancer', {}, t => t.entity({ kind: 'npc', variant: 'dancer', pos: v(0, 0, 230), yaw: 0 }));
    sim.teleport(v(0, 0, -95), 0);
    h.run(1); h.run(12, { attack: true });
    expect(sim.entities[1]!.state).toBe('flung');
  });
});

describe('gulper', () => {
  const acts = ['notice', 'inhale', 'swallow', 'chew', 'spit', 'sated'];
  it('inhales whoever stands there, chews for a bit too long, and spits them along its yaw, always the same way', () => {
    const go = () => {
      const s = stage('gulper', { yaw: E });
      s.sim.teleport(v(-100, 0, -380), 0);
      const states = watch(s, 400, {}, () => s.npc.state === 'spit' && s.p.holderId === null);
      return { s, states, vel: { ...s.p.vel } };
    };
    const { s, states, vel } = go();
    expect(states).toEqual(['idle', ...acts.slice(0, 5)]);
    expect(vel.x).toBeGreaterThan(95);
    expect(vel.y).toBeGreaterThan(60);
    expect(Math.abs(vel.z)).toBeLessThan(1);
    expect(['swallow', 'spit'].every(w => said(s.h, w) === 1)).toBe(true);
    expect(said(s.h, 'chew')).toBeGreaterThan(2);
    expect(s.h.glitched('npcStorage')).toBe(false); // a calm visitor has nothing to store
    expect(go().vel).toEqual(vel);
    // And a walk makes no difference to the arc.
    const w = stage('gulper', { yaw: E });
    w.sim.teleport(v(-100, 0, -700), 0);
    w.h.run(400, () => ({ ...(w.p.holderId === null ? { yaw: Math.atan2(-w.p.pos.x, -w.p.pos.z) } : {}) }), () => w.npc.state === 'spit');
    expect(w.p.vel.x).toBeCloseTo(vel.x, 0);
    // Lands thousands away, and in control.
    w.h.run(200, {}, () => w.p.grounded);
    expect(w.p.pos.x).toBeGreaterThan(3000);
    w.h.run(30, { yaw: N });
    expect(w.p.action).toBe('walk');
  });
  it('what goes in fast, or struggles, comes out much faster', () => {
    const shot = (speed: number, mash: number): number => {
      const s = stage('gulper', { yaw: 0 });
      s.sim.teleport(v(0, 0, 600), S);
      if (speed) s.p.setForward(speed);
      s.h.run(400, () => (s.p.holderId === null ? { yaw: S } : mash ? { mash: { jump: mash } } : {}), () => s.p.holderId === null && said(s.h, 'spit') > 0);
      return Math.hypot(s.p.vel.x, s.p.vel.y, s.p.vel.z);
    };
    const calm = shot(0, 0), fast = shot(100, 0), mashed = shot(0, 8), both = shot(100, 8);
    expect(calm).toBeLessThan(150);
    expect(fast).toBeGreaterThan(calm + 300);
    // More than 14,000 does not fit, and comes out at once: enough to leave the universe with, not enough to break the numbers.
    for (const v of [mashed, both]) { expect(v).toBeGreaterThan(14000); expect(v).toBeLessThan(17000); }
  });
  it('a few kicks are not many, any button will do, and so does the stick; and nobody goes up faster than 110', () => {
    const shot = (kicks: number, kick: (i: number) => Parameters<Hands['run']>[1]): { speed: number; up: number } => {
      const s = stage('gulper', { yaw: 0 });
      s.sim.teleport(v(0, 0, 300), S);
      s.h.run(200, () => (s.p.holderId === null ? { yaw: S } : {}), () => s.npc.state === 'chew');
      for (let i = 0; i < kicks; i++) { s.h.run(2, kick(i)); s.h.run(2, {}); }
      s.h.run(200, {}, () => s.p.holderId === null);
      return { speed: Math.hypot(s.p.vel.x, s.p.vel.y, s.p.vel.z), up: s.p.vel.y };
    };
    const none = shot(0, () => ({})), few = shot(4, i => ({ [(['jump', 'crouch', 'attack'] as const)[i % 3]!]: true })), stick = shot(8, i => ({ yaw: i * 2 }));
    expect(few.speed).toBeGreaterThan(none.speed + 150);
    expect(few.speed).toBeLessThan(2500);
    expect(stick.speed).toBeGreaterThan(few.speed);
    expect(none.up).toBeCloseTo(74, 0);
    for (const s of [few, stick]) expect(s.up).toBeLessThan(111);
  });
  it('swallows somebody who would have been through it in one tick, in any universe, and is thrown back by the shot', () => {
    const s = stage('gulper', { yaw: 0 });
    s.sim.teleport(v(PU, 0, 900), S);
    s.p.setForward(700);
    s.h.run(5, { yaw: S }, () => s.p.holderId === 0);
    expect(s.p.holderId).toBe(0);
    s.h.run(200, {}, () => s.p.holderId === null);
    expect(s.p.speed).toBeGreaterThan(2000);
    expect(s.p.vel.z).toBeGreaterThan(0);
    s.h.run(1);
    expect(s.npc.state).toBe('flung');
  });
  it('can be run away from, does not suck through walls, and lets go of somebody who respawns', () => {
    const s = stage('gulper');
    s.sim.teleport(v(0, 0, 380), N);
    s.h.run(40, {}, () => s.npc.state === 'inhale');
    s.h.run(60, { yaw: N });
    expect(s.p.holderId).toBeNull();
    expect(at(s.npc, s)).toBeGreaterThan(1000);
    const w = stage('gulper', {}, t => t.box(0, 0, 200, 2000, 400, 40));
    w.sim.teleport(v(0, 0, 330), 0);
    expect(watch(w, 200)).not.toContain('inhale');
    const r = stage('gulper');
    r.sim.teleport(v(0, 0, 300), 0);
    r.h.run(200, {}, () => r.npc.state === 'chew');
    r.sim.respawn();
    r.h.run(2);
    expect(r.npc.state).not.toBe('chew');
    expect(r.p.holderId).toBeNull();
  });
});

describe('thief', () => {
  const ring = [0, 1, 2, 3, 4, 5].map(i => v(Math.sin(i / 6 * 2 * Math.PI) * 520, 0, Math.cos(i / 6 * 2 * Math.PI) * 520));
  const plaza = (start: Vec3): Stage => stage('thief', { pos: v(330, 0, 120), path: ring, starId: 'x' }, t => t.entity({ kind: 'star', id: 'x', pos: v(330, 130, -60) }), start);
  it('points, shouts, and has the star before anybody honest can', () => {
    const s = plaza(v(-1500, 0, 0)), star = s.sim.entities[1]!;
    expect(watch(s, 200, () => ({ yaw: Math.atan2(star.pos.x - s.p.pos.x, star.pos.z - s.p.pos.z) }), () => s.npc.state === 'flee')).toEqual(['idle', 'notice', 'steal', 'flee']);
    expect(star.state).toBe('stolen');
    expect(s.sim.collected.size).toBe(0);
    expect([said(s.h, 'notice'), said(s.h, 'steal')]).toEqual([1, 1]);
    s.h.run(20);
    expect(s.npc.data.run).toBeGreaterThan(32);
    expect(Math.hypot(star.pos.x - s.npc.pos.x, star.pos.z - s.npc.pos.z)).toBeLessThan(120);
  });
  it('stays on its path, laughs when ahead, and never leaves with the star', () => {
    const s = plaza(v(-1500, 0, 0));
    s.h.run(60, { yaw: E }, () => s.npc.state === 'notice');
    let out = 0;
    const states = watch(s, 1500, {}, () => { out = Math.max(out, Math.hypot(s.npc.pos.x, s.npc.pos.z)); return false; });
    expect(states).toContain('laugh');
    expect(said(s.h, 'laugh')).toBeGreaterThan(3);
    expect(out).toBeLessThan(525);
  });
  it('an honest runner has the star back within a minute, whoever they are', () => {
    const times: number[] = [];
    for (let k = 0; k < 8; k++) {
      const s = plaza(v(Math.sin(k) * 1500, 0, Math.cos(k) * 1500)), star = s.sim.entities[1]!, past: Vec3[] = [];
      const t = s.h.run(3000, () => {
        // Runs at where the thief was a quarter of a second ago, and a bit ahead of it.
        past.push({ ...s.npc.pos });
        const q = past[Math.max(0, past.length - 8)]!, r = past[Math.max(0, past.length - 16)]!, lead = star.state === 'stolen' ? 1.5 : 0, goal = star.state === 'stolen' ? q : star.pos;
        return { yaw: Math.atan2(goal.x + (q.x - r.x) * lead - s.p.pos.x, goal.z + (q.z - r.z) * lead - s.p.pos.z), jump: star.state === 'dropped' && s.sim.tick % 20 < 8 };
      }, () => s.sim.collected.has('x'));
      expect(s.sim.collected.has('x'), `from ${k}`).toBe(true);
      expect(['caught', 'sulk', 'flung']).toContain(s.npc.state);
      times.push(t / 30);
    }
    times.sort((a, b) => a - b);
    expect(times[times.length - 1]).toBeLessThan(60);
    expect(times[4]).toBeGreaterThan(4); // and it is a chase
  });
  it('hit at silly speed, it is over at once: falls over, the star comes down within reach', () => {
    const s = plaza(v(-1500, 0, 0)), star = s.sim.entities[1]!;
    s.h.run(200, { yaw: E }, () => s.npc.state === 'flee');
    s.h.run(1);
    s.sim.teleport(v(s.npc.pos.x, 0, s.npc.pos.z - 600), 0);
    s.p.setForward(400);
    s.h.run(4, { yaw: N }, () => s.npc.state === 'caught');
    expect(s.npc.state).toBe('caught');
    s.sim.teleport(v(-3000, 0, 0), 0);
    s.h.run(120);
    expect(star.state).toBe('idle');
    expect(star.pos.y).toBeCloseTo(130, 0);
    expect(s.npc.state).toBe('sulk');
  });
  it('sulks from the start when the star is long gone', () => {
    const t = new TestWorld().floor().entity({ kind: 'npc', variant: 'thief', pos: v(0, 0, 0), yaw: 0, path: ring, starId: 'x' }, { kind: 'star', id: 'x', pos: v(100, 130, 0) }, { kind: 'star', id: 'y', pos: v(9000, 130, 0) });
    const sim = t.sim({ collected: ['x'] });
    new Hands(sim).run(5);
    expect(sim.entities[0]!.state).toBe('sulk');
  });
});

describe('slider', () => {
  it('slides its loop in one pose, turning by quarters at the corners', () => {
    const s = stage('slider', { path: [v(0, 0, 0), v(800, 0, 0), v(800, 0, 800)] }), yaws = new Set<number>(), poses = new Set<number>();
    s.h.run(600, {}, () => { yaws.add(Math.round(s.npc.yaw / (Math.PI / 2) * 1000) / 1000); poses.add(s.npc.data.pose!); return false; });
    expect(yaws.size).toBeGreaterThan(2);
    for (const y of yaws) expect(Math.abs(y - Math.round(y))).toBeLessThan(1e-3);
    expect(poses.size).toBeGreaterThan(2);
    for (const p of poses) expect(Number.isInteger(p) && p >= 0 && p < 6).toBe(true);
  });
  it('looks at whoever is in the way, then removes them; a jump on the bounce makes it a present', () => {
    const s = stage('slider', { path: [v(0, 0, 0), v(0, 0, 1500)] });
    s.sim.teleport(v(0, 0, 500), 0);
    expect(watch(s, 90, {}, () => s.p.action === 'ragdoll')).toEqual(['slide', 'shove']);
    expect(said(s.h, 'shove')).toBe(1);
    expect(s.p.vel.z).toBeGreaterThan(50);
    s.h.run(90, { mash: { jump: 8 } }, () => s.p.action === 'jump');
    expect(s.h.glitched('ragdollCancel')).toBe(true);
    expect(s.p.speed).toBeGreaterThan(60);
  });
  it('leaves them alone if they move out of the way in time', () => {
    const s = stage('slider', { path: [v(0, 0, 0), v(0, 0, 1500)] });
    s.sim.teleport(v(0, 0, 500), E);
    s.h.run(90, {}, () => s.npc.state === 'shove');
    s.p.setForward(45);
    s.h.run(10, { yaw: E });
    expect(said(s.h, 'shove')).toBe(0);
  });
});

describe('screamer', () => {
  const acts = ['idle', 'notice', 'rush', 'scream', 'leave', 'idle'];
  it('turns the head only, comes, screams, holds for 1.2 s, leaves, and leaves it at that for 15 s', () => {
    const s = stage('screamer', { yaw: S });
    s.sim.teleport(v(0, 0, 800), 0);
    let held = 0, turned = 0;
    const states = watch(s, 440, {}, () => { if (s.p.holderId === 0) held++; if (s.npc.state === 'notice') { expect(s.npc.yaw).toBeCloseTo(S, 5); turned = Math.max(turned, Math.abs(s.npc.data.look!)); } return false; });
    expect(states).toEqual(acts);
    expect(turned).toBeGreaterThan(3);
    expect(held).toBeGreaterThanOrEqual(34);
    expect(held).toBeLessThanOrEqual(40);
    expect(said(s.h, 'scream')).toBe(1);
    expect(s.p.action).not.toBe('grabbed');
    expect(s.p.pos.z).toBeGreaterThan(1000); // blown away from the face
    expect(Math.hypot(s.npc.pos.x, s.npc.pos.z)).toBeLessThan(1);
  });
  it('whoever was going somewhere goes there three times as fast', () => {
    const s = stage('screamer', { yaw: S });
    s.sim.teleport(v(0, 0, 900), E);
    s.h.run(100, {}, () => s.npc.state === 'rush');
    s.p.setForward(80);
    s.h.run(90, { yaw: E }, () => { if (s.p.holderId === null && s.p.grounded) s.p.setForward(80); return s.p.holderId === 0; });
    s.h.run(60, {}, () => s.p.holderId === null);
    expect(s.p.vel.x).toBeGreaterThan(200);
    expect(s.h.glitched('npcStorage')).toBe(true);
  });
  it('sees nobody through a wall', () => {
    const s = stage('screamer', {}, t => t.box(0, 0, 400, 3000, 600, 60));
    s.sim.teleport(v(0, 0, 700), 0);
    expect(watch(s, 200)).toEqual(['idle']);
  });
});

describe('belly', () => {
  const height = (doing: Doing, pound = false): number => {
    const s = stage('belly');
    s.sim.teleport(v(0, 300, 0), 0);
    if (pound) s.h.run(2, { crouch: true });
    s.h.run(60, doing, () => s.npc.state === 'squash');
    expect(s.npc.state).toBe('squash');
    expect(s.npc.data.force).toBeGreaterThan(0.3);
    let top = 0;
    s.h.run(120, doing, () => { top = Math.max(top, s.p.pos.y); return s.p.vel.y < 0; });
    return top;
  };
  it('throws people up; higher with jump held; much higher for a ground pound', () => {
    const plain = height({}), held = height({ jump: true }), pound = height({}, true);
    expect(plain).toBeGreaterThan(450);
    expect(held).toBeGreaterThan(plain * 1.6);
    expect(pound).toBeGreaterThan(held * 1.6);
  });
  it('goes squash, wobble, idle, and cannot be walked through', () => {
    const s = stage('belly');
    s.sim.teleport(v(0, 300, 0), 0);
    s.h.run(20, {}, () => s.npc.state === 'squash');
    s.sim.teleport(v(5, 0, -400), 0);
    expect(watch(s, 70)).toEqual(['squash', 'wobble', 'idle']);
    let nearest = Infinity;
    s.h.run(60, { yaw: N }, () => { nearest = Math.min(nearest, at(s.npc, s)); return false; });
    expect(nearest).toBeGreaterThan(60);
  });
});

describe('looper', () => {
  it('walks up, crouches, backwards long jumps up the stairs faster and faster, leaves, falls out of the sky, and again', () => {
    const s = stage('looper', { pos: v(0, 0, -90), path: [v(0, 0, 0), v(0, 16 * 36, 16 * 66)] }, t => t.stairs(0, 0, 0, 16, 36, 66), v(-6000, 0, -3000));
    const speeds: number[] = []; let ready = 0, far = 0, last = '';
    const states = watch(s, 700, {}, () => {
      const { npc } = s;
      if (npc.state === 'blj') {
        expect(Math.cos(npc.yaw)).toBeCloseTo(-1, 5); // the back to the stairs, all the way
        expect(npc.data.hop).toBeGreaterThanOrEqual(0); expect(npc.data.hop).toBeLessThanOrEqual(1);
        if (npc.data.speed === 0) { if (last === 'blj') ready++; } else speeds.push(npc.data.speed!);
      }
      if (npc.state === 'launch') far = Math.max(far, npc.pos.z);
      last = npc.state;
      return states0(npc.state);
    });
    function states0(state: string): boolean { return state === 'blj' && far > 0; }
    expect(states).toEqual(['walk', 'blj', 'launch', 'fall', 'getUp', 'walk', 'blj']);
    expect(ready).toBeGreaterThanOrEqual(14);
    expect(Math.max(...speeds)).toBeGreaterThan(60);
    // The law it obeys is the player's: 1.5 per jump, 1.4% per tick.
    for (let i = 1; i < speeds.length; i++) { const k = speeds[i]! / speeds[i - 1]!; expect(Math.min(Math.abs(k - 0.986), Math.abs(k - 0.986 * 1.5))).toBeLessThan(1e-6); }
    expect(far).toBeGreaterThan(4000);
  });
  it('runs over whoever stands on the stairs', () => {
    const s = stage('looper', { pos: v(0, 0, -90), path: [v(0, 0, 0), v(0, 40 * 36, 40 * 66)] }, t => t.stairs(0, 0, 0, 40, 36, 66));
    s.sim.teleport(v(0, 36 * 25 + 5, 66 * 24 + 30), 0);
    s.h.run(150, {}, () => s.p.action === 'ragdoll');
    expect(s.p.action).toBe('ragdoll');
  });
});

describe('dancer', () => {
  it('dances to a beat; stops for whoever comes near; goes on when nobody moves', () => {
    const s = stage('dancer'), moves = new Set<number>();
    s.h.run(1500, {}, () => { moves.add(s.npc.data.move!); expect(s.npc.data.beat).toBeLessThan(1); return false; });
    expect(moves.size).toBeGreaterThan(3);
    s.sim.teleport(v(0, 0, -900), 0);
    s.h.run(40, { yaw: N }, () => s.npc.state === 'freeze');
    expect(s.npc.state).toBe('freeze');
    const { move, beat } = s.npc.data;
    s.h.run(10, { yaw: N });
    expect([s.npc.data.move, s.npc.data.beat]).toEqual([move, beat]);
    s.h.run(140);
    expect(s.npc.state).toBe('dance');
    s.h.run(4, { yaw: S });
    expect(s.npc.state).toBe('freeze');
  });
});

describe('watcher', () => {
  it('never moves in view; is nearer every time nobody looks; then is home again', () => {
    const s = stage('watcher', { yaw: 0 });
    s.sim.teleport(v(0, 0, 2400), 0);
    const nears: number[] = [], distance: number[] = [];
    for (let k = 0; k < 4; k++) {
      const before = { ...s.npc.pos };
      const facing = (): number => Math.atan2(s.npc.pos.x - s.p.pos.x, s.npc.pos.z - s.p.pos.z);
      s.h.run(200, () => ({ camYaw: facing() }));
      expect(s.npc.pos).toEqual(before);
      const away = facing() + Math.PI;
      s.h.run(60, { camYaw: away });
      nears.push(s.npc.data.near!); distance.push(at(s.npc, s));
      expect(s.npc.prevPos).toEqual(s.npc.pos); // and nobody saw it travel
      expect(Math.cos(Math.atan2(s.p.pos.x - s.npc.pos.x, s.p.pos.z - s.npc.pos.z) - s.npc.yaw) > 0.99 || k === 3).toBe(true); // facing them
    }
    expect(nears).toEqual([1, 2, 3, 0]);
    expect(distance[0]).toBeGreaterThan(distance[1]!);
    expect(distance[1]).toBeGreaterThan(distance[2]!);
    expect(distance[2]).toBeLessThan(1000);
    expect(s.npc.pos).toEqual(v(0, 0, 0));
    expect(said(s.h, 'notice')).toBe(3);
  });
});

describe('swimmer, vibrator, orbiter', () => {
  it('swims round its loop, and stops over people to look at them', () => {
    const path = [v(1300, 950, 0), v(0, 1200, 1100), v(-1300, 950, 0), v(0, 1200, -1100)];
    const s = stage('swimmer', { path }), quarters = new Set<number>(); let step = 0;
    s.h.run(700, {}, () => { quarters.add(Math.floor(Math.atan2(s.npc.pos.x, s.npc.pos.z) / (Math.PI / 2))); step = Math.max(step, Math.hypot(s.npc.pos.x - s.npc.prevPos.x, s.npc.pos.z - s.npc.prevPos.z)); return false; });
    expect(quarters.size).toBe(4);
    expect(step).toBeLessThan(60);
    s.sim.teleport(v(0, 0, 0), 0);
    const states = watch(s, 400);
    expect(states.slice(0, 3)).toEqual(['swim', 'look', 'swim']);
  });
  it('shakes, pops, is gone, comes back down', () => {
    const s = stage('vibrator'); let top = 0;
    const states = watch(s, 420, {}, () => { top = Math.max(top, s.npc.pos.y); return false; });
    expect(states).toEqual(['shake', 'pop', 'fly', 'fall', 'shake']);
    expect(top).toBeGreaterThan(2500);
    expect(said(s.h, 'launch')).toBe(1);
  });
  it('goes round, at the same distance, for ever', () => {
    const s = stage('orbiter', { pos: v(1000, 2500, 0), path: [v(0, 2500, 0)] }); let turned = 0, before = s.npc.data.angle!;
    s.h.run(900, {}, () => { const a = s.npc.data.angle!; turned += (a - before + 2 * Math.PI) % (2 * Math.PI); before = a; expect(Math.hypot(s.npc.pos.x, s.npc.pos.z)).toBeCloseTo(1000, 3); return false; });
    expect(turned).toBeGreaterThan(2 * Math.PI);
  });
});

describe('after every star', () => {
  it('they all overdo it, and nothing breaks', () => {
    const t = new TestWorld().floor().stairs(3000, 0, 0, 16, 36, 66), path = [v(-600, 0, 0), v(600, 0, 0), v(0, 0, 900)];
    const spots: [NpcVariant, Vec3, Extra][] = [
      ['gulper', v(0, 0, 3000), {}], ['screamer', v(900, 0, -1200), {}], ['belly', v(-900, 0, -900), {}], ['dancer', v(400, 0, 900), {}], ['watcher', v(-1500, 0, 0), {}], ['vibrator', v(1500, 0, 1500), {}],
      ['slider', v(0, 0, 0), { path }], ['thief', v(0, 0, 0), { path, starId: 'x' }], ['looper', v(3000, 0, -90), { path: [v(3000, 0, 0), v(3000, 576, 1056)] }],
      ['swimmer', v(0, 900, 0), { path: path.map(q => ({ ...q, y: 900 })) }], ['orbiter', v(700, 900, 0), { path: [v(0, 900, 0)] }],
    ];
    for (const [variant, pos, extra] of spots) t.entity({ kind: 'npc', variant, pos, yaw: 0, ...extra });
    t.entity({ kind: 'star', id: 'x', pos: v(0, 5000, 0) });
    const run = (collected: string[]): number => {
      const sim = t.sim({ collected }), h = new Hands(sim); let way = 0;
      sim.teleport(v(9000, 0, -9000), 0);
      h.run(600, {}, () => { for (const e of sim.entities) if (e.kind === 'npc' && e.state !== 'fall' && e.state !== 'fly') way += Math.min(500, Math.hypot(e.pos.x - e.prevPos.x, e.pos.z - e.prevPos.z)); return false; });
      return way;
    };
    expect(run(['x'])).toBeGreaterThan(run([]) * 2);
    const sim = t.sim({ collected: ['x'] }), h = new Hands(sim, 4);
    h.run(3000, (_s, i) => ({ yaw: Math.sin(i / 70) * 3, mash: { jump: 6, attack: 3 }, crouch: i % 90 > 70 }));
    const events: SimEvent[] = h.events;
    expect(events.some(e => e.type === 'npc')).toBe(true);
    expect(Number.isFinite(sim.player.pos.x + sim.player.pos.y + sim.player.pos.z)).toBe(true);
  });
});
