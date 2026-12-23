/**
 * The believer. Backwards up a staircase, for ever: the only tutorial in the game, and nobody may ever say so.
 *
 * Seen from 40 to 80 metres, so everything is big and flat-coloured: a magenta man, a lemon seat that swells with every hop, and a lime flag
 * on a whip. The technique is the hero's to the letter (his own poses are used): crouch, behind first, hop, hop, hop.
 */
import { P } from '../../character/hero/poses.ts';
import { clamp } from '../../math.ts';
import { basicTiles, blotches, bodyFrom, boot, faceFrom, headFrom, pose, setEuler, shorts, speckle, type FaceParams, type FigureSpec, type Painter } from '../../character/kit/index.ts';
import { castAs, type Act, type Show } from '../actor.ts';
import type { PersonMaker } from '../person.ts';
import { allLoose, headBand, hoops, strand, strandBones, type Strand } from './three-wardrobe.ts';

// ---------------------------------------------------------------- what he is made of

const MAGENTA = '#ff1fa0', LEMON = '#fff02a', LIME = '#9dff1e';
const lycra = blotches(MAGENTA, ['#ff58bd', '#d80a86', '#ff3cae'], { count: 26, alpha: 0.35, grain: 0.05 });
/** Lycra with a white stripe down the outside. Limbs: u runs round, v along. */
const limb: Painter = (ctx, w, h, random) => { lycra(ctx, w, h, random); ctx.fillStyle = '#fff'; ctx.fillRect(w * 0.22, 0, w * 0.07, h); };

const body = bodyFrom({ leg: 0.6, trunk: 0.86, hips: 0.4, belly: 0.4, chest: 0.29, neck: 0.13, depth: 0.95, bum: 0.3, arm: 0.36, girth: 1.6, hand: 2.1 });
const head = headFrom(body, 0.35, 0.33, 0.32, {
  mouthEl: -0.4, jawDrop: 0.36, teeth: { top: 8, bottom: 7, missing: [3] }, lipTint: [0.95, 0.42, 0.5],
  lumps: [{ az: 0.8, el: -0.4, amp: 0.2, sharp: 2.4 }, { az: -0.8, el: -0.4, amp: 0.2, sharp: 2.4 }, { az: 0, el: -1.15, amp: 0.16, sharp: 3 }, { az: 1.5, el: 0.5, amp: -0.08, sharp: 2 }, { az: -1.5, el: 0.5, amp: -0.08, sharp: 2 }],
});
const back = body.torso[7]!;
/** A bicycle flag, for safety. */
const flag: Strand = {
  name: 'whip', parent: 'chest', path: [[0.1, body.chest, -back.rz * 0.9], [0.13, body.chest + 0.55, -back.rz - 0.12], [0.15, body.chest + 1.0, -back.rz - 0.18], [0.16, body.chest + 1.65, -back.rz - 0.22]],
  r: [0.02, 0.018, 0.016, 0.014], chain: { stiffness: [0.35, 0.1], gravity: 0.1, drag: 0.03, wind: 0.8 },
};
const loose = strandBones(flag);
const BEACON = head.centre[1] + head.radii[1] + 0.075;

