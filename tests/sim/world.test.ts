/** Collision queries on their own, the camera's ray, and what NPC behaviours are promised. */
import { afterEach, describe, expect, it } from 'vitest';
import { PU, type SimEvent } from '../../src/contracts.ts';
import { CAST } from '../../src/sim/entities/cast.ts';
import type { EntityCtx } from '../../src/sim/entities/common.ts';
import { Npc, type NpcSpawn } from '../../src/sim/entities/npc.ts';
import { Hands, TestWorld } from '../../src/sim/testkit.ts';

describe('collision', () => {
  const sim = new TestWorld().floor().box(0, 0, 1000, 400, 300, 400).paper(-2000, -1000, 2000, -1000).sim(), { world } = sim;
  it('is the same in every universe', () => {
    for (const [u, w] of [[0, 0], [1, 0], [-3, 7], [30000, -30000]] as const) {
      const x = u * PU, z = w * PU;
      expect(world.floorBelow(x, 500, z + 1000)!.y).toBeCloseTo(300, 6);
      expect(world.floorBelow(x, 200, z + 1000)!.y).toBeCloseTo(0, 6);
      expect(sim.raycast({ x, y: 100, z }, { x, y: 100, z: z + 2000 })).toBeCloseTo(800, 3);
      expect(world.resolveWalls(x, 0, z + 770, [[60, 50]]).z - z).toBeCloseTo(750, 3);
    }
  });
  it('rays cross the seam between universes, stop at fronts, and ignore the invisible', () => {
    // Out of one side and into the next copy.
    expect(sim.raycast({ x: 0, y: 100, z: 14000 }, { x: 0, y: 100, z: 14000 + 30000 })).toBeCloseTo(PU - 1000 - 14000, 0);
    const t = new TestWorld().floor().quad({ x: -500, y: 0, z: 300 }, { x: -500, y: 500, z: 300 }, { x: 500, y: 500, z: 300 }, { x: 500, y: 0, z: 300 });
    const s = t.sim();
    expect(s.raycast({ x: 0, y: 100, z: 0 }, { x: 0, y: 100, z: 600 })).toBeCloseTo(300, 5);
    expect(s.raycast({ x: 0, y: 100, z: 600 }, { x: 0, y: 100, z: 0 })).toBeNull();
    t.tris.forEach(q => { q.invisible = true; });
    expect(t.sim().raycast({ x: 0, y: 100, z: 0 }, { x: 0, y: 100, z: 600 })).toBeNull();
  });
  it('throws when asked about a place that is no number, instead of looking for it for ever', () => {
    const at = { x: 0, y: 100, z: 0 };
    for (const bad of [NaN, Infinity, -Infinity]) for (const axis of ['x', 'y', 'z'] as const) {
      expect(() => sim.raycast({ ...at, [axis]: bad }, at)).toThrow(/A ray from/);
      expect(() => sim.raycast(at, { ...at, [axis]: bad })).toThrow(/A ray from/);
      expect(() => sim.raycast({ ...at, [axis]: bad }, { ...at, [axis]: bad })).toThrow(/A ray from/);
    }
    expect(() => world.entered(0, 0, 0, NaN, 0, 0)).toThrow(/A ray from/);
    expect(() => world.inside(NaN, 0, 0)).toThrow(/A ray from/);
  });
  it('counts what a line gets into, minus what it gets out of', () => {
    const go = (z0: number, z1: number) => world.entered(0, 60, z0, 0, 60, z1);
    expect(go(0, 700)).toBe(0);
    expect(go(0, 1000)).toBe(1); // inside the box
    expect(go(0, 1500)).toBe(0); // out of the far side
    expect(go(0, -1500)).toBe(0); // paper has no inside
    expect(go(1000, 0)).toBe(-1);
    expect(go(0, 1000 + 40 * PU)).toBe(1);
  });
  it('says so when the player changes universe, also when they are fetched home', () => {
    const h = new Hands(new TestWorld().floor().sim());
    h.sim.teleport({ x: 3 * PU, y: 0, z: -PU }, 0);
    h.run(1, {});
    h.sim.teleport({ x: 3 * PU, y: -4900, z: -PU }, 0);
    h.run(20, {}, s => s.player.action === 'respawn');
    h.run(1, {});
    expect(h.events.filter(e => e.type === 'universe')).toEqual([{ type: 'universe', x: 3, z: -1 }, { type: 'universe', x: 0, z: 0 }]);
    expect(h.events.filter(e => e.type === 'respawn')).toEqual([{ type: 'respawn', reason: 'fell' }]);
  });
  it('refuses a level that does not fit into one universe', () => {
    expect(() => new TestWorld().floor({ size: 20000 }).sim()).toThrow(/outside one universe/);
  });
});

