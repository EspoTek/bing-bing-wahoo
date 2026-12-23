/** The one thing the game says to a visitor: it is best with a gamepad. There when they land, gone once they are playing or have picked one up. */
import type { FrameView } from '../contracts.ts';
import type { Raster } from '../render/index.ts';
import type { Layer } from './glass.ts';
import { context, drawText, hash, PALETTE, textWidth } from './pixels.ts';

const WORDS = [{ text: 'BEST WITH A', fill: PALETTE.cream }, { text: 'GAMEPAD', fill: PALETTE.yellow }] as const;
const GAP = 7;
/** Seconds it stays after the player has started to move. */
const STAY = 6;
/** The puppeteer's frame rate, and how far below its place the line is, frame by frame. Out is the same backwards. */
const FPS = 10;
const SLIDE = [30, 12, -3, 1, 0];

const WIDTH = WORDS.reduce((w, { text }) => w + textWidth(text), GAP) + 8;
const HEIGHT = 16;
/** From its bottom to the bottom of the picture, clear of the tube's round corners. */
const BOTTOM = 14;

export class Advice implements Layer {
  stale = false;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private left = STAY;
  private moved = false;
  private slide = 0;
  private clock = 0;
  private beat = 0;

  constructor() {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = context(this.canvas);
  }

  get visible(): boolean { return this.slide > 0; }

  update({ sim: { player }, dt, paused }: FrameView, padSeen: boolean): void {
    if (Math.hypot(player.moveX, player.moveZ) > 0.5) this.moved = true;
    if (padSeen) this.left = 0;
    else if (this.moved && !paused) this.left -= dt;
    this.clock += dt;
    while (this.clock >= 1 / FPS) {
      this.clock -= 1 / FPS;
      this.step(this.left > 0 && !paused);
    }
  }

  private step(wanted: boolean): void {
    this.stale ||= this.visible;
    this.slide = wanted ? Math.min(SLIDE.length, this.slide + 1) : Math.max(0, this.slide - 1);
    if (!this.visible) return;
    this.stale = true;
    const hold = Math.floor(this.beat++ / 3);
    this.ctx.clearRect(0, 0, WIDTH, HEIGHT);
    let x = 3, letter = 0;
    for (const { text, fill } of WORDS) {
      const first = letter;
      drawText(this.ctx, text, x, 4, { fill, side: PALETTE.rust, line: PALETTE.line, depth: 2, shift: i => ({ x: 0, y: Math.round((hash(hold * 7 + first + i) - 0.5) * 1.3) }) });
      x += textWidth(text) + GAP;
      letter += text.length;
    }
  }

  paint(ctx: CanvasRenderingContext2D, { width, height, art }: Raster): void {
    ctx.drawImage(this.canvas, Math.round((width - WIDTH * art) / 2), height - (HEIGHT + BOTTOM - SLIDE[this.slide - 1]!) * art, WIDTH * art, HEIGHT * art);
  }
}
