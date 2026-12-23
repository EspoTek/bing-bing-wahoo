/**
 * Painting without a canvas: a float RGB buffer that tiles, with the handful of tools the textures are made of, and a
 * real 8x8 DCT "JPEG" pass at the end, because what we want is not noise but a bad photograph of the thing.
 * Pure arithmetic, so the textures can also be painted and looked at in Node.
 */
import { clamp, seeded, smoothstep } from '../math.ts';

export type RGB = readonly [number, number, number];

const parsed = new Map<string, RGB>();
/** Remembered, because the painters call it once a pixel. */
export function hex(s: string): RGB {
  const known = parsed.get(s);
  if (known) return known;
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
  if (!m) throw new Error(`hex: not a #rrggbb colour: ${s}`);
  const c: RGB = [parseInt(m[1]!, 16) / 255, parseInt(m[2]!, 16) / 255, parseInt(m[3]!, 16) / 255];
  parsed.set(s, c);
  return c;
}
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
/** Colour along a list of evenly spaced stops. */
export function ramp(stops: readonly RGB[], t: number): RGB {
  const f = clamp(t) * (stops.length - 1), i = Math.min(Math.floor(f), stops.length - 2);
  return mix(stops[i]!, stops[i + 1]!, f - i);
}

function lattice(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const mod = (a: number, n: number): number => (a >= 0 && a < n ? a : ((a % n) + n) % n);

/** Value noise on the unit square that tiles; fx, fy = whole number of cells across. */
export function noise(u: number, v: number, fx: number, fy: number, seed: number): number {
  const x = u * fx, y = v * fy, xi = Math.floor(x), yi = Math.floor(y);
  let tx = x - xi, ty = y - yi;
  tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
  const x0 = mod(xi, fx), x1 = mod(xi + 1, fx), y0 = mod(yi, fy), y1 = mod(yi + 1, fy);
  const a = lattice(x0, y0, seed), b = lattice(x1, y0, seed), c = lattice(x0, y1, seed), d = lattice(x1, y1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
export function fbm(u: number, v: number, fx: number, fy: number, octaves: number, seed: number): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * noise(u, v, fx << i, fy << i, seed + i * 17); total += amp; amp *= 0.55; }
  return sum / total;
}
/** Tiling Voronoi: distance to the nearest point, distance to the nearest border, and that cell's random number. */
export function cells(u: number, v: number, n: number, seed: number, squash = 1): { near: number; border: number; id: number } {
  const x = u * n, y = v * n * squash, xi = Math.floor(x), yi = Math.floor(y), ny = Math.round(n * squash);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = mod(xi + i, n), cy = mod(yi + j, ny);
    const dx = xi + i + lattice(cx, cy, seed) - x, dy = yi + j + lattice(cx, cy, seed + 7) - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < d1) { d2 = d1; d1 = d; id = lattice(cx, cy, seed + 13); } else if (d < d2) d2 = d;
  }
  return { near: d1, border: d2 - d1, id };
}

