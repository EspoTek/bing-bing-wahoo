/** Who talks, and what they say. */
import type { NpcVariant } from '../contracts.ts';
import { loop, once, type Clip } from './clip.ts';
import {
  SR, add, between, curve, cut, fade, filter, glide, hit, join, layer, modes, noise, pick, room, saturate, seamless, shape, silence, sine, varispeed, wave, type Rng,
} from './dsp.ts';
import { gibberish, speak, vary, type Speaker } from './voice.ts';

export const HERO: Speaker = { f0: 190, size: 1.08, breath: 0.12, rough: 0.12, nasal: 0.15, tilt: 5000, bite: 17, vibrato: [5.5, 12], slur: 1 };

/** Says one of the scores, never quite as written, slightly too close to the microphone. `slip` is how far off it may be. */
export function say(who: Speaker, r: Rng, scores: readonly string[], slip = 1): Float32Array<ArrayBuffer> {
  return saturate(speak(who, pick(r, scores), Math.floor(r() * 2 ** 31), vary(r, slip)), 1.6);
}
const seedOf = (r: Rng): number => Math.floor(r() * 2 ** 31);

/** Bubbles: short rising blips. */
export function bubbles(sec: number, r: Rng, perSecond: number, lo: number, hi: number): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  for (let t = 0; t < sec - 0.05; t += between(r, 0.3, 1.7) / perSecond) {
    const f = between(r, lo, hi);
    const len = between(r, 0.02, 0.07);
    add(out, sine(len, glide([0, f], [len, f * between(r, 1.3, 2.2)]), hit(0.004, len * 0.4)), t, between(r, 0.3, 1));
  }
  return fade(out, 0.001, 0.01);
}

/** Vocal cords under water: the voice comes and goes in lumps. */
export function drown(buf: Float32Array, r: Rng, wet: number): Float32Array<ArrayBuffer> {
  let lump = 1;
  let aim = 1;
  const wobbled = new Float32Array(buf).map((v, i) => {
    if (i % 900 === 0) aim = r() < 0.55 ? 1 : 0.12;
    lump += 0.004 * (aim - lump);
    return v * lump;
  });
  return layer([filter(wobbled, 'low', 1500, 0.8)], [bubbles(buf.length / SR, r, 16, 250, 900), 0, wet]);
}

/** A sustained vowel that can go round for ever from `from` seconds on. */
export function heldVoice(who: Speaker, score: string, r: Rng, from: number): Float32Array<ArrayBuffer> {
  const buf = speak(who, score, seedOf(r));
  const n = Math.round(0.2 * SR);
  const end = buf.length - Math.round(0.03 * SR);
  const out = buf.slice(0, end) as Float32Array<ArrayBuffer>;
  const start = Math.round(from * SR);
  for (let i = 0; i < n; i++) {
    const x = (i / n) * (Math.PI / 2);
    out[end - n + i] = buf[end - n + i]! * Math.cos(x) + buf[start - n + i]! * Math.sin(x);
  }
  return out;
}

/** Breathes in through a throat full of gravel, then out through the lips. */
function snore(r: Rng): Float32Array<ArrayBuffer> {
  const inhale = between(r, 0.8, 1.2) * 1000;
  const asleep: Speaker = { ...HERO, f0: 75, rough: 1, nasal: 0.7, breath: 0.4, slur: 2 };
  return layer(
    [speak(asleep, `!0 ~0.95 X${inhale / 2} !1 X${inhale / 2} !0`, seedOf(r), vary(r))],
    [speak(asleep, `@1 !0 ~0.95 A${inhale / 2} !0.7 @1.3 A${inhale / 2} !0`, seedOf(r)), 0, 0.5],
    [speak(HERO, `!0 h200 !0.6 u${between(r, 500, 800)} !0`, seedOf(r), { pitch: 0.75 }), inhale / 1000 + between(r, 0.25, 0.5), 0.35],
    [sine(0.7, glide([0, 1150], [0.5, 760]), curve([0, 0], [0.2, 0.05], [0.7, 0])), inhale / 1000 + 0.45, 1],
  );
}

export type HeroLine = 'bing' | 'bing2' | 'wahoo' | 'hup' | 'yah' | 'hyah' | 'oof' | 'ow' | 'hoohoo' | 'yahoo' | 'scream' | 'gargle' | 'mmm' | 'snore' | 'strain' | 'mutter';

