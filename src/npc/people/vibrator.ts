/**
 * The bee. Hired for a supermarket opening, took a short cut, has been stuck between two rocks since. Buzzes, and swells, like a kettle with the lid held down;
 * and then, for one moment a cycle, he really does fly.
 */
import { clamp } from '../../math.ts';
import { basicTiles, blotches, bodyFrom, boot, faceFrom, faceSmudges, hairs, headFrom, JOINTS, pose, setEuler, type FigureSpec, type PuffPart, type Ring, type V3 } from '../../character/kit/index.ts';
import { castAs, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { allLoose, hoops, strand, strandBones, type Strand } from './three-wardrobe.ts';

// ---------------------------------------------------------------- what he is made of

const YELLOW = '#ffc80a', BLACK = '#1c1714', SKIN = '#f0b49a';
const plush = blotches(YELLOW, ['#ffe04a', '#e09c00'], { count: 26, alpha: 0.4, grain: 0.12 });
const black = blotches(BLACK, ['#3a312c', '#0c0a08'], { count: 14, alpha: 0.4, grain: 0.08 });

const body = bodyFrom({ leg: 0.46, trunk: 0.76, hips: 0.3, belly: 0.37, chest: 0.24, neck: 0.1, depth: 1.02, bum: 0.02, arm: 0.31, girth: 1.05, hand: 1.45 });
const head = headFrom(body, 0.19, 0.225, 0.19, {
  mouthEl: -0.52, jawDrop: 0.28, teeth: { top: 6, bottom: 6, missing: [] }, lipTint: [0.9, 0.5, 0.52],
  lumps: [{ az: 0, el: -1.1, amp: 0.14, sharp: 3 }, { az: 0.8, el: -0.5, amp: 0.12, sharp: 3 }, { az: -0.8, el: -0.5, amp: 0.12, sharp: 3 }],
});
const CROWN = head.centre[1] + head.radii[1];
const feeler = (s: number): Strand => ({
  name: s > 0 ? 'feelerL' : 'feelerR', parent: 'head', path: [[s * 0.075, CROWN - 0.01, 0.04], [s * 0.11, CROWN + 0.13, 0.07], [s * 0.17, CROWN + 0.25, 0.1], [s * 0.24, CROWN + 0.33, 0.14]], r: [0.013, 0.011, 0.011, 0.011],
  chain: { stiffness: [0.3, 0.06], gravity: 0.25, drag: 0.02, wind: 0.8 },
});
const feelers = [feeler(1), feeler(-1)], loose = allLoose(...feelers.map(strandBones));
const WING: V3 = [0.05, body.chest + 0.16, -0.21];

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.06, eyesApart: 0.5, nose: { length: 0.085, r: 0.04, droop: 0.05 }, brow: 0.018, ears: 0.5 }),
  tiles: {
    ...basicTiles({ skin: SKIN, spots: ['#e07c66', '#ffd0b4', '#d8705e'], hair: '#3a2a20', strands: ['#5c463a', '#1c120c'], iris: '#6a8a3a', torso: (ctx, w, h, random) => {
      plush(ctx, w, h, random);
      ctx.save(); for (const y of [0.3, 0.52, 0.74, 0.93]) { ctx.beginPath(); ctx.rect(0, y * h, w, h * 0.105); ctx.clip(); black(ctx, w, h, random); ctx.restore(); ctx.save(); } ctx.restore();
      hairs(ctx, 0, 0, w, h, 260, 4, '#fff2b0', random); hairs(ctx, 0, 0, w, h, 160, 4, '#2a1c08', random);
      // A zip, down the front where everyone can see it.
      ctx.fillStyle = '#c8ccd4'; ctx.fillRect(w * 0.5 - 1, h * 0.12, 2, h * 0.66); ctx.fillRect(w * 0.5 - 2, h * 0.3, 4, 6);
    } }),
    face: { w: 112, h: 112, paint: (ctx, w, h, random) => {
      blotches(SKIN, ['#e07c66', '#ffd0b4', '#d8705e'], { count: 60, size: 0.09, alpha: 0.4, grain: 0.06 })(ctx, w, h, random);
      faceSmudges(ctx, w, h, head.mouthEl, [[0.75, -0.15, 0.1, '#e0301e', 0.5], [0.5, 0.0, 0.06, '#5a3a6a', 0.6]]);
      hairs(ctx, w * 0.3, h * 0.5, w * 0.4, h * 0.3, 220, 2, '#3a2a2a', random);
      ctx.fillStyle = '#e8faff'; for (let i = 0; i < 34; i++) { const x = random() * w, y = h * (0.15 + random() * 0.45); ctx.globalAlpha = 0.9; ctx.fillRect(x, y, 2, 3); ctx.globalAlpha = 0.4; ctx.fillRect(x, y + 3, 1, 4); } ctx.globalAlpha = 1; // sweat
    } },
    skin: { w: 32, h: 32, paint: blotches('#2a2420', ['#4a403a'], { count: 10, alpha: 0.4 }) },
    armL: { w: 32, h: 32, paint: black }, armR: { w: 32, h: 32, paint: black }, legL: { w: 32, h: 32, paint: black }, legR: { w: 32, h: 32, paint: black },
    hood: { w: 48, h: 48, paint: (ctx, w, h, random) => { plush(ctx, w, h, random); hairs(ctx, 0, 0, w, h, 90, 4, '#fff2b0', random); ctx.fillStyle = BLACK; ctx.fillRect(0, h - 3, w, 3); } },
    fluff: { w: 48, h: 24, paint: (ctx, w, h, random) => { blotches('#fff6dc', ['#ffffff', '#e0cfa0'], { count: 14, alpha: 0.5 })(ctx, w, h, random); hairs(ctx, 0, 0, w, h, 120, 5, '#c0a870', random); } },
    wing: { w: 64, h: 32, paint: (ctx, w, h, random) => { blotches('#d6f6ff', ['#ffffff', '#a8e4f8'], { count: 10, alpha: 0.5, grain: 0.03 })(ctx, w, h, random); ctx.strokeStyle = '#3a6a80'; ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(i * w / 6, 0); ctx.lineTo((i + 1.4) * w / 6, h); ctx.stroke(); } } },
    black: { w: 16, h: 16, paint: black }, ball: { w: 16, h: 16, paint: blotches('#ff3a5a', ['#ff8a9a'], { count: 6 }) },
    shoe: { w: 32, h: 32, paint: blotches('#6b4326', ['#8a5c38', '#42260f'], { count: 14, alpha: 0.4 }) }, sole: { w: 16, h: 16, paint: blotches('#f0e6d0', ['#ffffff'], { count: 6 }) },
  },
  bones: [...loose.bones, ...(['L', 'R'] as const).flatMap(side => { const s = side === 'L' ? 1 : -1; return [{ name: `wingA${side}`, parent: 'chest', at: [s * WING[0], WING[1], WING[2]] as V3 }, { name: `wingB${side}`, parent: 'chest', at: [s * WING[0], WING[1] - 0.12, WING[2]] as V3 }]; })],
  chains: loose.chains,
  // He is in a cave.
  material: { glow: 0.34, shine: 0.25 },
  dress(f) {
    const { builder: b } = f, [, cy, cz] = head.centre, [rx, ry, rz] = head.radii, w = [['head', 1]] as const;
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.3, wide: 0.125, high: 0.1, shaft: 0.12, tile: 'shoe', soleTile: 'sole' });
    // Hood: round the face below the brow, closed above it.
    const at = (t: number, off: number) => { const k = Math.sqrt(Math.max(1 - (t * 0.92) ** 2, 0.01)); return { y: cy + t * ry * 1.04, rx: rx * k + off, rz: rz * k + off, z: cz - 0.012 }; };
    hoops(f, [{ ...at(-0.95, 0.04), v: 0 }, at(-0.6, 0.035), at(-0.1, 0.03), { ...at(0.5, 0.03), v: 0.6 }], w, 'hood', { arc: [Math.PI / 2 + 0.98, Math.PI * 2.5 - 0.98], segs: 11, twoSided: true });
    hoops(f, [{ ...at(0.42, 0.034), v: 0 }, at(0.6, 0.036), at(0.85, 0.03), at(1.04, 0)], w, 'hood', { segs: 13, cap: 'end' });
    hoops(f, [{ y: body.neck - 0.06, rx: 0.2 }, { y: body.neck - 0.01, rx: 0.235 }, { y: body.neck + 0.05, rx: 0.19 }].map(h => ({ ...h, z: 0.01 })), [['chest', 0.6], ['neck', 0.4]], 'fluff', { segs: 20, shape: (a, i) => 1 + 0.09 * Math.sin(a * 10 + i * 2) });
    for (const s of feelers) { strand(f, s, 'black', { segs: 5 }); b.blob(s.path[3]!, [0.052, 0.052, 0.052], [[`${s.name}2`, 1]], { tile: 'ball', segs: 7, rings: 5 }); }
    // The business end.
    const o = f.outline(body.hips + 0.08), back = o.z - o.rz;
    b.tube([{ at: [0, body.hips + 0.1, back + 0.05], r: 0.085 }, { at: [0, body.hips + 0.08, back - 0.08], r: 0.06 }, { at: [0, body.hips + 0.03, back - 0.24], r: 0.006 }], [0, 1, 0], [['hips', 1]], { tile: 'black', segs: 7 });
    // Two pairs of wings, bought separately.
    for (const side of ['L', 'R'] as const) for (const [name, long, high, y] of [['wingA', 0.72, 0.2, 0], ['wingB', 0.46, 0.13, -0.12]] as const) {
      const s = side === 'L' ? 1 : -1, bone = [[`${name}${side}`, 1]] as const;
      b.loft([0, 0.15, 0.45, 0.75, 0.93, 1].map((t, i): Ring => ({ at: [s * (WING[0] + t * long), WING[1] + y + t * long * (name === 'wingA' ? 0.34 : -0.12), WING[2] - 0.04 * t], a: [0, high * [0.12, 0.5, 0.95, 1, 0.65, 0.15][i]!, 0], b: [0, 0, 0.008], w: bone, v: t })), { tile: 'wing', segs: 6, cap: 'both', u: [0, 1] });
    }
  },
};

