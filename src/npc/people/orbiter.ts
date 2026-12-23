/** The captain. In a holding pattern round the castle tower, arms out, tie flying, awaiting clearance. Nothing whatever is wrong. */
import { clamp, DEG } from '../../math.ts';
import { basicTiles, blotches, bodyFrom, boot, faceFrom, faceSmudges, faceUV, hairFringe, hairs, headFrom, moustache, moustacheBones, pose, setEuler, shorts, tailBones, vest, type FigureSpec, type MoustacheShape, type Painter, type PoseData } from '../../character/kit/index.ts';
import { castAs, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { allLoose, epaulettes, frontOf, hoops, strand, strandBones, trouserLegs, type Strand } from './three-wardrobe.ts';

// ---------------------------------------------------------------- what he is made of

const NAVY = '#1f2f6e', GOLD = '#ffc928', RED = '#ff2030';
const cloth = blotches(NAVY, ['#2c418c', '#152150'], { count: 18, alpha: 0.4, grain: 0.04 });
/** Four rings: he has seniority. */
const sleeve: Painter = (ctx, w, h, random) => { cloth(ctx, w, h, random); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, 4); ctx.fillStyle = GOLD; for (let i = 0; i < 4; i++) ctx.fillRect(0, 7 + i * 5, w, 3); };

