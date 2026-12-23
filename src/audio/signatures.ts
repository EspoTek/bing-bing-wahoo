/**
 * What each glitch sounds like: a thing out of a toy box doing something it should not, and the hero having an opinion about it. So a player learns to know
 * them by ear without ever being told a name. Everything here could happen in a room with a man, a spring and a slide whistle in it; nothing may sound as if
 * the machine that plays it were broken.
 */
import type { GlitchId } from '../contracts.ts';
import { HERO, HERO_CLIPS, bubbles, heldVoice, say } from './cast.ts';
import { loop, once, type Clip } from './clip.ts';
import {
  add, cents, curve, cut, dB, filter, glide, harmonics, hit, layer, loudest, midiHz, modes, noise, pluck, room, saturate, seamless, shape, silence, sine, varispeed, wave, type Rng,
} from './dsp.ts';
import { boing, puff, scatter, squeak, thump, whistle, wood } from './effects.ts';
import { speak } from './voice.ts';

type Line = 'bing' | 'bing2' | 'wahoo' | 'hup' | 'yahoo' | 'hoohoo';
const line = (r: Rng, name: Line): Float32Array<ArrayBuffer> => HERO_CLIPS[`hero.${name}`].render(r, 0);
/** Puts things together by how loud they are, in dB, and not by how big their numbers are: the man at 0, his props around him. */
const mix = (...parts: [buf: Float32Array, at: number, db: number][]): Float32Array<ArrayBuffer> => layer(...parts.map(([buf, at, db]): [Float32Array, number, number] => [buf, at, dB(db - loudest(buf))]));
const cork = (r: Rng, f = 260): Float32Array<ArrayBuffer> => layer([sine(0.09, glide([0, f], [0.03, f * 3]), hit(0.001, 0.02)), 0, 1.2], [puff(r, 0.03, 1500), 0, 0.8]);
const bell = (midi: number, sec = 0.7): Float32Array<ArrayBuffer> => modes(sec, [[midiHz(midi), 0.2, 1], [midiHz(midi) * 2.7, 0.05, 0.3]]);
/** Air that something big moves through. */
const swish = (r: Rng, sec: number, lo: number, hi: number): Float32Array<ArrayBuffer> => filter(noise(sec, r, curve([0, 0], [sec * 0.45, 1], [sec, 0])), 'band', glide([0, lo], [sec * 0.5, hi], [sec, lo * 1.4]), 2);
/** Air going into something, faster and faster. */
const suck = (r: Rng, sec: number, lo: number, hi: number): Float32Array<ArrayBuffer> => filter(noise(sec, r, curve([0, 0], [sec * 0.88, 1], [sec, 0])), 'band', glide([0, lo], [sec * 0.93, hi]), 3);
/** Somebody lets go of a balloon that is not tied up. */
const balloon = (r: Rng, sec: number): Float32Array<ArrayBuffer> => {
  const loops = (t: number): number => 1 + 0.16 * Math.sin(2 * Math.PI * (2.2 * t + 1.6 * t * t));
  return layer(
    [shape(filter(wave(sec, t => 190 * (1 + (0.9 * t) / sec) * loops(t), harmonics(18, k => k ** -0.7), curve([0, 0], [0.03, 1], [sec * 0.7, 0.7], [sec, 0])), 'low', glide([0, 1400], [sec, 2600])), t => 0.66 + 0.34 * Math.sin(2 * Math.PI * (22 * t + 5 * t * t)))],
    [filter(noise(sec, r, curve([0, 0], [0.03, 1], [sec, 0])), 'band', 1900, 1), 0, 0.3],
  );
};
/** Slide whistles an octave apart that all climb, coming in at the bottom and leaving at the top. */
const riser = (sec: number, turns: number, r: Rng): Float32Array<ArrayBuffer> => {
  const out = silence(sec);
  for (let k = 0; k < 5; k++) {
    const place = (t: number): number => ((k + (turns * 5 * t) / sec) % 5) / 5;
    add(out, sine(sec, t => 110 * 2 ** (5 * place(t)), t => Math.sin(Math.PI * place(t)) ** 2), 0, 0.5);
  }
  return layer([out], [noise(sec, r), 0, 0.012]);
};

/** Backwards long jumps are made live (BLJ_CLIPS, Show.bljNoise), and crossing universes is `fx.universe`. */
export type Signed = Exclude<GlitchId, 'blj' | 'parallel'>;

