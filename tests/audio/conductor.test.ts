import { describe, expect, it } from 'vitest';
import { BANDS, barFor, type BandId } from '../../src/audio/arrange.ts';
import { Conductor, type Cue, type Entry } from '../../src/audio/conductor.ts';
import { FORM_BARS } from '../../src/audio/song.ts';
import { seeded } from '../../src/math.ts';

const AHEAD = 0.35;
function run(c: Conductor, from: number, to: number, frame = 1 / 60): { cues: Cue[]; entries: Entry[] } {
  const out = { cues: [] as Cue[], entries: [] as Entry[] };
  for (let now = from; now < to; now += frame) { const { cues, entries } = c.advance(now, now + AHEAD); out.cues.push(...cues); out.entries.push(...entries); }
  return out;
}
/** The most that a note may be late by, for the sake of life. */
const HUMAN = 0.0061;
/** Seconds that a cue is behind where the score has it, given when the band began and at which bar of the form. */
function late(cue: Cue, began: number, firstBar: number): number {
  const { bar } = BANDS[cue.band];
  let best = Infinity;
  const n = Math.floor((cue.time - began) / bar);
  for (const k of [n - 1, n]) for (const note of barFor(cue.band, (((firstBar + k) % FORM_BARS) + FORM_BARS) % FORM_BARS)) {
    const off = cue.time - (began + (k + note.at) * bar);
    if (note.part === cue.part && off > -1e-6 && off < best) best = off;
  }
  return best;
}

describe('the conductor', () => {
  it('hands notes out ahead of time, never late, at any frame rate', () => {
    for (const frame of [1 / 144, 1 / 60, 1 / 12]) {
      const c = new Conductor('meadow', seeded(3));
      for (let now = 0; now < 12; now += frame) for (const cue of c.advance(now, now + AHEAD).cues) { expect(cue.time).toBeGreaterThanOrEqual(now); expect(cue.time).toBeLessThan(now + AHEAD + 0.16); }
    }
  });

  it.each(Object.keys(BANDS) as BandId[])('%s keeps one tempo, to within a few thousandths of a second, from the first bar to the hundredth', id => {
    const { cues, entries } = run(new Conductor(id, seeded(3)), 0, 100 * BANDS[id].bar, 0.05);
    expect(entries).toEqual([{ time: 0.06, band: id, blend: false }]);
    expect(cues.length).toBeGreaterThan(1000);
    for (const cue of cues) expect(late(cue, 0.06, 0), `note at ${cue.time.toFixed(3)}`).toBeLessThan(HUMAN);
  });

  it('changes bands on a bar line, at the same bar of the tune, each in its own tempo from first note to last', () => {
    const c = new Conductor('meadow', seeded(3));
    run(c, 0, 5);
    c.follow('sky');
    const { cues, entries } = run(c, 5, 16);
    expect(entries).toHaveLength(1);
    const { time, band, blend } = entries[0]!;
    expect({ band, blend }).toEqual({ band: 'sky', blend: true });
    const bars = (time - 0.06) / BANDS.meadow.bar;
    expect(bars).toBeCloseTo(6, 6);
    for (const cue of cues) expect(cue.band === 'sky' ? late(cue, time, 6) : late(cue, 0.06, 0), `${cue.band} at ${cue.time.toFixed(3)}`).toBeLessThan(HUMAN);
    // The old band plays one bar more, under the new one.
    const old = cues.filter(q => q.band === 'meadow').map(q => q.time);
    expect(Math.max(...old)).toBeGreaterThan(time + 0.5 * BANDS.meadow.bar);
    expect(Math.max(...old)).toBeLessThan(time + BANDS.meadow.bar + HUMAN);
  });

  it('never has a band in G major and one in G minor playing at once', () => {
    const c = new Conductor('meadow', seeded(3));
    run(c, 0, 5);
    c.follow('cave');
    const { cues, entries } = run(c, 5, 12);
    expect(entries[0]).toMatchObject({ band: 'cave', blend: false });
    expect(Math.max(...cues.filter(q => q.band === 'meadow').map(q => q.time))).toBeLessThan(entries[0]!.time + HUMAN);
  });

  it('takes the victory band up a semitone with every section, and brings it in where the others were', () => {
    const c = new Conductor('meadow', seeded(3));
    run(c, 0, 5);
    c.follow('manic');
    const { cues } = run(c, 5, 60);
    const tuba = BANDS.manic.parts.findIndex(p => p.instrument === 'tuba');
    const keys = [...new Set(cues.filter(q => q.band === 'manic').map(q => q.midi - 60))];
    expect(keys.length).toBeGreaterThan(12);
    const lowest = (from: number, to: number): number => Math.min(...cues.filter(q => q.band === 'manic' && q.part === tuba && q.time > from && q.time < to).map(q => q.midi));
    expect(lowest(6.5, 7.8)).toBe(31);
    // Section two begins at bar 8, two manic bars after the change at bar 6: in A flat, and in A after that.
    expect(lowest(8, 13)).toBe(32);
  });

  it('skips what it slept through and stays on the grid', () => {
    const c = new Conductor('meadow', seeded(3));
    run(c, 0, 4);
    const { cues } = c.advance(9.2, 9.55);
    expect(cues.length).toBeGreaterThan(3);
    for (const cue of [...cues, ...run(c, 9.22, 13).cues]) { expect(cue.time).toBeGreaterThanOrEqual(9.2); expect(late(cue, 0.06, 0)).toBeLessThan(HUMAN); }
  });

  it('knows what chord is sounding, for whoever wants to sing along', () => {
    const c = new Conductor('meadow', seeded(3));
    expect(c.chordAt(1)).toBeNull();
    run(c, 0, 0.1);
    expect(c.chordAt(0.1)).toEqual([55, 59, 62]); // G B D
    run(c, 0.1, 6.5);
    expect(c.chordAt(0.06 + 6.2 * 1.06)).toEqual([57, 60, 64]); // A C E, in bar seven
    expect(c.chordAt(0.06 + 6.6 * 1.06)).toEqual([60, 62, 66]); // C D F#
  });
});
