/** The catalogue model. Slides about on his shop stand in one pose, holds it whatever happens, and smiles at a camera that packed up in 1974. */
import { clamp } from '../../math.ts';
import {
  basicTiles, blotches, bodyFrom, boot, faceFrom, headFrom, JOINTS, onHead, pose, shorts, speckle, tailBones, vest, type FigureSpec, type Painter, type Pose, type PoseData,
} from '../../character/kit/index.ts';
import { castAs, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { allLoose, hoops, strand, strandBones, trouserLegs, type Strand } from './three-wardrobe.ts';

// ---------------------------------------------------------------- what he is made of

const BLUE = '#4fa2ea', DARK = '#2a6cb4', MUSTARD = '#d99a12', PLASTIC = '#f2b993';
const suit = blotches(BLUE, ['#6cb8f6', '#3c8cd6'], { count: 14, alpha: 0.3, grain: 0.03 });
const plastic = blotches(PLASTIC, ['#f8c8a6'], { count: 8, alpha: 0.4, grain: 0.015 });
/** Sleeve with a cuff, a gap of wrist, and the seam where the hand clips on. */
const sleeve: Painter = (ctx, w, h, random) => {
  suit(ctx, w, h, random);
  ctx.fillStyle = '#fff6da'; ctx.fillRect(0, 3, w, 5); ctx.fillStyle = '#7a4a34'; ctx.fillRect(0, 0, w, 2); ctx.fillStyle = PLASTIC; ctx.fillRect(0, 2, w, 1);
  ctx.fillStyle = DARK; ctx.fillRect(0, 8, w, 1);
};

const body = bodyFrom({ leg: 0.93, trunk: 0.68, hips: 0.15, belly: 0.15, chest: 0.27, neck: 0.075, depth: 0.72, bum: 0.05, arm: 0.33, girth: 1, hand: 1.2 });
const head = headFrom(body, 0.14, 0.185, 0.155, {
  mouthEl: -0.52, jawDrop: 0.2, teeth: { top: 12, bottom: 10 }, lipTint: [0.92, 0.6, 0.58],
  lumps: [{ az: 0.62, el: -0.72, amp: 0.3, sharp: 4 }, { az: -0.62, el: -0.72, amp: 0.3, sharp: 4 }, { az: 0.3, el: -0.95, amp: 0.26, sharp: 9 }, { az: -0.3, el: -0.95, amp: 0.26, sharp: 9 }, { az: 0.8, el: -0.05, amp: 0.08, sharp: 5 }, { az: -0.8, el: -0.05, amp: 0.08, sharp: 5 }],
});
const wrist = body.shoulder.x + body.arm.upper + body.arm.fore, armY = body.shoulder.y;
/** The price, still on. */
const tag: Strand = {
  name: 'tag', parent: 'handL', path: [[wrist, armY - 0.05, 0.02], [wrist, armY - 0.15, 0.02], [wrist, armY - 0.25, 0.02]], r: [0.005, 0.005, 0.005],
  chain: { stiffness: [0.02, 0.0], gravity: 0.7, drag: 0.03, wind: 1.4 },
};
const tails = tailBones(body, { top: body.hips + 0.1, bottom: body.hips - 0.2, stiffness: [0.5, 0.5] }), loose = allLoose(strandBones(tag), tails);

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.043, eyesApart: 0.5, nose: { length: 0.075, r: 0.022, droop: 0.15 }, brow: 0.013, ears: 0.55 }),
  tiles: {
    ...basicTiles({ skin: PLASTIC, spots: ['#f6c4a2', '#eeb08a'], hair: '#5a2c12', strands: ['#7a4220', '#3c1c0a'], iris: '#2f8fe0', torso: (ctx, w, h, random) => {
      blotches(MUSTARD, ['#efb12e', '#b87c08'], { count: 20, alpha: 0.35, grain: 0.06 })(ctx, w, h, random);
      ctx.fillStyle = '#a56c06'; for (let y = 0; y < h * 0.16; y += 3) ctx.fillRect(0, y, w, 1); // roll-neck
      ctx.globalAlpha = 0.35; for (let x = 0; x < w; x += 5) ctx.fillRect(x, 0, 1, h); ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffd94a'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.42, 5, 0, 7); ctx.fill(); ctx.fillStyle = '#a07000'; ctx.fillRect(w * 0.5 - 1, h * 0.42 - 2, 2, 4); // medallion
    } }),
    skin: { w: 32, h: 32, paint: plastic }, face: { w: 96, h: 96, paint: (ctx, w, h, random) => { plastic(ctx, w, h, random); for (const x of [0.27, 0.73]) { const g = ctx.createRadialGradient(w * x, h * 0.56, 0, w * x, h * 0.56, w * 0.09); g.addColorStop(0, '#ff7a6a'); g.addColorStop(1, 'transparent'); ctx.globalAlpha = 0.6; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); } ctx.globalAlpha = 1; } },
    nose: { w: 16, h: 16, paint: plastic }, lid: { w: 32, h: 32, paint: blotches('#e8a884', ['#8ab4d8'], { count: 6, alpha: 0.4 }) },
    armL: { w: 48, h: 48, paint: sleeve }, armR: { w: 48, h: 48, paint: sleeve },
    jacket: { w: 128, h: 80, paint: (ctx, w, h, random) => {
      suit(ctx, w, h, random);
      ctx.strokeStyle = DARK; ctx.lineWidth = 1; for (const x of [0.25, 0.75]) { ctx.beginPath(); ctx.moveTo(w * x, 0); ctx.lineTo(w * x, h); ctx.stroke(); }
      // Lapels one could land on: the front edges are the ends of the tile.
      for (const s of [1, -1]) { const X = (u: number) => (s > 0 ? u : 1 - u) * w; ctx.fillStyle = '#fdf4d6'; ctx.beginPath(); ctx.moveTo(X(0), 0); ctx.lineTo(X(0.13), 0); ctx.lineTo(X(0.19), h * 0.24); ctx.lineTo(X(0.12), h * 0.27); ctx.lineTo(X(0.14), h * 0.33); ctx.lineTo(X(0), h * 0.68); ctx.fill(); ctx.fillStyle = DARK; ctx.fillRect(X(0.1) - 6, h * 0.76, 13, 3); }
      ctx.fillStyle = '#7a4a1c'; for (const y of [0.72, 0.84]) { ctx.beginPath(); ctx.arc(w * 0.03, h * y, 2.4, 0, 7); ctx.fill(); }
    } },
    trousers: { w: 48, h: 64, paint: (ctx, w, h, random) => { suit(ctx, w, h, random); ctx.fillStyle = DARK; ctx.fillRect(w * 0.24, 0, 1, h); ctx.fillRect(w * 0.76, 0, 1, h); } },
    hairdo: { w: 48, h: 48, paint: (ctx, w, h, random) => { ctx.fillStyle = '#5a2c12'; ctx.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { ctx.globalAlpha = 0.5; ctx.fillStyle = random() < 0.5 ? '#8a4c24' : '#3c1c0a'; ctx.fillRect(0, random() * h, w, 1); } ctx.globalAlpha = 1; } },
    chrome: { w: 32, h: 16, paint: (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, '#5a6270'], [0.3, '#c8d0da'], [0.45, '#3c4450'], [0.7, '#a8b2be'], [1, '#5a6270']] as const) g.addColorStop(t, c); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); } },
    card: { w: 32, h: 48, paint: (ctx, w, h, random) => { ctx.fillStyle = '#fffbe8'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#e02020'; ctx.fillRect(3, 6, w - 6, 9); ctx.fillStyle = '#111'; for (let x = 4; x < w - 4; x += 1 + Math.floor(random() * 3)) ctx.fillRect(x, 22, 1, 18); speckle(ctx, w, h, random, 0.06); } },
    shoe: { w: 32, h: 32, paint: blotches('#7a4418', ['#a8662c', '#4a260c'], { count: 12, alpha: 0.4 }) },
  },
  bones: loose.bones, chains: loose.chains,
  material: { glow: 0.1, shine: 0.62 },
  dress(f) {
    shorts(f, { waist: body.hips + 0.1, leg: body.hips - 0.2, tile: 'trousers', flare: 1.35 });
    trouserLegs(f, { hem: 0.05, thigh: 1.32, bottom: 2.05, tile: 'trousers' });
    vest(f, { top: body.neck + 0.01, bottom: body.hips - 0.16, hem: body.hips + 0.12, open: 0.2, tile: 'jacket', gap: 0.026 });
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.3, wide: 0.1, high: 0.08, shaft: 0.09, tile: 'shoe', soleTile: 'shoe' });
    // Hair in one piece, removable for cleaning.
    const [, cy, cz] = head.centre, [rx, ry, rz] = head.radii, w = [['head', 1]] as const;
    hoops(f, [0.12, 0.35, 0.6, 0.85, 1.0, 1.1].map(t => { const k = Math.sqrt(Math.max(1.04 - (t * 0.9) ** 2, 0.02)); return { y: cy + t * ry, rx: rx * k * 1.13, rz: rz * k * 1.12, z: cz - 0.045 + 0.055 * t }; }), w, 'hairdo', { segs: 14, cap: 'end', shape: (a, i) => 1 + (i < 5 && Math.abs(a - 1.95) < 0.25 ? -0.1 : 0) });
    f.builder.blob(onHead(head, -0.25, 0.92, 0.012).map((c, i) => (i === 2 ? c + 0.02 : c)) as unknown as [number, number, number], [0.1, 0.04, 0.055], w, { tile: 'hairdo', segs: 9, rings: 5, bulge: x => 1 + 0.35 * x });
    for (const s of [1, -1]) f.builder.box(onHead(head, s * 1.35, -0.12, 0.004), [0.006 * s, 0, 0], [0, 0.05, 0], [0, 0, 0.018], w, 'hairdo');
    // The stand: a rod up the back of one calf, and a plate.
    const x = -body.hip, foot = [['footR', 1]] as const;
    hoops(f, [{ y: -0.028, rx: 0.3 }, { y: -0.01, rx: 0.3 }, { y: 0.004, rx: 0.26 }], foot, 'chrome', { segs: 18, cap: 'both' });
    f.builder.tube([{ at: [x * 0.4, -0.01, -0.14], r: 0.014 }, { at: [x, 0.42, -0.115], r: 0.014 }], [0, 0, 1], foot, { tile: 'chrome', segs: 6 });
    f.builder.box([x, 0.4, -0.08], [0.075, 0, 0], [0, 0.02, 0], [0, 0, 0.045], foot, 'chrome');
    strand(f, tag, 'chrome', { segs: 4 });
    const p = tag.path[2]!;
    f.builder.box([p[0], p[1] - 0.075, p[2]], [0.055, 0, 0], [0, 0.085, 0], [0, 0, 0.004], [['tag1', 1]], 'card');
  },
};

