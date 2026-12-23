/** Nothing anybody presses may produce a NaN, a hang, or two different answers. */
import { describe, expect, it } from 'vitest';
import type { Action, GlitchId } from '../../src/contracts.ts';
import { Sim } from '../../src/sim/index.ts';
import { Chaos, fingerprint, messyWorld } from './worlds.ts';

describe('fuzz', () => {
  const level = messyWorld().level();

  it('20,000 random ticks: finite, and it sees most of the game', () => {
    const actions = new Set<Action>(), glitches = new Set<GlitchId>();
    for (let seed = 1; seed <= 4; seed++) {
      const sim = new Sim(level, { seed }), hands = new Chaos(seed);
      for (let i = 0; i < 5000; i++) {
        for (const e of sim.step(hands.next())) if (e.type === 'glitch') { glitches.add(e.id); expect(e.power).toBeGreaterThan(0); }
        fingerprint(sim);
        actions.add(sim.player.action);
      }
    }
    expect(actions.size).toBeGreaterThan(27);
    expect(glitches.size).toBeGreaterThan(6);
  });

  it('at silly speeds, in far universes', () => {
    const speeds = [-150, 900, -4000, 12000, -60000, 250000, -900000, 1e6];
    for (const [i, speed] of speeds.entries()) {
      const sim = new Sim(level, { seed: i }), hands = new Chaos(100 + i);
      const start = performance.now();
      for (let k = 0; k < 1500; k++) {
        if (k % 100 === 0) {
          sim.player.vel.y = Math.min(400, Math.abs(speed) / 10);
          sim.player.setForward(speed);
        }
        if (k === 700) sim.teleport({ x: 1e9 * Math.sign(speed), y: 2000, z: -1e9 }, 1);
        sim.step(hands.next());
        fingerprint(sim);
      }
      expect(performance.now() - start).toBeLessThan(20000);
    }
  });

  it('same seed and inputs, same everything', () => {
    const run = (): number[] => {
      const sim = new Sim(level, { seed: 5 }), hands = new Chaos(5), marks: number[] = [];
      for (let i = 0; i < 3000; i++) { sim.step(hands.next()); if (i % 100 === 0) marks.push(fingerprint(sim)); }
      return marks;
    };
    expect(run()).toEqual(run());
  });

  it('a tick is cheap, slow or fast, with as many triangles as the real level', () => {
    const big = messyWorld(130).level();
    expect(big.tris.length).toBeGreaterThan(35000);
    for (const speed of [0, 30000]) {
      const sim = new Sim(big, { seed: 3 }), hands = new Chaos(3);
      for (let i = 0; i < 300; i++) sim.step(hands.next());
      const start = performance.now(), n = 3000;
      for (let i = 0; i < n; i++) { if (speed && i % 20 === 0) sim.player.setForward(speed); sim.step(hands.next()); }
      const ms = (performance.now() - start) / n;
      console.log(`${ms.toFixed(3)} ms per tick at speed ${speed}, ${big.tris.length} triangles`);
      expect(ms).toBeLessThan(2); // well under 1 on a machine with nothing else to do
    }
  });
});