export const SIGNATURE_CLIPS: Record<`glitch.${Signed}`, Clip> = {
  // Squeezed through a hole that is not there, and out like a cork.
  'glitch.tunnel': once(3, -2, r => mix([squeak(r, 0.15, 260, 950), 0, -5], [suck(r, 0.15, 250, 2000), 0, -5], [cork(r, 220), 0.14, 3], [thump(0.14, 160), 0.14, -2], [line(r, 'hup'), 0.17, 0])),
  // Going up. Ding.
  'glitch.upwarp': once(3, -4, r => mix(
    [whistle(0.3, glide([0, 420], [0.26, 1500]), curve([0, 0], [0.03, 0.7], [0.24, 1], [0.3, 0]), r), 0, -3], [say(HERO, r, ['@0.9 w50 U60 @2.3 u70 p30 !0', '@0.8 w60 o50 @2.4 i70 p30 !0']), 0, 0], [bell(86), 0.27, -4],
  )),
  // An arm made of rubber, a slap, and what is on the other end of the arm.
  'glitch.ledgeMagnet': once(3, -2, r => mix(
    [squeak(r, 0.13, 380, 1500), 0, -5], [puff(r, 0.05, 1500), 0.11, 2], [thump(0.12, 200), 0.11, 0], [line(r, 'hup'), 0.13, 0], [boing(0.45, 180, 700, 14), 0.13, -5],
  )),
  // Pitched up by the player for every one in a row.
  'glitch.firstie': once(3, -2, r => mix([wood(r, 520), 0, 1], [thump(0.12, 170), 0, -1], [line(r, 'hup'), 0.01, 0], [modes(0.4, [[midiHz(86), 0.1, 0.5], [midiHz(93), 0.08, 0.35]]), 0.04, -5])),
  // Both heels, right about turn, and off like a stone from a catapult.
  'glitch.signFlip': once(3, 1, r => mix(
    [squeak(r, 0.17, 1500, 560), 0, -4], [squeak(r, 0.16, 520, 1500), 0.15, -6], [swish(r, 0.3, 500, 2200), 0.12, -4], [boing(0.5, 150, 900, 16), 0.16, -3], [thump(0.2, 130), 0.16, -2], [line(r, 'wahoo'), 0.14, 1],
  )),
  // The spring of a wind-up toy, all at once.
  'glitch.poundStorage': once(3, -3, r => {
    const key = silence(0.4);
    for (let i = 0, t = 0; i < 11; i++, t += 0.014 + i * 0.004) add(key, wood(r, 980 * 2 ** (-i / 8), 0.05), t, 1 - i * 0.05);
    return mix([boing(0.75, 118, 1000, 13), 0, -1], [thump(0.16, 170), 0, -3], [key, 0, -2], [line(r, 'hoohoo'), 0.13, 0]);
  }),
  // Breaststroke, in air, blowing bubbles.
  'glitch.airSwim': once(3, -3, r => mix(
    [say({ ...HERO, breath: 0.3 }, r, ['@1.3 B170 u90 @1.7 B140 @2.1 u220 @1.7 !0', '@1.2 u80 B200 @1.8 l40 u130 @2.2 B120 u150 @1.8 !0']), 0, 0], [bubbles(0.6, r, 30, 300, 1100), 0, -5], [swish(r, 0.26, 350, 1000), 0, -7], [swish(r, 0.28, 300, 900), 0.3, -8],
  )),
  // Lifting what he is standing on.
  'glitch.propFly': once(3, -4, r => mix([say({ ...HERO, rough: 0.6, nasal: 0.6 }, r, ['@1.2 h30 N160 @1.9 I160 @2.1 !0']), 0, 0], [squeak(r, 0.3, 260, 420), 0.05, -8], [wood(r, 240), 0, -1])),
  // Out of the hat, and out of the hat, and a duck.
  'glitch.cloneCrate': once(3, -2, r => {
    const pop = layer([cork(r, 200), 0, 1], [wood(r, 260), 0.01, 1.2]);
    return mix([pop, 0, 0], [varispeed(pop, 1.26), 0.13, 0], [line(r, 'bing'), 0.14, -2], [squeak(r, 0.1, 680, 960), 0.3, -7]);
  }),
  // Two shoes on a floor that nobody can see, and up.
  'glitch.pauseBuffer': once(3, -2, r => mix([wood(r, 330, 0.2), 0, -1], [wood(r, 350, 0.2), 0.065, -2], [thump(0.09, 190), 0, -3], [boing(0.5, 165, 750, 14), 0.09, -5], [line(r, 'bing2'), 0.1, 0])),
  // The cork, the bottle, and the man in it.
  'glitch.cornerPop': once(3, 0, r => mix(
    [cork(r, 150), 0, 5], [thump(0.3, 150), 0, 0], [say(HERO, r, ['@1.3 j40 a100 @2.3 A330 @1.9 !0', '@1.4 w40 A90 @2.5 a340 @2.2 !0']), 0.04, 0], [whistle(0.85, glide([0, 600], [0.8, 2300]), curve([0, 0], [0.04, 0.6], [0.85, 0]), r), 0.05, -4],
  )),
  // Down is up.
  'glitch.slopeInvert': once(3, -6, r => mix(
    [whistle(0.5, glide([0, 300], [0.48, 1200]), curve([0, 0], [0.08, 0.8], [0.5, 0]), r), 0, -3], [say(HERO, r, ['@1 w60 o150 @2.1 A240 @2.4 !0', '@0.9 w70 U140 @2.2 o220 @2.5 !0']), 0, 0], [squeak(r, 0.4, 500, 1300), 0.05, -9],
  )),
  // A skeleton falling upstairs.
  'glitch.ragdollCancel': once(3, 0, r => {
    const bones = silence(0.55);
    [67, 71, 74, 78, 79, 83, 86, 91].forEach((midi, i) => add(bones, modes(0.2, [[midiHz(midi), 0.05, 1], [midiHz(midi) * 3, 0.015, 0.4]]), i * 0.042));
    return mix([filter(noise(0.1, r, hit(0.002, 0.03)), 'band', 700, 0.8), 0, 2], [thump(0.16, 130), 0, 0], [bones, 0.05, -1], [line(r, 'yahoo'), 0.16, 0]);
  }),
  // One arm, the other arm, and the wind gets under them. The choir is hold.aah.
  'glitch.tposeGlide': once(3, -4, r => mix(
    [wood(r, 430), 0, 1], [wood(r, 575), 0.06, 1], [filter(noise(0.32, r, curve([0, 0], [0.05, 1], [0.32, 0])), 'band', glide([0, 260], [0.09, 900], [0.32, 380]), 0.9), 0.06, -1], [line(r, 'hup'), 0.05, -1], [bell(79), 0.07, -7],
  )),
  // Skates.
  'glitch.airStrafe': once(4, -9, r => mix([swish(r, 0.24, 500, 1900), 0, 0], [say(HERO, r, ['@1.5 w25 i60 @2.2 u70 @1.6 !0', '@1.7 h25 w20 i80 @2.3 !0'], 0.7), 0.01, -5])),
  // A rubber ball that can say one word. Pitched up by the player for every one in a row.
  'glitch.bhop': once(4, -5, r => mix([say(HERO, r, ['@1.5 b20 I50 @1.9 p30 !0', '@1.6 b20 i45 @2 p30 !0']), 0, 0], [sine(0.1, glide([0, 190], [0.08, 460]), hit(0.002, 0.03)), 0, -4], [thump(0.09, 210), 0, -4])),
  'glitch.surfBoost': once(3, -1, r => mix(
    [saturate(varispeed(pluck(1.1, 146.8, r, { bright: 0.5, tau: 0.5, at: 0.17 }), glide([0, 1], [0.12, 1], [0.4, 2])), 1.2), 0, -3], [swish(r, 0.9, 500, 1600), 0, -4], [line(r, 'yahoo'), 0.12, 0],
  )),
  // Let go of, at last: heard when whoever held him lets him out.
  'glitch.npcStorage': once(3, 0, r => mix([balloon(r, 0.95), 0.04, -4], [cork(r, 140), 0, 4], [line(r, 'wahoo'), 0.08, 0])),
  // Aah. Aah. A sneeze, with a cannon and a choir in it.
  'glitch.overflow': once(2, 3, r => {
    const bang = 0.3, id = (): number => Math.floor(r() * 1e9);
    const choir = layer(...[55, 62, 67, 74].map((midi, i): [Float32Array] => [speak({ ...HERO, f0: midiHz(midi), size: 0.94 + 0.05 * i, breath: 0.3, rough: 0.05, bite: 11, vibrato: [5 + 0.3 * i, 25] }, '@1 h20 A500 !1 A350 @1 !0', id())]));
    return room(mix(
      [speak({ ...HERO, rough: 0.2, breath: 0.4 }, '!0.4 @1.1 h110 !0.8 A130 @1.8 a60 !0', id()), 0, -3],
      [filter(noise(0.13, r, hit(0.004, 0.045)), 'band', 2600, 0.8), bang, 1], [say({ ...HERO, rough: 0.3 }, r, ['@2.1 t20 S70 !1 u420 @0.9 !0', '@2.2 k20 S60 !1 U180 u260 @0.8 !0'], 0.6), bang, 2],
      [saturate(thump(0.8, 135, 0.25), 2.4), bang, 1], [filter(noise(1, r, hit(0.003, 0.22)), 'low', glide([0, 3000], [0.8, 160])), bang, 0], [choir, bang, -4],
      // Things come down again.
      [scatter(r, 0.6, 9, q => bell([79, 83, 86, 91][Math.floor(q() * 4)]!, 0.3)), bang + 0.5, -10],
    ), 0.5, 0.25);
  }),
};

