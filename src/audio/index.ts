/** Sound. See README.md. Everything is made in code; nothing is loaded. */
import type { FrameView, SimEvent } from '../contracts.ts';
import { Bank } from './bank.ts';
import { SR } from './dsp.ts';
import { Show } from './show.ts';

/** 0..1 each, straight from the sliders. 1, 1, 1 is the designed mix. */
interface Volumes { master: number; music: number; sound: number }

export class AudioEngine {
  readonly bank: Bank;
  private volumes: Volumes = { master: 1, music: 1, sound: 1 };
  /** null until the first gesture. */
  private live: { ctx: AudioContext; show: Show } | null = null;

  /** Starts making the sounds, in workers, as soon as `turn` comes, so that they are there when the first click allows them. */
  constructor(turn: Promise<void>) { this.bank = new Bank(turn); }

  /** Called on every user gesture; browsers only allow sound after one. */
  unlock(): void {
    if (!this.live) {
      const ctx = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' });
      const show = new Show(ctx, this.bank, Date.now());
      show.mixer.setVolumes(this.volumes);
      this.live = { ctx, show };
      // A hidden page gets no frames, and a band without a conductor should not go on.
      document.addEventListener('visibilitychange', () => { void (document.hidden ? ctx.suspend() : ctx.resume()); });
    }
    if (this.live.ctx.state === 'suspended' && !document.hidden) void this.live.ctx.resume();
  }

  /** The show, once the browser lets it be heard. Until then what happens goes unheard, as it should. */
  private get running(): Show | null { return this.live?.ctx.state === 'running' ? this.live.show : null; }

  setVolumes(volumes: Volumes): void {
    this.volumes = { ...volumes };
    this.live?.show.mixer.setVolumes(this.volumes);
  }

  onEvents(events: SimEvent[], frame: FrameView): void { this.running?.onEvents(events, frame); }

  update(frame: FrameView): void { this.running?.update(frame); }

  /** Pause-menu ticks. */
  ui(kind: 'move' | 'ok' | 'back'): void { this.running?.ui(kind); }
}
