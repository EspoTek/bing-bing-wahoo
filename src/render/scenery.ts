/** Every painting that is not a material: the sky box, the sun's faces, clouds, water and the sprite sheet of the particles. Pure, like textures.ts. */
import { clamp, seeded, smoothstep } from '../math.ts';
import { cells, fbm, hex, mix, mul, noise, Picture, ramp, type RGB } from './paint.ts';

type Bytes = Uint8Array<ArrayBuffer>;
/** A picture with holes in it. */
function masked(p: Picture, alpha: Uint8Array): Bytes {
  const bytes = p.bytes();
  for (let i = 0; i < alpha.length; i++) bytes[i * 4 + 3] = alpha[i]!;
  return bytes;
}

// ---------------------------------------------------------------- the box
/** Six photographs in one 3x2 sheet: +x -x +y / -y +z -z. The lid was put on a quarter turn round, and nobody noticed. */
export function paintBox(size: number): Bytes {
  const sheet = new Picture(size * 3, size * 2);
  const exposure = [1, 0.95, 1.03, 1, 1.05, 0.97], cloud = hex('#fdf8ec'), shade = hex('#9cacc4');
  for (let face = 0; face < 6; face++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = ((x + 0.5) / size) * 2 - 1, b = ((y + 0.5) / size) * 2 - 1;
    const d = [[1, b, -a], [-1, b, a], [-b, 1, a], [a, -1, b], [a, b, 1], [-a, b, -1]][face]!;
    const len = Math.hypot(d[0]!, d[1]!, d[2]!), dx = d[0]! / len, dy = d[1]! / len, dz = d[2]! / len;
    let c: RGB;
    if (dy < 0) {
      // Under everything: more sea, a long way down, with weather on it.
      const u = dx / (0.3 - dy) * 0.2 + 0.5, v = dz / (0.3 - dy) * 0.2 + 0.5, mist = fbm(u, v, 6, 6, 5, 720), under = fbm(u + 0.02, v + 0.02, 6, 6, 5, 720);
      c = ramp([hex('#d4e4e8'), hex('#a4ccd4'), hex('#74acbc'), hex('#4c8ca4'), hex('#38748c')], Math.pow(-dy, 0.6));
      c = mul(c, 0.94 + 0.14 * noise(u, v, 60, 60, 721));
      c = mix(c, mix(cloud, shade, clamp((under - mist) * 6 + 0.3)), smoothstep(0.47, 0.7, mist) * 0.8 * smoothstep(0, 0.12, -dy));
    } else {
      c = ramp([hex('#d4e4e8'), hex('#9cc8e8'), hex('#5c9ce0'), hex('#3470c8'), hex('#1c4ca4')], Math.pow(clamp(dy), 0.75));
      const u = dx / (dy + 0.35) * 0.16 + 0.5, v = dz / (dy + 0.35) * 0.16 + 0.5, wisp = fbm(u, v, 5, 9, 5, 700), under = fbm(u + 0.02, v + 0.02, 5, 9, 5, 700);
      const cover = smoothstep(0.5, 0.68, wisp) * smoothstep(0, 0.14, dy) * 0.85;
      c = mix(c, mix(cloud, shade, clamp((under - wisp) * 7 + 0.35)), cover);
      // A vapour trail that somebody drew with a ruler, twice.
      for (const off of [0, 0.035]) c = mix(c, cloud, 0.6 * smoothstep(0.011, 0.003, Math.abs(u * 0.8 - v * 0.35 - 0.31 - off + 0.01 * noise(u, v, 9, 9, 3))) * smoothstep(0.1, 0.3, dy));
    }
    const border = x === 0 || y === 0 || x === size - 1 || y === size - 1 ? 0.86 : 1;
    sheet.set((face % 3) * size + x, Math.floor(face / 3) * size + y, mul(c, exposure[face]! * border));
  }
  return sheet.crush(0.95).bytes();
}

