/** Measuring sound without ears. Used by the tests and by tests/audio/render.ts. */
import { SR } from '../../src/audio/dsp.ts';

/** Power per bin (SR / size Hz apart) of a Hann-windowed stretch around `at` seconds. */
export function spectrum(buf: Float32Array, at: number, size = 2048): Float64Array {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const from = Math.round(at * SR) - size / 2;
  for (let i = 0; i < size; i++) {
    const v = buf[from + i];
    re[i] = v === undefined ? 0 : v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  }
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = re[i]!; re[i] = re[j]!; re[j] = t; }
  }
  for (let len = 2; len <= size; len <<= 1) {
    const wr = Math.cos((-2 * Math.PI) / len);
    const wi = Math.sin((-2 * Math.PI) / len);
    for (let i = 0; i < size; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b]! * cr - im[b]! * ci, xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr; im[b] = im[a]! - xi; re[a]! += xr; im[a]! += xi;
        const n = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = n;
      }
    }
  }
  const out = new Float64Array(size / 2);
  for (let i = 0; i < out.length; i++) out[i] = (re[i]! ** 2 + im[i]! ** 2) / (size * size * 0.375) * 4;
  return out;
}

/** Average power spectrum of the whole buffer. */
export function averageSpectrum(buf: Float32Array, size = 2048): Float64Array {
  const sum = new Float64Array(size / 2);
  let n = 0;
  for (let at = size / 2 / SR; at < Math.max(size / 2 / SR + 1e-6, buf.length / SR); at += size / 2 / SR, n++) spectrum(buf, at, size).forEach((v, i) => { sum[i]! += v; });
  return sum.map(v => v / n);
}

/** Share (0..1) of the energy that lies between two frequencies. */
export function share(spec: Float64Array, lo: number, hi: number): number {
  const hz = SR / 2 / spec.length;
  let part = 0, all = 0;
  spec.forEach((v, i) => { all += v; if (i * hz >= lo && i * hz < hi) part += v; });
  return part / all;
}
export function centroid(spec: Float64Array): number {
  const hz = SR / 2 / spec.length;
  let top = 0, all = 0;
  spec.forEach((v, i) => { all += v; top += v * i * hz; });
  return top / all;
}
/** Strongest frequency in a range. */
export function strongest(spec: Float64Array, lo: number, hi: number): number {
  const hz = SR / 2 / spec.length;
  let best = -1, at = 0;
  spec.forEach((v, i) => { if (i * hz >= lo && i * hz < hi && v > best) { best = v; at = i * hz; } });
  return at;
}
/** Pitch by autocorrelation, or null where nothing repeats. */
export function pitchAt(buf: Float32Array, at: number, lo = 60, hi = 900): number | null {
  const n = Math.round(0.04 * SR);
  const from = Math.max(0, Math.round(at * SR) - n / 2);
  const r = (lag: number): number => {
    let xy = 0, xx = 0, yy = 0;
    for (let i = from; i < from + n && i + lag < buf.length; i++) { const x = buf[i]!, y = buf[i + lag]!; xy += x * y; xx += x * x; yy += y * y; }
    return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
  };
  const scores: number[] = [];
  const first = Math.floor(SR / hi), last = Math.ceil(SR / lo);
  for (let lag = first; lag <= last; lag++) scores.push(r(lag));
  const best = Math.max(...scores);
  if (best < 0.5) return null;
  // The shortest lag nearly as good as the best: avoids answering an octave too low.
  for (let i = 1; i < scores.length - 1; i++) if (scores[i]! > best * 0.93 && scores[i]! >= scores[i - 1]! && scores[i]! >= scores[i + 1]!) return SR / (first + i);
  return SR / (first + scores.indexOf(best));
}
