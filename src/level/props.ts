/**
 * Things that turn up in more than one place. Each stands on the origin of the brush it gets, facing +Z, and is a bit wrong:
 * nothing is quite upright, round or the right size.
 */
import type { MaterialId, Vec3 } from '../contracts.ts';
import { Rng, TAU } from '../math.ts';
import { add, mix, mul, norm, spline, v } from './geo.ts';
import { all, bend, bulge, jitter, lean, type Brush, type Look } from './kit.ts';

type Tint = readonly [number, number, number];

// ------------------------------------------------------------ plants
export function roundTree(b: Brush, rng: Rng, h: number, r: number, tint: Tint = [1, 1, 1]): void {
  const t = b.at(0, 0, 0, rng.range(0, TAU)).deform(bend(h * 1.4, rng.range(-0.25, 0.25)));
  t.with({ mat: 'bark', tex: 200 }).at(0, -60, 0).cyl(r * 0.2, r * 0.12, h * 0.75 + 60, 6, { bottom: false, lid: false });
  const leaves = t.with({ mat: 'leaves', tint, tex: 220, jag: 0.12, collide: false }), seed = rng.int(1, 999);
  leaves.at(0, h * 0.86, 0).ball(r, r * 0.62, r * 0.95, 7, 4, { lump: 0.13, seed });
  t.with({ draw: false }).at(0, h * 0.86, 0).ball(r * 0.96, r * 0.6, r * 0.92, 6, 3); // what you stand on is simpler than what you see
  if (rng.next() < 0.5) leaves.at(r * 0.62, h * 0.7, r * 0.25).ball(r * 0.55, r * 0.4, r * 0.55, 6, 3, { lump: 0.15, seed: rng.int(1, 999) });
}
export function pine(b: Brush, rng: Rng, h: number, r: number, o: { snow?: boolean; tint?: Tint } = {}): void {
  const whole = b.at(0, 0, 0, rng.range(0, TAU)).deform(bend(h, rng.range(-0.18, 0.18))), t = whole.with({ collide: false });
  whole.with({ draw: false }).at(0, h * 0.18, 0).cyl(r * 0.85, 0, h * 0.84, 5);
  whole.with({ draw: false }).at(0, -60, 0).cyl(r * 0.2, r * 0.2, h * 0.24 + 60, 4, { bottom: false, lid: false });
  t.with({ mat: 'bark' }).at(0, -60, 0).cyl(r * 0.2, r * 0.15, h * 0.3 + 60, 5, { bottom: false, lid: false });
  for (let i = 0; i < 3; i++) {
    const y = h * (0.2 + i * 0.25), k = 1 - i * 0.27;
    t.with({ mat: 'leaves', tint: o.tint ?? [0.62, 0.8, 0.72], tex: 220, jag: 0.12 }).at(0, y, 0, i * 0.5).cyl(r * k, r * k * 0.18 * (i === 2 ? 0 : 1), h * 0.36, 7);
    if (o.snow) t.with({ mat: 'snow' }).at(0, y + h * 0.13, 0, i * 0.5).cyl(r * k * 0.7, r * k * 0.16 * (i === 2 ? 0 : 1), h * 0.245, 7, { bottom: false });
  }
}
/** Somebody ran out of trees and cut some from a box. */
export function cardboardTree(b: Brush, h: number): void {
  const c = b.with({ mat: 'cardboard', tex: 300 });
  for (const s of [-1, 1]) {
    c.face([v(-h * 0.07, 0, 0), v(h * 0.07, 0, 0), v(h * 0.07, h * 0.35, 0), v(-h * 0.07, h * 0.35, 0)], v(0, 0, s));
    c.with({ mat: 'leaves', tint: [0.8, 1, 0.7] }).face([v(-h * 0.32, h * 0.3, 0), v(h * 0.3, h * 0.33, 0), v(h * 0.4, h * 0.6, 0), v(h * 0.22, h * 0.95, 0), v(-h * 0.12, h, 0), v(-h * 0.38, h * 0.7, 0)], v(0, 0, s));
  }
  c.at(0, 0, h * 0.02).tilt(-0.5).box(h * 0.05, h * 0.45, 6);
}
/** Cap is a proper floor; pass surface 'bounce' in `cap` to make it a trampoline. */
export function mushroom(b: Brush, h: number, r: number, cap: Partial<Look>, crook = 0.12): void {
  const m = b.deform(bend(h, crook));
  m.with({ mat: 'plaster', tint: [1, 0.96, 0.86], smooth: true }).lathe([[r * 0.36, -80], [r * 0.2, h * 0.5], [r * 0.24, h * 0.86]], 7);
  m.with({ mat: 'cardboard', shade: 0.6, tint: [1, 0.85, 0.8] }).lathe([[r * 0.22, h * 0.86], [r, h * 0.8]], 11);
  m.with({ smooth: true, tex: 300, ...cap }).lathe([[r, h * 0.8], [r * 1.02, h * 0.86], [r * 0.72, h * 0.97], [r * 0.3, h], [0, h]], 11);
}
/** Half-buried root vegetable, leaves up. */
export function carrot(b: Brush, h: number, mat: MaterialId = 'plaster', tint: Tint = [1, 0.5, 0.15]): void {
  const c = b.deform(all(bend(h, 0.22), jitter(h * 0.012)));
  c.with({ mat, tint, tex: 300 }).lathe([[h * 0.2, -100], [h * 0.27, h * 0.35], [h * 0.3, h * 0.62], [h * 0.22, h * 0.74], [h * 0.05, h * 0.76]], 9);
  for (let i = 0; i < 5; i++) c.with({ mat: 'leaves', collide: false, tex: 200 }).at(0, h * 0.74, 0, i * 1.26 + 0.3).tilt(-0.35 - (i % 2) * 0.25).box(h * 0.13, h * 0.42, h * 0.03, { top: [0.2, 1] });
}
export function pumpkin(b: Brush, r: number, tint: Tint = [1, 0.55, 0.12]): void {
  b.with({ draw: false }).at(0, r * 0.6, 0).ball(r * 0.95, r * 0.72, r * 0.95, 8, 4);
  b.with({ mat: 'plaster', tint, tex: 260, smooth: true, collide: false }).deform(p => { const a = Math.atan2(p.x, p.z), k = 1 - 0.1 * Math.abs(Math.sin(a * 3.5)); return v(p.x * k, p.y, p.z * k); }).at(0, r * 0.6, 0).ball(r, r * 0.72, r, 14, 6);
  b.with({ mat: 'bark' }).at(0, r * 1.22, 0).deform(bend(r * 0.5, 0.7)).cyl(r * 0.13, r * 0.08, r * 0.5, 5, { bottom: false });
}
export function bush(b: Brush, rng: Rng, r: number, tint: Tint = [0.9, 1, 0.85]): void {
  b.with({ mat: 'leaves', tint, jag: 0.14, collide: false }).at(0, r * 0.35, 0, rng.range(0, 6)).ball(r, r * 0.7, r * 0.85, 7, 4, { lump: 0.18, seed: rng.int(1, 999) });
}
export function boulder(b: Brush, rng: Rng, r: number, mat: MaterialId = 'rock'): void {
  const at = b.with({ mat, jag: 0.12 }).at(0, r * 0.35, 0, rng.range(0, 6)), ry = r * rng.range(0.6, 0.95), rz = r * rng.range(0.7, 1);
  at.with({ collide: false }).ball(r, ry, rz, 7, 4, { lump: 0.22, seed: rng.int(1, 999) });
  at.with({ draw: false }).ball(r * 0.97, ry * 0.97, rz * 0.97, 6, 3);
}
export function crystal(b: Brush, h: number, tint: Tint, tiltBy = 0.2): void {
  const c = b.tilt(tiltBy).with({ mat: 'ice', tint, grime: 0, jag: 0.16, tex: 200 });
  c.lathe([[h * 0.13, -h * 0.1], [h * 0.17, h * 0.65], [0, h]], 5);
}