/** The one syllable that a backwards long jump repeats: said higher and quicker in five steps, a quarter of an octave apart, so that it stays a man however fast it goes. */
export const BLJ_STEPS = 5;
export type BljStep = 0 | 1 | 2 | 3 | 4;
/** Pitch, against the lowest bing, at which the long note is recorded. */
export const IIING = 2.1;
const bing = (step: BljStep): Clip => {
  const quick = [1, 0.85, 0.65, 0.5, 0.45][step]!;
  return once(2, -3, r => speak({ ...HERO, f0: HERO.f0 * 2 ** (step / 4), size: HERO.size * (1 + 0.02 * step), rough: 0.08 },
    `@1.25 b${Math.round(12 + 10 * quick)} I${Math.round(95 * quick)} @1.6 N${Math.round(60 * quick)} @1.5 !0.2`, Math.floor(r() * 1e9), { pitch: 1 + (r() - 0.5) * 0.03 }));
};
export const BLJ_CLIPS: Record<`blj.bing.${BljStep}` | 'blj.iiing', Clip> = {
  'blj.bing.0': bing(0), 'blj.bing.1': bing(1), 'blj.bing.2': bing(2), 'blj.bing.3': bing(3), 'blj.bing.4': bing(4),
  // Faster than he can say it: one long delighted "iiiiing", like somebody on a very steep slide.
  'blj.iiing': loop(-3, r => filter(heldVoice({ ...HERO, f0: HERO.f0 * 1.45 * IIING, size: 0.88, rough: 0.04, nasal: 0.25, breath: 0.2, bite: 5, vibrato: [6.4, 85] }, '@0.9 i120 @1 i1880', r, 0.5), 'low', 2700), 0.5),
};

