/** Clothes, hats and hair that fit any body. Each comes with the bones and chains it needs, if it hangs loose. */
import type { Ring, Weights } from './build.ts';
import { onHead, type BodySpec, type Figure } from './figure.ts';
import type { HeadSpec } from './head.ts';
import type { ChainDef } from './loose.ts';
import { clamp, lerp, smoothstep } from '../../math.ts';
import type { V3 } from './math.ts';
import type { BoneDef } from './rig.ts';

/** Bones and chains to put in FigureSpec.bones / .chains next to the matching build function in dress(). */
export interface Loose { bones: BoneDef[]; chains: ChainDef[] }

// ---------------------------------------------------------------- moustache

export interface MoustacheShape {
  /** Down each side: how far out, down and back from under the nose, and how thick. */
  path: readonly { out: number; down: number; back: number; r: number }[];
}

export function moustacheBones(head: HeadSpec, noseEl: number, shape: MoustacheShape): Loose {
  const root = onHead(head, 0, lerp(noseEl, head.mouthEl, 0.55), 0.02), out: Loose = { bones: [], chains: [] };
  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    const at = (i: number): V3 => { const p = shape.path[i]!; return [s * p.out, root[1] - p.down, root[2] - p.back]; };
    const names: string[] = [];
    for (let i = 0; i < shape.path.length - 1; i++) {
      const name = `stache${i}${side}`;
      out.bones.push({ name, parent: i === 0 ? 'head' : `stache${i - 1}${side}`, at: at(i), inherit: true });
      names.push(name);
    }
    out.chains.push({ bones: names, tip: at(shape.path.length - 1), stiffness: [0.35, 0.05], gravity: 0.5, drag: 0.07, wind: 0.9 });
  }
  return out;
}

export function moustache(f: Figure, shape: MoustacheShape, tile = 'hair'): void {
  const { builder: b, rig } = f, count = shape.path.length - 1;
  const root = rig.bind[rig.id('stache0L')]!;
  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    const p = shape.path.map((k): V3 => [s * k.out, root.y - k.down + shape.path[0]!.down, root.z - k.back + shape.path[0]!.back]);
    const lengths = p.map((v, i) => (i === 0 ? 0 : Math.hypot(v[0] - p[i - 1]![0], v[1] - p[i - 1]![1], v[2] - p[i - 1]![2])));
    const start = lengths.map((_, i) => lengths.slice(0, i + 1).reduce((a, c) => a + c, 0)), total = start[start.length - 1]!;
    // Two samples per stretch, a blunt start and a wet point at the end.
    const points: { at: V3; r: readonly [number, number]; along: number }[] = [];
    for (let i = 0; i < p.length; i++) for (const t of i === p.length - 1 ? [0] : [0, 0.5]) {
      const a = p[i]!, c = p[Math.min(i + 1, p.length - 1)]!, r = lerp(shape.path[i]!.r, shape.path[Math.min(i + 1, p.length - 1)]!.r, t);
      points.push({ at: [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)], r: [r * 0.75, r], along: start[i]! + (i + 1 < p.length ? lengths[i + 1]! * t : 0) });
    }
    const weights = (along: number): Weights => {
      const out: [string, number][] = [];
      for (let i = 0; i < count; i++) {
        const k = (i === 0 ? 1 : clamp((along - start[i]!) / 0.05 + 0.5, 0, 1)) * (i === count - 1 ? 1 : 1 - clamp((along - start[i + 1]!) / 0.05 + 0.5, 0, 1));
        if (k > 0.001) out.push([`stache${i}${side}`, k]);
      }
      return out;
    };
    const rings: Ring[] = points.map((q, i) => {
      const before = points[Math.max(i - 1, 0)]!.at, after = points[Math.min(i + 1, points.length - 1)]!.at;
      const dx = after[0] - before[0], dy = after[1] - before[1], l = Math.hypot(dx, dy);
      return { at: q.at, a: [0, 0, q.r[0]], b: [-dy / l * q.r[1] * s, dx / l * q.r[1] * s, 0], w: weights(q.along), v: q.along / total, tint: 0.75 + 0.25 * (i % 2) };
    });
    // Clumped strands: ridged all round.
    b.loft(rings, { tile, segs: 9, cap: 'both', shape: (a, i) => 1 + 0.24 * Math.cos(a * 5 + i * 0.5) });
  }
}

// ---------------------------------------------------------------- fists