// ------------------------------------------------------------ street furniture
/** Small round things are stood on and bumped into as a simple block; only the picture is round. */
function solid(b: Brush, w: number, h: number, d: number, z = 0, top = 1): Brush { b.with({ draw: false }).at(0, 0, z).box(w, h, d, { top: [top, top], bottom: false }); return b.with({ collide: false }); }

export function trafficCone(whole: Brush, h: number): void {
  const b = solid(whole, h * 0.66, h, h * 0.66, 0, 0.14);
  b.with({ mat: 'plaster', tint: [0.9, 0.35, 0.1] }).box(h * 0.8, h * 0.06, h * 0.8);
  const c = b.with({ mat: 'plaster', tint: [1, 0.42, 0.1], tex: h }).at(0, h * 0.06, 0);
  c.lathe([[h * 0.3, 0], [h * 0.225, h * 0.3]], 9);
  c.with({ tint: [1, 1, 1] }).lathe([[h * 0.225, h * 0.3], [h * 0.155, h * 0.56]], 9);
  c.lathe([[h * 0.155, h * 0.56], [h * 0.05, h * 0.94], [0, h * 0.94]], 9);
}
export function lamp(b: Brush, h: number, crook = 0.15): void {
  const l = b.with({ mat: 'metal', tint: [0.4, 0.5, 0.5] }).deform(bend(h, crook));
  l.at(0, -60, 0).cyl(16, 10, h + 60, 5, { bottom: false, lid: false });
  l.with({ collide: false }).at(0, h - 10, 50).tilt(0.15).box(34, 22, 150);
  l.with({ mat: 'gold', collide: false, grime: 0 }).at(0, h - 26, 70).box(26, 16, 80);
}
export function fence(b: Brush, length: number, rng: Rng): void {
  const f = b.with({ mat: 'planks', tex: 180, collide: false }), n = Math.max(2, Math.round(length / 130));
  for (let i = 0; i <= n; i++) f.at(-length / 2 + i * length / n, -40, 0).tilt(rng.range(-0.1, 0.1), rng.range(-0.12, 0.12)).box(22, 150 + rng.range(-20, 30), 18, { bottom: false });
  for (const y of [38, 78]) f.at(0, y, 0).tilt(0, rng.range(-0.02, 0.02)).box(length, 20, 10);
  // One thin plate is what you bump into.
  f.with({ draw: false, collide: true }).sheet(length, 110);
}
/** A pointing board with nothing written on it. */
export function signpost(b: Brush, arms: readonly number[]): void {
  b.with({ mat: 'bark' }).at(0, -40, 0).cyl(12, 9, 300, 5, { bottom: false });
  arms.forEach((yaw, i) => b.with({ mat: 'planks', tex: 170, collide: false }).at(0, 215 - i * 48, 0, yaw).prism([[-9, 0], [9, 0], [9, 130], [0, 168], [-9, 130]], 0, 40));
}
export function bench(b: Brush): void {
  const w = b.with({ mat: 'planks', tex: 160 });
  w.at(0, 42, 0).box(180, 10, 50); w.at(0, 60, -26).tilt(0.18).box(180, 42, 8);
  for (const x of [-70, 70]) b.with({ mat: 'metal', collide: false }).at(x, 0, 0).box(10, 44, 46);
}
/** Little flags on a line between two world-space points. Decoration only. */
export function bunting(b: Brush, from: Vec3, to: Vec3, sag: number, n: number): void {
  const f = b.with({ collide: false, grime: 0, mat: 'flag', tex: 160 }), side = norm(v(to.z - from.z, 0, from.x - to.x));
  const at = (t: number): Vec3 => add(mix(from, to, t), v(0, -4 * sag * t * (1 - t), 0));
  const colours: Tint[] = [[1, 0.45, 0.4], [1, 0.9, 0.4], [0.5, 0.8, 1], [0.7, 1, 0.5], [1, 0.6, 0.95]];
  for (let i = 0; i < n; i++) {
    const a = at((i + 0.1) / n), c = at((i + 0.9) / n), tip = add(mix(a, c, 0.5), v(0, -72, 0));
    for (const s of [-1, 1]) f.with({ tint: colours[i % colours.length]! }).face([a, c, tip], mul(side, s));
    const e = at((i + 1) / n), z = at(i / n);
    for (const s of [-1, 1]) f.with({ mat: 'rubber' }).face([z, e, add(e, v(0, 5, 0)), add(z, v(0, 5, 0))], mul(side, s));
  }
}
export function pole(b: Brush, h: number, r = 16, mat: MaterialId = 'planks', tint: Tint = [1, 1, 1]): void { b.with({ mat, tint }).at(0, -50, 0).cyl(r, r * 0.75, h + 50, 5, { bottom: false, lid: r > 20 ? {} : false }); }

