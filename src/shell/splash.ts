/** What a visitor of the site sees before he is dropped in: this is best with a gamepad. The world waits behind it, and any press ends it. */
import type { Raster } from '../render/index.ts';
import type { Layer } from './glass.ts';
import { context, drawEye, drawText, hash, PALETTE, plot, textWidth } from './pixels.ts';

const SECONDS = 2.2;
/** The puppeteer's frame rate. */
const FPS = 10;
/** The gamepad arrives: how wide and tall it is, frame by frame. */
const POP = [[0.5, 1.4], [1.35, 0.6], [0.85, 1.2], [1.08, 0.94], [1, 1]] as const;
/** Frames after which the words are there. */
const WORDS_FROM = 3;

const WORDS = [{ text: 'BEST WITH A', fill: PALETTE.cream, side: PALETTE.rust }, { text: 'GAMEPAD', fill: PALETTE.yellow, side: PALETTE.amber }] as const;
const GAP = 12;
const LINE = WORDS.reduce((w, { text }) => w + textWidth(text, true), GAP);
const WIDTH = LINE + 16;
const HEIGHT = 128;
/** The middle of the gamepad and the top of the words. */
const PAD_Y = 50;
const WORDS_Y = 104;
/** Half of the drawing of the gamepad. */
const HALF_W = 62, HALF_H = 44;
const DEPTH = 5;

export class Splash implements Layer {
  stale = true;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pad = drawPad();
  private left = SECONDS;
  private skipped = false;
  private clock = 0;
  private frame = 0;

  constructor() {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = context(this.canvas);
    this.draw();
  }

  get visible(): boolean { return this.left > 0; }

  /** Enough of it. It goes at the next update. */
  skip(): void { this.skipped = true; }

  update(dt: number): void {
    this.left = this.skipped ? 0 : this.left - dt;
    if (!this.visible) { this.stale = true; return; }
    this.clock += dt;
    while (this.clock >= 1 / FPS) {
      this.clock -= 1 / FPS;
      this.frame++;
      this.draw();
    }
  }

  private draw(): void {
    const { ctx, frame } = this, hold = Math.floor(frame / 3);
    this.stale = true;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    const [wide, tall] = POP[Math.min(frame, POP.length - 1)]!, cx = Math.round(WIDTH / 2), cy = PAD_Y + Math.round((hash(hold) - 0.5) * 2.4);
    ctx.drawImage(this.pad, Math.round(cx - HALF_W * wide), Math.round(cy - HALF_H * tall), Math.round(HALF_W * 2 * wide), Math.round(HALF_H * 2 * tall));
    // The sticks are eyes, and don't agree.
    drawEye(ctx, cx - 14 * wide, cy + 5 * tall, 10, hash(hold + 5) * 6.3);
    drawEye(ctx, cx + 15 * wide, cy + 4 * tall, 7.5, hash(Math.floor(frame / 4) + 9) * 6.3);
    if (frame < WORDS_FROM) return;
    let x = (WIDTH - LINE) / 2, letter = 0;
    for (const { text, fill, side } of WORDS) {
      const first = letter;
      drawText(ctx, text, x, WORDS_Y, { fill, side, line: PALETTE.line, depth: 3, big: true, shift: i => ({ x: 0, y: Math.round((hash(hold * 7 + first + i) - 0.5) * 1.8) }) });
      x += textWidth(text, true) + GAP;
      letter += text.length;
    }
  }

  paint(ctx: CanvasRenderingContext2D, { width, height, art }: Raster): void {
    ctx.fillStyle = PALETTE.line;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(this.canvas, Math.round((width - WIDTH * art) / 2), Math.round((height - HEIGHT * art) / 2), WIDTH * art, HEIGHT * art);
  }
}

/** A gamepad of no make in particular, without its sticks. */
function drawPad(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = HALF_W * 2;
  canvas.height = HALF_H * 2;
  const ctx = context(canvas);
  /** Up to 1 inside: a slab with a fat grip hanging off each end. */
  const reach = (x: number, y: number) => {
    const u = Math.abs(x), slab = (Math.abs(x) / 44) ** 4 + (Math.abs(y + 7) / 21) ** 4;
    const a = u - 37, b = y - 7, c = Math.cos(0.32), s = Math.sin(0.32);
    return Math.min(slab, ((a * c - b * s) / 16) ** 2 + ((a * s + b * c) / 28) ** 2);
  };
  const inside = (x: number, y: number) => reach(x, y) <= 1;
  plot(ctx, 0, 0, canvas.width, canvas.height, (px, py) => {
    const x = px - HALF_W + 2, y = py - HALF_H + 2;
    if (inside(x, y)) {
      // The cross on the left, the four buttons on the right.
      const cu = Math.abs(x + 34), cv = Math.abs(y + 7), bu = Math.abs(x - 34), bv = Math.abs(y + 7);
      if ((cu < 3 && cv < 8) || (cu < 8 && cv < 3)) return PALETTE.line;
      if (Math.min(Math.hypot(bu - 6, bv), Math.hypot(bu, bv - 6)) < 3) return bu > bv ? (x > 34 ? PALETTE.red : PALETTE.teal) : y > -7 ? PALETTE.yellow : PALETTE.pink;
      if (!inside(x - 2, y - 2)) return PALETTE.cream;
      return inside(x + 3, y + 3) ? PALETTE.orange : '#e04c08';
    }
    for (let d = 1; d <= DEPTH; d++) if (inside(x - d, y - d)) return PALETTE.rust;
    return null;
  });
  return canvas;
}
