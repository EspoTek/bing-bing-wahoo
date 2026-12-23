/**
 * The screamer. Somebody's grandmother, in curlers, cold cream and a quilted dressing gown down to the floor, facing a wall. She has no feet that anyone
 * has seen. The gown never moves: it glides. Only the head does things; and once a visit it does the thing.
 */
import { clamp, lerp, smooth } from '../../math.ts';
import { basicTiles, blotches, bodyFrom, faceFrom, faceSmudges, faceUV, headFrom, onHead, pose, speckle, type FigureSpec, type Ring, type V3, type Weights } from '../../character/kit/index.ts';
import { castAs, type Act } from '../actor.ts';
import { frontOf, hoops } from './three-wardrobe.ts';
import { sleeves } from './two-wardrobe.ts';

const CREAM = '#f0f4ea', SPOTS = ['#ffffff', '#cfe4d8', '#e4d8cc'];
const body = bodyFrom({ leg: 0.52, trunk: 0.5, hips: 0.2, belly: 0.22, chest: 0.19, neck: 0.05, depth: 0.85, bum: 0.1, arm: 0.25, girth: 0.7, hand: 0.95 });
const head = headFrom(body, 0.165, 0.2, 0.175, {
  mouthEl: -0.5, jawDrop: 0.26, lipTint: [0.92, 0.2, 0.34], teeth: { top: 10, bottom: 8, missing: [2, 6] },
  lumps: [{ az: 0, el: -1.15, amp: 0.16, sharp: 4 }, { az: 0.8, el: -0.55, amp: 0.14, sharp: 3 }, { az: -0.8, el: -0.55, amp: 0.14, sharp: 3 }, { az: 0.7, el: -0.05, amp: 0.08, sharp: 6 }, { az: -0.7, el: -0.05, amp: 0.08, sharp: 6 }, { az: 0, el: 1.2, amp: 0.08, sharp: 2 }],
});
const PINK = '#f06c98';
const HEM = 0.02, HEM_R = 0.46;
const quilt = (ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number): void => {
  blotches(PINK, ['#ff94b4', '#d84c7c', '#f88cac'], { count: 26, alpha: 0.35, grain: 0.05 })(ctx, w, h, random);
  // Stitched into diamonds. Lit from above, each of them.
  const n = 16;
  for (let x = -h; x < w + h; x += n) for (const s of [1, -1]) {
    ctx.strokeStyle = '#a82c58'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + s * h, h); ctx.stroke();
    ctx.strokeStyle = '#ffc0d4'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 2); ctx.lineTo(x + s * h, h + 2); ctx.stroke();
  }
};

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.05, eyesApart: 0.48, nose: { length: 0.075, r: 0.024, droop: 0.5 }, brow: 0.0085, ears: 0.9 }),
  tiles: {
    ...basicTiles({ skin: '#e8c4b4', spots: ['#d8a090', '#f4d8c8', '#c89aa8'], hair: '#b8b4c4', strands: ['#e0dce8', '#8c88a0'], iris: '#58a0c8' }, head.mouthEl),
    face: { w: 128, h: 128, paint: (ctx, w, h, random) => {
      blotches(CREAM, SPOTS, { count: 60, size: 0.09, alpha: 0.5, grain: 0.03 })(ctx, w, h, random);
      // Cold cream, put on by feel: it stops short of the eyes, the mouth and the neck.
      faceSmudges(ctx, w, h, head.mouthEl, [[0.48, 0.16, 0.085, '#c8788c', 0.95], [0.5, -0.02, 0.05, '#7c4870', 0.7], [0.25, -0.95, 0.06, '#e8b8a8', 0.7]]);
      ctx.strokeStyle = '#c8d8cc'; ctx.lineWidth = 1; for (let i = 0; i < 26; i++) { const az = (random() - 0.5) * 2.6, el = random() * 1.2 - 0.6; ctx.globalAlpha = 0.6; ctx.beginPath(); for (let k = 0; k < 4; k++) { const [u, v] = faceUV(head.mouthEl, az + k * 0.09, el + Math.sin(k + i) * 0.05); ctx.lineTo(u * w, (1 - v) * h); } ctx.stroke(); }
      ctx.globalAlpha = 1;
    } },
    nose: { w: 32, h: 32, paint: blotches(CREAM, SPOTS, { count: 14, alpha: 0.5 }) }, lid: { w: 32, h: 32, paint: blotches('#c87c94', ['#a85878', '#e0a0b0'], { count: 14, alpha: 0.5 }) },
    torso: { w: 96, h: 96, paint: quilt }, quilt: { w: 128, h: 128, paint: quilt }, sleeve: { w: 48, h: 48, paint: quilt },
    trim: { w: 48, h: 16, paint: blotches('#fff0f4', ['#ffffff', '#f0c8d8'], { count: 14, alpha: 0.6, grain: 0.14 }) },
    curler: { w: 32, h: 32, paint: (ctx, w, h, random) => { ctx.fillStyle = '#58d8b0'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#2c9c80'; for (let x = 0; x < w; x += 4) for (let y = 0; y < h; y += 4) ctx.fillRect(x + (y % 8 ? 2 : 0), y, 1.5, 1.5); speckle(ctx, w, h, random, 0.05); } },
    slipper: { w: 16, h: 16, paint: blotches('#a8e0f0', ['#ffffff', '#78c0dc'], { count: 8, alpha: 0.6 }) },
  },
  bones: [{ name: 'gown', parent: 'hips', at: [0, body.hips, 0] }],
  material: { shine: 0.4, glow: 0.16 },
  dress(f) {
    const b = f.builder;
    // The gown: one bell from the neck to the ground. The lower part belongs to nobody's legs.
    const G: Weights = [['gown', 1]], n = 18, wave = (a: number, i: number) => 1 + (i < 4 ? 0.05 * (4 - i) / 4 * Math.sin(a * 6) : 0);
    const bell = [[HEM, HEM_R], [0.12, 0.43], [0.3, 0.365], [0.48, 0.3], [0.62, 0.262]].map(([y, r], i): Ring => ({ at: [0, y!, 0], a: [r!, 0, 0], b: [0, 0, r! * 0.92], w: i < 4 ? G : [['gown', 0.5], ['hips', 0.25], ['spine', 0.25]], v: (y! - HEM) / 0.6, tint: i === 0 ? 0.7 : 1 }));
    b.loft(bell, { tile: 'quilt', segs: n, twoSided: true, shape: wave });
    f.shell([0.6, 0.7, 0.8, 0.9, body.shoulder.y, body.neck], y => (y > 0.98 ? 0.016 : 0.045), { tile: 'torso', segs: 16 });
    // Fluff at the hem, at the neck, down the front.
    b.loft(Array.from({ length: n + 1 }, (_, i): Ring => { const a = (i / n) * Math.PI * 2, r = HEM_R * (1 + 0.05 * Math.sin(a * 6)), x = Math.cos(a), z = Math.sin(a), fat = 0.045 + 0.012 * (i % 2); return { at: [x * r, 0.045, z * r * 0.92], a: [x * fat, 0, z * fat], b: [0, fat, 0], w: G, v: i / n }; }), { tile: 'trim', segs: 5 });
    b.loft(Array.from({ length: 11 }, (_, i): Ring => { const a = (i / 10) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), fat = 0.032 + 0.01 * (i % 2); return { at: [x * 0.09, body.neck + 0.02 - 0.03 * z, z * 0.085], a: [x * fat, 0, z * fat], b: [0, fat, 0], w: [['chest', 0.6], ['neck', 0.4]], v: i / 10 }; }), { tile: 'trim', segs: 5 });
    b.tube([0.62, 0.75, 0.88, 1].map((y, i) => ({ at: [0.02, y, frontOf(f, y, 0.045)] as V3, r: 0.02 + 0.004 * (i % 2) })), [1, 0, 0], (x, y, z) => f.trunkWeights(x, y, z), { tile: 'trim', segs: 5 });
    b.tube([0.03, 0.2, 0.42, 0.62].map((y, i) => ({ at: [0.02, y, [0.43, 0.375, 0.3, 0.25][i]!] as V3, r: 0.02 + 0.004 * (i % 2) })), [1, 0, 0], G, { tile: 'trim', segs: 5 });
    sleeves(f, { to: 1.9, top: 1.7, cuff: 2.5, tile: 'sleeve' });
    for (const s of [1, -1]) b.blob([s * 0.13, 0.03, HEM_R * 0.92], [0.075, 0.045, 0.11], G, { tile: 'slipper', segs: 7, rings: 4 });
    // Curlers. Three over the top, two rows down each side and the back. Under them, what there is of the hair.
    const H: Weights = [['head', 1]];
    const curl = (az: number, el: number, lean: number) => {
      const p = onHead(head, az, el, 0.028), along: V3 = [Math.cos(az), 0.02, -Math.sin(az)], long = 0.055, r = 0.036;
      const end = (t: number): V3 => [p[0] + along[0] * long * t, p[1] + lean * t * 0.02, p[2] + along[2] * long * t];
      b.tube([{ at: end(-1), r: r * 0.8 }, { at: end(-0.99), r }, { at: end(0.99), r }, { at: end(1), r: r * 0.8 }], [0, 1, 0.01], H, { tile: 'curler', segs: 7, cap: 'both' });
    };
    for (const el of [0.75, 1.12, 1.5]) curl(0, el, 0);
    for (const s of [1, -1]) { curl(s * 0.95, 0.85, s); curl(s * 1.35, 0.42, s); curl(s * 1.9, 0.9, -s); curl(s * 2.0, 0.35, s); }
    for (const el of [1.0, 0.55, 0.1]) curl(Math.PI, el, 0);
    hoops(f, [0.12, 0.4, 0.7, 0.92, 1.01].map(t => { const k = Math.sqrt(Math.max(1 - t * t * 0.96, 0)); return { y: head.centre[1] + t * head.radii[1], rx: head.radii[0] * k * 1.05, rz: head.radii[2] * k * 1.05, z: head.centre[2] - 0.045 * (1 - t) - 0.012 }; }), H, 'hair', { segs: 12 });
  },
};

