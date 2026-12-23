/**
 * The belly. Night security, asleep on the job, on his back, blown up like a lilo. There is only so much air in him: press it out of the middle and it
 * goes to the ends.
 */
import { basicTiles, blotches, bodyFrom, boot, faceFrom, hairs, headFrom, pose, speckle, stain, type FigureSpec, type Ring, type V3, type Weights } from '../../character/kit/index.ts';
import { BELLY, TICK, UNIT } from '../../contracts.ts';
import { clamp, lerp, smooth, smoothstep, wrapAngle } from '../../math.ts';
import { castAs, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { epaulettes, hoops } from './three-wardrobe.ts';
import { hairCap, sleeves } from './two-wardrobe.ts';

const SKIN = '#f2b088', SPOTS = ['#e08c68', '#ffd0ac', '#e89a78'];
const body = bodyFrom({ leg: 1.0, trunk: 1.75, hips: 0.4, belly: 0.5, chest: 0.46, neck: 0.17, depth: 0.8, bum: 0.2, arm: 0.4, girth: 1.9, hand: 1.9 });
const head = headFrom(body, 0.3, 0.29, 0.28, {
  mouthEl: -0.48, jawDrop: 0.32, lipTint: [0.88, 0.48, 0.48], teeth: { top: 9, bottom: 8, gold: [5] },
  lumps: [{ az: 0.9, el: -0.55, amp: 0.26, sharp: 2.2 }, { az: -0.9, el: -0.55, amp: 0.26, sharp: 2.2 }, { az: 0, el: -1.2, amp: 0.2, sharp: 2.5 }],
});
/** People land on it: as wide as they can, and just under where their feet stop. */
const R = BELLY.reach * UNIT, HIGH = BELLY.top * UNIT - 0.02, MID = body.belly;
const shirt = blotches('#a8c8e4', ['#c4dcf0', '#88acd0', '#b4d0e8'], { count: 30, alpha: 0.35, grain: 0.05 });
const cloth = blotches('#23283c', ['#343c58', '#161a28'], { count: 24, alpha: 0.4, grain: 0.06 });
/** Height of the ball over the body's middle at (x, along), before anybody lands on it. */
const over = (x: number, y: number): number => HIGH * Math.sqrt(Math.max(1 - (x * x + y * y) / (R * R), 0));

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.085, eyesApart: 0.42, nose: { length: 0.13, r: 0.075, droop: 0.05 }, brow: 0.032, ears: 1.4 }),
  tiles: {
    ...basicTiles({ skin: SKIN, spots: SPOTS, hair: '#8c5a2c', strands: ['#b8803c', '#5c3818'], iris: '#4c7cc0', furry: 40, torso: shirt }, head.mouthEl),
    ball: { w: 192, h: 128, paint: (ctx, w, h, random) => {
      // Up is towards his chin; the middle of the picture is the top of the hill. A shirt, and what it could not hold.
      shirt(ctx, w, h, random);
      ctx.strokeStyle = '#7ca4cc'; ctx.lineWidth = 1; for (let i = 0; i < 26; i++) { const y = h * (0.15 + random() * 0.6), s = i % 2 ? 1 : -1, x = w / 2 + s * w * 0.17; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * 14, y - 3 + random() * 6, x + s * (22 + random() * 20), y + random() * 10 - 5); ctx.stroke(); } ctx.globalAlpha = 1;
      const gap = (v: number) => w * 0.185 * Math.pow(Math.max(Math.sin(clamp((v - 0.2) / 0.72, 0, 1) * Math.PI), 0), 0.6), edge = (s: number) => { for (let i = 0; i <= 30; i++) { const v = s > 0 ? i / 30 : 1 - i / 30; ctx.lineTo(w / 2 + s * (gap(v) + (i % 5 === 0 ? -3 : 0)), v * h); } };
      ctx.fillStyle = '#5c84ac'; ctx.fillRect(w / 2 - 1.5, 0, 3, h);
      ctx.save(); ctx.beginPath(); edge(1); edge(-1); ctx.closePath(); ctx.lineWidth = 5; ctx.strokeStyle = '#dcecf8'; ctx.stroke(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#4c6c90'; ctx.stroke(); ctx.clip();
      blotches(SKIN, SPOTS, { count: 60, size: 0.12, alpha: 0.35, grain: 0.05 })(ctx, w, h, random);
      const rosy = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 34); rosy.addColorStop(0, '#ff7c5c88'); rosy.addColorStop(1, 'transparent'); ctx.fillStyle = rosy; ctx.fillRect(0, 0, w, h);
      hairs(ctx, w * 0.36, h * 0.16, w * 0.28, h * 0.7, 190, 7, '#8c5a2c', random, 0.1);
      hairs(ctx, w * 0.46, h * 0.5, w * 0.08, h * 0.4, 90, 6, '#6c3c1c', random, 0.1);
      // The navel. Nobody has seen the bottom of it.
      const pit = ctx.createRadialGradient(w / 2, h * 0.52, 1, w / 2, h * 0.52, 10); pit.addColorStop(0, '#2c0808'); pit.addColorStop(0.6, '#5c1c14'); pit.addColorStop(1, 'transparent'); ctx.fillStyle = pit; ctx.beginPath(); ctx.ellipse(w / 2, h * 0.52, 11, 8, 0, 0, 7); ctx.fill();
      ctx.restore();
      ctx.save(); ctx.translate(0, h * 0.86); cloth(ctx, w, h * 0.14, random); ctx.restore(); ctx.fillStyle = '#6c4020'; ctx.fillRect(0, h * 0.84, w, 4);
      stain(ctx, w * 0.25, h * 0.4, 7, '#a86820', random, 0.6); stain(ctx, w * 0.74, h * 0.55, 9, '#7c4818', random, 0.5);
    } },
    shirt: { w: 48, h: 48, paint: shirt }, cloth: { w: 48, h: 48, paint: cloth },
    tie: { w: 16, h: 48, paint: (ctx, w, h, random) => { ctx.fillStyle = '#c81c34'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ffd028'; for (let y = 2; y < h; y += 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + 6); ctx.lineTo(w, y + 9); ctx.lineTo(0, y + 3); ctx.fill(); } speckle(ctx, w, h, random, 0.08); } },
    cap: { w: 48, h: 32, paint: (ctx, w, h, random) => { cloth(ctx, w, h, random); ctx.fillStyle = '#f0f0f0'; for (let x = 0; x < w; x += 6) for (let y = 0; y < 2; y++) if ((x / 6 + y) % 2 === 0) ctx.fillRect(x, h - 12 + y * 5, 6, 5); } },
    brass: { w: 16, h: 16, paint: blotches('#f0c040', ['#fff0a0', '#a87010'], { count: 8, alpha: 0.7 }) },
    shoe: { w: 32, h: 32, paint: blotches('#14141a', ['#34343e', '#000000'], { count: 10, alpha: 0.5 }) }, sole: { w: 24, h: 24, paint: (ctx, w, h, random) => { blotches('#6c5038', ['#8c6c4c', '#4c3624'], { count: 8, alpha: 0.5 })(ctx, w, h, random); ctx.fillStyle = '#3c2818'; ctx.fillRect(4, 5, 6, 6); } },
  },
  bones: [{ name: 'ball', parent: 'spine', at: [0, MID, 0] }, { name: 'crown', parent: 'ball', at: [0, MID, 0.68] }],
  material: { shine: 0.3, glow: 0.12 },
  dress(f) {
    const b = f.builder;
    const W = (_x: number, _y: number, z: number): Weights => { const k = smoothstep(0.25, 1.2, z); return [['ball', 1 - k], ['crown', k]]; };
    b.blob([0, MID, 0], [R, R * 1.02, HIGH], W, { tile: 'ball', segs: 20, rings: 14 });
    // The tie went over the top with everything else.
    const down = [1.18, 1.04, 0.84, 0.62, 0.42, 0.26, 0.17], wide = [0.06, 0.06, 0.08, 0.1, 0.115, 0.13, 0.01];
    b.loft(down.map((y, i): Ring => { const x = 0.05 + 0.3 * Math.max(1.15 - y, 0) ** 1.5, n = Math.hypot(x, y, over(x, y)) || 1, z = over(x, y) + 0.028; return { at: [x, MID + y, z], a: [wide[i]!, wide[i]! * 0.3, -x * wide[i]!], b: [(x / n) * 0.018, (y / n) * 0.018, (z / n) * 0.018], w: W(x, y, z), v: 1 - i / 6 }; }), { tile: 'tie', segs: 6, cap: 'both' });
    // Buttons that gave up; the buckle with them.
    for (const [x, y] of [[0.35, 0.58], [-0.49, 0.23], [0.51, -0.14], [-0.42, -0.49]] as const) b.blob([x, MID + y, over(x, y) + 0.01], [0.03, 0.03, 0.018], W(x, y, over(x, y)), { tile: 'brass', segs: 6, rings: 4 });
    const by = -0.93, bz = over(0.16, by);
    b.box([0.16, MID + by, bz + 0.03], [0.1, 0.02, 0.02], [0, 0.055, 0.05], [0, -0.014, 0.018], W(0.16, by, bz), 'brass');
    // The rest of him sticks out all round.
    for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
      const at = (y: number, k: number) => ({ at: [s * body.hip, y, 0] as V3, r: body.leg[0] * k });
      b.tube([at(body.hips, 1.4), at(0.6, 1.35), at(0.4, 1.2), at(0.16, 1.3), at(0.165, 1)], [0, 0, 1], (_x, y) => { const k = clamp((body.knee - y) / 0.1 + 0.5, 0, 1); return [[`leg${side}`, 1 - k], [`shin${side}`, k]]; }, { tile: 'cloth', segs: 8 });
      boot(f, side, { long: 0.46, wide: 0.21, high: 0.16, shaft: 0.14, tile: 'shoe', soleTile: 'sole' });
    }
    sleeves(f, { to: 0.9, top: 1.3, cuff: 1.7, tile: 'shirt' });
    epaulettes(f, 'cloth', [0.11, 0.018, 0.07]);
    hairCap(f, { line: az => { const q = Math.abs(wrapAngle(az)); return q < 1.1 ? 0.9 : q < 1.7 ? 0.3 : -0.3; }, off: 0.014, tile: 'hair', segs: 14 });
    // Peaked cap, mostly on.
    const y = head.centre[1] + 0.15, w: Weights = [['head', 1]], z = head.centre[2] - 0.03;
    hoops(f, [[0, 0.3], [0.06, 0.3], [0.11, 0.39], [0.15, 0.385], [0.19, 0.27], [0.195, 0.01]].map(([dy, r]) => ({ y: y + dy!, rx: r!, rz: r! * 0.97, z: z - dy! * 0.3 })), w, 'cap', { segs: 14 });
    b.loft([0, 1].map((t): Ring => ({ at: [0, y + 0.014 - t * 0.045, z + 0.03 + t * 0.12], a: [0.29 - t * 0.02, 0, 0], b: [0, -0.02, 0.27], w, v: t * 0.3 })), { tile: 'shoe', segs: 10, arc: [0.15, Math.PI - 0.15], twoSided: true });
    b.blob([0, y + 0.09, z + 0.34], [0.05, 0.055, 0.02], w, { tile: 'brass', segs: 6, rings: 4 });
  },
};

