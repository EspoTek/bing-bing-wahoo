/** Being eaten at the south edge of the concrete is how people find out about the other universes. Those who panic; the others get wet. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { LevelData } from '../../src/contracts.ts';
import { buildLevel } from '../../src/level/index.ts';
import { gulped, KINDS, type Gulped } from './gulped.ts';

let level: LevelData;
beforeAll(() => { level = buildLevel(); });
const some = (kind: Gulped['kind'], n: number): Gulped[] => {
  const all: Gulped[] = [];
  for (let seed = 1; all.length < n; seed++) { const g = gulped(level, 'south', kind, seed); if (g) all.push(g); }
  return all;
};

describe('the gulper that looks at the end of the world', () => {
  it('drops whoever just waits in the sea, always in the same place, not far from there', () => {
    for (const g of some('waits', 4)) {
      expect(g.universe).toEqual({ x: 0, z: 0 });
      expect(g.speed).toBeLessThan(140);
      expect(g.end.z).toBeGreaterThan(12000);
      expect(g.seconds).toBeLessThan(6);
    }
  });
  it.each(KINDS.filter(k => k !== 'waits'))('throws a good part of those who hammer (%s) into another universe', kind => {
    const all = some(kind, 9), away = all.filter(g => g.universe.x !== 0 || g.universe.z !== 0);
    expect(away.length, all.map(g => Math.round(g.speed)).join()).toBeGreaterThanOrEqual(3);
  });
});
