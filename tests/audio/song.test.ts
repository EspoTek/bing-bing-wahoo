import { describe, expect, it } from 'vitest';
import { BANDS, PLAYERS, barFor, type BandId } from '../../src/audio/arrange.ts';
import { renderTake, type ClipId } from '../../src/audio/clips.ts';
import { SR } from '../../src/audio/dsp.ts';
import { INSTRUMENTS, sampleFor } from '../../src/audio/instruments.ts';
import { BARS_PER_SECTION, FORM, FORM_BARS, SECTIONS, minorChord, minorNote, readBar, readChord, slotsNamed } from '../../src/audio/song.ts';

const ids = Object.keys(BANDS) as BandId[];
const pc = (midi: number): number => ((midi % 12) + 12) % 12;
const chordAt = (id: BandId, bar: number, half: 0 | 1): ReturnType<typeof readChord> => {
  const text = SECTIONS[FORM[Math.floor(bar / BARS_PER_SECTION)]!].chords[bar % BARS_PER_SECTION]!.split('/');
  const name = text[half] ?? text[0]!;
  return readChord(BANDS[id].minor ? minorChord(name) : name);
};

const known = new Map<ClipId, { sec: number; sustains: boolean }>();
/** How long a recording is, and whether it is still sounding at the end or has died away by itself. */
function recording(id: ClipId): { sec: number; sustains: boolean } {
  let it = known.get(id);
  if (!it) {
    const buf = renderTake(id, 0), n = Math.round(0.05 * SR);
    const power = (from: number): number => buf.subarray(Math.max(0, from), Math.max(0, from) + n).reduce((s, v) => s + v * v, 0);
    const loudest = Math.max(...Array.from({ length: Math.ceil(buf.length / n) }, (_, k) => power(k * n)));
    // The very last hundredth is faded out in any case.
    known.set(id, it = { sec: buf.length / SR, sustains: buf.length > 5 * n && power(buf.length - 2 * n) > loudest / 100 });
  }
  return it;
}

describe('the tune', () => {
  it('has eight full bars of everything in every section', () => {
    for (const s of Object.values(SECTIONS)) {
      expect(s.chords).toHaveLength(BARS_PER_SECTION);
      for (const line of [s.lead, s.echo]) { expect(line).toHaveLength(BARS_PER_SECTION); line.forEach(readBar); }
    }
  });

  it('stands on the chord on every beat, in G and in G minor', () => {
    for (const minor of [false, true]) for (const [id, s] of Object.entries(SECTIONS)) for (const line of [s.lead, s.echo]) line.forEach((text, bar) => {
      const names = s.chords[bar]!.split('/');
      for (const tone of readBar(text)) {
        if (tone.step % 4) continue;
        const name = names[tone.step < 4 ? 0 : 1] ?? names[0]!;
        const chord = readChord(minor ? minorChord(name) : name);
        const midi = minor ? minorNote(tone.midi, chord) : tone.midi;
        expect(chord.tones, `${id} bar ${bar + 1} step ${tone.step}: ${midi} over ${chord.name}`).toContain(pc(midi));
      }
    });
  });

  it('is singable: no leap over an octave inside a phrase, a range of under two octaves', () => {
    for (const s of Object.values(SECTIONS)) {
      const notes = s.lead.flatMap(readBar).map(t => t.midi);
      expect(Math.max(...notes) - Math.min(...notes)).toBeLessThan(24);
      for (let i = 1; i < notes.length; i++) expect(Math.abs(notes[i]! - notes[i - 1]!)).toBeLessThanOrEqual(12);
    }
  });
});

describe('the form', () => {
  it('goes from every section into the next by a fifth down, or by the one surprise', () => {
    FORM.forEach((section, slot) => {
      const next = SECTIONS[FORM[(slot + 1) % FORM.length]!].chords[0]!.split('/')[0]!, last = SECTIONS[section].chords.at(-1)!.split('/').at(-1)!;
      const step = (readChord(next).root - readChord(last).root + 12) % 12;
      // 5: home. 0: the same chord again. D7 to E minor: the surprise. G to E minor: its shadow.
      expect(step === 5 || step === 0 || next === 'Em', `${section} ends on ${last}, ${FORM[(slot + 1) % FORM.length]} begins on ${next}`).toBe(true);
    });
  });

  it('knows its sections by name, and nothing else', () => {
    expect(slotsNamed('A1 A2')).toEqual(slotsNamed('A'));
    expect(() => slotsNamed('A9')).toThrow(/no "A9"/);
    expect(() => slotsNamed('Q')).toThrow();
  });

  it('in the meadow, never scores two sections of the whole form alike, and changes the tune or its player every eight bars', () => {
    const scoring = PLAYERS.meadow.map((players, slot) => `${FORM[slot]} ${players.join()}`);
    expect(new Set(scoring).size).toBe(FORM.length);
    const who = (slot: number): string => PLAYERS.meadow[slot % FORM.length]!.map(i => BANDS.meadow.parts[i]!).filter(p => p.play === 'lead').sort((a, b) => b.db - a.db)[0]!.instrument;
    for (let slot = 0; slot < FORM.length; slot++) {
      const next = (slot + 1) % FORM.length;
      expect(who(slot) !== who(next) || FORM[slot] !== FORM[next], `slot ${slot + 1}`).toBe(true);
      expect(new Set([who(slot), who(slot + 1), who(slot + 2)]).size, `slots ${slot + 1} to ${slot + 3}`).toBeGreaterThan(1);
    }
  });
});