describe('what NPC behaviours can do', () => {
  const real = CAST.gulper;
  afterEach(() => { CAST.gulper = real; });
  /** Somebody who does as they are told, in the place of a gulper. */
  const withGulper = (behaviour: (npc: Npc, ctx: EntityCtx) => void, extra: Parameters<TestWorld['entity']> = []): Hands => {
    CAST.gulper = class extends Npc {
      constructor(id: number, spawn: NpcSpawn) { super(id, spawn, 'idle'); }
      protected act(ctx: EntityCtx): void { behaviour(this, ctx); }
    };
    return new Hands(new TestWorld().floor().entity({ kind: 'npc', variant: 'gulper', pos: { x: 0, y: 0, z: 400 }, yaw: 0 }, ...extra).sim());
  };

  it('swallows, chews, spits: also in another universe', () => {
    const h = withGulper((npc, ctx) => {
      if (npc.state === 'idle' && ctx.toPlayer(npc.pos).flat < 120 && ctx.holdPlayer(npc.id, 'swallowed')) npc.setState('chew');
      if (npc.state !== 'chew') return;
      ctx.moveHeldPlayer(npc.id, npc.pos);
      if (npc.stateTicks < 40) return;
      ctx.releasePlayer(npc.id, { x: 0, y: 1, z: 1 }, 80);
      npc.setState('idle');
    });
    const p = h.sim.player;
    h.sim.teleport({ x: PU, y: 0, z: -2 * PU }, 0);
    h.run(40, { yaw: 0 }, () => p.action === 'swallowed');
    expect(p.holderId).toBe(0);
    h.run(60, { mash: { jump: 8 } }, () => p.holderId === null);
    expect(p.action).toBe('freefall');
    expect(p.pos.x).toBeCloseTo(PU, 0);
    expect(Math.hypot(p.vel.y, p.vel.z)).toBeGreaterThan(80 + 32 * 3); // 32 on the way in, grown by a third of a hundred ticks and some mashing
    expect(h.glitched('npcStorage')).toBe(true);
    // Not swallowed again on the way out.
    h.run(20, {});
    expect(p.holderId).toBeNull();
  });

  it('knocks, bounces, shoves', () => {
    let what: 'knock' | 'bounce' | 'shove' | null = null;
    const h = withGulper((_npc, ctx) => {
      if (what === 'knock') ctx.knockPlayer({ x: 90, y: 30, z: 0 }, true);
      if (what === 'bounce') ctx.bouncePlayer(100);
      if (what === 'shove') ctx.shovePlayer(20, 0);
      what = null;
    });
    const p = h.sim.player;
    what = 'shove'; h.run(1, {});
    expect(p.pos.x).toBeCloseTo(20, 5);
    what = 'bounce'; h.run(5, {});
    expect(p.pos.y).toBeGreaterThan(300);
    h.run(200, {}, () => p.grounded);
    what = 'knock'; h.run(1, {});
    expect(p.action).toBe('ragdoll');
    h.run(80, { mash: { jump: 8 } }, () => p.action === 'jump');
    expect(p.speed).toBeGreaterThan(85); // ragdollCancel gives back what they were hit with
  });

  it('steals a star, runs, drops it', () => {
    const h = withGulper((npc, ctx) => {
      const star = ctx.star('x');
      if (npc.state === 'idle') { star.steal(npc.id); npc.setState('run'); }
      if (npc.state !== 'run') return;
      npc.pos.x += 30;
      star.carry({ x: npc.pos.x, y: npc.pos.y + 200, z: npc.pos.z });
      if (npc.stateTicks === 30) { star.drop({ x: 0, y: 30, z: 0 }); npc.setState('sulk'); }
    }, [{ kind: 'star', id: 'x', pos: { x: 0, y: 130, z: 60 } }]);
    h.run(20, {}); // right next to it, but it is in somebody's hands
    expect(h.sim.collected.size).toBe(0);
    h.run(150, {});
    const star = h.sim.entities[1]!;
    expect(star.state).toBe('idle');
    expect(star.pos.y).toBeCloseTo(130, 5);
    h.sim.teleport({ x: star.pos.x, y: 0, z: star.pos.z }, 0);
    h.run(1, {});
    expect(h.sim.collected.has('x')).toBe(true);
    const e = h.events.find((e): e is Extract<SimEvent, { type: 'star' }> => e.type === 'star')!;
    expect(e).toMatchObject({ starId: 'x', index: 0, count: 1, total: 1 });
  });
});
