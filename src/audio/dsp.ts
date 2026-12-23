/**
 * The workbench: plain functions that make and change Float32Arrays. Mono, SR samples per second, no Web Audio, so
 * everything here runs in Node, in a worker and in tests alike.
 */
import { clamp } from '../math.ts';

/** One rate for every buffer AND for the AudioContext: what the consoles of the time ran at, and a third less work than 48k. */
export const SR = 32000;

export type Rng = () => number;
/** A value over time (seconds). */
export type Curve = (t: number) => number;

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const between = (r: Rng, a: number, b: number): number => a + (b - a) * r();
export function pick<T>(r: Rng, from: readonly T[]): T {
  if (!from.length) throw new Error('pick() from an empty list');
  return from[Math.floor(r() * from.length)]!;
}
export const dB = (v: number): number => 10 ** (v / 20);
export const midiHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const cents = (c: number): number => 2 ** (c / 1200);

/** Straight lines between points; flat outside them. */
export function curve(...points: [t: number, v: number][]): Curve {
  return t => {
    if (t <= points[0]![0]) return points[0]![1];
    for (let i = 1; i < points.length; i++) {
      const [t1, v1] = points[i]!;
      if (t < t1) {
        const [t0, v0] = points[i - 1]!;
        return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
      }
    }
    return points[points.length - 1]![1];
  };
}
/** The same in ratios: for pitch and for anything that decays. Values must be positive. */
export function glide(...points: [t: number, v: number][]): Curve {
  const inner = curve(...points.map(([t, v]): [number, number] => [t, Math.log(v)]));
  return t => Math.exp(inner(t));
}
/** Attack, then exponential decay with the given time constant. */
export const hit = (attack: number, tau: number): Curve => t => (t < attack ? t / attack : Math.exp(-(t - attack) / tau));
const asCurve = (v: number | Curve): Curve => (typeof v === 'number' ? () => v : v);

// ---------------------------------------------------------------- making

export const silence = (sec: number): Float32Array<ArrayBuffer> => new Float32Array(Math.max(1, Math.round(sec * SR)));

export function make(sec: number, fn: (t: number, i: number) => number): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  for (let i = 0; i < out.length; i++) out[i] = fn(i / SR, i);
  return out;
}

/** A curve sampled every 16th sample with straight lines between: as good as every sample, for a tenth of the work. */
function ride(c: number | Curve, n: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n);
  if (typeof c === 'number') return out.fill(c);
  let v = c(0);
  for (let i = 0; i < n; i += 16) {
    const next = c((i + 16) / SR);
    const end = Math.min(16, n - i);
    for (let k = 0; k < end; k++) out[i + k] = v + ((next - v) * k) / 16;
    v = next;
  }
  return out;
}

export function noise(sec: number, r: Rng, amp: number | Curve = 1): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  const a = ride(amp, out.length);
  for (let i = 0; i < out.length; i++) out[i] = (r() * 2 - 1) * a[i]!;
  return out;
}

export function sine(sec: number, freq: number | Curve, amp: number | Curve = 1): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  const f = ride(freq, out.length);
  const a = ride(amp, out.length);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    phase += f[i]! / SR;
    out[i] = Math.sin(phase * 2 * Math.PI) * a[i]!;
  }
  return out;
}

/**
 * One cycle built from harmonic strengths and played round and round. Harmonics that would pass 0.42 * SR at the highest
 * frequency asked for are left out, so nothing aliases.
 */
export function wave(sec: number, freq: number | Curve, harmonics: readonly number[], amp: number | Curve = 1): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  const f = ride(freq, out.length);
  const a = ride(amp, out.length);
  let top = 0;
  for (const v of f) if (v > top) top = v;
  const N = 2048;
  const table = new Float32Array(N + 1);
  harmonics.forEach((h, k) => {
    if (h === 0 || (k + 1) * top > 0.42 * SR) return;
    // Spread phases: a peaky pile-up of cosines wastes headroom.
    const phase = k * k * 0.7;
    for (let i = 0; i <= N; i++) table[i]! += h * Math.sin((2 * Math.PI * (k + 1) * i) / N + phase);
  });
  let phase = 0;
  for (let n = 0; n < out.length; n++) {
    phase += f[n]! / SR;
    phase -= Math.floor(phase);
    const x = phase * N;
    const i = Math.floor(x);
    out[n] = (table[i]! + (table[i + 1]! - table[i]!) * (x - i)) * a[n]!;
  }
  return out;
}
/** Harmonic strengths 1 .. n from a formula. */
export const harmonics = (n: number, fn: (k: number) => number): number[] => Array.from({ length: n }, (_, i) => fn(i + 1));

/** Struck things: decaying sine modes, [frequency, time constant, strength]. */
export function modes(sec: number, list: readonly (readonly [f: number, tau: number, amp: number])[], bend: number | Curve = 1): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  const b = ride(bend, out.length);
  for (const [f, tau, amp] of list) {
    if (f > 0.45 * SR) continue;
    const loss = Math.exp(-1 / (tau * SR));
    let level = amp;
    let phase = 0;
    for (let i = 0; i < out.length && level > 1e-5; i++) {
      phase += (f * b[i]!) / SR;
      out[i]! += Math.sin(phase * 2 * Math.PI) * level * (i < 26 ? i / 26 : 1);
      level *= loss;
    }
  }
  return out;
}