export const HERO_CLIPS: Record<`hero.${HeroLine}`, Clip> = {
  'hero.bing': once(9, -3, (r, take) => say(HERO, r, take < 6
    ? ['@1.2 b28 I95 @1.6 N85 @1.4 !0.3', '@1.3 b28 I90 @1.5 N95 @1.2 !0.3', '@1.15 b35 I100 @1.7 N80 @1.5 !0.3']
    : ['@1.3 b28 e90 @1.6 N90 @1.3 !0.3', '@1.4 p30 i80 @1.6 N80 @1.7 !0.3', '@1.2 b28 y100 @1.45 N90 @0.9 !0.3'])),
  'hero.bing2': once(7, -2, r => say(HERO, r, ['@1.7 b26 I100 @2.25 N100 @2 !0.3', '@1.8 b26 I95 @2.1 N120 @2.3 !0.2', '@1.6 b30 I90 @2.3 N90 @1.7 !0.3'])),
  'hero.wahoo': once(7, -1, r => say(HERO, r, [
    '!0.3 @1.15 w80 @1.3 A150 !0.35 @1.4 h50 !1 @1.9 u40 %1 @2.6 u130 %0 @2.45 u280 @2.2 u100 @1.5 !0',
    '!0.3 @1.2 w70 @1.4 A130 !0.35 @1.45 h50 !1 @2 u30 @2.7 u180 %1.6 u150 @2.5 %0 u230 @2.7 u60 @3.1 !0',
    '!0.3 @1 w90 @1.25 A170 !0.35 @1.3 h60 !1 @2.2 u320 @2.3 %1 u200 @1.6 %0 u200 @0.9 !0',
  ])),
  'hero.yahoo': once(5, -2, r => say(HERO, r, ['!0.35 @1.5 j50 A120 !0.4 @1.7 h45 !1 @2.2 u210 @1.8 !0', '!0.35 @1.4 j60 a110 !0.4 @1.6 h40 !1 @2.3 u240 @2.4 !0'])),
  'hero.hup': once(6, -4, r => say(HERO, r, ['@1.35 h35 V75 @1.75 p40', '@1.5 h30 V70 @1.9 p40', '@1.3 h35 o80 @1.6 p40'])),
  'hero.yah': once(5, -2, r => say(HERO, r, ['@1.6 j50 a150 @1.2 h45 !0', '@1.7 j45 A170 @1.1 h40 !0'])),
  'hero.hyah': once(5, -2, r => say(HERO, r, ['@1.5 h35 j40 A170 @1.1 h30 !0', '@1.7 h30 j40 a190 @1.3 h30 !0'])),
  'hero.oof': once(6, -2, r => say(HERO, r, ['@1.35 U100 @0.85 f90 !0', '@1.2 u110 @0.75 f80 !0', '@1.5 o90 U50 @0.8 f90 !0'])),
  'hero.ow': once(5, -2, r => say(HERO, r, ['@2 a100 U140 @1.1 !0', '@1.8 A110 u130 @1 !0', '@2.2 a70 U100 @1.6 _40 a60 U120 @1.1 !0'])),
  'hero.hoohoo': once(5, -3, r => say(HERO, r, ['@1.9 h35 u100 @2.1 _25 h35 @2.35 u170 @1.9 !0', '@2.2 h35 u90 @2 _30 h35 @2.6 u160 @2.7 !0'])),
  // Starts like a man falling off something, settles into a job.
  'hero.scream': loop(-4, r => heldVoice({ ...HERO, rough: 0.3, vibrato: [6.3, 70] }, '@1.6 !0.7 A120 @2.9 !1 A900 @2.7 %0.5 a500 @2.75 %0 a2500 @2.75', r, 1.7), 1.7),
  'hero.gargle': once(5, -5, r => drown(say(HERO, r, ['@1.3 B120 A350 @1.6 l60 A250 @1.2 !0', '@1.5 A250 @1.2 B150 o300 @1.6 !0', '@1.2 B500 @1.7 U200 !0']), r, 0.14)),
  'hero.mmm': once(3, -1, r => say(HERO, r, ['@1.2 m220 @1.5 m180 @1.1 m420 @0.85 !0', '@1.1 m300 @1.55 m150 @1.45 m450 @0.8 !0'], 0.6)),
  'hero.snore': once(4, -11, snore),
  'hero.strain': loop(-6, r => heldVoice({ ...HERO, rough: 0.5, nasal: 0.6 }, '@1.3 h40 N200 @1.7 I900 @1.72 I900 @1.7', r, 0.7), 0.7),
  'hero.mutter': once(5, -10, r => say(HERO, r, ['@0.9 m90 @1.1 I60 m80 @0.8 b50 V90 @0.7 l50 e90 @1 _120 m140 @0.7 !0', '@1 h40 m220 @1.5 !0', '@0.8 b40 A70 d40 @1 V60 b40 A80 _60 @0.9 b40 u110 @0.6 !0'])),
};

