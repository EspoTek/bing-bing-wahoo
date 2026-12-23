/** Everything that is neither a mouth nor the band: shoes, blows, stars, wind, places. */
import type { RegionId, SurfaceId } from '../contracts.ts';
import { HERO, bubbles, say } from './cast.ts';
import { loop, once, type Clip } from './clip.ts';
import {
  add, between, cents, curve, cut, filter, glide, harmonics, hit, join, layer, midiHz, modes, noise, room, saturate, seamless, silence, sine, wave, type Curve, type Rng,
} from './dsp.ts';
import { speak } from './voice.ts';

/** Rubber on lino: a tone that grabs, slips and grabs. */
export function squeak(r: Rng, sec: number, from: number, to: number): Float32Array<ArrayBuffer> {
  const grip = between(r, 38, 60);
  return filter(wave(sec, t => glide([0, from], [sec, to])(t) * (1 + 0.05 * Math.sin(2 * Math.PI * grip * t)), [1, 0.35, 0.12], curve([0, 0], [sec * 0.2, 1], [sec * 0.7, 0.6], [sec, 0])), 'low', 3600);
}
export const thump = (sec: number, f: number, drop = 0.45): Float32Array<ArrayBuffer> => sine(sec, glide([0, f], [sec * 0.7, f * drop]), hit(0.002, sec * 0.28));
export const puff = (r: Rng, sec: number, f: number, q = 0.8): Float32Array<ArrayBuffer> => filter(noise(sec, r, hit(0.002, sec * 0.25)), 'band', f, q);
/** Spring: a tone whose pitch wobbles ever less. */
export const boing = (sec: number, f: number, depth: number, rate: number): Float32Array<ArrayBuffer> =>
  wave(sec, t => f * (1 + 0.25 * t / sec) * cents(depth * Math.exp(-t * 3.2) * Math.sin(2 * Math.PI * rate * t * (1 + t))), [1, 0.5, 0.3, 0.12, 0.08], hit(0.003, sec * 0.3));
/** Slide whistle. */
export const whistle = (sec: number, f: Curve, amp: Curve, r: Rng): Float32Array<ArrayBuffer> => {
  const air = filter(noise(sec, r, amp), 'band', f, 5);
  return layer([sine(sec, t => f(t) * (1 + 0.006 * Math.sin(2 * Math.PI * 6 * t)), amp)], [air, 0, 0.35]);
};
export const wood = (r: Rng, f: number, sec = 0.12): Float32Array<ArrayBuffer> => layer([modes(sec, [[f, 0.018, 1], [f * 2.42, 0.01, 0.6], [f * 4.1, 0.006, 0.3]])], [puff(r, 0.02, 2200), 0, 0.5]);
/** Pebbles, crockery, teeth. */
export function scatter(r: Rng, sec: number, count: number, make1: (r: Rng) => Float32Array): Float32Array<ArrayBuffer> {
  const out = silence(sec + 0.2);
  for (let i = 0; i < count; i++) add(out, make1(r), sec * r() ** 1.6, between(r, 0.25, 1));
  return out;
}