/** Plucked string (Karplus-Strong). `bright` 0..1 is how much top the pluck has, `tau` the ring in seconds, `at` where along the string it is plucked. */
export function pluck(sec: number, freq: number, r: Rng, { bright, tau, at }: { bright: number; tau: number; at: number }): Float32Array<ArrayBuffer> {
  const period = SR / freq;
  const n = Math.floor(period - 0.5);
  const frac = period - 0.5 - n;
  const stretch = (1 - frac) / (1 + frac);
  const line = new Float32Array(n + 1);
  let low = 0;
  const k = 0.12 + 0.88 * bright;
  for (let i = 0; i < line.length; i++) { low += k * ((r() * 2 - 1) - low); line[i] = low; }
  let mean = 0;
  for (const v of line) mean += v / line.length;
  const comb = Math.max(1, Math.round(at * line.length));
  const start = line.map((v, i) => v - mean - (line[(i + comb) % line.length]! - mean));
  const loss = Math.exp(-1 / (freq * tau));
  const delay = start.slice();
  let pos = 0, last = 0, apIn = 0, apOut = 0;
  return make(sec, () => {
    const x = delay[pos]!;
    const averaged = 0.5 * (x + last);
    last = x;
    const y = stretch * (averaged - apOut) + apIn;
    apIn = averaged;
    apOut = y;
    delay[pos] = y * loss;
    pos = (pos + 1) % n;
    return x;
  });
}

// ---------------------------------------------------------------- filters

type FilterType = 'low' | 'high' | 'band' | 'peak' | 'shelfHigh';

export class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private z1 = 0; private z2 = 0;
  /** Cookbook formulas. `band` has 0 dB at its centre. `gain` in dB is for peak and shelf only. */
  set(type: FilterType, freq: number, q: number, gain = 0): this {
    const w = (2 * Math.PI * clamp(freq, 8, 0.48 * SR)) / SR;
    const c = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    const A = 10 ** (gain / 40);
    let b0: number, b1: number, b2: number, a0 = 1 + alpha, a1 = -2 * c, a2 = 1 - alpha;
    switch (type) {
      case 'low': b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; break;
      case 'high': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; break;
      case 'band': b0 = alpha; b1 = 0; b2 = -alpha; break;
      case 'peak':
        b0 = 1 + alpha * A; b1 = -2 * c; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a2 = 1 - alpha / A; break;
      case 'shelfHigh': {
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * (A + 1 + (A - 1) * c + s); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - s);
        a0 = A + 1 - (A - 1) * c + s; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - s;
      }
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x: number): number {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

/** A filtered copy. The frequency may move; it is re-read every 32 samples. */
export function filter(buf: Float32Array, type: FilterType, freq: number | Curve, q = 0.7, gain = 0): Float32Array<ArrayBuffer> {
  const out = new Float32Array(buf.length);
  const bq = new Biquad();
  if (typeof freq === 'number') bq.set(type, freq, q, gain);
  for (let i = 0; i < buf.length; i++) {
    if (typeof freq !== 'number' && i % 32 === 0) bq.set(type, freq(i / SR), q, gain);
    out[i] = bq.run(buf[i]!);
  }
  return out;
}

// ---------------------------------------------------------------- changing

/** Mixes src into dst from `at` seconds; what sticks out past the end of dst is cut off. */
export function add(dst: Float32Array, src: Float32Array, at: number, gain = 1): void {
  const from = Math.round(at * SR);
  const n = Math.min(src.length, dst.length - from);
  for (let i = Math.max(0, -from); i < n; i++) dst[from + i]! += src[i]! * gain;
}
/** Layers of [buffer, start, gain] in a buffer just long enough. */
export function layer(...parts: [buf: Float32Array, at?: number, gain?: number][]): Float32Array<ArrayBuffer> {
  let end = 0;
  for (const [buf, at = 0] of parts) end = Math.max(end, at + buf.length / SR);
  const out = silence(end);
  for (const [buf, at = 0, gain = 1] of parts) add(out, buf, at, gain);
  return out;
}
export const join = (...parts: Float32Array[]): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
export function shape(buf: Float32Array, amp: Curve): Float32Array<ArrayBuffer> {
  const a = ride(amp, buf.length);
  return a.map((v, i) => v * buf[i]!);
}
export const cut = (buf: Float32Array, from: number, to: number): Float32Array<ArrayBuffer> => fade(buf.slice(Math.round(from * SR), Math.round(to * SR)), 0.002, 0.004);

/** Plays the buffer at another speed, which may change: smaller drums, slides on a string, voices that wobble. `rate` is over OUTPUT time. */
export function varispeed(buf: Float32Array, rate: number | Curve): Float32Array<ArrayBuffer> {
  const r = asCurve(rate);
  const out: number[] = [];
  let pos = 0;
  while (pos < buf.length - 1) {
    const i = Math.floor(pos);
    out.push(buf[i]! + (buf[i + 1]! - buf[i]!) * (pos - i));
    const step = r(out.length / SR);
    if (step <= 0) throw new Error(`varispeed(): a speed of ${step} never gets to the end`);
    pos += step;
  }
  return Float32Array.from(out);
}

/** In place: no clicks at the ends. */
export function fade<T extends Float32Array>(buf: T, inSec: number, outSec: number): T {
  const a = Math.min(buf.length, Math.round(inSec * SR));
  const b = Math.min(buf.length, Math.round(outSec * SR));
  for (let i = 0; i < a; i++) buf[i]! *= i / a;
  for (let i = 0; i < b; i++) buf[buf.length - 1 - i]! *= i / b;
  return buf;
}

export const saturate = (buf: Float32Array, drive: number): Float32Array<ArrayBuffer> => new Float32Array(buf).map(v => Math.tanh(v * drive) / Math.tanh(drive));
/** A small room: four feedback delays of unrelated lengths. Adds a tail of `sec`. */
export function room(buf: Float32Array, sec: number, wet: number, tone = 3500): Float32Array<ArrayBuffer> {
  const out = new Float32Array(buf.length + Math.round(sec * SR));
  out.set(buf);
  const input = filter(join(buf, silence(sec)), 'low', tone);
  for (const ms of [29.7, 37.1, 41.1, 53.3]) {
    const n = Math.round((ms / 1000) * SR);
    const feedback = 10 ** ((-3 * ms) / 1000 / sec);
    const line = new Float32Array(n);
    let low = 0;
    for (let i = 0; i < out.length; i++) {
      const y = line[i % n]!;
      low += 0.6 * (y - low);
      line[i % n] = input[i]! + low * feedback;
      out[i]! += y * wet * 0.4;
    }
  }
  return fade(out, 0, sec * 0.3);
}

/** Folds the last `overlap` seconds over the beginning with an equal-power cross-fade, so that the result loops without a seam. */
export function seamless(buf: Float32Array, overlap: number): Float32Array<ArrayBuffer> {
  const n = Math.round(overlap * SR);
  const out = buf.slice(0, buf.length - n) as Float32Array<ArrayBuffer>;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * (Math.PI / 2);
    out[i] = buf[i]! * Math.sin(x) + buf[buf.length - n + i]! * Math.cos(x);
  }
  return out;
}