export const look: FigureSpec = {
  body, head,
  face: faceFrom(head, { eye: 0.105, eyesApart: 0.5, nose: { length: 0.11, r: 0.075, droop: 0.05 }, brow: 0.036, ears: 1.3 }),
  tiles: {
    ...basicTiles({ skin: '#ffc49a', spots: ['#ff9d78', '#ffd9b4', '#f58d6e'], hair: '#7a3d10', strands: ['#c06a20', '#5a2a08'], iris: '#1f7bd8', torso: (ctx, w, h, random) => {
      lycra(ctx, w, h, random);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, h * 0.42, w, h * 0.05); ctx.fillStyle = LEMON; ctx.fillRect(0, h * 0.5, w, h * 0.03);
    } }),
    armL: { w: 48, h: 48, paint: limb }, armR: { w: 48, h: 48, paint: limb }, legL: { w: 48, h: 48, paint: limb }, legR: { w: 48, h: 48, paint: limb },
    skin: { w: 32, h: 32, paint: blotches('#ffffff', ['#e8e4f0', '#d8d8e8'], { count: 14, alpha: 0.4 }) }, // gloves
    seat: { w: 96, h: 96, paint: (ctx, w, h, random) => {
      blotches(LEMON, ['#fff88a', '#ffd800'], { count: 16, alpha: 0.4, grain: 0.03 })(ctx, w, h, random);
      // Chevrons, as on the back of anything that may stop suddenly. The middle of either cheek is the seam (u = 0).
      ctx.fillStyle = '#ff2a2a';
      for (const i of [-1, 0.4, 1.8]) for (const s of [0, 1]) {
        const y = i * h * 0.3, x0 = s ? w : 0, x1 = s ? w * 0.6 : w * 0.4;
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y + h * 0.3); ctx.lineTo(x1, y + h * 0.42); ctx.lineTo(x0, y + h * 0.12); ctx.fill();
      }
    } },
    shell: { w: 48, h: 48, paint: (ctx, w, h, random) => { blotches('#fbfbff', ['#ffffff', '#dfe3ee'], { count: 12, alpha: 0.4, grain: 0.03 })(ctx, w, h, random); ctx.fillStyle = MAGENTA; ctx.fillRect(w * 0.42, 0, w * 0.16, h); ctx.fillStyle = '#333'; ctx.fillRect(0, h - 5, w, 5); } },
    beacon: { w: 32, h: 16, paint: (ctx, w, h) => { ctx.fillStyle = '#10346a'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#5ae0ff'; ctx.fillRect(0, 0, w * 0.5, h); ctx.fillStyle = '#fff'; ctx.fillRect(w * 0.12, 0, w * 0.26, h); } },
    flag: { w: 32, h: 32, paint: (ctx, w, h, random) => { ctx.fillStyle = LIME; ctx.fillRect(0, 0, w, h); speckle(ctx, w, h, random, 0.08); } },
    shoe: { w: 48, h: 48, paint: (ctx, w, h, random) => { blotches('#ffffff', ['#dcdcec', '#c8c8dc'], { count: 14, alpha: 0.4 })(ctx, w, h, random); ctx.fillStyle = MAGENTA; ctx.fillRect(0, h * 0.35, w, 5); } },
    sole: { w: 16, h: 16, paint: blotches('#20c8ff', ['#9aeaff'], { count: 6 }) },
  },
  bones: [...allLoose(loose).bones, { name: 'beacon', parent: 'head', at: [0, BEACON, head.centre[2]], inherit: true }],
  chains: loose.chains,
  material: { glow: 0.3, shine: 0.45 },
  dress(f) {
    shorts(f, { waist: body.hips + 0.16, leg: 0.34, tile: 'seat', flare: 1.35 });
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.42, wide: 0.22, high: 0.17, shaft: 0.18, tile: 'shoe', soleTile: 'sole' });
    // An open-faced helmet.
    const [cx, cy, cz] = head.centre, [rx, ry, rz] = head.radii;
    hoops(f, [0.18, 0.4, 0.62, 0.82, 0.96, 1.04].map(t => { const k = Math.sqrt(Math.max(1 - (t * 0.94) ** 2, 0)); return { y: cy + t * ry * 1.03, rx: rx * k * 1.1 + 0.01, rz: rz * k * 1.12 + 0.01, x: cx, z: cz - 0.05 + 0.05 * t }; }), [['head', 1]], 'shell', { segs: 14, cap: 'end' });
    headBand(f, -0.75, 0.05, 0.045, 'sole');
    hoops(f, [{ y: BEACON - 0.055, rx: 0.075 }, { y: BEACON, rx: 0.078 }, { y: BEACON + 0.06, rx: 0.06 }, { y: BEACON + 0.085, rx: 0.02 }].map(h => ({ ...h, z: cz })), [['beacon', 1]], 'beacon', { segs: 10, cap: 'end' });
    // The flag and its whip.
    strand(f, flag, 'shell', { segs: 5 });
    const tip = flag.path[3]!, low = flag.path[2]!;
    const w = [['whip2', 1]] as const, b = f.builder;
    for (const s of [1, -1]) { b.newGroup(); const p = [[tip[0], tip[1], tip[2]], [low[0], low[1] + 0.02, low[2]], [low[0] + 0.02, (tip[1] + low[1]) / 2 - 0.02, low[2] - 0.95]].map(([x, y, z], i) => b.vertex(x! + s * 0.004, y!, z!, 'flag', i / 2, i / 2, w)); if (s > 0) b.triangle(p[0]!, p[1]!, p[2]!); else b.triangle(p[0]!, p[2]!, p[1]!); }
  },
};