const LYING = pose({
  hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [14, 0, 0], head: [16, 0, 0],
  armL: [1, -0.35, -0.25], foreL: [0.9, -0.5, 0.1], handL: [-60, 0, 0], fingersL: 0.35, armR: [1, 0.25, -0.25], foreR: [0.8, 0.75, 0.1], handR: [60, 0, 0], fingersR: 0.35,
  legL: [0.42, -1, -0.05], shinL: [0.35, -1, -0.12], footL: [0, 38, 0], legR: [0.42, -1, -0.05], shinR: [0.35, -1, -0.12], footR: [0, 38, 0],
  tilt: [-90, 0, 0], shift: [0, 0.3, MID], plant: false,
});

function show(): Show {
  /** 1 = pressed flat, 0 = as he was, below 0 = taller than that. On the frame clock: this has to be smooth. */
  let flat = 0;
  /** Awake? He opens one eye for visitors. */
  let awake = 0;
  const swing = (a: Act): number => {
    const { state } = a.npc;
    if (state !== 'squash' && state !== 'wobble') return 0;
    const t = a.t + (state === 'wobble' ? 16 * TICK : 0), force = 0.45 + 0.55 * a.data('force');
    return force * Math.exp(-t * (a.unhinged ? 1.2 : 2.9)) * Math.cos(t * 19);
  };
  const air = (a: Act, out: number) => {
    // What is not in the middle.
    const { p } = a, k = Math.max(out, 0);
    p.puff('head', 1 + 0.9 * k); p.puff('handL', 1 + 1.5 * k); p.puff('handR', 1 + 1.5 * k); p.puff('footL', 1 + 1.1 * k); p.puff('footR', 1 + 1.1 * k);
    p.puff('armL', 1 + 0.8 * k); p.puff('armR', 1 + 0.8 * k); p.puff('legL', 1 + 0.7 * k); p.puff('legR', 1 + 0.7 * k); p.puff('neck', 1 + 0.5 * k);
  };
  const lie = (a: Act) => { a.s.take(LYING); a.s.pivot = 0; };
  const slap = (a: Act): void => {
    const { s, f } = a, k = clamp(flat, -0.5, 1), up = Math.max(k, 0);
    lie(a); s.fps = 20; s.jitter = 2; air(a, up);
    s.arm('L', [1, -0.2 + up * 0.5, up * 0.7 - 0.2], [0.8, 0.1, up * 1.2]).arm('R', [1, 0.3 + up * 0.5, up * 0.7 - 0.2], [0.8, 0.4, up * 1.2]); s.hold('L', -0.2).hold('R', -0.2);
    s.leg('L', [0.5, -1, up * 0.9], [0.4, -1, up * 0.4], [0, 38, 0]).leg('R', [0.5, -1, up * 0.9], [0.4, -1, up * 0.4], [0, 38, 0]);
    if (k > 0.15) f.express('stuffed').add({ cheekL: 0.2 * k, cheekR: 0.2 * k, eyeL: 0.5 * k, eyeR: 0.4 * k, popL: 0.06 * k, popR: 0.09 * k, browFloat: 0.05 }); else f.express('scream').add({ jaw: -0.45, tongue: 0.3, bend: 0.5 });
  };
  return {
    look,
    states: {
      idle(a) {
        const { s, p, f } = a, breath = Math.sin(a.now * 1.5), near = a.heroAway < 8;
        awake += clamp((near ? 1 : 0) - awake, -0.03, 0.2);
        lie(a); s.fps = 9; s.jitter = 0.4;
        p.puff('chest', 1 + 0.05 * breath); p.puff('head', 1 - 0.03 * breath);
        if (awake > 0.5) {
          // One eye. The other one is off duty.
          a.gaze(0.8, 70);
          f.express('smug').add({ lidL: 0.45, lidR: -0.5, lowR: -0.5, mouthW: 0.1 + 0.05 * breath, googly: 0.1, eyeL: 0.2 });
          s.turn('head', 8);
        } else {
          const out = breath < 0 ? Math.abs(Math.sin(a.now * 23)) : 0;
          f.express('asleep').add({ jaw: 0.12 + 0.35 * Math.max(breath, 0) + 0.06 * out, pucker: 0.25 * (breath < 0 ? 1 : 0), cheekL: 0.22 * out, cheekR: 0.22 * out, tongue: 0.4 });
          s.turn('head', -10 * Math.max(breath, 0), 0, 16);
        }
      },
      squash: slap,
      wobble(a) {
        if (a.t < 0.45) { slap(a); return; }
        const { s, f } = a;
        lie(a); s.fps = 14; air(a, Math.abs(flat) * 0.6);
        s.turn('head', Math.sin(a.now * 25) * 5, 0, Math.sin(a.now * 12) * 8);
        f.express('joy').add({ lidL: -0.9, lidR: -0.9, lowL: -0.4, lowR: -0.4, jaw: 0.1 * Math.sin(a.now * 25), red: 0.3 });
      },
      returning(a) { lie(a); a.s.jitter = 0; a.s.stiffness = 1; a.s.damping = 0; a.f.express('seriousness'); },
      flung(a) { a.tumbling(); air(a, 0.25); },
    },
    frame(a) {
      const { rig } = a.p, breath = a.npc.state !== 'idle' ? 0 : a.unhinged ? Math.sin(a.now * 9) * 0.32 : Math.sin(a.now * 1.5) * 0.055;
      flat = swing(a);
      // Down and out, or up and in; the top arrives later than the rest, and has further to go.
      const up = clamp(1 - 0.66 * flat + breath, 0.3, 1.6), out = Math.pow(up, -0.42);
      rig.scale[rig.id('ball')]!.set(out, out, lerp(up, 1, 0.15)); rig.scale[rig.id('crown')]!.set(out, out, up);
      const w = a.now * 19, sway = a.npc.state === 'wobble' ? 0.2 * Math.exp(-a.t * 2) : 0;
      rig.offset[rig.id('crown')]!.set(Math.sin(w) * sway, Math.cos(w * 0.8) * sway, -0.12 * smooth(Math.max(flat, 0)));
    },
    onEvent(a, e) { if (e.what === 'hurt') a.p.shake(1); },
  };
}
export const belly: PersonMaker = npc => castAs(show())(npc);
