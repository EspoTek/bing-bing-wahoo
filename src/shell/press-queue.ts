/** Presses waiting beyond this are dropped, so that the queue never runs on after the player's hand has stopped. */
export const MAX_WAITING = 6;
/** A wheel notch has no "release", so it counts as holding the button for this many ticks. */
export const TAP_TICKS = 4;

/**
 * One game button fed by any number of keys, mouse buttons and pad buttons.
 * Presses are latched: each is delivered to exactly one tick, one per tick, however short it was.
 */
export class Button {
  private readonly holding = new Set<string>();
  /** One entry per press not yet delivered: how many ticks it holds the button by itself. */
  private readonly waiting: number[] = [];
  private tail = 0;

  /** A key went down. With `press` false it only counts as held: a menu had the press. Key repeats are ignored. */
  down(source: string, press: boolean): void {
    if (this.holding.has(source)) return;
    this.holding.add(source);
    if (press) this.queue(0);
  }

  up(source: string): void { this.holding.delete(source); }

  /** A press with no release of its own (mouse wheel). */
  tap(): void { this.queue(TAP_TICKS); }

  private queue(ticks: number): void { if (this.waiting.length < MAX_WAITING) this.waiting.push(ticks); }

  /** Once per tick. */
  take(): { pressed: boolean; held: boolean } {
    const next = this.waiting.shift();
    if (next !== undefined) this.tail = next;
    else if (this.tail > 0) this.tail--;
    const pressed = next !== undefined;
    return { pressed, held: pressed || this.holding.size > 0 || this.tail > 0 };
  }

  /** Whatever was pressed was meant for something else. Keys that are down stay down. */
  forget(): void {
    this.waiting.length = 0;
    this.tail = 0;
  }

  /** Let go of everything (the window lost focus). */
  release(): void {
    this.holding.clear();
    this.waiting.length = 0;
    this.tail = 0;
  }
}

/** Tells a mashing player from one who is just jumping. */
export class MashDetector {
  private readonly recent: number[] = [];
  private tick = 0;
  /** Once per tick. */
  step(pressed: boolean): void {
    this.tick++;
    if (pressed) this.recent.push(this.tick);
    if (this.recent.length > 3) this.recent.shift();
  }
  /** Three presses inside two thirds of a second, the last of them just now. */
  get mashing(): boolean {
    return this.recent.length === 3 && this.tick - this.recent[0]! < 20;
  }
}
