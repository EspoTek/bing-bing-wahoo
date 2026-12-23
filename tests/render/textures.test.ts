import { describe, expect, it } from 'vitest';
import { MATERIALS } from '../../src/contracts.ts';
import { Picture } from '../../src/render/paint.ts';
import { PAINTINGS } from '../../src/render/textures.ts';

describe('the paintings', () => {
  it('has exactly one for every material', () => {
    expect(Object.keys(PAINTINGS).sort()).toEqual([...MATERIALS].sort());
  });

  it.each(MATERIALS.map(m => [m]))('%s paints, has a size mipmaps like, and is not one flat colour', id => {
    const p = PAINTINGS[id]();
    expect(Math.log2(p.w) % 1).toBe(0);
    expect(p.w).toBe(p.h);
    expect(p.px.every(Number.isFinite)).toBe(true);
    const bytes = p.bytes(), seen = new Set<number>();
    for (let i = 0; i < bytes.length; i += 4) seen.add((bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!);
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });

  it('paints the same picture every time', () => {
    expect(PAINTINGS.carpet().bytes()).toEqual(PAINTINGS.carpet().bytes());
  });

});

describe('crush', () => {
  it('keeps the average brightness and refuses sizes that are not whole blocks', () => {
    const p = new Picture(16, 16).fill((u, v) => [u, v, 0.5]), before = p.px.reduce((a, b) => a + b) / p.px.length;
    p.crush(0.5);
    expect(p.px.reduce((a, b) => a + b) / p.px.length).toBeCloseTo(before, 1);
    expect(() => new Picture(24, 16).crush(1)).toThrow(/16x16/);
  });
});