const STEPS: Record<SurfaceId, (r: Rng) => Float32Array> = {
  // A new trainer on a gym floor, everywhere, grass included.
  default: r => layer([thump(0.05, between(r, 140, 180)), 0, 0.9], [squeak(r, between(r, 0.035, 0.06), between(r, 900, 1200), between(r, 1300, 1750)), 0.012, 0.3]),
  // Flip-flops.
  notSlippery: r => layer([puff(r, 0.04, 1100), 0, 1], [thump(0.05, 210), 0, 0.7], [puff(r, 0.035, 1700), between(r, 0.045, 0.06), 0.8]),
  slippery: r => layer([bubbles(0.09, r, 60, 260, 520), 0, 0.8], [filter(noise(0.09, r, hit(0.01, 0.03)), 'band', glide([0, 500], [0.09, 1400]), 2), 0, 0.8]),
  verySlippery: r => layer([squeak(r, 0.11, between(r, 700, 850), between(r, 1500, 1900)), 0, 0.5], [bubbles(0.1, r, 50, 200, 420), 0, 0.7]),
  ice: r => layer([modes(0.16, [[between(r, 1700, 2100), 0.03, 0.8], [2930, 0.02, 0.35], [840, 0.02, 0.6]])], [puff(r, 0.03, 2500), 0, 0.4]),
  surf: r => layer([squeak(r, 0.08, 620, between(r, 380, 480)), 0, 0.7], [puff(r, 0.06, 700), 0, 0.5]),
  bounce: r => boing(0.16, between(r, 170, 220), 500, 19),
  // Pulled off the floor each time.
  sticky: r => layer([filter(noise(0.06, r, curve([0, 0.2], [0.05, 1], [0.06, 0])), 'band', glide([0, 500], [0.06, 1500]), 2)], [sine(0.06, glide([0, 240], [0.04, 700]), hit(0.002, 0.014)), 0.055, 1]),
  conveyor: r => layer([modes(0.14, [[between(r, 410, 470), 0.03, 1], [1130, 0.02, 0.5], [1870, 0.012, 0.3]])], [thump(0.05, 120), 0, 0.6]),
  lava: r => layer([thump(0.05, 150)], [filter(noise(0.16, r, curve([0, 0], [0.02, 1], [0.16, 0])), 'band', 3000, 0.6), 0, 0.35]),
  // Footsteps on nothing are the ordinary ones, in socks.
  void: r => layer([thump(0.09, 120)], [puff(r, 0.06, 420), 0, 0.5]),
};
export const STEP_CLIPS = Object.fromEntries((Object.keys(STEPS) as SurfaceId[]).map(id => [`step.${id}`, once(4, -13, STEPS[id])])) as Record<`step.${SurfaceId}`, Clip>;

/** Two toy trumpets, one above the other, and a bell. Tunes are [seconds, upper note, lower note, length]. In tune: it plays while the band does. */
function toots(r: Rng, sec: number, tune: readonly (readonly [at: number, high: number, low: number, sec: number])[]): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  const toot = (at: number, midi: number, len: number, gain: number): void => {
    const f = midiHz(midi);
    add(out, filter(wave(len, t => f * (1 + 0.006 * Math.sin(2 * Math.PI * 5.6 * t) * Math.min(1, t * 5)), harmonics(14, k => k ** -0.75), curve([0, 0], [0.012, 1], [len * 0.8, 0.7], [len, 0])), 'low', 3200), at, gain);
  };
  for (const [at, high, low, len] of tune) {
    toot(at, high, len, 0.5);
    toot(at + between(r, 0, 0.012), low, len, 0.36);
    toot(at, high - 24, Math.min(len, 0.2), 0.5);
    add(out, modes(0.6, [[midiHz(high + 12), 0.16, 0.5], [midiHz(high + 12) * 2.76, 0.05, 0.25]]), at, 0.6);
  }
  return out;
}
/** Up through the wrong door: D G B, Bb B, G. Then somebody shuts two small ones. */
const STAR = [[0, 74, 71, 0.1], [0.11, 79, 74, 0.1], [0.22, 83, 79, 0.17], [0.44, 82, 79, 0.09], [0.53, 83, 79, 0.09], [0.66, 91, 83, 0.85]] as const;
const knocks = (r: Rng): Float32Array<ArrayBuffer> => layer([wood(r, 640), 0, 0.8], [wood(r, 480), 0.12, 1]);
const starJingle = (r: Rng): Float32Array<ArrayBuffer> => room(layer([toots(r, 2.3, STAR)], [knocks(r), 1.8]), 0.5, 0.2);
/** The same jingle, after climbing G, C and D to get to it. */
const fanfare = (r: Rng): Float32Array<ArrayBuffer> => {
  const climb = [[67, 71, 74], [72, 76, 79], [74, 78, 81]].flatMap((chord, k) => [[0, chord[0]!, chord[0]! - 3 - (k ? 2 : 0), 0.1], [0.12, chord[1]!, chord[0]!, 0.1], [0.24, chord[2]!, chord[1]!, 0.22]].map(([at, high, low, len]) => [k * 0.5 + at!, high!, low!, len!] as const));
  const top = 1.5;
  return room(layer(
    [toots(r, 4, [...climb, ...STAR.map(([at, ...rest]) => [top + at, ...rest] as const)])],
    [toots(r, 1.4, [[0, 86, 79, 1.2]]), top + 0.66, 0.6], [thump(0.6, 98, 0.7), top + 0.66, 1.2],
    [filter(filter(noise(1.3, r, hit(0.002, 0.35)), 'high', 1800), 'low', 7000), top + 0.66, 0.3],
    [scatter(r, 0.9, 16, q => modes(0.3, [[midiHz([79, 83, 86, 91, 95][Math.floor(q() * 5)]!), 0.05, 1]])), top + 0.8, 0.35], [knocks(r), top + 1.95],
  ), 0.5, 0.2);
};

