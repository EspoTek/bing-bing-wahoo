/**
 * The tune, as data. Original: the hook is the hero's three noises ("bing, bing, wa-HOO", D D E-B) and everything else
 * grew out of that. G major, bars of 8 sixteenths (2/4). `C5:2` is a note and its length in sixteenths, `.` is a rest,
 * `~` in front of a note slides up into it from the one before.
 */

/** A the tune, R the tune again with a cloud over it, V the tune in sixteenths, T the tune with a turnaround, B the bridge, C in the minor for the tuba, D and E the trio, in C major. */
type SectionId = 'A' | 'R' | 'V' | 'T' | 'B' | 'C' | 'D' | 'E';
interface Section {
  /** One entry per bar; a slash splits the bar in half. */
  chords: string[];
  /** The tune. In section C it belongs to the tuba, two octaves down. */
  lead: string[];
  /** Whatever answers the tune, or holds long notes against it. */
  echo: string[];
  /** How loud everybody plays, in dB: in the first bar and in the last, with a straight line between. */
  loud: readonly [number, number];
}

export const SECTIONS: Record<SectionId, Section> = {
  A: {
    loud: [-1.5, -1],
    chords: ['G', 'G6', 'C', 'D7', 'G', 'E7', 'Am/D7', 'G'],
    lead: [
      'D5:1 .:3 D5:1 .:3', //                    bing    bing
      'E5:1 ~B5:5 A5:1 G5:1', //                 wa-HOO da-da
      'E5:1 G5:2 E5:1 C5:2 E5:2',
      'D5:1 F#5:1 A5:2 .:4',
      'D5:1 .:3 D5:1 .:3', //                    bing    bing
      'E5:1 ~D6:5 C6:1 B5:1', //                 wa-HOOOO da-da
      'C6:1 A5:2 E5:1 F#5:1 A5:1 F#5:1 D5:1',
      'G5:2 .:2 G4:2 .:2', //                    dum. (honk)
    ],
    echo: ['.:2 B5:1 .:3 B5:1 .:1', '.:8', '.:8', '.:4 C5:1 A4:1 F#4:1 D4:1', '.:2 B5:1 .:3 B5:1 .:1', '.:8', '.:8', '.:3 D5:1 .:1 D5:1 B4:1 D5:1'],
  },
  R: {
    loud: [-0.5, 0],
    chords: ['G', 'G6', 'C', 'Cm', 'G', 'E7', 'A7/D7', 'G'],
    lead: [
      'D5:1 .:3 D5:1 .:3',
      'E5:1 ~B5:5 A5:1 G5:1',
      'E5:1 G5:2 E5:1 C6:3 A5:1',
      'G5:1 Eb5:2 C5:1 Eb5:4', //                oh dear
      'D5:1 .:3 D5:1 .:3', //                    never mind
      'E5:1 ~D6:3 B5:2 G#5:2',
      'A5:1 C#6:1 E6:2 D6:1 C6:1 A5:1 F#5:1',
      'G5:1 .:1 D5:1 .:1 G5:3 .:1',
    ],
    echo: ['.:2 B5:1 .:3 B5:1 .:1', '.:8', '.:8', '.:5 G4:1 C5:1 Eb5:1', '.:2 B5:1 .:3 B5:1 .:1', '.:8', '.:8', '.:8'],
  },
  V: {
    loud: [-0.5, 0],
    chords: ['G', 'G6', 'C', 'D7', 'G', 'E7', 'Am/D7', 'G'],
    lead: [
      'D5:1 B4:1 D5:1 G5:1 D5:1 B4:1 G4:1 B4:1', // the bings are still in there, on the beats
      'E5:1 G5:1 B5:1 D6:1 B5:1 G5:1 A5:1 G5:1',
      'E5:1 G5:1 C6:1 G5:1 E5:1 G5:1 C5:1 E5:1',
      'D5:1 F#5:1 A5:1 C6:1 A5:1 F#5:1 D5:1 F#5:1',
      'D5:1 B4:1 D5:1 G5:1 D5:1 G5:1 B5:1 D6:1',
      'E6:2 D6:1 B5:1 G#5:1 B5:1 D6:1 B5:1',
      'C6:1 A5:1 E5:1 A5:1 F#5:1 A5:1 C6:1 F#5:1',
      'G5:1 B5:1 G5:1 D5:1 G4:2 .:2',
    ],
    echo: ['B4:4 D5:4', 'B4:4 E5:4', 'C5:4 E5:4', 'D5:4 C5:4', 'B4:4 D5:4', 'E5:4 B4:4', 'C5:4 A4:4', 'B4:3 .:1 D5:2 .:2'],
  },
  T: {
    loud: [0, 0.5],
    chords: ['G', 'G6', 'C', 'Cm', 'G/E7', 'A7/D7', 'G/E7', 'A7/D7'],
    lead: [
      'D5:1 .:3 D5:1 .:3',
      'E5:1 ~B5:5 A5:1 G5:1',
      'E5:1 G5:2 E5:1 C6:3 A5:1',
      'G5:1 Eb5:2 C5:1 Eb5:4',
      'D5:1 G5:2 B5:1 G#5:1 B5:2 D6:1', //       twice round the block
      'C#6:1 A5:2 E5:1 F#5:1 A5:2 C6:1',
      'B5:1 G5:2 D5:1 E5:1 G#5:2 B5:1',
      'A5:1 G5:1 E5:1 C#5:1 D5:1 F#5:1 A5:1 .:1', // and in again at the front door
    ],
    echo: ['.:2 B5:1 .:3 B5:1 .:1', '.:8', '.:8', '.:5 G4:1 C5:1 Eb5:1', 'D5:4 B4:4', 'E5:4 C5:4', 'D5:4 B4:4', 'C#5:4 C5:3 .:1'],
  },
  B: {
    loud: [-1, 0.5],
    chords: ['C', 'Cm', 'G', 'E7', 'A7', 'A7', 'D7', 'D7'],
    lead: [
      'G5:1 E5:2 G5:1 C6:3 B5:1',
      'G5:1 Eb5:2 G5:1 C6:3 Bb5:1', //           the same, sulking
      'B5:1 G5:2 B5:1 D6:3 B5:1',
      'G#5:1 E5:2 G#5:1 B5:3 .:1',
      'C#6:1 A5:2 C#6:1 E6:3 C#6:1',
      'G5:1 .:1 E5:1 .:1 C#5:1 .:1 A4:1 .:1', // down the stairs
      'D5:1 D#5:1 E5:1 F5:1 F#5:1 F5:1 F#5:1 G5:1', // up the stairs, tripping once
      'A5:1 A#5:1 B5:1 C6:1 ~D6:3 .:1',
    ],
    echo: ['C5:4 E5:4', 'C5:4 Eb5:4', 'B4:4 D5:4', 'B4:4 E5:4', 'C#5:4 E5:4', 'E5:4 G4:4', 'C5:4 A4:4', 'C5:4 F#5:3 .:1'],
  },
  C: {
    loud: [-1.5, 0],
    chords: ['Em', 'Em', 'B7', 'B7', 'C', 'G', 'A7', 'D7'],
    lead: [
      'E5:2 B4:1 E5:1 G5:2 E5:2',
      'B4:2 E5:2 G5:1 F#5:1 E5:2',
      'D#5:2 B4:1 D#5:1 F#5:2 D#5:2',
      'A5:2 F#5:2 D#5:2 B4:2',
      'C5:2 E5:1 C5:1 G5:2 E5:2',
      'B4:2 D5:2 G5:3 .:1',
      'A5:1 G5:1 E5:1 C#5:1 A4:2 E5:2',
      'D5:2 .:6',
    ],
    echo: ['.:8', '.:5 B5:1 G5:1 B5:1', '.:8', '.:5 A5:1 F#5:1 A5:1', '.:8', '.:5 B5:1 D6:1 B5:1', '.:8', '.:4 D5:1 .:1 D5:1 .:1'],
  },
  D: {
    loud: [-2, -1.5],
    chords: ['C', 'Am', 'Dm', 'G7', 'C', 'A7', 'Dm/G7', 'C/C7'],
    lead: [
      'G5:4 E5:4', //                            bing... bing... (lying on its back in the grass)
      'A5:2 ~E6:6', //                           wa-hooooo
      'D6:3 C6:1 A5:2 F5:2',
      'G5:4 B5:2 D6:2',
      'G5:4 E5:4',
      'A5:2 ~E6:4 C#6:2',
      'D6:2 A5:2 B5:2 F5:2',
      'C6:4 Bb5:3 .:1',
    ],
    echo: ['.:8', '.:4 A4:1 C5:1 E5:1 C5:1', '.:8', '.:4 G4:1 B4:1 D5:1 F5:1', '.:8', '.:4 C#5:1 E5:1 G5:1 E5:1', '.:8', '.:4 E5:1 G5:1 C5:1 E5:1'],
  },
  E: {
    loud: [-1.5, 0],
    chords: ['F', 'Fm', 'C', 'A7', 'D7', 'D7', 'G/E7', 'A7/D7'],
    lead: [
      'A5:4 C6:4',
      'Ab5:4 C6:3 .:1',
      'G5:4 E6:4',
      'E6:2 C#6:2 A5:4',
      'F#5:2 A5:2 D6:4',
      'C6:2 A5:2 F#5:2 D5:2',
      'G5:2 B5:2 G#5:2 B5:2', //                 awake again, and walking home
      'A5:1 C#6:1 E6:2 D6:1 C6:1 A5:1 F#5:1',
    ],
    echo: ['C5:4 A4:4', 'C5:4 Ab4:4', 'E5:4 C5:4', 'C#5:4 E5:4', 'C5:4 A4:4', 'F#4:4 A4:4', 'B4:4 E5:4', 'C#5:4 C5:4'],
  },
};