/** Bones for fists(): each at a wrist, and as big as its hand. */
export function fistBones(body: BodySpec): Loose {
  const x = body.shoulder.x + body.arm.upper + body.arm.fore;
  return { bones: [{ name: 'fistL', parent: 'handL', at: [x, body.shoulder.y, 0], inherit: true }, { name: 'fistR', parent: 'handR', at: [-x, body.shoulder.y, 0], inherit: true }], chains: [] };
}
/** A pair of hams. Fingers cannot close into anything worth being hit with, so a closed hand is another hand: the puppet swaps them. */
export function fists(f: Figure, options: { tile: string; hairTile: string; nailTile: string }): void {
  const { builder: b, body } = f, k = body.hand, x0 = body.shoulder.x + body.arm.upper + body.arm.fore, y0 = body.shoulder.y;
  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    const w = [[`fist${side}`, 1]] as Weights, at = (x: number, y: number, z: number): V3 => [s * (x0 + x * k), y0 + y * k, z * k];
    b.blob(at(0.085, 0.002, 0), [0.1 * k, 0.074 * k, 0.1 * k], w, { tile: options.tile, segs: 8, rings: 6, bulge: (x, y, z) => 1.18 - 0.2 * (Math.abs(x) + Math.abs(y) + Math.abs(z) - 1) });
    // Three rolls with a knuckle each, and a thumb over the lot.
    for (const z of [0.062, 0, -0.062]) {
      const r = 0.037 * k;
      b.tube([{ at: at(0.09, 0.055, z), r: r * 0.7 }, { at: at(0.155, 0.056, z), r: r * 1.15 }, { at: at(0.205, 0.012, z), r }, { at: at(0.205, -0.045, z), r: r * 1.02 }, { at: at(0.15, -0.085, z), r }, { at: at(0.06, -0.08, z), r: r * 0.7 }], [0, 0, 1], w, { tile: options.tile, segs: 6, cap: 'both' });
    }
    b.tube([{ at: at(0.03, 0, 0.095), r: 0.03 * k }, { at: at(0.11, -0.005, 0.125), r: 0.04 * k }, { at: at(0.2, -0.03, 0.105), r: 0.036 * k }, { at: at(0.247, -0.042, 0.04), r: 0.038 * k }, { at: at(0.247, -0.046, -0.01), r: 0.026 * k }], [0, 1, 0], w, { tile: options.tile, segs: 6, cap: 'both' });
    b.blob(at(0.279, -0.038, 0.014), [0.01 * k, 0.018 * k, 0.022 * k], w, { tile: options.nailTile, segs: 5, rings: 4 });
    for (const [x, z] of [[0.05, 0.03], [0.1, -0.03], [0.02, -0.04], [0.09, 0.05]] as const) b.tube([{ at: at(x, 0.06, z), r: 0.011 * k }, { at: at(x + 0.02, 0.1, z + 0.012), r: 0.006 * k }, { at: at(x + 0.05, 0.118, z + 0.01), r: 0.002 * k }], [0, 0, 1], w, { tile: options.hairTile, segs: 3 });
  }
}

// ---------------------------------------------------------------- hats

/** Bones for something tall on the head: `count` of them up to the tip. The first sits firmly; the rest wobble. */
export function hatBones(head: HeadSpec, options: { height: number; lean?: readonly [side: number, back: number]; count?: number; stiffness?: readonly [number, number] }): Loose {
  const { height, lean = [0, 0], count = 3, stiffness = [0.4, 0.14] } = options, base = onHead(head, 0, Math.PI / 2, -0.035);
  const at = (t: number): V3 => [base[0] + lean[0] * height * t, base[1] + height * t, base[2] - lean[1] * height * t];
  const names = Array.from({ length: count }, (_, i) => `hat${i}`);
  return {
    bones: names.map((name, i) => ({ name, parent: i === 0 ? 'head' : `hat${i - 1}`, at: at(i / count) })),
    chains: [{ bones: names.slice(1), tip: at(1), stiffness, gravity: 0.25, drag: 0.06, wind: 0.5 }],
  };
}

