/** Clothes and accessories for the looper, slider, dancer, swimmer, vibrator and orbiter, on top of character/kit's own wardrobe. */
import { smoothstep } from '../../math.ts';
import { alongChain, onHead, type ChainDef, type BoneDef, type Figure, type Loose, type Ring, type V3, type Weights } from '../../character/kit/index.ts';

// ---------------------------------------------------------------- things that dangle

/** A tie, an antenna, a string with something on it: a chain with one bone per stretch of `path`. */
export interface Strand {
  name: string;
  /** What it is fixed to. */
  parent: string;
  /** Bind pose, from where it is fixed to its tip. Two points or more. */
  path: readonly V3[];
  /** Half width and half thickness (or a radius) at each point. */
  r: readonly (number | readonly [number, number])[];
  chain: Omit<ChainDef, 'bones' | 'tip'>;
}

/** The bones and the chain of a strand: goes into FigureSpec.bones / .chains. */
export function strandBones({ name, parent, path, chain }: Strand): Loose {
  const names = path.slice(0, -1).map((_, i) => `${name}${i}`);
  const bones: BoneDef[] = names.map((n, i) => ({ name: n, parent: i === 0 ? parent : names[i - 1]!, at: path[i]! }));
  return { bones, chains: [{ bones: names, tip: path[path.length - 1]!, ...chain }] };
}
export const allLoose = (...parts: readonly Loose[]): Loose => ({ bones: parts.flatMap(p => p.bones), chains: parts.flatMap(p => p.chains) });

/** Its flesh. `up` must not run along the path; the first of a pair of radii is measured across `up`. */
export function strand(f: Figure, { name, path, r }: Strand, tile: string, options: { segs?: number; up?: V3 } = {}): void {
  const { segs = 6, up = [0, 0, 1] } = options, n = path.length - 1;
  const start = [0];
  for (let i = 1; i <= n; i++) start.push(start[i - 1]! + Math.hypot(...path[i]!.map((c, k) => c - path[i - 1]![k]!)));
  const names = path.slice(0, -1).map((_, i) => `${name}${i}`);
  // Which stretch a point belongs to: the nearest place on the path says how far along it is.
  const along = (x: number, y: number, z: number): number => {
    let best = Infinity, at = 0;
    for (let i = 0; i < n; i++) {
      const a = path[i]!, d = path[i + 1]!.map((c, k) => c - a[k]!), l2 = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0]! + (y - a[1]) * d[1]! + (z - a[2]) * d[2]!) / l2));
      const off = Math.hypot(x - a[0] - d[0]! * t, y - a[1] - d[1]! * t, z - a[2] - d[2]! * t);
      if (off < best) { best = off; at = start[i]! + Math.sqrt(l2) * t; }
    }
    return at;
  };
  const blend = Math.min(...start.slice(1).map((s, i) => s - start[i]!)) * 0.7;
  f.builder.tube(path.map((at, i) => ({ at, r: r[i]! })), up, (x, y, z) => alongChain(along(x, y, z), start.slice(0, n), names, blend), { tile, segs, cap: 'both' });
}

/** The front of the trunk at a height, `gap` metres off it. */
export function frontOf(f: { outline(y: number): { rz: number; z: number } }, y: number, gap: number): number { const o = f.outline(y); return o.z + o.rz + gap; }

// ---------------------------------------------------------------- round things

