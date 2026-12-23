/**
 * TAS routes: scripted players. The same route runs headless in tests and live in the browser (#tas=name),
 * so a star that a route collects is proven to be collectable.
 */
import type { InputFrame } from '../contracts.ts';
import type { Sim } from '../sim/index.ts';
import { CHAINS, RUNS } from './chains/index.ts';
import { STAR_ROUTES } from './routes/index.ts';

export interface Route {
  /** Put the sim where the route begins (usually nothing: the normal spawn). */
  start(sim: Sim): void;
  /** Input for the next tick, or null when the route is over. */
  next(sim: Sim): InputFrame | null;
  /** Attempts that failed and were tried again: where people will fall. */
  readonly fumbles: readonly string[];
}
/** Star id -> factory. The seed decides how the hands shake; nothing else is random. */
export const ROUTES: Record<string, (seed?: number) => Route> = { ...STAR_ROUTES, ...CHAINS };
/** A star's route, or a run for several of them. */
export function makeRoute(name: string, seed = 1): Route {
  const all = { ...ROUTES, ...RUNS }, make = all[name];
  if (!make) throw new Error(`No TAS route called "${name}". Known: ${Object.keys(all).join(', ')}`);
  return make(seed);
}
