/** What happens on the glass when the last star is taken. No words, and no flashing. */
import type { Raster } from '../render/index.ts';
import type { Layer } from './glass.ts';
import { context, drawStar, hash, PALETTE, plot, type StarFace } from './pixels.ts';

/** Puppet frames (10 a second). */
const LENGTH = 92;
const SLAM = 5;
const SERIOUS_FROM = 44;
const SERIOUS_TO = 58;
const BURST = 70;

const CONFETTI = [PALETTE.orange, PALETTE.teal, PALETTE.pink, PALETTE.yellow, PALETTE.red, PALETTE.cream];

/** Pixels of the picture per pixel of the party. */
const coarse = ({ art }: Raster): number => Math.max(2, Math.round(art * 1.5));

export class Party implements Layer {
  stale = false;
  private readonly canvas = document.createElement('canvas');
  private frame = LENGTH;
  private readonly ctx = context(this.canvas);

  get visible(): boolean { return this.frame < LENGTH; }
  start(): void { this.frame = 0; this.stale = true; this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }

  /** One puppet frame. */
  step(beat: number, picture: Raster): void {
    if (!this.visible) return;
    this.stale = true;
    // Coarser than the counters: this fills the picture.
    const px = coarse(picture), w = Math.ceil(picture.width / px), h = Math.ceil(picture.height / px);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.ctx.clearRect(0, 0, w, h);
    this.draw(this.frame, beat, w, h);
    this.frame++;
  }
  paint(ctx: CanvasRenderingContext2D, picture: Raster): void { ctx.drawImage(this.canvas, 0, 0, this.canvas.width * coarse(picture), this.canvas.height * coarse(picture)); }

  private draw(f: number, beat: number, w: number, h: number): void {
    const { ctx } = this;
    const cx = w / 2, cy = h / 2;

    const serious = f >= SERIOUS_FROM && f < SERIOUS_TO;
    const over = f >= BURST;
    // Everything stops while he is serious.
    const spin = (serious ? SERIOUS_FROM : f) * 0.09;
    this.rays(cx, cy, w, h, spin, over ? 1 - (f - BURST) / (LENGTH - BURST) : 1);
    this.fountain(serious ? SERIOUS_FROM : f, w, h);

    if (over) { this.pieces(f - BURST, cx, cy, h); return; }
    const size = h * 0.3;
    const t = f - 3;
    // In from below, far too fast; squashed flat; then blown up in uneven gulps.
    const y = t < SLAM ? h * 1.3 - (h * 0.8 * t) / (SLAM - 1) : cy;
    const gulp = serious ? 1 : 1 + 0.16 * Math.floor(hash(Math.floor(beat / 2)) * 3) * Math.min(1, t / 20);
    const flat = t === SLAM ? { wide: 1.7, tall: 0.45 } : t === SLAM + 1 ? { wide: 0.7, tall: 1.45 } : { wide: gulp, tall: 1 / Math.sqrt(gulp) + (gulp > 1.2 ? 0.25 : 0) };
    const swell = f > SERIOUS_TO ? 1 + (f - SERIOUS_TO) * 0.055 : 1;
    const face: StarFace = serious ? 'serious' : f > SERIOUS_TO || t < SLAM + 2 ? 'scream' : 'grin';
    const shake = f > SERIOUS_TO ? (f - SERIOUS_TO) * 0.5 : 0;
    drawStar(ctx, cx + (hash(beat) - 0.5) * shake, y + (hash(beat + 7) - 0.5) * shake, size * swell, {
      angle: serious ? 0 : (hash(Math.floor(beat / 2) + 3) - 0.5) * 0.5, ...flat, depth: 6, face, eyes: [beat * 0.9, -beat * 0.7 + 1],
    });
  }

  private rays(cx: number, cy: number, w: number, h: number, spin: number, strength: number): void {
    const reach = Math.hypot(w, h) * 0.55 * strength;
    plot(this.ctx, 0, 0, w, h, (x, y) => {
      const dx = x - cx, dy = y - cy;
      if (Math.hypot(dx, dy) > reach) return null;
      const slice = Math.floor(((Math.atan2(dy, dx) + spin) / Math.PI) * 9);
      if (slice % 2 === 0) return null;
      // A screen-door pattern instead of transparency.
      return (Math.floor(x) + Math.floor(y)) % 2 === 0 ? (slice % 4 === 1 || slice % 4 === -3 ? PALETTE.yellow : PALETTE.orange) : null;
    });
  }

  /** Small stars and paper thrown up from the bottom corners. */
  private fountain(f: number, w: number, h: number): void {
    for (let i = 0; i < 110; i++) {
      const age = (f + Math.floor(hash(i) * 40)) % 40;
      if (f < age) continue;
      const side = i % 2 ? 1 : -1;
      const x = w / 2 + side * (w * 0.5 - age * (0.6 + hash(i + 40) * 2.4) * (w / 320));
      const y = h - age * (6 + hash(i + 80) * 4) * (h / 180) + age * age * 0.15 * (h / 180);
      if (i % 5 === 0) drawStar(this.ctx, x, y, 5 + hash(i + 9) * 6, { angle: age * 0.4, face: 'blank', depth: 1 });
      else { this.ctx.fillStyle = CONFETTI[i % CONFETTI.length]!; this.ctx.fillRect(Math.round(x), Math.round(y), 2 + ((age + i) % 3) * 2, 2 + ((age + i) % 2) * 3); }
    }
  }

  private pieces(t: number, cx: number, cy: number, h: number): void {
    for (let i = 0; i < 26; i++) {
      const a = hash(i + 200) * Math.PI * 2;
      const speed = (3 + hash(i + 300) * 9) * (h / 180);
      const x = cx + Math.cos(a) * speed * t, y = cy + Math.sin(a) * speed * t + 0.35 * t * t * (h / 180);
      drawStar(this.ctx, x, y, (4 + hash(i + 400) * 10) * (h / 180), { angle: t * (hash(i) - 0.5), face: i % 5 === 0 ? 'serious' : 'blank', depth: 2 });
    }
  }
}
