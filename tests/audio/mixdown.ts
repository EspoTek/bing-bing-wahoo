/** Plays the band into arrays, the way src/audio/band.ts plays it into the browser: same cues, samples, envelopes, levels. */
import { BANDS, type BandId } from '../../src/audio/arrange.ts';
import { renderTake } from '../../src/audio/clips.ts';
import { Conductor, type Cue } from '../../src/audio/conductor.ts';
import { seeded } from '../../src/math.ts';
import { SR, dB, filter } from '../../src/audio/dsp.ts';
import { INSTRUMENTS, sampleFor } from '../../src/audio/instruments.ts';
import { loudness, playCue } from './cue.ts';

const samples = new Map<string, Float32Array>();
function sample(id: ReturnType<typeof sampleFor>['clip']): Float32Array {
  let s = samples.get(id);
  if (!s) samples.set(id, s = renderTake(id, 0));
  return s;
}

export interface Mixdown { left: Float32Array; right: Float32Array; stems: { name: string; lufs: number }[]; cues: Cue[] }
export function mixdown(band: BandId, seconds: number, seed = 1): Mixdown {
  const conductor = new Conductor(band, seeded(seed));
  const cues: Cue[] = [];
  // In small steps, as the game calls it.
  for (let now = 0; now < seconds; now += 0.05) cues.push(...conductor.advance(now, now + 0.3).cues);
  const { parts, tone, db } = BANDS[band];
  const n = Math.round(seconds * SR);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const stems = parts.map((part, index) => {
    const stem = new Float32Array(n);
    const { release } = INSTRUMENTS[part.instrument];
    for (const cue of cues) {
      if (cue.part !== index) continue;
      const { clip, rate } = sampleFor(part.instrument, cue.midi);
      playCue(stem, sample(clip), cue, rate, release);
    }
    const toned = filter(stem, 'low', tone);
    const gain = dB(part.db + db);
    const angle = ((part.pan + 1) * Math.PI) / 4;
    for (let i = 0; i < n; i++) { left[i]! += toned[i]! * gain * Math.cos(angle); right[i]! += toned[i]! * gain * Math.sin(angle); }
    const name = `${part.instrument} ${typeof part.play === 'string' ? part.play : 'beat'}`;
    return { name, lufs: loudness([toned.map(v => v * gain)]) };
  });
  return { left, right, stems, cues };
}
