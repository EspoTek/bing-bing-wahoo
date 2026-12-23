/**
 * The undertaker. Eight dances, all of them wrong, all of them held a little too long. Come near and there was never any dancing: hands folded,
 * hat on, my condolences. Only the foot keeps forgetting.
 */
import { clamp, TAU } from '../../math.ts';
import {
  basicTiles, blotches, bodyFrom, boot, faceFrom, faceSmudges, hairFringe, hatBones, headFrom, mirror, pose, shorts, tailBones, vest, type FigureSpec, type Painter, type Pose, type PoseData,
} from '../../character/kit/index.ts';
import { castAs, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { allLoose, pipeHat, trouserLegs } from './three-wardrobe.ts';

// ---------------------------------------------------------------- what he is made of

const COAT = '#2c1d44', LILAC = '#b98cff', SKIN = '#b7c4a0';
const cloth = blotches(COAT, ['#3c2a5a', '#1c1030'], { count: 22, alpha: 0.4, grain: 0.05 });
const sleeve: Painter = (ctx, w, h, random) => { cloth(ctx, w, h, random); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, 9); ctx.fillStyle = '#e0b030'; ctx.fillRect(w * 0.45, 3, 4, 3); };

const body = bodyFrom({ leg: 1.02, trunk: 0.6, hips: 0.115, belly: 0.11, chest: 0.165, neck: 0.05, depth: 0.76, bum: 0.05, arm: 0.47, girth: 0.78, hand: 1.75 });
const head = headFrom(body, 0.125, 0.225, 0.155, {
  mouthEl: -0.62, jawDrop: 0.32, teeth: { top: 9, bottom: 8, gold: [2], missing: [5] }, lipTint: [0.62, 0.5, 0.62],
  lumps: [{ az: 0, el: -1.2, amp: 0.3, sharp: 4 }, { az: 0.85, el: -0.35, amp: -0.16, sharp: 3 }, { az: -0.85, el: -0.35, amp: -0.16, sharp: 3 }, { az: 0.8, el: 0.05, amp: 0.12, sharp: 6 }, { az: -0.8, el: 0.05, amp: 0.12, sharp: 6 }],
});
const HAT = { height: 0.42, count: 3, stiffness: [0.3, 0.09] as const };
const loose = allLoose(hatBones(head, HAT), tailBones(body, { top: body.hips + 0.08, bottom: body.hips - 0.42, stiffness: [0.12, 0.12] }));

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.046, eyesApart: 0.5, nose: { length: 0.17, r: 0.024, droop: 0.75 }, brow: 0.02, ears: 0.75 }),
  tiles: {
    ...basicTiles({ skin: SKIN, spots: ['#8f9f86', '#d2dcb8', '#9a8aa0'], hair: '#4a4a58', strands: ['#8c8ca0', '#262630'], iris: '#c8a020', torso: (ctx, w, h, random) => {
      blotches('#f4f2ff', ['#ffffff', '#dcd6ee'], { count: 12, alpha: 0.4 })(ctx, w, h, random);
      // Waistcoat below, starched front above, a black tie that has been tied by somebody else.
      ctx.fillStyle = '#7a5ac8'; ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h * 0.42); ctx.lineTo(w * 0.42, h * 0.34); ctx.lineTo(w * 0.5, h * 0.56); ctx.lineTo(w * 0.58, h * 0.34); ctx.lineTo(w, h * 0.42); ctx.lineTo(w, h); ctx.fill();
      ctx.fillStyle = '#ffe070'; for (const y of [0.62, 0.7, 0.78]) ctx.fillRect(w * 0.5 - 1, h * y, 3, 3);
      ctx.fillStyle = '#15101e'; ctx.fillRect(0, h * 0.15, w, 4); ctx.beginPath(); ctx.moveTo(w * 0.47, h * 0.17); ctx.lineTo(w * 0.53, h * 0.17); ctx.lineTo(w * 0.55, h * 0.46); ctx.lineTo(w * 0.5, h * 0.52); ctx.lineTo(w * 0.45, h * 0.46); ctx.fill();
    } }),
    face: { w: 128, h: 128, paint: (ctx, w, h, random) => {
      blotches(SKIN, ['#9fb08c', '#cdd9b4', '#a898a8'], { count: 60, size: 0.09, alpha: 0.4, grain: 0.06 })(ctx, w, h, random);
      faceSmudges(ctx, w, h, head.mouthEl, [[0.5, 0.05, 0.1, '#4a2a5a', 0.75], [0.8, -0.35, 0.1, '#6a6a80', 0.6], [0.5, 0.4, 0.05, '#5a4a6a', 0.5]]);
    } },
    lid: { w: 32, h: 32, paint: blotches('#7a5a86', ['#5a3a6a', SKIN], { count: 14, alpha: 0.4 }) },
    nose: { w: 32, h: 32, paint: blotches('#b8a898', ['#c07a80', SKIN], { count: 16, alpha: 0.45 }) },
    skin: { w: 32, h: 32, paint: blotches('#ffffff', ['#e6e2f2'], { count: 10, alpha: 0.4, grain: 0.03 }) }, // gloves
    armL: { w: 48, h: 48, paint: sleeve }, armR: { w: 48, h: 48, paint: sleeve },
    legL: { w: 24, h: 48, paint: blotches('#ffffff', ['#d8d4e4'], { count: 10 }) }, legR: { w: 24, h: 48, paint: blotches('#ffffff', ['#d8d4e4'], { count: 10 }) }, // socks, all the way up
    coat: { w: 128, h: 96, paint: (ctx, w, h, random) => {
      cloth(ctx, w, h, random);
      for (const s of [1, -1]) { const X = (u: number) => (s > 0 ? u : 1 - u) * w; ctx.fillStyle = LILAC; ctx.beginPath(); ctx.moveTo(X(0), 0); ctx.lineTo(X(0.1), 0); ctx.lineTo(X(0.13), h * 0.16); ctx.lineTo(X(0), h * 0.5); ctx.fill(); ctx.fillRect(X(0) - (s > 0 ? 0 : 3), h * 0.5, 3, h * 0.5); }
      ctx.fillStyle = LILAC; ctx.fillRect(0, h - 3, w, 3); ctx.fillStyle = '#e0b030'; ctx.fillRect(w * 0.46, h * 0.55, 3, 3); ctx.fillRect(w * 0.54, h * 0.55, 3, 3);
      ctx.fillStyle = '#120a20'; ctx.fillRect(w * 0.5, h * 0.6, 1, h * 0.4);
    } },
    trousers: { w: 48, h: 64, paint: (ctx, w, h, random) => { blotches('#6a6478', ['#7c7690'], { count: 12, alpha: 0.4 })(ctx, w, h, random); ctx.fillStyle = '#2a2436'; for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 2, h); } },
    hat: { w: 48, h: 64, paint: (ctx, w, h, random) => { blotches('#241738', ['#46306c', '#150c24'], { count: 16, alpha: 0.4, grain: 0.05 })(ctx, w, h, random); ctx.fillStyle = LILAC; ctx.fillRect(0, h * 0.74, w, h * 0.12); } },
    shoe: { w: 32, h: 48, paint: (ctx, w, h, random) => { blotches('#17131e', ['#3a3448'], { count: 10 })(ctx, w, h, random); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, h * 0.45, w, h * 0.4); } }, // spats
    sole: { w: 16, h: 16, paint: blotches('#0c0a10', ['#2a2430'], { count: 6 }) },
  },
  bones: loose.bones, chains: loose.chains,
  material: { glow: 0.22, shine: 0.3 },
  dress(f) {
    shorts(f, { waist: body.hips + 0.1, leg: body.hips - 0.2, tile: 'trousers', flare: 1.3 });
    trouserLegs(f, { hem: 0.24, thigh: 1.28, bottom: 1.5, tile: 'trousers' });
    vest(f, { top: body.neck + 0.015, bottom: body.hips - 0.4, hem: body.hips + 0.12, open: 0.42, tile: 'coat', gap: 0.022 });
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.36, wide: 0.105, high: 0.085, shaft: 0.13, tile: 'shoe', soleTile: 'sole' });
    hairFringe(f, { el: 0.0, count: 9, long: 0.11 });
    pipeHat(f, { ...HAT, r: 0.115, brim: 0.2, tile: 'hat' });
  },
};
const TOP = head.centre[1] + head.radii[1] + HAT.height - 0.04;