// ---------------------------------------------------------------- the six pages of the catalogue

const TALL: PoseData = { hips: [0, 0, 0], spine: [-2, 0, 0], chest: [-4, 0, 0], neck: [2, 0, 0], head: [-4, 0, 0], fingersL: 0.12, fingersR: 0.12, root: [0, 0.03, 0] };
const POINTING = [0.7, 0, 1, 1] as const;
const POSES: readonly { hold: Pose; pivot?: number; /** Turned over as a whole: axis and degrees. */ over?: readonly [number, number, number, number] }[] = [
  // Hand on hip, the other asking for a drink.
  { hold: pose({ ...TALL, hips: [0, 0, 7], spine: [-2, 0, -5], chest: [-4, 12, -4], neck: [2, 20, 0], head: [-6, 26, 8], armR: [0.95, -0.75, -0.25], foreR: [-0.9, -0.45, 0.35], handR: [0, 40, 0], armL: [0.55, -0.75, 0.4], foreL: [0.75, 0.6, 0.6], handL: [80, 62, 0], legR: [0.04, -1, 0], shinR: [0.02, -1, 0], footR: [0, 4, 0], legL: [0.42, -1, 0.16], shinL: [0.08, -1, -0.05], footL: [0, 34, 0] }) },
  // Striding into the office. Has been for years.
  { hold: pose({ ...TALL, hips: [4, 0, 0], chest: [-2, 0, 0], legR: [0.05, -0.92, 0.42], shinR: [0.03, -1, 0.22], footR: [0, 0, 0], legL: [0.06, -0.86, -0.42], shinL: [0.05, -0.55, -0.9], footL: [55, 6, 0], armL: [0.3, -0.75, 0.75], foreL: [0.05, -0.05, 1], armR: [0.3, -0.85, -0.6], foreR: [0.15, -0.8, 0.1], handL: [0, 0, 0], handR: [0, 0, 0] }) },
  // Land! A hand over the eyes and a finger at the horizon.
  { hold: pose({ ...TALL, hips: [0, -14, 0], chest: [-8, 0, 0], armR: [0.95, 0.42, 0.45], foreR: [-0.75, 0.5, 0.45], handR: [-30, 10, 0], fingersR: 0, armL: [0.4, 0.22, 1], foreL: [0.25, 0.28, 1], handL: [0, 0, 0], fingersL: POINTING, legR: [0.05, -1, 0], shinR: [0.02, -1, 0], footR: [0, 0, 0], legL: [0.2, -0.3, 1], shinL: [0.05, -1, 0.05], footL: [0, 6, 0] }) },
  // On his side, head propped on a hand, one knee up. Nobody asked.
  { hold: pose({ ...TALL, hips: [0, 0, 0], spine: [0, 0, 12], chest: [0, 0, 16], neck: [0, 0, 12], head: [0, 0, 8], armR: [0.55, 1, 0.12], foreR: [-0.62, 0.9, 0.22], handR: [0, -20, 0], armL: [0.35, -1, 0.2], foreL: [0.1, -1, 0.35], legR: [0, -1, 0.05], shinR: [0, -1, 0], footR: [40, 0, 0], legL: [0.55, -0.72, 0.75], shinL: [-0.3, -1, -0.6], footL: [20, 0, 0], plant: false, root: [0, 0, 0] }), pivot: 0, over: [0, 0, 1, 80] },
  // Delighted to meet you, and all's well, at the same time.
  { hold: pose({ ...TALL, hips: [10, 0, 0], spine: [6, 0, 0], armR: [0.3, -0.35, 1], foreR: [0.02, 0.05, 1], handR: [0, 0, 0], fingersR: [-0.6, 0.05, 0.05, 0.05], armL: [0.75, -0.6, 0.35], foreL: [0.35, 0.65, 0.75], handL: [-60, 0, 0], fingersL: [-0.7, 1, 1, 1], legR: [0.1, -1, 0.02], shinR: [0.02, -1, 0], footR: [0, 4, 0], legL: [0.22, -1, -0.3], shinL: [0.06, -1, -0.55], footL: [28, 10, 0] }) },
  // They unpacked this one the wrong way up.
  { hold: pose({ ...TALL, armL: [0.9, -0.2, 0.3], foreL: [0.9, 0.25, 0.3], armR: [0.9, 0.35, 0.2], foreR: [0.55, 1, 0.2], legR: [0.06, -1, 0], shinR: [0.02, -1, 0], footR: [0, 0, 0], legL: [0.75, -0.75, 0.3], shinL: [-0.3, -1, -0.3], footL: [30, 10, 0], plant: false, root: [0, 0, 0] }), pivot: (head.centre[1] + head.radii[1] + 0.03) / 2, over: [1, 0, 0, 180] },
];
const HEAD = JOINTS.indexOf('head'), NECK = JOINTS.indexOf('neck');