// ---------------------------------------------------------------- everyone else

/** Twenty-five little knocks a second, never quite. */
function teeth(sec: number, r: Rng): Float32Array<ArrayBuffer> {
  const out = silence(sec);
  for (let t = 0; t < sec - 0.03; t += between(r, 0.034, 0.046)) add(out, modes(0.03, [[between(r, 1500, 1900), 0.004, 1], [2700, 0.003, 0.4]]), t, between(r, 0.4, 1));
  return out;
}

/** What an NPC can be heard doing with their mouth. */
type Gesture = 'notice' | 'talk' | 'scream' | 'laugh' | 'hurt';
type Tongue = Parameters<typeof gibberish>[2];
interface Role { speaker: Speaker; tongue: Tongue; /** Done to everything they say. */ through?: (buf: Float32Array, r: Rng) => Float32Array<ArrayBuffer> }
/** The orbiter hums, and says nothing. Ever. */
type Talker = Exclude<NpcVariant, 'orbiter'>;
const ORBITER: Speaker = { f0: 285, size: 1.05, breath: 0.35, rough: 0.03, nasal: 0, tilt: 2400, bite: 13, vibrato: [5, 70], slur: 3 };

/** What each of them has to say: all that src/sim/entities/npc*.ts lets them, and nothing else, because every recording takes a moment at the start and stays in memory. */
const SAYS = {
  gulper: ['notice', 'hurt'], thief: ['notice', 'laugh', 'hurt'], screamer: ['notice', 'scream', 'hurt'], watcher: ['notice', 'hurt'], belly: ['talk', 'hurt'], slider: ['hurt'],
  dancer: ['notice', 'hurt'], looper: ['talk', 'hurt'], swimmer: ['notice', 'hurt'], vibrator: ['talk', 'hurt'],
} as const satisfies Record<Talker, readonly Gesture[]>;
export type NpcLine = { [V in Talker]: `npc.${V}.${(typeof SAYS)[V][number]}` }[Talker];

