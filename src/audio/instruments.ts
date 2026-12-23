/** The band. Every instrument is sampled at a few pitches; the player bends the nearest one. */
import { HERO, bubbles } from './cast.ts';
import { burp } from './effects.ts';
import { once, type Clip } from './clip.ts';
import {
  SR, add, between, cents, curve, filter, glide, harmonics, hit, layer, midiHz, modes, noise, pluck, room, saturate, shape, silence, sine, varispeed, wave, type Rng,
} from './dsp.ts';
import { speak } from './voice.ts';

interface Instrument {
  /** MIDI notes that are really recorded. */
  roots: readonly number[];
  /** Seconds from key-up to silence. */
  release: number;
  render(midi: number, r: Rng): Float32Array;
}
const seed = (r: Rng): number => Math.floor(r() * 2 ** 31);
/** Vibrato that a player only remembers to add after a moment. */
const lateVibrato = (hz: number, depth: number, after = 0.25) => (t: number): number => cents(depth * Math.sin(2 * Math.PI * hz * t) * Math.min(1, Math.max(0, (t - after) * 4)));

function reed(midi: number, r: Rng, sec: number, spec: number[], detune: number[], tone: number, breath: number): Float32Array<ArrayBuffer> {
  const f = midiHz(midi);
  const amp = curve([0, 0], [0.025, 1], [0.2, 0.85], [sec, 0.75]);
  const vib = lateVibrato(5.3, 11);
  return layer(
    ...detune.map((d): [Float32Array, number, number] => [filter(wave(sec, t => f * vib(t) * cents(d), spec, amp), 'low', tone), 0, 1 / detune.length]),
    [filter(noise(sec, r, t => amp(t) * breath), 'band', f * 3, 0.8), 0, 1],
  );
}