function show(): Show {
  let page = 0, struck = false;
  const strike = (a: Act, n: number) => {
    const { s } = a, on = POSES[n];
    if (!on) throw new Error(`slider: no pose ${n}`);
    s.take(on.hold); s.stiffness = 1; s.damping = 0; s.jitter = 0;
    if (on.pivot !== undefined) s.pivot = on.pivot;
    if (on.over) s.spinAbout(...on.over);
    if (n === 3) s.shift.set(0.95, 0.2, 0);
    // The smile was moulded on.
    a.f.express('smug', 0).add({ mouthW: 0.42, upper: 0.08, lower: 0.03, jaw: 0.06, bend: 0.42, square: 0.35, teethTop: 1.4, teethBot: 0, clench: 1, skew: -0.05, eyeR: -0.06, lidL: 0.22, lidR: 0.12, lowL: -0.02, lowR: 0.03, browL: 0.012, browArch: 0.55, pupilL: -0.15, pupilR: -0.15, gazeLX: -0.12, gazeRX: 0.08, gazeRY: -0.06, googly: -0.45, cheekL: 0.05, cheekR: 0.05 });
  };
  /** Only the head turns, however far that is. */
  const headAlone = (a: Act) => {
    if (Math.abs(a.data('look')) < 0.05) return;
    a.s.q[HEAD]!.identity(); a.s.q[NECK]!.identity();
    a.gaze(1, 175);
  };
  /** The plate finds every stone. */
  const rattle = (a: Act) => { a.s.fps = 5; if (a.at.floorY > a.at.y - 0.2 && a.speed > 0.5) { a.s.spinAbout(0, 0, 1, (Math.random() - 0.5) * 5); a.s.spinAbout(1, 0, 0, (Math.random() - 0.5) * 4); } };
  return {
    look,
    frame(a) {
      // After a turn he rocks on the plate like a coin.
      a.p.twist = a.npc.state === 'snap' ? 0.75 * Math.exp(-a.t * 13) * Math.cos(a.t * 46) : 0;
    },
    onEvent(a, e) { if (e.what === 'shove') { struck = true; a.p.bump(6); a.p.inflate('chest', 2.6, 0.2); a.p.cue(); } },
    states: {
      slide(a) { page = a.data('pose'); if (a.unhinged) page = (page + Math.floor(a.now * 2.5)) % POSES.length; strike(a, page); rattle(a); headAlone(a); },
      shove(a) {
        if (a.first) struck = false;
        // First the smile, from closer than is usual. Then all of him at once, like a door.
        strike(a, page); a.s.fps = 24; a.s.pivot = 0;
        a.s.spinAbout(1, 0, 0, struck ? 34 : -10); a.p.puff('head', struck ? 0.8 : 1.5);
        headAlone(a);
      },
      snap(a) {
        a.s.fps = 24;
        // Between two pages there is a third, for one frame.
        strike(a, a.t < 0.06 ? 4 : a.data('pose')); page = a.data('pose');
        a.s.spinAbout(0, 0, 1, 16 * Math.exp(-a.t * 12) * Math.cos(a.t * 46));
        headAlone(a);
      },
      flung(a) { a.tumbling(); strikeFace(a); },
      returning(a) { strike(a, 0); rattle(a); },
    },
  };
}
/** Limp, tumbling, smiling. */
function strikeFace(a: Act): void { a.f.express('smug', 0).add({ mouthW: 0.42, upper: 0.08, jaw: 0.06, bend: 0.42, square: 0.35, teethTop: 1.4, clench: 1, lidL: 0.22, lidR: 0.12, browArch: 0.55, googly: clamp(a.t, 0, 0.5) }); }

export const slider: PersonMaker = npc => castAs(show())(npc);