export type Effect =
  | 'land.soft' | 'land.hard' | 'land.splat' | 'bonk' | 'bonk.big' | 'swing' | 'pound' | 'spring' | 'ledge' | 'splash' | 'splash.big' | 'boing' | 'grab' | 'throw' | 'crate'
  | 'coin' | 'star' | 'fanfare' | 'fall' | 'splat' | 'sizzle' | 'skid' | 'slip' | 'swoop' | 'cannon' | 'universe'
  | 'ui.move' | 'ui.ok' | 'ui.back'
  | 'loop.rush' | 'loop.rattle' | 'loop.jet' | 'loop.slide' | 'loop.bubble';

export const EFFECT_CLIPS: Record<`fx.${Effect}`, Clip> = {
  'fx.land.soft': once(4, -12, r => layer([thump(0.09, between(r, 120, 150))], [puff(r, 0.06, 600), 0, 0.5], [squeak(r, 0.045, 1100, 800), 0.03, 0.12])),
  'fx.land.hard': once(4, -6, r => layer([thump(0.18, between(r, 100, 125))], [puff(r, 0.12, 450), 0, 0.8], [boing(0.3, 95, 250, 11), 0.05, 0.35], [squeak(r, 0.08, 900, 600), 0.05, 0.14])),
  // From very high up, on the belly.
  'fx.land.splat': once(3, -1, r => layer(
    [thump(0.3, 90), 0, 1.3], [puff(r, 0.05, 1500), 0, 1.4], [filter(noise(0.28, r, hit(0.004, 0.07)), 'band', glide([0, 1300], [0.25, 260]), 1.2), 0.01, 1.3],
    [bubbles(0.35, r, 24, 140, 420), 0.09, 0.5],
  )),
  'fx.bonk': once(4, -3, r => {
    const f = between(r, 560, 680);
    return layer([modes(0.35, [[f, 0.045, 1], [f * 1.52, 0.03, 0.5], [f * 2.6, 0.015, 0.3]], glide([0, 1.06], [0.02, 1]))], [puff(r, 0.015, 1500), 0, 0.8]);
  }),
  'fx.bonk.big': once(3, 0, r => layer(
    [modes(0.6, [[430, 0.08, 1], [655, 0.05, 0.6], [1190, 0.025, 0.3]], glide([0, 1.1], [0.03, 1]))], [thump(0.25, 110), 0, 1],
    // The other half of the coconut rolls away.
    ...[0.19, 0.31, 0.4, 0.465, 0.51].map((at, i): [Float32Array, number, number] => [modes(0.15, [[610 + i * 45, 0.03, 1], [930 + i * 60, 0.015, 0.4]]), at + between(r, 0, 0.012), 0.45 * 0.8 ** i]),
  )),
  'fx.swing': once(4, -9, r => filter(noise(0.17, r, curve([0, 0], [0.07, 1], [0.17, 0])), 'band', glide([0, 500], [0.08, between(r, 1300, 1700)], [0.17, 600]), 2)),
  'fx.pound': once(3, 0, r => layer(
    [saturate(thump(0.5, 130, 0.3), 2.2), 0, 1], [puff(r, 0.3, 300, 0.5), 0, 1.4], [wood(r, 330, 0.2), 0, 0.7],
    [boing(0.55, 70, 500, 9), 0.06, 0.5], [scatter(r, 0.45, 14, q => wood(q, between(q, 700, 1900), 0.06)), 0.1, 0.18],
  )),
  // Under every jump, so that a silent one still says something.
  'fx.spring': once(5, -13, r => layer([sine(0.13, glide([0, between(r, 230, 270)], [0.12, between(r, 480, 560)]), hit(0.004, 0.045))], [puff(r, 0.05, 900), 0, 0.35])),
  'fx.ledge': once(3, -9, r => layer([wood(r, 300)], [squeak(r, 0.13, 760, between(r, 980, 1120)), 0.03, 0.4], [puff(r, 0.05, 500), 0, 0.8])),
  'fx.splash': once(4, -5, r => layer(
    [filter(noise(0.5, r, hit(0.012, 0.12)), 'band', glide([0, 2100], [0.4, 700]), 0.7)], [bubbles(0.6, r, 20, 240, 800), 0.08, 0.35], [sine(0.12, glide([0, 170], [0.1, 420]), hit(0.004, 0.04)), 0.03, 0.8],
  )),
  'fx.splash.big': once(3, 0, r => layer(
    [filter(noise(1.3, r, hit(0.02, 0.3)), 'band', glide([0, 1700], [1.1, 480]), 0.6), 0, 1.3], [thump(0.35, 85), 0, 1.1], [bubbles(1.2, r, 22, 110, 600), 0.15, 0.45],
    [filter(noise(0.8, r, curve([0, 0], [0.35, 0.7], [0.8, 0])), 'band', 2300, 0.6), 0.45, 0.5],
  )),
  'fx.boing': once(4, -1, r => boing(0.75, between(r, 105, 130), 900, between(r, 9, 12))),
  'fx.grab': once(3, -7, r => layer([sine(0.1, glide([0, 330], [0.09, 720]), hit(0.004, 0.035))], [wood(r, 260), 0.02, 0.9], [squeak(r, 0.06, 700, 900), 0.05, 0.2])),
  'fx.throw': once(3, -6, r => filter(noise(0.28, r, curve([0, 0], [0.09, 1], [0.28, 0])), 'band', glide([0, 400], [0.12, 1500], [0.28, 500]), 1.6)),
  'fx.crate': once(4, -1, r => layer(
    [puff(r, 0.18, 700), 0, 1], [wood(r, 250, 0.2), 0, 1.3], [wood(r, 390, 0.2), 0.012, 1], [scatter(r, 0.5, 13, q => wood(q, between(q, 420, 1500), 0.09)), 0.04, 0.6],
    // There was a duck in it.
    [squeak(r, 0.11, 640, 900), 0.33, 0.3], [squeak(r, 0.13, 880, 560), 0.45, 0.25],
  )),
  // A dropped teaspoon trying to be treasure: down a sixth instead of up. In G, and played up the scale of it for several in a row.
  'fx.coin': once(4, -8, r => {
    const [high, low] = [91, 83].map(midi => midiHz(midi) * cents(between(r, -5, 5))) as [number, number];
    return layer([modes(0.35, [[high, 0.07, 1], [high * 2.71, 0.02, 0.2]])], [modes(0.6, [[low, 0.13, 1], [low * 2.71, 0.03, 0.2]]), 0.075, 1]);
  }),
  'fx.star': once(2, 0, starJingle),
  'fx.fanfare': once(1, 0, fanfare),
  'fx.fall': once(3, -4, r => whistle(1.05, glide([0, between(r, 1500, 1750)], [1.05, 420]), curve([0, 0], [0.05, 1], [0.9, 0.8], [1.05, 0]), r)),
  'fx.splat': once(3, 0, r => layer([puff(r, 0.06, 1000), 0, 1.4], [thump(0.35, 100), 0, 1.3], [filter(noise(0.4, r, hit(0.01, 0.1)), 'band', glide([0, 1600], [0.35, 220]), 1.5), 0, 1.2], [squeak(r, 0.2, 480, 820), 0.35, 0.22])),
  'fx.sizzle': once(2, -4, r => layer([filter(noise(0.9, r, t => Math.exp(-t * 3.5) * (0.5 + 0.5 * Math.min(1, t * 30)) * (r() < 0.02 ? 2.5 : 0.7)), 'band', 2600, 0.6)], [whistle(0.5, glide([0, 500], [0.5, 1500]), curve([0, 0], [0.05, 0.5], [0.5, 0]), r), 0.05, 0.5])),
  'fx.skid': once(4, -9, r => squeak(r, between(r, 0.18, 0.3), between(r, 1100, 1300), between(r, 700, 900))),
  // Both feet, in a panic, on a wall that has been kicked off once too often.
  'fx.slip': once(4, -5, r => layer(...[0, 0.06, 0.112, 0.156, 0.194].map((at, i): [Float32Array, number, number] =>
    [squeak(r, 0.075 - i * 0.007, between(r, 760, 900) + i * 130, between(r, 1250, 1450) + i * 150), at, 1 - i * 0.13]))),
  'fx.swoop': once(4, -8, r => whistle(0.3, glide([0, between(r, 420, 520)], [0.12, between(r, 800, 950)], [0.3, 380]), curve([0, 0], [0.06, 0.7], [0.3, 0]), r)),
  'fx.cannon': once(2, 2, r => layer([saturate(thump(0.7, 140, 0.25), 3), 0, 1.2], [filter(noise(1, r, hit(0.003, 0.2)), 'low', glide([0, 4000], [0.7, 150])), 0, 1.5], [whistle(1.1, glide([0, 480], [1.1, 1700]), curve([0, 0], [0.1, 0.4], [1.1, 0]), r), 0.1, 0.5])),
  // Through a rubber ring the size of the world: it stretches, it lets go, and he is on the other side of it.
  'fx.universe': once(2, -1, r => room(layer(
    [squeak(r, 0.26, 130, 420), 0, 0.5], [filter(noise(0.28, r, curve([0, 0], [0.24, 1], [0.28, 0])), 'band', glide([0, 200], [0.26, 1500]), 1.6), 0, 0.9],
    [sine(0.34, glide([0, 120], [0.07, 330], [0.34, 70]), hit(0.002, 0.11)), 0.26, 1.7], [puff(r, 0.08, 900), 0.26, 1.2], [filter(noise(0.9, r, hit(0.004, 0.22)), 'low', glide([0, 1400], [0.8, 140])), 0.26, 0.7],
    [boing(0.9, 82, 700, 7), 0.28, 0.45], [say(HERO, r, ['@1.3 h40 u90 @2.4 u240 @2.1 !0', '@1.4 w50 o80 @2.5 u260 @2.3 !0']), 0.32, 1.1],
  ), 0.9, 0.35, 2600)),
  'fx.ui.move': once(3, -12, r => wood(r, between(r, 760, 840), 0.07)),
  'fx.ui.ok': once(2, -8, r => layer([wood(r, 700)], [wood(r, 1050), 0.07], [squeak(r, 0.05, 1000, 1300), 0.13, 0.12])),
  'fx.ui.back': once(2, -8, r => layer([wood(r, 760)], [wood(r, 505), 0.07], [sine(0.08, glide([0, 300], [0.08, 170]), hit(0.003, 0.03)), 0.07, 0.5])),

  // ---- held sounds
  'fx.loop.rush': loop(-10, r => {
    const air = noise(3.3, r);
    return seamless(layer([filter(air, 'band', t => 520 + 180 * Math.sin((2 * Math.PI * t) / 1.5) + 90 * Math.sin((2 * Math.PI * t) / 0.5), 0.9)], [filter(noise(3.3, r), 'low', 260), 0, 0.5]), 0.3);
  }),
  'fx.loop.rattle': loop(-10, r => {
    // Something on him is not screwed down.
    const out = silence(1.6);
    for (let t = 0; t < 1.58; t += between(r, 0.045, 0.06)) { add(out, modes(0.05, [[between(r, 700, 780), 0.01, 1], [1610, 0.006, 0.6], [2350, 0.004, 0.3]]), t, between(r, 0.4, 1)); add(out, puff(r, 0.02, 1300), t + 0.02, 0.4); }
    return seamless(out, 0.1);
  }),
  'fx.loop.jet': loop(-6, r => seamless(layer(
    [filter(noise(3.3, r), 'low', 700, 0.6), 0, 1], [filter(noise(3.3, r), 'band', t => 1500 + 200 * Math.sin((2 * Math.PI * t) / 3), 6), 0, 0.8],
    [wave(3.3, 87, harmonics(12, k => 1 / k)), 0, 0.05],
  ), 0.3)),
  'fx.loop.slide': loop(-10, r => seamless(layer([filter(noise(1.7, r, t => 0.75 + 0.25 * Math.sin(2 * Math.PI * 17 * t)), 'band', 900, 0.8)], [filter(noise(1.7, r), 'low', 240), 0, 0.8]), 0.2)),
  'fx.loop.bubble': loop(-11, r => seamless(layer([bubbles(2.3, r, 13, 160, 620)], [filter(noise(2.3, r), 'low', 320), 0, 0.12]), 0.3)),
};