const body = bodyFrom({ leg: 0.96, trunk: 0.72, hips: 0.165, belly: 0.2, chest: 0.25, neck: 0.075, depth: 0.82, bum: 0.06, arm: 0.64, girth: 1.2, hand: 1.55 });
const head = headFrom(body, 0.15, 0.205, 0.165, {
  mouthEl: -0.55, jawDrop: 0.2, teeth: { top: 12, bottom: 10 }, lipTint: [0.86, 0.55, 0.52],
  lumps: [{ az: 0, el: -1.05, amp: 0.26, sharp: 5 }, { az: 0.9, el: -0.7, amp: 0.14, sharp: 4 }, { az: -0.9, el: -0.7, amp: 0.14, sharp: 4 }, { az: 0.75, el: 0, amp: 0.08, sharp: 5 }, { az: -0.75, el: 0, amp: 0.08, sharp: 5 }],
});
/** The tie gave up on the front of him years ago: from the knot over the left shoulder, and out behind like an advertisement. */
const NECK = body.neck, tie: Strand = {
  name: 'tie', parent: 'chest', path: [[0.01, NECK - 0.03, 0.12], [0.1, NECK + 0.06, 0.02], [0.16, NECK + 0.05, -0.2], [0.19, NECK + 0.08, -0.46], [0.22, NECK + 0.06, -0.72], [0.24, NECK + 0.08, -1.0], [0.245, NECK + 0.08, -1.09]],
  r: [[0.034, 0.02], [0.036, 0.01], [0.05, 0.008], [0.065, 0.007], [0.08, 0.007], [0.1, 0.007], [0.012, 0.005]], chain: { stiffness: [0.9, 0.35], gravity: 0.05, drag: 0.06, wind: 0.4 },
};
const STACHE: MoustacheShape = { path: [{ out: 0.008, down: 0, back: 0, r: 0.016 }, { out: 0.05, down: 0.006, back: 0.008, r: 0.022 }, { out: 0.095, down: 0.0, back: 0.03, r: 0.012 }, { out: 0.12, down: -0.03, back: 0.045, r: 0.004 }] };
const whiskers = moustacheBones(head, -0.04, STACHE), tails = tailBones(body, { top: body.hips + 0.06, bottom: body.hips - 0.3, stiffness: [0.1, 0.1] }), loose = allLoose(strandBones(tie), whiskers, tails);

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.045, eyesApart: 0.48, nose: { length: 0.1, r: 0.026, droop: 0.35 }, brow: 0.017, ears: 0.65 }),
  tiles: {
    ...basicTiles({ skin: '#e2a884', spots: ['#c98566', '#f2c4a2', '#d2906e'], hair: '#cfd2da', strands: ['#ffffff', '#8c909c'], iris: '#4a6a8a', torso: (ctx, w, h, random) => {
      blotches('#ffffff', ['#e8ecf8'], { count: 10, alpha: 0.5, grain: 0.03 })(ctx, w, h, random);
    } }),
    face: { w: 112, h: 112, paint: (ctx, w, h, random) => {
      blotches('#e2a884', ['#c98566', '#f2c4a2', '#d2906e'], { count: 50, size: 0.09, alpha: 0.4, grain: 0.05 })(ctx, w, h, random);
      faceSmudges(ctx, w, h, head.mouthEl, [[0.8, -0.15, 0.08, '#c9583e', 0.5], [0.48, 0.02, 0.05, '#8a5a52', 0.55]]);
      // Silver at the temples and all round the back.
      for (const s of [1, -1]) for (let i = 0; i < 26; i++) { const [u, v] = faceUV(head.mouthEl, s * (1.35 + random() * 1.7), 0.45 - random() * 0.6); hairs(ctx, u * w - 3, (1 - v) * h - 3, 6, 6, 7, 6, random() < 0.6 ? '#e4e6ee' : '#8c909c', random); }
    } },
    skin: { w: 32, h: 32, paint: blotches('#ffffff', ['#e4e8f4'], { count: 10, alpha: 0.4, grain: 0.03 }) },
    armL: { w: 48, h: 96, paint: sleeve }, armR: { w: 48, h: 96, paint: sleeve },
    coat: { w: 128, h: 96, paint: (ctx, w, h, random) => {
      cloth(ctx, w, h, random);
      for (const s of [1, -1]) { const X = (u: number) => (s > 0 ? u : 1 - u) * w; ctx.fillStyle = '#2f479c'; ctx.beginPath(); ctx.moveTo(X(0), 0); ctx.lineTo(X(0.11), 0); ctx.lineTo(X(0.13), h * 0.2); ctx.lineTo(X(0), h * 0.5); ctx.fill(); ctx.fillStyle = GOLD; for (const y of [0.5, 0.62, 0.74]) { ctx.beginPath(); ctx.arc(X(0.06), h * y, 2.6, 0, 7); ctx.fill(); } }
      // Wings on the breast. Quite small ones.
      ctx.fillStyle = GOLD; ctx.fillRect(w * 0.15, h * 0.24, 15, 2); ctx.fillRect(w * 0.15 + 3, h * 0.24 + 2, 9, 2); ctx.fillRect(w * 0.15 + 6, h * 0.24 - 2, 3, 7);
      ctx.fillRect(0, h - 3, w, 3);
    } },
    trousers: { w: 48, h: 64, paint: (ctx, w, h, random) => { cloth(ctx, w, h, random); ctx.fillStyle = GOLD; ctx.fillRect(w * 0.0, 0, 2, h); ctx.fillRect(w * 0.5, 0, 2, h); } },
    capTop: { w: 48, h: 32, paint: blotches('#ffffff', ['#dfe4f4'], { count: 10, alpha: 0.5, grain: 0.03 }) },
    capBand: { w: 48, h: 24, paint: (ctx, w, h) => { ctx.fillStyle = '#10183c'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = GOLD; ctx.fillRect(0, h * 0.62, w, 3); } },
    braid: { w: 32, h: 16, paint: (ctx, w, h) => { ctx.fillStyle = GOLD; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#10183c'; for (const x of [0.2, 0.42, 0.64]) ctx.fillRect(w * x, 0, 2, h); } },
    peak: { w: 32, h: 16, paint: (ctx, w, h) => { ctx.fillStyle = '#0a0c18'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = GOLD; ctx.fillRect(0, 0, w, 3); } },
    tie: { w: 24, h: 64, paint: (ctx, w, h, random) => { blotches(RED, ['#ff5a5a', '#c00a20'], { count: 10, alpha: 0.4 })(ctx, w, h, random); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; for (let y = -8; y < h; y += 14) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + 10); ctx.stroke(); } } },
    port: { w: 8, h: 8, paint: (ctx, w, h) => { ctx.fillStyle = '#ff3020'; ctx.fillRect(0, 0, w, h); } }, starboard: { w: 8, h: 8, paint: (ctx, w, h) => { ctx.fillStyle = '#20ff50'; ctx.fillRect(0, 0, w, h); } },
    shoe: { w: 32, h: 32, paint: blotches('#15151c', ['#4a4a5a'], { count: 8, alpha: 0.4 }) },
  },
  bones: loose.bones, chains: loose.chains,
  material: { glow: 0.22, shine: 0.35 },
  dress(f) {
    shorts(f, { waist: body.hips + 0.1, leg: body.hips - 0.2, tile: 'trousers', flare: 1.3 });
    trouserLegs(f, { hem: 0.07, thigh: 1.25, bottom: 1.35, tile: 'trousers' });
    vest(f, { top: body.neck + 0.01, bottom: body.hips - 0.27, hem: body.hips + 0.1, open: 0.2, tile: 'coat', gap: 0.026 });
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.31, wide: 0.11, high: 0.09, shaft: 0.1, tile: 'shoe', soleTile: 'shoe' });
    moustache(f, STACHE);
    hairFringe(f, { el: 0.12, count: 6, long: 0.03 });
    epaulettes(f, 'braid', [0.09, 0.014, 0.055]);
    strand(f, tie, 'tie', { segs: 4, up: [0, 1, 0.02] });
    f.builder.blob([0, NECK - 0.035, frontOf(f, NECK - 0.035, 0.028)], [0.036, 0.042, 0.022], [['chest', 1]], { tile: 'tie', segs: 6, rings: 5 });
    // Cap: band, peak, and a crown like a serving dish.
    const [, cy, cz] = head.centre, [rx, ry, rz] = head.radii, w = [['head', 1]] as const, y = cy + ry * 0.52;
    hoops(f, [{ y, rx: rx * 1.0, rz: rz * 1.0 }, { y: y + 0.075, rx: rx * 1.06, rz: rz * 1.06 }].map(h => ({ ...h, z: cz })), w, 'capBand', { segs: 11 });
    hoops(f, [{ y: y + 0.075, rx: rx * 1.06, rz: rz * 1.06, z: cz }, { y: y + 0.125, rx: rx * 1.62, rz: rz * 1.55, z: cz + 0.01 }, { y: y + 0.15, rx: rx * 1.6, rz: rz * 1.52, z: cz + 0.01 }, { y: y + 0.178, rx: rx * 0.9, rz: rz * 0.9, z: cz + 0.01 }], w, 'capTop', { segs: 11, cap: 'end' });
    f.builder.loft([[0.9, 0.0, 1], [1.35, -0.03, 0.96], [1.5, -0.05, 0.8]].map(([k, down, wide], i) => ({ at: [0, y + 0.012 + down!, cz] as const, a: [rx * wide! * (i === 0 ? 1 : 1.02), 0, 0] as const, b: [0, 0, rz * k!] as const, w, v: 1 - i / 2 })), { tile: 'peak', segs: 9, arc: [0.25, Math.PI - 0.25], twoSided: true });
    f.builder.blob([0, y + 0.07, cz + rz * 1.08], [0.032, 0.034, 0.014], w, { tile: 'gold', segs: 7, rings: 5 });
    for (const s of [1, -1]) f.builder.box([s * 0.05, y + 0.07, cz + rz * 1.05], [0.03, s * 0.006, -0.008 * s], [0, 0.007, 0], [0, 0, 0.006], w, 'gold');
    // Navigation lights: red to port, green to starboard. Regulations.
    const tip = body.shoulder.x + body.arm.upper + body.arm.fore + 0.36 * body.hand;
    for (const [s, side, tile] of [[1, 'L', 'port'], [-1, 'R', 'starboard']] as const) f.builder.blob([s * tip, body.shoulder.y, 0], [0.05, 0.05, 0.05], [[`middle2${side}`, 1]], { tile, segs: 7, rings: 5 });
  },
};

