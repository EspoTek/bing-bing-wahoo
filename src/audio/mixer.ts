/**
 * The Web Audio graph and everything that plays into it.
 *
 *   hero fx npc place blj -> world (muffle) -> gate -+-> sound volume -> limiter -+-> ceiling
 *   ui ----------------------------------------------+                            |
 *   band -> duck -> muffle -> music volume ---------------------------------------+
 *
 * The limiter is for the sounds alone: however loud they get, the band does not budge.
 */
import type { Bank } from './bank.ts';
import { clipFor, type ClipId } from './clips.ts';
import { clamp } from '../math.ts';
import { dB } from './dsp.ts';

type Bus = 'hero' | 'fx' | 'npc' | 'place' | 'blj' | 'ui';
/** How many sounds may overlap on each bus. One more, and the oldest goes. */
const CAP: Record<Bus, number> = { hero: 2, fx: 14, npc: 5, place: 4, blj: 4, ui: 3 };

/** Level of each bus in dB. The hero is a little in front of the band, everybody else beside it. */
const BALANCE: Record<Bus, number> = { hero: 1.5, fx: 1, npc: 2.5, place: 0, blj: 0, ui: 0 };
const BAND_LEVEL = -0.5;

export interface PlayOptions {
  bus: Bus;
  /** On top of the clip's own level. */
  db?: number;
  rate?: number;
  pan?: number;
  /** Seconds from now. */
  delay?: number;
  /** Cut off after this long. */
  seconds?: number;
}
export interface Voice { stop(fade?: number): void; readonly bus: Bus; readonly startsAt: number; readonly endsAt: number }
interface Loop { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode; level: number; rate: number; side: number; wanted: boolean }

/** Volume sliders feel even when the level goes with their square. */
const taper = (v: number): number => v * v;

export class Mixer {
  readonly ctx: BaseAudioContext;
  private readonly bank: Bank;
  private readonly buses: Record<Bus, GainNode>;
  /** The band plays into this. */
  readonly band: GainNode;
  private readonly duckGain: GainNode;
  private readonly bandMuffle: BiquadFilterNode;
  private readonly world: BiquadFilterNode;
  private readonly worldGate: GainNode;
  private readonly soundVolume: GainNode;
  private readonly musicVolume: GainNode;
  private readonly voices = new Set<Voice>();
  private readonly loops = new Map<string, Loop>();
  private readonly settings = new Map<AudioParam, number>();

