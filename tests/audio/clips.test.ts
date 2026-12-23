import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLIP_IDS, clipFor, renderPlan, renderTake, samplesOf, type ClipId } from '../../src/audio/clips.ts';
import { REFERENCE, SR, loudest, peak } from '../../src/audio/dsp.ts';
import { bljPitch, bljRate, bljShriek } from '../../src/audio/show.ts';
import { CAST } from '../../src/sim/entities/cast.ts';
import { averageSpectrum, pitchAt, share, spectrum, strongest } from './analyse.ts';

describe('every sound', () => {
  it('is level, clean at the ends, within bounds and not painful', () => {
    let done = 0;
    for (const id of CLIP_IDS) {
      const clip = clipFor(id);
      const buf = renderTake(id, 0);
      if (++done % 60 === 0) console.log(`${done}/${CLIP_IDS.length} sounds checked`);
      const say = (what: string): string => `${id}: ${what}`;
      expect(buf.every(Number.isFinite), say('finite')).toBe(true);
      expect(peak(buf), say('peak')).toBeLessThan(0.96);
      expect(Math.abs(buf.reduce((s, v) => s + v, 0) / buf.length), say('DC')).toBeLessThan(0.004);
      expect(buf.length / SR, say('length')).toBeLessThan(9);
      const spec = averageSpectrum(buf);
      // The ear is sharpest here. Hats, bells and splashes may live there; nothing else.
      if (!/hat|shaker|sleigh|triangle|musicbox|crash|sizzle|waves|surfBoost|boxHat/.test(id)) expect(share(spec, 3000, 5000), say('3-5 kHz')).toBeLessThan(0.4);
      if (clip.loopFrom === undefined) {
        expect(loudest(buf), say('loudness')).toBeCloseTo(REFERENCE, 0);
        expect(Math.abs(buf[0]!), say('start')).toBeLessThan(0.02);
        expect(Math.abs(buf[buf.length - 1]!), say('end')).toBeLessThan(0.02);
      } else {
        // Jumping back must not be a bigger step than the sound takes by itself.
        const from = Math.round(clip.loopFrom * SR);
        let step = 0;
        for (let i = from + 1; i < buf.length; i++) step = Math.max(step, Math.abs(buf[i]! - buf[i - 1]!));
        expect(Math.abs(buf[from]! - buf[buf.length - 1]!), say('seam')).toBeLessThanOrEqual(step * 1.05);
      }
    }
  });

  it('everybody has a recording of what the sim lets them say, and of nothing else', () => {
    const file = (name: string): string => readFileSync(new URL(`../../src/sim/entities/${name}.ts`, import.meta.url), 'utf8');
    const said = (source: string): string[] => [...source.matchAll(/\bsay\(([^)]*), ctx\)/g)].flatMap(m => [...m[1]!.matchAll(/'(\w+)'/g)].map(w => w[1]!));
    const deeds = CLIP_IDS.flatMap(id => (id.startsWith('deed.') ? [id.slice(5)] : [])), wanted: string[] = [];
    for (const variant of Object.keys(CAST)) {
      const own = file(`npc${variant[0]!.toUpperCase()}${variant.slice(1)}`), all = [...said(own), ...(own.includes('solid = false') ? [] : said(file('npc')))];
      wanted.push(...new Set(all.filter(what => !deeds.includes(what)).map(what => `npc.${variant}.${what}`)));
    }
    expect(wanted.length).toBeGreaterThan(15);
    expect(CLIP_IDS.filter(id => id.startsWith('npc.')).sort()).toEqual(wanted.sort());
  });

  it('is planned exactly once, and an unknown name throws', () => {
    const plan = renderPlan();
    expect(new Set(plan.map(([id, take]) => `${id}/${take}`)).size).toBe(plan.length);
    expect(plan).toHaveLength(CLIP_IDS.reduce((n, id) => n + clipFor(id).takes, 0));
    expect(() => clipFor('hero.bong' as ClipId)).toThrow(/No such sound/);
    // The first thing heard is ready before anything that is not needed for it.
    const last = Math.max(...samplesOf('meadow').map(id => plan.findIndex(([p]) => p === id)));
    expect(last).toBeLessThan(plan.length / 4);
  });
});