// ---------------------------------------------------------------- places

/** Who does the birds, the gulls and the owl. */
const mimic = { ...HERO, breath: 0.3, nasal: 0.05, bite: 12 };
const bird = (r: Rng): Float32Array<ArrayBuffer> => room(say(mimic, r, [
  // "tweet tweet", said, not sung.
  '@2.9 t28 w35 i80 t25 _60 @3 t28 w35 i80 t25 !0', '@2.4 S30 i60 r60 @3 V70 p30 _40 @2.5 S30 i60 r60 @3.1 V80 p30 !0',
  '@2.6 k30 u90 @3.1 k30 u60 @2.3 u120 !0', '@3 p25 i60 _30 p25 i60 _30 p25 i60 _30 @3.3 p25 i160 !0', '@2.2 w90 u100 @3 i140 @2.6 u90 !0',
]), 0.7, 0.35);
const gull = (r: Rng): Float32Array<ArrayBuffer> => room(say(mimic, r, ['@2.2 k30 a90 @2.8 A160 @2 !0 _60 !1 @2.6 k25 a80 @2.9 A190 @1.9 !0', '@2.8 k30 a130 _30 @2.7 k30 a120 _30 @2.5 k30 a120 _30 @2.2 k30 a180 !0']), 0.9, 0.4);
const drip = (r: Rng): Float32Array<ArrayBuffer> => { const f = between(r, 600, 1300); return room(sine(0.07, glide([0, f], [0.05, f * 1.7]), hit(0.002, 0.018)), 1.6, 0.6); };
export const burp = (r: Rng): Float32Array<ArrayBuffer> => speak({ f0: 58, size: 0.78, breath: 0.4, rough: 1, nasal: 0, tilt: 3000, bite: 13, vibrato: [9, 120], slur: 2 }, `@1.1 g40 ~0.5 o${between(r, 120, 260)} @${between(r, 0.7, 1.4).toFixed(2)} A${between(r, 120, 350)} ~0 @0.7 !0`, Math.floor(r() * 1e9));