export class Picture {
  readonly px: Float32Array;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; this.px = new Float32Array(w * h * 3); }

  get(x: number, y: number): RGB { const i = (mod(y, this.h) * this.w + mod(x, this.w)) * 3; return [this.px[i]!, this.px[i + 1]!, this.px[i + 2]!]; }
  set(x: number, y: number, c: RGB): void { const i = (mod(y, this.h) * this.w + mod(x, this.w)) * 3; this.px[i] = c[0]; this.px[i + 1] = c[1]; this.px[i + 2] = c[2]; }
  blend(x: number, y: number, c: RGB, a: number): void {
    if (a <= 0) return;
    const i = (mod(y, this.h) * this.w + mod(x, this.w)) * 3, k = a > 1 ? 1 : a, { px } = this;
    px[i] += (c[0] - px[i]!) * k; px[i + 1] += (c[1] - px[i + 1]!) * k; px[i + 2] += (c[2] - px[i + 2]!) * k;
  }

  /** Every pixel from its place: u to the right, v up the picture as the texture coordinate runs. */
  fill(f: (u: number, v: number, x: number, y: number) => RGB): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, f((x + 0.5) / this.w, (y + 0.5) / this.h, x, y));
    return this;
  }
  change(f: (c: RGB, u: number, v: number, x: number, y: number) => RGB): this { return this.fill((u, v, x, y) => f(this.get(x, y), u, v, x, y)); }
  /** Every pixel times a number. */
  private shade(f: (u: number, v: number, x: number, y: number) => number): this {
    for (let y = 0, i = 0; y < this.h; y++) for (let x = 0; x < this.w; x++, i += 3) { const k = f((x + 0.5) / this.w, (y + 0.5) / this.h, x, y); this.px[i]! *= k; this.px[i + 1]! *= k; this.px[i + 2]! *= k; }
    return this;
  }

  /** Soft-edged ellipse in pixels; wraps round the edges. rx/ry radii, angle in radians. */
  spot(cx: number, cy: number, rx: number, ry: number, c: RGB, alpha = 1, soft = 0.3, angle = 0): this {
    const r = Math.ceil(Math.max(rx, ry)) + 1, co = Math.cos(angle), si = Math.sin(angle);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const a = (dx * co + dy * si) / rx, b = (dy * co - dx * si) / ry, d2 = a * a + b * b;
      if (d2 < 1) this.blend(x, y, c, alpha * (1 - smoothstep(1 - soft, 1, Math.sqrt(d2))));
    }
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: RGB, alpha = 1): this {
    const pad = Math.ceil(width) + 1, dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1e-6;
    for (let y = Math.floor(Math.min(y0, y1) - pad); y <= Math.max(y0, y1) + pad; y++) for (let x = Math.floor(Math.min(x0, x1) - pad); x <= Math.max(x0, x1) + pad; x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0, t = clamp((px * dx + py * dy) / len2);
      this.blend(x, y, c, alpha * clamp(width / 2 + 0.5 - Math.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2)));
    }
    return this;
  }
  /** A wandering line: cracks, veins, hairs, drips. */
  wander(x: number, y: number, angle: number, length: number, width: number, wobble: number, c: RGB, alpha: number, random: () => number): this {
    for (let left = length; left > 0; left -= 3) {
      angle += (random() - 0.5) * wobble;
      const nx = x + Math.cos(angle) * 3, ny = y + Math.sin(angle) * 3;
      this.line(x, y, nx, ny, width * clamp(left / length + 0.3), c, alpha);
      x = nx; y = ny;
    }
    return this;
  }
  rect(x0: number, y0: number, w: number, h: number, c: RGB, alpha = 1): this {
    for (let y = Math.round(y0); y < Math.round(y0 + h); y++) for (let x = Math.round(x0); x < Math.round(x0 + w); x++) this.blend(x, y, c, alpha);
    return this;
  }
  /** Drag the wet paint along a direction. */
  smear(dx: number, dy: number, taps: number): this {
    const from = this.px.slice(), n = taps * 2 + 1;
    return this.fill((_u, _v, x, y) => {
      let r = 0, g = 0, b = 0;
      for (let k = -taps; k <= taps; k++) {
        const i = (mod(Math.round(y + dy * k), this.h) * this.w + mod(Math.round(x + dx * k), this.w)) * 3;
        r += from[i]!; g += from[i + 1]!; b += from[i + 2]!;
      }
      return [r / n, g / n, b / n];
    });
  }
  /** Taken with the flash on: a hot spot, dark corners. This is what makes the repeats visible from across the map. */
  flash(strength: number, cu = 0.45, cv = 0.6): this {
    return this.shade((u, v) => 1 + strength * (0.55 - 1.5 * Math.sqrt((u - cu) ** 2 + (v - cv) ** 2)));
  }
  /** Somebody forgot to make it tile. */
  seam(strength: number): this {
    return this.shade((_u, _v, x, y) => (x === 0 || y === 0 ? 1 - strength : x === this.w - 1 || y === this.h - 1 ? 1 + strength * 0.6 : 1));
  }
  grain(strength: number, seed: number): this {
    const random = seeded(seed);
    for (let i = 0; i < this.px.length; i += 3) { const g = (random() - 0.5) * strength; this.px[i]! += g; this.px[i + 1]! += g; this.px[i + 2]! += g; }
    return this;
  }
  /** Saved as a JPEG by somebody's uncle. quality: about 0.1 (ruined) to 1 (merely bad). */
  crush(quality: number): this { crush(this, quality); return this; }

  /** Ordered-dithered down to 5 bits a channel, as RGBA bytes. */
  bytes(): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(this.w * this.h * 4);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x, d = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 - 0.5;
      for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round((Math.round(clamp(this.px[i * 3 + k]!) * 31 + d * 0.9) / 31) * 255);
      out[i * 4 + 3] = 255;
    }
    return out;
  }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const COS = new Float32Array(64);
