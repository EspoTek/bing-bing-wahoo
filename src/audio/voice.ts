/**
 * A small formant synthesiser: glottal pulses and noise through five resonators, driven by a phoneme score.
 *
 * A score is tokens with spaces between them:
 *   b30 I75 N90   phoneme, milliseconds (table below, `_` is silence)
 *   @1.5          pitch passes through 1.5 x the speaker's f0 here (straight in ratios between marks)
 *   !0.3          loudness passes through 0.3 here
 *   %1            the voice starts breaking (falls out of falsetto and back), %0 stops that
 *   ~0.8          tongue trill, 0 to 1, from here on
 */
import { clamp, seeded } from '../math.ts';
import { Biquad, SR, between, cents, type Rng } from './dsp.ts';

export interface Speaker {
  /** Pitch in Hz that @1 means. */
  f0: number;
  /** Multiplies every formant: below 1 is a bigger head, above 1 a smaller one. */
  size: number;
  /** Air leaking through the vowels, 0..1. */
  breath: number;
  /** Uneven, growling vocal cords, 0..1. */
  rough: number;
  /** Always talks through the nose, 0..1. */
  nasal: number;
  /** Cut-off of the vocal cords in Hz: low is dull and soft, high is brassy. */
  tilt: number;
  /** Lift of everything above about 1 kHz in dB: how much of the vowel is left at the far end of the map. */
  bite: number;
  /** [Hz, cents] */
  vibrato: readonly [number, number];
  /** 1 = clear. More = one phoneme smears into the next. */
  slur: number;
}

type Three = readonly [number, number, number];
interface Phoneme {
  /** First three formants. null: borrow those of the next phoneme that has some. */
  f: Three | null;
  voice: number;
  air: number;
  nose?: number;
  /** Hiss outside the tract: [strength, Hz, q]. */
  hiss?: Three;
  /** Lets go with a burst at the end. */
  burst?: Three;
  /** Flutters of its own accord. */
  trill?: number;
}
const vowel = (a: number, b: number, c: number): Phoneme => ({ f: [a, b, c], voice: 1, air: 0 });
const PHONEMES: Record<string, Phoneme> = {
  i: vowel(290, 2250, 2900), I: vowel(410, 1950, 2560), e: vowel(550, 1770, 2490), a: vowel(690, 1660, 2430),
  A: vowel(740, 1100, 2440), o: vowel(570, 840, 2410), O: vowel(460, 760, 2400), U: vowel(440, 1020, 2240),
  u: vowel(320, 820, 2240), V: vowel(640, 1190, 2390), R: vowel(480, 1300, 1700), y: vowel(290, 1750, 2200),
  w: { f: [290, 610, 2150], voice: 0.7, air: 0 }, j: { f: [270, 2200, 2950], voice: 0.7, air: 0 },
  l: { f: [360, 1200, 2700], voice: 0.7, air: 0 }, r: { f: [330, 1060, 1500], voice: 0.7, air: 0 },
  m: { f: [270, 1000, 2200], voice: 0.65, air: 0, nose: 1 }, n: { f: [280, 1650, 2600], voice: 0.75, air: 0, nose: 1 },
  N: { f: [300, 2150, 2600], voice: 0.55, air: 0, nose: 1 },
  b: { f: [200, 800, 2100], voice: 0.25, air: 0, burst: [0.5, 700, 1] }, d: { f: [220, 1700, 2600], voice: 0.25, air: 0, burst: [0.4, 2800, 1] },
  g: { f: [220, 2100, 2400], voice: 0.25, air: 0, burst: [0.4, 1900, 2] },
  p: { f: [220, 800, 2100], voice: 0, air: 0, burst: [0.7, 800, 1] }, t: { f: [220, 1700, 2600], voice: 0, air: 0, burst: [0.6, 3000, 1] },
  k: { f: [220, 2000, 2400], voice: 0, air: 0, burst: [0.7, 1800, 2] },
  f: { f: [300, 1000, 2200], voice: 0, air: 0.12, hiss: [0.22, 3800, 0.5] }, s: { f: [300, 1700, 2600], voice: 0, air: 0, hiss: [0.35, 5200, 1.2] },
  S: { f: [300, 1800, 2400], voice: 0, air: 0.1, hiss: [0.4, 2700, 1.2] }, z: { f: [280, 1700, 2600], voice: 0.5, air: 0, hiss: [0.2, 5000, 1.2] },
  v: { f: [280, 1000, 2200], voice: 0.5, air: 0.05, hiss: [0.08, 3500, 0.5] }, h: { f: null, voice: 0, air: 0.7 },
  H: { f: null, voice: 0.45, air: 0.5 },
  X: { f: [560, 1250, 2300], voice: 0, air: 1, trill: 0.95 }, B: { f: [250, 700, 2000], voice: 0.8, air: 0.35, trill: 1 },
  _: { f: null, voice: 0, air: 0 },
};