interface Hoop { y: number; rx: number; rz?: number; z?: number; x?: number; v?: number; tint?: number; /** Front edge this much higher than the middle, metres. */ tip?: number }
/** Level hoops, one above the other, all on one bone: caps, crowns, collars, helmets, bowls. */
export function hoops(f: Figure, list: readonly Hoop[], w: Weights | ((x: number, y: number, z: number) => Weights), tile: string, options: { segs?: number; cap?: 'none' | 'start' | 'end' | 'both'; flat?: boolean; twoSided?: boolean; /** Part of the way round only, radians; the front is PI/2. */ arc?: readonly [number, number]; shape?: (angle: number, ring: number) => number } = {}): void {
  const { segs = 12, ...rest } = options, top = list[list.length - 1]!.y, bottom = list[0]!.y;
  f.builder.loft(list.map((h, i): Ring => ({
    at: [h.x ?? 0, h.y, h.z ?? 0], a: [h.rx, 0, 0], b: [0, h.tip ?? 0, h.rz ?? h.rx], w,
    v: h.v ?? (top === bottom ? i / (list.length - 1) : (h.y - bottom) / (top - bottom)), ...(h.tint === undefined ? {} : { tint: h.tint }),
  })), { tile, segs, ...rest });
}

/** A ring, seen from the front: goggles. */
export function torus(f: Figure, at: V3, big: number, thick: number, w: Weights, tile: string, options: { segs?: number; squash?: number } = {}): void {
  const { segs = 12, squash = 1 } = options;
  // A loft that runs round and bites its own tail.
  f.builder.loft(Array.from({ length: segs + 1 }, (_, i): Ring => {
    const a = (i / segs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const out: V3 = [c, s * squash, 0];
    return { at: [at[0] + out[0] * big, at[1] + out[1] * big, at[2] + out[2] * big], a: [out[0] * thick, out[1] * thick, out[2] * thick], b: [0, 0, thick], w, v: i / segs };
  }), { tile, segs: 5 });
}

// ---------------------------------------------------------------- clothes

/** A skirt that hangs from the waist and is carried a little by either leg. `wave` metres of frill at the hem. */
export function skirt(f: Figure, options: { waist: number; hem: number; flare: number; tile: string; wave?: number; pleats?: number; segs?: number }): void {
  const { waist, hem, flare, tile, wave = 0.02, pleats = 7, segs = 20 } = options, top = f.outline(waist);
  const ys = [1, 0.72, 0.4, 0.1, 0].map(t => hem + (waist - hem) * t);
  f.builder.loft(ys.map((y, i): Ring => {
    const k = (waist - y) / (waist - hem), o = f.outline(Math.max(y, f.body.bum.y)), wide = 1 + flare * Math.pow(k, 0.8);
    return {
      at: [0, y, o.z], a: [Math.max(o.rx, top.rx * 0.9) * wide + 0.02, 0, 0], b: [0, 0, Math.max(o.rz, top.rz * 0.9) * wide + 0.02], v: 1 - k, tint: i === 4 ? 0.7 : 1,
      w: x => { const loose = 0.55 * k, left = smoothstep(-0.12, 0.12, x); return [['hips', 1 - loose], ['legL', loose * left], ['legR', loose * (1 - left)]] as Weights; },
    };
  }), { tile, segs, twoSided: true, shape: (a, i) => 1 + wave * i * 0.6 * Math.sin(a * pleats) });
}

/** Trouser legs down to the shoe, or not quite; the seat comes from the kit's shorts(). `width` relative to the leg at the thigh and at the hem. */
export function trouserLegs(f: Figure, options: { hem: number; thigh: number; bottom: number; tile: string }): void {
  const { hem, thigh, bottom, tile } = options, b = f.body, hipY = b.hips - 0.03, r = b.leg[0];
  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    const at = (y: number, k: number) => ({ at: [s * b.hip, y, 0] as V3, r: r * k });
    const mix = (t: number) => thigh + (bottom - thigh) * t * t;
    const ys = [0, 0.25, 0.45, 0.55, 0.75, 1].map(t => hipY + (hem - hipY) * t);
    f.builder.tube([at(hipY + 0.05, thigh * 0.95), ...ys.map((y, i) => at(y, mix([0, 0.25, 0.45, 0.55, 0.75, 1][i]!))), at(hem + 0.004, bottom * 0.75)], [0, 0, 1],
      (_x, y) => alongChain(-y, [-b.hips - 1, -hipY, -b.knee], ['hips', `leg${side}`, `shin${side}`], 0.08), { tile, segs: 9 });
  }
}

