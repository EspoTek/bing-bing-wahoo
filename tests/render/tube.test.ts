import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { through, tube } from '../../src/render/crt.ts';
import { raster } from '../../src/render/raster.ts';
import { Speed } from '../../src/render/rush.ts';

const WINDOWS = [[800, 500, 1], [1280, 720, 1], [1366, 768, 1], [1440, 900, 1], [1536, 864, 1.25], [1920, 1080, 1], [1706, 1066, 1.5], [2560, 1440, 1], [3840, 2160, 1], [2560, 1440, 2]] as const;

describe('lines', () => {
  it('are whole pixels high, and at least three of them, wherever the menu then still fits', () => {
    for (const [w, h, d] of WINDOWS) {
      const r = raster(w, h, d, 0.5, 0);
      expect(r.pixel % 1).toBe(0); expect(r.canvasHeight / r.pixel).toBeGreaterThan(236); expect(r.canvasWidth / r.pixel).toBeGreaterThan(334);
      if (h * d >= 720) expect(r.pixel).toBeGreaterThanOrEqual(3);
      expect(r.width * r.pixel - r.canvasWidth).toBeLessThan(r.pixel); expect(r.height * r.pixel).toBeGreaterThanOrEqual(r.canvasHeight);
    }
  });
  it('are about 360 where there is a choice', () => { for (const [h, lines] of [[1080, 360], [1440, 360], [2160, 360]] as const) expect(raster((h * 16) / 9, h, 1, 0.5, 0).height).toBe(lines); });
  it('SHARPNESS makes more of them, never fewer', () => {
    for (const [w, h, d] of WINDOWS) { let last = 0; for (let s = 0.25; s <= 1; s += 0.05) { const { height } = raster(w, h, d, s, 0); expect(height).toBeGreaterThanOrEqual(last); last = height; } }
  });
  it('the canvas has a pixel for every one of the screen, or for every so many', () => {
    for (const [w, h, d] of WINDOWS) for (const slower of [0, 1, 2, 3]) {
      const r = raster(w, h, d, 0.5, slower), k = (r.cssWidth * d) / r.canvasWidth;
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-9); expect(r.canvasHeight).toBeLessThanOrEqual(2160);
      expect(Math.abs(r.cssHeight - h)).toBeLessThan(k);
    }
  });
  it('a step down is never more work, and the first one is less where there is anything to save', () => {
    for (const [w, h, d] of WINDOWS) for (const slower of [1, 2, 3]) {
      const a = raster(w, h, d, 0.5, slower - 1), b = raster(w, h, d, 0.5, slower);
      expect(b.width * b.height, `${w}x${h} step ${slower}`).toBeLessThanOrEqual(a.width * a.height * 1.01); expect(b.canvasHeight).toBeLessThanOrEqual(a.canvasHeight);
      if (slower === 1 && h * d >= 1000) expect(b.canvasHeight < a.canvasHeight || b.height < a.height).toBe(true);
    }
  });
});

describe('the glass', () => {
  const r = raster(1920, 1080, 1, 0.5, 0);
  it('bulges: the middle stays, the edges go outwards, a corner is off the picture', () => {
    const t = tube(1, 0.5, r);
    expect(through(t, 0.5, 0.5)).toEqual([0.5, 0.5]);
    expect(through(t, 0.02, 0.02)[0]).toBeLessThan(0.02); expect(through(t, 0, 0)[1]).toBeLessThan(0);
    expect(Math.abs(through(t, 0.25, 0.1)[0] - 0.25)).toBeLessThan(0.02);
  });
  it('a mid grey comes out about as bright as it went in', () => {
    for (const strength of [0.3, 0.6, 1]) {
      const { thin, mask, tone, glow } = tube(strength, 0.5, r), grey = 0.18;
      let sum = 0; const n = 300;
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
        const off = (i + 0.5) / n, a = Math.cos(Math.min(0.5, off * thin) * 2 * Math.PI) * 0.5 + 0.5, b = Math.cos(Math.min(0.5, (1 - off) * thin) * 2 * Math.PI) * 0.5 + 0.5;
        const level = grey * (a + b) + grey * glow, lit = level * (c ? 1 : mask);
        // The tone curve goes by the brightest of the three, and that is never the masked one.
        sum += (lit / level) * (level / (level * tone[0] + tone[1]));
      }
      expect(sum / (n * 3) / grey, `strength ${strength}`).toBeGreaterThan(0.9); expect(sum / (n * 3) / grey).toBeLessThan(1.2);
    }
  });
});

describe('speed', () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1200);
  camera.updateMatrixWorld();
  /** Forward (away from +z) at so many metres a second. */
  const go = (speed: number, seconds = 1, dt = 1 / 60): Speed => { const s = new Speed(), at = new THREE.Vector3(); for (let t = 0; t < seconds; t += dt) { s.update(at, camera, dt); at.z -= speed * dt; } return s; };
  it('is not shown at a run, nor in a fall', () => { expect(go(10).now.edge).toBe(0); expect(go(75 * 0.3 * 3).now.edge).toBe(0); });
  it('begins at the edges and ends up everywhere', () => {
    const some = go(400).now, all = go(4200).now;
    expect(some.edge).toBeGreaterThan(0.4); expect(some.middle).toBeLessThan(some.edge * 0.5);
    expect(all.middle).toBeGreaterThan(0.85); expect(all.edge).toBeLessThan(0.95);
  });
  it('lasts as long at 30 frames a second as at 120', () => {
    expect(go(4200, 1, 1 / 30).now.edge).toBeCloseTo(go(4200, 1, 1 / 120).now.edge ** 4, 5);
  });
  it('the past goes outwards from where he is heading, and past him to the side when he flies sideways', () => {
    expect(go(4200).now.flow.z).toBeLessThan(0); expect(Math.abs(go(4200).now.flow.x)).toBeLessThan(1e-9);
    const s = new Speed(), at = new THREE.Vector3();
    for (let i = 0; i < 9; i++) { s.update(at, camera, 1 / 60); at.x += 70; }
    expect(s.now.flow.x).toBeGreaterThan(0); expect(Math.abs(s.now.flow.z)).toBeLessThan(1e-9);
  });
  it('lets go within a fifth of a second of standing still, and at once after a cut', () => {
    const s = go(4200), at = new THREE.Vector3(0, 0, 1e6);
    s.forget(); s.update(at, camera, 1 / 60); expect(s.now.flow.length()).toBe(0);
    for (let t = 0; t < 0.2; t += 1 / 60) s.update(at, camera, 1 / 60);
    expect(s.now.edge).toBe(0);
  });
});
