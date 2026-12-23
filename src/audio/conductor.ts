/**
 * Keeps time and hands out notes a little ahead of when they sound. Pure: it knows nothing of Web Audio, so the same
 * code that plays in the game is rendered to files by the tests.
 *
 * Every band has one tempo and keeps it. Nothing that happens in the game reaches this file except which band is wanted: it takes over at a bar line, at the
 * same place in the tune.
 */
import { BANDS, barFor, chordsAt, halfway, voicing, type BandId } from './arrange.ts';
import { between, type Rng } from './dsp.ts';
import { INSTRUMENTS } from './instruments.ts';
import { BARS_PER_SECTION, FORM_BARS } from './song.ts';

/** One note, ready to be played. */
export interface Cue {
  /** Seconds, on the clock given to advance(). */
  time: number;
  seconds: number;
  band: BandId;
  /** Index into BANDS[band].parts. */
  part: number;
  midi: number;
  velocity: number;
  /** Starts this many cents away and gets there quickly: a slide that is written in the tune. */
  scoop: number;
}

/** One band takes over from another, at a bar line. `blend`: the old one plays on for a bar while it fades. */
export interface Entry { time: number; band: BandId; blend: boolean }

const EIGHTHS = FORM_BARS * 8;
/** Bands take over from each other at the start of a phrase of so many bars. */
const PHRASE = 2;

export class Conductor {
  /** Eighths of a bar since the start. */
  private position = 0;
  /** When that position sounds. null until the first advance(). */
  private due: number | null = null;
  private wanted: BandId;
  private leader: BandId;
  /** Semitones up from where the tune is written. Only the victory band ever leaves 0. */
  private key = 0;
  /** What is being played from when, lately and in the notes already handed out. */
  private harmony: { time: number; notes: number[] }[] = [];
  private readonly r: Rng;

  constructor(first: BandId, r: Rng) {
    this.r = r;
    this.wanted = first;
    this.leader = first;
  }

  /** The player is with this band now. */
  follow(band: BandId): void { this.wanted = band; }

  /** Notes for everything between where we got to and `horizon`, and the changes of band on the way. */
  advance(now: number, horizon: number): { cues: Cue[]; entries: Entry[] } {
    const cues: Cue[] = [];
    const entries: Entry[] = [];
    if (this.due === null) {
      this.due = now + 0.06;
      this.leader = this.wanted;
      entries.push({ time: this.due, band: this.leader, blend: false });
    }
    // The page was asleep. Skip what was missed, stay on the beat.
    while (this.due < now) { this.due += BANDS[this.leader].bar / 8; this.position++; }
    while (this.due < horizon) {
      if (this.position % (8 * PHRASE) === 0 && this.wanted !== this.leader) entries.push(this.change(cues, this.due));
      // The victory band goes up a semitone every section until it hurts, and then drops a fourth.
      else if (this.position % (8 * BARS_PER_SECTION) === 0 && this.leader === 'manic') this.key = (this.key + 1) % 6;
      if (this.position % 8 === 0) this.harmonise(this.due);
      this.play(cues, this.leader, this.position, this.due);
      this.due += BANDS[this.leader].bar / 8;
      this.position++;
    }
    return { cues, entries };
  }

  private change(cues: Cue[], time: number): Entry {
    const old = this.leader;
    // G major and G minor at once is nobody's idea of a cross-fade: then the old band stops where the new one starts.
    const blend = this.key === 0 && BANDS[old].minor === BANDS[this.wanted].minor;
    if (blend) for (let k = 0; k < 8; k++) this.play(cues, old, this.position + k, time + (k * BANDS[old].bar) / 8);
    this.leader = this.wanted;
    this.key = 0;
    return { time, band: this.leader, blend };
  }

  private play(cues: Cue[], band: BandId, position: number, start: number): void {
    const { bar, parts } = BANDS[band];
    const at = position % EIGHTHS;
    const from = (at % 8) / 8;
    for (const note of barFor(band, Math.floor(at / 8))) {
      if (note.at < from || note.at >= from + 1 / 8) continue;
      const tuned = INSTRUMENTS[parts[note.part]!.instrument].roots.length > 1;
      cues.push({
        // Nobody is a machine: a few thousandths late, a little harder or softer.
        time: start + (note.at - from) * bar + between(this.r, 0, 0.006), velocity: note.velocity * between(this.r, 0.93, 1),
        seconds: note.length * bar, band, part: note.part, midi: note.midi + (tuned ? this.key : 0), scoop: note.slideFrom === null ? 0 : (note.slideFrom - note.midi) * 100,
      });
    }
  }

  private harmonise(time: number): void {
    const [first, second] = chordsAt(this.leader, Math.floor(this.position / 8) % FORM_BARS);
    const { bar } = BANDS[this.leader];
    for (const [chord, at] of [[first, 0], [second, halfway(this.leader)]] as const) this.harmony.push({ time: time + at * bar, notes: voicing(chord, 0).map(midi => midi + this.key) });
    // Two bars back is history.
    this.harmony = this.harmony.filter(h => h.time > time - 2 * bar);
  }

  /** The chord that sounds at a moment not further ahead than what has been handed out: three notes in close position from G below middle C, low to high. null before the first bar. */
  chordAt(time: number): readonly number[] | null {
    return this.harmony.findLast(h => h.time <= time)?.notes ?? null;
  }
}
