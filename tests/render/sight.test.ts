import { describe, expect, it } from 'vitest';
import type { LevelMesh } from '../../src/contracts.ts';
import { Sight } from '../../src/render/sight.ts';

/** A wall in the plane z, from x0 to x1 and y0 to y1, seen from +z. */
const wall = (z: number, x0: number, x1: number, y0: number, y1: number, material: LevelMesh['material'] = 'leaves'): LevelMesh => ({
  name: 'wall', material, positions: new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]), normals: new Float32Array(12), uvs: new Float32Array(8), colors: new Float32Array(12), indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
});
const camera = { x: 0, y: 200, z: 900 }, feet = { x: 0, y: 0, z: -500 };
const after = (s: Sight, seconds: number, from = camera): number => { for (let t = 0; t < seconds; t += 1 / 60) s.update(from, feet, 1 / 60); return s.hidden; };
const behind = (...walls: LevelMesh[]): Sight => { const s = new Sight(); s.survey(walls); return s; };

describe('can he be seen', () => {
  it('in the open: nothing is thinned out', () => { expect(after(behind(), 1)).toBe(0); expect(after(behind(wall(-900, -5000, 5000, -100, 900)), 1)).toBe(0); });
  it('behind a wall: helped within a fifth of a second, and not at a stroke', () => { const s = behind(wall(200, -5000, 5000, -100, 900)); expect(after(s, 0.02)).toBeLessThan(0.3); expect(after(s, 0.2)).toBe(1); });
  it('beside it, behind a post, or with his legs in a hedge: left alone', () => {
    expect(after(behind(wall(200, 60, 5000, -100, 900)), 1)).toBe(0); expect(after(behind(wall(200, -12, 12, -100, 900)), 1)).toBe(0); expect(after(behind(wall(-300, -500, 500, -100, 90)), 1)).toBe(0);
  });
  it('the back of a wall is not drawn, and glass is seen through', () => {
    const back = behind(wall(-500, -5000, 5000, -100, 900)); expect(back.blocked({ x: 0, y: 100, z: -900 }, camera)).toBe(false); expect(back.blocked(camera, { x: 0, y: 100, z: -900 })).toBe(true);
    expect(after(behind(wall(200, -5000, 5000, -100, 900, 'glass')), 1)).toBe(0);
  });
  it('finds everything, in whatever direction the line crosses the map', () => {
    const s = behind(wall(210, -700, 700, -100, 900));
    for (let a = -1.2; a <= 1.2; a += 0.1) expect(s.blocked({ x: Math.sin(a) * 900, y: 100, z: 210 + Math.cos(a) * 900 }, { x: -Math.sin(a) * 900, y: 100, z: 210 - Math.cos(a) * 900 }), String(a)).toBe(true);
    expect(s.blocked({ x: 900, y: 100, z: 1000 }, { x: 900, y: 100, z: -1000 })).toBe(false);
  });
});