// ---------------------------------------------------------------- the sun's faces
export const FACES = ['serious', 'asleep', 'suspicious', 'alarmed', 'screaming', 'delighted'] as const;
export type SunFace = (typeof FACES)[number];
/** Pixels per face, three to a row. */
export const FACE = 64;
export function paintSun(): Bytes {
  const p = new Picture(FACE * 3, FACE * 2), dark = hex('#4c1c04'), skin = hex('#f8b424'), white = hex('#fff4dc');
  p.fill((u, v) => mul(ramp([hex('#e88c10'), hex('#fcc42c'), hex('#ffe070')], fbm(u, v, 12, 8, 4, 800)), 1));
  FACES.forEach((face, i) => {
    const ox = (i % 3) * FACE, oy = Math.floor(i / 3) * FACE, at = (x: number, y: number): [number, number] => [ox + x, oy + y];
    // Pores, cheeks, sweat: it is a photograph of somebody.
    const random = seeded(810);
    for (let k = 0; k < 40; k++) p.spot(...at(8 + random() * 48, 8 + random() * 48), 0.9, 0.9, hex('#c4740c'), 0.6, 0.3);
    p.spot(...at(14, 24), 7, 6, hex('#f06828'), 0.55, 0.9).spot(...at(50, 24), 7, 6, hex('#f06828'), 0.55, 0.9);
    const socket = (x: number, y: number, rx: number, ry: number): void => { p.spot(...at(x, y), rx * 1.35, ry * 1.4, hex('#b8640c'), 0.8, 0.5).spot(...at(x, y), rx, ry, white, 1, 0.12); };
    const brow = (x0: number, y0: number, x1: number, y1: number): void => { p.line(...at(x0, y0), ...at(x1, y1), 3.2, dark); };
    const lid = (x: number, y: number, rx: number): void => { p.spot(...at(x, y), rx * 1.2, 5, skin, 1, 0.2).line(...at(x - rx, y - 2.5), ...at(x + rx, y - 2.5), 1.6, dark); };
    if (face === 'serious') { socket(21, 38, 7, 4.5); socket(43, 38, 7, 4.5); lid(21, 43, 7); lid(43, 43, 7); brow(13, 47, 28, 46); brow(36, 46, 51, 47); p.line(...at(22, 17), ...at(42, 17), 2.2, dark); }
    if (face === 'asleep') { for (const x of [21, 43]) { p.spot(...at(x, 38), 8, 6, hex('#e09c1c'), 1, 0.3).line(...at(x - 7, 36), ...at(x + 7, 36), 1.8, dark); } brow(13, 45, 28, 47); brow(36, 47, 51, 45); p.spot(...at(34, 16), 4, 5, hex('#3c0c08'), 1, 0.2).spot(...at(40, 10), 2.4, 4, hex('#9cd4f4'), 0.9, 0.2); }
    if (face === 'suspicious') { socket(21, 37, 8, 3); socket(43, 39, 7, 5.5); lid(21, 41, 8); brow(12, 46, 28, 41); brow(36, 48, 51, 53); p.line(...at(20, 15), ...at(33, 17), 2.2, dark).line(...at(33, 17), ...at(43, 21), 2.2, dark); }
    if (face === 'alarmed') { socket(20, 38, 8, 9); socket(44, 38, 8, 9); brow(11, 54, 26, 56); brow(38, 56, 53, 54); p.spot(...at(32, 15), 6, 5, hex('#3c0c08'), 1, 0.15); }
    if (face === 'screaming') { socket(17, 41, 10, 12); socket(47, 41, 10, 12); brow(8, 58, 24, 60); brow(40, 60, 56, 58); p.spot(...at(32, 15), 17, 12, hex('#3c0c08'), 1, 0.08).rect(ox + 20, oy + 21, 24, 4, white).spot(...at(32, 8), 9, 5, hex('#e4485c'), 1, 0.2); }
    if (face === 'delighted') {
      socket(19, 40, 9, 9); socket(45, 40, 9, 9); brow(9, 53, 27, 57); brow(37, 57, 55, 53);
      for (let k = 0; k <= 44; k++) { const x = 10 + k, y = 21 - 11 * Math.sin((k / 44) * Math.PI); p.line(...at(x, y), ...at(x, 24 - 3 * Math.sin((k / 44) * Math.PI)), 1.4, k % 5 === 0 ? hex('#8c5c1c') : white); }
      p.line(...at(9, 24), ...at(32, 21), 1.8, dark).line(...at(32, 21), ...at(55, 24), 1.8, dark);
    }
  });
  return p.crush(0.9).bytes();
}

// ---------------------------------------------------------------- clouds
export function paintClouds(): Bytes {
  const w = 256, h = 64, p = new Picture(w, h), alpha = new Uint8Array(w * h), random = seeded(900);
  const puffs: (readonly [number, number, number])[][] = [0, 1, 2].map(k => Array.from({ length: 8 + k * 2 }, (_, i, ) => { const t = i / (7 + k * 2); return [9 + t * 46, 17 + Math.sin(t * Math.PI) * (12 + k * 4) * random() + 4, 7 + Math.sin(t * Math.PI) * 9 * (0.5 + random() * 0.6)] as const; }));
  // The fourth is a moustache.
  puffs.push(Array.from({ length: 22 }, (_, i) => { const t = (i / 21) * 2 - 1, a = Math.abs(t); return [32 + t * 25, 26 + 15 * a * a - 9 * Math.exp(-a * a * 20) * -1 - 9 * a, 8.5 - 6 * a * a] as const; }));
  puffs.forEach((list, k) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < 64; x++) {
      let d = 9, light = 0;
      for (const [cx, cy, r] of list) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, e = Math.sqrt(dx * dx + dy * dy) / r; if (e < d) { d = e; light = (y - cy) / r; } }
      d += (noise(x / 64, y / 64, 12, 12, 901) - 0.5) * 0.28;
      if (k < 3 && y < 13) d += (13 - y) * 0.12;
      if (d > 1.12) continue;
      alpha[y * w + k * 64 + x] = 255;
      // Cut out with scissors: there is a white edge left on.
      p.set(k * 64 + x, y, d > 0.98 ? hex('#ffffff') : ramp([hex('#8ca0bc'), hex('#c4d0dc'), hex('#f0f0ec'), hex('#fffcf0')], 0.45 + light * 0.4 + 0.35 * (fbm(x / 64, y / 64, 6, 6, 4, 902) - 0.5) * 2));
    }
  });
  return masked(p, alpha);
}

