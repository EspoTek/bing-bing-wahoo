/** Hand-made pixel lettering and drawing, for small canvases that are laid over the small picture (glass.ts). One canvas pixel is one "u". */

/** Seven rows of up to five pixels, the leftmost pixel in the highest used bit. Widths differ. */
const FONT: Record<string, string[]> = {
  A: ['01110', '11011', '11011', '11111', '11011', '11011', '11011'], B: ['11110', '11011', '11011', '11110', '11011', '11011', '11110'],
  C: ['01111', '11000', '11000', '11000', '11000', '11000', '01111'], D: ['11110', '11011', '11011', '11011', '11011', '11011', '11110'],
  E: ['11111', '11000', '11000', '11110', '11000', '11000', '11111'], F: ['11111', '11000', '11000', '11110', '11000', '11000', '11000'],
  G: ['01111', '11000', '11000', '11011', '11001', '11001', '01111'], H: ['11011', '11011', '11011', '11111', '11011', '11011', '11011'],
  I: ['11', '11', '11', '11', '11', '11', '11'], J: ['00111', '00011', '00011', '00011', '00011', '11011', '01110'],
  K: ['11001', '11011', '11110', '11100', '11110', '11011', '11001'], L: ['11000', '11000', '11000', '11000', '11000', '11000', '11111'],
  M: ['1100011', '1110111', '1111111', '1101011', '1101011', '1100011', '1100011'], N: ['110011', '111011', '111011', '111111', '110111', '110111', '110011'],
  O: ['01110', '11011', '11011', '11011', '11011', '11011', '01110'], P: ['11110', '11011', '11011', '11110', '11000', '11000', '11000'],
  Q: ['01110', '11011', '11011', '11011', '11011', '01110', '00011'], R: ['11110', '11011', '11011', '11110', '11110', '11011', '11011'],
  S: ['01111', '11000', '11000', '01110', '00011', '00011', '11110'], T: ['111111', '001100', '001100', '001100', '001100', '001100', '001100'],
  U: ['11011', '11011', '11011', '11011', '11011', '11011', '01110'], V: ['11011', '11011', '11011', '11011', '11011', '01110', '00100'],
  W: ['1100011', '1100011', '1101011', '1101011', '1111111', '1110111', '1100011'], X: ['11011', '11011', '01110', '00100', '01110', '11011', '11011'],
  Y: ['110011', '110011', '110011', '011110', '001100', '001100', '001100'], Z: ['11111', '00011', '00110', '01100', '11000', '11000', '11111'],
  0: ['011110', '110011', '110011', '110011', '110011', '110011', '011110'], 1: ['0110', '1110', '0110', '0110', '0110', '0110', '1111'],
  2: ['111110', '000011', '000011', '011110', '110000', '110000', '111111'], 3: ['111110', '000011', '000011', '011110', '000011', '000011', '111110'],
  4: ['110011', '110011', '110011', '111111', '000011', '000011', '000011'], 5: ['111111', '110000', '111110', '000011', '000011', '110011', '011110'],
  6: ['011110', '110000', '110000', '111110', '110011', '110011', '011110'], 7: ['111111', '000011', '000110', '000110', '001100', '001100', '001100'],
  8: ['011110', '110011', '110011', '011110', '110011', '110011', '011110'], 9: ['011110', '110011', '110011', '011111', '000011', '000011', '011110'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'], ',': ['00', '00', '00', '00', '00', '11', '01'],
  '/': ['0001', '0011', '0010', '0110', '0100', '1100', '1000'], '?': ['01110', '11011', '00011', '00110', '00110', '00000', '00110'],
  '-': ['0000', '0000', '0000', '1111', '0000', '0000', '0000'],
};
const ROWS = 7;

export const PALETTE = {
  line: '#1a0d22', cream: '#fff0c4', yellow: '#ffd91c', amber: '#e08a00', orange: '#ff6414', rust: '#a8330a', teal: '#21b8a6', deep: '#0c4650',
  deeper: '#08303a', pink: '#ff9c8c', red: '#d81e3c', white: '#ffffff', grey: '#8d8a83',
} as const;

function glyph(char: string): string[] {
  const g = FONT[char];
  if (!g) throw new Error(`The pixel font has no "${char}"`);
  return g;
}

/** Doubles a glyph and rounds its corners (the old EPX trick), for the big digits. */
function doubled(g: string[]): string[] {
  const at = (r: number, c: number) => g[r]?.[c] === '1';
  const out: string[] = [];
  for (let r = 0; r < g.length; r++) {
    let top = '', bottom = '';
    for (let c = 0; c < g[0]!.length; c++) {
      const p = at(r, c), a = at(r - 1, c), b = at(r, c + 1), d = at(r, c - 1), e = at(r + 1, c);
      const corner = (x: boolean, y: boolean, other1: boolean, other2: boolean) => (x === y && x !== other1 && y !== other2 ? x : p);
      top += Number(corner(d, a, e, b)); top += Number(corner(a, b, d, e));
      bottom += Number(corner(e, d, b, a)); bottom += Number(corner(b, e, a, d));
    }
    out.push(top, bottom);
  }
  return out;
}
const BIG = new Map<string, string[]>();
function bigGlyph(char: string): string[] {
  const known = BIG.get(char);
  if (known) return known;
  const made = doubled(glyph(char));
  BIG.set(char, made);
  return made;
}

export interface TextStyle {
  fill: string;
  /** The side of the extruded letter. */
  side: string;
  line: string;
  /** How far the letter sticks out, down and to the right. */
  depth: number;
  big?: boolean;
  /** Where letter i has been put instead of where it belongs. */
  shift?: (i: number) => { x: number; y: number };
}

export function textWidth(text: string, big = false): number {
  let w = 0;
  for (const char of text) w += (big ? bigGlyph(char) : glyph(char))[0]!.length + (big ? 2 : 1);
  return w - (big ? 2 : 1);
}

type Ctx = CanvasRenderingContext2D;

export function drawText(ctx: Ctx, text: string, x: number, y: number, style: TextStyle): void {
  const { depth, big = false } = style;
  const pixels: { x: number; y: number; lit: boolean }[] = [];
  let pen = Math.round(x);
  [...text].forEach((char, i) => {
    const g = big ? bigGlyph(char) : glyph(char);
    const s = style.shift?.(i) ?? { x: 0, y: 0 };
    g.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === '1') pixels.push({ x: pen + c + s.x, y: Math.round(y) + r + s.y, lit: g[r - 1]?.[c] !== '1' });
    });
    pen += g[0]!.length + (big ? 2 : 1);
  });
  ctx.fillStyle = style.line;
  for (const p of pixels) ctx.fillRect(p.x - 1, p.y - 1, 3 + depth, 3 + depth);
  ctx.fillStyle = style.side;
  for (const p of pixels) for (let d = depth; d > 0; d--) ctx.fillRect(p.x + d, p.y + d, 1, 1);
  ctx.fillStyle = style.fill;
  for (const p of pixels) ctx.fillRect(p.x, p.y, 1, 1);
  if (big) {
    ctx.fillStyle = '#ffffffb0';
    for (const p of pixels) if (p.lit) ctx.fillRect(p.x, p.y, 1, 1);
  }
}