const ROLES: Record<Talker, Role> = {
  gulper: {
    speaker: { f0: 62, size: 0.7, breath: 0.35, rough: 0.7, nasal: 0, tilt: 2600, bite: 14, vibrato: [3, 30], slur: 2.4 },
    tongue: { consonants: 'bglwB', vowels: 'oOUA', ms: 210, melody: 0.12 },
    through: (b, r) => layer([b], [bubbles(b.length / SR, r, 9, 120, 420), 0, 0.1]),
  },
  thief: {
    speaker: { f0: 215, size: 1.14, breath: 0.1, rough: 0.35, nasal: 0.9, tilt: 6000, bite: 16, vibrato: [7, 25], slur: 0.8 },
    tongue: { consonants: 'nkgjd', vowels: 'aeiI', ms: 95, melody: 0.35 },
  },
  screamer: {
    speaker: { f0: 300, size: 0.98, breath: 0.2, rough: 0.55, nasal: 0.2, tilt: 6000, bite: 14, vibrato: [8, 50], slur: 1 },
    tongue: { consonants: 'hwkr', vowels: 'aAe', ms: 110, melody: 0.4 },
    through: b => saturate(b, 2),
  },
  watcher: {
    speaker: { f0: 88, size: 0.94, breath: 0.3, rough: 0.1, nasal: 0.05, tilt: 1500, bite: 12, vibrato: [4, 5], slur: 1.4 },
    tongue: { consonants: 'mnvdlrw', vowels: 'VUIoe', ms: 125, melody: 0.05 },
  },
  belly: {
    speaker: { f0: 105, size: 0.84, breath: 0.2, rough: 0.35, nasal: 0.2, tilt: 3600, bite: 14, vibrato: [5, 60], slur: 1.6 },
    tongue: { consonants: 'bwmhg', vowels: 'oOuV', ms: 170, melody: 0.3 },
    // Everything inside them wobbles.
    through: b => varispeed(b, t => 1 + 0.12 * Math.sin(2 * Math.PI * 7 * t)),
  },
  slider: {
    speaker: { f0: 118, size: 1, breath: 0.05, rough: 0.02, nasal: 0.5, tilt: 3000, bite: 14, vibrato: [1, 0], slur: 2 },
    tongue: { consonants: 'mnNz', vowels: 'IeV', ms: 150, melody: 0 },
  },
  dancer: {
    speaker: { f0: 165, size: 1.02, breath: 0.2, rough: 0.15, nasal: 0.1, tilt: 4800, bite: 15, vibrato: [6, 40], slur: 0.9 },
    tongue: { consonants: 'dbSktb', vowels: 'uUiA', ms: 105, melody: 0.3 },
  },
  looper: {
    speaker: { ...HERO, f0: 260, size: 1.3 },
    tongue: { consonants: 'bjhw', vowels: 'Iuo', ms: 90, melody: 0.4 },
  },
  swimmer: {
    speaker: { f0: 145, size: 1, breath: 0.25, rough: 0.2, nasal: 0.2, tilt: 3200, bite: 14, vibrato: [4, 80], slur: 2 },
    tongue: { consonants: 'bBlgw', vowels: 'uoUA', ms: 160, melody: 0.25 },
    through: (b, r) => drown(b, r, 0.12),
  },
  vibrator: {
    speaker: { f0: 150, size: 1.05, breath: 0.1, rough: 0.5, nasal: 0.3, tilt: 5000, bite: 15, vibrato: [21, 160], slur: 0.8 },
    tongue: { consonants: 'dgbzr', vowels: 'eaIV', ms: 90, melody: 0.3 },
    // Shivers: the breath comes in shudders, and the teeth knock together.
    through: (b, r) => layer([shape(b, t => 0.62 + 0.38 * Math.sin(2 * Math.PI * 12.5 * t))], [teeth(b.length / SR, r), 0, 0.25]),
  },
};

function laugh(who: Speaker, ha: string, r: Rng, count: number, first: number, last: number): string {
  let score = '!1 ';
  for (let i = 0; i < count; i++) {
    const x = i / Math.max(1, count - 1);
    const ms = first * (last / first) ** x;
    const at = (1.7 - 0.6 * x) * (1 + between(r, -0.12, 0.12)) * (i % 4 === 0 ? 1.2 : 1);
    score += `@${at.toFixed(3)} ${ha[0]}${Math.round(ms * 0.42)} ${ha[1]}${Math.round(ms * 0.58)} `;
  }
  return `${score}@${who.f0 > 200 ? 0.8 : 0.6} !0`;
}

/** Laughs until out of air, wheezes, and thinks of it again. */
function cackle(r: Rng): Float32Array<ArrayBuffer> {
  const who = ROLES.thief.speaker;
  return layer(
    [speak(who, laugh(who, 'ha', r, 15, 170, 85), seedOf(r))],
    [speak({ ...who, breath: 1 }, '!0 h200 !0.5 @2.6 i300 @3 h150 !0', seedOf(r)), 1.75, 0.6],
    [speak(who, laugh(who, 'he', r, 13, 120, 150), seedOf(r), { pitch: 1.2 }), 2.4, 0.9],
    [speak(who, '@1.6 h60 i200 @2.2 h50 i350 @1.1 !0', seedOf(r)), 4.15, 0.7],
  );
}

function scream(who: Speaker, r: Rng, sec: number): Float32Array<ArrayBuffer> {
  const ms = sec * 1000;
  return speak(who, `@1.6 !0.6 A60 !1 @2.5 A${ms * 0.35} @2.65 %0.8 a${ms * 0.3} %0 @2.5 a${ms * 0.3} @1.5 !0`, seedOf(r), vary(r, 0.6));
}

const GESTURE_DB: Record<Gesture, number> = { notice: -3, talk: -5, scream: -1, laugh: -3, hurt: -3 };
const GESTURE_TAKES: Record<Gesture, number> = { notice: 2, talk: 2, scream: 1, laugh: 1, hurt: 1 };