// ---------------------------------------------------------------- water
export function paintWater(): Bytes {
  const p = new Picture(64, 64).fill((u, v) => {
    const c = cells(u + 0.08 * fbm(u, v, 4, 4, 2, 1), v, 5, 950), line = smoothstep(0.2, 0.02, c.border);
    return mix(mix(hex('#6c747c'), hex('#8c949c'), fbm(u, v, 4, 4, 3, 951)), hex('#ffffff'), line * 0.85);
  });
  return p.crush(0.8).bytes();
}


// ---------------------------------------------------------------- dust, stars, drops
/** Rows of the sprite sheet, four frames each. The last is not on it: rings are drawn by the shader (particles.ts). */
export const CARD = { puff: 0, star: 1, drop: 2, spark: 3, pow: 4, ring: 5 } as const;
export const SHEET_ROWS = CARD.ring;
const S = 32;
export function paintSheet(): Bytes {
  const w = S * 4, h = S * SHEET_ROWS, p = new Picture(w, h).fill(() => [1, 1, 1]), alpha = new Uint8Array(w * h), random = seeded(1200), c = S / 2;
  const put = (row: number, frame: number, f: (x: number, y: number) => readonly [number, number, number] | null): void => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = f(x + 0.5 - c, y + 0.5 - c); if (v) { p.set(frame * S + x, row * S + y, v); alpha[(row * S + y) * w + frame * S + x] = 255; } }
  };
  for (let k = 0; k < 4; k++) {
    // Puff: a cauliflower that gets holes in it.
    const lumps = Array.from({ length: 7 }, (_, i) => [Math.cos(i * 0.9 + k) * (3 + k * 1.9), Math.sin(i * 0.9 + k) * (3 + k * 1.5), 6.5 - k * 0.5 + random() * 2] as const);
    put(CARD.puff, k, (x, y) => {
      const e = Math.min(...lumps.map(([a, b, r]) => Math.hypot(x - a, y - b) / r)), hole = noise(x / S + 0.5, y / S + 0.5, 7, 7, 1201 + k);
      return e < 1 && hole > k * 0.17 - 0.05 ? ramp([hex('#a8a098'), hex('#e0dcd4'), hex('#ffffff')], 0.45 + y / 22 - (e > 0.82 ? 0.4 : 0) + (hole - 0.5) * 0.5) : null;
    });
    // Star: five fat points, turning.
    put(CARD.star, k, (x, y) => {
      const a = Math.atan2(y, x) + k * 0.314, r = Math.hypot(x, y), m = Math.abs((((a / (Math.PI * 2)) * 5 + 50) % 1) - 0.5) * 2, edge = 6.2 + 8.6 * m ** 1.4;
      return r < edge ? (r > edge - 2 ? hex('#7c3c04') : mix(hex('#ffb40c'), hex('#fff8b0'), Math.max(0, Math.min(1, 0.4 + (y - x) / 20)))) : null;
    });
    put(CARD.drop, k, (x, y) => { const r = 8 - k * 1.6, q = Math.hypot(x, y > 0 ? y * (0.62 + k * 0.1) : y); return q < r ? (q > r - 1.8 ? hex('#c4ecf4') : x < -1 && y > 0 ? hex('#ffffff') : hex('#5cb4cc')) : null; });
    put(CARD.spark, k, (x, y) => { const l = 14 - k * 3.4, a = Math.abs(x), b = Math.abs(y); return a * b * 1.1 + Math.max(a, b) * 0.8 < l * 0.8 && Math.max(a, b) < l ? (Math.max(a, b) < 3.5 ? hex('#ffffff') : hex('#ffeca0')) : null; });
    // Pow: what a comic draws where a fist arrives, without the word. Full, then hollow, then only its points.
    put(CARD.pow, k, (x, y) => {
      const turn = ((Math.atan2(y, x) + k * 0.4) / (Math.PI * 2)) * 9 + 50, m = Math.abs((turn % 1) - 0.5) * 2, long = 1 - 0.35 * ((Math.floor(turn) * 5) % 3) / 2, r = Math.hypot(x, y), edge = 5.5 + 10.5 * m ** 1.6 * long;
      return r >= edge || r < [0, 4.5, 8.5, 11][k]! ? null : r > edge - 1.7 ? hex('#d02810') : r > edge * 0.62 ? hex('#ffc410') : hex('#ffffff');
    });
  }
  return masked(p, alpha);
}