/** A traffic cone, square foot and all. */
export function coneHat(f: Figure, options: { height: number; r: number; foot: number; lean?: readonly [number, number]; tile: string; footTile: string; count?: number }): void {
  const { height, r, foot, lean = [0, 0], tile, footTile, count = 3 } = options, { builder: b, rig } = f, base = rig.bind[rig.id('hat0')]!;
  const at = (t: number): V3 => [base.x + lean[0] * height * t, base.y + height * t, base.z - lean[1] * height * t];
  const weights = (t: number): Weights => {
    const out: [string, number][] = [];
    for (let i = 0; i < count; i++) {
      const k = (i === 0 ? 1 : clamp((t * count - i) * 1.4 + 0.5, 0, 1)) * (i === count - 1 ? 1 : 1 - clamp((t * count - i - 1) * 1.4 + 0.5, 0, 1));
      if (k > 0.001) out.push([`hat${i}`, k]);
    }
    return out;
  };
  const tilt: V3 = [lean[0], 1, -lean[1]], l = Math.hypot(...tilt), up: V3 = [tilt[0] / l, tilt[1] / l, tilt[2] / l];
  b.box([base.x, base.y + 0.008, base.z], [foot, -foot * lean[0], 0], [up[0] * 0.016, up[1] * 0.016, up[2] * 0.016], [0, foot * lean[1], foot], [['hat0', 1]], footTile);
  b.loft([0.01, 0.06, 0.25, 0.42, 0.6, 0.8, 0.99, 1].map((t): Ring => {
    const rr = r * (t < 0.05 ? 1.12 : t === 1 ? 0.05 : lerp(1, 0.27, t));
    return { at: at(t), a: [rr, -rr * lean[0], 0], b: [0, rr * lean[1], rr], w: weights(t), v: t };
  }), { tile, segs: 10 });
}

/** Greasy tufts round the back and sides of the head, below the hat. */
export function hairFringe(f: Figure, options: { from?: number; to?: number; el: number; count: number; long: number; tile?: string }): void {
  const { from = 1.35, to = Math.PI * 2 - 1.35, el, count, long, tile = 'hair' } = options, { builder: b, spec } = f;
  for (let i = 0; i < count; i++) {
    const az = lerp(from, to, i / (count - 1)), l = long * (0.8 + 0.4 * Math.abs(Math.sin(i * 7.1)));
    const p = onHead(spec.head, az, el, -0.012), q = onHead(spec.head, az + 0.06 * Math.sin(i * 3), el - 0.2, 0.012), out = onHead(spec.head, az, el - 0.2, 0.05);
    const tip: V3 = [out[0], q[1] - l, out[2]];
    b.tube([{ at: p, r: 0.012 }, { at: q, r: [0.032, 0.016] }, { at: [lerp(q[0], tip[0], 0.6), lerp(q[1], tip[1], 0.6), lerp(q[2], tip[2], 0.6)], r: [0.022, 0.012] }, { at: tip, r: 0.003 }], [Math.cos(az), 0.01, -Math.sin(az)], [['head', 1]], { tile, segs: 4 });
  }
}

// ---------------------------------------------------------------- clothes

/** Bones that let the hem of an open vest or coat fly: two at the front corners, one at the back. */
export function tailBones(body: BodySpec, options: { top: number; bottom: number; stiffness?: readonly [number, number] }): Loose {
  const { top, bottom, stiffness = [0.2, 0.2] } = options, o = body.torso.reduce((a, c) => (Math.abs(c.y - top) < Math.abs(a.y - top) ? c : a));
  const make = (name: string, parent: string, x: number, z: number): [BoneDef, ChainDef] => [
    { name, parent, at: [x, top, z] },
    { bones: [name], tip: [x * 1.1, bottom, z * 1.15], stiffness, gravity: 0.35, drag: 0.06, wind: 1.6 },
  ];
  const all = [make('tailL', 'belly', o.rx * 0.75, o.rz * 0.8), make('tailR', 'belly', -o.rx * 0.75, o.rz * 0.8), make('tailB', 'spine', 0, -o.rz)];
  return { bones: all.map(a => a[0]), chains: all.map(a => a[1]) };
}