function perform(variant: Talker, gesture: Gesture, r: Rng): Float32Array<ArrayBuffer> {
  const { speaker, tongue, through } = ROLES[variant];
  const plain = ((): Float32Array<ArrayBuffer> => {
    switch (gesture) {
      case 'laugh': return cackle(r); // the thief
      case 'scream': return layer([scream(speaker, r, 2.3)], [scream({ ...speaker, f0: speaker.f0 * 0.52, size: 0.85 }, r, 2.2), 0.02, 0.5]);
      case 'notice':
        // One word, in your face.
        if (variant === 'thief') return room(say(speaker, r, ['@1.5 o60 @2 i260 @1.7 !0', '@1.7 h40 e90 @2.1 i280 @1.6 !0']), 0.4, 0.35);
        return speak(speaker, gibberish(r, 2, { ...tongue, melody: tongue.melody * 0.5 }).replace(/@[\d.]+ !0$/, '@1.6 !0'), seedOf(r), vary(r));
      case 'talk': return speak(speaker, gibberish(r, 5 + Math.floor(r() * 5), tongue), seedOf(r), vary(r, 0.6));
      case 'hurt': return speak(speaker, `@1.9 ${tongue.vowels[0]}${tongue.ms * 1.2} @1.3 ${tongue.vowels[1]}${tongue.ms * 1.8} @0.8 !0`, seedOf(r), vary(r));
    }
  })();
  return through ? through(plain, r) : plain;
}

/** Heard from anyone who does it, pitched to their size. */
export type Deed = 'swallow' | 'chew' | 'spit' | 'steal' | 'shove' | 'launch';
const mouthPop = (r: Rng, f: number): Float32Array<ArrayBuffer> => sine(0.09, glide([0, f], [0.05, f * 2.4]), hit(0.002, 0.022)).map(v => v + (r() - 0.5) * 0.02);

export const DEED_CLIPS: Record<`deed.${Deed}`, Clip> = {
  'deed.swallow': once(3, 0, r => layer(
    [filter(noise(0.35, r, curve([0, 0], [0.3, 1], [0.35, 0])), 'band', glide([0, 300], [0.33, 1900]), 1.4)],
    [sine(0.5, glide([0, 420], [0.12, 620], [0.45, 70]), curve([0, 0], [0.03, 1], [0.5, 0])), 0.3, 1.2],
    [bubbles(0.6, r, 14, 90, 260), 0.62, 0.8],
    [speak(ROLES.gulper.speaker, '@0.9 g60 U180 @0.6 l80 @1.1 p60 !0', seedOf(r)), 0.35, 1.2],
  )),
  'deed.chew': once(4, -5, r => {
    const out = silence(0.5);
    for (let k = 0; k < 3; k++) {
      const at = k * 0.15 + between(r, 0, 0.03);
      add(out, filter(noise(0.1, r, hit(0.01, 0.03)), 'band', glide([0, between(r, 500, 900)], [0.09, 260]), 2), at, 1.4);
      add(out, mouthPop(r, between(r, 160, 330)), at + 0.05, 0.6);
    }
    return out;
  }),
  'deed.spit': once(3, 1, r => layer(
    [speak(ROLES.gulper.speaker, '@1.5 p60 B320 @0.8 !0', seedOf(r)), 0, 1.5],
    [mouthPop(r, 190), 0, 1.5],
    [filter(noise(0.7, r, hit(0.02, 0.2)), 'band', glide([0, 700], [0.6, 2600]), 1), 0.03, 0.9],
    [sine(0.8, glide([0, 180], [0.7, 900]), curve([0, 0], [0.05, 0.4], [0.8, 0])), 0.05],
  )),
  'deed.steal': once(2, -2, r => layer(
    [filter(noise(0.14, r, curve([0, 0], [0.12, 1], [0.14, 0])), 'band', glide([0, 600], [0.13, 3000]), 1.5)],
    [modes(0.5, [[1190, 0.1, 1], [1790, 0.08, 0.6]], glide([0, 1], [0.3, 0.6])), 0.13],
    [modes(0.5, [[890, 0.1, 1], [1340, 0.08, 0.6]], glide([0, 1], [0.3, 0.6])), 0.24],
  )),
  'deed.shove': once(3, -2, r => layer(
    [filter(noise(0.12, r, hit(0.002, 0.03)), 'low', 900)],
    [sine(0.22, glide([0, 210], [0.2, 75]), hit(0.003, 0.07)), 0, 1.3],
    [sine(0.18, glide([0, 700], [0.16, 1050]), curve([0, 0], [0.03, 0.18], [0.18, 0])), 0.05],
  )),
  'deed.launch': once(2, 0, r => layer(
    [mouthPop(r, 130), 0, 2],
    [filter(noise(0.35, r, hit(0.002, 0.09)), 'low', glide([0, 3000], [0.3, 200])), 0, 1.4],
    [sine(1, glide([0, 240], [0.9, 2100]), curve([0, 0], [0.05, 0.35], [0.8, 0.12], [1, 0])), 0.06],
  )),
};