  constructor(ctx: BaseAudioContext, bank: Bank) {
    this.ctx = ctx;
    this.bank = bank;
    const gain = (value: number, ...to: AudioNode[]): GainNode => {
      const node = new GainNode(ctx, { gain: value });
      for (const target of to) node.connect(target);
      return node;
    };
    // Straight up to -3 dB, then bends; nothing leaves above -1.2 dBFS whatever arrives. Input is halved, so it takes +6 dB before it is flat.
    const curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 2; const a = Math.abs(x); return a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.17 * Math.tanh((a - 0.7) / 0.17)); });
    const ceiling = new WaveShaperNode(ctx, { curve });
    ceiling.connect(ctx.destination);
    const mix = gain(0.5, ceiling);
    const THRESHOLD = -10, RATIO = 14;
    // The compressor node turns itself up by 0.6 of the reduction it would give a full-scale signal. Take that back.
    const makeup = -0.6 * THRESHOLD * (1 - 1 / RATIO);
    const limiter = new DynamicsCompressorNode(ctx, { threshold: THRESHOLD, knee: 0, ratio: RATIO, attack: 0.002, release: 0.16 });
    limiter.connect(gain(dB(-makeup), mix));

    this.soundVolume = gain(1, limiter);
    this.musicVolume = gain(1, mix);
    this.worldGate = gain(1, this.soundVolume);
    this.world = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 15000, Q: 0.5 });
    this.world.connect(this.worldGate);
    this.bandMuffle = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 15000, Q: 0.5 });
    this.bandMuffle.connect(this.musicVolume);
    this.duckGain = gain(1, this.bandMuffle);
    this.band = gain(dB(BAND_LEVEL), this.duckGain);
    const bus = (name: Bus, to: AudioNode): GainNode => gain(dB(BALANCE[name]), to);
    this.buses = {
      hero: bus('hero', this.world), fx: bus('fx', this.world), npc: bus('npc', this.world), place: bus('place', this.world), blj: bus('blj', this.world), ui: bus('ui', this.soundVolume),
    };
  }

  // -------------------------------------------------------------- one-shots

  /** Plays one take. null when there is none yet. */
  play(id: ClipId, { bus, db = 0, rate = 1, pan = 0, delay = 0, seconds }: PlayOptions): Voice | null {
    const buffer = this.bank.pick(id);
    if (!buffer) return null;
    const { ctx } = this;
    const speed = clamp(rate, 0.1, 8);
    const start = ctx.currentTime + delay;
    const length = Math.min(buffer.duration / speed, seconds ?? Infinity);
    const level = dB(clipFor(id).db + db);
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: speed });
    const gain = new GainNode(ctx, { gain: level });
    source.connect(gain);
    let last: AudioNode = gain;
    if (pan) last = gain.connect(new StereoPannerNode(ctx, { pan: clamp(pan, -1, 1) }));
    last.connect(this.buses[bus]);
    if (seconds !== undefined) {
      gain.gain.setValueAtTime(level, Math.max(start, start + length - 0.012));
      gain.gain.linearRampToValueAtTime(0, start + length);
    }
    source.start(start);
    source.stop(start + length + 0.01);
    const voice: Voice = {
      bus, startsAt: start, endsAt: start + length,
      stop: (fade = 0.03) => {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
        source.stop(ctx.currentTime + fade * 1.5);
        this.voices.delete(voice);
      },
    };
    source.onended = () => { this.voices.delete(voice); last.disconnect(); };
    const others = [...this.voices].filter(v => v.bus === bus);
    if (others.length >= CAP[bus]) others.reduce((a, b) => (b.endsAt < a.endsAt ? b : a)).stop();
    this.voices.add(voice);
    return voice;
  }

  // -------------------------------------------------------------- loops

  /**
   * "This should be sounding now." Call every frame for as long as that is so; a loop that is not asked for before
   * endFrame() fades out and goes, and so does one below -50 dB, where there is nothing to hear.
   */
  hold(key: string, id: ClipId, { bus, db = 0, rate = 1, pan = 0 }: Omit<PlayOptions, 'delay' | 'seconds'>): void {
    if (db < -50) return;
    const { ctx } = this;
    let loop = this.loops.get(key);
    const speed = clamp(rate, 0.05, 16);
    if (!loop) {
      const buffer = this.bank.pick(id);
      const from = clipFor(id).loopFrom;
      if (from === undefined) throw new Error(`${id} is not a loop`);
      if (!buffer) return;
      const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: from, loopEnd: buffer.duration, playbackRate: speed });
      const gain = new GainNode(ctx, { gain: 0 });
      const panner = new StereoPannerNode(ctx, { pan });
      source.connect(gain).connect(panner).connect(this.buses[bus]);
      source.start(ctx.currentTime, 0);
      loop = { source, gain, pan: panner, level: 0, rate: speed, side: pan, wanted: true };
      this.loops.set(key, loop);
    }
    loop.wanted = true;
    const level = dB(clipFor(id).db + db);
    if (Math.abs(level - loop.level) > 0.04 * loop.level) { loop.level = level; loop.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.05); }
    if (Math.abs(speed / loop.rate - 1) > 0.01) { loop.rate = speed; loop.source.playbackRate.setTargetAtTime(speed, ctx.currentTime, 0.04); }
    if (Math.abs(pan - loop.side) > 0.03) { loop.side = pan; loop.pan.pan.setTargetAtTime(clamp(pan, -1, 1), ctx.currentTime, 0.06); }
  }

  endFrame(): void {
    const now = this.ctx.currentTime;
    for (const [key, loop] of this.loops) {
      if (loop.wanted) { loop.wanted = false; continue; }
      loop.gain.gain.setTargetAtTime(0, now, 0.05);
      loop.source.stop(now + 0.4);
      loop.source.onended = () => loop.pan.disconnect();
      this.loops.delete(key);
    }
  }
  /** Cuts a loop short, for things that end with a bang. */
  cut(key: string): void {
    const loop = this.loops.get(key);
    if (!loop) return;
    loop.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    loop.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.004);
    loop.source.stop(this.ctx.currentTime + 0.04);
    loop.source.onended = () => loop.pan.disconnect();
    this.loops.delete(key);
  }

  // -------------------------------------------------------------- the room

  /** Moves a setting smoothly, and only when it changes: automation lists must not grow with every frame. */
  private turn(param: AudioParam, value: number, tau: number): void {
    if (this.settings.get(param) === value) return;
    this.settings.set(param, value);
    param.setTargetAtTime(value, this.ctx.currentTime, tau);
  }

  setVolumes({ master, music, sound }: { master: number; music: number; sound: number }): void {
    this.turn(this.soundVolume.gain, taper(master) * taper(sound), 0.03);
    this.turn(this.musicVolume.gain, taper(master) * taper(music), 0.03);
  }

  /** Where the ears are: `muffled` is 0 for open air to 1 for inside somebody. Paused, the band goes on behind a wall and the world is quiet. */
  setRoom({ muffled, paused }: { muffled: number; paused: boolean }): void {
    this.turn(this.world.frequency, Math.round(15000 * 0.035 ** muffled), 0.08);
    this.turn(this.worldGate.gain, paused ? 0 : 1, 0.05);
    this.turn(this.bandMuffle.frequency, paused ? 420 : Math.round(15000 * 0.05 ** muffled), 0.15);
  }

  /** Turns the band down a little for something more important, and up again. */
  duck(db: number, seconds: number): void {
    const { gain } = this.duckGain;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(dB(db), now, 0.09);
    gain.setTargetAtTime(1, now + seconds, 0.45);
  }

  get counts(): { voices: number; loops: number } { return { voices: this.voices.size, loops: this.loops.size }; }
}