// ------------------------------------------------------------ furniture, for places that should not have any
export function toilet(whole: Brush, tint: Tint = [1, 1, 1]): void {
  whole.with({ draw: false }).at(0, 84, -72).box(130, 110, 48, { bottom: false });
  const b = solid(whole, 104, 98, 104);
  const c = b.with({ mat: 'tiles', tint, tex: 500, smooth: true });
  c.lathe([[34, 0], [26, 18], [30, 45], [62, 86], [60, 100], [46, 100], [34, 70], [0, 58]], 8);
  c.with({ smooth: false }).at(0, 84, -72).box(130, 110, 48, { top: [1.06, 1.05] });
  b.with({ mat: 'plaster', tint: [0.75, 0.72, 0.68] }).at(0, 100, -44).tilt(1.45).box(108, 112, 8);
  b.with({ mat: 'gold', collide: false }).at(50, 170, -44).box(24, 8, 14);
}
export function sofa(whole: Brush, tint: Tint, w = 300): void {
  whole.with({ draw: false }).at(0, 0, -52).tilt(0.12).box(w, 145, 34, { bottom: false });
  const b = solid(whole, w + 40, 75, 122, 4), s = b.with({ mat: 'plaster', tint, tex: 180 });
  s.at(0, 12, 0).box(w, 45, 120); s.at(0, 50, -52).tilt(0.12).box(w, 95, 34, { top: [0.97, 0.7] });
  for (const k of [-1, 1]) { s.at(k * w / 2, 10, 4).box(40, 82, 124, { top: [1.15, 1] }); s.at(k * w * 0.23, 56, 8).box(w * 0.44, 22, 100, { top: [0.94, 0.92] }); }
}
export function fridge(b: Brush, h = 260, tint: Tint = [1, 1, 1]): void {
  const f = b.with({ mat: 'plaster', tint, tex: 300 }).deform(all(bulge(h, 0.05), lean(0.02, 0.01)));
  f.box(h * 0.46, h, h * 0.42); for (const [y, k] of [[0.35, 0.22], [0.7, 0.15]] as const) f.with({ mat: 'metal', collide: false }).at(h * 0.17, h * y, h * 0.22).box(8, h * k, 12);
  f.with({ mat: 'rubber', collide: false }).at(0, h * 0.62, h * 0.212).box(h * 0.45, 5, 3);
}
export function door(b: Brush, tint: Tint, ajar = 0): void {
  const f = b.with({ mat: 'planks', tint: [0.9, 0.85, 0.75] });
  for (const x of [-66, 66]) f.at(x, 0, 0).box(20, 236, 30);
  f.at(0, 226, 0).box(152, 22, 30);
  b.with({ mat: 'planks', tint, tex: 120 }).at(-56, 0, 0, ajar).at(56, 0, 0).box(110, 224, 9);
  b.with({ mat: 'gold', collide: false }).at(-56, 0, 0, ajar).at(98, 105, 0).box(12, 12, 34);
}
export function chair(whole: Brush, h: number, tint: Tint = [1, 1, 1]): void {
  const big = h > 400, b = big ? whole : solid(whole, h * 0.5, h * 0.515, h * 0.5);
  if (!big) whole.with({ draw: false }).at(0, h * 0.5, -h * 0.225).box(h * 0.5, h * 0.5, h * 0.06, { bottom: false });
  const c = b.with({ mat: 'planks', tint, tex: h * 0.8 }), t = h * 0.055, w = h * 0.45;
  for (const [x, z] of [[-1, 1], [1, 1]] as const) c.at(x * w / 2, 0, z * w / 2).tilt(-0.04 * z, 0.04 * x).box(t, h * 0.48, t);
  for (const x of [-1, 1]) c.at(x * w / 2, 0, -w / 2).tilt(0.03, 0.03 * x).box(t, h, t);
  c.at(0, h * 0.46, 0).box(w * 1.15, t, w * 1.15);
  for (const y of [0.66, 0.82]) c.at(0, h * y, -w / 2 - h * 0.015).box(w, h * 0.09, t * 0.7);
}
export function table(b: Brush, w: number, d: number, h: number, look: Partial<Look> = {}): void {
  const t = b.with({ mat: 'planks', tex: 260, ...look });
  t.at(0, h - h * 0.08, 0).box(w, h * 0.08, d);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) t.with({ collide: h > 130 }).at(x * w * 0.44, 0, z * d * 0.42).tilt(0.03 * z, -0.03 * x).box(h * 0.09, h * 0.93, h * 0.09, { top: [1.5, 1.5] });
}
export function tv(b: Brush, w: number): void {
  b.with({ mat: 'planks', tint: [0.6, 0.45, 0.4] }).box(w, w * 0.78, w * 0.6, { top: [0.96, 0.8] });
  b.with({ mat: 'screen', tex: w, grime: 0, collide: false }).at(-w * 0.08, w * 0.1, w * 0.302).tilt(-0.02).box(w * 0.7, w * 0.56, 10, { bottom: false });
  for (const s of [-1, 1]) b.with({ mat: 'metal', collide: false }).at(s * w * 0.06, w * 0.76, 0).tilt(0, -s * 0.5).box(5, w * 0.6, 5);
}
export function busStop(b: Brush): void {
  const m = b.with({ mat: 'metal', tint: [0.55, 0.65, 0.7] });
  for (const x of [-150, 150]) m.at(x, 0, -55).box(14, 250, 14);
  m.at(0, 246, 0).tilt(0.08).box(360, 14, 170);
  b.with({ mat: 'glass', tex: 260, grime: 0 }).at(0, 30, -55).sheet(290, 200);
  b.with({ mat: 'glass', tex: 260, grime: 0 }).at(-150, 30, 0, Math.PI / 2).sheet(110, 200);
  b.with({ mat: 'planks' }).at(20, 40, -30).box(200, 10, 44);
  pole(b.at(220, 0, 40), 280, 8, 'metal'); b.with({ mat: 'hazard', collide: false }).at(220, 230, 40, 0.4).box(74, 74, 8);
}
/** A rubber duck, about as long as `s`. */
export function duck(whole: Brush, s: number): void {
  const big = s > 1000, b = big ? whole : solid(whole, s * 0.6, s * 0.48, s * 0.84);
  if (!big) whole.with({ draw: false }).at(0, s * 0.46, s * 0.26).box(s * 0.36, s * 0.42, s * 0.36, { bottom: false });
  const d = b.with({ mat: 'plaster', tint: [1, 0.86, 0.15], smooth: true, tex: s, grime: 0, jag: 0.02 });
  d.at(0, s * 0.24, 0).ball(s * 0.36, s * 0.26, s * 0.5, 12, 6);
  d.at(0, s * 0.42, -s * 0.44).tilt(0.7).ball(s * 0.16, s * 0.05, s * 0.2, 7, 4);
  d.at(0, s * 0.66, s * 0.26).ball(s * 0.25, s * 0.24, s * 0.25, 10, 6);
  b.with({ mat: 'plaster', tint: [1, 0.45, 0.1], grime: 0, collide: s > 1000 }).at(0, s * 0.6, s * 0.52).ball(s * 0.13, s * 0.045, s * 0.13, 8, 3);
  for (const k of [-1, 1]) b.with({ mat: 'rubber', tint: [0.15, 0.13, 0.13], grime: 0, collide: false }).at(k * s * 0.15, s * 0.73, s * 0.43).ball(s * 0.045, s * 0.055, s * 0.035, 6, 4);
}
/** Open-topped tub on claw feet, inside at local y = h * 0.2 .. h. */
export function bathtub(whole: Brush, l: number, w: number, h: number): void {
  const b = l > 1000 ? whole : solid(whole, w * 0.95, h * 0.5, l * 0.95);
  const tub = b.with({ mat: 'tiles', tint: [1, 0.98, 0.95], tex: 420, smooth: false }), n = l > 1000 ? 20 : 12, t = 0.9;
  const at = (i: number, k: number, y: number): Vec3 => {
    const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), q = 0.45; // rounded oblong
    return v(Math.sign(c) * Math.abs(c) ** q * w / 2 * k, y, Math.sign(s) * Math.abs(s) ** q * l / 2 * k);
  };
  const row = (r: number): { k: number; y: number } => [{ k: 0.55, y: h * 0.12 }, { k: 0.86, y: h * 0.3 }, { k: 1, y: h * 0.96 }, { k: 1.09, y: h }, { k: 1.07, y: h * 1.05 }, { k: t, y: h * 1.03 }, { k: 0.8, y: h * 0.36 }, { k: 0.5, y: h * 0.2 }][r]!;
  tub.patch(n, 7, (i, j) => at(i % n, row(j).k, row(j).y), (p, _i, j) => (j < 3 ? v(p.x, -h * 0.4, p.z) : j === 3 ? v(p.x, 0, p.z) : j === 4 ? v(0, 1, 0) : v(-p.x, h * 0.4, -p.z)));
  const ring = (k: number, y: number): Vec3[] => Array.from({ length: n }, (_, i) => at(i, k, y));
  tub.face(ring(0.5, h * 0.2), v(0, 1, 0)); tub.face(ring(0.55, h * 0.12), v(0, -1, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.with({ mat: 'gold' }).at(x * w * 0.3, -h * 0.25, z * l * 0.32).box(w * 0.1, h * 0.5, w * 0.1, { top: [1.8, 1.8] });
}
export function tap(b: Brush, s: number): void {
  const m = b.with({ mat: 'metal', tex: 300, smooth: true, grime: 0 });
  m.tube(spline([v(0, 0, 0), v(0, s * 0.7, 0), v(0, s, s * 0.25), v(0, s * 0.95, s * 0.6), v(0, s * 0.7, s * 0.68)], 3), s * 0.1, 8);
  for (const k of [-1, 1]) {
    m.with({ smooth: false }).at(k * s * 0.42, 0, 0).cyl(s * 0.08, s * 0.06, s * 0.36, 7);
    for (const a of [0.3, 1.87]) b.with({ mat: 'metal', tint: k < 0 ? [1, 0.55, 0.5] : [0.55, 0.7, 1], grime: 0 }).at(k * s * 0.42, s * 0.36, 0, a).box(s * 0.36, s * 0.07, s * 0.09);
  }
}
export function barrel(b: Brush, h: number, mat: MaterialId = 'planks'): void { b.with({ mat, tex: 160 }).lathe([[h * 0.3, 0], [h * 0.37, h * 0.5], [h * 0.3, h], [0, h]], 8); }
/** Not an entity: nailed to the ground, for stacking scenery. */
export function deadCrate(b: Brush, s: number, mat: MaterialId = 'planks'): void { b.with({ mat, tex: s }).box(s, s, s); }
/** What an empty star is: a gold-lipped plinth with a star-shaped nothing on it. Top at local y = 96. The foot is a step, not a slope: feet slip on slopes. */
export function pedestal(b: Brush): void {
  const m = b.with({ mat: 'marble', tex: 300 });
  m.cyl(186, 186, 28, 10); m.at(0, 28, 0).cyl(130, 112, 54, 10); m.with({ mat: 'gold' }).at(0, 82, 0).cyl(150, 150, 14, 10);
  const pt = (i: number): Vec3 => { const r = i % 2 ? 42 : 100, a = i / 10 * TAU; return v(Math.sin(a) * r, 97.5, Math.cos(a) * r); };
  for (let i = 0; i < 10; i++) b.with({ mat: 'rubber', shade: 0.25, collide: false }).face([v(0, 97.5, 0), pt(i), pt(i + 1)], v(0, 1, 0));
}
/** Rope or cable: two crossed ribbons, decoration only. */
export function rope(b: Brush, from: Vec3, to: Vec3, sag: number, r = 7, mat: MaterialId = 'rubber'): void {
  const n = 8, pts = Array.from({ length: n + 1 }, (_, i) => add(mix(from, to, i / n), v(0, -4 * sag * (i / n) * (1 - i / n), 0)));
  b.with({ mat, collide: false, grime: 0 }).tube(pts, r, 3, { caps: false });
}
/**
 * A road tunnel that somebody has painted on a wall. The wall is a sheet of paper as far as physics goes: it holds until about 210, and then it is a tunnel.
 * Whoever puts one up puts something behind it for those who come through.
 */
export function paintedTunnel(b: Brush, w: number, h: number, tint: Tint): void {
  b.with({ mat: 'brick', tint, tex: 320 }).sheet(w, h);
  const paint = b.with({ collide: false, grime: 0.15 }), arch = (r: number, up: number, z: number, look: Partial<Look>): void => paint.with(look).face([[-1, 0], [1, 0], [1, 0.58], [0.72, 0.86], [0, 1], [-0.72, 0.86], [-1, 0.58]].map(([x, y]) => v(x! * r, y! * up, z)), v(0, 0, 1));
  arch(200, 440, 3, { mat: 'rock', tint: [1.1, 1.05, 1] }); arch(160, 385, 5, { mat: 'rubber', shade: 0.12 });
  // The road goes in, and gets smaller. Light at the end.
  const strip = (x0: number, y0: number, x1: number, y1: number, z: number, look: Partial<Look>): void => paint.with(look).face([v(-x0, y0, z), v(x0, y0, z), v(x1, y1, z), v(-x1, y1, z)], v(0, 0, 1));
  strip(140, 0, 26, 170, 7, { mat: 'concreteDark', tex: 300 }); for (const [y, u, k] of [[8, 44, 9], [66, 92, 6], [108, 124, 4], [138, 148, 2.5]] as const) strip(k, y, k * 0.75, u, 9, { mat: 'plaster' });
  paint.with({ mat: 'plaster', tint: [0.75, 0.95, 1] }).face([[-24, 170], [24, 170], [24, 192], [13, 208], [-13, 208], [-24, 192]].map(([x, y]) => v(x!, y!, 7)), v(0, 0, 1));
}
/** Letterless gravestone. */
export function grave(b: Brush, rng: Rng): void {
  b.with({ mat: 'rock' }).tilt(rng.range(-0.2, 0.2), rng.range(-0.15, 0.15)).at(0, -30, 0).prism([[-45, -11], [45, -11], [45, 11], [-45, 11]], 0, 140 + rng.range(-20, 40), { top: 0.8 });
}
export function gnome(b: Brush, s: number, hat: Tint): void {
  b.with({ mat: 'plaster', tint: [0.4, 0.5, 0.85] }).cyl(s * 0.26, s * 0.18, s * 0.42, 7);
  b.with({ mat: 'flesh', tint: [1.2, 1, 0.9], collide: false }).at(0, s * 0.5, 0).ball(s * 0.17, s * 0.16, s * 0.17, 7, 4);
  b.with({ mat: 'plaster', collide: false }).at(0, s * 0.4, s * 0.07).ball(s * 0.15, s * 0.17, s * 0.13, 6, 3);
  b.with({ mat: 'plaster', tint: hat, collide: false }).at(0, s * 0.57, 0).deform(bend(s * 0.45, 0.4)).cyl(s * 0.2, 0, s * 0.45, 7);
}
export function palm(b: Brush, rng: Rng, h: number): void {
  const t = b.at(0, 0, 0, rng.range(0, TAU)).deform(bend(h, 0.45)); t.with({ mat: 'bark', tint: [1.2, 1.1, 0.9] }).at(0, -60, 0).cyl(34, 20, h + 60, 6, { bottom: false }); t.with({ draw: false }).at(0, h - 60, 0).cyl(130, 170, 60, 6);
  for (let i = 0; i < 7; i++) t.with({ mat: 'leaves', collide: false, tint: [0.9, 1.1, 0.6] }).at(0, h - 8, 0, i * TAU / 7).tilt(0.15).sweep([v(0, 0, 0), v(0, 60, h * 0.24), v(0, 10, h * 0.46), v(0, -110, h * 0.6)], [[-34, 0], [0, 14], [34, 0], [0, 6]], { grow: k => 1.15 - k, caps: false });
  for (const a of [0, 2, 4]) t.with({ mat: 'bark', shade: 0.7, collide: false }).at(Math.sin(a) * 30, h - 30, Math.cos(a) * 30).ball(24, 24, 24, 6, 4);
}
/**
 * A bottle that fell over and what ran out of it: 'sticky', about 270 across, its flat side at local x = -232. Nothing slides on glue, so
 * every jump off it is on time; with something solid at its back it is the quickest way in the game to get fast.
 */
export function glueSpill(b: Brush): void {
  b.with({ mat: 'gum', surface: 'sticky', tint: [1, 1, 0.92], tex: 420 }).at(0, -30, 0).prism([[-230, -170], [-90, -300], [120, -260], [290, -90], [310, 130], [130, 270], [-120, 290], [-232, 120]], 0, 38, { top: 0.94, bottom: false });
  const bottle = b.at(330, 95, 60, -0.5).tilt(0, Math.PI / 2 - 0.05);
  bottle.with({ mat: 'plaster' }).lathe([[0, -330], [95, -330], [95, 60], [34, 130]], 10); bottle.with({ mat: 'plaster', tint: [1, 0.45, 0.15] }).lathe([[38, 126], [30, 150], [8, 260], [0, 260]], 8);
}
