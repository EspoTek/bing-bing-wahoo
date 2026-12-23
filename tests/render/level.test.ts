import { describe, expect, it } from 'vitest';
import { MATERIALS, type LevelMesh } from '../../src/contracts.ts';
import { levelMeshesToObject, squares } from '../../src/render/level.ts';
import type * as THREE from 'three';

const quad = (name: string, material: LevelMesh['material'], x: number, z: number): LevelMesh => ({
  name, material, positions: new Float32Array([x, 0, z, x, 0, z + 100, x + 100, 0, z + 100, x + 100, 0, z]), normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  uvs: new Float32Array(8), colors: new Float32Array(12).fill(1), indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
});
describe('the world as draw calls', () => {
  it('puts everything in the same square of the map together, whatever it is made of', () => {
    const s = squares([quad('a', 'grass', 10, 10), quad('b', 'dirt', 500, 90), quad('c', 'grass', -900, 10), quad('d', 'grass', 9000, 10)]);
    expect([...s].map(([k, g]) => [k, g.length])).toEqual([['0,0', 2], ['-1,0', 1], ['1,0', 1]]);
  });
  it('keeps every triangle where it was, in metres, wearing its own material', () => {
    const { geometry: g } = levelMeshesToObject([quad('a', 'grass', 0, 0), quad('b', 'dirt', 500, 90)], 'x');
    expect([...g.getIndex()!.array]).toEqual([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    expect([...g.getAttribute('position').array.slice(12, 15)].map(v => +v.toFixed(4))).toEqual([5, 0, 0.9]);
    expect([...g.getAttribute('mat').array]).toEqual([...Array(4).fill(MATERIALS.indexOf('grass')), ...Array(4).fill(MATERIALS.indexOf('dirt'))]);
  });
  it('draws glass apart, and cloth from both sides', () => {
    const o = levelMeshesToObject([quad('a', 'glass', 0, 0), quad('b', 'flag', 0, 0)], 'x');
    expect(o.children.some(c => ((c as THREE.Mesh).material as THREE.Material).transparent)).toBe(true);
    expect([...o.geometry.getIndex()!.array]).toEqual([0, 1, 2, 0, 2, 3, 3, 2, 0, 2, 1, 0]);
  });
  it('gives pieces slightly different light, never more than a few per cent', () => {
    const c = levelMeshesToObject([quad('a', 'grass', 0, 0), quad('b', 'grass', 0, 0)], 'x').geometry.getAttribute('color').array;
    expect(c[0]).not.toBe(c[12]);
    for (const v of c) expect(Math.abs(v - 1)).toBeLessThan(0.04);
  });
});
