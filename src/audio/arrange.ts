/** One song, eleven bands. Turns the tune into notes for the players of each place. */
import type { RegionId } from '../contracts.ts';
import { dB } from './dsp.ts';
import type { InstrumentId } from './instruments.ts';
import { BARS_PER_SECTION, FORM, SECTIONS, minorChord, minorNote, readBar, readChord, slotsNamed, type Chord, type Tone } from './song.ts';

export type BandId = RegionId | 'manic';

/**
 * What a player does with the tune:
 *   lead / echo   the written lines                     third    a chord note under the lead
 *   oom           bass on the beats, walks into the next section
 *   walk          bass in eighths, up the chord and a step below the next one
 *   drive         bass in eighths, on the spot
 *   roll          sixteenths over the chord             climb    the chord upwards, once per bar
 *   pad           the chord, held
 *   { chords }    the chord, short, in a rhythm         { beat } drums
 * Rhythms have one character per sixteenth, x loud, o soft, and a slash between bars.
 */
type Play = 'lead' | 'echo' | 'third' | 'oom' | 'walk' | 'drive' | 'roll' | 'climb' | 'pad' | { chords: string } | { beat: string };
export interface Part {
  instrument: InstrumentId;
  play: Play;
  /** Level against a lone note at the reference loudness. */
  db: number;
  /** -1 left .. 1 right */
  pan: number;
  /** Octaves up from where the song is written (chords: from middle C). */
  octave?: number;
  /** Sections this player plays in, as slotsNamed() reads them; the rest they sit out. */
  in?: string;
  /** How much of its written length a note sounds. */
  hold?: number;
  /** Long notes are picked again and again. */
  tremolo?: boolean;
}
export interface Band {
  /** Seconds per bar. Nothing in the game changes it. */
  bar: number;
  beats: 2 | 3;
  /** Where the off-beat sixteenth falls between two eighths: 0.5 is straight, 0.67 a triplet. */
  swing: number;
  minor: boolean;
  /** Low-pass over the lot, Hz. */
  tone: number;
  /** Level of the whole band in dB, measured so that they all come out equally loud. */
  db: number;
  parts: readonly Part[];
}

/** Everywhere but in the tuba's break. */
const TUNE = 'A R V T B D E';
/** Off the beat, and its cousins. */
const PAH = { chords: '..x...x.' }, WALTZ = { chords: '..x.x...' }, RAG = { chords: 'o..x..x.' };
/** Something on the first beat of a section and nothing else. */
const once = (bars: number, step = 0): { beat: string } => ({ beat: ['.'.repeat(step) + 'x' + '.'.repeat(7 - step), ...Array.from({ length: bars - 1 }, () => '........')].join('/') });
/** A pattern for seven bars and another for the eighth: into the next section. */
const fill = (bar: string, last: string): { beat: string } => ({ beat: [...Array.from({ length: 7 }, () => bar), last].join('/') });

