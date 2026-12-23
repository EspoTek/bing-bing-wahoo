/** The seven stars that take a chain of glitches, each from the spawn, by one pair of human hands (src/tas/chains). */
import { beforeAll, describe, expect, it } from 'vitest';
import type { GlitchId, LevelData } from '../../src/contracts.ts';
import { buildLevel } from '../../src/level/index.ts';
import { CHAINS, RUNS } from '../../src/tas/chains/index.ts';
import { play } from '../../src/tas/play.ts';

let level: LevelData;
beforeAll(() => { level = buildLevel(); });

/** Star -> the glitches it is made of, and how long it may take, in seconds. */
const PLAN: Record<string, [glitches: GlitchId[], seconds: number]> = {
  duck: [['surfBoost'], 60],
  moon: [['airSwim', 'poundStorage'], 90],
  nightcap: [['blj', 'tunnel', 'signFlip'], 90],
  sack: [['ragdollCancel'], 60],
  'plaza-east': [['blj', 'signFlip', 'parallel'], 180],
  'castle-north': [['blj', 'parallel'], 180],
  'far-far': [['blj', 'signFlip', 'parallel'], 360],
};

describe('chains, from the spawn', () => {
  it('there is a route for each of the seven', () => { expect(Object.keys(CHAINS).sort()).toEqual(Object.keys(PLAN).sort()); });
  it.each(Object.keys(PLAN))('%s', star => {
    const [glitches, seconds] = PLAN[star]!, r = play(level, star, CHAINS[star]!, 2);
    expect(r.got, `${r.why}; ${r.fumbles.join('; ')}`).toBe(true);
    expect([...r.glitches.keys()]).toEqual(expect.arrayContaining(glitches));
    expect(r.ticks / 30).toBeLessThan(seconds);
  });
  it('any five: speed made on the stairs goes round the whole island', () => {
    // A run has no second try: 8 of 24 pairs of hands do it in about 21 s, and this is one of them.
    const r = play(level, 'runway', RUNS.any5!, 4);
    expect(r.got, r.why).toBe(true);
    expect(r.also).toEqual(['first', 'bait', 'nail', 'duck']);
    expect([...r.glitches.keys()]).toEqual(expect.arrayContaining(['poundStorage', 'blj', 'signFlip', 'tposeGlide', 'firstie']));
    expect(r.ticks / 30).toBeLessThan(25);
  });
});