export const PLACE_CLIPS = {
  'bed.breeze': loop(-22, (r: Rng) => seamless(filter(noise(5.4, r), 'band', t => 480 + 160 * Math.sin((2 * Math.PI * t) / 5) + 70 * Math.sin((2 * Math.PI * t) / 1.25), 0.6), 0.4)),
  'bed.cave': loop(-20, (r: Rng) => seamless(layer([filter(noise(4.4, r), 'low', 160)], [filter(noise(4.4, r), 'band', t => 330 + 20 * Math.sin((2 * Math.PI * t) / 4), 14), 0, 1.2]), 0.4)),
  'bed.guts': loop(-15, (r: Rng) => {
    const out = silence(5.4);
    for (let t = 0; t < 5; t += between(r, 0.25, 0.8)) add(out, filter(wave(0.7, glide([0, between(r, 55, 90)], [0.3, between(r, 80, 170)], [0.7, 50]), harmonics(10, k => 1 / k), curve([0, 0], [0.15, 1], [0.7, 0])), 'band', glide([0, 180], [0.35, 520], [0.7, 150]), 2), t, between(r, 0.3, 1));
    add(out, bubbles(5.4, r, 8, 70, 330), 0, 0.35);
    // A heart, not in time with anything.
    for (let t = 0.1; t < 5; t += 0.9) { add(out, thump(0.16, 75), t, 0.9); add(out, thump(0.14, 62), t + 0.2, 0.7); }
    return seamless(out, 0.4);
  }),
  // The sound of a test map: a strip light, and air conditioning that was never modelled.
  'bed.room': loop(-19, (r: Rng) => seamless(layer([wave(4.4, 100, harmonics(16, k => (k % 2 ? 0.25 : 1) / k))], [filter(noise(4.4, r), 'band', 420, 0.5), 0, 0.7], [sine(4.4, 1250, t => 0.02 + 0.012 * Math.sin((2 * Math.PI * t) / 2)), 0, 1]), 0.4)),
  'bed.water': loop(-19, (r: Rng) => seamless(layer([filter(noise(4.4, r, t => 0.6 + 0.4 * Math.sin((2 * Math.PI * t) / 2)), 'band', 700, 0.6)], [bubbles(4.4, r, 5, 300, 900), 0, 0.3]), 0.4)),
  'bed.waves': loop(-17, (r: Rng) => seamless(filter(noise(6.5, r, t => 0.15 + 0.85 * Math.max(0, Math.sin((2 * Math.PI * t) / 6)) ** 1.6), 'band', t => 600 + 700 * Math.max(0, Math.sin((2 * Math.PI * t) / 6)), 0.5), 0.5)),
  'bed.high': loop(-19, (r: Rng) => seamless(layer([filter(noise(6.4, r), 'band', t => 640 + 260 * Math.sin((2 * Math.PI * t) / 6) + 60 * Math.sin((2 * Math.PI * t) / 1.5), 7), 0, 1.6], [filter(noise(6.4, r), 'band', 500, 0.6), 0, 0.5]), 0.4)),
  'spot.bird': once(7, -11, bird),
  'spot.gull': once(4, -11, gull),
  'spot.owl': once(3, -12, (r: Rng) => room(say(mimic, r, ['@1.5 h40 u200 _150 @1.6 h30 u90 @1.5 h40 u330 @1.3 !0']), 1.2, 0.5)),
  'spot.drip': once(5, -13, drip),
  'spot.burp': once(5, -9, burp),
  'spot.crowd': once(4, -15, (r: Rng) => room(filter(layer(
    [say({ ...HERO, f0: 120, size: 0.95 }, r, ['b40 V70 b40 V90 r60 V80 b40 V60 @0.8 !0']), 0], [say({ ...HERO, f0: 175, size: 1.1 }, r, ['r60 U80 b40 A90 r60 V80 @1.4 b40 V120 !0']), between(r, 0.1, 0.3)],
  ), 'low', 900), 0.6, 0.5)),
  'spot.clank': once(4, -16, (r: Rng) => room(modes(1, [[between(r, 300, 420), 0.2, 1], [between(r, 700, 900), 0.12, 0.6], [1500, 0.06, 0.3]]), 1.4, 0.5)),
  'spot.beep': once(3, -20, (r: Rng) => join(wave(0.09, between(r, 700, 900), [1, 0, 0.3], curve([0, 0], [0.004, 1], [0.085, 1], [0.09, 0])), silence(0.05), wave(0.09, 640, [1, 0, 0.3], curve([0, 0], [0.004, 1], [0.085, 1], [0.09, 0])))),
  'spot.chime': once(5, -15, (r: Rng) => room(modes(1.6, [[midiHz([79, 81, 83, 86, 88][Math.floor(r() * 5)]!) * cents(between(r, -4, 4)), 0.45, 1], [2900, 0.1, 0.12]]), 1.2, 0.4)),
} satisfies Record<string, Clip>;