// ---------------------------------------------------------------- what he does

const T: PoseData = {
  spine: [0, 0, 0], chest: [0, 0, 0], neck: [2, 0, 0], head: [-3, 0, 0], armL: [1, 0, 0], foreL: [1, 0, 0], handL: [0, 0, 0], fingersL: 0, armR: [1, 0, 0], foreR: [1, 0, 0], handR: [0, 0, 0], fingersR: 0,
  legL: [0, -1, 0], shinL: [0, -1, 0], footL: [22, 6, 0], legR: [0, -1, 0], shinR: [0, -1, 0], footR: [22, 6, 0], plant: false,
};
const CRUISING = pose(T);
const SHOULDERS = body.shoulder.y;

function show(): Show {
  let blink = 0;
  const steady = (a: Act) => { a.s.stiffness = 1; a.s.damping = 0; a.s.jitter = 0; a.f.express('seriousness').add({ browTilt: 0.1, lidL: 0.06, lidR: 0.06, stache: 6 }); };
  return {
    look,
    frame(a, dt) {
      // The lights flash as lights do: port and starboard together, briefly.
      blink = (blink + dt) % 1.1;
      const k = blink < 0.12 ? 2.1 : 0.9;
      for (const b of ['middle2L', 'middle2R']) a.p.rig.scale[a.p.rig.id(b)]!.setScalar(k);
      // Flap, whatever the wind is doing: a wave that runs out to the end.
      const live = clamp(a.speed / 3, 0.25, 1);
      for (let i = 1; i < 6; i++) { const w = a.now * 17 - i * 1.15; setEuler(a.p.rig.q[a.p.rig.id(`tie${i}`)]!, Math.sin(w) * 13 * live * (0.5 + i * 0.2), Math.sin(w * 0.63 + 1) * 9 * live, Math.cos(w) * 10 * live); }
    },
    states: {
      orbit(a) {
        const { s } = a, roll = a.data('roll') / DEG;
        s.take(CRUISING); steady(a); s.fps = 10; s.pivot = SHOULDERS;
        s.spinAbout(0, 0, 1, Math.round(roll / 3) * 3);
        // Trimming: the outer hand down a notch, the inner one up.
        const trim = clamp(roll, -30, 30) * 0.9 + (Math.floor(a.now * 1.7 + a.phase) % 3 === 0 ? 8 : 0);
        s.turn('handL', trim).turn('handR', -trim);
        a.gaze(0.9, 85);
        // A word to the passengers, now and then. They do not answer.
        const cycle = (a.now + a.phase) % 9;
        if (cycle < 2.2) { a.f.target.jaw += Math.floor(cycle * 7) % 3 === 0 ? 0 : 0.16 + 0.1 * Math.sin(cycle * 31); a.f.target.browL += 0.012; a.f.target.browR += 0.012; }
        if (a.unhinged) { s.spinAbout(0, 0, 1, a.now * 300); a.p.puff('armLongL', 2.2); a.p.puff('armLongR', 2.2); }
      },
    },
  };
}

export const orbiter: PersonMaker = npc => castAs(show())(npc);
