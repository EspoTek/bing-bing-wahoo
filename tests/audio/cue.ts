import type { Cue } from '../../src/audio/conductor.ts';
import { Biquad, SR } from '../../src/audio/dsp.ts';

/** One note of a sample into a stem. */
export function playCue(stem: Float32Array, sample: Float32Array, cue: Cue, rate: number, release: number): void {
  const from = Math.round(cue.time * SR);
  const hold = cue.seconds * SR;
  const gain = cue.velocity ** 1.5;
  let pos = 0;
  for (let i = 0; pos < sample.length - 1 && from + i < stem.length; i++) {
    const t = i / SR;
    const env = i < hold ? 1 : Math.exp(-(i - hold) / SR / (release / 3));
    if (env < 0.002) break;
    const k = Math.floor(pos);
    stem[from + i]! += (sample[k]! + (sample[k + 1]! - sample[k]!) * (pos - k)) * env * gain;
    pos += rate * 2 ** ((cue.scoop * Math.max(0, 1 - t / 0.07)) / 1200);
  }
}

/** Integrated loudness after BS.1770 with both gates, in LUFS. */
export function loudness(channels: Float32Array[]): number {
  const block = Math.round(0.4 * SR), hop = Math.round(0.1 * SR);
  const powers: number[] = [];
  const weighted = channels.map(c => {
    const shelf = new Biquad().set('shelfHigh', 1681.97, 0.7072, 4), high = new Biquad().set('high', 38.14, 0.5);
    return c.map(v => high.run(shelf.run(v)));
  });
  for (let from = 0; from + block <= channels[0]!.length; from += hop) {
    let p = 0;
    for (const w of weighted) for (let i = from; i < from + block; i++) p += w[i]! ** 2 / block;
    powers.push(p);
  }
  const lufs = (p: number): number => -0.691 + 10 * Math.log10(p);
  const mean = (ps: number[]): number => ps.reduce((a, b) => a + b, 0) / ps.length;
  const loud = powers.filter(p => lufs(p) > -70);
  if (!loud.length) return -Infinity;
  const gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter(p => lufs(p) > gate)));
}
