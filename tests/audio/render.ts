/**
 * Renders sounds to shots/audio/*.wav and prints what they measure like.
 *   node tests/audio/render.ts clips [name prefix]     one file per clip, all its takes in a row, plus a spectrogram
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CLIP_IDS, clipFor, renderTake } from '../../src/audio/clips.ts';
import { SR, join, loudest, peak, silence } from '../../src/audio/dsp.ts';
import { averageSpectrum, centroid, share } from './analyse.ts';

export const OUT = new URL('../../shots/audio/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

export function wav(path: string, channels: Float32Array[]): void {
  const n = channels[0]!.length;
  const data = Buffer.alloc(44 + n * channels.length * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + n * channels.length * 2, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(channels.length, 22); data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * channels.length * 2, 28); data.writeUInt16LE(channels.length * 2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(n * channels.length * 2, 40);
  let at = 44;
  for (let i = 0; i < n; i++) for (const c of channels) { data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, c[i]!)) * 32767), at); at += 2; }
  writeFileSync(path, data);
}
export function picture(path: string, size = '1200x400', top = 16000): void {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path, '-lavfi', `aresample=${top},aformat=channel_layouts=mono,showspectrumpic=s=${size}:legend=1:scale=log:win_func=hann:drange=60`, path.replace(/\.wav$/, '.png')]);
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
}

if (process.argv[2] === 'clips') {
  const prefix = process.argv[3] ?? '';
  let total = 0, spent = 0;
  console.log('clip                       takes   sec cpu/ms  LUFS   peak  centroid   <300  .3-1k   1-3k   3-5k    >5k     DC');
  for (const id of CLIP_IDS.filter(k => k.startsWith(prefix))) {
    const t0 = process.cpuUsage();
    const takes = Array.from({ length: clipFor(id).takes }, (_, k) => renderTake(id, k));
    const { user, system } = process.cpuUsage(t0);
    const ms = (user + system) / 1000;
    const all = join(...takes.flatMap(t => [t, silence(0.12)]));
    const spec = averageSpectrum(all);
    const sec = takes.reduce((s, t) => s + t.length / SR, 0);
    total += sec; spent += ms;
    const pc = (lo: number, hi: number): string => `${(100 * share(spec, lo, hi)).toFixed(0)}%`.padStart(6);
    console.log(`${id.padEnd(26)} ${String(takes.length).padStart(5)} ${(sec / takes.length).toFixed(2).padStart(5)} ${ms.toFixed(0).padStart(5)} ${Math.max(...takes.map(t => loudest(t))).toFixed(1).padStart(6)} ${Math.max(...takes.map(peak)).toFixed(2).padStart(6)} ${centroid(spec).toFixed(0).padStart(8)}  ${pc(0, 300)} ${pc(300, 1000)} ${pc(1000, 3000)} ${pc(3000, 5000)} ${pc(5000, 16001)}  ${(all.reduce((s, v) => s + v, 0) / all.length).toFixed(5)}`);
    if (prefix) { wav(`${OUT}${id}.wav`, [all]); picture(`${OUT}${id}.wav`); }
  }
  console.log(`${total.toFixed(0)} s of sound (${((total * SR * 4) / 1e6).toFixed(0)} MB) in ${(spent / 1000).toFixed(1)} s`);
}
if (process.argv[2] === 'music') {
  const { BANDS } = await import('../../src/audio/arrange.ts');
  const { FORM_BARS } = await import('../../src/audio/song.ts');
  const { mixdown } = await import('./mixdown.ts');
  const { loudness } = await import('./cue.ts');
  for (const id of (Object.keys(BANDS) as (keyof typeof BANDS)[]).filter(k => !process.argv[3] || process.argv[3].split(',').includes(k))) {
    const seconds = BANDS[id].bar * FORM_BARS;
    const { left, right, stems, cues } = mixdown(id, seconds);
    const spec = averageSpectrum(left.map((v, i) => (v + right[i]!) / 2));
    console.log(`\n${id}: ${seconds.toFixed(0)} s, ${loudness([left, right]).toFixed(1)} LUFS, peak ${Math.max(peak(left), peak(right)).toFixed(2)}, ${(cues.length / seconds).toFixed(1)} notes/s, centroid ${centroid(spec).toFixed(0)}, 3-5k ${(100 * share(spec, 3000, 5000)).toFixed(1)}%, <120 ${(100 * share(spec, 0, 120)).toFixed(0)}%`);
    console.log(stems.map(s => `  ${s.name.padEnd(18)} ${s.lufs.toFixed(1)}`).join('\n'));
    wav(`${OUT}music-${id}.wav`, [left, right]);
  }
}