/** One value per millisecond. */
type Track = Float32Array;
interface Tracks { f: [Track, Track, Track]; voice: Track; air: Track; nose: Track; hiss: Track; hissHz: Track; hissQ: Track; trill: Track; pitch: Track; loud: Track; crack: Track }

/** Runs a one-pole smoother over the track both ways, so that sounds lean into each other in both directions. */
function smooth(track: Track, ms: number): void {
  const k = 1 - Math.exp(-1 / ms);
  let v = track[0]!;
  for (let i = 0; i < track.length; i++) track[i] = v += k * (track[i]! - v);
  for (let i = track.length - 1; i >= 0; i--) track[i] = v += k * (track[i]! - v);
}

interface Manner {
  /** Multiplies every duration, every pitch and every formant of this one utterance. */
  tempo?: number;
  pitch?: number;
  size?: number;
  /** Multiplies F1 and F2 separately: vowels that are not quite the right ones. */
  vowels?: readonly [number, number];
}

function parse(score: string, tempo: number, vowels: readonly [number, number]): Tracks {
  const spans: { p: Phoneme; from: number; to: number }[] = [];
  const marks: Record<'@' | '!' | '%' | '~', [ms: number, v: number][]> = { '@': [], '!': [], '%': [], '~': [] };
  let now = 0;
  for (const token of score.trim().split(/\s+/)) {
    const head = token[0]!;
    const value = Number(token.slice(1));
    if (!Number.isFinite(value) || token.length < 2) throw new Error(`Voice score: cannot read "${token}" in "${score}"`);
    if (head in marks) { marks[head as '@'].push([now, value]); continue; }
    const p = PHONEMES[head];
    if (!p) throw new Error(`Voice score: no phoneme "${head}" in "${score}"`);
    const to = now + Math.max(1, Math.round(value * tempo));
    spans.push({ p, from: now, to });
    now = to;
  }
  if (!now) throw new Error(`Voice score with no phonemes: "${score}"`);
  const track = (): Track => new Float32Array(now);
  const t: Tracks = { f: [track(), track(), track()], voice: track(), air: track(), nose: track(), hiss: track(), hissHz: track().fill(3000), hissQ: track().fill(1), trill: track(), pitch: track(), loud: track(), crack: track() };
  let formants = spans.find(s => s.p.f)?.p.f;
  if (!formants) throw new Error(`Voice score with nothing to shape the mouth for: "${score}"`);
  spans.forEach((s, n) => {
    // Breath and silence take the mouth of what comes next, or, at the end, keep that of what came before.
    formants = s.p.f ?? spans.slice(n).find(x => x.p.f)?.p.f ?? formants!;
    for (let i = s.from; i < s.to; i++) {
      t.f[0][i] = formants[0] * vowels[0]; t.f[1][i] = formants[1] * vowels[1]; t.f[2][i] = formants[2];
      t.voice[i] = s.p.voice; t.air[i] = s.p.air; t.nose[i] = s.p.nose ?? 0; t.trill[i] = s.p.trill ?? 0;
      const letGo = s.p.burst && i >= s.to - 11 ? s.p.burst : undefined;
      const h = letGo ?? s.p.hiss;
      if (h) { t.hiss[i] = h[0]; t.hissHz[i] = h[1]; t.hissQ[i] = h[2]; }
    }
  });
  smooth(t.voice, 4); smooth(t.air, 5); smooth(t.nose, 10); smooth(t.hiss, 2);
  const lines = (target: Track, points: [number, number][], ratio: boolean): void => {
    const pts: [number, number][] = points.length ? points : [[0, 1]];
    let k = 0;
    for (let i = 0; i < now; i++) {
      while (k < pts.length - 1 && pts[k + 1]![0] <= i) k++;
      const [t0, v0] = pts[k]!;
      const next = pts[k + 1];
      if (i < t0 || !next) { target[i] = v0; continue; }
      const x = (i - t0) / (next[0] - t0);
      target[i] = ratio ? v0 * (next[1] / v0) ** x : v0 + (next[1] - v0) * x;
    }
  };
  lines(t.pitch, marks['@'], true);
  // Full loudness until a mark says otherwise.
  lines(t.loud, marks['!'][0]?.[0] === 0 ? marks['!'] : [[0, 1], ...marks['!']], false);
  const steps = (target: Track, points: [number, number][]): void => {
    for (const [from, v] of points) for (let i = from; i < now; i++) target[i] = v;
  };
  steps(t.crack, marks['%']);
  if (marks['~'].length) steps(t.trill, marks['~']);
  return t;
}