const STILL = pose({ hips: [0, 0, 0], spine: [6, 0, 0], chest: [8, 0, 0], neck: [6, 0, 0], head: [-6, 0, 0], armL: [0.2, -1, 0.05], foreL: [0.05, -1, 0.12], fingersL: 0.3, armR: [0.2, -1, 0.05], foreR: [0.05, -1, 0.12], fingersR: 0.3, legL: [0, -1, 0], shinL: [0, -1, 0], legR: [0, -1, 0], shinR: [0, -1, 0], plant: false });

/** Sink into the gown by so many metres; the gown itself stays on the floor. */
function sink(a: Act, by: number): void { const { rig } = a.p; a.s.root.y = -by; rig.offset[rig.id('gown')]!.set(0, by, 0); }
function stand(a: Act): void { a.s.take(STILL); a.s.jitter = 0; a.s.stiffness = 1; a.s.damping = 0; sink(a, 0); }

/** How many times its own size the head is, during the scream: at once, and then more. */
const faceSize = (a: Act): number => lerp(1.7, 6, smooth(a.t / 0.1)) + 4.5 * smooth((a.t - 0.1) / 1);

export const screamer = castAs({
  look,
  states: {
    idle(a) {
      const { s, p, f } = a;
      stand(a); s.fps = 10;
      // Forehead, wall. Forehead, wall.
      const beat = (a.now * 0.55 + a.phase) % 1, k = beat < 0.08 ? smooth(beat / 0.08) : 1 - smooth((beat - 0.08) / 0.25);
      s.pivot = 0; s.spinAbout(1, 0, 0, 9 * k); s.turn('neck', 6 * k);
      if (beat > 0.4) s.turn('head', Math.sin(a.now * 21) * 1.5, 0, Math.sin(a.now * 1.3) * 5);
      f.express('vacant').add({ jaw: 0.1 * Math.abs(Math.sin(a.now * 13)), mouthW: -0.12 });
      p.puff('head', 1);
    },
    notice(a) {
      const { s, f } = a, look = Math.abs(a.data('look'));
      stand(a); s.fps = 7;
      // The dressing gown has not been informed.
      a.gaze(1, 180);
      f.express('seriousness').add({ eyeL: 0.25, eyeR: 0.25, lidL: 0.25, lidR: 0.25, pupilL: -0.35, pupilR: -0.35 });
      // Once she has you, and has had you for a bit too long: a smile.
      if (a.t > 1 && look > 0.5) f.add({ mouthW: 0.9 * smooth((a.t - 1) / 0.5), bend: 0.5 * smooth((a.t - 1) / 0.5), upper: 0.06, teethTop: 0.4, clench: 0.8 });
    },
    rush(a) {
      const { s, p, f } = a, mouth = a.data('mouth');
      stand(a); s.fps = 24;
      s.pivot = 0; s.spinAbout(1, 0, 0, -9); s.turn('neck', 34); s.turn('head', -26); a.stare(0.6, 60);
      p.puff('neckLong', 1 + 3.2 * mouth); p.puff('head', 1 + 0.7 * mouth);
      f.express('scream').add({ jaw: -1.25 + 1.1 * mouth, mouthW: -0.35 + 0.4 * mouth, upper: -0.2 + 0.2 * mouth, tongue: -0.5, red: -0.35, pale: 0.3 });
    },
    scream(a) {
      const { s, p, f, t } = a, mouth = a.data('mouth'), big = smooth(t / 0.1), w = a.now * 70, over = a.unhinged ? 1.4 : 1;
      stand(a); s.fps = 30; s.jitter = 2.5;
      // The gown is where it was. All of her is face.
      p.puff('head', faceSize(a) * over); p.puff('neck', 1.8);
      sink(a, 0.42 * big); s.turn('chest', 4); s.turn('neck', 4); s.turn('head', -14 + Math.sin(w) * 2.5, Math.sin(w * 0.63) * 3, Math.sin(w * 0.41) * 5);
      s.arm('L', [1, 0.9, 0.3], [0.6, 1, 0.5]).arm('R', [1, 0.9, 0.3], [0.6, 1, 0.5]); s.hold('L', -0.3).hold('R', -0.3);
      f.stiffness = 1;
      f.express('scream').add({ jaw: -1.2 + 1.15 * mouth + 0.12 * Math.sin(w), mouthW: 0.25 * mouth, upper: 0.12 * mouth, square: 0.1, tongue: 0.7 + 0.5 * Math.sin(w * 0.7), eyeL: -0.15 + 0.15 * Math.sin(w * 0.9), eyeR: 0.1 + 0.15 * Math.cos(w), popL: -0.04, popR: -0.02, browFloat: 0.04, pale: 0.2, red: 0.1 });
    },
    leave(a) {
      const { s, p, f, t } = a;
      stand(a); s.fps = 10; a.gaze(1, 180);
      // As if nothing had been said.
      p.puff('head', 1 + 0.3 * Math.exp(-t * 6));
      f.express('seriousness').add({ mouthW: -0.12, pucker: 0.2, lip: 0.5, lidL: -0.12, lidR: -0.12, browArch: 0.9, browL: 0.012, browR: 0.012 });
    },
    returning(a) { stand(a); a.f.express('seriousness'); },
    flung(a) { sink(a, 0); a.tumbling(); },
  },
  frame(a) {
    const { nudge } = a.p, w = a.now * 90, screams = a.npc.state === 'scream', k = screams ? 0.06 : 0;
    // Back by as much as the face comes forward, so that the hero stands before it and not in it.
    nudge.set(Math.sin(w) * k, Math.sin(w * 1.37) * k, Math.cos(w * 0.83) * k - (screams ? Math.max(0, faceSize(a) * 0.19 - 0.35) : 0));
    // She leans into it by the length of a room.
    const fast = a.npc.state === 'rush' ? clamp(a.speed / 40, 0, 0.7) : 0;
    a.p.smear.set(Math.sin(a.at.yaw), 0, Math.cos(a.at.yaw)).multiplyScalar(fast);
  },
  onEvent(a, e) {
    if (e.what === 'scream') a.p.bump(8);
    if (e.what === 'notice') a.p.bump(-2);
    if (e.what === 'hurt') { a.p.bump(-7); a.p.shake(1); }
  },
});
