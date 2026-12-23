/** Moves come out as they are meant, with fingers that are up to a tenth of a second early or late. The table: `node tests/sim/fingers.ts`. */
import { describe, expect, it } from 'vitest';
import type { Action } from '../../src/contracts.ts';
import { got, ROWS } from './fingers.ts';

/** From which offset to which it is promised. */
const PROMISED: Record<keyof typeof ROWS, readonly [move: Action, from: number, to: number]> = {
  backflip: ['backflip', -3, 8], longJump: ['longJump', -3, 8], longJumpTap: ['longJump', -3, 3], slideKick: ['slideKick', -3, 8], pound: ['groundPound', 4, 15], poundStill: ['groundPound', 4, 15],
  dive: ['dive', 1, 15], jumpKick: ['jumpKick', 1, 15], sideflip: ['sideflip', 0, 10], doubleJump: ['doubleJump', -3, 8], jumpToLong: ['longJump', -2, 8], longToLong: ['longJump', -3, 8],
  longToJump: ['jump', -3, 8], rollout: ['rollout', -3, 8], wallKick: ['wallKick', -3, 8], coyote: ['jump', -6, 3],
};

describe('sloppy fingers', () => {
  it.each(Object.keys(PROMISED) as (keyof typeof ROWS)[])('%s', name => {
    const row = ROWS[name], [move, from, to] = PROMISED[name];
    for (const o of row.offsets) if (o >= from && o <= to) expect(got(row, o), `${row.means}, at ${o}`).toBe(move);
  });
});