const melodic = {
  tuba: {
    roots: [31, 40, 49, 57], release: 0.05,
    render: (midi, r) => {
      const f = midiHz(midi);
      const sec = 1.25;
      const puffed = wave(sec, t => f * (1 - 0.035 * Math.exp(-t / 0.02)) * lateVibrato(4.5, 14)(t), harmonics(22, k => k ** -0.85), curve([0, 0], [0.018, 1], [0.12, 0.8], [sec, 0.45]));
      return layer([filter(puffed, 'low', glide([0, 350], [0.03, 1500], [0.2, 700], [sec, 420]), 0.9)], [filter(noise(0.05, r, hit(0.004, 0.015)), 'band', 700, 1), 0, 0.35]);
    },
  },
  bass: { roots: [31, 40, 49], release: 0.05, render: (midi, r) => layer([filter(pluck(0.7, midiHz(midi), r, { bright: 0.35, tau: 0.5, at: 0.2 }), 'low', 1300)], [sine(0.7, midiHz(midi), hit(0.004, 0.25)), 0, 0.35]) },
  banjo: {
    roots: [53, 60, 67, 74, 81], release: 0.04,
    render: (midi, r) => {
      const string = pluck(0.7, midiHz(midi), r, { bright: 0.85, tau: 0.16, at: 0.13 });
      // The skin of the drum it is stretched over.
      return layer([filter(filter(string, 'peak', 720, 1.2, 7), 'low', 5200)], [modes(0.08, [[310, 0.012, 0.25], [540, 0.008, 0.2]])]);
    },
  },
  pizz: {
    roots: [36, 45, 54, 63, 72, 81], release: 0.06,
    render: (midi, r) => filter(filter(pluck(0.55, midiHz(midi), r, { bright: 0.3, tau: 0.11, at: 0.27 }), 'peak', 290, 1.5, 5), 'low', 2600),
  },
  guitar: {
    // Through a small amplifier with a spring in it, on a boat.
    roots: [43, 52, 61, 70, 79], release: 0.07,
    render: (midi, r) => {
      const string = saturate(filter(pluck(1.3, midiHz(midi), r, { bright: 0.75, tau: 0.45, at: 0.08 }), 'peak', 2300, 1, 5), 1.6);
      return room(shape(filter(string, 'low', 4200), t => 0.8 + 0.2 * Math.sin(2 * Math.PI * 6.5 * t)), 0.35, 0.45, 3200);
    },
  },
  marimba: { roots: [43, 53, 63, 73, 83, 93], release: 0.12, render: (midi, r) => { const f = midiHz(midi); const tau = 0.34 * (f / 220) ** -0.55; return layer([modes(Math.min(1.1, 3.3 * tau), [[f, tau, 1], [f * 3.93, 0.045, 0.3], [f * 9.6, 0.012, 0.12]])], [filter(noise(0.012, r, hit(0.001, 0.004)), 'low', 1800), 0, 0.5]); } },
  vibes: { roots: [57, 66, 75, 84], release: 0.25, render: midi => { const f = midiHz(midi); return shape(modes(1.7, [[f, 0.75, 1], [f * 4, 0.16, 0.16], [f * 10.1, 0.02, 0.06]]), t => 1 - 0.22 * (0.5 - 0.5 * Math.cos(2 * Math.PI * 5 * t))); } },
  musicbox: { roots: [72, 81, 90, 99], release: 0.3, render: (midi, r) => { const f = midiHz(midi) * cents(between(r, -3, 3)); return layer([modes(1.5, [[f, 0.5, 1], [f * 2.02, 0.2, 0.2], [f * 5.4, 0.04, 0.16]])], [modes(0.05, [[2700, 0.005, 0.15], [1100, 0.006, 0.2]])]); } },
  kazoo: {
    roots: [57, 65, 73, 81], release: 0.035,
    render: (midi, r) => {
      // Humming ("doo") behind a sheet of greaseproof paper.
      const f = midiHz(midi);
      const sec = 0.85;
      const flutter = curve(...Array.from({ length: 34 }, (_, i): [number, number] => [i * 0.026, 1 + between(r, -0.006, 0.006)]));
      const amp = curve([0, 0], [0.02, 1], [0.09, 0.82], [sec, 0.8]);
      const buzz = wave(sec, t => f * flutter(t) * lateVibrato(5.8, 28)(t), harmonics(24, k => (k < 4 ? 0.8 : 1) * k ** -0.55), amp);
      const paper = saturate(buzz, 1.7);
      return filter(layer([filter(paper, 'peak', 780, 1.1, 6), 0, 0.6], [filter(paper, 'band', 1650, 1.6), 0, 0.7], [filter(noise(sec, r, amp), 'band', 2400, 1), 0, 0.05]), 'low', 3400);
    },
  },
  clarinet: {
    roots: [46, 55, 64, 73, 82], release: 0.05,
    render: (midi, r) => reed(midi, r, 1.4, [1, 0.03, 0.62, 0.05, 0.42, 0.09, 0.22, 0.12, 0.13, 0.08, 0.06, 0.04], [0], 3000, 0.02),
  },
  trumpet: {
    // With the mute in, saying "wah".
    roots: [58, 67, 76, 85], release: 0.04,
    render: (midi, r) => {
      const f = midiHz(midi);
      const brass = wave(1.1, t => f * (1 - 0.025 * Math.exp(-t / 0.018)) * lateVibrato(5.6, 17)(t), harmonics(20, k => (k < 3 ? 0.5 : 1) * k ** -0.5), curve([0, 0], [0.015, 1], [0.12, 0.7], [1.1, 0.6]));
      return layer([filter(brass, 'band', glide([0, 700], [0.09, 1700], [1.1, 1350]), 1.5), 0, 1.4], [filter(brass, 'low', 900), 0, 0.3], [filter(noise(0.04, r, hit(0.004, 0.012)), 'band', 1500, 1), 0, 0.2]);
    },
  },
  brass: {
    // Three men who arrived separately.
    roots: [46, 55, 64, 73], release: 0.07,
    render: (midi, r) => layer(...[-7, 1, 8].map((off, i): [Float32Array, number, number] => {
      const f = midiHz(midi) * cents(off);
      const sec = 1.1;
      return [filter(wave(sec, t => f * (1 - 0.03 * Math.exp(-t / 0.025)) * lateVibrato(4.9 + i * 0.4, 10)(t), harmonics(24, k => k ** -0.8), curve([0, 0], [0.03, 1], [0.15, 0.78], [sec, 0.72])), 'low', glide([0, 500], [0.06, 3000], [0.3, 1900], [sec, 1700]), 0.8), i * between(r, 0, 0.012), 0.4];
    })),
  },
  accordion: { roots: [46, 57, 68, 79, 87], release: 0.06, render: (midi, r) => reed(midi, r, 1.4, harmonics(16, k => k ** -0.75 * (k % 3 === 0 ? 0.6 : 1)), [-9, 0, 10], 3300, 0.01) },
  organ: {
    roots: [48, 60, 72, 84], release: 0.08,
    render: (midi, r) => { const f = midiHz(midi); return layer([shape(wave(2.1, f / 2, [0.7, 1, 0.55, 0.8, 0, 0.35, 0, 0.45, 0, 0.1, 0, 0.25]), t => Math.min(1, t / 0.006) * (0.9 + 0.1 * Math.sin(2 * Math.PI * 6.1 * t)))], [filter(noise(0.02, r, hit(0.001, 0.005)), 'band', 1900, 1), 0, 0.3]); },
  },
  whistle: {
    roots: [70, 79, 88], release: 0.09,
    render: (midi, r) => { const f = midiHz(midi); const amp = curve([0, 0], [0.05, 1], [1.4, 0.85]); const line = (t: number): number => f * (1 - 0.03 * Math.exp(-t / 0.03)) * lateVibrato(5.1, 26, 0.18)(t); return layer([sine(1.4, line, amp)], [sine(1.4, t => 2 * line(t), t => 0.05 * amp(t))], [filter(noise(1.4, r, amp), 'band', f, 6), 0, 0.25]); },
  },
  choir: {
    roots: [57, 65, 73], release: 0.35,
    render: (midi, r) => room(shape(layer(...[0, 1, 2].map((i): [Float32Array, number, number] => [
      speak({ ...HERO, f0: midiHz(midi) * cents([-8, 5, 12][i]!), size: 0.95 + i * 0.07, breath: 0.4, rough: 0.05, bite: 9, vibrato: [4.6 + i * 0.5, 24] }, ['@1 o2300 @1', '@1 u2300 @1', '@1 A2300 @1'][i]!, seed(r)), 0, 0.5])), curve([0, 0], [0.16, 1], [2.3, 0.8])), 0.6, 0.4),
  },
  /** The preset called "Fantasy Sax". Down the telephone. */
  keys: {
    roots: [64, 74, 84], release: 0.03,
    render: midi => { const f = midiHz(midi); const sec = 1.3; return phone(wave(sec, t => f * cents(16 * Math.sin(2 * Math.PI * 5.5 * t)), harmonics(16, k => Math.sin(Math.PI * k * 0.2) / k), curve([0, 0], [0.004, 1], [0.1, 0.65], [sec, 0.55]))); },
  },
  epiano: {
    roots: [50, 60, 70, 80], release: 0.05,
    render: midi => { const f = midiHz(midi); let p = 0, m = 0; const env = hit(0.003, 0.45); return phone(shape(silence(1.3), () => 0).map((_, i) => { const t = i / SR; p += f / SR; m += f / SR; return Math.sin(2 * Math.PI * p + 1.7 * Math.exp(-t * 6) * Math.sin(2 * Math.PI * m)) * env(t); })); },
  },
  /** Somebody singing the bass line at the bottom of a swimming pool. */
  gargle: {
    roots: [52, 62, 72], release: 0.08,
    render: (midi, r) => layer([filter(speak({ ...HERO, f0: midiHz(midi), size: 0.95, rough: 0.2, bite: 10, slur: 2 }, '@0.97 l50 @1 u1450 @0.99', seed(r)).map((v, i) => v * (0.62 + 0.38 * Math.sin(2 * Math.PI * 9.5 * (i / SR) + Math.sin(i / 2900)))), 'low', 1300)], [bubbles(1.45, r, 13, 220, 700), 0, 0.06]),
  },
  burpbass: { roots: [30, 38, 46], release: 0.08, render: (midi, r) => { const f = midiHz(midi); return layer([speak({ f0: f, size: 0.8, breath: 0.3, rough: 0.55, nasal: 0, tilt: 2500, bite: 12, vibrato: [8, 30], slur: 2 }, '@0.95 g30 @1 ~0.3 o260 A280 ~0 @0.9 !0', seed(r)), 0, 0.5], [sine(0.5, glide([0, f * 1.1], [0.05, f]), hit(0.01, 0.18)), 0, 0.7]); } },
  /** For the end of the world: the hero, in tune. */
  bing: { roots: [62, 71, 80, 89], release: 0.05, render: (midi, r) => speak({ ...HERO, f0: midiHz(midi), rough: 0.03, vibrato: [6, 20] }, '@0.98 b25 I120 @1 N260 @1 I160 N500 @0.98', seed(r)) },
} satisfies Record<string, Instrument>;