interface Place { bed: keyof typeof PLACE_CLIPS & `bed.${string}`; spots: { clip: keyof typeof PLACE_CLIPS & `spot.${string}`; every: readonly [number, number] }[] }
export const PLACES: Record<RegionId, Place> = {
  meadow: { bed: 'bed.breeze', spots: [{ clip: 'spot.bird', every: [2.5, 9] }] },
  village: { bed: 'bed.breeze', spots: [{ clip: 'spot.crowd', every: [4, 11] }, { clip: 'spot.bird', every: [8, 20] }] },
  castle: { bed: 'bed.high', spots: [{ clip: 'spot.clank', every: [5, 14] }, { clip: 'spot.owl', every: [9, 22] }] },
  lake: { bed: 'bed.water', spots: [{ clip: 'spot.bird', every: [6, 15] }, { clip: 'spot.owl', every: [12, 28] }] },
  construct: { bed: 'bed.room', spots: [{ clip: 'spot.beep', every: [9, 25] }] },
  mountain: { bed: 'bed.high', spots: [{ clip: 'spot.chime', every: [4, 12] }] },
  guts: { bed: 'bed.guts', spots: [{ clip: 'spot.burp', every: [3, 10] }] },
  cave: { bed: 'bed.cave', spots: [{ clip: 'spot.drip', every: [0.7, 3.5] }, { clip: 'spot.owl', every: [15, 40] }] },
  surf: { bed: 'bed.waves', spots: [{ clip: 'spot.gull', every: [3, 10] }] },
  sky: { bed: 'bed.high', spots: [{ clip: 'spot.chime', every: [2, 7] }] },
};