/** Klatt's resonator, with unity gain at 0 Hz. */
class Resonator {
  private a = 1; private b = 0; private c = 0; private y1 = 0; private y2 = 0;
  set(freq: number, width: number): void {
    const r = Math.exp((-Math.PI * width) / SR);
    this.c = -r * r;
    this.b = 2 * r * Math.cos((2 * Math.PI * Math.min(freq, 0.46 * SR)) / SR);
    this.a = 1 - this.b - this.c;
  }
  run(x: number): number {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}
/** Its mirror image: a hole instead of a bump. */
class Hole {
  private a = 1; private b = 0; private c = 0; private x1 = 0; private x2 = 0;
  set(freq: number, width: number): void {
    const r = Math.exp((-Math.PI * width) / SR);
    const c = -r * r;
    const b = 2 * r * Math.cos((2 * Math.PI * freq) / SR);
    const a = 1 - b - c;
    this.a = 1 / a; this.b = -b / a; this.c = -c / a;
  }
  run(x: number): number {
    const y = this.a * x + this.b * this.x1 + this.c * this.x2;
    this.x2 = this.x1;
    this.x1 = x;
    return y;
  }
}

/** Slope of the air flow through the vocal cords over one cycle: opens slowly, snaps shut. */
const CORDS = Float32Array.from({ length: 4097 }, (_, i) => {
  const phase = i / 4096;
  const open = 0.64;
  const rise = open * 0.68;
  const fall = open - rise;
  if (phase < rise) return ((0.5 * Math.PI) / rise) * Math.sin((Math.PI * phase) / rise) * fall;
  if (phase < open) return (-Math.PI / 2) * Math.sin((0.5 * Math.PI * (phase - rise)) / fall);
  return 0;
});

/** Says the score. Not levelled: pass the result through finish(). */
export function speak(speaker: Speaker, score: string, seed: number, manner: Manner = {}): Float32Array<ArrayBuffer> {
  const { tempo = 1, pitch = 1, size = 1, vowels = [1, 1] } = manner;
  const r: Rng = seeded(seed);
  const t = parse(score, tempo, vowels);
  for (const f of t.f) smooth(f, 13 * speaker.slur);
  const step = SR / 1000;
  const ms = t.voice.length;
  const out = new Float32Array(ms * step + Math.round(0.03 * SR));
  const scale = speaker.size * size;
  const tract = [new Resonator(), new Resonator(), new Resonator(), new Resonator(), new Resonator()];
  tract[3]!.set(3450 * scale, 280);
  tract[4]!.set(4600 * scale, 380);
  const nosePole = new Resonator();
  const noseHole = new Hole();
  nosePole.set(270 * scale, 100);
  const hissing = new Biquad();
  const tilt = 1 - Math.exp((-2 * Math.PI * speaker.tilt) / SR);

  // Teeth and a cheap microphone: lifts the formants that make vowels readable, and leaves the ear-splitting band alone.
  const bite = new Biquad().set('shelfHigh', 1100, 0.6, speaker.bite);
  const kind = new Biquad().set('peak', 3900, 0.9, -5);

  let phase = 0, dull = 0, dull2 = 0, period = 0;
  let jitter = 1, shimmer = 1, broken = false, wander = 0;
  let trillPhase = r();
  const trillHz = between(r, 24, 31);
  const length = ms * step;
  let voice = 0, air = 0, hiss = 0, trill = 0, loud = 0, pitchNow = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % step === 0) {
      const c = Math.min(ms - 1, i / step);
      tract[0]!.set(t.f[0][c]! * scale, 95 + 60 * speaker.nasal + 40 * speaker.breath);
      tract[1]!.set(t.f[1][c]! * scale, 95);
      tract[2]!.set(t.f[2][c]! * scale, 150);
      const nose = clamp(t.nose[c]! + speaker.nasal * 0.5, 0, 1);
      noseHole.set((270 + 330 * nose) * scale, 100 + 60 * nose);
      hissing.set('band', t.hissHz[c]!, t.hissQ[c]!);
      if (t.crack[c]! > 0) { if (r() < 0.05 * t.crack[c]!) broken = !broken; } else broken = false;
      wander += 0.02 * ((r() * 2 - 1) - wander);
      const time = c / 1000;
      const vib = cents(speaker.vibrato[1] * Math.sin(2 * Math.PI * speaker.vibrato[0] * time) * Math.min(1, time * 4));
      pitchNow = speaker.f0 * pitch * t.pitch[c]! * vib * (broken ? 0.56 : 1) * (1 + wander * 0.25);
      voice = t.voice[c]!; air = t.air[c]!; hiss = t.hiss[c]!; trill = t.trill[c]!; loud = t.loud[c]!;
    }
    const turn = (pitchNow * jitter) / SR;
    phase += turn;
    if (phase >= 1) {
      phase -= 1;
      period++;
      jitter = 1 + (r() * 2 - 1) * (0.006 + 0.05 * speaker.rough);
      shimmer = 1 - r() * (0.08 + 0.4 * speaker.rough) - (period % 2) * 0.35 * speaker.rough;
    }
    // Twice per sample, because the cords snap shut faster than one.
    const flow = 0.5 * (CORDS[(phase * 4096) | 0]! + CORDS[(((phase + turn / 2) % 1) * 4096) | 0]!);
    dull += tilt * (flow * shimmer - dull);
    dull2 += Math.min(1, tilt * 2.5) * (dull - dull2);
    const white = r() * 2 - 1;
    let flap = 1;
    if (trill > 0) {
      trillPhase += (trillHz * (1 + wander)) / SR;
      flap = 1 - trill * (0.5 + 0.5 * Math.cos(2 * Math.PI * trillPhase)) ** 0.7;
    }
    const leak = speaker.breath * (phase < 0.64 ? 0.25 : 0.06);
    let x = (voice * (dull2 + leak * white) + air * white * 0.22) * flap;
    x = nosePole.run(noseHole.run(x));
    for (let k = 0; k < 5; k++) x = tract[k]!.run(x);
    x = kind.run(bite.run(x)) + hissing.run(white) * hiss * flap * 1.6;
    out[i] = x * loud * (i < length ? 1 : 1 - (i - length) / (0.03 * SR));
  }
  return out;
}