/** Something flat and wide on the foot: a flipper. */
export function flipper(f: Figure, side: 'L' | 'R', options: { long: number; wide: number; tile: string }): void {
  const { long, wide, tile } = options, b = f.body, x = (side === 'L' ? 1 : -1) * b.hip, w = [[`foot${side}`, 1]] as Weights;
  const ring = (z: number, half: number, high: number): Ring => ({ at: [x, 0.012 + high, z], a: [half, 0, 0], b: [0, high, 0], w });
  f.builder.loft([ring(-0.11, 0.045, 0.02), ring(-0.07, 0.07, 0.05), ring(0.03, 0.075, 0.055), ring(0.12, 0.07, 0.03), ring(0.2, wide * 0.4, 0.014), ring(long * 0.6, wide * 0.46, 0.01), ring(long * 0.95, wide * 0.52, 0.008), ring(long, wide * 0.4, 0.006)], {
    tile, segs: 8, cap: 'both', shape: (a, i) => (i >= 4 ? 1 - 0.1 * Math.abs(Math.sin(a * 2 + 0.4)) : 1),
  });
}

/** Two shoulder boards. */
export function epaulettes(f: Figure, tile: string, size: V3 = [0.075, 0.012, 0.045]): void {
  const { shoulder, arm } = f.body;
  for (const s of [1, -1]) f.builder.box([s * (shoulder.x + 0.02), shoulder.y + arm.r[0] + 0.012, 0], [size[0], -0.012 * s, 0], [0.005 * s, size[1], 0], [0, 0, size[2]], [['chest', 0.6], [s === 1 ? 'armL' : 'armR', 0.4]], tile);
}

/** A band round the head at an elevation: goggle straps, sweatbands. */
export function headBand(f: Figure, el: number, high: number, off: number, tile: string): void {
  const h = f.spec.head, c = onHead(h, 0, el, 0);
  const at = (up: number, k: number): Hoop => { const p = onHead(h, Math.PI / 2, el + up, off * k); return { y: p[1], rx: p[0] - h.centre[0], rz: onHead(h, 0, el + up, off * k)[2] - h.centre[2], z: h.centre[2] }; };
  const half = high / h.radii[1] / 2;
  if (c[1] <= 0) throw new Error('headBand: the head is under the floor');
  hoops(f, [at(-half, 0.4), at(-half, 1), at(half, 1), at(half, 0.4)], [['head', 1]], tile, { segs: 16 });
}

/** A stovepipe hat on the kit's hatBones(): brim, pipe that wobbles, band. */
export function pipeHat(f: Figure, options: { height: number; r: number; brim: number; tile: string; count?: number; flare?: number }): void {
  const { height, r, brim, tile, count = 3, flare = 1.12 } = options, base = f.rig.bind[f.rig.id('hat0')]!;
  const w = (_x: number, y: number): Weights => alongChain(y - base.y, Array.from({ length: count }, (_, i) => (i / count) * height), Array.from({ length: count }, (_, i) => `hat${i}`), height / count * 0.6);
  hoops(f, [
    { y: base.y + 0.012, rx: r * 0.9, v: 0 }, { y: base.y + 0.004, rx: brim, v: 0.02 }, { y: base.y + 0.022, rx: brim, v: 0.04 }, { y: base.y + 0.024, rx: r, v: 0.06 },
    { y: base.y + height * 0.33, rx: r * 0.96, v: 0.36 }, { y: base.y + height * 0.66, rx: r * 1.02, v: 0.68 }, { y: base.y + height, rx: r * flare, v: 0.98 }, { y: base.y + height + 0.001, rx: r * 0.2, v: 1 },
  ].map(h => ({ ...h, x: base.x, z: base.z })), w, tile, { segs: 12, cap: 'end' });
}
