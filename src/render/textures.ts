/**
 * The 44 paintings. Each is meant to be a bad photograph of the thing, saved badly, tiled badly, with one detail in it that
 * should not be there or is the wrong size. y runs UP the picture (as v does), so drips go towards smaller y.
 */
import type { MaterialId } from '../contracts.ts';
import { clamp, seeded, smoothstep, TAU } from '../math.ts';
import { cells, fbm, hex, mix, mul, noise, Picture, ramp, type RGB } from './paint.ts';

const palettes = new WeakMap<TemplateStringsArray, RGB[]>();
/** A palette. A template tag, so that each place in the code parses its colours once however many pixels ask. */
function pal(source: TemplateStringsArray): RGB[] {
  let colors = palettes.get(source);
  if (!colors) palettes.set(source, colors = source[0]!.split(' ').map(hex));
  return colors;
}

/** Many short brush strokes: grass, straw, fur, bristles. */
function strokes(p: Picture, count: number, length: number, width: number, colors: readonly RGB[], angle: number, spread: number, alpha: number, seed: number): Picture {
  const random = seeded(seed);
  for (let i = 0; i < count; i++) {
    const x = random() * p.w, y = random() * p.h, a = angle + (random() - 0.5) * spread, l = length * (0.5 + random());
    p.line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, width, colors[Math.floor(random() * colors.length)]!, alpha);
  }
  return p;
}
/** Rows of blocks with a joint between them. f gets the block's own coordinates 0..1, its random number, and row/column. */
function blocks(p: Picture, cols: number, rows: number, shift: number, joint: number, mortar: (u: number, v: number) => RGB, f: (bu: number, bv: number, id: number, row: number, col: number, u: number, v: number) => RGB): Picture {
  return p.fill((u, v) => {
    const row = Math.floor(v * rows), x = u * cols + (row % 2) * shift, col = ((Math.floor(x) % cols) + cols) % cols;
    const bu = x - Math.floor(x), bv = v * rows - row;
    const ju = joint / (p.w / cols), jv = joint / (p.h / rows);
    if (bu < ju || bu > 1 - ju || bv < jv || bv > 1 - jv) return mortar(u, v);
    return f(bu, bv, noise((col + 0.5) / cols, (row + 0.5) / rows, cols, rows, 5 + cols), row, col, u, v);
  });
}
/** Lit from the top left, as every button in 1999 was. */
const bevel = (bu: number, bv: number, w = 0.12): number => 1 + 0.35 * (smoothstep(1 - w, 1, bv) + smoothstep(w, 0, bu)) - 0.4 * (smoothstep(w, 0, bv) + smoothstep(1 - w, 1, bu));

function eye(p: Picture, x: number, y: number, r: number, look: number, lid: RGB): Picture {
  return p.spot(x, y, r * 1.5, r * 1.15, mul(lid, 0.55), 0.9, 0.4).spot(x, y, r * 1.25, r * 0.85, hex('#e8e0c8'), 1, 0.15)
    .spot(x + look * r * 0.5, y, r * 0.55, r * 0.6, hex('#5a4020'), 1, 0.2).spot(x + look * r * 0.5, y, r * 0.28, r * 0.32, hex('#080808'), 1, 0.2)
    .spot(x + look * r * 0.5 - r * 0.2, y + r * 0.25, r * 0.16, r * 0.16, hex('#ffffff'), 1, 0.4);
}

function turf(base: RGB[], blades: RGB[], seed: number): Picture {
  const p = new Picture(128, 128).fill((u, v) => mix(ramp(base, fbm(u, v, 4, 4, 4, seed)), hex('#2a2410'), 0.45 * smoothstep(0.62, 0.8, fbm(u, v, 6, 6, 3, seed + 40))));
  strokes(p, 520, 7, 1.2, blades, Math.PI / 2, 1.5, 0.75, seed + 1);
  return strokes(p, 130, 11, 1, pal`#d8dc78 #101c08`, Math.PI / 2, 1.1, 0.5, seed + 2);
}