export const BANDS: Record<BandId, Band> = {
  // Where everybody spends the first quarter of an hour: nobody leads for more than two sections running, and no two sections in four minutes are scored alike.
  meadow: {
    bar: 1.06, beats: 2, swing: 0.57, minor: false, tone: 16000, db: 1.5, parts: [
      { instrument: 'kazoo', play: 'lead', octave: -1, db: -1, pan: -0.05, in: 'A1 R1 T1 T2 B3 R3 T4 E2 T5' },
      { instrument: 'kazoo', play: 'lead', octave: -1, db: -6, pan: -0.15, in: 'T3 T6' },
      { instrument: 'clarinet', play: 'lead', octave: 0, db: -4, pan: 0.12, in: 'B1 V2 R4' },
      { instrument: 'clarinet', play: 'lead', octave: -1, db: -2, pan: 0.12, in: 'C2 D2 B5' },
      { instrument: 'whistle', play: 'lead', octave: 0, db: -3, pan: 0.15, in: 'D1 E1 A2' },
      { instrument: 'whistle', play: 'lead', octave: 0, db: -12, pan: 0.3, in: 'T1 T3 T4 B5 T6' },
      { instrument: 'banjo', play: 'lead', octave: -1, db: -1, pan: 0.2, in: 'V1 V4' },
      { instrument: 'marimba', play: 'lead', octave: 0, db: -3, pan: -0.2, in: 'R2 V3' },
      { instrument: 'marimba', play: 'lead', octave: 0, db: -3, pan: -0.2, in: 'B4', tremolo: true },
      { instrument: 'marimba', play: 'lead', octave: 0, db: -9, pan: -0.4, in: 'V4 R4' },
      { instrument: 'trumpet', play: 'lead', octave: 0, db: -4, pan: 0.2, in: 'B2 T3 T5 T6' },
      { instrument: 'tuba', play: 'lead', octave: -2, db: -1, pan: -0.1, in: 'C1 C3' },
      { instrument: 'clarinet', play: 'third', octave: 0, db: -9, pan: 0.3, in: 'T2 E1 E2 T6' },
      { instrument: 'trumpet', play: 'echo', octave: 0, db: -8, pan: 0.45, in: 'R1 B1 T1 C1 C2 T2 V2 B3 R3 T4' },
      { instrument: 'clarinet', play: 'echo', octave: 0, db: -10, pan: 0.4, in: 'V1 B2 T3 V3 B4 T5 C3 V4' },
      { instrument: 'marimba', play: 'echo', octave: 0, db: -7, pan: -0.5, in: 'A R1 B1 T1 C V2 D B3 R3 T4 T6' },
      { instrument: 'tuba', play: 'oom', octave: 0, db: -3, pan: -0.1, in: 'A1 R1 B1 T1 V1 B2 V2 B3 C2 R3 B4 E2 R4 B5' },
      { instrument: 'tuba', play: 'walk', octave: 0, db: -4, pan: -0.1, in: 'T2 E1 T3 T4 V3 T5 V4 T6' },
      { instrument: 'bass', play: 'oom', octave: 0, db: -3, pan: -0.1, in: 'R2 D A2' },
      { instrument: 'banjo', play: PAH, octave: 0, db: -7, pan: 0.3, in: 'A1 R1 B1 B2 T1 T2 C1 C2 V2 B3 R3 T4 V3 E2 B5' },
      { instrument: 'banjo', play: RAG, octave: 0, db: -7, pan: 0.3, in: 'T3 B4 T5 C3 R4 T6' },
      { instrument: 'pizz', play: PAH, octave: 1, db: -7, pan: 0.35, in: 'V1 V4 R2 A2 D1 E1' },
      { instrument: 'banjo', play: 'roll', octave: 0, db: -12, pan: 0.35, in: 'R1 T1 B3 D2 T4 E T6' },
      { instrument: 'marimba', play: 'roll', octave: 0, db: -13, pan: -0.45, in: 'T3 A2 T5 B5' },
      { instrument: 'shaker', play: { beat: 'o...o...' }, db: -13, pan: -0.35, in: 'A1 R2 D A2' },
      { instrument: 'shaker', play: fill('o.x.o.xo', 'oxoxooxx'), db: -12, pan: -0.35, in: 'R1 R3 R4 V T B C E' },
      { instrument: 'woodHigh', play: { beat: '...x..x.' }, db: -12, pan: 0.5, in: 'R1 T1 C V2 B3 T4 V3 T6' },
      { instrument: 'woodLow', play: { beat: 'x...x...' }, db: -13, pan: 0.4, in: 'B1 B2 C1 C3 V1 B4 A2' },
      { instrument: 'snare', play: fill('..o...o.', '..o.ooxx'), db: -17, pan: 0.15, in: 'T2 V2 T3 B4 T4 V4 T5 T6' },
      { instrument: 'snare', play: fill('........', '....oxxx'), db: -15, pan: 0.15, in: 'B1 B2 E B5' },
      { instrument: 'triangle', play: once(2), db: -18, pan: -0.45, in: 'D E1 R2' },
      { instrument: 'hey', play: once(4, 6), db: -13, pan: 0.1, in: 'T4 T6' },
      { instrument: 'kick', play: { beat: 'x...x...' }, db: -11, pan: 0, in: 'A1 R1 R3 R4 V T B C E' },
    ],
  },
  village: {
    bar: 0.98, beats: 2, swing: 0.5, minor: false, tone: 16000, db: 3, parts: [
      { instrument: 'clarinet', play: 'lead', octave: 0, db: -3, pan: -0.15, in: 'A R T V1 V3 D1' },
      { instrument: 'accordion', play: 'lead', octave: 0, db: -4, pan: 0.2, in: 'B V2 V4 E' },
      { instrument: 'accordion', play: 'lead', octave: -1, db: -3, pan: 0.2, in: 'C D2' },
      { instrument: 'accordion', play: 'third', octave: -1, db: -10, pan: 0.2, in: 'R2 R4 T' },
      { instrument: 'clarinet', play: 'third', octave: 0, db: -10, pan: -0.25, in: 'E B2 B4' },
      { instrument: 'pizz', play: 'echo', octave: 0, db: -5, pan: -0.45 },
      { instrument: 'tuba', play: 'oom', octave: 0, db: -4, pan: -0.05, in: 'A R B C V D' },
      { instrument: 'tuba', play: 'walk', octave: 0, db: -5, pan: -0.05, in: 'T E' },
      { instrument: 'accordion', play: PAH, octave: 0, db: -11, pan: 0.25 },
      { instrument: 'clap', play: { beat: '..x...x.' }, db: -13, pan: -0.3, in: 'R T C V2 V4' },
      { instrument: 'hey', play: once(4, 6), db: -11, pan: 0.1, in: 'C T2 T4 T6' },
      { instrument: 'kick', play: { beat: 'x...x...' }, db: -10, pan: 0, in: 'A R B C V T E' },
      { instrument: 'hat', play: fill('..x...xo', '..x.xoxo'), db: -15, pan: 0.4 },
    ],
  },
  castle: {
    bar: 1.24, beats: 2, swing: 0.64, minor: false, tone: 16000, db: 3, parts: [
      { instrument: 'brass', play: 'lead', octave: -1, db: -3, pan: -0.15, in: 'A R B T V1 V3 E' },
      { instrument: 'brass', play: 'third', octave: -1, db: -8, pan: 0.2, in: 'A R B T E' },
      { instrument: 'trumpet', play: 'lead', octave: 0, db: -4, pan: 0.2, in: 'D V2 V4' },
      { instrument: 'trumpet', play: 'lead', octave: 0, db: -8, pan: 0.35, in: 'R2 R4 T B3' },
      { instrument: 'tuba', play: 'lead', octave: -2, db: -1, pan: -0.1, in: 'C' },
      { instrument: 'trumpet', play: 'echo', octave: 0, db: -7, pan: 0.4, in: 'A R1 R3 B1 B2 B4 B5 C E V1 V3' },
      { instrument: 'tuba', play: 'oom', octave: 0, db: -4, pan: 0, in: TUNE },
      { instrument: 'organ', play: 'pad', octave: 0, db: -19, pan: 0 },
      { instrument: 'brass', play: PAH, octave: 0, db: -14, pan: 0.1, hold: 0.7, in: 'A R B T V C' },
      { instrument: 'timpani', play: { beat: 'x...o.../x...o.../x...o.../x..xo.oo' }, db: -9, pan: -0.25, in: 'A R B T V C' },
      { instrument: 'snare', play: { beat: 'x..xx.xx/x..xx.../x..xx.xx/x.xxxxxx' }, db: -18, pan: 0.2, in: 'A R B T V C E' },
      { instrument: 'crash', play: once(8), db: -12, pan: 0.3, in: 'A B T' },
    ],
  },
  lake: {
    bar: 1.62, beats: 3, swing: 0.5, minor: false, tone: 16000, db: 3.5, parts: [
      { instrument: 'vibes', play: 'lead', octave: 0, db: -1, pan: -0.15, in: 'A R T V' },
      { instrument: 'clarinet', play: 'lead', octave: -1, db: -4, pan: 0.15, in: 'B D1 E' },
      { instrument: 'accordion', play: 'lead', octave: -1, db: -2, pan: 0.1, in: 'C D2' },
      { instrument: 'clarinet', play: 'third', octave: -1, db: -10, pan: 0.25, in: 'R2 R4 T' },
      { instrument: 'pizz', play: 'echo', octave: 0, db: -7, pan: 0.4 },
      { instrument: 'pizz', play: 'oom', octave: 0, db: -2, pan: -0.1 },
      { instrument: 'accordion', play: WALTZ, octave: 0, db: -13, pan: 0.3 },
      { instrument: 'choir', play: 'pad', octave: 0, db: -19, pan: -0.2, in: 'B C D E T' },
      { instrument: 'triangle', play: once(2), db: -17, pan: 0.5 },
    ],
  },
  construct: {
    bar: 1.3, beats: 2, swing: 0.5, minor: false, tone: 5000, db: 4, parts: [
      { instrument: 'keys', play: 'lead', octave: 0, db: -5, pan: 0, in: 'A R B T E' },
      { instrument: 'keys', play: 'lead', octave: -1, db: -5, pan: 0, in: 'C' },
      { instrument: 'epiano', play: 'lead', octave: -1, db: -4, pan: 0, in: 'D V' },
      { instrument: 'epiano', play: 'echo', octave: 0, db: -8, pan: 0.15, in: 'A R B T C E' },
      { instrument: 'epiano', play: PAH, octave: 0, db: -9, pan: -0.15, hold: 1.2 },
      { instrument: 'epiano', play: 'oom', octave: 1, db: -5, pan: 0 },
      { instrument: 'boxKick', play: { beat: 'x..xx..x' }, db: -10, pan: 0, in: 'A R B T C V E' },
      { instrument: 'boxClave', play: { beat: 'x..x..x./..x.x...' }, db: -15, pan: 0.1 },
      { instrument: 'boxHat', play: { beat: 'xoxoxoxo' }, db: -15, pan: -0.1, in: 'A R B T V E' },
    ],
  },
  mountain: {
    bar: 1.14, beats: 2, swing: 0.5, minor: false, tone: 16000, db: 3.5, parts: [
      { instrument: 'musicbox', play: 'lead', octave: 1, db: -4, pan: -0.1, in: 'A R B T V1 V3' },
      { instrument: 'musicbox', play: 'lead', octave: 0, db: -4, pan: -0.1, in: 'C D V2 V4' },
      { instrument: 'vibes', play: 'lead', octave: 0, db: -4, pan: 0.1, in: 'E' },
      { instrument: 'musicbox', play: 'third', octave: 0, db: -9, pan: 0.15, in: 'R2 R4 T' },
      { instrument: 'vibes', play: 'echo', octave: 0, db: -7, pan: 0.4, in: 'A R B T C V D' },
      { instrument: 'pizz', play: 'oom', octave: 1, db: -4, pan: -0.15 },
      { instrument: 'pizz', play: PAH, octave: 1, db: -10, pan: 0.2 },
      { instrument: 'choir', play: 'pad', octave: 0, db: -21, pan: 0, in: 'B C D E T' },
      { instrument: 'sleigh', play: { beat: 'x.o.x.o.' }, db: -15, pan: 0.3, in: 'A R B T V' },
      { instrument: 'triangle', play: { beat: 'x......./......../......../....x...' }, db: -19, pan: -0.4 },
    ],
  },
  guts: {
    bar: 1.5, beats: 2, swing: 0.66, minor: false, tone: 2200, db: 3, parts: [
      { instrument: 'tuba', play: 'lead', octave: -2, db: -1, pan: -0.1, in: 'A R T C V1 V3' },
      { instrument: 'gargle', play: 'lead', octave: -1, db: -4, pan: 0.15, in: 'B D E' },
      { instrument: 'gargle', play: 'lead', octave: -1, db: -10, pan: 0.2, in: 'R2 R4 T' },
      { instrument: 'marimba', play: 'lead', octave: -1, db: -4, pan: 0.2, in: 'V2 V4' },
      { instrument: 'marimba', play: 'echo', octave: -1, db: -5, pan: 0.4, in: 'A R B T C D E' },
      { instrument: 'burpbass', play: 'oom', octave: 0, db: -4, pan: 0 },
      { instrument: 'marimba', play: PAH, octave: -1, db: -12, pan: -0.3 },
      { instrument: 'plop', play: { beat: '..x...x./..x..xx.' }, db: -12, pan: -0.45, in: 'A R B T C V' },
      { instrument: 'burp', play: { beat: '......../......../......../.....x..' }, db: -8, pan: 0.3 },
      { instrument: 'kick', play: { beat: 'x...o...' }, db: -8, pan: 0 },
    ],
  },
  cave: {
    bar: 1.4, beats: 2, swing: 0.5, minor: true, tone: 5000, db: 1, parts: [
      { instrument: 'pizz', play: 'lead', octave: -1, db: 1, pan: -0.15, in: 'A R T B V' },
      { instrument: 'clarinet', play: 'lead', octave: -2, db: -2, pan: 0.15, in: 'B C' },
      { instrument: 'clarinet', play: 'lead', octave: -1, db: -1, pan: 0.15, in: 'D' },
      { instrument: 'vibes', play: 'lead', octave: 0, db: -1, pan: 0.2, in: 'E' },
      { instrument: 'vibes', play: 'echo', octave: 0, db: -9, pan: 0.5, in: 'A R T B C D V' },
      { instrument: 'pizz', play: 'oom', octave: 0, db: -3, pan: 0 },
      { instrument: 'marimba', play: PAH, octave: 0, db: -14, pan: 0.3 },
      { instrument: 'choir', play: 'pad', octave: 0, db: -20, pan: -0.3, in: 'B C D E T' },
      { instrument: 'woodLow', play: { beat: 'x......./...x..x.' }, db: -17, pan: -0.5 },
      { instrument: 'woodHigh', play: { beat: '......../.....x..' }, db: -19, pan: 0.55 },
    ],
  },
  surf: {
    bar: 0.94, beats: 2, swing: 0.5, minor: true, tone: 16000, db: 0, parts: [
      { instrument: 'guitar', play: 'lead', octave: -1, db: -1, pan: -0.1, in: TUNE, tremolo: true },
      { instrument: 'guitar', play: 'lead', octave: -2, db: -1, pan: -0.1, in: 'C', tremolo: true },
      { instrument: 'guitar', play: PAH, octave: 0, db: -12, pan: 0.45, hold: 0.6 },
      { instrument: 'organ', play: 'echo', octave: 0, db: -13, pan: 0.35 },
      { instrument: 'organ', play: 'pad', octave: 0, db: -18, pan: 0.2, in: 'D E' },
      { instrument: 'bass', play: 'drive', octave: 0, db: -2, pan: 0, in: 'A R B T V C' },
      { instrument: 'bass', play: 'walk', octave: 0, db: -2, pan: 0, in: 'D E' },
      { instrument: 'kick', play: { beat: 'x...xx..' }, db: -7, pan: 0 },
      { instrument: 'snare', play: { beat: '..xx..x./..xx..x./..xx..x./..xxxxxx' }, db: -12, pan: 0.1, in: 'A R B T V C' },
      { instrument: 'hat', play: { beat: 'x.x.x.x.' }, db: -14, pan: -0.35 },
      { instrument: 'crash', play: once(8), db: -13, pan: -0.3, in: 'A B T' },
    ],
  },
  sky: {
    bar: 1.6, beats: 2, swing: 0.5, minor: false, tone: 16000, db: 3, parts: [
      { instrument: 'whistle', play: 'lead', octave: 0, db: -2, pan: 0.05, in: 'A R B T D' },
      { instrument: 'vibes', play: 'lead', octave: 0, db: -4, pan: 0, in: 'C V' },
      { instrument: 'choir', play: 'lead', octave: -1, db: -7, pan: 0, in: 'E' },
      { instrument: 'choir', play: 'pad', octave: 0, db: -13, pan: -0.15 },
      { instrument: 'choir', play: 'echo', octave: -1, db: -13, pan: 0.3, in: 'A R B T C V' },
      { instrument: 'vibes', play: 'climb', octave: 0, db: -8, pan: -0.35, in: 'A R B T D E' },
      { instrument: 'marimba', play: 'climb', octave: -1, db: -11, pan: 0.35, in: 'R T C B V' },
      { instrument: 'bass', play: 'oom', octave: 0, db: -6, pan: 0 },
      { instrument: 'triangle', play: { beat: '......../....x...' }, db: -19, pan: 0.4 },
    ],
  },
  // Everybody, at once, having won.
  manic: {
    bar: 0.7, beats: 2, swing: 0.54, minor: false, tone: 16000, db: 1.5, parts: [
      { instrument: 'bing', play: 'lead', octave: 0, db: -6, pan: 0, in: 'A R T' },
      { instrument: 'kazoo', play: 'lead', octave: -1, db: -3, pan: -0.2 },
      { instrument: 'brass', play: 'third', octave: -1, db: -9, pan: 0.2 },
      { instrument: 'trumpet', play: 'lead', octave: 0, db: -9, pan: 0.35, in: 'B V C D E' },
      { instrument: 'marimba', play: 'roll', octave: 1, db: -13, pan: -0.45 },
      { instrument: 'banjo', play: 'roll', octave: 0, db: -11, pan: 0.45 },
      { instrument: 'trumpet', play: 'echo', octave: 0, db: -8, pan: -0.3, in: 'A R T' },
      { instrument: 'tuba', play: 'oom', octave: 0, db: -3, pan: 0, in: 'A R B V C D' },
      { instrument: 'tuba', play: 'walk', octave: 0, db: -4, pan: 0, in: 'T E' },
      { instrument: 'accordion', play: PAH, octave: 0, db: -12, pan: -0.15 },
      { instrument: 'kick', play: { beat: 'x...x...' }, db: -8, pan: 0 },
      { instrument: 'snare', play: { beat: 'o.xoo.xo/o.xoo.xo/o.xoo.xo/oxxxxxxx' }, db: -15, pan: 0.1 },
      { instrument: 'clap', play: { beat: '..x...x.' }, db: -15, pan: -0.25 },
      { instrument: 'cowbell', play: { beat: 'x.x.x.x.' }, db: -20, pan: 0.5, in: 'V B D' },
      { instrument: 'hey', play: once(2, 6), db: -12, pan: 0.15 },
      { instrument: 'crash', play: once(4), db: -13, pan: -0.3 },
    ],
  },
};