for (let k = 0; k < 8; k++) for (let n = 0; n < 8; n++) COS[k * 8 + n] = Math.cos(((2 * n + 1) * k * Math.PI) / 16) * (k === 0 ? Math.SQRT1_2 : 1) / 2;

function crush(p: Picture, quality: number): void {
  const { w, h, px } = p, n = w * h;
  if (w % 16 || h % 16) throw new Error(`crush: ${w}x${h} is not made of 16x16 blocks`);
  // To YCbCr, with the colour kept at half size, as every cheap camera does.
  const luma = new Float32Array(n), cb = new Float32Array(n / 4), cr = new Float32Array(n / 4), hw = w / 2;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const r = px[i * 3]!, g = px[i * 3 + 1]!, b = px[i * 3 + 2]!, l = 0.299 * r + 0.587 * g + 0.114 * b, c = (y >> 1) * hw + (x >> 1);
    luma[i] = l; cb[c]! += (b - l) * 0.141; cr[c]! += (r - l) * 0.17825;
  }
  quantise(luma, w, h, 0.034 / quality, 0.42); quantise(cb, hw, h / 2, 0.055 / quality, 0.6); quantise(cr, hw, h / 2, 0.055 / quality, 0.6);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const l = luma[i]!, c = (y >> 1) * hw + (x >> 1), r = l + cr[c]! / 0.713, b = l + cb[c]! / 0.564;
    px[i * 3] = r; px[i * 3 + 1] = (l - 0.299 * r - 0.114 * b) / 0.587; px[i * 3 + 2] = b;
  }
}

/** One channel, block by block: to frequencies, rounded off (the higher the coarser), and back. */
function quantise(px: Float32Array, w: number, h: number, base: number, slope: number): void {
  const half = new Float32Array(64), out = new Float32Array(64);
  for (let by = 0; by < h; by += 8) for (let bx = 0; bx < w; bx += 8) {
    for (let y = 0; y < 8; y++) { const o = (by + y) * w + bx; for (let k = 0; k < 8; k++) { let s = 0; for (let i = 0; i < 8; i++) s += px[o + i]! * COS[k * 8 + i]!; half[y * 8 + k] = s; } }
    out.fill(0);
    for (let k = 0; k < 8; k++) for (let j = 0; j < 8; j++) {
      let s = 0; for (let i = 0; i < 8; i++) s += half[i * 8 + k]! * COS[j * 8 + i]!;
      const q = base * (1 + (j + k) * slope), c = Math.round(s / q) * q;
      // Most of them are nothing by now, which is the whole point of JPEG.
      if (c !== 0) for (let y = 0; y < 8; y++) { const a = c * COS[j * 8 + y]!; for (let x = 0; x < 8; x++) out[y * 8 + x]! += a * COS[k * 8 + x]!; }
    }
    for (let y = 0; y < 8; y++) { const o = (by + y) * w + bx; for (let x = 0; x < 8; x++) px[o + x] = out[y * 8 + x]!; }
  }
}
