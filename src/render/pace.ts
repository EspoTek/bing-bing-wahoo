/**
 * Whether this machine keeps up, and how many steps down from what the player chose the picture has to go if it does not (raster.ts says what a step is). Choosing again
 * starts from the top. If a smaller picture does not make it any faster, the picture was not what was slow: it goes back, and stays.
 */
const WARMING_UP = 3, LISTEN = 2, SLOW = 1 / 48, STEPS = 3, HELPS = 0.9;
/** Seconds of our own work in a frame, above which it is the processor that is busy, and no picture is small enough to help. */
const BUSY = 0.009;

export class Pace {
  /** Steps down. */
  slower = 0;
  private time = 0;
  private work = 0;
  private frames = 0;
  private before: number | null = null;
  private listening = false;
  private settled = false;

  /** Once per frame of the real-time loop: seconds since the one before, and how many of them were spent in the game's own code. */
  frame(dt: number, work: number): void {
    if (this.settled) return;
    this.time += dt; this.work += work; this.frames++;
    if (this.time < (this.listening ? LISTEN : WARMING_UP)) return;
    const each = this.time / this.frames, busy = this.work / this.frames > BUSY;
    this.time = this.work = this.frames = 0;
    if (!this.listening) { this.listening = true; return; }
    if (this.before !== null && each > this.before * HELPS) { this.slower--; this.settled = true; return; }
    this.before = null;
    if (each < SLOW || busy) return;
    if (this.slower === STEPS) { this.settled = true; return; }
    this.before = each; this.slower++;
  }
}
