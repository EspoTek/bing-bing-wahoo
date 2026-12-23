/**
 * The watcher. An ordinary man in a beige anorak, with a carrier bag, waiting. He is the only one on the island with nothing wrong with him:
 * right size, right number of everything, eyes that agree. He never does anything.
 *
 * Except that every time he is nearer, his arms are a little longer. At the end the bag stands on the ground. Nobody ever sees it happen.
 */
import { wrapAngle } from '../../math.ts';
import { basicTiles, blotches, bodyFrom, boot, faceFrom, faceSmudges, faceUV, hairs, headFrom, pose, shorts, speckle, type FigureSpec, type Painter, type V3, type Weights } from '../../character/kit/index.ts';
import { castAs, type Act } from '../actor.ts';
import { frontOf, trouserLegs } from './three-wardrobe.ts';
import { hairCap, sleeves } from './two-wardrobe.ts';

const SKIN = '#d9b29a', SPOTS = ['#c99a84', '#e6c6b0', '#c4917e'];
const body = bodyFrom({ leg: 0.83, trunk: 0.56, hips: 0.155, belly: 0.165, chest: 0.19, neck: 0.056, depth: 0.74, bum: 0.06, arm: 0.285, girth: 0.92, hand: 1.02 });
const head = headFrom(body, 0.104, 0.146, 0.122, {
  mouthEl: -0.55, jawDrop: 0.1, lipTint: [0.9, 0.68, 0.64], teeth: { top: 12, bottom: 10 },
  lumps: [{ az: 0, el: -1.15, amp: 0.16, sharp: 3 }, { az: 0.8, el: -0.75, amp: 0.07, sharp: 3 }, { az: -0.8, el: -0.75, amp: 0.07, sharp: 3 }, { az: Math.PI, el: 0.2, amp: 0.12, sharp: 1.6 }],
});
const anorak = blotches('#c8b48c', ['#d8c8a4', '#b09c74', '#bca880'], { count: 40, alpha: 0.3, grain: 0.05 });
const slacks = blotches('#5c6068', ['#70747c', '#4a4e58'], { count: 24, alpha: 0.3, grain: 0.07 });

const facePaint: Painter = (ctx, w, h, random) => {
  blotches(SKIN, SPOTS, { count: 50, size: 0.09, alpha: 0.35, grain: 0.05 })(ctx, w, h, random);
  faceSmudges(ctx, w, h, head.mouthEl, [[0.5, 0.0, 0.055, '#8a5a68', 0.6], [0.75, -0.25, 0.09, '#d08874', 0.4]]);
  for (let i = 0; i < 700; i++) { const az = (random() - 0.5) * 2.6, el = -0.3 - random() * 0.8, [u, v] = faceUV(head.mouthEl, az, el); ctx.globalAlpha = 0.22; ctx.fillStyle = '#5a5058'; ctx.fillRect(Math.round(u * w), Math.round((1 - v) * h), 1, 1); }
  ctx.globalAlpha = 1;
};