// ---------------------------------------------------------------- writing the parts out

/** A note as a player reads it. Times are fractions of the bar. */
interface Note { part: number; at: number; length: number; midi: number; velocity: number; slideFrom: number | null }

interface Bar { bar: number; chords: [Chord, Chord]; next: Chord; lead: Tone[]; echo: Tone[] }

function chordsOf(text: string, minor: boolean): [Chord, Chord] {
  const [a, b = a] = text.split('/').map(name => readChord(minor ? minorChord(name) : name));
  return [a!, b!];
}
/** The nearest note of a pitch class at or above a floor. */
const above = (pitchClass: number, floor: number): number => floor + ((pitchClass - floor) % 12 + 12) % 12;
/** The chord in close position, lowest note from G below middle C upwards. Four-note chords lose their fifth: three fingers. */
export function voicing(chord: Chord, octave: number): number[] {
  const tones = chord.tones.length > 3 ? [chord.tones[0]!, chord.tones[1]!, chord.tones[3]!] : chord.tones;
  return tones.map(t => above(t, 55 + 12 * octave)).sort((a, b) => a - b);
}
function under(midi: number, chord: Chord): number {
  for (let m = midi - 3; m > midi - 12; m--) if (chord.tones.includes(((m % 12) + 12) % 12)) return m;
  return midi - 12;
}

