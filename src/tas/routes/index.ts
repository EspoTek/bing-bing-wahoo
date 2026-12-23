/** One route per star that takes no glitch, or one. */
import type { Route } from '../index.ts';
import { GLITCH } from './glitch.ts';
import { HONEST } from './honest.ts';

export const STAR_ROUTES: Record<string, (seed?: number) => Route> = { ...HONEST, ...GLITCH };