/** MIDI notes that the two halves of the choir are recorded at. */
export const AAH = { low: 60, high: 74 } as const;
const aah = (midi: number, sizes: readonly number[]) => (r: Rng): Float32Array<ArrayBuffer> => seamless(room(cut(layer(...sizes.map((size, i): [Float32Array, number, number] =>
  [speak({ ...HERO, f0: midiHz(midi) * cents([-6, 0, 7][i]!), size, breath: 0.3, rough: 0.03, bite: 10, vibrato: [4.6 + 0.5 * i, 20] }, '@1 A3000', Math.floor(r() * 1e9)), 0, 0.5])), 0.15, 2.95), 0.01, 0.45), 0.5);
/** What goes on for as long as the glitch does. */
export const HOLD_CLIPS = {
  // Four of these, on the chord that the band is playing. They are all him.
  'hold.aah.low': loop(-9, aah(AAH.low, [0.9, 0.96, 1.02])),
  'hold.aah.high': loop(-9, aah(AAH.high, [1.04, 1.12])),
  'hold.riser': loop(-13, r => seamless(riser(4.4, 1.1, r), 0.4)),
  // Winding something that ought not to be wound any further.
  'hold.ratchet': loop(-10, r => { const out = silence(0.8); for (let i = 0; i < 8; i++) { add(out, wood(r, i % 2 ? 610 : 540, 0.06), i * 0.1, 0.8); add(out, thump(0.05, 180), i * 0.1, 0.5); } return out; }),
  // A balloon, rubbed.
  'hold.balloon': loop(-14, r => seamless(filter(wave(1.4, t => 300 * (1 + 0.04 * Math.sin(2 * Math.PI * 27 * t) + 0.05 * Math.sin((2 * Math.PI * t) / 0.6)), [1, 0.5, 0.35, 0.2], t => 0.6 + 0.4 * Math.sin(2 * Math.PI * 27 * t)), 'low', 2600).map(v => v + (r() - 0.5) * 0.02), 0.2)),
} satisfies Record<string, Clip>;