/** The steps of a rhythm that are played in a bar of the section, and how hard. */
function strokes(rhythm: string, bar: number): { step: number; velocity: number }[] {
  const bars = rhythm.split('/');
  const line = bars[bar % bars.length]!;
  if (line.length !== 8) throw new Error(`Rhythm of ${line.length} steps: "${rhythm}"`);
  return [...line].flatMap((c, step) => {
    if (c === '.') return [];
    if (c !== 'x' && c !== 'o') throw new Error(`Rhythm: what is "${c}"?`);
    return [{ step, velocity: c === 'x' ? 1 : 0.55 }];
  });
}

function write(part: Part, bar: Bar, beats: 2 | 3): Omit<Note, 'part'>[] {
  const { play, octave = 0, hold = 0.9 } = part;
  const lift = 12 * octave;
  const at = (step: number, steps: number, midi: number, velocity: number): Omit<Note, 'part'> => ({ at: step / 8, length: (steps * hold) / 8, midi, velocity, slideFrom: null });
  const chord = (step: number): Chord => bar.chords[step < 4 ? 0 : 1];
  if (typeof play === 'object') {
    if ('chords' in play) return strokes(play.chords, bar.bar).flatMap(({ step, velocity }) => voicing(chord(step), octave).map((midi, i) => ({ ...at(step, 1, midi, velocity * (0.85 - i * 0.04)), at: step / 8 + i * 0.004 })));
    const drum = (step: number): number => (part.instrument === 'timpani' ? (above(chord(step).root, 31) > 43 ? 38 : above(chord(step).root, 31)) : 60);
    return strokes(play.beat, bar.bar).map(({ step, velocity }) => at(step, 1, drum(step), velocity));
  }
  switch (play) {
    case 'lead': case 'third': case 'echo': {
      const line = play === 'echo' ? bar.echo : bar.lead;
      return line.flatMap((tone, i) => {
        const midi = (play === 'third' ? under(tone.midi, chord(tone.step)) : tone.midi) + lift;
        const velocity = tone.step % 4 === 0 ? 1 : tone.step % 2 === 0 ? 0.9 : 0.8;
        const before = line[i - 1];
        const note = { ...at(tone.step, tone.steps, midi, velocity), slideFrom: tone.slide && before && play !== 'third' ? before.midi + lift : null };
        if (!part.tremolo || tone.steps < 3) return [note];
        return Array.from({ length: tone.steps }, (_, k) => ({ ...note, at: (tone.step + k) / 8, length: 1 / 8, slideFrom: k ? null : note.slideFrom, velocity: k ? 0.75 : 1 }));
      });
    }
    case 'oom': {
      const [a, b] = bar.chords;
      const low = above(a.root, 31) + lift;
      const second = b === a || b.name === a.name ? (low - 5 >= 31 + lift ? low - 5 : low + (a.tones[2]! - a.root + 12) % 12) : above(b.root, 31) + lift;
      const fifthIsFlat = (a.tones[2]! - a.root + 12) % 12 === 6;
      const other = b.name === a.name && fifthIsFlat ? low : second;
      if (beats === 3) return [at(0, 3, low, 1), ...(b.name === a.name ? [] : [at(4, 3, other, 0.85)])];
      // Walks into the next section instead of standing on its fifth.
      if (bar.bar === BARS_PER_SECTION - 1) {
        const home = above(bar.next.root, 31) + lift;
        return [at(0, 2, low, 1), at(4, 1.6, b.name !== a.name ? other : home - 3 >= 31 + lift ? home - 3 : home + 9, 0.9), at(6, 1.6, home - 1 >= 31 + lift ? home - 1 : home + 11, 0.95)];
      }
      return [at(0, 2.2, low, 1), at(4, 2.2, other, 0.88)];
    }
    case 'walk': {
      const [a, b] = bar.chords;
      const low = above(a.root, 31) + lift;
      const third = low + (a.tones[1]! - a.root + 12) % 12;
      const second = b.name === a.name ? low + (a.tones[2]! - a.root + 12) % 12 : above(b.root, 31) + lift;
      const step = above(bar.next.root, 31) + lift - 1;
      return [low, third, second, step].map((midi, i) => at(2 * i, 1.7, midi, i % 2 ? 0.85 : 1));
    }
    case 'drive': return [0, 2, 4, 6].map((step, i) => {
      const c = chord(step);
      const low = above(c.root, 31) + lift;
      const fifth = low + (c.tones[2]! - c.root + 12) % 12;
      return at(step, 1.8, i === 3 ? fifth : low, i % 2 ? 0.8 : 1);
    });
    case 'roll': return [0, 2, 1, 0, 2, 1, 2, 1].map((finger, step) => at(step, 1, voicing(chord(step), octave)[finger]! + (step === 3 ? 12 : 0), [1, 0.6, 0.7, 0.85, 0.6, 0.7, 0.9, 0.65][step]!));
    case 'climb': return [0, 1, 2, 3, 4, 5, 6, 7].map(step => {
      const c = chord(step);
      const v = voicing(c, octave);
      return at(step, 2.5, v[step % 3]! + 12 * Math.floor(step / 3), 1 - step * 0.05);
    });
    case 'pad': {
      const [a, b] = bar.chords;
      const held = { ...at(0, 8, 0, 0.9), length: 1.02 };
      if (a.name === b.name) return voicing(a, octave).map(midi => ({ ...held, midi }));
      return [...voicing(a, octave).map(midi => ({ ...held, midi, length: 0.52 })), ...voicing(b, octave).map(midi => ({ ...held, midi, at: 0.5, length: 0.52 }))];
    }
  }
}