/** The manner of someone who never says a thing the same way twice. */
export function vary(r: Rng, amount = 1): Required<Manner> {
  return {
    tempo: 1 + between(r, -0.13, 0.16) * amount,
    pitch: 1 + between(r, -0.09, 0.11) * amount,
    size: 1 + between(r, -0.05, 0.05) * amount,
    vowels: [1 + between(r, -0.12, 0.16) * amount, 1 + between(r, -0.13, 0.1) * amount],
  };
}

/** Speech that means nothing, as a score. */
export function gibberish(r: Rng, syllables: number, { consonants, vowels, ms, melody }: { consonants: string; vowels: string; ms: number; melody: number }): string {
  let score = '';
  for (let i = 0; i < syllables; i++) {
    const stress = r() < 0.4;
    // Falls over the sentence, jumps about inside it.
    const at = (1.15 - (0.3 * i) / syllables) * (1 + (r() * 2 - 1) * melody) * (stress ? 1 + melody * 0.6 : 1);
    const c = consonants[Math.floor(r() * consonants.length)]!;
    const v = vowels[Math.floor(r() * vowels.length)]!;
    score += `@${at.toFixed(3)} !${stress ? 1 : 0.7} ${c}${Math.round(ms * between(r, 0.35, 0.55))} ${v}${Math.round(ms * (stress ? 1.2 : 0.7))} `;
    if (r() < 0.12) score += `_${Math.round(ms * 0.8)} `;
  }
  return `${score} @${(0.8 - melody * 0.2).toFixed(2)} !0`;
}
