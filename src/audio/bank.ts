import { clipFor, renderPlan, type ClipId } from './clips.ts';
import { SR } from './dsp.ts';
import type { Delivery } from './worker.ts';
import Renderer from './worker.ts?worker&inline';

/** The plan is dealt out to this many workers. Two processors are left for the game, which has begun by then. */
const WORKERS = Math.min(3, Math.max(1, navigator.hardwareConcurrency - 2));

/** All the recordings. They arrive from the worker during the first seconds of the game. */
export class Bank {
  private readonly takes = new Map<ClipId, AudioBuffer[]>();
  private readonly last = new Map<ClipId, number>();
  private readonly started = performance.now();
  private readonly total = renderPlan().length;
  private arrived = 0;
  /** Milliseconds from start to the last recording; null until then. */
  finishedAfter: number | null = null;

  /** turn: when there are processors to spare; the pictures come first, because nothing is shown without them. */
  constructor(turn: Promise<void>) { void turn.then(() => this.start()); }
  private start(): void {
    const workers = Array.from({ length: WORKERS }, (_, i) => new Renderer({ name: `${i}/${WORKERS}` }));
    const deliver = ({ data }: MessageEvent<Delivery>) => {
      const buffer = new AudioBuffer({ length: data.samples.length, sampleRate: SR });
      buffer.copyToChannel(data.samples, 0);
      const list = this.takes.get(data.id);
      if (list) list.push(buffer); else this.takes.set(data.id, [buffer]);
      if (++this.arrived === this.total) { this.finishedAfter = performance.now() - this.started; for (const worker of workers) worker.terminate(); }
    };
    for (const worker of workers) {
      worker.onmessage = deliver;
      worker.onerror = event => { throw new Error(`Sound renderer: ${event.message}`); };
    }
  }

  /** A recording other than the one used last time, or null while there is none yet: the game does not wait for its sounds. */
  pick(id: ClipId): AudioBuffer | null {
    clipFor(id);
    const list = this.takes.get(id);
    if (!list) return null;
    const last = this.last.get(id) ?? -1;
    const next = list.length === 1 ? 0 : (last + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    this.last.set(id, next);
    return list[next]!;
  }

  has(id: ClipId): boolean { clipFor(id); return this.takes.has(id); }

  get progress(): number { return this.arrived / this.total; }
}