/** Straight eighth-of-a-bar time to what the band really plays: swung, and in a waltz with a long first half, so that steps 2 and 4 are its second and third beat. */
function bend(p: number, band: Band): number {
  const steps = p * 8;
  const pair = Math.floor(steps / 2);
  const inside = steps - pair * 2;
  const swung = (pair * 2 + (inside <= 1 ? inside * 2 * band.swing : 2 * band.swing + (inside - 1) * 2 * (1 - band.swing))) / 8;
  if (band.beats === 2) return swung;
  return swung < 0.5 ? (swung * 4) / 3 : 2 / 3 + ((swung - 0.5) * 2) / 3;
}

/** The two chords of a bar of the form, as this band hears them. */
export function chordsAt(id: BandId, bar: number): [Chord, Chord] {
  return chordsOf(SECTIONS[FORM[Math.floor(bar / BARS_PER_SECTION) % FORM.length]!].chords[bar % BARS_PER_SECTION]!, BANDS[id].minor);
}
/** Where the second half of a bar begins, as a fraction of it. */
export const halfway = (id: BandId): number => bend(0.5, BANDS[id]);

/** Who plays in each slot of the form, by their index in `parts`. A misspelt section in a part throws here, at once. */
export const PLAYERS = Object.fromEntries((Object.keys(BANDS) as BandId[]).map(id => {
  const slots = BANDS[id].parts.map(part => (part.in === undefined ? null : new Set(slotsNamed(part.in))));
  return [id, FORM.map((_, slot) => slots.flatMap((s, index) => (s === null || s.has(slot) ? [index] : [])))];
})) as Record<BandId, number[][]>;

