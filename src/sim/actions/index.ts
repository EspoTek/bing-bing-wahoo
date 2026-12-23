/** Every action, by name. */
import type { Action } from '../../contracts.ts';
import type { Player } from '../player.ts';
import { AIR } from './air.ts';
import { GROUND } from './ground.ts';
import { ODD } from './odd.ts';
import { WATER } from './water.ts';

export interface ActionDef {
  /** Read the buttons. True if that led to another action, which then gets to decide in the same tick. */
  decide(p: Player): boolean;
  /** Move the body for one tick. */
  move(p: Player): void;
  /** What touching down means, when it is not the usual thing. */
  land?(p: Player, impact: number): void;
  /** Running head first into a wall hurts. */
  bonks?: true;
  /** Walls can be slid down and kicked off. */
  kicks?: true;
  /** A star may interrupt this with a dance. */
  dances?: true;
}

export const ACTIONS: Record<Action, ActionDef> = { ...GROUND, ...AIR, ...WATER, ...ODD };