// ---------------------------------------------------------------- measuring and levelling

/** The loudness filter of ITU-R BS.1770, worked out for our sample rate. */
function kWeighted(buf: Float32Array): Float32Array {
  const shelf = new Biquad().set('shelfHigh', 1681.97, 0.7072, 4);
  const high = new Biquad().set('high', 38.14, 0.5);
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = high.run(shelf.run(buf[i]!));
  return out;
}

/** Loudness in LUFS of the loudest stretch of `window` seconds (or of the whole thing when that is shorter: a short sound is not quieter for being short). */
export function loudest(buf: Float32Array, window = 0.2): number {
  const k = kWeighted(buf);
  const n = Math.min(k.length, Math.round(window * SR));
  let sum = 0;
  let best = 0;
  for (let i = 0; i < k.length; i++) {
    sum += k[i]! ** 2;
    if (i >= n) sum -= k[i - n]! ** 2;
    if (i >= n - 1) best = Math.max(best, sum / n);
  }
  return -0.691 + 10 * Math.log10(best);
}
export function peak(buf: Float32Array): number {
  let top = 0;
  for (const v of buf) top = Math.max(top, Math.abs(v));
  return top;
}

/** Loudness every clip is brought to, so that mix levels elsewhere are plain dB against the music. */
export const REFERENCE = -18;

/**
 * Finishing for every clip: no DC, no clicks at the ends, REFERENCE loudness. Spiky sounds that would need more than
 * full scale for that have their spikes rounded off instead.
 */
export function finish(buf: Float32Array): Float32Array<ArrayBuffer> {
  const clean = filter(buf, 'high', 28, 0.7);
  // Nobody hears the last echoes of an echo, and they cost memory.
  const floor = peak(clean) * 0.0015;
  let end = clean.length;
  while (end > 1 && Math.abs(clean[end - 1]!) < floor) end--;
  const out = fade(clean.slice(0, end), 0.002, 0.012);
  const gain = dB(REFERENCE - loudest(out));
  if (!Number.isFinite(gain)) throw new Error('finish(): the buffer is silent or broken');
  return out.map(v => soft(v * gain));
}
/** Loops have no ends to fade, and must stay seamless: level only. */
export function finishLoop(buf: Float32Array): Float32Array<ArrayBuffer> {
  let mean = 0;
  for (const v of buf) mean += v / buf.length;
  const flat = new Float32Array(buf).map(v => v - mean);
  const gain = dB(REFERENCE - loudest(flat, 1));
  if (!Number.isFinite(gain)) throw new Error('finishLoop(): the buffer is silent or broken');
  return flat.map(v => soft(v * gain));
}
/** Straight up to 0.6, then bends towards 0.95 and never reaches it. */
const soft = (v: number): number => {
  const a = Math.abs(v);
  return a <= 0.6 ? v : Math.sign(v) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35));
};
