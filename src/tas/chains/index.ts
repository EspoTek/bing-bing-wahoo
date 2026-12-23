/** The seven stars that take a chain of glitches, each from the spawn with one pair of human hands. See README.md. */
import type { Route } from '../index.ts';
import { duck } from './duck.ts';
import { moon } from './moon.ts';
import { nightcap } from './nightcap.ts';
import { sack } from './sack.ts';
import { anyFive } from './any5.ts';
import { castleNorth, farFar, plazaEast } from './parallel.ts';

/** Star id -> route, for a seed: the same seed is the same pair of hands. */
export const CHAINS: Record<string, (seed?: number) => Route> = { duck, moon, nightcap, sack, 'plaza-east': plazaEast, 'castle-north': castleNorth, 'far-far': farFar };
/** Runs for more than one star. */
export const RUNS: Record<string, (seed?: number) => Route> = { any5: anyFive };
