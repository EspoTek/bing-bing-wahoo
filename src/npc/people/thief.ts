/**
 * The thief. Works in a burger bar, or did. Two metres of elbows, a grin that was there before the rest of the face, and no plan at all beyond the star.
 *
 * Points at it. Points at you. Says one word, very close. Takes it. Runs on a wheel of legs, looking back at you the whole way; stops where you cannot get him
 * and laughs for much too long.
 */
import { Vector3 } from 'three';
import { basicTiles, blotches, bodyFrom, boot, faceFrom, faceSmudges, headFrom, pose, setEuler, shorts, sock, speckle, stain, type FigureSpec, type V3, type Weights } from '../../character/kit/index.ts';
import type { EntityView } from '../../contracts.ts';
import { clamp, smooth, turnTo, wrapAngle, yawOf } from '../../math.ts';
import { castAs, overdo, type Act, type Show } from '../actor.ts';
import { HELD_HIGHER } from '../things/stars.ts';
import type { PersonMaker } from '../person.ts';
import { frontOf } from './three-wardrobe.ts';
import { hairCap, sleeves } from './two-wardrobe.ts';

const SKIN = '#e3cb86', SPOTS = ['#c8a860', '#f0dca8', '#b8b060'];
const body = bodyFrom({ leg: 1.02, trunk: 0.5, hips: 0.115, belly: 0.13, chest: 0.15, neck: 0.05, depth: 0.85, bum: 0.08, arm: 0.47, girth: 0.68, hand: 1.7 });
const head = headFrom(body, 0.15, 0.225, 0.17, {
  mouthEl: -0.52, jawDrop: 0.36, lipTint: [0.82, 0.42, 0.4], teeth: { top: 13, bottom: 11, gold: [3, 8] },
  lumps: [{ az: 0, el: -1.0, amp: 0.4, sharp: 3.4 }, { az: 0.85, el: -0.45, amp: 0.16, sharp: 3 }, { az: -0.85, el: -0.45, amp: 0.16, sharp: 3 }, { az: 1.4, el: 0.1, amp: -0.14, sharp: 2 }, { az: -1.4, el: 0.1, amp: -0.14, sharp: 2 }, { az: Math.PI, el: 0.5, amp: 0.15, sharp: 2 }],
});
const HIP = body.hips - 0.03, LONG = HIP - 0.03, SPOKES = 8;

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.062, eyesApart: 0.4, nose: { length: 0.2, r: 0.026, droop: 0.42 }, brow: 0.016, ears: 1.25 }),
  tiles: {
    ...basicTiles({ skin: SKIN, spots: SPOTS, hair: '#3c2c20', strands: ['#201810', '#5c4834'], iris: '#7cb030', torso: (ctx, w, h, random) => {
      // Red and white, up and down; the badge has a face and no name.
      ctx.fillStyle = '#f4efe2'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d8202c'; for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 8, h);
      ctx.fillStyle = '#ffd428'; ctx.fillRect(w * 0.58, h * 0.24, 15, 9); ctx.fillStyle = '#201810'; ctx.fillRect(w * 0.58 + 4, h * 0.24 + 2, 2, 2); ctx.fillRect(w * 0.58 + 9, h * 0.24 + 2, 2, 2); ctx.fillRect(w * 0.58 + 4, h * 0.24 + 6, 7, 1);
      stain(ctx, w * 0.44, h * 0.5, 9, '#d89a10', random, 0.7); stain(ctx, w * 0.55, h * 0.66, 7, '#6a2410', random, 0.6);
      speckle(ctx, w, h, random, 0.08);
    } }, head.mouthEl),
    face: { w: 128, h: 128, paint: (ctx, w, h, random) => { blotches(SKIN, SPOTS, { count: 60, size: 0.08, alpha: 0.4, grain: 0.06 })(ctx, w, h, random); faceSmudges(ctx, w, h, head.mouthEl, [[0.42, 0.08, 0.075, '#6a4a6a', 0.75], [0.8, -0.2, 0.07, '#c86838', 0.45], [0.35, -0.75, 0.05, '#c03028', 0.4]]); } },
    stripes: { w: 48, h: 32, paint: (ctx, w, h, random) => { ctx.fillStyle = '#f4efe2'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#d8202c'; for (let x = 0; x < w; x += 12) ctx.fillRect(x, 0, 6, h); speckle(ctx, w, h, random, 0.08); } },
    trouser: { w: 48, h: 48, paint: blotches('#2a3f7c', ['#3c56a0', '#1a2a58'], { count: 20, alpha: 0.4 }) },
    paper: { w: 64, h: 32, paint: (ctx, w, h, random) => { ctx.fillStyle = '#fbf8ee'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#d8202c'; ctx.fillRect(0, h * 0.62, w, 5); stain(ctx, w * 0.3, h * 0.3, 6, '#d8b860', random, 0.6); speckle(ctx, w, h, random, 0.05); } },
    sock: { w: 16, h: 16, paint: blotches('#f4f0e4', ['#ffffff', '#c8c0a8'], { count: 8 }) },
    shoe: { w: 32, h: 32, paint: blotches('#18181c', ['#3a3a44', '#000000'], { count: 10, alpha: 0.5 }) }, sole: { w: 16, h: 16, paint: blotches('#e8e4d8', ['#b8b0a0'], { count: 6 }) },
  },
  bones: [{ name: 'wheel', parent: 'hips', at: [0, HIP, 0] }, { name: 'paper', parent: 'head', at: [0, head.centre[1] + head.radii[1] * 0.9, 0] }],
  material: { shine: 0.45, glow: 0.14 },
  dress(f) {
    const b = f.builder;
    shorts(f, { waist: body.hips + 0.1, leg: body.hips - 0.18, tile: 'trouser', flare: 1.45 });
    // Trousers from when he was shorter.
    for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
      const at = (y: number, k: number) => ({ at: [s * body.hip, y, 0] as V3, r: body.leg[0] * k });
      b.tube([at(HIP, 1.35), at(0.75, 1.35), at(0.56, 1.2), at(0.46, 1.25), at(0.38, 1.45), at(0.385, 1)], [0, 0, 1], (_x, y) => { const k = clamp((body.knee - y) / 0.1 + 0.5, 0, 1); return [[`leg${side}`, 1 - k], [`shin${side}`, k]]; }, { tile: 'trouser', segs: 7 });
      sock(f, side, 0.24, 'sock');
      boot(f, side, { long: 0.42, wide: 0.13, high: 0.1, shaft: 0.1, tile: 'shoe', soleTile: 'sole' });
    }
    sleeves(f, { to: 0.62, top: 1.45, cuff: 2.1, tile: 'stripes' });
    // Collar and a bow tie, clip-on, clipped on wrong.
    const y = body.neck - 0.01, z = frontOf(f, y, 0.02), n: Weights = [['neck', 0.5], ['chest', 0.5]];
    for (const s of [1, -1]) b.blob([s * 0.052, y + s * 0.014, z], [0.05, 0.035, 0.018], n, { tile: 'trouser', segs: 6, rings: 4, bulge: x => 0.55 + 0.6 * Math.abs(x + s * 0.4) });
    b.blob([0, y, z + 0.006], [0.018, 0.02, 0.018], n, { tile: 'trouser', segs: 5, rings: 4 });
    hairCap(f, { line: az => { const q = Math.abs(wrapAngle(az)); return q < 1 ? 0.75 : q < 1.6 ? 0.3 : -0.35; }, off: 0.014, tile: 'hair', segs: 14 });
    // Paper hat, the boat kind.
    const hy = head.centre[1] + head.radii[1] * 0.74, w: Weights = [['paper', 1]], ring = (t: number, rx: number, rz: number) => ({ at: [0, hy + t, -0.015] as V3, a: [rx, 0, 0] as V3, b: [0, 0, rz] as V3, w, v: 1 - t / 0.16 });
    b.loft([ring(0, 0.115, 0.17), ring(0.07, 0.12, 0.19), ring(0.15, 0.05, 0.215), ring(0.16, 0.02, 0.2)], { tile: 'paper', segs: 10, cap: 'end', twoSided: true });
    // The wheel: what legs look like at that speed. Out of sight until he runs.
    const W: Weights = [['wheel', 1]];
    for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * Math.PI * 2, x = i % 2 ? 0.075 : -0.075, dy = -Math.cos(a), dz = Math.sin(a), at = (d: number): V3 => [x, HIP + dy * d, dz * d];
      const seg = (from: number, to: number, r0: number, r1: number, tile: string) => b.tube([{ at: at(from), r: r0 }, { at: at((from + to) / 2), r: (r0 + r1) / 2 }, { at: at(to), r: r1 }], [1, 0, 0], W, { tile, segs: 5, cap: 'end' });
      seg(0.02, LONG * 0.62, 0.07, 0.075, 'trouser'); seg(LONG * 0.6, LONG * 0.78, 0.035, 0.033, 'skin'); seg(LONG * 0.76, LONG * 0.95, 0.042, 0.042, 'sock');
      const c = at(LONG * 0.97), fx = -dy * 0, fy = Math.sin(a), fz = Math.cos(a);
      b.box([c[0] + fx, c[1] + fy * 0.1, c[2] + fz * 0.1], [0.055, 0, 0], [0, dy * 0.045, dz * 0.045], [0, fy * 0.19, fz * 0.19], W, 'shoe');
    }
  },
};

const SLY = pose({ hips: [6, 0, 0], spine: [26, 0, 0], chest: [22, 0, 0], neck: [-10, 0, 0], head: [-26, 0, 0], armL: [0.25, -0.9, 0.55], foreL: [-0.75, 0.55, 0.9], handL: [-30, 30, 0], fingersL: 0.5, armR: [0.25, -0.9, 0.55], foreR: [-0.75, 0.55, 0.9], handR: [-30, 30, 0], fingersR: 0.5, legL: [0.12, -1, 0.35], shinL: [0.04, -1, -0.45], footL: [0, 28, 0], legR: [0.12, -1, 0.35], shinR: [0.04, -1, -0.45], footR: [0, 28, 0] });
const POINT = pose({ hips: [0, 0, 0], spine: [-10, 0, 0], chest: [-8, 0, 0], armL: [0.7, -0.6, -0.3], foreL: [-0.5, -0.6, 0.4], handL: [0, 60, 0], fingersL: 1, legL: [0.5, -1, 0.1], shinL: [0.1, -1, -0.1], footL: [0, 40, 0], legR: [0.3, -1, 0.5], shinR: [0, -1, -0.1], footR: [0, 6, 0], fingersR: [1, -0.05, 1, 1] });
const SHOUT = pose({ hips: [22, 0, 0], spine: [18, 0, 0], chest: [10, 0, 0], neck: [-14, 0, 0], head: [-24, 0, 0], armL: [0.8, 0.3, -0.8], foreL: [0.6, 0.6, -0.6], fingersL: -0.2, legL: [0.3, -1, -0.5], shinL: [0.05, -1, -0.6], footL: [30, 10, 0], legR: [0.2, -0.8, 0.7], shinR: [0.05, -1, -0.2], footR: [0, 10, 0] });
const RUN = pose({ hips: [18, 0, 0], spine: [8, 0, 0], chest: [4, 0, 0], neck: [-6, 0, 0], head: [-12, 0, 0], legL: [0.05, -1, 0], shinL: [0, -1, 0], legR: [0.05, -1, 0], shinR: [0, -1, 0], plant: false });
const CACKLE = pose({ hips: [-8, 0, 0], spine: [-14, 0, 0], chest: [-10, 0, 0], armR: [0.6, -0.5, 0.6], foreR: [-0.3, 0.1, 1], legL: [0.4, -1, 0.3], shinL: [0.1, -1, -0.5], footL: [0, 30, 0], legR: [0.4, -1, 0.3], shinR: [0.1, -1, -0.5], footR: [0, 30, 0] });
const FLAT = pose({ hips: [0, 0, 0], spine: [4, 0, 0], armL: [1, -0.1, -0.05], foreL: [0.8, 0.4, 0.1], fingersL: 0.3, armR: [1, 0.3, -0.05], foreR: [0.9, 0.6, 0.1], fingersR: 0.3, legL: [0.4, -1, 0.3], shinL: [0.2, -1, -0.2], footL: [0, 40, 0], legR: [0.5, -0.9, 0.9], shinR: [0.2, -1, -0.1], footR: [0, 40, 0], tilt: [-90, 0, 0], shift: [0, 0.16, 0], plant: false });
const SULK = pose({ hips: [-10, 0, 0], spine: [24, 0, 0], chest: [22, 0, 0], neck: [20, 0, 0], head: [18, 0, 0], armL: [0.35, -0.5, 1], foreL: [-0.8, -0.5, 0.5], fingersL: 0.7, armR: [0.35, -0.5, 1], foreR: [-0.8, -0.5, 0.5], fingersR: 0.7, legL: [0.12, 0.5, 1], shinL: [0.05, -1, 0.12], footL: [0, 14, 0], legR: [0.12, 0.5, 1], shinR: [0.05, -1, 0.12], footR: [0, 14, 0], root: [0, -0.88, -0.2], plant: false });

/** Per thief: what they are after. */
function show(): Show {
  const star = new Vector3(), heart = new Vector3();
  let target: EntityView | null = null, turn = 0;
  /** The star he has, or the one he would like. */
  const find = (a: Act): boolean => {
    const { entities } = a.frame.sim;
    let best: EntityView | null = null, near = Infinity;
    for (const e of entities) if (e.kind === 'star' && e.state !== 'collected') {
      const d = e.data.by === a.npc.id ? -1 : Math.hypot(e.pos.x - a.npc.pos.x, e.pos.y - a.npc.pos.y, e.pos.z - a.npc.pos.z);
      if (d < near && d < 2500) { near = d; best = e; }
    }
    target = best;
    if (!best) return false;
    const { pos, prevPos } = best, { alpha } = a.frame;
    star.set((prevPos.x + (pos.x - prevPos.x) * alpha) * 0.01, (prevPos.y + (pos.y - prevPos.y) * alpha) * 0.01, (prevPos.z + (pos.z - prevPos.z) * alpha) * 0.01);
    if (best.state === 'stolen') star.y += HELD_HIGHER;
    return true;
  };
  const has = (a: Act) => find(a) && target!.data.by === a.npc.id;
  /** Hands on either side of it. */
  const carry = (a: Act, sides: readonly ('L' | 'R')[] = ['L', 'R']) => {
    if (!has(a)) return;
    for (const side of sides) { const s = side === 'L' ? 1 : -1, yaw = a.at.yaw; heart.copy(star); heart.x += Math.cos(yaw) * 0.42 * s; heart.z -= Math.sin(yaw) * 0.42 * s; heart.y -= 0.22; a.reach(side, heart, { hand: [0, -30, 0], crook: 0.18 }); a.s.hold(side, 0.1); }
  };
  const wheel = (a: Act, on: boolean) => { const { rig } = a.p; rig.scale[rig.id('wheel')]!.setScalar(on ? 0.74 : 0.01); };
  const legsAway = (a: Act) => { for (const side of ['L', 'R'] as const) { a.p.puff(`leg${side}`, 0.05); a.p.puff(`legLong${side}`, 0.05); a.p.puff(`foot${side}`, 0.05); } };

  return {
    look,
    states: {
      idle(a) {
        const { s, p, f } = a, w = a.now, rub = Math.sin(w * 13) * 0.22, look2 = Math.floor(w * 0.8 + a.phase) % 4;
        wheel(a, false);
        s.fps = 9; s.take(SLY);
        s.arm('L', [0.25, -0.9, 0.55], [-0.75, 0.5 + rub, 0.9], [-30, 30, 0]).arm('R', [0.25, -0.9, 0.55], [-0.75, 0.5 - rub, 0.9], [-30, 30, 0]);
        s.root.y = -0.03 * Math.abs(Math.sin(w * 3.2)); s.turn('hips', 0, 0, Math.sin(w * 1.6) * 5);
        // Eyes on the star; then a look round, whether anyone has seen the eyes on the star.
        if (look2 < 2 && find(a)) { p.lookAt = star; s.headTurn = 0.9; s.neckLimit = 110; f.express('hunger').add({ mouthW: 0.35, sharp: -0.7, tongue: -0.4 }); }
        else if (look2 === 2) { a.gaze(0.9, 110); f.express('smug').add({ mouthW: 0.4, teethTop: 0.6, upper: 0.08 }); }
        else { s.turn('head', 0, Math.sin(w * 5) > 0 ? 50 : -50, 0); f.express('ooh').add({ eyeL: 0.2, googly: -0.5 }); }
        p.puff('handL', 1.1); p.puff('handR', 1.1);
      },
      notice(a) {
        const { s, p, f, t } = a, seen = find(a), off = (at: Vector3) => Math.abs(turnTo(a.at.yaw, yawOf(at.x - a.at.x, at.z - a.at.z)));
        // His body turns from the star to you and back; the finger goes with it.
        const atHim = !seen || off(a.hero) < off(star);
        wheel(a, false);
        s.fps = 12; s.take(POINT); s.stiffness = 1; s.damping = 0.18; s.jitter = 0.4;
        if (!atHim) { a.reach('R', star, { most: 0.8 + 0.6 * smooth(t / 0.12) }); a.stare(1, 150); f.express('slasher').add({ sharp: -0.8, jaw: 0.02 }); }
        else { a.reach('R', a.hero, { most: 1.5 }); s.turn('chest', 14); a.stare(1, 150); f.express('manic').add({ jaw: -0.2, browL: (Math.floor(t * 9) % 2) * 0.05 }); }
        p.puff('handR', atHim ? 2.3 : 1.8);
      },
      steal(a) {
        const { s, p, f, t } = a;
        wheel(a, false);
        s.fps = 20; s.take(SHOUT); s.stiffness = 1; s.damping = 0.1; a.stare(1, 150);
        if (find(a)) a.reach('R', star, { hand: [0, -20, 0] });
        if (target?.data.by === a.npc.id && t > 0.25) carry(a);
        // One word.
        const k = clamp(t / 0.06, 0, 1) * clamp(1 - (t - 0.35) / 0.3, 0, 1);
        f.express('scream').add({ jaw: 0.25 * k - 0.3 + 0.25 * Math.abs(Math.sin(t * 30)), mouthW: 0.3, tongue: 0.5, sharp: 0 });
        p.puff('head', 1 + 1.1 * k); p.puff('neckLong', 1 + 2.2 * k);
      },
      flee(a) {
        const { s, p, f } = a, w = a.now * 26;
        s.fps = 20; s.take(RUN); s.jitter = 2; s.stiffness = 0.95;
        wheel(a, true); legsAway(a);
        s.root.y = -0.24 + 0.07 * Math.abs(Math.sin(w)); s.turn('spine', 0, 0, Math.sin(w * 0.5) * 7);
        carry(a);
        // Running one way, looking the other.
        a.stare(1, 175);
        f.express('manic').add({ mouthW: 0.15, jaw: 0.12 * Math.sin(w), eyeL: 0.25, tongue: 0.7 });
        // The end of the word he said is still on his face.
        const said = clamp(1 - a.t / 0.4, 0, 1);
        if (said > 0) f.mix('scream', said);
        p.puff('head', 1.12 + 0.05 * Math.sin(w) + 0.9 * said); p.puff('neckLong', 1.35 + said);
      },
      laugh(a) {
        const { s, p, f, t } = a, ha = Math.sin(a.now * 24), loud = 0.45 + 0.55 * smooth(t / 1.2);
        wheel(a, false);
        // In the middle of it: nothing. A look. Then on with it.
        const stop = t > 1.9 && t < 2.45;
        s.fps = stop ? 12 : 16; s.take(CACKLE); a.stare(1, 160);
        if (stop) { s.jitter = 0; s.stiffness = 1; s.damping = 0; f.express('seriousness'); f.snap(); carry(a); return; }
        s.turn('chest', ha * 15 * loud - 12 * loud); s.turn('hips', -ha * 6 * loud); s.turn('head', -24 * loud + ha * 14 * loud, 0, Math.sin(a.now * 5) * 14);
        s.root.y = -0.05 + Math.abs(ha) * 0.07 * loud; p.puff('head', 1.1 + 0.16 * loud * Math.abs(ha)); p.puff('belly', 1.1 + 0.3 * Math.abs(ha));
        carry(a, ['L']);
        // The other hand has things to do: the knee, or you.
        if (Math.floor(t * 1.1) % 2 === 0) s.arm('R', [0.35, -0.85 + ha * 0.12, 0.55], [0, -0.75 + ha * 0.35, 0.75], [0, 10, 0]).hold('R', 0.1);
        else { a.reach('R', a.hero, { most: 1.1 }); s.hold('R', [1, -0.05, 1, 1]); p.puff('handR', 1.7); }
        f.express('manic').add({ jaw: 0.45 * loud * (0.6 + 0.4 * ha), clench: -0.85, bend: 0.1, lidL: -0.75, lidR: -0.8, lowL: -0.7, lowR: -0.6, tongue: 0.6, red: 0.45 * loud });
      },
      caught(a) {
        const { s, f, t } = a;
        wheel(a, false);
        s.fps = 15; s.pivot = 0; s.take(FLAT);
        if (t < 0.5) { s.limp = 0.5; s.stiffness = 0.9; f.express('scream').add({ googly: 0.5 }); } else {
          // One leg has not been told.
          const kick = Math.max(0, Math.sin(a.now * 17)) * (t < 1.4 ? 1 : 0);
          s.leg('L', [0.4, -0.7 - kick * 0.2, 0.3 + kick], [0.2, -1, -0.2 + kick * 0.6], [0, 40, 0]);
          f.express('dead').add({ tongue: 0.4, googly: 0.2 });
        }
      },
      sulk(a) {
        const { s, p, f } = a, sob = Math.max(0, Math.sin(a.now * 2.3)) * Math.abs(Math.sin(a.now * 19));
        wheel(a, false);
        s.fps = 9; s.take(SULK); s.jitter = 0.5; s.turn('chest', -9 * sob); s.turn('head', -7 * sob);
        const peek = Math.sin(a.now * 0.9 + a.phase) > 0.7;
        if (peek) { a.gaze(0.9, 120); s.headTurn = 0.8; }
        f.express('betrayal').add({ lip: 0.7, lower: 0.05 * sob, jaw: 0.1 * sob, chin: 0.15, eyeL: 0.15, eyeR: 0.15 });
        p.puff('head', 1 + 0.05 * sob);
      },
      returning(a) { wheel(a, false); a.s.take(SULK); a.s.root.y = -0.7; a.s.jitter = 0; a.s.stiffness = 1; a.s.damping = 0; a.f.express('seriousness'); },
      flung(a) { wheel(a, false); a.tumbling(); },
    },
    always: overdo,
    frame(a, dt) {
      if (a.npc.state !== 'flee') return;
      // Faster than it could be counted, with a stumble in it.
      turn += dt * (24 + Math.min(Math.abs(a.data('run')), 90) * 0.25) * (Math.sin(a.now * 3) > 0.93 ? 0.2 : 1);
      setEuler(a.p.rig.q[a.p.rig.id('wheel')]!, turn * 57.3, 0, 0);
    },
    onEvent(a, e) {
      if (e.what === 'notice') a.p.bump(5);
      if (e.what === 'steal') { a.p.bump(-4); a.f.talk(0.3); }
      if (e.what === 'hurt') { a.p.bump(-7); a.p.shake(1.2); }
      if (e.what === 'laugh') a.p.bump(3);
    },
  };
}
export const thief: PersonMaker = npc => castAs(show())(npc);