// ---------------------------------------------------------------- what happens to him

/** Wedged: palms on one wall and the other, shoulders round the ears. */
const WEDGED = pose({ hips: [0, 0, 5], spine: [0, 0, -5], chest: [4, 0, 4], neck: [16, 0, -4], head: [-10, 0, 8], armL: [1, 0.25, 0.1], foreL: [1, 0.85, 0.15], handL: [0, -75, 0], armR: [1, -0.25, 0.15], foreR: [1, -0.45, 0.2], handR: [0, -75, 0], fingersL: -0.1, fingersR: -0.1, legL: [0.7, -0.6, 0.5], shinL: [0.35, -1, -0.35], footL: [-10, 40, 0], legR: [0.2, -1, 0.1], shinR: [0.05, -1, -0.15], footR: [0, 10, 0] });
const ROCKET = pose({ spine: [-4, 0, 0], chest: [-4, 0, 0], neck: [-8, 0, 0], head: [-14, 0, 0], armL: [0.12, -1, -0.05], foreL: [0.02, -1, 0], armR: [0.12, -1, -0.05], foreR: [0.02, -1, 0], fingersL: 0, fingersR: 0, legL: [0.03, -1, 0], shinL: [0, -1, 0], footL: [70, 0, 0], legR: [0.03, -1, 0], shinR: [0, -1, 0], footR: [70, 0, 0], plant: false });
/** At last. */
const FLYING = pose({ hips: [10, 0, 0], spine: [-10, 0, 0], chest: [-12, 0, 0], neck: [-10, 0, 0], head: [-16, 0, 0], armL: [1, 0.35, 0.3], foreL: [0.8, 0.7, 0.3], handL: [0, -40, 0], armR: [1, 0.35, 0.3], foreR: [0.8, 0.7, 0.3], handR: [0, -40, 0], fingersL: -0.2, fingersR: -0.2, legL: [0.3, -1, -0.35], shinL: [0.1, -0.7, -1], footL: [60, 10, 0], legR: [0.25, -1, -0.1], shinR: [0.1, -1, -0.6], footR: [60, 10, 0], plant: false });