/** An open-fronted sleeveless vest. `open` = half width of the gap at the front, radians. Needs tailBones(). */
export function vest(f: Figure, options: { top: number; bottom: number; hem: number; open: number; tile: string; gap?: number }): void {
  const { top, bottom, hem, open, tile, gap = 0.02 } = options, n = 6;
  const heights = Array.from({ length: n + 1 }, (_, i) => lerp(bottom, top, i / n));
  const weights = (x: number, y: number, z: number): Weights => {
    const o = f.outline(y), loose = smoothstep(hem, bottom, y), a = Math.atan2((z - o.z) / o.rz, x / o.rx);
    const trunk = f.trunkWeights(x, y, z), back = loose * smoothstep(-0.35, -0.85, Math.sin(a)), left = loose * smoothstep(0.05, 0.4, Math.cos(a)) * smoothstep(-0.3, 0.4, Math.sin(a)), right = loose * smoothstep(-0.05, -0.4, Math.cos(a)) * smoothstep(-0.3, 0.4, Math.sin(a));
    const rest = 1 - back - left - right;
    const all = [...trunk.map(([k, w]) => [k, w * rest] as [string, number]), ['tailB', back] as [string, number], ['tailL', left] as [string, number], ['tailR', right] as [string, number]].filter(([, w]) => w > 0.001).sort((p, q) => q[1] - p[1]);
    return all.slice(0, 4);
  };
  f.shell(heights, y => gap + 0.03 * smoothstep(hem, bottom, y) + 0.012 * smoothstep(top - 0.06, top, y), { tile, arc: [Math.PI / 2 + open, Math.PI * 2.5 - open], segs: 12, twoSided: true, weights });
}

/** How far back a vest on the trunk reaches at a height. */
function backAt(body: BodySpec, y: number): number {
  const t = body.torso, i = clamp(t.findIndex(r => r.y > y), 1, t.length - 1), a = t[i - 1]!, b = t[i]!, k = clamp((y - a.y) / (b.y - a.y), 0, 1);
  return lerp((a.z ?? 0) - a.rz, (b.z ?? 0) - b.rz, k) - 0.045;
}
/** Bones for a sheet of paper stuck to the back at height `top`, hanging down `long`. */
export function noteBones(body: BodySpec, options: { top: number; long: number }): Loose {
  const { top, long } = options, at = (down: number): V3 => [0, top - down, backAt(body, top - down)];
  return {
    bones: [{ name: 'note0', parent: 'chest', at: at(0) }, { name: 'note1', parent: 'note0', at: at(long / 2) }],
    chains: [{ bones: ['note0', 'note1'], tip: at(long), stiffness: [0.1, 0.03], gravity: 0.35, drag: 0.06, wind: 2, flutter: 0.7, out: [0, 0, -1] }],
  };
}
/** The sheet itself: `tile` on the outside, the colour of its bottom left corner on the inside. */
export function note(f: Figure, { wide, tile }: { wide: number; tile: string }): void {
  const askew = 0.12, { builder: b, rig, body } = f, top = rig.bind[rig.id('note0')]!, mid = rig.bind[rig.id('note1')]!, long = (top.y - mid.y) * 2;
  for (const inside of [false, true]) {
    b.newGroup();
    const rows = [0, 0.25, 0.5, 0.75, 1].map(t => [1, -1].map(side => {
      const down = t * long, k = smoothstep(0.3, 0.6, t);
      return b.vertex(side * wide / 2 + (down - long / 2) * askew, top.y - down + side * wide * askew * 0.5, backAt(body, top.y - down), tile, inside ? 0.02 : 0.5 - side * 0.5, inside ? 0.02 : 1 - t, [['note0', 1 - k], ['note1', k]], inside ? 0.7 : 1);
    }));
    for (let i = 0; i < 4; i++) { const [p, q] = rows[i]!, [r, s] = rows[i + 1]!; if (inside) { b.triangle(p!, q!, s!); b.triangle(p!, s!, r!); } else { b.triangle(p!, s!, q!); b.triangle(p!, r!, s!); } }
  }
}

