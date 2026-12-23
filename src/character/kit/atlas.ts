/** One painted sheet per character, cut into named tiles, so a whole character is one material and one draw call. */
import type { CanvasTexture } from 'three';
import { inMemory, paintTexture } from '../../render/materials.ts';
import { seeded } from '../../math.ts';

export type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number) => void;
interface Tile { w: number; h: number; paint: Painter }
export type TileSet = Record<string, Tile>;

export class Atlas {
  readonly texture: CanvasTexture;
  private readonly rects = new Map<string, { x: number; y: number; w: number; h: number }>();
  private readonly size: number;
  private readonly order: readonly [string, Tile][];
  private readonly ctx: CanvasRenderingContext2D;

  /** Lays the sheet out, blank. It has to be painted before it is shown. */
  constructor(tiles: TileSet, size = 512) {
    this.size = size;
    // Shelf packing, tallest first.
    let x = 0, y = 0, shelf = 0;
    const order = this.order = Object.entries(tiles).sort((a, b) => b[1].h - a[1].h);
    for (const [name, t] of order) {
      if (t.w % 8 || t.h % 8) throw new Error(`Atlas: tile "${name}" is ${t.w}x${t.h}; sizes must be multiples of 8`);
      if (x + t.w > size) { x = 0; y += shelf; shelf = 0; }
      shelf = Math.max(shelf, t.h);
      if (y + t.h > size) throw new Error(`Atlas: tiles do not fit in ${size}x${size} (at "${name}")`);
      this.rects.set(name, { x, y, w: t.w, h: t.h });
      x += t.w;
    }
    let sheet: CanvasRenderingContext2D | null = null;
    this.texture = paintTexture(size, size, ctx => { sheet = ctx; });
    this.ctx = sheet!;
  }

  /** Paint it. Stops for breath after every tile, for those who have other things to do meanwhile: run it to the end, all at once or bit by bit. */
  *paint(): Generator<void, void> {
    const { ctx, size } = this;
    for (const [i, [name, t]] of this.order.entries()) {
      const r = this.rects.get(name)!;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.beginPath(); ctx.rect(0, 0, r.w, r.h); ctx.clip();
      t.paint(ctx, r.w, r.h, seeded(i * 977 + name.length * 131 + 5));
      ctx.restore();
      yield;
    }
    // Our own mip levels, only as far as tiles stay on whole texels: ordinary mipmaps would smear the neighbours' colours into each other.
    const levels = [this.texture.image as HTMLCanvasElement];
    for (let i = 1; i <= 3; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size >> i;
      const ctx = inMemory(canvas);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(levels[i - 1]!, 0, 0, size >> i, size >> i);
      levels.push(canvas);
    }
    this.texture.mipmaps = levels as unknown as CanvasTexture['mipmaps'];
    this.texture.generateMipmaps = false;
  }

  /** Tile coordinates (0..1, v up) to sheet coordinates, kept half a texel inside so that neighbours never bleed in. */
  u(tile: string, u: number): number { const r = this.rect(tile); return (r.x + 0.5 + Math.min(Math.max(u, 0), 1) * (r.w - 1)) / this.size; }
  v(tile: string, v: number): number { const r = this.rect(tile); return 1 - (r.y + 0.5 + (1 - Math.min(Math.max(v, 0), 1)) * (r.h - 1)) / this.size; }
  private rect(tile: string) {
    const r = this.rects.get(tile);
    if (!r) throw new Error(`Atlas: no tile "${tile}". Tiles: ${[...this.rects.keys()].join(' ')}`);
    return r;
  }
}

// ---------------------------------------------------------------- brushes

/** Uneven, greasy base coat: flat colour, soft blotches in other colours, then grain. */
export function blotches(base: string, spots: readonly string[], options: { count?: number; size?: number; alpha?: number; grain?: number } = {}): Painter {
  const { count = 40, size = 0.18, alpha = 0.25, grain = 0.08 } = options;
  return (ctx, w, h, random) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      const x = random() * w, y = random() * h, r = (0.3 + random()) * size * Math.max(w, h);
      const colour = spots[Math.floor(random() * spots.length)]!;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, colour); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = alpha * (0.4 + random() * 0.6); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(ctx, w, h, random, grain);
  };
}

let scratch: CanvasRenderingContext2D | null = null;
/** One-pixel noise, darkening and lightening. Mixed by hand and laid on in one go: a sheet has 90,000 dots, and a call to the canvas for each took longer than the rest of a person. */
export function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, strength: number): void {
  const dots = new ImageData(w, h), d = dots.data;
  for (let i = 0; i < w * h * 0.35; i++) {
    const a = random() * strength, tone = random() < 0.6 ? 0 : 255, x = Math.floor(random() * w), at = (Math.floor(random() * h) * w + x) * 4;
    const under = (d[at + 3]! / 255) * (1 - a), all = a + under;
    if (all === 0) continue;
    d[at] = d[at + 1] = d[at + 2] = (tone * a + d[at]! * under) / all; d[at + 3] = all * 255;
  }
  scratch ??= inMemory(document.createElement('canvas'));
  if (scratch.canvas.width < w) scratch.canvas.width = w;
  if (scratch.canvas.height < h) scratch.canvas.height = h;
  scratch.putImageData(dots, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(scratch.canvas, 0, 0, w, h, 0, 0, w, h);
}

/** A wet-edged stain, the kind that has history. */
export function stain(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, random: () => number, alpha = 0.5): void {
  ctx.beginPath();
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const a = (i % n) / n * Math.PI * 2, rr = r * (0.7 + 0.45 * Math.abs(Math.sin(i * 2.3 + x)) * (0.6 + random() * 0.4));
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85);
  }
  ctx.closePath();
  ctx.fillStyle = colour; ctx.strokeStyle = colour;
  ctx.globalAlpha = alpha * 0.55; ctx.fill();
  ctx.globalAlpha = alpha; ctx.lineWidth = Math.max(1, r * 0.12); ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Short hairs. */
export function hairs(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, count: number, length: number, colour: string, random: () => number, lean = 0): void {
  ctx.strokeStyle = colour; ctx.lineWidth = 1;
  for (let i = 0; i < count; i++) {
    const px = x + random() * w, py = y + random() * h, a = Math.PI / 2 + lean + (random() - 0.5) * 1.6;
    ctx.globalAlpha = 0.35 + random() * 0.5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * length, py + Math.sin(a) * length); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