/** Paints every pixel for which `inside` returns a colour. No smooth edges anywhere. */
export function plot(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, inside: (x: number, y: number) => string | null): void {
  for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) {
    const colour = inside(x + 0.5, y + 0.5);
    if (colour) { ctx.fillStyle = colour; ctx.fillRect(x, y, 1, 1); }
  }
}

export type StarFace = 'blank' | 'grin' | 'scream' | 'serious';
interface StarLook { angle?: number; wide?: number; tall?: number; depth?: number; face: StarFace; /** Pupils: which way the two eyes point, in radians. They need not agree. */ eyes?: [number, number] }

/** How far (0 centre, 1 edge) a point is inside a fat five-pointed star. */
function starReach(x: number, y: number): number {
  const a = Math.atan2(x, -y);
  const wedge = (Math.PI * 2) / 5;
  const off = Math.abs(((((a + wedge / 2) % wedge) + wedge) % wedge) - wedge / 2) / (wedge / 2);
  // Straight edges between a tip (1) and a notch (0.54), rounded a little.
  const tip = 1, notch = 0.54;
  const half = wedge / 2;
  const t = off * half;
  const edge = (tip * notch * Math.sin(half)) / (tip * Math.sin(t) + notch * Math.sin(half - t));
  return Math.hypot(x, y) / Math.min(0.94, edge);
}

/** The star: fat, extruded, slightly alive. r in pixels. */
export function drawStar(ctx: Ctx, cx: number, cy: number, r: number, look: StarLook): void {
  const { angle = 0, wide = 1, tall = 1, depth = 2 } = look;
  const c = Math.cos(-angle), s = Math.sin(-angle);
  const reach = (x: number, y: number) => {
    const u = (x - cx) / (r * wide), v = (y - cy) / (r * tall);
    return starReach(u * c - v * s, u * s + v * c);
  };
  const rx = r * wide + depth + 2, ry = r * tall + depth + 2;
  const rim = 1 + 1.6 / (r * 0.7 * Math.min(wide, tall));
  plot(ctx, cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => {
    const here = reach(x, y);
    if (here <= 1) return reach(x - r * 0.13, y - r * 0.13) > 1 ? PALETTE.cream : reach(x + r * 0.12, y + r * 0.12) > 1 ? '#f5b000' : PALETTE.yellow;
    for (let d = 1; d <= depth; d++) if (reach(x - d, y - d) <= 1) return PALETTE.amber;
    for (let d = 0; d <= depth; d++) if (reach(x - d, y - d) <= rim) return PALETTE.line;
    return null;
  });
  drawFace(ctx, cx, cy, r * wide, r * tall, look);
}