const BAG: V3 = [-(body.shoulder.x + body.arm.upper + body.arm.fore + 0.09), body.shoulder.y, 0];
export const look: FigureSpec = {
  body, head,
  face: { ...faceFrom(head, { eye: 0.0235, eyesApart: 0.4, nose: { length: 0.056, r: 0.019, droop: 0.6, el: -0.08 }, brow: 0.006, ears: 0.6 }), brows: { inner: 0.16, outer: 0.72, el: 0.44, r: 0.006 } },
  tiles: {
    ...basicTiles({ skin: SKIN, spots: SPOTS, hair: '#5e4c3c', strands: ['#7a6650', '#453628', '#8a7860'], iris: '#8fa6ad' }, head.mouthEl),
    face: { w: 128, h: 128, paint: facePaint },
    torso: { w: 32, h: 32, paint: slacks },
    jacket: { w: 128, h: 128, paint: (ctx, w, h, random) => {
      anorak(ctx, w, h, random);
      // Zipped up nearly all the way. The front is the middle.
      ctx.fillStyle = '#7c6c4c'; ctx.fillRect(w * 0.5 - 1.5, h * 0.12, 3, h);
      ctx.fillStyle = '#e8e0c8'; for (let y = h * 0.14; y < h; y += 3) ctx.fillRect(w * 0.5 - 0.5, y, 1, 1);
      ctx.strokeStyle = '#8c7a54'; ctx.lineWidth = 1; for (const u of [0.38, 0.62]) { ctx.beginPath(); ctx.moveTo(w * u, h * 0.62); ctx.lineTo(w * (u + (u < 0.5 ? 0.04 : -0.04)), h * 0.76); ctx.stroke(); }
      ctx.fillStyle = '#a89468'; ctx.fillRect(0, h * 0.86, w, 3);
      ctx.fillStyle = '#9cb4cc'; ctx.beginPath(); ctx.moveTo(w * 0.44, 0); ctx.lineTo(w * 0.5, h * 0.17); ctx.lineTo(w * 0.56, 0); ctx.fill();
    } },
    coat: { w: 48, h: 48, paint: anorak }, slacks: { w: 48, h: 48, paint: (ctx, w, h, random) => { slacks(ctx, w, h, random); ctx.fillStyle = '#3c4048'; ctx.fillRect(w * 0.25, 0, 1, h); ctx.fillRect(w * 0.75, 0, 1, h); } },
    shoe: { w: 32, h: 32, paint: blotches('#5a3a24', ['#7a5236', '#3a2414'], { count: 12, alpha: 0.5 }) }, sole: { w: 16, h: 16, paint: blotches('#2a1c12', ['#40301f'], { count: 6 }) },
    bag: { w: 48, h: 48, paint: (ctx, w, h, random) => {
      blotches('#eef0f2', ['#ffffff', '#cfd6dc', '#dfe6ea'], { count: 20, alpha: 0.5, grain: 0.03 })(ctx, w, h, random);
      ctx.fillStyle = '#3a7cc0'; for (const u of [0.25, 0.75]) { ctx.beginPath(); ctx.arc(w * u, h * 0.55, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#eef0f2'; ctx.fillRect(w * u - 8, h * 0.52, 16, 2); ctx.fillStyle = '#3a7cc0'; }
      hairs(ctx, 0, 0, w, h, 16, 12, '#a8b4bc', random); speckle(ctx, w, h, random, 0.04);
    } },
  },
  // The bag hangs from the fingers of the right hand: straight down once the arm does.
  bones: [{ name: 'bag', parent: 'handR', at: BAG }],
  dress(f) {
    const b = f.builder, waist = body.hips + 0.04;
    shorts(f, { waist: body.hips + 0.05, leg: body.hips - 0.12, tile: 'slacks', flare: 1.18 });
    trouserLegs(f, { hem: 0.055, thigh: 1.2, bottom: 0.92, tile: 'slacks' });
    f.shell([waist - 0.06, waist, body.hips + 0.12, body.hips + 0.34, body.shoulder.y - 0.04, body.shoulder.y + 0.03, body.neck], y => (y > body.shoulder.y + 0.04 ? 0.012 : 0.022) + (y < waist ? 0.012 : 0), { tile: 'jacket', segs: 16 });
    sleeves(f, { to: 1.92, top: 1.32, cuff: 1.35, tile: 'coat' });
    // Collar.
    b.loft([0, 1].map(t => ({ at: [0, body.neck - 0.02 + t * 0.055, 0.004] as V3, a: [0.085 - t * 0.008, 0, 0] as V3, b: [0, 0.012, 0.078] as V3, w: [['neck', 0.4], ['chest', 0.6]] as Weights, v: t })), { tile: 'coat', segs: 12, twoSided: true });
    b.box([0, frontOf(f, body.neck - 0.05, 0.02) - 0.035, 0], [0.004, 0, 0], [0, 0.012, 0], [0, 0, 0.004], [['chest', 1]], 'sole');
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.27, wide: 0.092, high: 0.075, shaft: 0.07, tile: 'shoe', soleTile: 'sole' });
    // A side parting, by his own hand.
    hairCap(f, { line: az => { const a = Math.abs(wrapAngle(az)); return a < 0.95 ? 1.02 - 0.08 * az : a < 1.5 ? 0.42 : a < 1.75 ? 0.05 : -0.32; }, off: 0.016, tile: 'hair', shape: (az, t) => 1 + (Math.sin(az) > 0 ? 0.35 : 0) * (1 - t) });
    // In the bag: something the size of a melon. In hand space "down" is along the arm, away from the shoulder.
    const w: Weights = [['bag', 1]], ring = (x: number, rx: number, rz: number, v: number, tint = 1) => ({ at: [BAG[0] - x, BAG[1], 0] as V3, a: [0, rz, 0] as V3, b: [0, 0, rx] as V3, w, v, tint });
    b.loft([ring(0.0, 0.015, 0.012, 1), ring(0.05, 0.03, 0.014, 0.9), ring(0.11, 0.09, 0.03, 0.75), ring(0.2, 0.125, 0.07, 0.5), ring(0.3, 0.12, 0.09, 0.25, 0.92), ring(0.355, 0.08, 0.07, 0.08, 0.8), ring(0.37, 0.01, 0.01, 0, 0.7)], { tile: 'bag', segs: 9, shape: (a, i) => 1 + 0.07 * Math.sin(a * 5 + i) });
  },
};

const STAND = pose({
  hips: [0, 0, 0], spine: [1, 0, 0], chest: [1, 0, 0], neck: [6, 0, 0], head: [-6, 0, 0],
  armL: [0.14, -1, 0.03], foreL: [0.05, -1, 0.09], handL: [0, 4, 0], fingersL: 0.35, armR: [0.14, -1, 0.02], foreR: [0.05, -1, 0.06], handR: [0, 0, 0], fingersR: 0.85,
  legL: [0.05, -1, 0], shinL: [0.02, -1, -0.01], footL: [0, 9, 0], legR: [0.05, -1, 0], shinR: [0.02, -1, -0.01], footR: [0, 9, 0],
});

function wait(a: Act): void {
  const { s, p } = a;
  s.take(STAND); s.jitter = 0; s.stiffness = 1; s.damping = 0; s.fps = 12;
  p.face.express('seriousness').add({ lidL: -0.1, lidR: -0.1, lowL: -0.12, lowR: -0.12, lidTilt: -0.1, browTilt: -0.2, mouthW: -0.04, bend: 0.08, lip: -0.55, popL: -0.007, popR: -0.007, teethTop: -0.6, teethBot: -0.3 });
}

export const watcher = castAs({
  look,
  states: {
    watch(a) {
      wait(a);
      a.gaze();
      // Only the head. And the arms, but that is between two looks.
      const longer = [1, 1.16, 1.36, 1.62][a.data('near')]!;
      a.p.puff('armLongL', longer); a.p.puff('armLongR', longer);
      // When everybody else has gone mad he does what he does, more: from higher up, with wider eyes.
      if (a.unhinged) { a.p.puff('neckLong', 6); a.p.puff('head', 1.35); a.p.face.add({ eyeL: 0.5, eyeR: 0.5, lidL: 0.4, lidR: 0.4, lowL: 0.3, lowR: 0.3 }); }
    },
    // Even this he does without a word.
    returning(a) { wait(a); },
  },
});
