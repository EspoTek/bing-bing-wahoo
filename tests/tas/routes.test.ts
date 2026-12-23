/**
 * Every star can be collected, from the spawn, by hands: each route once, headless. `play` itself throws when a route asks for
 * something no hand can do. Five pairs of hands per star: `node tests/tas/sweep.ts`.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { GlitchId, LevelData } from '../../src/contracts.ts';
import { buildLevel } from '../../src/level/index.ts';
import { ROUTES } from '../../src/tas/index.ts';
import { play } from '../../src/tas/play.ts';
import { HONEST } from '../../src/tas/routes/honest.ts';

let level: LevelData;
beforeAll(() => { level = buildLevel(); });

/** The glitch that gets the star, for those that need exactly one. Others may happen on the way. */
const BY: Record<string, GlitchId> = {
  nail: 'blj', bait: 'pauseBuffer', upslide: 'slopeInvert', shaft: 'firstie', paper: 'tunnel', cleft: 'cornerPop', toilet: 'airSwim', tower: 'propFly', plinth: 'cloneCrate',
  runway: 'bhop', stack: 'tposeGlide', belfry: 'ledgeMagnet', grater: 'upwarp',
};

describe('routes', () => {
  it('there is one for every star', () => {
    expect(Object.keys(ROUTES).sort()).toEqual(level.entities.flatMap(e => (e.kind === 'star' ? [e.id] : [])).sort());
  });
  it.each(Object.keys(ROUTES))('%s', name => {
    const r = play(level, name, ROUTES[name]!);
    expect(r.got, r.why).toBe(true);
    const by = BY[name];
    if (by) expect([...r.glitches.keys()]).toContain(by);
    // In the last two seconds of an honest route nothing has gone wrong with the world.
    // (The walls of the ice gutter are ramps to surf on for anybody at 45, and most people come off one of them with the stick the other way. They have no idea.)
    if (name in HONEST) for (const [id, g] of r.glitches) if (!(name === 'slide' && id === 'surfBoost')) expect(r.ticks - g.last, `${id} at ${g.last}, star at ${r.ticks}`).toBeGreaterThan(60);
  });
});
