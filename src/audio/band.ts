/** Plays the conductor's cues. */
import { BANDS, type BandId } from './arrange.ts';
import type { Bank } from './bank.ts';
import type { Cue, Entry } from './conductor.ts';
import { dB } from './dsp.ts';
import { INSTRUMENTS, sampleFor } from './instruments.ts';
import type { Mixer } from './mixer.ts';

/** One band on stage: a channel per player. */
interface Stage { out: GainNode; channels: GainNode[]; leavingAt: number }

export class Band {
  private readonly mixer: Mixer;
  private readonly bank: Bank;
  private readonly stages = new Map<BandId, Stage>();
  private sounding = 0;

  constructor(mixer: Mixer, bank: Bank) { this.mixer = mixer; this.bank = bank; }

  private stage(id: BandId): Stage {
    const known = this.stages.get(id);
    if (known) return known;
    const { ctx } = this.mixer;
    const { parts, tone, db } = BANDS[id];
    const out = new GainNode(ctx, { gain: 0 });
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(tone, 15000), Q: 0.7 });
    filter.connect(out).connect(this.mixer.band);
    const channels = parts.map(part => {
      const channel = new GainNode(ctx, { gain: dB(part.db + db) });
      channel.connect(new StereoPannerNode(ctx, { pan: part.pan })).connect(filter);
      return channel;
    });
    const stage = { out, channels, leavingAt: Infinity };
    this.stages.set(id, stage);
    return stage;
  }

  /** The new band comes in on the bar line: over about a bar while the old one leaves, or at once where the two would not go together. */
  private enter({ time, band, blend }: Entry): void {
    const tau = BANDS[band].bar / 4;
    const stage = this.stage(band);
    stage.leavingAt = Infinity;
    stage.out.gain.cancelScheduledValues(time);
    stage.out.gain.setTargetAtTime(1, time, blend ? tau : 0.005);
    for (const [id, other] of this.stages) {
      if (id === band || other.leavingAt < Infinity) continue;
      other.leavingAt = time;
      other.out.gain.cancelScheduledValues(time);
      other.out.gain.setTargetAtTime(0, blend ? time + tau * 0.4 : time, blend ? tau : 0.06);
    }
  }

  perform(cues: readonly Cue[], entries: readonly Entry[]): void {
    for (const entry of entries) this.enter(entry);
    for (const cue of cues) this.note(cue);
    const now = this.mixer.ctx.currentTime;
    for (const [id, stage] of this.stages) {
      if (now < stage.leavingAt + 6) continue;
      stage.out.disconnect();
      this.stages.delete(id);
    }
  }

  private note(cue: Cue): void {
    const { instrument } = BANDS[cue.band].parts[cue.part]!;
    const { clip, rate } = sampleFor(instrument, cue.midi);
    const buffer = this.bank.pick(clip);
    if (!buffer) throw new Error(`The ${cue.band} band is playing before its ${clip} is there`);
    const { ctx } = this.mixer;
    const { release } = INSTRUMENTS[instrument];
    const at = Math.max(cue.time, ctx.currentTime);
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate });
    if (cue.scoop) {
      source.detune.setValueAtTime(cue.scoop, at);
      source.detune.linearRampToValueAtTime(0, at + 0.07);
    }
    const gain = new GainNode(ctx, { gain: cue.velocity ** 1.5 });
    gain.gain.setTargetAtTime(0, at + cue.seconds, release / 3);
    source.connect(gain).connect(this.stage(cue.band).channels[cue.part]!);
    source.start(at);
    source.stop(at + cue.seconds + release * 2);
    this.sounding++;
    source.onended = () => { this.sounding--; gain.disconnect(); };
  }

  get counts(): { notes: number; stages: number } { return { notes: this.sounding, stages: this.stages.size }; }
}