describe('the hero', () => {
  const formant = (buf: Float32Array, at: number, lo: number, hi: number): number => {
    // The envelope, not the nearest harmonic: smear the spectrum over one pitch period first.
    const spec = spectrum(buf, at, 1024);
    return strongest(spec.map((_, i) => { let s = 0; for (let k = -5; k <= 5; k++) s += spec[i + k] ?? 0; return s; }), lo, hi);
  };

  it('says "bing": a front vowel that closes into the nose, short, and higher the second time', () => {
    const rates = Array.from({ length: 6 }, (_, take) => renderTake('hero.bing', take));
    for (const buf of rates) {
      expect(buf.length / SR).toBeGreaterThan(0.15);
      expect(buf.length / SR).toBeLessThan(0.32);
      // Second formant up where "ee" and "ih" live.
      expect(formant(buf, 0.085, 1200, 3000)).toBeGreaterThan(1500);
      const bright = (t: number): number => share(spectrum(buf, t, 1024), 1200, 3500);
      expect(bright(0.09)).toBeGreaterThan(4 * bright(buf.length / SR - 0.05));
    }
    const mean = (id: ClipId): number => { const p = Array.from({ length: 5 }, (_, k) => pitchAt(renderTake(id, k), 0.1)!); return p.reduce((a, b) => a + b, 0) / 5; };
    expect(mean('hero.bing2')).toBeGreaterThan(1.2 * mean('hero.bing'));
  });

  it('says "wahoo": opens from w to ah, then jumps up about an octave', () => {
    for (let take = 0; take < 5; take++) {
      const buf = renderTake('hero.wahoo', take);
      const sec = buf.length / SR;
      const wah = pitchAt(buf, 0.16 * sec)!;
      const hoo = Math.max(...[0.42, 0.5, 0.6].map(x => pitchAt(buf, x * sec) ?? 0));
      expect(hoo / wah).toBeGreaterThan(1.45);
      // "oo" is dark, "ah" is not.
      expect(share(spectrum(buf, 0.2 * sec), 900, 3000)).toBeGreaterThan(share(spectrum(buf, 0.75 * sec), 900, 3000));
      expect(sec).toBeGreaterThan(0.6);
    }
  });

  it('never says a line twice the same way', () => {
    const [a, b] = [renderTake('hero.bing', 0), renderTake('hero.bing', 1)];
    expect(Math.abs(pitchAt(a, 0.1)! - pitchAt(b, 0.1)!) + Math.abs(a.length - b.length)).toBeGreaterThan(3);
  });
});

describe('the backwards long jump', () => {
  const speeds = [48, 60, 100, 200, 600, 1000, 4000, 11_100, 32_768];
  it('is said quicker and higher all the way, but never so quickly that it becomes a rattle, nor so high that it hurts', () => {
    const rates = speeds.map(bljRate), pitches = speeds.map(bljPitch);
    pitches.forEach((p, i) => { if (i > 1) expect(p).toBeGreaterThan(pitches[i - 1]!); });
    rates.slice(0, 5).forEach((r, i) => { if (i) expect(r).toBeGreaterThan(rates[i - 1]!); });
    expect(rates[1]).toBeLessThan(6);
    expect(Math.max(...rates)).toBeLessThan(15);
    // The hero says his lowest bing at about 260 Hz.
    expect(260 * pitches.at(-1)!).toBeLessThan(900);
  });
  it('has only words up to 600 and only the long note from 2,400 on', () => {
    expect(speeds.map(bljShriek)).toEqual([0, 0, 0, 0, 0, expect.closeTo(0.37, 1), 1, 1, 1]);
  });
});