/** Shorts: a seat round the hips with something in it, and two flared legs. */
export function shorts(f: Figure, options: { waist: number; leg: number; tile: string; flare?: number; /** What the two lumps at the back wear, bottom to top; the shorts if left out. */ cheekTile?: string }): void {
  const { waist, leg, tile, flare = 1.35, cheekTile = tile } = options, b = f.body, { builder } = f, crotch = b.torso[0]!.y, hipY = b.hips - 0.03;
  const heights = [0, 0.18, 0.38, 0.58, 0.8, 1].map(t => lerp(crotch + 0.005, waist, t));
  f.shell(heights, y => 0.016 + 0.006 * smoothstep(waist - 0.02, waist, y) + 0.012 * smoothstep(crotch + 0.06, crotch, y), { tile, cap: 'start', segs: 16 });
  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    // A cheek of its own on each side: a small lump at rest, a balloon when inflated.
    const o = f.outline(b.bum.y);
    builder.blob([s * o.rx * 0.42, b.bum.y, o.z - o.rz * 0.66], [o.rx * 0.5, 0.088, o.rz * 0.5], [[`bum${side}`, 1]], { tile: cheekTile, segs: 9, rings: 6 });
    const r = b.leg[0], at = (y: number, k: number) => ({ at: [s * (b.hip + 0.008), y, 0] as V3, r: r * k });
    builder.tube([at(hipY + 0.06, 1.2), at(hipY, 1.3), at(lerp(hipY, leg, 0.5), lerp(1.3, flare, 0.5)), at(leg, flare), at(leg + 0.004, flare * 0.8)], [0, 0, 1],
      (_x, y) => { const k = smoothstep(hipY + 0.05, hipY - 0.03, y); return [['hips', 1 - k], [`leg${side}`, k]]; }, { tile, segs: 9 });
  }
}

/** A sock up to `top`, scrunched. */
export function sock(f: Figure, side: 'L' | 'R', top: number, tile: string): void {
  const b = f.body, s = side === 'L' ? 1 : -1, at = (y: number, k: number) => ({ at: [s * b.hip, y, 0] as V3, r: lerp(b.leg[2], b.leg[1], clamp((y - b.ankle) / (b.knee - b.ankle), 0, 1)) * k + 0.006 });
  f.builder.tube([at(b.ankle - 0.02, 1.1), at(lerp(b.ankle, top, 0.3), 1.12), at(lerp(b.ankle, top, 0.55), 1.02), at(lerp(b.ankle, top, 0.85), 1.1), at(top, 1.2), at(top - 0.004, 1)], [0, 0, 1],
    (_x, y) => { const k = smoothstep(b.ankle + 0.035, b.ankle - 0.01, y), j = smoothstep(b.knee - 0.03, b.knee + 0.03, y); return j > 0.001 ? [[`shin${side}`, 1 - j], [`leg${side}`, j]] : [[`shin${side}`, 1 - k], [`foot${side}`, k]]; }, { tile, segs: 8 });
}

/** A clumpy boot or shoe. Sole on the ground, `long` from heel to toe. */
export function boot(f: Figure, side: 'L' | 'R', options: { long: number; wide: number; high: number; shaft: number; tile: string; soleTile: string }): void {
  const { long, wide, high, shaft, tile, soleTile } = options, b = f.body, { builder } = f, s = side === 'L' ? 1 : -1, x = s * b.hip, w = [[`foot${side}`, 1]] as Weights;
  const heel = -long * 0.27;
  // Squared off below, round on top, bulbous toe.
  const ring = (t: number, ww: number, hh: number): Ring => ({ at: [x + s * 0.006 * t, 0.018 + (hh * high) / 2, heel + t * long], a: [(wide / 2) * ww, 0, 0], b: [0, (hh * high) / 2, 0], w, v: t });
  builder.loft([ring(-0.01, 0.4, 0.5), ring(0.03, 0.75, 0.78), ring(0.16, 0.86, 0.95), ring(0.36, 0.84, 0.92), ring(0.52, 0.92, 0.72), ring(0.72, 1.08, 0.82), ring(0.88, 1.02, 0.78), ring(0.97, 0.76, 0.6), ring(1.01, 0.4, 0.4)], {
    tile, segs: 8, cap: 'both', shape: a => { const c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a)), n = Math.sin(a) < 0 ? 5 : 2.3; return Math.pow(Math.pow(c, n) + Math.pow(q, n), -1 / n); },
  });
  builder.box([x + s * 0.003, 0.012, heel + long * 0.5], [(wide / 2) * 0.98, 0, 0], [0, 0.012, 0], [0, 0, long * 0.5], w, soleTile);
  const leg = b.leg[2] + 0.014;
  builder.tube([{ at: [x, high * 0.6, -0.004], r: leg * 1.12 }, { at: [x, lerp(high, shaft, 0.5), 0], r: leg * 1.08 }, { at: [x, shaft, 0], r: leg * 1.25 }, { at: [x, shaft - 0.004, 0], r: leg * 0.9 }], [0, 0, 1],
    (_x, y) => { const k = smoothstep(b.ankle + 0.05, b.ankle, y); return [[`shin${side}`, 1 - k], [`foot${side}`, k]]; }, { tile: soleTile, segs: 8 });
}
