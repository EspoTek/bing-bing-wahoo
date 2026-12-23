/**
 * The gulper. A cook who is mostly mouth. Wants one thing; gets it; regrets it, with great force.
 *
 * The set-piece: jaw to the floor, in head first, the hero's legs kicking out between the lips, slurped in by jerks, one swallow that can be followed
 * all the way down, a belly with somebody in it, and out again with recoil.
 */
import { clamp, lerp, smooth } from '../../math.ts';
import { basicTiles, blotches, bodyFrom, boot, faceFrom, headFrom, pose, setEuler, shorts, speckle, stain, type FigureSpec, type V3, type Weights } from '../../character/kit/index.ts';
import { castAs, overdo, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { hoops } from './three-wardrobe.ts';
import { sleeves } from './two-wardrobe.ts';

const SKIN = '#d987a0', SPOTS = ['#b8607e', '#f0b0bc', '#a8567c', '#e89a9c'];
const body = bodyFrom({ leg: 0.36, trunk: 0.44, hips: 0.36, belly: 0.46, chest: 0.4, neck: 0.31, depth: 0.95, bum: 0.3, arm: 0.33, girth: 2, hand: 2 });
const head = headFrom(body, 0.72, 0.56, 0.6, {
  mouthEl: -0.34, jawDrop: 0.82, lipTint: [1, 0.36, 0.42], teeth: { top: 15, bottom: 13, gold: [4], missing: [9] },
  lumps: [{ az: 0.95, el: -0.5, amp: 0.2, sharp: 2 }, { az: -0.95, el: -0.5, amp: 0.23, sharp: 2 }, { az: 0.42, el: 0.75, amp: 0.13, sharp: 6 }, { az: -0.42, el: 0.75, amp: 0.13, sharp: 6 }, { az: 0, el: -1.2, amp: 0.12, sharp: 2.4 }, { az: 0, el: 1.45, amp: -0.12, sharp: 2 }],
});
const linen = blotches('#f0ece0', ['#ffffff', '#d8d0bc', '#e4dcc8'], { count: 30, alpha: 0.35, grain: 0.05 });
const LIP: V3 = [0, head.centre[1] + Math.sin(head.mouthEl) * head.radii[1], head.centre[2] + Math.cos(head.mouthEl) * head.radii[2]];
const GUT: V3 = [0, 0.5, 0.06];
const HERO_SKIN = blotches('#e59a72', ['#d9704f', '#f3bd92'], { count: 20, alpha: 0.35 });

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.125, eyesApart: 0.4, nose: { length: 0.09, r: 0.05, droop: -0.2, el: 0.16 }, brow: 0.034, ears: 1.5 }),
  tiles: {
    ...basicTiles({ skin: SKIN, spots: SPOTS, hair: '#5a2c1c', strands: ['#8a4a2c', '#2c140c'], iris: '#d8b020', furry: 40, torso: (ctx, w, h, random) => {
      linen(ctx, w, h, random);
      ctx.fillStyle = '#a89c80'; ctx.fillRect(w * 0.5 - 1, 0, 2, h);
      ctx.fillStyle = '#2c2c34'; for (const u of [0.44, 0.56]) for (let v = 0.12; v < 0.8; v += 0.15) { ctx.beginPath(); ctx.arc(w * u, h * v, 2.6, 0, 7); ctx.fill(); }
      for (const [u, v, r, c] of [[0.42, 0.3, 10, '#a83220'], [0.6, 0.45, 13, '#8a5a1c'], [0.52, 0.7, 8, '#6c8c20'], [0.3, 0.6, 12, '#a83220'], [0.7, 0.2, 7, '#d8a312']] as const) stain(ctx, w * u, h * v, r, c, random, 0.65);
    } }, head.mouthEl),
    linen: { w: 48, h: 48, paint: linen },
    gut: { w: 128, h: 64, paint: (ctx, w, h, random) => { linen(ctx, w, h, random); ctx.fillStyle = '#4468a8'; ctx.beginPath(); ctx.ellipse(w / 2, h * 0.62, 31, 30, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#e8e4d8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w * 0.27, h * 0.5); ctx.moveTo(w * 0.73, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke(); for (const [x, y, r, c] of [[52, 34, 6, '#a83220'], [74, 46, 8, '#d8a312'], [60, 52, 5, '#f0e0b0'], [84, 24, 5, '#8a5a1c']] as const) stain(ctx, x, y, r, c, random, 0.7); } },
    apron: { w: 64, h: 64, paint: (ctx, w, h, random) => { blotches('#4468a8', ['#5c80c0', '#304c80'], { count: 16, alpha: 0.4 })(ctx, w, h, random); for (const [x, y, r, c] of [[20, 24, 9, '#a83220'], [42, 38, 12, '#d8a312'], [30, 50, 8, '#f0e0b0']] as const) stain(ctx, x, y, r, c, random, 0.7); speckle(ctx, w, h, random, 0.05); } },
    checks: { w: 48, h: 48, paint: (ctx, w, h, random) => { ctx.fillStyle = '#e8e4dc'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#2c2c34'; for (let x = 0; x < w; x += 6) for (let y = 0; y < h; y += 6) if ((x + y) % 12 === 0) ctx.fillRect(x, y, 6, 6); speckle(ctx, w, h, random, 0.12); } },
    clog: { w: 32, h: 32, paint: blotches('#28282c', ['#48484e', '#101014'], { count: 10, alpha: 0.5 }) },
    // What can be seen of his lunch: legs, shorts, boots, one sock.
    preySkin: { w: 32, h: 32, paint: HERO_SKIN }, preyShorts: { w: 32, h: 32, paint: blotches('#0b9f9c', ['#0fbdb4', '#067a80'], { count: 14, alpha: 0.4 }) },
    preyBoot: { w: 32, h: 32, paint: blotches('#b9803f', ['#8a5524', '#d9a260'], { count: 14, alpha: 0.4 }) }, preySock: { w: 16, h: 16, paint: (ctx, w, h) => { ctx.fillStyle = '#f0eee4'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#d02525'; ctx.fillRect(0, 4, w, 3); } },
  },
  bones: [
    { name: 'toque', parent: 'head', at: [0.08, head.centre[1] + head.radii[1] * 0.86, -0.02] },
    { name: 'gut', parent: 'hips', at: GUT },
    { name: 'fistL', parent: 'gut', at: [GUT[0] + 0.24, GUT[1] + 0.05, GUT[2] + 0.2], inherit: true }, { name: 'fistR', parent: 'gut', at: [GUT[0] - 0.24, GUT[1] + 0.05, GUT[2] + 0.2], inherit: true },
    { name: 'prey', parent: 'head', at: [0, LIP[1], LIP[2]] },
    ...(['L', 'R'] as const).flatMap((side, i) => { const x = i ? -0.11 : 0.11; return [{ name: `preyLeg${side}`, parent: 'prey', at: [x, LIP[1], LIP[2] + 0.1] as V3, inherit: true }, { name: `preyShin${side}`, parent: `preyLeg${side}`, at: [x, LIP[1], LIP[2] + 0.3] as V3, inherit: true }, { name: `preyFoot${side}`, parent: `preyShin${side}`, at: [x, LIP[1], LIP[2] + 0.48] as V3, inherit: true }]; }),
  ],
  material: { shine: 0.75, glow: 0.08 },
  dress(f) {
    const b = f.builder;
    shorts(f, { waist: body.hips + 0.07, leg: 0.12, tile: 'checks', flare: 1.25 });
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.4, wide: 0.21, high: 0.14, shaft: 0.12, tile: 'clog', soleTile: 'clog' });
    sleeves(f, { to: 1.5, top: 1.15, cuff: 1.35, tile: 'linen' });
    // What hangs down of the apron.
    b.loft([0.1, 0.24, 0.4].map((y, i) => ({ at: [0, y, 0.03] as V3, a: [0.42 - i * 0.01, 0, 0] as V3, b: [0, 0, 0.47 - i * 0.02] as V3, w: [['hips', 1]] as Weights, v: i / 2 })), { tile: 'apron', arc: [Math.PI * 0.2, Math.PI * 0.8], segs: 9, twoSided: true });
    // Where things end up: no more than a paunch, until there is somebody in it. Two lumps in it that can push.
    b.blob(GUT, [0.45, 0.3, 0.42], [['gut', 1]], { tile: 'gut', segs: 14, rings: 9 });
    for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) b.blob([GUT[0] + s * 0.24, GUT[1] + 0.05, GUT[2] + 0.2], [0.15, 0.14, 0.15], [[`fist${side}`, 1]], { tile: 'apron', segs: 7, rings: 5 });
    // A toque, far too small, on one side.
    const [tx, ty, tz] = [0.08, head.centre[1] + head.radii[1] * 0.86, -0.02], w: Weights = [['toque', 1]];
    hoops(f, [[0, 0.17], [0.03, 0.175], [0.2, 0.165], [0.22, 0.19], [0.29, 0.25], [0.38, 0.235], [0.42, 0.14], [0.425, 0.01]].map(([y, r]) => ({ x: tx, y: ty! + y!, z: tz, rx: r! })), w, 'linen', { segs: 12, shape: (a, i) => (i > 3 ? 1 + 0.09 * Math.sin(a * 6) : 1) });
    // The legs of somebody else.
    const [, py, pz] = LIP;
    b.blob([0, py, pz - 0.06], [0.2, 0.17, 0.19], [['prey', 1]], { tile: 'preyShorts', segs: 9, rings: 6 });
    for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
      const x = s * 0.11, leg: Weights = [[`preyLeg${side}`, 1]], shin: Weights = [[`preyShin${side}`, 1]], both: Weights = [[`preyLeg${side}`, 0.5], [`preyShin${side}`, 0.5]], at = (z: number, r: number, wt: Weights) => ({ at: [x, py, pz + z] as V3, a: [r, 0, 0] as V3, b: [0, r, 0] as V3, w: wt });
      b.loft([at(-0.02, 0.12, [['prey', 1]]), at(0.09, 0.125, leg), at(0.2, 0.12, leg), at(0.205, 0.08, leg)], { tile: 'preyShorts', segs: 8 });
      b.loft([at(0.15, 0.062, leg), at(0.26, 0.055, leg), at(0.3, 0.06, both), at(0.34, 0.052, shin), at(0.5, 0.045, shin)], { tile: 'preySkin', segs: 7 });
      if (s > 0) b.loft([at(0.38, 0.058, shin), at(0.5, 0.054, shin)], { tile: 'preySock', segs: 7 });
      b.blob([x, py + 0.06, pz + 0.52], [0.07, 0.15, 0.062], [[`preyFoot${side}`, 1]], { tile: 'preyBoot', segs: 7, rings: 5 });
    }
  },
};

const STAND = pose({ hips: [-4, 0, 0], spine: [2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], armL: [0.9, -1, 0.1], foreL: [0.35, -1, 0.35], armR: [0.9, -1, 0.1], foreR: [0.35, -1, 0.35], legL: [0.25, -1, 0.05], shinL: [0.05, -1, -0.05], footL: [0, 24, 0], legR: [0.25, -1, 0.05], shinR: [0.05, -1, -0.05], footR: [0, 24, 0] });
const EAGER = pose({ hips: [12, 0, 0], spine: [10, 0, 0], armL: [0.8, -0.35, 0.8], foreL: [-0.6, 0.35, 1], handL: [-40, 20, 0], fingersL: 0.35, armR: [0.8, -0.35, 0.8], foreR: [-0.6, 0.35, 1], handR: [-40, 20, 0], fingersR: 0.35, legL: [0.45, -1, 0.35], shinL: [0.05, -1, -0.5], footL: [0, 30, 0], legR: [0.45, -1, 0.35], shinR: [0.05, -1, -0.5], footR: [0, 30, 0] });
const SUCK = pose({ hips: [16, 0, 0], spine: [6, 0, 0], armL: [1, 0.5, -0.6], foreL: [0.8, 0.8, 0.2], handL: [0, -40, 0], fingersL: -0.2, armR: [1, 0.5, -0.6], foreR: [0.8, 0.8, 0.2], handR: [0, -40, 0], fingersR: -0.2, legL: [0.7, -1, 0.5], shinL: [0.1, -1, -0.7], footL: [0, 40, 0], legR: [0.7, -1, 0.5], shinR: [0.1, -1, -0.7], footR: [0, 40, 0] });
const HOLD = pose({ hips: [-10, 0, 0], spine: [-6, 0, 0], armL: [0.75, -0.75, 0.55], foreL: [-0.75, -0.1, 1], handL: [-30, 20, 0], fingersL: 0.1, armR: [0.75, -0.75, 0.55], foreR: [-0.75, -0.1, 1], handR: [-30, 20, 0], fingersR: 0.1, legL: [0.5, -1, 0.1], shinL: [0.1, -1, -0.1], footL: [0, 40, 0], legR: [0.5, -1, 0.1], shinR: [0.1, -1, -0.1], footR: [0, 40, 0] });
const SPAT = pose({ hips: [30, 0, 0], spine: [16, 0, 0], armL: [0.7, 0.3, -1], foreL: [0.4, 0.2, -1], fingersL: -0.2, armR: [0.7, 0.3, -1], foreR: [0.4, 0.2, -1], fingersR: -0.2, legL: [0.35, -1, -0.6], shinL: [0.1, -1, -0.8], footL: [30, 20, 0], legR: [0.35, -1, 0.6], shinR: [0.1, -1, 0.1], footR: [0, 20, 0] });
const PLEASED = pose({ hips: [-12, 0, 0], spine: [-10, 0, 0], armL: [0.8, -0.8, 0.45], foreL: [-0.9, 0.05, 1], fingersL: 0.1, armR: [0.8, -0.8, 0.45], foreR: [-0.9, -0.25, 1], fingersR: 0.1, legL: [0.4, -1, 0.15], shinL: [0.05, -1, -0.1], footL: [0, 34, 0], legR: [0.4, -1, 0.15], shinR: [0.05, -1, -0.1], footR: [0, 34, 0] });

/** Somebody's legs between the lips. `out`: 1 = in up to the waist, 0 = gone. */
function prey(a: Act, out: number, wild: number): void {
  const { rig } = a.p, id = rig.id('prey'), shown = out > 0.02;
  rig.scale[id]!.setScalar(shown ? 1.6 : 0.01);
  if (!shown) return;
  // Between the lips, wherever they have got to.
  const { upperLip, lowerLip } = a.f.surface, neck = rig.bind[rig.id('head')]!;
  rig.rest[id]!.copy(upperLip).add(lowerLip).multiplyScalar(0.5).sub(neck);
  rig.offset[id]!.set(0, 0.02, lerp(-0.95, 0.12, out));
  setEuler(rig.q[id]!, -30 + Math.sin(a.now * 21) * 7 * wild, Math.sin(a.now * 17) * 14 * wild, Math.sin(a.now * 13) * 12 * wild);
  for (const [i, side] of ['L', 'R'].entries()) {
    const w = a.now * 19 + i * Math.PI;
    setEuler(rig.q[rig.id(`preyLeg${side}`)]!, -8 + Math.sin(w) * 42 * wild, (i ? -1 : 1) * 14, 0);
    setEuler(rig.q[rig.id(`preyShin${side}`)]!, 32 + Math.sin(w + 1.1) * 44 * wild, 0, 0);
    setEuler(rig.q[rig.id(`preyFoot${side}`)]!, Math.sin(w * 1.3) * 26, 0, 0);
  }
}
const GONE = 0;

/** How big the gut is (1 = a paunch), and how hard it is being hit from inside, -1..1 for right and left. */
function gut(a: Act, size: number, punch = 0): void {
  const { rig } = a.p;
  rig.scale[rig.id('gut')]!.set(size, size * 1.06, size);
  // It rests on the floor when it is big, and on it rests everything else.
  rig.offset[rig.id('gut')]!.set(0, Math.max(0, size - 1.3) * 0.12, 0);
  a.p.puff('neckLong', 1 + Math.max(0, size - 1.25) * 9);
  for (const [side, k] of [['L', Math.max(punch, 0)], ['R', Math.max(-punch, 0)]] as const) { rig.scale[rig.id(`fist${side}`)]!.setScalar(0.4 + 0.75 * k); rig.offset[rig.id(`fist${side}`)]!.set((side === 'L' ? 0.16 : -0.16) * k, 0.03 * k, 0.12 * k); }
}

/** Nobody in there. */
function empty(a: Act, size = 1): void { prey(a, GONE, 0); gut(a, size); }

/** In by jerks until `IN`, down by `DOWN`; from then on there is somebody in the belly. Seconds. */
const IN = 0.6, DOWN = 1.0;
function chew(a: Act, still: number): void {
  const { s, p, f, t } = a, fill = a.data('fill');
  s.fps = 15; s.take(HOLD); s.jitter = 1.6; s.stiffness = 0.95;
  if (t < IN) {
    // Head back, legs in the air, down in three jerks.
    const gulp = Math.floor(t / 0.2), out = 1 - clamp((gulp + smooth((t % 0.2) / 0.07)) / 3.6, 0, 1), odd = gulp % 2;
    s.turn('head', -26 - odd * 9, Math.sin(a.now * 9) * 7, Math.sin(a.now * 7) * 8); s.turn('chest', -4);
    s.arm('L', [1, 0.2, 0.3], [0.5, 1, 0.2]).arm('R', [1, 0.2, 0.3], [0.5, 1, 0.2]);
    prey(a, out, 1); gut(a, 1);
    f.express('stuffed').add({ mouthW: 0.36 + 0.06 * odd, upper: 0.2, lower: 0.2, pucker: -0.05, cheekL: -0.45 + 0.4 * odd, cheekR: -0.05 - 0.4 * odd, eyeL: 0.2, popL: 0.03, popR: 0.05 });
    p.puff('head', 1 + 0.06 * odd);
    return;
  }
  prey(a, GONE, 0);
  if (t < DOWN) {
    // It goes down. You can watch it go.
    const k = (t - IN) / (DOWN - IN), at = (from: number, to: number) => smooth((k - from) / 0.14) * (1 - smooth((k - to) / 0.14));
    s.fps = 24; s.stiffness = 1; s.damping = 0.1;
    s.turn('head', lerp(-34, 14, smooth(k * 1.6))); s.turn('chest', lerp(-8, 6, k));
    f.express('stuffed').add({ cheekL: 0.35 * at(-1, 0.22) - 0.7, cheekR: 0.35 * at(-1, 0.22) - 0.7, chin: 1.1 * at(0.18, 0.42), lidL: -0.9, lidR: -0.9, purple: 0.4 });
    p.puff('neck', 1 + 0.8 * at(0.35, 0.62)); p.puff('chest', 1 + 0.8 * at(0.5, 0.8)); gut(a, 1 + 0.75 * smooth((k - 0.7) / 0.25));
    return;
  }
  const size = 1.75 + fill * 0.75;
  if (still > 0.1) {
    // Everything stops. He has had a thought.
    s.jitter = 0; s.stiffness = 1; s.damping = 0; s.fps = 24;
    gut(a, size * (1 + 0.12 * smooth((still - 0.2) / 0.25)));
    f.express('seriousness').add({ cheekL: 0.25 + 0.5 * smooth((still - 0.2) / 0.2), cheekR: 0.25 + 0.5 * smooth((still - 0.2) / 0.2), eyeL: 0.5 * smooth((still - 0.12) / 0.2), eyeR: 0.5 * smooth((still - 0.12) / 0.2), lidL: 0.4, lidR: 0.4, pupilL: -0.5, pupilR: -0.5, green: 0.7 * smooth(still / 0.3), browL: 0.06, browR: 0.06, browTilt: -0.9 });
    p.puff('head', 1 + 0.08 * smooth((still - 0.2) / 0.2));
    return;
  }
  // Somebody is in there, and wants out. More and more so.
  const punch = Math.floor(a.now * (7 + fill * 8)), left = punch % 2 === 0;
  s.fps = 14 + fill * 10; s.jitter = 1 + fill * 5;
  s.turn('hips', 0, 0, left ? 6 : -6); s.turn('spine', 0, (left ? 6 : -6) * (1 + fill), 0);
  s.turn('head', -6 + Math.sin(punch * 2.3) * 8, Math.sin(punch * 1.7) * 14, Math.sin(punch * 3.1) * 8);
  gut(a, size + (left ? 0.08 : -0.03), left ? 1 : -1);
  if (fill < 0.45) f.express('smug').add({ cheekL: left ? 0.3 : 0.1, cheekR: left ? 0.1 : 0.3, jawX: left ? 0.05 : -0.05, tongue: 0.5 });
  else f.express('stuffed', 0.6 + fill * 0.5).add({ eyeL: fill * 0.4, popL: fill * 0.1, popR: fill * 0.13, red: 0.3 * fill, pupilL: -0.2, browL: 0.06, browFloat: fill * 0.08 });
}

function show(): Show {
  /** Seconds that the mouth has been shut and nothing has moved: he is about to. */
  let still = 0;
  return {
  look,
  states: {
    idle(a) {
      const { s, p, f } = a, breath = Math.sin(a.now * 1.9), open = a.data('open');
      s.fps = 8; s.stiffness = 0.6; s.take(STAND); empty(a);
      s.turn('hips', 0, 0, Math.sin(a.now * 0.9) * 4); s.turn('head', breath * 3 - 3, Math.sin(a.now * 0.43 + a.phase) * 26, Math.sin(a.now * 0.7) * 4);
      s.root.y = breath * 0.012; gut(a, 1.05 + breath * 0.07); p.puff('head', 1 + breath * 0.015);
      f.express('vacant').add({ jaw: 0.12 + open * 0.55 + breath * 0.05, mouthW: 0.42, tongue: 0.75 + 0.35 * breath, upper: 0.05, lip: 0.35, eyeL: 0.1, googly: 0.3 });
      // Every now and then: a thought about food, and a lick right round.
      const lick = (a.now * 0.23 + a.phase) % 1;
      if (lick < 0.22) { const w = lick / 0.22 * Math.PI * 2; f.express('hunger', 0.8).add({ mouthX: Math.sin(w) * 0.16, tongue: 0.4 + Math.sin(w * 2) * 0.3, bend: 0.2 }); p.puff('handL', 1.25); s.arm('L', [0.5, -0.6, 0.7], [-0.9, 0.05, 0.9]); }
      a.gaze(0.7, 60);
    },
    notice(a) {
      const { s, p, f, t } = a;
      s.fps = 12; s.take(EAGER); empty(a); a.stare(0.9, 80);
      // A beat of nothing, then the hands start.
      const rub = t > 0.3 ? Math.sin(a.now * 22) * 0.35 : 0;
      s.arm('L', [0.8, -0.35, 0.8], [-0.7, 0.3 + rub, 1], [-40, 20, 0]).arm('R', [0.8, -0.35, 0.8], [-0.7, 0.3 - rub, 1], [-40, 20, 0]);
      s.root.y = Math.abs(Math.sin(a.now * 9)) * 0.05;
      if (t < 0.3) { f.express('seriousness').add({ eyeL: 0.4, eyeR: 0.4, lidL: 0.4, lidR: 0.4 }); p.puff('head', 1.08); } else { f.express('hunger').add({ mouthW: 0.35, jaw: a.data('open') * 0.5, tongue: 0.5 + 0.4 * Math.sin(a.now * 14), sharp: -0.7, teethTop: 0.4 }); }
    },
    inhale(a) {
      const { s, p, f } = a, open = a.data('open'), beat = Math.sin(a.now * 40);
      s.fps = 20; s.take(SUCK); s.jitter = 1 + open * 3; s.stiffness = 0.9; empty(a); a.stare(0.5, 40);
      s.root.y = -0.02; s.turn('chest', -22 * open); s.turn('head', -14 * open);
      f.express('hunger').add({ jaw: 1.1 * open, mouthW: 0.35 * open, upper: 0.32 * open, square: 0.35 * open, bend: -0.45 * open, teethTop: 0.3, sharp: -0.7, tongue: 1.9 * open - 0.4, eyeL: 0.35 * open + 0.06 * beat, eyeR: 0.2 * open - 0.06 * beat, pupilL: -0.9 * open, pupilR: -0.8 * open, browFloat: 0.08 * open, browL: 0.1 * open, browR: 0.1 * open, cheekL: -0.2 * open, cheekR: -0.2 * open, lidL: 0.3, lidR: 0.3 });
      p.puff('head', 1 + 0.16 * open + 0.02 * beat); p.puff('chest', 1 + 0.35 * open); p.puff('handL', 1 + 0.5 * open); p.puff('handR', 1 + 0.5 * open);
    },
    swallow(a) {
      const { s, p, f, t } = a, shut = t > 0.13;
      s.fps = 30; s.take(SUCK); s.stiffness = 1; s.damping = 0;
      s.turn('chest', shut ? -6 : 6); s.turn('head', shut ? -24 : -4);
      f.stiffness = 1;
      if (shut) { f.express('stuffed').add({ mouthW: 0.36, upper: 0.2, lower: 0.2, pucker: -0.05, cheekL: -0.4, cheekR: -0.4, eyeL: 0.3, eyeR: 0.3 }); prey(a, 1, 1.2); gut(a, 1); } else { f.express('hunger').add({ jaw: 1.2, mouthW: 0.45, upper: 0.45, square: 0.4, bend: -0.4, teethTop: 0.4, sharp: -0.7, tongue: 1.2, eyeL: 0.5, eyeR: 0.4, pupilL: -1.1, pupilR: -1 }); empty(a); }
      p.puff('head', shut ? 1.05 : 1.3);
    },
    chew(a) { still = a.t > DOWN && a.data('open') === 0 ? still + a.dt : 0; chew(a, still); },
    spit(a) {
      const { s, p, f, t } = a, k = clamp(t / 0.4, 0, 1);
      s.fps = 30; s.take(SPAT); s.stiffness = 1; s.damping = 0.15; s.jitter = 2; empty(a);
      s.turn('head', lerp(-34, 20, k)); s.turn('chest', lerp(-20, 10, k));
      f.express('scream').add({ jaw: lerp(0.15, -1, smooth((t - 0.2) / 0.2)), mouthW: 0.3, square: 0.3, tongue: 1.4, lidL: -1, lidR: -1, pupilL: 0, red: 0.5, cheekL: -0.15, cheekR: -0.15 });
      p.puff('head', lerp(1.35, 0.9, k)); p.puff('chest', 1.25);
      gut(a, lerp(0.75, 0.9, k)); p.puff('neckLong', lerp(4, 1, k));
    },
    sated(a) {
      const { s, p, f, t } = a, pat = Math.sin(a.now * 11);
      s.fps = 10; s.take(PLEASED); empty(a);
      gut(a, 1.18 + 0.06 * pat);
      s.arm('R', [0.8, -0.8, 0.45], [-0.9, -0.1 + 0.22 * pat, 1], [0, 10, 0]);
      f.express('bliss').add({ mouthW: -0.25, tongue: 0.5 });
      // One burp, from the shoes.
      if (t > 0.75 && t < 1.15) { const k = (t - 0.75) / 0.4; s.fps = 18; s.turn('chest', 14); s.turn('head', 8); f.express('ooh').add({ jaw: 0.35 * Math.sin(k * 9) + 0.2, mouthW: 0.25, cheekL: 0.45 * (1 - k), cheekR: 0.45 * (1 - k), green: 0.4, eyeL: 0.3, eyeR: 0.3 }); p.puff('neck', 1.35); }
      if (t > 1.15) { f.express('smug').add({ tongue: 0.4 }); a.stare(0.8, 60); }
    },
    returning(a) { a.s.take(PLEASED); a.s.jitter = 0; a.s.stiffness = 1; a.s.damping = 0; empty(a); a.f.express('seriousness'); },
    flung(a) { empty(a); a.tumbling(); a.f.add({ tongue: 1.2 }); },
  },
  always: overdo,
  frame(a, dt) {
    // Recoil: back along the ground, and home again at leisure, without taking a step.
    const { nudge } = a.p, wanted = a.npc.state === 'spit' ? -0.35 * smooth(a.t / 0.09) : a.npc.state === 'inhale' ? 0.06 * Math.sin(a.now * 70) : 0;
    nudge.z += (wanted - nudge.z) * (1 - Math.exp(-dt * (a.npc.state === 'sated' ? 2.2 : 40)));
  },
  onEvent(a, e) {
    if (e.what === 'swallow') a.p.bump(-5);
    if (e.what === 'spit') { a.p.bump(7); a.p.shake(1); }
    if (e.what === 'notice') a.p.bump(3);
    if (e.what === 'hurt') a.p.bump(-6);
  },
};
}
export const gulper: PersonMaker = npc => castAs(show())(npc);
