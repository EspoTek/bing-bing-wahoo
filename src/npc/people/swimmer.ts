/** The matron. Front crawl through thin air, fifty lengths a day, since before you were born. Stops to look down at people who walk. */
import { TAU } from '../../math.ts';
import { basicTiles, blotches, bodyFrom, faceFrom, faceSmudges, faceUV, headFrom, onHead, pose, type FigureSpec, type Painter, type V3 } from '../../character/kit/index.ts';
import { castAs, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { flipper, headBand, hoops, skirt, torus } from './three-wardrobe.ts';

// ---------------------------------------------------------------- what she is made of

const RED = '#e8203a', SKIN = '#f6c0a6', PETAL = '#ffd21f', RUBBER = '#1fd0c8';
const dots: Painter = (ctx, w, h, random) => {
  blotches(RED, ['#ff4a5a', '#c40e2c'], { count: 18, alpha: 0.3, grain: 0.04 })(ctx, w, h, random);
  ctx.fillStyle = '#fff';
  for (let y = 6, k = 0; y < h + 8; y += 18, k++) for (let x = 6 + (k % 2) * 12.8; x < w + 6; x += 25.6) { ctx.beginPath(); ctx.arc(x, y, 4.6, 0, 7); ctx.fill(); }
};
const skin = blotches(SKIN, ['#ffd6c0', '#e8987e', '#f0a890'], { count: 34, alpha: 0.4, grain: 0.05 });

const plain = bodyFrom({ leg: 0.6, trunk: 0.7, hips: 0.32, belly: 0.31, chest: 0.3, neck: 0.115, depth: 0.95, bum: 0.24, arm: 0.36, girth: 1.65, hand: 1.55 });
const body = {
  ...plain,
  // A bosom like the bow of a ship.
  torso: plain.torso.map(r => { const t = (r.y - plain.hips) / 0.7, k = Math.exp(-(((t - 0.72) / 0.16) ** 2)); return { ...r, rx: r.rx + 0.02 * k, rz: r.rz + 0.085 * k, z: (r.z ?? 0) + 0.085 * k }; }),
};
const head = headFrom(body, 0.235, 0.225, 0.215, {
  mouthEl: -0.5, jawDrop: 0.26, teeth: { top: 11, bottom: 9, gold: [7] }, lipTint: [1, 0.12, 0.2],
  lumps: [{ az: 0.8, el: -0.55, amp: 0.2, sharp: 2.6 }, { az: -0.8, el: -0.55, amp: 0.2, sharp: 2.6 }, { az: 0, el: -0.98, amp: 0.1, sharp: 6 }, { az: 0, el: -1.45, amp: 0.3, sharp: 4 }],
});

export const look: FigureSpec = {
  body, head,
  // Brows low: they have to fit between the goggles and the cap.
  face: { ...faceFrom(head, { eye: 0.056, eyesApart: 0.46, nose: { length: 0.085, r: 0.026, droop: -0.35 }, ears: 0.7 }), brows: { inner: 0.16, outer: 0.78, el: 0.4, r: 0.01 } },
  tiles: {
    ...basicTiles({ skin: SKIN, spots: ['#e8987e', '#ffd6c0', '#f0a890'], hair: '#8a3a20', strands: ['#b45a30', '#5a2410'], iris: '#3a78c8', torso: (ctx, w, h, random) => {
      dots(ctx, w, h, random);
      ctx.fillStyle = SKIN; ctx.fillRect(0, 0, w, h * 0.16); ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.14, w * 0.13, h * 0.14, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, h * 0.14, w * 0.17, h * 0.26, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(w, h * 0.14, w * 0.17, h * 0.26, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.14, w * 0.13, h * 0.14, 0, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = '#e8987e'; ctx.fillRect(w * 0.5, h * 0.17, 1, h * 0.09);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, h * 0.6, w, 5); ctx.fillStyle = '#ffd21f'; ctx.fillRect(w * 0.47, h * 0.59, w * 0.06, 7);
    } }),
    face: { w: 128, h: 128, paint: (ctx, w, h, random) => {
      skin(ctx, w, h, random);
      // Rouge, applied from a distance; blue up to the brows; a beauty spot.
      faceSmudges(ctx, w, h, head.mouthEl, [[0.85, -0.14, 0.085, '#ff2a4a', 0.8], [0.46, 0.36, 0.075, '#3a8af0', 0.8], [0.46, 0.05, 0.05, '#c87a8a', 0.4]]);
      const [u, v] = faceUV(head.mouthEl, 0.42, -0.36); ctx.fillStyle = '#3a1410'; ctx.fillRect(u * w - 1, (1 - v) * h - 1, 3, 3);
    } },
    lid: { w: 32, h: 32, paint: blotches('#3f86ee', ['#6fb0ff', '#2a5ec0'], { count: 10, alpha: 0.4 }) },
    skin: { w: 48, h: 48, paint: skin }, armL: { w: 48, h: 48, paint: skin }, armR: { w: 48, h: 48, paint: skin },
    suit: { w: 96, h: 32, paint: (ctx, w, h, random) => { dots(ctx, w, h, random); ctx.fillStyle = '#fff'; ctx.fillRect(0, h - 5, w, 5); } },
    petalA: { w: 16, h: 32, paint: (ctx, w, h, random) => { blotches(PETAL, ['#fff27a', '#f0a800'], { count: 8, alpha: 0.35, grain: 0.02 })(ctx, w, h, random); ctx.fillStyle = '#e89000'; ctx.fillRect(0, 0, w, 5); } },
    petalB: { w: 16, h: 32, paint: (ctx, w, h, random) => { blotches('#ffffff', ['#ffe8d8'], { count: 6, alpha: 0.4, grain: 0.02 })(ctx, w, h, random); ctx.fillStyle = '#ffb0a0'; ctx.fillRect(0, 0, w, 5); } },
    goggles: { w: 16, h: 16, paint: blotches('#142a5a', ['#2f58b0'], { count: 6, alpha: 0.5 }) },
    flippers: { w: 32, h: 48, paint: (ctx, w, h, random) => { blotches(RUBBER, ['#7af0e4', '#0a9a98'], { count: 12, alpha: 0.4 })(ctx, w, h, random); ctx.fillStyle = '#0a8a88'; for (const x of [0.2, 0.42, 0.62, 0.84]) ctx.fillRect(w * x, 0, 2, h * 0.6); } },
  },
  material: { glow: 0.24, shine: 0.4 },
  dress(f) {
    skirt(f, { waist: body.hips + 0.14, hem: body.hips - 0.17, flare: 0.42, tile: 'suit', wave: 0.02, pleats: 9, segs: 26 });
    for (const side of ['L', 'R'] as const) flipper(f, side, { long: 0.52, wide: 0.34, tile: 'flippers' });
    // The cap: rows of rubber petals, each row over the one below. Seen from in front it is a fried egg. She has not been told.
    const [, cy, cz] = head.centre, [rx, ry, rz] = head.radii, w = [['head', 1]] as const;
    const at = (t: number, off: number) => { const k = Math.sqrt(Math.max(1 - (t * 0.93) ** 2, 0.01)); return { y: cy + t * ry * 1.05, rx: rx * k + off, rz: rz * k + off, z: cz - 0.03 + 0.03 * t, tip: 0.1 * (1 - t) }; };
    hoops(f, [at(0.2, 0.012), at(0.5, 0.02), at(0.8, 0.02), at(1.04, 0)], w, 'petalA', { segs: 14, cap: 'end' });
    for (const [t, n, turn, tile] of [[0.24, 8, 0, 'petalB'], [0.52, 7, 0.4, 'petalA'], [0.8, 5, 0.1, 'petalB']] as const) hoops(f, [{ ...at(t + 0.24, 0.014), v: 1 }, { ...at(t + 0.09, 0.05), v: 0.5 }, { ...at(t, 0.075), v: 0 }], w, tile, { segs: n * 4, twoSided: true, shape: (a, i) => 1 + [0, 0.05, 0.16][i]! * (Math.abs(Math.sin((a + turn) * n * 0.5)) - 0.6) });
    // Goggles grow with the eyes.
    const r = f.spec.face.eyes.r;
    for (const side of ['L', 'R'] as const) { const e = f.rig.bind[f.rig.id(`eye${side}`)]!; torus(f, [e.x, e.y, e.z + r * 0.3], r * 1.2, r * 0.22, [[`eye${side}`, 1]], 'goggles', { segs: 12 }); hoops2(f, [e.x, e.y, e.z], r); }
    const nose = onHead(head, 0, 0.2, 0.03); f.builder.box(nose, [0.03, 0, 0], [0, 0.008, 0], [0, 0, 0.008], w, 'goggles');
    headBand(f, 0.2, 0.035, 0.018, 'goggles');
    // Ear-rings, for the water.
    for (const side of ['L', 'R'] as const) { const e = f.rig.bind[f.rig.id(`ear${side}`)]!; f.builder.blob([e.x * 1.05, e.y - 0.06, e.z], [0.02, 0.026, 0.02], [[`ear${side}`, 1]], { tile: 'eye', segs: 6, rings: 5 }); }
  },
};
/** The cup behind each lens. */
function hoops2(f: Parameters<FigureSpec['dress']>[0], c: V3, r: number): void {
  const side = c[0] > 0 ? 'L' : 'R';
  f.builder.loft([{ z: -0.5, k: 1.02 }, { z: 0.3, k: 1.22 }].map(({ z, k }) => ({ at: [c[0], c[1], c[2] + z * r] as V3, a: [r * k, 0, 0] as V3, b: [0, r * k, 0] as V3, w: [[`eye${side}`, 1]] as const })), { tile: 'goggles', segs: 10 });
}

// ---------------------------------------------------------------- what she does

const PRONE = pose({ hips: [-4, 0, 0], spine: [-6, 0, 0], chest: [-6, 0, 0], neck: [-14, 0, 0], head: [-16, 0, 0], fingersL: 0, fingersR: 0, legL: [0.12, -1, 0], shinL: [0.05, -1, 0], footL: [72, 6, 0], legR: [0.12, -1, 0], shinR: [0.05, -1, 0], footR: [72, 6, 0], tilt: [84, 0, 0], plant: false });
/** Arms folded on the edge of a pool that only she can see. */
const EDGE = pose({ hips: [10, 0, 0], spine: [8, 0, 0], chest: [14, 0, 0], neck: [6, 0, 0], head: [0, 0, 12], armL: [0.75, -0.35, 1], foreL: [-1, 0.06, 0.35], handL: [0, 10, 0], armR: [0.75, -0.2, 1], foreR: [-1, 0.0, 0.25], handR: [0, 10, 0], fingersL: 0.15, fingersR: 0.15, legL: [0.2, -1, -0.25], shinL: [-0.1, -1, -0.5], footL: [60, 0, 0], legR: [0.1, -1, 0.05], shinR: [0.2, -1, -0.35], footR: [60, 0, 0], tilt: [8, 0, 0], plant: false });
/** Carried home, still on her side of the lane. */
const LAID_OUT = pose({ spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], armL: [0.12, -1, 0.05], foreL: [-0.75, 0.55, 0.45], armR: [0.12, -1, 0.05], foreR: [-0.75, 0.5, 0.5], fingersL: 0, fingersR: 0, legL: [0.03, -1, 0], shinL: [0, -1, 0], footL: [10, 0, 0], legR: [0.03, -1, 0], shinR: [0, -1, 0], footR: [10, 0, 0], tilt: [-86, 0, 0], plant: false });