const written = new Map<string, Note[]>();
/** One bar of the form for one band, notes in order. Written out when it is first asked for. */
export function barFor(id: BandId, n: number): Note[] {
  const key = `${id}/${n}`;
  const known = written.get(key);
  if (known) return known;
  const band = BANDS[id];
  const slot = Math.floor(n / BARS_PER_SECTION);
  const bar = n % BARS_PER_SECTION;
  const { lead, echo, loud } = SECTIONS[FORM[slot]!];
  const chords = chordsAt(id, n);
  const darken = (tones: Tone[]): Tone[] => (band.minor ? tones.map(t => ({ ...t, midi: minorNote(t.midi, chords[t.step < 4 ? 0 : 1]) })) : tones);
  const facts: Bar = { bar, chords, next: chordsAt(id, n + 1)[0], lead: darken(readBar(lead[bar]!)), echo: darken(readBar(echo[bar]!)) };
  // Players put velocity to the power of 1.5 into loudness.
  const swell = (at: number): number => dB((loud[0] + (loud[1] - loud[0]) * ((bar + at) / BARS_PER_SECTION)) / 1.5);
  const notes = PLAYERS[id][slot]!
    .flatMap(part => write(band.parts[part]!, facts, band.beats).map(note => ({ ...note, part })))
    .map(note => {
      const at = bend(note.at, band);
      return { ...note, at, length: note.length > 1 ? note.length : bend(Math.min(1, note.at + note.length), band) - at, velocity: note.velocity * swell(note.at) };
    })
    .sort((a, b) => a.at - b.at);
  written.set(key, notes);
  return notes;
}
