/** The real island: it loads, one lands on it, can run about on it, and nothing anybody presses breaks the sim. */
import { describe, expect, it } from 'vitest';
import { buildLevel } from '../../src/level/index.ts';
import { Sim } from '../../src/sim/index.ts';
import { Hands } from '../../src/sim/testkit.ts';
import { NO_INPUT, type EntityView } from '../../src/contracts.ts';
import { Rng } from '../../src/math.ts';
import { Chaos, fingerprint } from './worlds.ts';

describe('the island', () => {
  const level = buildLevel();

  it('the player is dumped, gets up and runs', () => {
    const sim = new Sim(level), h = new Hands(sim), p = sim.player;
    expect(p.action).toBe('respawn');
    h.run(200, {}, () => p.action === 'idle');
    expect(p.action).toBe('idle');
    expect(Math.hypot(p.pos.x - level.spawn.pos.x, p.pos.z - level.spawn.pos.z)).toBeLessThan(200);
    expect(Math.abs(p.pos.y - level.spawn.pos.y)).toBeLessThan(60);
    const { x, z } = p.pos;
    h.run(60, { yaw: level.spawn.camYaw });
    expect(Math.hypot(p.pos.x - x, p.pos.z - z)).toBeGreaterThan(1000);
    h.run(1, { yaw: level.spawn.camYaw, jump: true });
    expect(p.grounded).toBe(false);
  });

  it('10,000 random ticks all over it', () => {
    const sim = new Sim(level, { seed: 9 }), hands = new Chaos(9), rng = new Rng(9);
    let homeless = 0;
    for (let i = 0; i < 10000; i++) {
      if (i % 250 === 0) {
        const x = rng.range(-11000, 11000), z = rng.range(-11000, 11000), floor = sim.world.floorBelow(x, 20000, z);
        if (floor) sim.teleport({ x, y: floor.y, z }, 0); else homeless++;
      }
      if (i % 1000 === 500) sim.player.setForward([-400, 3000, -15000][(i / 1000 | 0) % 3]!);
      sim.step(hands.next());
      fingerprint(sim);
    }
    expect(homeless).toBeLessThan(2);
  });

  // ------------------------------------------------------------ the cast, where they really live
  const people = level.entities.flatMap((e, id) => (e.kind === 'npc' ? [{ id, spawn: e }] : []));
  const starId = (id: string): number => level.entities.findIndex(e => e.kind === 'star' && e.id === id);

  it('the gulper on the shore puts whoever just stands there on the star with the television', () => {
    const { id, spawn } = people.find(q => q.spawn.variant === 'gulper' && Math.hypot(q.spawn.pos.x - 9100, q.spawn.pos.z - 8750) < 200)!;
    let tried = 0;
    for (const side of [1.7, 2.3, 3.1, -2.3, -1.7]) {
      const sim = new Sim(level), h = new Hands(sim), x = spawn.pos.x + Math.sin(spawn.yaw + side) * 330, z = spawn.pos.z + Math.cos(spawn.yaw + side) * 330, floor = sim.world.floorBelow(x, spawn.pos.y + 200, z);
      if (!floor || floor.ny < 0.8 || floor.y < 100) continue;
      sim.teleport({ x, y: floor.y, z }, 0);
      h.run(400, {}, () => sim.collected.has('spat'));
      expect(sim.entities[id]!.variant).toBe('gulper');
      expect(sim.collected.has('spat'), `standing at ${side}`).toBe(true);
      expect(h.glitched('npcStorage')).toBe(false);
      tried++;
    }
    expect(tried).toBeGreaterThanOrEqual(2);
  });

  it('wherever a thief is caught, the star comes to rest where one can jump to it', () => {
    for (const { id, spawn } of people.filter(q => q.spawn.variant === 'thief')) {
      const path = spawn.path!, n = path.length;
      for (let k = 0; k < n * 3; k++) {
        const a = path[Math.floor(k / 3)]!, b = path[(Math.floor(k / 3) + 1) % n]!, t = (k % 3) / 3;
        const sim = new Sim(level), h = new Hands(sim), thief = sim.entities[id]!, star = sim.entities[starId(spawn.starId!)]!;
        // Let them steal it, put them here, and run into them.
        sim.teleport({ x: star.pos.x, y: star.pos.y - 100, z: star.pos.z + 450 }, 0);
        h.run(200, {}, () => thief.state === 'flee');
        expect(star.state, spawn.starId).toBe('stolen');
        Object.assign(thief.pos, { x: a.x + (b.x - a.x) * t, y: a.y, z: a.z + (b.z - a.z) * t });
        sim.teleport({ x: thief.pos.x, y: a.y + 40, z: thief.pos.z }, 0);
        h.run(3, {}, () => thief.state === 'caught');
        expect(thief.state).toBe('caught');
        sim.teleport({ x: 420, y: 700, z: 3050 }, 0);
        h.run(200, {});
        expect(star.state, `${spawn.starId} ${k}`).toBe('idle');
        expect(Math.abs(star.pos.y - 130 - a.y), `${spawn.starId} ${k}: ${star.pos.y}`).toBeLessThan(330);
      }
    }
  });

  it('all of them live for five minutes without wandering off, and while somebody annoys them', () => {
    const bounds = (e: EntityView): void => {
      for (const v of [e.pos.x, e.pos.y, e.pos.z, e.yaw, ...Object.values(e.data)]) if (!Number.isFinite(v)) throw new Error(`${e.variant} ${e.id} in ${e.state}: ${JSON.stringify(e)}`);
      if (Math.abs(e.pos.x) > 15100 || Math.abs(e.pos.z) > 15100 || e.pos.y < level.killY - 100 || e.pos.y > 25000) throw new Error(`${e.variant} ${e.id} in ${e.state} is at ${JSON.stringify(e.pos)}`);
    };
    const alone = new Sim(level), seen = new Map(people.map(({ id }) => [id, new Set<string>()]));
    for (let i = 0; i < 9000; i++) { alone.step(NO_INPUT); for (const { id } of people) { const e = alone.entities[id]!; bounds(e); seen.get(id)!.add(e.state); } }
    for (const { id, spawn } of people) if (spawn.variant === 'looper') expect([...seen.get(id)!].sort()).toEqual(['blj', 'fall', 'getUp', 'launch', 'walk']);
    for (const { id, spawn } of people) {
      const sim = new Sim(level, { seed: id }), h = new Hands(sim, id), p = sim.player, rng = new Rng(id);
      sim.teleport({ x: spawn.pos.x + 200, y: spawn.pos.y + 100, z: spawn.pos.z + 100 }, 0);
      let yaw = 0, held = 0;
      h.run(900, (_s, i) => {
        const e = sim.entities[id]!;
        if (i % 25 === 0) yaw = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z) + rng.range(-0.6, 0.6);
        return { yaw, mash: { jump: 3, attack: 3 } };
      }, () => {
        bounds(sim.entities[id]!);
        held = p.holderId === null ? 0 : held + 1;
        if (held > 130) throw new Error(`${spawn.variant} ${id} does not let go`);
        return false;
      });
    }
  });

  it('random people, a minute each, are never stuck for eight seconds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new Sim(level, { seed }), hands = new Chaos(seed + 50), rng = new Rng(seed * 77), p = sim.player;
      for (let floor = null; !floor;) {
        const x = rng.range(-9000, 9000), z = rng.range(-9000, 9000);
        floor = sim.world.floorBelow(x, rng.range(300, 7000), z);
        if (floor && (floor.ny < 0.8 || floor.y < 0 || (sim.world.ceilingAbove(x, floor.y + 80, z)?.y ?? Infinity) < floor.y + 170)) floor = null;
        if (floor) sim.teleport({ x, y: floor.y, z }, 0);
      }
      let still = 0, at = { ...p.pos };
      for (let i = 0; i < 1800; i++) {
        sim.step(hands.next());
        if (Math.hypot(p.pos.x - at.x, p.pos.y - at.y, p.pos.z - at.z) > 80) { still = 0; at = { ...p.pos }; } else still++;
        if (still > 240) throw new Error(`seed ${seed}: stuck at ${JSON.stringify(p.pos)} in ${p.action}, tick ${i}`);
      }
    }
  });
});