/**
 * The order things are played in: four minutes in the meadow before it begins again. A, R and V end on G, which leads home and also into the C of a bridge
 * or a trio; T, B, C and E end on D7, which leads to a G or, by surprise, to the E minor of C.
 */
export const FORM: readonly SectionId[] = [...'ARBTCVBTRDEVBTCARBTVDETCRBVT'] as SectionId[];
export const BARS_PER_SECTION = 8;
export const FORM_BARS = FORM.length * BARS_PER_SECTION;

/** Places in FORM by name: 'B' is every bridge, 'B2' the second one. Several with spaces between. Throws for one that is not there. */
export function slotsNamed(names: string): number[] {
  return names.split(' ').flatMap(name => {
    const m = /^([A-Z])(\d*)$/.exec(name);
    if (!m) throw new Error(`Song: "${name}" is not the name of a section`);
    const all = FORM.flatMap((id, slot) => (id === m[1] ? [slot] : []));
    const some = m[2] ? all.slice(Number(m[2]) - 1, Number(m[2])) : all;
    if (!some.length) throw new Error(`Song: there is no "${name}" in the form`);
    return some;
  });
}

// ---------------------------------------------------------------- reading it

export interface Tone { /** Sixteenth in the bar, 0..7. */ step: number; steps: number; midi: number; slide: boolean }
export interface Chord { root: number; /** Pitch classes, root first. */ tones: number[]; name: string }

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function pitchClass(text: string): number {
  const letter = LETTERS[text[0]!];
  if (letter === undefined) throw new Error(`Not a note: "${text}"`);
  return (letter + (text[1] === '#' ? 1 : text[1] === 'b' ? 11 : 0)) % 12;
}
export function readBar(text: string): Tone[] {
  const out: Tone[] = [];
  let step = 0;
  for (const token of text.split(' ')) {
    const m = /^(~?)(\.|[A-G][#b]?(\d)):(\d)$/.exec(token);
    if (!m) throw new Error(`Song: cannot read "${token}" in "${text}"`);
    const steps = Number(m[4]);
    if (m[2] !== '.') out.push({ step, steps, midi: 12 * (Number(m[3]) + 1) + pitchClass(m[2]!), slide: m[1] === '~' });
    step += steps;
  }
  if (step !== 8) throw new Error(`Song: ${step} sixteenths in the bar "${text}"`);
  return out;
}

const QUALITIES: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], '6': [0, 4, 7, 9], m7b5: [0, 3, 6, 10] };
export function readChord(name: string): Chord {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  const quality = m && QUALITIES[m[2]!];
  if (!quality) throw new Error(`Song: no such chord "${name}"`);
  const root = pitchClass(m[1]!);
  return { root, name, tones: quality.map(q => (root + q) % 12) };
}

/** What each chord turns into when the whole thing goes to G minor. */
const MINOR_CHORDS: Record<string, string> = {
  G: 'Gm', G6: 'Eb', C: 'Cm', Cm: 'Cm', D7: 'D7', E7: 'Eb', Am: 'Am7b5', A7: 'Am7b5', Em: 'Eb', B7: 'Bb7', Dm: 'Dm7b5', G7: 'G7', C7: 'C7', F: 'Fm', Fm: 'Dm7b5',
};
export function minorChord(name: string): string {
  const to = MINOR_CHORDS[name];
  if (!to) throw new Error(`Song: no minor version of "${name}"`);
  return to;
}
/** The same for a note: thirds, sixths and sevenths come down, except the leading note over D7. */
export function minorNote(midi: number, chord: Chord): number {
  const pc = midi % 12;
  if (chord.tones.includes(pc)) return midi;
  return [11, 4, 3, 8, 1, 10, 6].includes(pc) || (pc === 9 && chord.tones.includes(8)) ? midi - 1 : midi;
}