/** What can be heard of someone just by standing near them. */
export const NEAR_CLIPS: Record<`near.${'gulper' | 'watcher' | 'belly' | 'slider' | 'dancer' | 'swimmer' | 'vibrator' | 'orbiter'}`, Clip> = {
  'near.gulper': loop(-12, r => seamless(layer(
    [speak(ROLES.gulper.speaker, '!0 @0.8 H900 !0.8 @0.9 A500 @0.7 !0 _300 !0 X700 !0.7 A300 !0 _500', seedOf(r))],
    [bubbles(3.2, r, 4, 90, 300), 0, 0.12],
  ), 0.3)),
  'near.watcher': loop(-17, r => {
    const { speaker, tongue } = ROLES.watcher;
    return seamless(join(...Array.from({ length: 4 }, () => join(speak(speaker, gibberish(r, 6 + Math.floor(r() * 4), tongue), seedOf(r)), silence(between(r, 0.4, 0.9))))), 0.3);
  }),
  'near.belly': loop(-13, r => seamless(layer(
    [speak(ROLES.belly.speaker, '!0 @0.7 H700 !0.8 @0.9 O400 @0.65 !0 _400 !0 @0.8 h500 !0.5 u500 !0', seedOf(r))],
    [bubbles(2.6, r, 6, 60, 190), 0, 0.3],
  ), 0.3)),
  'near.slider': loop(-10, r => {
    // Dead level. Whole cycles only, so that the join cannot be heard either.
    const { speaker } = ROLES.slider;
    return seamless(cut(speak(speaker, '@1 N1800', seedOf(r)), 0.3, 1.8), 0.4);
  }),
  'near.dancer': loop(-10, r => {
    const { speaker } = ROLES.dancer;
    const beat = 0.27;
    const out = silence(beat * 8);
    ['b20 u90 @0.6 !0', 't18 s50 !0', 'k22 A70 S40 !0', 't18 s40 !0', '@0.9 b20 u60 @0.5 !0', '@1 b20 u80 @0.6 !0', 'k22 A70 S60 !0', '@1.5 u60 @2 i60 !0'].forEach((score, i) => add(out, speak(speaker, score, seedOf(r)), i * beat + (i % 2) * 0.03, 1));
    return out;
  }),
  'near.swimmer': loop(-13, r => seamless(drown(speak(ROLES.swimmer.speaker, '@1 !0.3 u600 !0.8 @1.5 U700 @1.1 o600 !0.3 @1 u500', seedOf(r)), r, 0.12), 0.3)),
  'near.vibrator': loop(-9, r => seamless(ROLES.vibrator.through!(speak(ROLES.vibrator.speaker, '@1.2 e700 @1.35 a800', seedOf(r)), r), 0.2)),
  'near.orbiter': loop(-12, r => seamless(speak(ORBITER, '@1 u900 @1.5 u900 @1.32 o900 @0.9 u1200 @1', seedOf(r)), 0.35)),
};

export const NPC_CLIPS = Object.fromEntries(
  (Object.entries(SAYS) as [Talker, readonly Gesture[]][]).flatMap(([variant, gestures]) =>
    gestures.map(gesture => [`npc.${variant}.${gesture}`, once(GESTURE_TAKES[gesture], GESTURE_DB[gesture], r => perform(variant, gesture, r))])),
) as Record<NpcLine, Clip>;

/** Far away, small, and doing it for ever. */
export const LOOPER_CLIPS: Record<'looper.yahoo', Clip> = {
  'looper.yahoo': once(4, -9, r => room(filter(say(ROLES.looper.speaker, r, ['@1.5 j40 A90 @1.7 h35 @2.1 u130 @1.8 !0', '@1.6 j40 a80 @1.8 h35 @2.2 u140 @2.2 !0']), 'band', 1300, 0.5), 0.5, 0.5)),
};