// ---------------------------------------------------------------- what he does

const RAPTURE: Partial<FaceParams> = {
  mouthW: 2.3, jaw: 0.75, upper: 0.3, lower: 0.16, bend: 0.75, square: 0.3, teethTop: 2, teethBot: 1.6, skew: 0, cheekL: 0.38, cheekR: 0.38, eyeL: 1.6, eyeR: 1.75, pupilL: 0.32, pupilR: 0.26,
  lidL: 1, lidR: 1, lowL: 1, lowR: 1, browL: 0.14, browR: 0.17, browArch: 1, browTilt: -0.3, browFloat: 0.06, red: 0.35, googly: 0.7, tongue: 0,
};
/** Happier with every hop. */
function delight(a: Act, n: number): void {
  if (n < 3) a.f.express('joy', 0.8 + 0.2 * n);
  else if (n < 6) a.f.express('joy', 1.2).mix('manic', (n - 2) / 3.5).add({ cheekL: 0.1, cheekR: 0.1 });
  else { a.f.express('manic', 1.1); const k = clamp((n - 5) / 4, 0, 1); for (const key in RAPTURE) { const name = key as keyof FaceParams; a.f.target[name] += (RAPTURE[name]! - a.f.target[name]) * k; } }
}

/** Marching: chest out, knees up, fists. An athlete, in his own estimation. */
const PROUD = pose({ hips: [-6, 0, 0], spine: [-8, 0, 0], chest: [-8, 0, 0], neck: [6, 0, 0], head: [-8, 0, 0], fingersL: 1, fingersR: 1 });
const TADAA = pose({ hips: [-8, 0, 0], spine: [-10, 0, 0], chest: [-10, 0, 0], neck: [0, 0, 0], head: [-10, 0, 0], armL: [0.7, 1, 0.1], foreL: [0.25, 1, 0.1], armR: [0.7, 1, 0.1], foreR: [0.25, 1, 0.1], fingersL: -0.2, fingersR: -0.2, legL: [0.45, -1, 0.05], legR: [0.45, -1, 0.05], shinL: [0.1, -1, 0], shinR: [0.1, -1, 0] });
/** On his face, exactly as he landed. */
const FLAT = pose({ spine: [-6, 0, 0], chest: [-4, 0, 0], neck: [-6, 0, 0], head: [-10, 30, 0], armL: [0.8, 1, -0.05], foreL: [0.2, 1, 0], armR: [1, -0.3, -0.1], foreR: [0.7, 0.8, -0.05], legL: [0.55, -1, -0.02], legR: [0.3, -1, -0.02], shinL: [0.3, -1, -0.1], shinR: [0.5, -1, -0.1], footL: [70, 20, 0], footR: [70, 20, 0], fingersL: -0.1, fingersR: -0.1, tilt: [88, 0, 0], shift: [0, 0.4, -0.95], plant: false });
/** Standing as if he had been stored that way. */
const PARCEL = pose({ spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], armL: [0.2, -1, 0], foreL: [0.05, -1, 0], armR: [0.2, -1, 0], foreR: [0.05, -1, 0], handL: [0, 0, 0], handR: [0, 0, 0], fingersL: 0, fingersR: 0, legL: [0.1, -1, 0], legR: [0.1, -1, 0], shinL: [0, -1, 0], shinR: [0, -1, 0] });