const brickwork = (tones: RGB[], mortar: RGB, soot: number, seed: number): Picture => {
  const p = blocks(new Picture(128, 128), 4, 8, 0.5, 1.6, (u, v) => mul(mortar, 0.7 + 0.5 * noise(u, v, 32, 32, seed)), (bu, bv, id, row, col, u, v) =>
    mul(ramp(tones, id * 0.75 + 0.35 * fbm(u, v, 16, 24, 3, seed + 1)), bevel(bu, bv) * (0.75 + 0.45 * fbm(u, v, 8, 8, 4, seed + 2)) * (row === 5 && col === 2 ? 0.55 : 1)));
  return p.change((c, u, v) => mix(c, hex('#14100c'), soot * smoothstep(0.45, 0.75, fbm(u, v, 3, 2, 4, seed + 3))));
};
const dev = (base: string, line: string, dark: string): Picture => {
  const p = new Picture(128, 128).fill((u, v, x, y) => {
    const minor = x % 16 === 0 || y % 16 === 0, major = x % 64 < 2 || y % 64 < 2;
    const quarter = (x >> 6) + (y >> 6) === 1 ? 0.9 : 1;
    return mul(major ? hex(line) : minor ? mix(hex(base), hex(line), 0.45) : hex(base), quarter * (0.95 + 0.1 * noise(u, v, 24, 24, 3)));
  });
  // A ruler and a crosshair: measured, to no purpose.
  for (let i = 0; i < 16; i++) p.rect(4, i * 4 + 2, i % 4 === 0 ? 10 : 5, 1, hex(dark), 0.85);
  p.rect(88, 95, 17, 2, hex(dark)).rect(95.5, 88, 2, 17, hex(dark));
  return p.fill((u, v, x, y) => { const d = Math.abs(Math.hypot(x - 96, y - 96) - 12); return d < 0.9 ? hex(dark) : p.get(x, y); });
};
const slab = (tones: RGB[], stain: RGB, seed: number): Picture => {
  const random = seeded(seed);
  const p = new Picture(128, 128).fill((u, v) => ramp(tones, 0.55 * fbm(u, v, 3, 3, 5, seed) + 0.45 * noise(u, v, 64, 64, seed + 1)));
  p.fill((u, v, x, y) => mul(p.get(x, y), 1 - 0.3 * smoothstep(1.5, 0, Math.abs(y - 64)) - 0.3 * smoothstep(1.5, 0, Math.abs(x - 2)) + 0.12 * smoothstep(3, 1, Math.abs(y - 66.5))));
  for (const [x, y] of [[20, 20], [108, 20], [20, 100], [108, 100]] as const) p.spot(x, y, 4, 4, hex('#1c1a18'), 0.9, 0.5).spot(x, y + 1.5, 4.5, 3, hex('#d8d4c8'), 0.25, 0.8);
  for (let i = 0; i < 9; i++) { const x = random() * 128, y = 63 + random() * 60; for (let k = 0; k < 34 + random() * 30; k++) p.spot(x + Math.sin(k * 0.2) * 1.2, y - k, 1.6 + k * 0.03, 1.5, stain, 0.11, 0.8); }
  p.wander(70, 128, -1.9, 95, 1.3, 1.1, hex('#181614'), 0.8, random);
  return p;
};
const tiled = (n: number, tone: (id: number, row: number, col: number, u: number, v: number) => RGB, grout: RGB, seed: number): Picture => {
  const p = blocks(new Picture(128, 128), n, n, 0, 1.3, (u, v) => mix(grout, hex('#2c2210'), noise(u, v, 20, 20, seed)), (bu, bv, id, row, col, u, v) => {
    const glare = smoothstep(0.16, 0.04, Math.abs(bu + bv - 1.35 + 0.05 * Math.sin(bu * 9)));
    return mix(mul(tone(id, row, col, u, v), bevel(bu, bv, 0.07) * (0.9 + 0.16 * fbm(u, v, 6, 6, 3, seed + 1))), hex('#ffffff'), glare * 0.3);
  });
  return p.change((c, u, v) => mix(c, hex('#5a4818'), 0.42 * smoothstep(0.55, 0.85, fbm(u, v, 3, 3, 4, seed + 2))));
};
/** Something that used to be, or still is, alive. */
const meat = (tones: RGB[], lumps: number, wet: number, seed: number): Picture => {
  const height = (u: number, v: number): number => { const c = cells(u + 0.03 * noise(u, v, 8, 8, seed), v, lumps, seed); return clamp(1.15 - c.near * 1.15) * 0.7 + 0.5 * fbm(u, v, 5, 5, 3, seed + 3); };
  return new Picture(128, 128).fill((u, v) => {
    const h = height(u, v), e = 1 / 96, light = (height(u - e, v + e) - height(u + e, v - e)) * 2.6;
    const c = mul(ramp(tones, h), clamp(1 - light, 0.45, 1.5));
    return mix(c, hex('#fff4ee'), wet * smoothstep(0.4, 0.75, -light) * smoothstep(0.35, 0.6, h));
  });
};