// ---------------------------------------------------------------- the dances

const both = (p: Pose): readonly [Pose, Pose] => [p, mirror(p)];
const AIR: PoseData = { plant: false };
/** Knees apart, hands on them; knees together, hands on the wrong ones. */
const KNEES_OUT = pose({ hips: [26, 0, 0], spine: [10, 0, 0], chest: [6, 0, 0], neck: [-20, 0, 0], head: [-16, 0, 0], legL: [1, -0.55, 0.35], shinL: [-0.25, -1, -0.1], footL: [0, 60, 0], legR: [1, -0.55, 0.35], shinR: [-0.25, -1, -0.1], footR: [0, 60, 0], armL: [0.75, -0.75, 0.55], foreL: [0.1, -1, 0.3], armR: [0.75, -0.75, 0.55], foreR: [0.1, -1, 0.3], fingersL: -0.1, fingersR: -0.1 });
const KNEES_IN = pose({ hips: [26, 0, 0], spine: [10, 0, 0], chest: [6, 0, 0], neck: [-20, 0, 0], head: [-16, 0, 0], legL: [-0.12, -0.75, 0.6], shinL: [0.55, -1, -0.3], footL: [0, -30, 0], legR: [-0.12, -0.75, 0.6], shinR: [0.55, -1, -0.3], footR: [0, -30, 0], armL: [0.15, -0.9, 0.8], foreL: [-0.75, -1, 0.2], armR: [0.15, -0.9, 0.6], foreR: [-0.75, -1, 0.1], fingersL: -0.1, fingersR: -0.1 });
/** Hands in the armpits, chest out: the neck does the dancing. */
const PIGEON = pose({ hips: [16, 0, 0], spine: [-6, 0, 0], chest: [-14, 0, 0], neck: [10, 0, 0], head: [-6, 0, 0], armL: [1, -0.45, -0.5], foreL: [-0.62, -1, 0.42], armR: [1, -0.45, -0.5], foreR: [-0.62, -1, 0.42], fingersL: 1, fingersR: 1, legL: [0.2, -1, 0.1], shinL: [0.05, -1, -0.25], legR: [0.25, -0.2, 1], shinR: [0.05, -1, -0.1], footR: [30, 10, 0] });
/** Hands behind the head, nothing to hide. */
const LANGUID = pose({ spine: [0, 0, 0], chest: [-6, 0, 0], neck: [4, 0, 0], head: [-6, 0, 0], armL: [1, 0.55, -0.1], foreL: [-0.8, 0.45, -0.25], armR: [1, 0.55, -0.1], foreR: [-0.8, 0.45, -0.25], fingersL: 0.3, fingersR: 0.3, legL: [0.5, -1, 0.1], shinL: [0.1, -1, -0.15], footL: [0, 35, 0], legR: [0.5, -1, 0.1], shinR: [0.1, -1, -0.15], footR: [0, 35, 0] });
/** Down on the haunches, arms folded, one leg out. */
const KICK = both(pose({ hips: [-8, 0, 0], spine: [0, 0, 0], chest: [4, 0, 0], neck: [6, 0, 0], armL: [0.7, -0.35, 0.75], foreL: [-1, 0.05, 0.35], armR: [0.7, -0.25, 0.85], foreR: [-1, 0.0, 0.3], fingersL: 0.2, fingersR: 0.2, legL: [0.4, 0.3, 1], shinL: [0.2, 0.25, 1], footL: [-60, 10, 0], legR: [0.8, 0.0, 0.7], shinR: [-0.3, -1, -0.55], footR: [10, 40, 0], stretch: { legL: 1.25, shinL: 1.35 } }));
/** One hand up to heaven and one down to his place of work. */
const SAVED = both(pose({ hips: [0, 0, 16], spine: [-4, 0, -12], chest: [-4, 10, -10], neck: [0, 0, 6], head: [-10, 20, 0], armL: [0.6, 1, 0.1], foreL: [0.35, 1, 0.1], handL: [0, 0, 0], fingersL: [0.8, -0.05, 1, 1], armR: [0.7, -0.7, -0.35], foreR: [-0.7, -0.4, 0.5], handR: [0, 20, 0], fingersR: 0.6, legL: [0.16, -1, 0], shinL: [0.05, -1, 0], legR: [0.7, -0.8, 0.3], shinR: [-0.35, -1, -0.15], footR: [25, 30, 0] }));
const JAZZ = pose({ hips: [-6, 0, 0], spine: [-6, 0, 0], chest: [-6, 0, 0], neck: [12, 0, 0], head: [2, 0, 0], armL: [1, -0.15, 0.35], foreL: [0.55, 1, 0.45], handL: [-80, -6, 0], armR: [1, -0.15, 0.35], foreR: [0.55, 1, 0.45], handR: [-80, -6, 0], fingersL: -0.25, fingersR: -0.25, legL: [0.7, -0.85, 0.3], shinL: [-0.1, -1, -0.35], footL: [0, 40, 0], legR: [0.7, -0.85, 0.3], shinR: [-0.1, -1, -0.35], footR: [0, 40, 0] });
const SPIN = pose({ ...AIR, spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], armL: [0.75, 0.9, 0.3], foreL: [0.2, 1, 0.2], handL: [0, -60, 0], armR: [0.75, 0.9, 0.3], foreR: [0.2, 1, 0.2], handR: [0, -60, 0], fingersL: -0.2, fingersR: -0.2, legL: [1, -0.4, 0.2], shinL: [0.9, -0.5, -0.1], footL: [40, 60, 0], legR: [1, -0.1, -0.3], shinR: [0.1, -1, -0.2], footR: [40, 40, 0] });
const HURRAH = pose({ hips: [-6, 0, 0], spine: [-6, 0, 0], chest: [-6, 0, 0], neck: [0, 0, 0], head: [-10, 0, 0], armL: [0.75, 1, 0], foreL: [0.4, 1, 0.05], armR: [0.75, 1, 0], foreR: [0.4, 1, 0.05], fingersL: -0.2, fingersR: -0.2, legL: [0.55, -1, 0], shinL: [0.35, -1, 0], legR: [0.55, -1, 0], shinR: [0.35, -1, 0] });
/** Off duty this never happened. Hands folded, head a little bowed. */
const CONDOLENCES = pose({ hips: [0, 0, 0], spine: [0, 0, 0], chest: [2, 0, 0], neck: [6, 0, 0], head: [-2, 0, 0], armL: [0.32, -1, 0.25], foreL: [-0.42, -0.72, 0.62], handL: [0, 12, 0], armR: [0.32, -1, 0.3], foreR: [-0.42, -0.72, 0.68], handR: [0, 12, 0], fingersL: 0.3, fingersR: 0.3, legL: [0.05, -1, 0], shinL: [0.02, -1, 0], footL: [0, 6, 0], legR: [0.05, -1, 0], shinR: [0.02, -1, 0], footR: [0, 6, 0] });

