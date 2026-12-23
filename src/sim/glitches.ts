/** Which bugs are happening, how hard, and how far gone the game is altogether. */
import type { GlitchId, SimEvent, Vec3 } from '../contracts.ts';

/** A glitch stays in PlayerView.glitches this long after it was last reported. */
const LINGER = 15;
/** One event when it starts, then at most one per this many ticks, and only while it grows. */
const REPEAT = 15;
/** Something that comes back within this long never stopped. */
const MEMORY = 30;

interface Entry { until: number; emitted: number; power: number }

export class GlitchBoard {
  readonly active = new Set<GlitchId>();
  chaos = 0;
  private readonly entries = new Map<GlitchId, Entry>();
  private readonly emit: (e: SimEvent) => void;
  private now = 0;
  constructor(emit: (e: SimEvent) => void) { this.emit = emit; }

  /** Report a glitch, once or every tick that it lasts. Power 1 is a small one; there is no largest. */
  report(id: GlitchId, power: number, pos: Vec3): void {
    let e = this.entries.get(id);
    const fresh = !e || this.now > e.until + MEMORY;
    if (!e) this.entries.set(id, e = { until: 0, emitted: -Infinity, power: 0 });
    if (fresh || (this.now - e.emitted >= REPEAT && power > e.power * 1.1)) {
      this.emit({ type: 'glitch', id, power, pos: { ...pos } });
      this.chaos += 0.4 + 0.25 * Math.log2(1 + power);
      e.emitted = this.now;
      e.power = power;
    }
    e.until = this.now + LINGER;
    this.active.add(id);
  }

  tick(now: number): void {
    this.now = now;
    this.chaos *= 0.985;
    for (const id of this.active) {
      const e = this.entries.get(id)!;
      if (now > e.until) this.active.delete(id);
      else this.chaos += 0.008 * (1 + Math.log2(1 + e.power));
    }
    if (this.chaos < 0.001) this.chaos = 0;
  }
}