/** One arm of the crawl. `t` 0 = stretched out ahead, 0.25 = straight down, 0.5 = by the hip, 0.75 = coming over the top. */
function crawl(a: Act, side: 'L' | 'R', t: number): void {
  const w = TAU * t, over = Math.max(0, -Math.sin(w));
  const arm: V3 = [0.22 + 0.25 * over, Math.cos(w), Math.sin(w)];
  // On the way back over, the elbow leads.
  const e = w + 0.55 * over, fore: V3 = [0.08, Math.cos(e), Math.sin(e)];
  a.s.arm(side, arm, fore, [0, over > 0.3 ? 35 : 0, 0]);
  a.p.puff(`armLong${side}`, 1.25 + 0.35 * Math.max(0, Math.cos(w)));
  a.p.puff(`hand${side}`, 1.15 + 0.5 * Math.max(0, Math.sin(w)));
}

function pity(a: Act): void {
  a.f.express('seriousness').add({ mouthW: -0.05, bend: -0.3, pucker: 0.12, lip: 0.3, browTilt: -1.15, browL: 0.045, browR: 0.045, lidL: -0.12, lidR: -0.12, lidTilt: -0.45, chin: 0.12, mouthY: -0.02 });
}

function show(): Show {
  return {
    look,
    states: {
      swim(a) {
        const { s } = a, t = a.data('stroke'), roll = Math.sin(TAU * t);
        s.take(PRONE); s.fps = 12; s.stiffness = 1; s.damping = 0; s.jitter = 0; s.pivot = 0.8;
        crawl(a, 'L', t); crawl(a, 'R', t + 0.5);
        s.turn('chest', 0, 24 * roll, 0).turn('hips', 0, -16 * roll, 0);
        for (const side of ['L', 'R'] as const) {
          const k = Math.sin(a.now * TAU * 3.2 + (side === 'R' ? Math.PI : 0));
          s.leg(side, [0.14, -1, 0.42 * k], [0.05, -1, 0.42 * k - 0.28 * Math.max(-k, 0)], [72 - 34 * k, 6, 0]);
        }
        // Breathing: on the right, once a stroke, like a letterbox.
        const breathe = t > 0.12 && t < 0.42;
        if (breathe) { s.turn('neck', 0, -34, 0).turn('head', 12, -58, 0); a.f.express('ooh').add({ mouthW: 0.2, jaw: 0.75, cheekL: -0.05, cheekR: -0.05, lidL: 0.2, lidR: 0.2, pucker: 0.1 }); }
        else a.f.express('stuffed').add({ googly: -0.4, red: -0.2, browTilt: 0.9, browL: -0.03, browR: -0.03, purple: -0.2 });
        if (a.unhinged) { a.p.puff('head', breathe ? 2 : 1); a.p.puff('footL', 2.4); a.p.puff('footR', 2.4); }
      },
      look(a) {
        const { s } = a;
        s.stiffness = 1; s.damping = 0; s.jitter = 0; s.fps = 12; s.pivot = 0.8;
        if (a.t < 0.3) {
          // Mid-stroke, she has seen it. Everything stops but the head.
          s.take(PRONE); crawl(a, 'L', 0.05); crawl(a, 'R', 0.62); a.gaze(1, 120); a.f.express('ooh'); return;
        }
        s.take(EDGE); s.stiffness = a.t < 0.6 ? 0.9 : 1; s.damping = a.t < 0.6 ? 0.25 : 0;
        // The legs keep her up: lazily, and by themselves.
        const k = Math.floor(a.t * 3) % 2 ? 1 : -1;
        s.turn('legL', 9 * k, 0, 0).turn('legR', -9 * k, 0, 0);
        a.gaze(0.95, 110); pity(a);
        // A slow shake of the head. Another. Then the sigh.
        if (a.t > 0.9 && a.t < 2.1) s.turn('head', 0, [15, 15, -15, -15, 11, -11][Math.floor((a.t - 0.9) * 5)]!, 0);
        if (a.t > 0.9) a.f.add({ lidL: -0.14, lidR: -0.14 });
        if (a.t > 2.1) { const out = a.t > 2.42; a.p.puff('chest', out ? 0.86 : 1.35); if (out) a.f.add({ jaw: 0.16, lidL: -1, lidR: -1 }); }
      },
      flung(a) { a.tumbling(); a.f.express('scream').add({ cheekL: 0.2 }); },
      returning(a) { a.s.take(LAID_OUT); a.s.stiffness = 1; a.s.damping = 0; a.s.jitter = 0; a.s.pivot = 0.8; a.f.express('seriousness'); },
    },
  };
}

export const swimmer: PersonMaker = npc => castAs(show())(npc);