function drawFace(ctx: Ctx, cx: number, cy: number, w: number, h: number, { face, eyes = [0.6, 2.4] }: StarLook): void {
  if (face === 'blank') return;
  const wild = face === 'grin' || face === 'scream';
  const sizes = face === 'serious' ? [0.13, 0.13] : [0.24, 0.17];
  [-1, 1].forEach((side, i) => {
    const size = sizes[i]!;
    const ex = cx + side * w * 0.21, ey = cy - h * (0.12 + (wild && i === 0 ? 0.05 : 0));
    const er = Math.max(1.5, size * Math.min(w, h));
    const look = face === 'serious' ? Math.PI / 2 : eyes[i]!;
    const px = ex + Math.cos(look) * er * (face === 'serious' ? 0 : 0.45), py = ey + Math.sin(look) * er * (face === 'serious' ? 0.1 : 0.45);
    plot(ctx, ex - er - 1, ey - er - 1, ex + er + 1, ey + er + 1, (x, y) => {
      const d = Math.hypot(x - ex, y - ey);
      if (d > er + 0.7) return null;
      if (d > er - 0.1) return PALETTE.line;
      if (face === 'serious' && y < ey - er * 0.25) return PALETTE.amber;
      return Math.hypot(x - px, y - py) < er * 0.45 ? PALETTE.line : PALETTE.white;
    });
  });
  const my = cy + h * 0.2;
  if (face === 'serious') { ctx.fillStyle = PALETTE.line; ctx.fillRect(Math.round(cx - w * 0.16), Math.round(my), Math.max(2, Math.round(w * 0.32)), Math.max(1, Math.round(h * 0.05))); return; }
  const mw = w * (face === 'scream' ? 0.3 : 0.42), mh = h * (face === 'scream' ? 0.4 : 0.24);
  plot(ctx, cx - mw - 1, my - mh * 0.4, cx + mw + 1, my + mh + 1, (x, y) => {
    const u = (x - cx) / mw, v = (y - my) / mh;
    // A grin: flat on top, round below. A scream: an egg.
    const inside = face === 'scream' ? u * u + ((v - 0.3) / 0.7) ** 2 : v < 0.12 * u * u - 0.15 ? 9 : u * u + v * v;
    if (inside > 1) return null;
    const tooth = Math.floor(((u + 1) / 2) * 7);
    if (face === 'grin' && v < 0.42) return ((u + 1) / 2) * 7 - tooth < 0.2 && w > 20 ? PALETTE.line : PALETTE.white;
    return inside > 0.72 ? PALETTE.line : PALETTE.red;
  });
}

/** A coin seen at `turn` (0 flat on, 1 edge on). */
export function drawCoin(ctx: Ctx, cx: number, cy: number, r: number, turn: number): void {
  const w = Math.max(1.2, r * Math.abs(Math.cos(turn * Math.PI * 0.5)));
  plot(ctx, cx - w - 3, cy - r - 2, cx + w + 4, cy + r + 2, (x, y) => {
    const at = (dx: number, k: number) => ((x - cx - dx) / (w * k)) ** 2 + ((y - cy) / (r * k)) ** 2;
    if (at(0, 1) <= 1) return at(0, 0.62) <= 1 && at(-0.8, 0.62) > 1 ? PALETTE.cream : at(0, 0.62) <= 1 ? PALETTE.amber : '#ffb52e';
    if (at(1.5, 1) <= 1) return PALETTE.rust;
    return ((x - cx - 0.7) / (w + 1.9)) ** 2 + ((y - cy) / (r + 1.2)) ** 2 <= 1 ? PALETTE.line : null;
  });
}

/** The menu's pointer: a traffic cone lying on its side, 13 x 11. */
export function drawCone(ctx: Ctx, x0: number, y0: number, nudge: number): void {
  const x = Math.round(x0 + nudge), y = Math.round(y0);
  const shape = ['LL...........', 'LOLLL........', 'LOLOOLL......', 'LOLOOWWLL....', 'LOLOOWWOOLL..', 'LOLOOWWOOOOL.', 'LOLOOWWOOLL..', 'LOLOOWWLL....', 'LOLOOLL......', 'LOLLL........', 'LL...........'];
  const colours: Record<string, string> = { L: PALETTE.line, O: PALETTE.orange, W: PALETTE.cream };
  shape.forEach((row, r) => [...row].forEach((k, c) => { if (k !== '.') { ctx.fillStyle = colours[k]!; ctx.fillRect(x + c, y + r, 1, 1); } }));
}

/** An eyeball with the pupil pointing `look` radians. Slider handles are made of these. */
export function drawEye(ctx: Ctx, cx: number, cy: number, r: number, look: number): void {
  const px = cx + Math.cos(look) * r * 0.4, py = cy + Math.sin(look) * r * 0.4;
  plot(ctx, cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, (x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    if (d > r + 0.6) return null;
    if (d > r - 0.5) return PALETTE.line;
    return Math.hypot(x - px, y - py) < r * 0.45 ? PALETTE.line : PALETTE.white;
  });
}

/** Repeatable noise, 0..1. */
export function hash(n: number): number { const s = Math.sin(n * 91.17 + 3.3) * 43758.5453; return s - Math.floor(s); }

export function context(canvas: HTMLCanvasElement): Ctx {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser gave no 2D canvas');
  return ctx;
}
