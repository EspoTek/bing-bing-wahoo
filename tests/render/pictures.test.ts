import { describe, expect, it } from 'vitest';
import { MATERIALS } from '../../src/contracts.ts';
import { paintLayer, paintScenery, SCENERY, TILE, type SceneryId } from '../../src/render/pictures.ts';
import { hang, painted, worldPaint } from '../../src/render/studio.ts';
import { PAINTINGS } from '../../src/render/textures.ts';

describe('what the painters deliver', () => {
  it('small paintings are blown up, a pixel to a block', () => {
    const small = PAINTINGS.gold(), from = small.bytes(), to = paintLayer('gold'), k = TILE / small.w;
    expect(k).toBe(2);
    for (const [x, y] of [[0, 0], [17, 5], [127, 127], [64, 63]] as const) for (let c = 0; c < 4; c++) expect(to[(y * TILE + x) * 4 + c]).toBe(from[(Math.floor(y / k) * small.w + Math.floor(x / k)) * 4 + c]);
  });
  it.each(Object.keys(SCENERY) as SceneryId[])('%s is as big as it says', id => { expect(paintScenery(id).length).toBe(SCENERY[id].w * SCENERY[id].h * 4); });
  it('hangs a material in its layer, and the rest in textures of their own', () => {
    const at = MATERIALS.indexOf('lava') * TILE * TILE * 4, layer = (): Uint8Array => (worldPaint.image.data as Uint8Array).subarray(at, at + TILE * TILE * 4), bytes = paintLayer('lava');
    expect(layer().every(v => v === 0)).toBe(true);
    hang('lava', bytes);
    expect(layer()).toEqual(bytes);
    const sun = painted('sun'), { version } = sun;
    hang('sun', paintScenery('sun'));
    expect((sun.image.data as Uint8Array)[3]).toBe(255); expect(sun.version).toBeGreaterThan(version);
  });
  it('has no place for a picture nobody ordered', () => { expect(() => hang('tofu' as never, new Uint8Array(4))).toThrow(/tofu/); });
  it('has sea and weather under the horizon, not a chessboard', () => {
    // Face 4 (+z), lower half: bluish or white, and no two neighbours that differ much.
    const { w } = SCENERY.sky, size = w / 3, px = paintScenery('sky');
    for (let y = 4; y < size / 2 - 4; y += 3) for (let x = 4; x < size - 5; x += 3) {
      const i = ((size + y) * w + size + x) * 4;
      expect(px[i + 2]!).toBeGreaterThanOrEqual(px[i]! - 12); expect(Math.abs(px[i + 1]! - px[i + 5]!)).toBeLessThan(40);
    }
  });
});