export const PAINTINGS: Record<MaterialId, () => Picture> = {
  grass() {
    const p = turf(pal`#2c4414 #4e7420 #7c9a30 #a4b048`, pal`#8cc03c #5c9024 #38601c #b4d054 #6ca430`, 11);
    // One dandelion the size of a dinner plate.
    const random = seeded(3);
    for (let i = 0; i < 46; i++) { const a = random() * TAU, r = 3 + random() * 7; p.line(91, 40, 91 + Math.cos(a) * r, 40 + Math.sin(a) * r, 1.8, random() < 0.5 ? hex('#ffd81c') : hex('#e89c08')); }
    return p.spot(91, 40, 3, 3, hex('#a86404')).flash(0.42).crush(0.42).seam(0.16);
  },
  grassDark() {
    const p = turf(pal`#0c2018 #183c24 #285430 #3c6c34`, pal`#2c6c34 #184828 #4c8c44 #0c2c1c`, 23), random = seeded(8);
    for (let i = 0; i < 7; i++) {
      const x = random() * 128, y = random() * 128, s = 5 + random() * 4, a0 = random() * TAU, n = i === 3 ? 5 : 3;
      for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU; p.spot(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.85, s * 0.75, hex('#3c8848'), 0.95, 0.25).spot(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.45, s * 0.36, hex('#8cc48c'), 0.55, 0.6); }
    }
    return p.flash(0.38).crush(0.4).seam(0.18);
  },
  dirt() {
    const random = seeded(4);
    const p = new Picture(128, 128).fill((u, v) => ramp(pal`#2c1c10 #543820 #7c5834 #a07c50`, fbm(u, v, 5, 5, 5, 4)));
    for (let i = 0; i < 60; i++) { const x = random() * 128, y = random() * 128, r = 1 + random() * random() * 6; p.spot(x + 1, y - 1.4, r * 1.1, r, hex('#180e08'), 0.7, 0.5).spot(x, y, r, r * 0.8, ramp(pal`#6c5840 #a89878 #8c7050`, random()), 1, 0.35, random() * 3).spot(x - r * 0.3, y + r * 0.3, r * 0.4, r * 0.3, hex('#d8c8a8'), 0.7, 0.8); }
    // A worm. Every four metres, the same worm.
    for (let k = 0; k < 40; k++) { const x = 28 + k * 0.95, y = 84 + Math.sin(k * 0.24) * 9; p.spot(x, y - 1.2, 2.8, 2.6, hex('#2c140c'), 0.5, 0.6); }
    for (let k = 0; k < 40; k++) { const x = 28 + k * 0.95, y = 84 + Math.sin(k * 0.24) * 9; p.spot(x, y, 2.5, 2.5, mul(hex('#d88070'), k % 4 === 0 ? 0.78 : k > 20 && k < 26 ? 1.18 : 1), 1, 0.3); }
    return p.flash(0.36).crush(0.45).seam(0.14);
  },
  sand() {
    const p = new Picture(128, 128).fill((u, v) => {
      const wave = Math.sin((v * 9 + 0.55 * fbm(u, v, 3, 3, 3, 6) * 4 + 0.25 * Math.sin(u * TAU)) * TAU);
      return mul(ramp(pal`#a8834c #d8b878 #ecd49c`, 0.55 + 0.28 * wave + 0.25 * (noise(u, v, 48, 48, 9) - 0.5)), 1);
    });
    // Somebody barefoot was here, once per tile. Count the toes.
    const print = (x: number, y: number, rx: number, ry: number, a = 0): void => { p.spot(x + 1, y + 1.4, rx, ry, hex('#fff0c8'), 0.55, 0.4, a).spot(x, y, rx, ry, hex('#7c5830'), 0.85, 0.35, a); };
    print(60, 44, 7, 9); print(64, 66, 9.5, 12, 0.15); print(57.5, 56, 5, 9);
    for (let k = 0; k < 6; k++) print(54 + k * 4.4, 83 - Math.abs(k - 0.8) * 1.7, 3.3 - k * 0.27, 3.6 - k * 0.3);
    return p.grain(0.1, 5).flash(0.3).crush(0.5).seam(0.1);
  },
  rock() {
    const random = seeded(12);
    const p = new Picture(128, 128).fill((u, v) => {
      const c = cells(u + 0.05 * fbm(u, v, 6, 6, 2, 2), v + 0.05 * fbm(u, v, 6, 6, 2, 3), 5, 12);
      return mul(ramp(pal`#3c3a3c #6c6864 #94908a #b8b0a4`, 0.35 * c.id + 0.65 * fbm(u, v, 6, 6, 5, 13)), 0.42 + 0.68 * smoothstep(0, 0.14, c.border));
    });
    for (let i = 0; i < 9; i++) p.spot(random() * 128, random() * 128, 3 + random() * 7, 3 + random() * 5, random() < 0.6 ? hex('#a8b478') : hex('#c89c40'), 0.5, 0.9, random() * 3);
    return p.wander(10, 100, -0.6, 90, 1.4, 1.3, hex('#141214'), 0.9, random).flash(0.34).crush(0.42).seam(0.16);
  },
  cliff() {
    const random = seeded(31);
    const p = new Picture(128, 128).fill((u, v) => {
      const bend = v + 0.07 * fbm(u, v, 3, 3, 3, 31), layer = Math.floor(bend * 9), in_ = bend * 9 - layer;
      const c = ramp(pal`#5c3c24 #8c6038 #b88850 #d8b47c #94583c`, noise(0.5, (layer + 0.5) / 9, 1, 9, 32) * 0.8 + 0.35 * (fbm(u, v, 14, 5, 4, 33) - 0.4));
      return mul(c, (0.55 + 0.5 * smoothstep(0, 0.2, in_)) * (0.78 + 0.42 * fbm(u, v, 24, 4, 3, 34)));
    });
    for (let i = 0; i < 16; i++) { const x = random() * 128, y = random() * 128; p.line(x, y, x + (random() - 0.5) * 6, y - 9 - random() * 20, 1.4, hex('#241408'), 0.55); }
    // A nose, if you look for it.
    p.spot(86, 58, 11, 19, hex('#d8a878'), 0.55, 0.9).spot(80, 42, 4, 3, hex('#2c1408'), 0.75, 0.5).spot(91, 42, 4, 3, hex('#2c1408'), 0.75, 0.5);
    return p.flash(0.3).crush(0.4).seam(0.15);
  },
  snow() {
    const p = new Picture(128, 128).fill((u, v) => ramp(pal`#94acd0 #ccdcf0 #f4f8ff #ffffff`, 0.25 + 0.8 * fbm(u, v, 4, 4, 4, 17)));
    const random = seeded(6);
    for (let i = 0; i < 90; i++) p.spot(random() * 128, random() * 128, 1, 1, random() < 0.6 ? hex('#ffffff') : hex('#7c94c0'), 0.9, 0.2);
    p.spot(38, 78, 8, 6, hex('#f0dc50'), 0.62, 0.7, 0.4).spot(47, 74, 3, 2, hex('#e8cc38'), 0.6, 0.6);
    return p.flash(0.24).crush(0.55).seam(0.1);
  },
  ice() {
    const random = seeded(15);
    const p = new Picture(128, 128).fill((u, v) => ramp(pal`#2c78a8 #64b4d8 #a8e0f0 #e4fcff`, 0.15 + 0.85 * fbm(u + v * 0.5, v, 3, 6, 4, 15)));
    for (let i = 0; i < 7; i++) p.wander(random() * 128, random() * 128, random() * TAU, 60 + random() * 50, 1.6, 0.7, hex('#f4ffff'), 0.85, random);
    for (let i = 0; i < 26; i++) { const x = random() * 128, y = random() * 128, r = 1 + random() * 3; p.spot(x, y, r, r, hex('#e8fcff'), 0.6, 0.3).spot(x, y, r * 0.6, r * 0.6, hex('#5ca8cc'), 0.6, 0.4); }
    // Something with fingers got frozen in there.
    for (let k = 0; k < 4; k++) p.line(84 + k * 5, 30, 80 + k * 6.5, 47 - Math.abs(k - 1.5) * 3, 4, hex('#3c6c80'), 0.5);
    return p.spot(91, 26, 11, 9, hex('#3c6c80'), 0.55, 0.5).flash(0.24).crush(0.5).seam(0.12);
  },
  lava() {
    return new Picture(128, 128).fill((u, v) => {
      const c = cells(u + 0.09 * fbm(u, v, 4, 4, 3, 2), v + 0.09 * fbm(u, v, 4, 4, 3, 5), 5, 77);
      const heat = clamp(1 - c.border * 2.6 + 0.4 * (fbm(u, v, 8, 8, 3, 9) - 0.35));
      return ramp(pal`#1c0c10 #5c1408 #d83c04 #ff9c14 #fff08c`, heat);
    }).flash(0.12).crush(0.55);
  },
  brick() {
    const p = brickwork(pal`#8c6c4c #b8946c #d8b890 #a87c58`, hex('#b8b0a0'), 0.35, 41);
    return p.flash(0.36).crush(0.85).seam(0.14);
  },
  brickRed() {
    const p = brickwork(pal`#5c2018 #94382c #b85440 #7c3028`, hex('#8c8478'), 0.6, 51);
    // Behind the missing brick.
    return eye(eye(p, 71, 88, 4.5, 0.9, hex('#3c2018')), 86, 87.5, 3.6, -0.7, hex('#3c2018')).flash(0.34).crush(0.7).seam(0.14);
  },
  plaster() {
    const random = seeded(61);
    const p = new Picture(128, 128).fill((u, v) => ramp(pal`#a89c84 #d0c8b0 #e8e4d0 #f4f0e4`, 0.2 + 0.8 * fbm(u, v, 5, 5, 5, 61)));
    for (let i = 0; i < 6; i++) { const x = random() * 128, l = 30 + random() * 60; for (let k = 0; k < l; k++) p.spot(x + Math.sin(k * 0.13) * 1.5, 126 - k, 2.4 - (k / l) * 1.5, 1.2, hex('#7c6434'), 0.13, 0.7); }
    p.wander(24, 6, 1.1, 100, 1.2, 1.2, hex('#4c4438'), 0.75, random).wander(60, 70, 0.2, 46, 0.9, 1.2, hex('#4c4438'), 0.7, random);
    // A hair on the scanner.
    return p.wander(84, 30, 2.2, 44, 0.7, 0.9, hex('#181410'), 0.95, random).flash(0.34).crush(0.45).seam(0.13);
  },
  plasterPink() {
    const random = seeded(62);
    const p = new Picture(128, 128).fill((u, v) => mix(ramp(pal`#a85860 #d88888 #f0a89c #fcc4b0`, 0.15 + 0.85 * fbm(u, v, 4, 6, 5, 62)), hex('#6c6448'), 0.6 * smoothstep(0.56, 0.75, fbm(u, v, 2, 2, 4, 66))));
    // Peeled down to the plaster beneath.
    for (let i = 0; i < 5; i++) { const x = random() * 128, y = random() * 128, r = 4 + random() * 7; p.spot(x + 1, y - 1, r * 1.12, r * 0.85, hex('#542c30'), 0.7, 0.2, i).spot(x, y, r, r * 0.75, hex('#d8d0bc'), 1, 0.12, i); }
    return p.grain(0.08, 2).flash(0.36).crush(0.42).seam(0.14);
  },
  planks() {
    const p = new Picture(128, 128).fill((u, v) => {
      const b = Math.floor(u * 4), bu = u * 4 - b, k = noise((b + 0.5) / 4, 0.5, 4, 1, 71);
      const ring = Math.sin((bu * 3 + 5 * fbm(u, v, 8, 2, 3, 72 + b)) * 7);
      const c = mul(ramp(pal`#5c3818 #8c5c2c #b88448 #d0a468`, 0.45 + 0.22 * ring + (k - 0.5) * 0.6), bu < 0.05 || bu > 0.96 ? 0.32 : 1);
      return mul(c, 0.86 + 0.3 * noise(u, v, 64, 6, 73));
    });
    for (let b = 0; b < 4; b++) for (const y of [7, 120]) p.spot(b * 32 + 16, y, 2.2, 2.2, hex('#20140c')).spot(b * 32 + 15.4, y + 0.7, 1, 1, hex('#d8d0c0'), 0.9);
    // Two knots and a split. It has seen you.
    for (const x of [71, 89]) { p.spot(x, 72, 6.5, 8, hex('#6c4018'), 0.9, 0.5).spot(x, 72, 4, 5.4, hex('#341808'), 1, 0.4).spot(x, 72, 1.6, 2.2, hex('#0c0604')); }
    for (let k = 0; k < 24; k++) p.spot(68 + k, 46 + Math.sin(k * 0.27) * -3.4, 1.6, 1.5, hex('#1c0c04'), 0.9, 0.4);
    return p.flash(0.3).crush(0.45).seam(0.12);
  },
  log() {
    return new Picture(128, 128).fill((u, v) => {
      const r = Math.floor(v * 4), t = v * 4 - r, round = Math.sqrt(clamp(1 - (t * 2 - 1) ** 2));
      const c = ramp(pal`#3c2410 #6c4420 #946434 #b88850`, 0.2 + 0.65 * fbm(u, v, 5, 28, 4, 80 + r) + 0.12 * Math.sin(u * TAU * 3 + r * 2));
      return mul(c, 0.12 + 1.1 * round * (0.75 + 0.35 * t));
    }).spot(30, 48, 7, 5, hex('#3c200c'), 0.9, 0.3).spot(30, 48, 4, 3, hex('#b88448'), 0.9, 0.4).spot(30, 48, 1.5, 1.2, hex('#1c0c04')).flash(0.26).crush(0.45).seam(0.12);
  },
  roof() {
    const p = new Picture(128, 128).fill((u, v) => {
      const rows = 6, row = Math.floor(v * rows), x = u * 6 + (row % 2) * 0.5, col = ((Math.floor(x) % 6) + 6) % 6, bu = x - Math.floor(x), bv = v * rows - row;
      const id = noise((col + 0.5) / 6, (row + 0.5) / 6, 6, 6, 91), lip = 0.34 * Math.sqrt(clamp(1 - (bu * 2 - 1) ** 2));
      const shade = bv < 0.4 - lip ? 0.32 : bv < 0.52 - lip ? 1.25 : 1.05 - 0.45 * bv;
      return mul(ramp(pal`#8c2c1c #b84c2c #d87444 #a03c30`, id * 0.8 + 0.3 * fbm(u, v, 20, 20, 3, 92)), shade);
    });
    const random = seeded(9);
    for (let i = 0; i < 12; i++) p.spot(random() * 128, random() * 128, 2 + random() * 5, 2 + random() * 3, hex('#6c8c3c'), 0.6, 0.8);
    return p.flash(0.3).crush(0.45).seam(0.12);
  },
  thatch() {
    const p = new Picture(128, 128).fill((u, v) => mul(ramp(pal`#5c4418 #94742c #c8a44c`, fbm(u, v, 30, 3, 3, 95)), 0.6 + 0.5 * ((v * 3) % 1)));
    strokes(p, 620, 20, 1.2, pal`#e8cc70 #b89038 #7c5c20 #f4e09c #543c14`, Math.PI / 2, 0.5, 0.7, 96);
    // It has not been cut.
    return strokes(p, 40, 26, 1, pal`#fff0b8 #2c1c08`, Math.PI / 2, 1.6, 0.8, 97).flash(0.3).crush(0.45).seam(0.12);
  },
  concrete: () => slab(pal`#6c6c68 #94938c #b4b2a8 #c8c6bc`, hex('#5c4c34'), 101).flash(0.32).crush(0.45).seam(0.15),
  concreteDark: () => slab(pal`#28282c #403f42 #58565a #6c6a6c`, hex('#0c0c10'), 111).flash(0.36).crush(0.45).seam(0.15),
  devOrange: () => dev('#f07818', '#ffd8a0', '#5c2400'),
  devGrey: () => dev('#7c7c80', '#c4c4c8', '#28282c'),
  metal() {
    const p = new Picture(128, 128).fill((u, v) => mul(ramp(pal`#3c444c #7c868e #b4bec4 #dce4e8`, 0.2 + 0.5 * noise(u, v, 2, 90, 121) + 0.35 * Math.sin(u * TAU + 1) ** 2), x64(u) * x64(v)));
    for (const x of [6, 58, 70, 122]) for (const y of [6, 58, 70, 122]) p.spot(x + 0.8, y - 1, 3.2, 3.2, hex('#181c20'), 0.8, 0.5).spot(x, y, 2.6, 2.6, hex('#8c969c'), 1, 0.2).spot(x - 0.7, y + 0.8, 1.1, 1.1, hex('#ffffff'));
    const random = seeded(5);
    for (let i = 0; i < 9; i++) { const x = random() * 128, y = random() * 128, a = random() * 3; p.line(x, y, x + Math.cos(a) * 24, y + Math.sin(a) * 24, 0.8, hex('#f0f8fc'), 0.5); }
    // The photographer, reflected.
    return p.spot(33, 34, 7, 7, hex('#2c343c'), 0.38, 0.6).spot(33, 20, 11, 12, hex('#2c343c'), 0.38, 0.6).spot(37, 35, 2.4, 2.4, hex('#ffffff'), 0.9, 0.9).flash(0.2).crush(0.5).seam(0.1);
  },
  rust() {
    const random = seeded(14);
    const p = new Picture(128, 128).fill((u, v) => {
      const r = fbm(u, v, 4, 4, 5, 131);
      return r < 0.42 ? mul(hex('#5c7078'), 0.7 + 0.7 * noise(u, v, 3, 40, 132)) : ramp(pal`#3c1c10 #7c3414 #b85c1c #d88c3c`, smoothstep(0.42, 0.75, r) * 0.7 + 0.35 * noise(u, v, 40, 40, 133));
    });
    for (let i = 0; i < 12; i++) { const x = random() * 128, y = random() * 128; for (let k = 0; k < 40; k++) p.spot(x, y - k, 1.5, 1.2, hex('#6c2c0c'), 0.18, 0.7); }
    return p.flash(0.32).crush(0.42).seam(0.14);
  },
  hazard() {
    const p = new Picture(64, 64).fill((u, v) => mul(((u + v) * 2) % 1 < 0.5 ? hex('#f4c404') : hex('#181410'), 0.78 + 0.35 * fbm(u, v, 5, 5, 4, 141)));
    const random = seeded(7);
    for (let i = 0; i < 26; i++) { const x = random() * 64, y = random() * 64, a = random() * TAU; p.line(x, y, x + Math.cos(a) * 7, y + Math.sin(a) * 7, 1 + random(), hex('#8c8478'), 0.7); }
    return p.flash(0.2).crush(0.6);
  },
  tiles: () => {
    const p = tiled(4, (id, row, col) => (row === 1 && col === 2 ? hex('#d8b454') : ramp(pal`#c4d0c8 #e4ece4 #f4f8f0`, id)), hex('#5c5848'), 151), random = seeded(3);
    p.wander(10, 74, 0.5, 30, 1, 1.5, hex('#2c2c28'), 0.9, random).wander(20, 82, 1.9, 18, 1, 1.5, hex('#2c2c28'), 0.9, random);
    // Plughole hair.
    for (let i = 0; i < 4; i++) p.wander(96, 14, random() * TAU, 26, 0.7, 1.1, hex('#201810'), 0.85, random);
    return p.flash(0.32).crush(0.5).seam(0.1);
  },
  tilesDark: () => tiled(4, (_id, row, col, u, v) => mul((row + col) % 2 ? hex('#1c4c44') : hex('#14181c'), 0.8 + 0.6 * fbm(u, v, 9, 9, 3, 161)), hex('#747060'), 162).flash(0.36).crush(0.5).seam(0.12),
  carpet() {
    // Out of a bowling alley that burned down.
    const random = seeded(171), neon = pal`#ff3c8c #28e4d8 #ffd024 #7cff3c #ff7c1c #a45cff`;
    const p = new Picture(128, 128).fill((u, v) => mul(hex('#241448'), 0.7 + 0.7 * noise(u, v, 64, 64, 171)));
    for (let i = 0; i < 9; i++) {
      const c = neon[i % 6]!, x = random() * 128, y = random() * 128, a = random() * TAU;
      if (i % 3 === 0) for (let k = 0; k < 40; k++) p.spot(x + Math.cos(a) * k + Math.cos(a + 1.57) * Math.sin(k * 0.45) * 5, y + Math.sin(a) * k + Math.sin(a + 1.57) * Math.sin(k * 0.45) * 5, 1.8, 1.8, c, 1, 0.2);
      else if (i % 3 === 1) for (let k = 0; k < 3; k++) { const q = a + (k * TAU) / 3, r = a + ((k + 1) * TAU) / 3; p.line(x + Math.cos(q) * 11, y + Math.sin(q) * 11, x + Math.cos(r) * 11, y + Math.sin(r) * 11, 2.4, c); }
      else p.spot(x, y, 8, 8, c, 1, 0.1).spot(x, y, 5, 5, hex('#241448'), 1, 0.15).spot(x + 2, y + 2, 2.4, 2.4, neon[(i + 2) % 6]!);
    }
    for (let i = 0; i < 40; i++) p.spot(random() * 128, random() * 128, 1.3, 1.3, neon[i % 6]!, 0.9, 0.2);
    p.spot(44, 90, 15, 11, hex('#18100c'), 0.65, 0.5, 0.5);
    return p.change((c, _u, _v, x, y) => mul(c, (x + y) % 2 ? 0.86 : 1.08)).flash(0.26).crush(0.6).seam(0.16);
  },
  marble() {
    const random = seeded(181);
    const p = new Picture(128, 128).fill((u, v) => {
      const w = Math.abs(Math.sin((u + v + 1.3 * fbm(u, v, 3, 3, 5, 181)) * TAU));
      return ramp(pal`#5c5c68 #b4b0b4 #e8e4e0 #fcf8f4`, smoothstep(0, 0.55, w) * 0.85 + 0.2 * fbm(u, v, 9, 9, 3, 182));
    });
    for (let i = 0; i < 6; i++) p.wander(random() * 128, random() * 128, 0.7 + random(), 80, 1.5, 0.8, i % 2 ? hex('#8c3c44') : hex('#3c3c4c'), 0.55, random);
    return p.flash(0.26).crush(0.5).seam(0.12);
  },
  gold: () => new Picture(64, 64).fill((u, v) => ramp(pal`#5c3404 #b87808 #f4bc1c #fff09c #d89408 #fffce0`, clamp(0.5 + 0.32 * Math.sin((u + 0.35 * fbm(u, v, 3, 3, 3, 191)) * TAU * 2) + 0.4 * (fbm(u, v, 5, 5, 4, 192) - 0.5) * 2))).flash(0.2).crush(0.5),
  glass() {
    const p = new Picture(64, 64).fill((u, v) => { const d = (u + v) % 1; return ramp(pal`#6ca8b0 #a4d4d8 #f0ffff`, (d > 0.3 && d < 0.42) || (d > 0.47 && d < 0.5) ? 0.95 : 0.2 + 0.3 * fbm(u, v, 3, 3, 3, 201)); });
    // Fingerprint.
    for (let r = 2; r < 9; r += 2) p.fill((_u, _v, x, y) => (Math.abs(Math.hypot((x - 44) * 1.35, y - 20) - r) < 0.6 ? mix(p.get(x, y), hex('#e8f8f8'), 0.7) : p.get(x, y)));
    return p.rect(0, 0, 64, 2, hex('#4c6064')).rect(0, 0, 2, 64, hex('#4c6064')).crush(0.7);
  },
  bark() {
    const p = new Picture(128, 128).fill((u, v) => {
      const c = cells(u + 0.06 * fbm(u, v, 5, 3, 3, 3), v, 9, 211, 0.34);
      return mul(ramp(pal`#2c1c10 #54381c #7c5830 #a48050`, 0.75 * fbm(u, v, 18, 4, 4, 212) + 0.3 * c.id), 0.25 + 0.95 * smoothstep(0, 0.3, c.border));
    });
    return eye(p, 60, 78, 6.5, 0.2, hex('#5c4020')).flash(0.3).crush(0.5).seam(0.12);
  },
  leaves() {
    const random = seeded(221), p = new Picture(128, 128).fill((u, v) => mul(hex('#0c2010'), 0.6 + 0.8 * noise(u, v, 12, 12, 221)));
    for (let i = 0; i < 230; i++) {
      const x = random() * 128, y = random() * 128, a = random() * TAU, s = 4 + random() * 5, c = ramp(pal`#184c1c #2c7c28 #58a834 #94cc48`, (i / 230) * 0.75 + random() * 0.3);
      p.spot(x + 1, y - 1.5, s, s * 0.48, hex('#081408'), 0.6, 0.5, a).spot(x, y, s, s * 0.45, c, 1, 0.12, a).line(x - Math.cos(a) * s * 0.8, y - Math.sin(a) * s * 0.8, x + Math.cos(a) * s * 0.8, y + Math.sin(a) * s * 0.8, 0.8, mul(c, 1.5), 0.7);
    }
    return p.spot(40, 56, 4, 4, hex('#d81c1c'), 1, 0.15).spot(38.8, 57.4, 1.3, 1.3, hex('#ffffff')).flash(0.34).crush(0.5).seam(0.14);
  },
  cardboard() {
    const p = new Picture(128, 128).fill((u, v) => mul(ramp(pal`#94683c #b88c58 #cca470`, 0.3 + 0.6 * fbm(u, v, 4, 4, 4, 231)), 0.93 + 0.1 * Math.sin(u * TAU * 32)));
    p.rect(0, 54, 128, 21, hex('#d8c08c'), 0.62).rect(0, 54, 128, 1, hex('#6c4c24'), 0.7).rect(0, 74, 128, 1, hex('#fff0c0'), 0.6);
    // This way up. Or that way.
    for (const x of [20, 40]) { p.rect(x, 92, 4, 20, hex('#3c2410'), 0.85); for (let k = 0; k < 8; k++) p.rect(x + 2 - (8 - k), 109 + k, (8 - k) * 2, 1, hex('#3c2410'), 0.85); }
    return p.spot(94, 26, 14, 10, hex('#5c3814'), 0.4, 0.4).spot(94, 26, 11, 7.5, hex('#b08450'), 0.5, 0.4).flash(0.3).crush(0.45).seam(0.16);
  },
  flesh() {
    const random = seeded(241), p = meat(pal`#7c2c2c #c45c54 #e88c78 #f8b49c`, 5, 0.55, 241);
    for (let i = 0; i < 8; i++) p.wander(random() * 128, random() * 128, random() * TAU, 60, 1.7, 1.1, i % 3 ? hex('#8c2434') : hex('#54407c'), 0.5, random);
    for (let i = 0; i < 90; i++) p.spot(random() * 128, random() * 128, 0.9, 0.9, hex('#8c3830'), 0.7, 0.3);
    // A mole. The mole has a hair.
    p.spot(44, 88, 4, 3.6, hex('#3c1810'), 1, 0.4).spot(43, 89.3, 1.3, 1, hex('#a87868'), 0.9).wander(44, 90, 1.2, 24, 0.8, 0.8, hex('#0c0604'), 1, random);
    // And a navel.
    return p.spot(94, 36, 8, 6, hex('#a84840'), 0.8, 0.6).spot(94, 37, 4, 3, hex('#34080c'), 1, 0.4).flash(0.24).crush(0.6).seam(0.12);
  },
  gum: () => meat(pal`#a42c50 #e45c80 #ff8ca4 #ffc0c8`, 4, 0.95, 251).flash(0.14).crush(0.7).seam(0.1),
  teeth() {
    const random = seeded(261), gums = meat(pal`#8c2440 #d44c68 #f4849c`, 6, 0.8, 262);
    const lean = Array.from({ length: 10 }, () => random());
    return gums.fill((u, v, x, y) => {
      const row = Math.floor(v * 2), n = 5, x5 = u * n, k = Math.floor(x5), id = lean[row * 5 + k]!, bu = (x5 - k - 0.5) * 2, up = row ? 1 - (v * 2 - 1) : v * 2;
      const height = 0.7 + 0.2 * id, t = up / height, wide = (0.78 + 0.2 * id) * Math.pow(clamp(1 - t ** 5), 0.35);
      if (row === 0 && k === 3 && t < 1) return t < 0.55 && Math.abs(bu) < 0.4 ? hex('#1c0408') : gums.get(x, y);
      if (t > 1 || Math.abs(bu + (id - 0.5) * 0.3 * t) > wide) return gums.get(x, y);
      const enamel = ramp(pal`#8c7434 #d8c884 #f0e8c4 #fffcec`, clamp(0.25 + 0.75 * t - 0.45 * Math.abs(bu) + (id - 0.5) * 0.4));
      return mix(row === 1 && k === 1 ? hex('#f4bc2c') : enamel, hex('#ffffff'), 0.8 * smoothstep(0.17, 0.05, Math.abs(bu + 0.35)) * smoothstep(0.3, 0.6, t));
    }).flash(0.16).crush(0.6);
  },
  cheese() {
    const random = seeded(271), p = new Picture(128, 128).fill((u, v) => ramp(pal`#d89c14 #f4c430 #ffdc5c`, 0.2 + 0.7 * fbm(u, v, 4, 4, 4, 271)));
    for (let i = 0; i < 15; i++) { const x = random() * 128, y = random() * 128, r = 3 + random() * random() * 14; p.spot(x - 1, y + 1, r * 1.12, r * 1.05, hex('#fff0a0'), 0.9, 0.15).spot(x, y, r, r * 0.92, hex('#8c5404'), 1, 0.2).spot(x + r * 0.2, y - r * 0.25, r * 0.7, r * 0.6, hex('#c4840c'), 0.9, 0.5); }
    // Sweating.
    for (let i = 0; i < 30; i++) { const x = random() * 128, y = random() * 128; p.spot(x, y, 1.8, 2, hex('#b87c08'), 0.6, 0.4).spot(x - 0.5, y + 0.7, 0.9, 0.9, hex('#ffffff'), 0.95); }
    return p.flash(0.26).crush(0.6).seam(0.1);
  },
  rubber: () => new Picture(64, 64).fill((u, v) => {
    const a = (u + v) * 4, b = (u - v + 1) * 4, d = Math.max(Math.abs((a % 1) - 0.5), Math.abs((b % 1) - 0.5));
    return mul(d < 0.33 ? mix(hex('#4c4c5c'), hex('#8c8ca0'), smoothstep(0.2, 0.33, d) * (a % 1 < 0.5 ? 1 : 0)) : hex('#24242c'), 0.8 + 0.4 * fbm(u, v, 6, 6, 3, 281));
  }).flash(0.2).crush(0.6),
  conveyor: () => new Picture(64, 64).fill((u, v, x) => {
    if (x < 5 || x > 58) return mul(hex('#e0b418'), Math.floor(v * 8) % 2 ? 0.25 : 1);
    const d = (v * 2 - Math.abs(u - 0.5) * 1.2 + 2) % 1;
    return mul(d < 0.32 ? hex('#c8ccc4') : hex('#2c2c30'), 0.7 + 0.5 * fbm(u, v, 9, 9, 3, 291));
  }).crush(0.6),
  screen() {
    const random = seeded(301);
    return new Picture(64, 64).fill((_u, _v, _x, y) => { const g = random() ** 1.6 * (y % 2 ? 0.75 : 1); return [g * 0.82, g * 0.95, g * 1.05]; }).spot(20, 40, 14, 5, hex('#ffffff'), 0.12, 0.9);
  },
  wallpaper() {
    // 1974 would like it back.
    const p = new Picture(128, 128).fill((u, v) => {
      const cu = (u * 2) % 1, cv = (v * 2 + (Math.floor(u * 2) % 2) * 0.5) % 1, x = cu - 0.5, y = cv - 0.5, r = Math.hypot(x, y), a = Math.atan2(y, x);
      const petal = 0.3 + 0.1 * Math.cos(a * 6), band = Math.abs(x) + Math.abs(y);
      if (r < 0.07) return hex('#f4e4b4');
      if (r < 0.13) return hex('#5c2410');
      if (r < petal * 0.72) return hex('#f08c1c');
      if (r < petal) return hex('#a4380c');
      if (r < petal + 0.035) return hex('#f4d890');
      return band > 0.62 ? (band > 0.7 ? hex('#8c8c24') : hex('#4c3c10')) : hex('#c4a43c');
    });
    const random = seeded(311);
    for (let i = 0; i < 3; i++) { const x = 20 + i * 41; for (let k = 0; k < 80; k++) p.spot(x + Math.sin(k * 0.1) * 3, 127 - k, 4 - k * 0.03, 1.6, hex('#5c4414'), 0.1, 0.8); }
    p.rect(63, 0, 1, 128, hex('#3c2c0c'), 0.8).rect(64, 0, 1, 128, hex('#fff0c0'), 0.45);
    return p.wander(64, 128, -1.6, 50, 5, 0.5, hex('#d8ccb0'), 0.95, random).grain(0.06, 3).flash(0.34).crush(0.55).seam(0.14);
  },
  pizza() {
    const random = seeded(321), p = new Picture(128, 128).fill((u, v) => mul(ramp(pal`#a87c48 #c89c64`, fbm(u, v, 5, 5, 3, 321)), 0.95 + 0.07 * Math.sin(u * TAU * 32)));
    p.spot(64, 64, 63, 63, hex('#7c4c1c'), 0.5, 0.1);
    p.fill((u, v, x, y) => {
      const a = Math.atan2(y - 64, x - 64), r = Math.hypot(x - 64, y - 64) / 62 + 0.03 * (fbm(a / TAU + 0.5, 0.5, 9, 1, 2, 322) - 0.5);
      if (r > 1) return p.get(x, y);
      if (r > 0.84) return mul(ramp(pal`#6c3408 #c88030 #ecb868`, 1 - Math.abs(r - 0.91) * 9 + 0.2), 0.8 + 0.4 * noise(u, v, 20, 20, 323));
      if (r > 0.79) return hex('#b8240c');
      const c = fbm(u, v, 7, 7, 4, 324);
      return c > 0.62 ? hex('#d8481c') : ramp(pal`#e89c24 #fcd05c #fff0a8`, clamp((c - 0.25) * 2.4));
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 7) * TAU + random() * 0.4, r = i === 7 ? 3 : 27 + random() * 9, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
      p.spot(x + 1, y - 1.5, 9, 9, hex('#7c1c08'), 0.8, 0.2).spot(x, y, 8, 8, hex('#c42c14'), 1, 0.1).spot(x, y, 6.4, 6.4, hex('#e0503c'), 1, 0.3);
      for (let k = 0; k < 7; k++) p.spot(x + (random() - 0.5) * 9, y + (random() - 0.5) * 9, 1, 1, hex('#fcb49c'), 0.8, 0.3);
      p.spot(x - 2.5, y + 2.5, 2.4, 1.6, hex('#ffe8c0'), 0.85, 0.5, 0.6);
    }
    for (let i = 0; i < 9; i++) { const a = random() * TAU, r = random() * 44, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r; p.spot(x, y, 3, 3, hex('#18181c'), 1, 0.15).spot(x, y, 1.2, 1.2, hex('#d8a040')); }
    return p.crush(0.7);
  },
  flag() {
    // The arms of nobody: a traffic cone, proud.
    const p = new Picture(64, 64).fill((u, v) => mul(Math.floor(v * 4) % 2 ? hex('#f0601c') : hex('#147c84'), 0.86 + 0.2 * fbm(u, v, 6, 6, 3, 331)));
    p.spot(32, 32, 19, 19, hex('#f4ecd4'), 1, 0.08);
    p.fill((_u, _v, x, y) => { const h = (y - 20) / 26, w = 9.5 * (1 - h * 0.85); return h >= 0 && h <= 1 && Math.abs(x - 31.5) < w ? (Math.floor(h * 5) % 2 ? hex('#fff8f0') : hex('#e8500c')) : p.get(x, y); });
    return p.rect(19, 17, 26, 3, hex('#b83808')).crush(0.7).seam(0.12);
  },
};

function x64(t: number): number { const d = Math.min((t * 2) % 1, 1 - ((t * 2) % 1)); return 0.4 + 0.6 * smoothstep(0, 0.03, d); }

/** What shiny things reflect: a window with somebody's kitchen in it. Looked up by the view-space normal, like a matcap. */
export function paintReflection(): Picture {
  return new Picture(64, 64).fill((u, v) => {
    const sky = ramp(pal`#241810 #4c3c30 #6c6860 #94a8bc #c8dcf0`, v * 0.95 + 0.06 * noise(u, v, 6, 6, 1));
    return mul(sky, 0.72);
  }).rect(13, 36, 17, 18, hex('#ffffff')).rect(21, 36, 1, 18, hex('#5c6470')).rect(13, 45, 17, 1, hex('#5c6470')).rect(44, 40, 5, 9, hex('#fff0d0'), 0.6).rect(8, 25, 48, 1.4, hex('#d8e8f0'), 0.35).crush(0.8);
}
