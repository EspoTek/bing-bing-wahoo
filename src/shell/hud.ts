/** The counters and the celebration. There is nothing on the screen unless there is a reason. */
import type { FrameView, SimEvent } from '../contracts.ts';
import type { Raster } from '../render/index.ts';
import type { Layer } from './glass.ts';
import { Party } from './party.ts';
import { context, drawCoin, drawStar, drawText, hash, PALETTE, type StarFace } from './pixels.ts';

/** Seconds a counter stays after a change, and seconds of standing still that bring it back. */
const SHOW = 3.6;
const IDLE = 3;
/** The puppeteer's frame rate. */
const FPS = 10;

const WIDTH = 96;
const HEIGHT = 40;
/** Offsets of the slide-in, in art pixels, one per puppet frame. Out is the same backwards. */
const SLIDE = [-90, -44, 6, -3, 2, 0];
/** What a counter does to itself when its number changes: size of the icon, frame by frame. */
const POP: { wide: number; tall: number; face: StarFace }[] = [
  { wide: 0.6, tall: 1.35, face: 'scream' }, { wide: 1.45, tall: 0.65, face: 'scream' }, { wide: 1.3, tall: 1.3, face: 'grin' }, { wide: 1.3, tall: 1.25, face: 'grin' },
  { wide: 0.9, tall: 1.15, face: 'grin' }, { wide: 1.1, tall: 0.95, face: 'grin' }, { wide: 1, tall: 1, face: 'grin' },
];
const SWAP = 2;

/** One icon and one number, sliding in from the left. */
class Counter implements Layer {
  stale = false;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly icon: 'star' | 'coin';
  private slide = 0;
  private pop = POP.length;
  private wantedFor = 0;
  /** The number on show, which changes with a bang a moment after the real one. */
  private shown: number | null = null;
  private next = 0;

  constructor(icon: 'star' | 'coin') {
    this.icon = icon;
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = context(this.canvas);
  }
  get visible(): boolean { return this.slide > 0; }

  show(seconds: number): void { this.wantedFor = Math.max(this.wantedFor, seconds); }

  changed(value: number): void {
    this.next = value;
    this.pop = 0;
    this.show(SHOW);
  }

  /** One puppet frame. */
  step(value: number, beat: number): void {
    this.stale ||= this.visible;
    if (this.pop >= SWAP) this.next = value;
    if (this.shown === null || this.pop >= SWAP) this.shown = this.next;
    if (this.wantedFor > 0) this.slide = Math.min(SLIDE.length, this.slide + 1);
    else this.slide = Math.max(0, this.slide - 2);
    this.wantedFor -= 1 / FPS;
    if (!this.visible) { this.pop = POP.length; return; }
    this.stale = true;
    this.draw(beat);
    // The number waits for the counter to arrive before it does its trick.
    if (this.slide === SLIDE.length) this.pop++;
  }

  private draw(beat: number): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    const x = SLIDE[this.slide - 1]!;
    const popping = this.pop < POP.length;
    const pop = popping ? POP[this.pop]! : POP[POP.length - 1]!;
    // Every third frame everything has been put back slightly wrong.
    const hold = Math.floor(beat / 3);
    const cy = 20 + Math.round(hash(hold) - 0.5);
    if (this.icon === 'star') {
      const eyes: [number, number] = [hash(hold + 5) * 6.3, hash(Math.floor(beat / 7) + 9) * 6.3];
      drawStar(ctx, x + 19, cy, 12, { angle: popping ? this.pop * 0.35 : (hash(hold + 1) - 0.5) * 0.24, wide: pop.wide, tall: pop.tall, face: pop.face, eyes });
    } else {
      drawCoin(ctx, x + 19, cy, 8 * pop.tall, popping ? this.pop / 3 : ((beat % 24) < 6 ? (beat % 6) / 3 : 0));
    }
    const text = String(this.shown);
    const hit = popping && this.pop >= SWAP && this.pop < SWAP + 2;
    drawText(ctx, text, x + (this.icon === 'star' ? 39 : 34), cy - (this.icon === 'star' ? 8 : 4) - (hit ? 4 : 0), {
      fill: hit ? PALETTE.white : PALETTE.cream, side: this.icon === 'star' ? PALETTE.orange : PALETTE.amber, line: PALETTE.line,
      depth: this.icon === 'star' ? 3 : 2, big: this.icon === 'star',
      shift: i => ({ x: 0, y: (i % 2 ? 1 : 0) + Math.round((hash(hold * 7 + i) - 0.5) * 1.6) }),
    });
  }

  paint(ctx: CanvasRenderingContext2D, { art }: Raster): void { ctx.drawImage(this.canvas, 2 * art, (this.icon === 'star' ? 2 : 32) * art, WIDTH * art, HEIGHT * art); }
}

export class Hud {
  private readonly stars = new Counter('star');
  private readonly coins = new Counter('coin');
  private readonly party = new Party();
  /** From the bottom up. */
  readonly layers: readonly Layer[] = [this.party, this.stars, this.coins];
  private clock = 0;
  private beat = 0;
  private still = 0;
  private hasMoved = false;

  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'star') this.stars.changed(e.count);
      else if (e.type === 'coin') this.coins.changed(e.total);
      else if (e.type === 'allStars') this.party.start();
    }
  }

  update(frame: FrameView, picture: Raster): void {
    const { sim, dt, paused } = frame;
    const { player } = sim;
    // Standing about brings the counters out, but not before the player has done anything at all: the game opens on nothing.
    const still = player.grounded && Math.hypot(player.vel.x, player.vel.y, player.vel.z) < 1 && Math.hypot(player.moveX, player.moveZ) < 0.1;
    if (Math.hypot(player.moveX, player.moveZ) > 0.5) this.hasMoved = true;
    this.still = still ? this.still + dt : 0;
    if (paused || (this.hasMoved && this.still > IDLE)) {
      this.stars.show(0.2);
      if (sim.coins > 0) this.coins.show(0.2);
    }
    this.clock += dt;
    while (this.clock >= 1 / FPS) {
      this.clock -= 1 / FPS;
      this.beat++;
      this.stars.step(sim.starCount, this.beat);
      this.coins.step(sim.coins, this.beat);
      this.party.step(this.beat, picture);
    }
  }
}