function show(): Show {
  /** Hops so far on this climb, seconds since the last one, and whether the flight has ended against something. */
  let hops = 0, since = 0, crashed = false, gait = 0, spin = 0;
  const seat = (a: Act, n: number, kick: number) => a.p.puff('bum', 1.55 + Math.min(n, 10) * 0.1 + kick);

  /** The whole body thrown up the stairs behind first. `up` 0..1 through the hop. */
  const airborne = (a: Act, up: number, fast: number) => {
    const { s, p } = a;
    s.take(P.bumFirst); s.fps = 15; s.jitter = 0; s.headTurn = 0;
    s.turn('neck', -6, 55, 0).turn('head', 16, 120, 0); // to see where this is going
    // What is left of him trails after the seat: longer the faster it goes.
    const long = 1 + fast * 1.5;
    p.puff('armLongL', long); p.puff('armLongR', long); p.puff('legLongL', 1 + fast * 0.8); p.puff('legLongR', 1 + fast * 0.8);
    s.turn('hips', -14 + 34 * up, 0, 0);
    seat(a, hops, up < 0.3 ? 0.5 : 0);
    delight(a, hops);
  };

  return {
    look,
    frame(a, dt) {
      const { npc, p } = a, id = p.rig.id('beacon');
      p.twist = 0;
      since += dt;
      // The light turns while he reverses. It is the law.
      const working = npc.state === 'blj' || npc.state === 'launch';
      spin += dt * (working ? 620 + 60 * hops : 0);
      setEuler(p.rig.q[id]!, 0, spin % 360, 0);
      const stretch = npc.state === 'launch' ? clamp(Math.hypot(a.at.vx, a.at.vy, a.at.vz) / 90, 0, 1.3) : npc.state === 'blj' ? clamp((a.speed - 14) / 40, 0, 0.8) : 0;
      p.smear.set(a.at.vx, a.at.vy, a.at.vz);
      if (stretch > 0.01 && p.smear.lengthSq() > 1) p.smear.setLength(stretch); else p.smear.set(0, 0, 0);
      gait += (a.speed * dt) / 1.5;
    },
    onEvent(a, e) {
      const { p } = a;
      // One word per hop: re-pose this very frame, and squash, less when they come thick and fast.
      if (e.what === 'talk') { hops++; p.cue(); p.bump(-Math.min(7, 2 + since * 14)); since = 0; }
      if (e.what === 'launch') { crashed = false; p.inflate('bum', 3.4, 0.25); p.bump(9); p.cue(); }
      if (e.what === 'hurt') { crashed = true; p.bump(-11); p.shake(0.7); }
    },
    states: {
      walk(a) {
        const { s } = a, w = gait * Math.PI * 2;
        if (a.speed < 0.5) {
          // About turn, by the left, without the use of the legs. Chin up. This is the one.
          s.take(PROUD); s.fps = 12; s.jitter = 0; a.p.puff('chest', 1.35); a.f.express('smug').add({ lidL: 0.3, lidR: 0.2, browTilt: 0.5, jaw: 0.02 }); return;
        }
        s.take(PROUD); s.fps = 12; s.stiffness = 0.95; s.damping = 0.2;
        for (const side of ['L', 'R'] as const) {
          const k = Math.sin(w + (side === 'R' ? Math.PI : 0)), up = Math.max(k, 0);
          s.leg(side, [0.2, -1 + up * 1.05, up * 1.2 + Math.min(k, 0) * 0.35], [0.05, -1, up * 0.1 + Math.min(k, 0) * 0.5], [up > 0 ? -10 : 25 * -k, 8, 0]);
          s.arm(side, [0.5, -0.7, -k * 1.1], [0.1, 0.1 - k * 0.9, 1]);
        }
        s.turn('hips', 0, Math.sin(w) * 12, Math.sin(w) * 6).turn('chest', 0, -Math.sin(w) * 16, 0).turn('head', Math.abs(Math.sin(w)) * 10, 0, 0);
        s.root.y = Math.abs(Math.cos(w)) * 0.05;
        // Ready for anything. Well, for one thing.
        a.f.express('joy', 0.75).add({ jaw: -0.2, lidTilt: 0.2, browTilt: 0.35 });
        a.gaze(0.5, 60);
      },
      blj(a) {
        const { s } = a, hop = a.data('hop'), v = a.data('speed');
        if (a.first) hops = 0;
        if (hops === 0) {
          // The crouch: down in one snap, then the behind winds up.
          s.take(P.crouch); s.fps = 12; s.jitter = 0; s.turn('neck', -6, 40, 0).turn('head', 10, 80, 0); s.headTurn = 0;
          s.turn('hips', 0, 0, a.t > 0.2 ? (Math.floor(a.t * 12) % 2 ? 9 : -9) : 0);
          a.p.puff('bum', a.t > 0.2 ? 1.25 : 1); a.f.express('ooh');
          return;
        }
        const fast = clamp((v - 25) / 110, 0, 1);
        airborne(a, hop, fast);
        if (hop > 0.85 && v < 70) { s.mix(P.crouch, 0.55); a.p.puff('footL', 1.35); a.p.puff('footR', 1.35); }
        if (hops > 6) { s.jitter = Math.min(hops - 6, 8); a.p.puff('head', 1 + 0.08 * (hops % 2)); }
      },
      launch(a) {
        if (a.first) crashed = false;
        if (a.t > 0.4 && a.at.y - a.at.floorY < 0.15) crashed = true;
        if (crashed) { a.s.take(P.bumFirst); a.s.limp = 1; a.s.fps = 12; a.f.express('dead').add({ bend: 0.5 }); return; }
        // Gone: a comet with a face at the wrong end.
        hops = Math.max(hops, 9);
        airborne(a, 0.6, 1);
        a.s.jitter = 0; a.p.puff('bum', 2.7); a.p.puff('head', 1.12);
        a.p.puff('armLongL', 3.2); a.p.puff('armLongR', 3.2); a.p.puff('legLongL', 2.1); a.p.puff('legLongR', 2.1);
        if (a.t > 0.5) a.f.express('enlightenment', 1.2).add({ bend: 0.4, mouthW: 0.5 });
      },
      fall(a) {
        const { s } = a;
        s.fps = 12; s.limp = 1; s.jitter = 0;
        // Still smiling, but nobody is in.
        a.f.express('vacant').add({ bend: 0.4, tongue: 0.7, mouthW: 0.3 });
        a.p.puff('bum', Math.max(1, 1.8 - a.t * 0.8));
      },
      getUp(a) {
        const { s } = a;
        s.jitter = 0; s.fps = 15;
        if (a.t < 0.5) { s.take(FLAT); s.pivot = 0; s.stiffness = 1; s.damping = 0; a.f.express('dead'); return; }
        if (a.t < 0.95) {
          // Up like a garage door.
          const k = clamp((a.t - 0.5) / 0.33, 0, 1);
          s.take(PARCEL); s.stiffness = 1; s.damping = 0; s.plant = 0; s.pivot = 0; s.spinAbout(1, 0, 0, 88 * (1 - k)); s.shift.set(0, 0.4 * (1 - k), -0.95 * (1 - k));
          a.f.express('vacant'); return;
        }
        // And it was wonderful.
        s.take(TADAA); a.f.express('joy', 1.25).mix('manic', 0.4);
        if (a.first || Math.floor(a.t * 6) % 2) a.p.puff('head', 1.1);
      },
      returning(a) { a.s.take(PARCEL); a.s.stiffness = 1; a.s.damping = 0; a.s.jitter = 0; a.s.plant = 0; a.f.express('joy', 0.9); a.f.target.googly = 0; },
    },
    always(a) { if (a.unhinged && a.npc.state !== 'fall') { a.p.puff('head', 1.3 + 0.4 * (Math.floor(a.now * 5) % 2)); a.p.puff('handL', 2); a.p.puff('handR', 2); } },
  };
}

export const looper: PersonMaker = npc => castAs(show())(npc);