/** 300 to 3400 Hz: you are number four in the queue. */
const phone = (buf: Float32Array): Float32Array<ArrayBuffer> => filter(filter(buf, 'high', 330, 0.8), 'low', 3400, 0.8);

const drum = (render: (r: Rng) => Float32Array): Instrument => ({ roots: [60], release: 0.2, render: (_, r) => render(r) });
const knock = (r: Rng, f: number): Float32Array<ArrayBuffer> => layer([modes(0.14, [[f, 0.02, 1], [f * 1.7, 0.012, 0.4]])], [filter(noise(0.008, r), 'low', 2500), 0, 0.3]);
const snare = (r: Rng): Float32Array<ArrayBuffer> => layer([modes(0.16, [[188, 0.03, 1], [331, 0.02, 0.5]])], [filter(noise(0.17, r, hit(0.001, 0.045)), 'band', 1900, 0.5), 0, 1.1]);
const drums = {
  kick: drum(r => layer([sine(0.22, glide([0, 150], [0.05, 62], [0.2, 48]), hit(0.002, 0.07))], [filter(noise(0.01, r), 'low', 1500), 0, 0.3])),
  snare: drum(snare),
  hat: drum(r => filter(filter(noise(0.06, r, hit(0.001, 0.014)), 'high', 5200), 'low', 9500)),
  shaker: drum(r => filter(noise(0.09, r, curve([0, 0], [0.03, 1], [0.09, 0])), 'band', 4800, 0.8)),
  clap: drum(r => filter(noise(0.2, r, t => (t < 0.03 ? Math.exp(-((t % 0.0095) / 0.003)) : Math.exp(-(t - 0.03) / 0.03))), 'band', 1300, 0.9)),
  woodHigh: drum(r => knock(r, 980)),
  woodLow: drum(r => knock(r, 690)),
  cowbell: drum(() => filter(wave(0.3, 560, harmonics(9, k => (k % 2 ? 1 : 0.4) / k), hit(0.001, 0.05)).map((v, i) => v + 0.6 * Math.sign(Math.sin((2 * Math.PI * 845 * i) / SR)) * Math.exp(-i / SR / 0.05)), 'band', 900, 0.9)),
  sleigh: drum(r => { const out = silence(0.18); for (let i = 0; i < 9; i++) add(out, modes(0.12, [[between(r, 3300, 5600), 0.03, 1]]), between(r, 0, 0.035), between(r, 0.4, 1)); return out; }),
  triangle: drum(() => modes(1.2, [[2310, 0.3, 0.5], [3860, 0.25, 0.4], [5990, 0.16, 0.3]])),
  crash: drum(r => layer([filter(filter(noise(1.3, r, hit(0.002, 0.32)), 'high', 1800), 'low', 8000)], [modes(1, [[1370, 0.2, 0.12], [2110, 0.2, 0.12]])])),
  timpani: { roots: [31, 38, 43], release: 0.3, render: (midi, r) => { const f = midiHz(midi); return layer([modes(1, [[f * 2, 0.3, 1], [f * 3, 0.2, 0.6], [f * 4, 0.13, 0.35], [f, 0.12, 0.5]], glide([0, 1.03], [0.05, 1]))], [filter(noise(0.03, r, hit(0.001, 0.008)), 'low', 900), 0, 0.6]); } },
  boxKick: drum(() => sine(0.14, glide([0, 170], [0.04, 78]), hit(0.001, 0.035))),
  boxClave: drum(() => sine(0.05, 1500, hit(0.001, 0.012))),
  boxHat: drum(r => filter(filter(noise(0.035, r, hit(0.001, 0.009)), 'high', 4200), 'low', 7500)),
  plop: drum(r => varispeed(bubbles(0.16, r, 25, 260, 620), 0.8)),
  burp: drum(burp),
  hey: drum(r => room(layer(...[0, 1, 2, 3].map((i): [Float32Array, number, number] => [speak({ ...HERO, f0: 130 + i * 32, size: 0.92 + i * 0.07 }, '@1.5 h40 e130 @1.2 i60 !0', seed(r)), between(r, 0, 0.03), 0.4])), 0.3, 0.3)),
} satisfies Record<string, Instrument>;

export type InstrumentId = keyof typeof melodic | keyof typeof drums;
export const INSTRUMENTS: Record<InstrumentId, Instrument> = { ...melodic, ...drums };

export const BAND_CLIPS = Object.fromEntries((Object.entries(INSTRUMENTS) as [InstrumentId, Instrument][])
  .flatMap(([id, i]) => i.roots.map(root => [`band.${id}.${root}`, once(1, 0, r => i.render(root, r))]))) as Record<`band.${InstrumentId}.${number}`, Clip>;

/** The recording to use for a note and how fast to play it. A note always gets the same two: nothing else in the game may change them. */
export function sampleFor(id: InstrumentId, midi: number): { clip: `band.${InstrumentId}.${number}`; rate: number } {
  const { roots } = INSTRUMENTS[id];
  let best = roots[0]!;
  for (const root of roots) if (Math.abs(root - midi) < Math.abs(best - midi)) best = root;
  return { clip: `band.${id}.${best}`, rate: 2 ** ((midi - best) / 12) };
}