/** `n` beats since this dance began, `b` 0..1 through the beat; `half` counts half beats. */
type Dance = (a: Act, n: number, b: number, half: number) => void;
const DANCES: readonly Dance[] = [
  function knees(a, n, _b, half) {
    a.s.take(half % 2 ? KNEES_IN : KNEES_OUT); a.s.root.y = half % 2 ? 0 : 0.03;
    a.s.turn('head', 0, n % 4 < 2 ? 28 : -28, 0);
    a.f.express(half % 2 ? 'ooh' : 'joy');
  },
  function pigeon(a, n, b) {
    a.s.take(n % 2 ? PIGEON : mirror2(PIGEON));
    const out = b < 0.5;
    a.p.puff('neckLong', out ? 3.6 : 0.7); a.s.turn('neck', out ? 62 : -10, 0, 0).turn('head', out ? -58 : 6, n % 4 === 3 ? 90 : 0, 0);
    a.f.express('vacant').add({ eyeL: out ? 0.5 : 0, eyeR: out ? 0.5 : 0, browL: 0.03, browR: 0.03 });
  },
  function pelvis(a, n, b) {
    const w = TAU * (n + b) * (n % 4 === 3 ? 2 : 1);
    a.s.take(LANGUID); a.s.fps = 15; a.s.stiffness = 1; a.s.damping = 0;
    a.s.turn('hips', Math.cos(w) * -26, 0, Math.sin(w) * 26).turn('spine', Math.cos(w) * 22, 0, -Math.sin(w) * 22);
    a.s.root.set(-Math.sin(w) * 0.17, -0.04, Math.cos(w) * 0.17);
    a.p.puff('belly', 1.55); a.p.puff('bum', 1.7);
    a.f.express('smug', 1.1).add({ lidL: -0.12, lidR: -0.2 });
  },
  function cossack(a, _n, _b, half) {
    a.s.take(KICK[(half % 2) as 0 | 1]); a.s.root.y = 0.05;
    const side = half % 2 ? 'R' : 'L';
    a.p.puff(`legLong${side}`, 1.7); a.p.puff(`foot${side}`, 2.3);
    a.f.express('strain').add({ mouthW: 0.2 });
  },
  function wave(a, _n, b, half) {
    // It goes in at one hand and comes out at the other, in eight frames.
    a.s.take(LANGUID); a.s.fps = 10; a.s.stiffness = 1; a.s.damping = 0; a.s.jitter = 0;
    const at = (((half % 4) + (b % 0.5) * 2) / 4) * 8 - 1.5, lift = (i: number) => Math.exp(-(((i - at) / 1.1) ** 2));
    a.s.arm('R', [1, 1.1 * (lift(2) - lift(3)), 0], [1, 1.3 * (lift(1) - lift(2)), 0], [0, -70 * lift(0), 0]).arm('L', [1, 1.1 * (lift(5) - lift(4)), 0], [1, 1.3 * (lift(6) - lift(5)), 0], [0, -70 * lift(7), 0]);
    a.s.turn('chest', 0, 0, 14 * (lift(3) - lift(4))).turn('head', 0, 55 * clamp((at - 3.5) / 3, -1, 1), 0);
    a.s.root.y = 0.1 * lift(3.5); a.p.puff('chest', 1 + 0.9 * lift(3.5)); a.p.puff('head', 1 + 0.35 * lift(3.6)); a.p.puff('handR', 1 + 1.2 * lift(0)); a.p.puff('handL', 1 + 1.2 * lift(7));
    a.f.express('enlightenment').add({ cheekR: 0.6 * lift(3), cheekL: 0.6 * lift(4.2) });
  },
  function headspin(a, n, b) {
    a.s.take(SPIN); a.s.fps = 20; a.s.pivot = TOP / 2; a.s.stiffness = 1; a.s.damping = 0;
    // Three beats of spinning, then nothing at all.
    const turn = n % 4 === 3 ? 0 : (n % 4 + b) * 360 * 1.5;
    a.s.spinAbout(1, 0, 0, 180).spinAbout(0, 1, 0, turn);
    if (n % 4 === 3) { a.f.express('seriousness'); if (b > 0.5) a.p.puff('footR', 2.6); } else a.f.express('manic');
  },
  function jazz(a, n, b, half) {
    a.s.take(JAZZ); a.s.fps = 15; a.s.jitter = 3;
    const big = half % 2 ? 'handL' : 'handR';
    a.p.puff('handL', big === 'handL' ? 2.7 : 0.6); a.p.puff('handR', big === 'handR' ? 2.7 : 0.6);
    a.s.turn('hips', 0, 0, big === 'handL' ? 16 : -16).turn('head', 0, 0, big === 'handL' ? -18 : 18);
    a.s.root.x = ((n % 4) - 1.5) * 0.09 + b * 0.09;
    a.f.express(n % 4 === 3 ? 'slasher' : 'manic');
  },
  function resurrection(a, n, b) {
    // Two beats of praise, one of doubt, and then no bones. And again.
    const k = n % 4;
    if (k < 2) { a.s.take(k ? SAVED[(Math.floor(n / 4) % 2) as 0 | 1] : HURRAH); a.s.stiffness = 1; a.s.damping = 0.12; if (b < 0.2) a.p.puff('head', 1.3); a.f.express(k ? 'joy' : 'scream'); }
    else if (k === 2) { a.s.take(CONDOLENCES); a.s.stiffness = 1; a.s.damping = 0; a.s.jitter = 0; a.f.express('seriousness'); }
    else { a.s.take(HURRAH); a.s.limp = 1; a.f.express('dead'); }
  },
];
const mirrored = new Map<Pose, Pose>();
function mirror2(p: Pose): Pose { let m = mirrored.get(p); if (!m) mirrored.set(p, m = mirror(p)); return m; }