describe.each(ids)('%s', id => {
  const score = Array.from({ length: FORM_BARS }, (_, n) => barFor(id, n));
  const { parts } = BANDS[id];

  it('has somebody with the tune in every section, and no two who fight over it', () => {
    PLAYERS[id].forEach((players, slot) => {
      const leads = players.map(i => parts[i]!).filter(p => p.play === 'lead');
      expect(leads.length, `${FORM[slot]} in slot ${slot + 1}`).toBeGreaterThan(0);
      expect(leads.filter(p => p.db === Math.max(...leads.map(q => q.db))).length, `${FORM[slot]} in slot ${slot + 1}`).toBe(1);
    });
  });

  it('has notes in every bar, inside the bar, in order', () => {
    expect(score).toHaveLength(FORM_BARS);
    for (const bar of score) {
      expect(bar.length).toBeGreaterThan(3);
      bar.forEach((n, i) => { expect(n.at).toBeGreaterThanOrEqual(i ? bar[i - 1]!.at : 0); expect(n.at).toBeLessThan(1); expect(n.length).toBeGreaterThan(0); });
    }
  });

  it('keeps every player near what was recorded for them', () => {
    for (const note of score.flat()) {
      const { instrument } = parts[note.part]!;
      const { roots } = INSTRUMENTS[instrument];
      const away = Math.min(...roots.map(r => Math.abs(r - note.midi)));
      expect(away, `${instrument} at ${note.midi}`).toBeLessThanOrEqual(7);
    }
  });

  it('never holds a note for longer than there is a recording of it', () => {
    for (const note of score.flat()) {
      const { instrument } = parts[note.part]!;
      // The victory band climbs up to five semitones, and higher notes are over sooner.
      const { clip, rate } = sampleFor(instrument, note.midi + (id === 'manic' && INSTRUMENTS[instrument].roots.length > 1 ? 5 : 0));
      const { sec, sustains } = recording(clip);
      if (sustains) expect((note.length * BANDS[id].bar + INSTRUMENTS[instrument].release) * rate, `${instrument} ${note.midi}`).toBeLessThan(sec);
    }
  });

  it('never has two players a semitone apart on a beat', () => {
    const beats = BANDS[id].beats === 3 ? [0, 1 / 3, 2 / 3] : [0, 0.5];
    score.forEach((bar, n) => beats.forEach(beat => {
      const sounding = bar.filter(note => INSTRUMENTS[parts[note.part]!.instrument].roots.length > 1 && Math.abs(note.at - beat) < 0.012);
      for (const a of sounding) for (const b of sounding) {
        const gap = Math.abs(a.midi - b.midi);
        expect(gap === 1, `bar ${n + 1} beat ${beat.toFixed(2)}: ${parts[a.part]!.instrument} ${a.midi} against ${parts[b.part]!.instrument} ${b.midi}`).toBe(false);
      }
    }));
  });

  it('plays only chord notes in the accompaniment', () => {
    score.forEach((bar, n) => {
      for (const note of bar) {
        const { play } = parts[note.part]!;
        if ((typeof play === 'object' && 'beat' in play) || play === 'lead' || play === 'echo') continue;
        // The bass walks up to the next section in the last bar of one.
        if (play === 'oom' && n % BARS_PER_SECTION === BARS_PER_SECTION - 1 && note.at > 0) continue;
        // And takes its last step of a bar from just below the next one when it walks.
        if (play === 'walk' && note.at >= 0.74) continue;
        const half = note.at < (BANDS[id].beats === 3 ? 2 / 3 : 0.5) - 1e-6 ? 0 : 1;
        expect(chordAt(id, n, half).tones, `${parts[note.part]!.instrument} ${String(play)} bar ${n + 1} at ${note.at.toFixed(2)}: ${note.midi}`).toContain(pc(note.midi));
      }
    });
  });
});