const HEAD = JOINTS.indexOf('head'), NECK = JOINTS.indexOf('neck');
/** He is the wrong way round, nose to the rock. The head is not: it goes all the way to whoever is there. */
function faceAbout(a: Act): void { a.s.q[HEAD]!.identity(); a.s.q[NECK]!.identity(); a.gaze(1, 178); if (Math.abs(a.data('look')) > 1.4) a.p.puff('neckLong', 1.9); }

/** Where the pressure goes next. */
const PARTS: readonly PuffPart[] = ['handL', 'bum', 'head', 'footR', 'chest', 'handR', 'neckLong', 'footL', 'armLongL', 'ears', 'legLongR', 'nose', 'armLongR'];

function show(): Show {
  let buzz = 0;
  /** Between fits he is quite still, and looks at whoever is there: 0 = resting. The harder he shakes the shorter the rests, and in the end there are none. */
  const fit = (a: Act, strain: number): number => {
    if (strain > 0.7) return 1;
    const on = 0.7 + strain * 1.6, off = 0.75 - strain * 0.8, at = (a.now + a.phase) % (on + off);
    return at < on ? 1 : 0;
  };
  const wings = (a: Act, how: number) => {
    buzz += 1;
    for (const s of ['L', 'R'] as const) for (const w of ['wingA', 'wingB'] as const) {
      const k = s === 'L' ? 1 : -1, up = (buzz % 2 ? 0.35 : -1) * how * (w === 'wingA' ? 46 : 40) + (w === 'wingA' ? 2 : -14);
      setEuler(a.p.rig.q[a.p.rig.id(`${w}${s}`)]!, 0, k * (34 - 16 * how), k * up);
    }
  };
  return {
    look,
    frame(a, dt) {
      const { p, npc } = a;
      p.nudge.set(0, 0, 0); p.twist = p.wring = 0; p.smear.set(0, 0, 0);
      if (npc.state === 'shake') {
        const strain = a.data('strain'), k = fit(a, strain) * (0.12 + 0.88 * strain);
        // Like something on a spin cycle: round and round, a little further out every time.
        const w = a.now * (44 + 26 * strain);
        p.nudge.set(Math.sin(w) * 0.075 * k * k, Math.abs(Math.sin(w * 0.5)) * 0.05 * k * k, Math.cos(w * 0.83) * 0.045 * k);
        p.twist = Math.sin(w * 0.71) * 0.16 * k * k; p.wring = Math.sin(w * 0.29) * 0.5 * k * k;
        wings(a, k);
      } else if (npc.state === 'fly') {
        const v = a.at.vy; p.smear.set(0, clamp(v / 60, 0, 1), 0); wings(a, 1);
      } else if (dt > 0) wings(a, 0);
    },
    onEvent(a, e) { if (e.what === 'launch') a.p.bump(14); },
    states: {
      shake(a) {
        const { s } = a, strain = a.data('strain'), on = fit(a, strain);
        s.take(WEDGED); s.stiffness = 1; s.damping = 0;
        if (on === 0) {
          // Nothing to see here. (Please.)
          s.fps = 12; s.jitter = 0; faceAbout(a);
          a.f.express(strain < 0.35 ? 'seriousness' : 'betrayal'); return;
        }
        s.fps = 24; s.jitter = 1 + 5 * strain * strain;
        // It looks for a way out: something is always swelling while something else goes down. Two at a time, in the end three.
        const go = a.now * (2.2 + 3.5 * strain);
        for (let i = 0; i < 1 + Math.floor(strain * 2.4); i++) { const at = go + i * 4.4; a.p.puff(PARTS[Math.floor(at) % PARTS.length]!, 1 + 1.9 * strain * Math.sin((at % 1) * Math.PI)); }
        a.p.puff('belly', (1 + 0.8 * strain) * (1 + 0.08 * strain * Math.sin(a.now * 37)));
        // Hands and feet hold on to the rock; what is between them does not hold on to anything.
        const wag = Math.sin(a.now * 41) * strain * strain;
        s.turn('hips', 0, 0, 16 * wag).turn('chest', 0, 0, -20 * wag);
        // Past the middle he wants a witness. And then, at the very end, he understands: a quiet face on top of all that.
        const calm = strain >= 0.9;
        if (strain > 0.6) faceAbout(a);
        if (calm) a.p.puff('head', 1.3); else s.turn('head', 14 * strain * Math.sin(a.now * 29), 0, 26 * strain * Math.sin(a.now * 47));
        if (strain < 0.4) a.f.express('strain', 0.6 + strain);
        else if (strain < 0.72) a.f.express('strain', 1.2).add({ eyeL: strain, eyeR: strain, popL: 0.1 * strain, googly: 0.6 });
        else if (strain < 0.9) a.f.express(Math.floor(a.now * 2.5) % 2 ? 'scream' : 'pain').add({ popL: 0.1 + 0.08 * Math.sin(a.now * 23), popR: 0.1 - 0.08 * Math.sin(a.now * 23), browFloat: 0.05, mouthX: 0.3 * Math.sin(a.now * 31) });
        else a.f.express('enlightenment').add({ cranium: -0.3 });
      },
      pop(a) {
        const { s } = a; s.fps = 30; s.stiffness = 1; s.damping = 0; s.jitter = 0;
        if (a.first) a.p.bump(-15);
        s.take(WEDGED); a.f.express('ooh', 1.3);
        if (a.t > 0.1) { s.take(ROCKET); a.p.puff('legLongL', 2.6); a.p.puff('legLongR', 2.6); a.p.puff('head', 0.6); a.f.express('scream'); }
      },
      fly(a) {
        const { s } = a; s.jitter = 0; s.stiffness = 1; s.damping = 0.1;
        if (a.t < 0.3) { s.fps = 24; s.take(ROCKET); a.f.express('scream'); a.p.puff('legLongL', 1.6); a.p.puff('legLongR', 1.6); }
        else {
          // He can fly. He could always fly.
          s.fps = 12; s.take(FLYING); s.turn('hips', 0, 0, Math.sin(a.t * 9) * 10); a.f.express('bliss').add({ bend: 0.1 }); a.p.puff('chest', 1.25);
        }
      },
      fall(a) { a.s.fps = 12; a.s.limp = 1; a.s.jitter = 0; a.f.express(a.t < 0.5 ? 'betrayal' : 'vacant'); },
    },
  };
}

export const vibrator: PersonMaker = npc => castAs(show())(npc);