function show(): Show {
  let beats = 0, last = 0, move = -1, held: Pose | null = null;
  return {
    look,
    frame(a) {
      if (a.npc.state !== 'dance') return;
      const b = a.data('beat'), m = a.data('move');
      if (m !== move) { move = m; beats = 0; a.p.cue(); }
      else if (b < last - 0.3) { beats++; a.p.cue(); a.p.bump(-1.8); }
      last = b;
    },
    states: {
      dance(a) {
        const dance = DANCES[move];
        if (!dance) throw new Error(`dancer: no dance ${move}`);
        const b = a.data('beat');
        a.s.fps = 12; a.s.stiffness = 0.95; a.s.damping = 0.3; a.s.jitter = 0.5;
        dance(a, beats, b, beats * 2 + (b >= 0.5 ? 1 : 0));
        if (a.unhinged) { a.s.spinAbout(0, 1, 0, beats * 90); a.p.puff('head', 1.2 + 0.5 * (beats % 2)); a.p.puff('handL', 1.8); a.p.puff('handR', 1.8); a.p.puff('neckLong', 2.2); }
        // Remember how he stood, in case somebody comes.
        (held ??= CONDOLENCES_COPY()).copy(a.s);
      },
      freeze(a) {
        const { s } = a;
        s.stiffness = 1; s.damping = 0; s.jitter = 0; s.fps = 15;
        a.f.express('seriousness');
        if (a.t < 0.34 && held) { s.take(held); s.limp = 0; a.gaze(1, 175); return; } // caught: only the head has moved
        s.take(CONDOLENCES); a.gaze(0.92, 120);
        // One leg has not been told. Four beats of it. Then it has.
        const itch = a.t % 4.2;
        if (a.t > 3 && itch < 1.2) {
          if (Math.floor(itch / 0.15) % 2 === 0) { s.leg('R', [0.62, -0.85, 0.5], [-0.42, -1, -0.45], [34, 34, 0]); s.turn('hips', 0, 0, -7).turn('spine', 0, 0, 7); a.p.puff('footR', 1.35); }
          if (itch > 0.6) { a.f.target.gazeLY = a.f.target.gazeRY = -0.7; a.f.target.googly = 0.05; } // he has noticed it too
        }
      },
      returning(a) { a.s.take(CONDOLENCES); a.s.stiffness = 1; a.s.damping = 0; a.s.jitter = 0; a.f.express('seriousness'); },
    },
  };
}
const CONDOLENCES_COPY = (): Pose => pose({}).copy(CONDOLENCES);

export const dancer: PersonMaker = npc => castAs(show())(npc);
