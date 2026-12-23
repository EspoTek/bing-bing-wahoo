/** From a description of a body to a finished puppet: bones, flesh, face. Clothes come from wardrobe.ts (or your own lofts). */
import { BufferGeometry, type Material } from 'three';
import { makeJankMaterial, type JankOptions } from '../../render/materials.ts';
import { Atlas, type TileSet } from './atlas.ts';
import { alongChain, MeshBuilder, type LoftOptions, type Ring, type Weights } from './build.ts';
import { Face, NEUTRAL, type FaceSpec } from './face.ts';
import { HeadSurface, type HeadSpec } from './head.ts';
import type { ChainDef } from './loose.ts';
import { clamp, lerp, smoothstep } from '../../math.ts';
import type { V3 } from './math.ts';
import { Puppet, type Director } from './puppet.ts';
import { Rig, type BoneDef } from './rig.ts';

export interface BodySpec {
  /** Heights of the trunk bones. */
  hips: number; spine: number; chest: number; neck: number; head: number;
  /** Outline of the trunk from crotch to neck: height, half width, half depth, and how far forward its middle sits. */
  torso: readonly { y: number; rx: number; rz: number; z?: number }[];
  /** Height and strength of the two lumps at the back. */
  bum: { y: number; size: number };
  /** Height of the middle of the belly. */
  belly: number;
  shoulder: { x: number; y: number };
  arm: { upper: number; fore: number; r: readonly [shoulder: number, elbow: number, wrist: number] };
  /** 1 = normal for a man of 1.6 m. */
  hand: number;
  hip: number; knee: number; ankle: number;
  leg: readonly [hip: number, knee: number, ankle: number];
}

export interface FigureSpec {
  /** Needs at least: torso, skin, armL, armR, legL, legR, face, mouth, tooth, gold, eye, iris, lid, hair, tongue (nail too, with a nose nail). */
  tiles: TileSet;
  body: BodySpec;
  head: HeadSpec;
  face: FaceSpec & {
    nose: { el: number; length: number; r: number; droop: number; nail: boolean };
    brows: { inner: number; outer: number; el: number; r: number };
    ears: { az: number; el: number; size: number; /** 0 flat against the head, 1 like open doors. */ flare?: number };
  };
  /** Bones for clothes and hair, after the body's own. */
  bones?: readonly BoneDef[];
  chains?: readonly ChainDef[];
  /** Build clothes, hats, shoes... */
  dress(f: Figure): void;
  material?: Omit<JankOptions, 'map' | 'vertexColors'>;
}

const mirrored = (v: V3): V3 => [-v[0], v[1], v[2]];

/** Rough place of a direction on the skull, `off` metres from it; bind positions of features only have to be near. */
export function onHead(h: HeadSpec, az: number, el: number, off = 0): V3 {
  const x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
  return [h.centre[0] + x * (h.radii[0] + off), h.centre[1] + y * (h.radii[1] + off), h.centre[2] + z * (h.radii[2] + off)];
}

function bonesOf(spec: FigureSpec): BoneDef[] {
  const { body: b, head, face } = spec;
  const bones: BoneDef[] = [
    { name: 'hips', parent: null, at: [0, b.hips, 0] },
    { name: 'bumL', parent: 'hips', at: [0.085, b.bum.y, -0.07] },
    { name: 'bumR', parent: 'hips', at: [-0.085, b.bum.y, -0.07] },
    { name: 'spine', parent: 'hips', at: [0, b.spine, 0] },
    { name: 'belly', parent: 'spine', at: [0, b.belly, 0.05] },
    { name: 'chest', parent: 'spine', at: [0, b.chest, 0] },
    { name: 'neck', parent: 'chest', at: [0, b.neck, 0] },
    { name: 'head', parent: 'neck', at: [0, b.head, 0] },
  ];
  const f = b.hand;
  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    const y = b.shoulder.y, x0 = b.shoulder.x, x1 = x0 + b.arm.upper, x2 = x1 + b.arm.fore;
    bones.push({ name: `arm${side}`, parent: 'chest', at: [s * x0, y, 0] }, { name: `fore${side}`, parent: `arm${side}`, at: [s * x1, y, 0] }, { name: `hand${side}`, parent: `fore${side}`, at: [s * x2, y, 0] });
    const finger = (name: string, at: V3, mid: V3) => bones.push(
      { name: `${name}1${side}`, parent: `hand${side}`, at: [s * at[0], at[1], at[2]], inherit: true },
      { name: `${name}2${side}`, parent: `${name}1${side}`, at: [s * mid[0], mid[1], mid[2]], inherit: true });
    finger('thumb', [x2 + 0.045 * f, y - 0.005, 0.055 * f], [x2 + 0.085 * f, y - 0.01, 0.105 * f]);
    finger('index', [x2 + 0.135 * f, y, 0.05 * f], [x2 + 0.2 * f, y, 0.057 * f]);
    finger('middle', [x2 + 0.145 * f, y, 0], [x2 + 0.215 * f, y, 0]);
    finger('little', [x2 + 0.13 * f, y, -0.05 * f], [x2 + 0.19 * f, y, -0.058 * f]);
    bones.push({ name: `leg${side}`, parent: 'hips', at: [s * b.hip, b.hips - 0.03, 0] }, { name: `shin${side}`, parent: `leg${side}`, at: [s * b.hip, b.knee, 0] }, { name: `foot${side}`, parent: `shin${side}`, at: [s * b.hip, b.ankle, 0] });
    const m = s === 1 ? (v: V3) => v : mirrored, eye = onHead(head, face.eyes.az, face.eyes.el, face.eyes.r * 0.28);
    const onFace = (name: string, parent: string, at: V3) => bones.push({ name: `${name}${side}`, parent, at: m(at), inherit: true });
    onFace('eye', 'head', eye); onFace('pupil', `eye${side}`, eye); onFace('lidTop', `eye${side}`, eye); onFace('lidBot', `eye${side}`, eye);
    const lift = face.eyes.r * 0.75;
    onFace('browIn', 'head', onHead(head, face.brows.inner, face.brows.el, lift)); onFace('browOut', 'head', onHead(head, face.brows.outer, face.brows.el, lift));
    onFace('ear', 'head', onHead(head, face.ears.az, face.ears.el));
  }
  const nose = onHead(head, 0, face.nose.el, -0.02), l = face.nose.length, dr = Math.sin(face.nose.droop), dz = Math.cos(face.nose.droop);
  bones.push({ name: 'noseA', parent: 'head', at: nose, inherit: true }, { name: 'noseB', parent: 'noseA', at: [0, nose[1] - dr * l * 0.5, nose[2] + dz * l * 0.5], inherit: true });
  const lip = onHead(head, 0, head.mouthEl);
  bones.push({ name: 'tongueA', parent: 'head', at: [0, lip[1], lip[2] - 0.14], inherit: true }, { name: 'tongueB', parent: 'tongueA', at: [0, lip[1], lip[2]], inherit: true }, { name: 'tongueC', parent: 'tongueB', at: [0, lip[1] - 0.02, lip[2] + 0.05], inherit: true });
  return [...bones, ...(spec.bones ?? [])];
}

/** Everything a dressmaker needs: the mesh so far, the body's outline, and which bones the trunk follows where. */
export class Figure {
  readonly builder: MeshBuilder;
  readonly body: BodySpec;
  constructor(readonly spec: FigureSpec, readonly rig: Rig, readonly atlas: Atlas) {
    this.builder = new MeshBuilder(rig, atlas);
    this.body = spec.body;
  }

  /** The trunk's outline at a height. */
  outline(y: number): { rx: number; rz: number; z: number } {
    const t = this.body.torso;
    if (y <= t[0]!.y) return { z: 0, ...t[0]! };
    for (let i = 1; i < t.length; i++) if (y <= t[i]!.y) {
      const a = t[i - 1]!, b = t[i]!, k = (y - a.y) / (b.y - a.y);
      return { rx: lerp(a.rx, b.rx, k), rz: lerp(a.rz, b.rz, k), z: lerp(a.z ?? 0, b.z ?? 0, k) };
    }
    return { z: 0, ...t[t.length - 1]! };
  }

  /** Two cheeks at the back, low down. Angles: 0 = own left, PI/2 = front. */
  private cheeks(angle: number, y: number): number {
    const { bum } = this.body;
    const side = Math.sin(angle) < 0 ? Math.max(0, 1 - Math.pow((Math.abs(Math.cos(angle)) - 0.5) / 0.5, 2)) : 0;
    return 1 + bum.size * side * smoothstep(0.13, 0.02, Math.abs(y - bum.y));
  }

  trunkWeights = (x: number, y: number, z: number): Weights => {
    const b = this.body, o = this.outline(y);
    const base = alongChain(y, [0, b.spine, b.chest, b.neck], ['hips', 'spine', 'chest', 'neck'], 0.13);
    const belly = 0.92 * smoothstep(0.05, 0.75, (z - o.z) / o.rz) * smoothstep(0.2, 0.05, Math.abs(y - b.belly));
    const bum = 0.6 * smoothstep(0, 0.7, (o.z - z) / o.rz) * smoothstep(0.15, 0.01, Math.abs(y - b.bum.y)), left = smoothstep(-0.035, 0.035, x);
    const rest = 1 - belly - bum;
    const all = [...base.map(([n, k]) => [n, k * rest] as const), ['belly', belly] as const, ['bumL', bum * left] as const, ['bumR', bum * (1 - left)] as const];
    return all.sort((p, q) => q[1] - p[1]).slice(0, 4);
  };

  /** Part of the trunk's surface, `gap(y)` metres off it: the trunk itself, a vest, a waistband, a tutu. */
  shell(heights: readonly number[], gap: number | ((y: number, angle: number) => number), options: Omit<LoftOptions, 'segs' | 'shape' | 'arc' | 'u'> & { segs?: number; arc?: readonly [number, number]; weights?: Ring['w'] }): void {
    const y0 = heights[0]!, y1 = heights[heights.length - 1]!, { arc = [-Math.PI / 2, Math.PI * 1.5], segs = 14, weights = this.trunkWeights } = options;
    const g = typeof gap === 'number' ? () => gap : gap;
    this.builder.loft(heights.map((y): Ring => {
      const o = this.outline(y);
      return { at: [0, y, o.z], a: [o.rx, 0, 0], b: [0, 0, o.rz], w: weights, v: (y - y0) / (y1 - y0), tint: lerp(0.86, 1, smoothstep(y0, y0 + 0.12, y)) };
    }), { ...options, arc, segs, u: [1, 0], shape: (angle, i) => { const y = heights[i]!, o = this.outline(y); return this.cheeks(angle, y) + g(y, angle) / ((o.rx + o.rz) / 2); } });
  }

  // ---- flesh

  buildBody(): void {
    const { body: b, builder } = this;
    const t = b.torso;
    this.shell(t.map(r => r.y), 0, { tile: 'torso', cap: 'both' });
    for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
      const y = b.shoulder.y, x0 = b.shoulder.x, x1 = x0 + b.arm.upper, x2 = x1 + b.arm.fore, [r0, r1, r2] = b.arm.r;
      const armWeights = (x: number): Weights => alongChain(Math.abs(x), [0, x0 - 0.02, x1, x2], ['chest', `arm${side}`, `fore${side}`, `hand${side}`], 0.11);
      const at = (x: number, r: number) => ({ at: [s * x, y, 0] as V3, r });
      builder.tube([at(x0 - 0.11, r0 * 0.8), at(x0 - 0.03, r0 * 1.1), at(x0 + 0.04, r0), at(lerp(x0, x1, 0.55), lerp(r0, r1, 0.7)), at(x1 - 0.045, r1), at(x1, r1 * 1.06), at(x1 + 0.045, r1), at(lerp(x1, x2, 0.45), (r1 + r2) / 2 * 1.12), at(x2 - 0.03, r2), at(x2 + 0.03, r2 * 1.05)], [0, 1, 0], armWeights, { tile: `arm${side}`, segs: 7, cap: 'end' });
      this.hand(s, side, x2, y);
      const [l0, l1, l2] = b.leg, hipY = b.hips - 0.03, legAt = (h: number, r: number) => ({ at: [s * b.hip, h, 0] as V3, r });
      const legWeights = (_x: number, h: number): Weights => alongChain(-h, [-b.hips - 1, -hipY, -b.knee, -b.ankle], ['hips', `leg${side}`, `shin${side}`, `foot${side}`], 0.07);
      builder.tube([legAt(hipY + 0.05, l0 * 0.9), legAt(hipY, l0), legAt(lerp(hipY, b.knee, 0.6), lerp(l0, l1, 0.65)), legAt(b.knee + 0.03, l1), legAt(b.knee, l1 * 1.06), legAt(b.knee - 0.03, l1), legAt(lerp(b.knee, b.ankle, 0.6), lerp(l1, l2, 0.4) * 1.1), legAt(b.ankle, l2), legAt(b.ankle - 0.03, l2)], [0, 0, 1], legWeights, { tile: `leg${side}`, segs: 7 });
    }
  }

  private hand(s: number, side: 'L' | 'R', x: number, y: number): void {
    const f = this.body.hand, { builder } = this;
    const palm = [[`hand${side}`, 1]] as Weights;
    builder.blob([s * (x + 0.08 * f), y, 0], [0.092 * f, 0.042 * f, 0.082 * f], palm, { tile: 'skin', segs: 8, rings: 5, bulge: (px, py) => 1 + 0.12 * Math.max(0, -py) * (1 - Math.abs(px)) });
    const finger = (name: string, long: number, r: number) => {
      const a = this.rig.bind[this.rig.id(`${name}1${side}`)]!, m = this.rig.bind[this.rig.id(`${name}2${side}`)]!;
      const dx = m.x - a.x, dy = m.y - a.y, dz = m.z - a.z, l = Math.hypot(dx, dy, dz);
      const p = (t: number, k: number) => ({ at: [a.x + dx * t, a.y + dy * t, a.z + dz * t] as V3, r: r * k * f });
      const w = (vx: number, vy: number, vz: number): Weights => alongChain(((vx - a.x) * dx + (vy - a.y) * dy + (vz - a.z) * dz) / l, [-0.1, 0, l], [`hand${side}`, `${name}1${side}`, `${name}2${side}`], 0.03 * f);
      builder.tube([p(-0.35, 0.95), p(0.7, 0.98), p(1, 1.06), p(1.3, 0.96), p(1 + long * 0.8, 1), p(1 + long * 1.12, 0.6)], [0, 1, 0], w, { tile: 'skin', segs: 5, cap: 'end' });
    };
    finger('thumb', 0.85, 0.03); finger('index', 0.95, 0.028); finger('middle', 1, 0.029); finger('little', 0.95, 0.0265);
  }

  buildFace(): HeadSurface {
    const { builder: b, rig, spec } = this, { head, face } = spec;
    const surface = new HeadSurface(b, head, NEUTRAL);
    const from = b.vertexCount;
    const at = (name: string): V3 => { const p = rig.bind[rig.id(name)]!; return [p.x, p.y, p.z]; };

    // Nose: a thumb.
    const base = at('noseA'), { length: l, r, droop, nail } = face.nose, dy = -Math.sin(droop), dz = Math.cos(droop);
    const noseWeights = (_x: number, y: number, z: number): Weights => alongChain((y - base[1]) * dy + (z - base[2]) * dz, [0, l * 0.5], ['noseA', 'noseB'], l * 0.5);
    const np = (t: number, k: number, up = 0) => ({ at: [0, base[1] + dy * l * t + up, base[2] + dz * l * t] as V3, r: [r * k, r * k * 0.95] as const });
    b.tube([np(-0.1, 1.25), np(0.12, 1.02), np(0.38, 0.95), np(0.5, 0.88), np(0.64, 1.02), np(0.82, 1.14), np(0.96, 0.92), np(1.05, 0.5), np(1.08, 0.15)], [0, 1, 0], noseWeights, { tile: 'nose', segs: 9, cap: 'end' });
    // Ears.
    for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
      const e = at(`ear${side}`), z = face.ears.size, { flare = 0 } = face.ears;
      b.blob([e[0] + s * lerp(0.012, 0.045 * z, flare), e[1], e[2] - 0.02 * flare], [lerp(0.03, 0.062, flare) * z, 0.062 * z, lerp(0.045, 0.02, flare) * z], [[`ear${side}`, 1]], { tile: 'lid', segs: 7, rings: 5, bulge: (x, y) => 1 + 0.25 * y + (x * s > 0.5 ? -0.25 : 0) });
    }
    // Lids: half shells that turn about the eye.
    const er = face.eyes.r;
    for (const side of ['L', 'R'] as const) for (const [name, dir, size] of [[`lidTop${side}`, 1, 1.09], [`lidBot${side}`, -1, 1.065]] as const) {
      const c = at(name), R = er * size, w = [[name, 1]] as Weights;
      b.loft([0, 0.12, 0.5, 1].map((t): Ring => {
        const a = (t * Math.PI) / 2, q = Math.max(Math.cos(a), 0.02) * R;
        return { at: [c[0], c[1] + dir * Math.sin(a) * R, c[2]], a: [q, 0, 0], b: [0, 0, q], w, v: t, tint: t === 0 ? 0.55 : 1 };
      }), { tile: 'lid', segs: 10 });
    }
    surface.alsoFlesh(from, b.vertexCount);
    if (nail) b.blob([0, base[1] + dy * l * 0.93 + r * 0.42, base[2] + dz * l * 0.93 + r * 0.72], [r * 0.62, r * 0.6, r * 0.26], [['noseB', 1]], { tile: 'nail', segs: 8, rings: 5 });

    for (const side of ['L', 'R'] as const) {
      const c = at(`eye${side}`), eye = `eye${side}`;
      b.blob(c, [er, er, er], [[eye, 1]], { tile: 'eye', segs: 10, rings: 7 });
      // The bead: concentric bands, painted as rows.
      const pr = er * 0.5;
      b.loft([0.02, 0.55, 1].map((t): Ring => ({ at: [c[0], c[1], c[2] + Math.sqrt(er * er * 1.09 - pr * pr * t * t) + (t === 1 ? -0.006 : 0)], a: [pr * t, 0, 0], b: [0, pr * t, 0], w: [[`pupil${side}`, 1]], v: 1 - t })), { tile: 'iris', segs: 10 });
      // What the eye hangs on when it leaves the head.
      const root = onHead(head, face.eyes.az, face.eyes.el, -0.07), s = side === 'L' ? 1 : -1, sr = er * 0.3;
      const from3: V3 = [root[0] * s, root[1], root[2]];
      b.tube([0, 0.35, 0.7, 1].map(t => ({ at: [lerp(from3[0], c[0], t), lerp(from3[1], c[1], t), lerp(from3[2], c[2], t)] as V3, r: sr * (1 + 0.25 * Math.sin(t * 9)) })), [0, 1, 0],
        (_x, _y, z) => { const t = clamp((z - from3[2]) / (c[2] - from3[2]), 0, 1); return [['head', 1 - t], [eye, t]]; }, { tile: 'tongue', segs: 5 });
      // Brow: a caterpillar.
      const i = at(`browIn${side}`), o = at(`browOut${side}`), br = face.brows.r;
      b.tube([-0.3, 0, 0.35, 0.7, 1, 1.3].map((t, n) => ({ at: [lerp(i[0], o[0], t), lerp(i[1], o[1], t) + 0.012 * Math.sin(clamp(t, 0, 1) * Math.PI), lerp(i[2], o[2], t)] as V3, r: [br * [0.35, 0.95, 1.15, 1, 0.75, 0.2][n]! * 0.8, br * [0.35, 0.95, 1.15, 1, 0.75, 0.2][n]!] as const })), [0, 1, 0],
        x => { const t = clamp((x - i[0]) / (o[0] - i[0]), 0, 1); return [[`browIn${side}`, 1 - t], [`browOut${side}`, t]]; }, { tile: 'hair', segs: 6, cap: 'both' });
    }
    // Tongue.
    const ta = at('tongueA'), tb = at('tongueB'), tc = at('tongueC');
    const tz = (z: number, y: number, w: number) => ({ at: [0, y, z] as V3, r: [w, 0.016] as const });
    b.tube([tz(ta[2] - 0.02, ta[1], 0.03), tz(ta[2] + 0.05, ta[1], 0.045), tz(tb[2] - 0.02, tb[1], 0.05), tz(tb[2] + 0.02, tb[1], 0.05), tz(tc[2], tc[1], 0.048), tz(tc[2] + 0.05, tc[1] - 0.015, 0.04), tz(tc[2] + 0.075, tc[1] - 0.022, 0.018)], [0, 1, 0],
      (_x, _y, z) => alongChain(z, [ta[2] - 1, tb[2], tc[2]], ['tongueA', 'tongueB', 'tongueC'], 0.05), { tile: 'tongue', segs: 6, cap: 'both' });
    return surface;
  }
}

/** All that people of one look have in common. */
interface Mould { bones: readonly BoneDef[]; material: Material; geometry: BufferGeometry; surface: HeadSurface }
const moulds = new WeakMap<FigureSpec, Mould>();

/**
 * Everything about a look that takes time: the sheet, and the mesh. Stops for breath every few milliseconds. Once it has run to the end, characters
 * with this look are made in no time; buildPuppet() runs it by itself if nobody has.
 */
export function* prepare(spec: FigureSpec): Generator<void, void> {
  if (moulds.has(spec)) return;
  const atlas = new Atlas(spec.tiles);
  yield* atlas.paint();
  const bones = bonesOf(spec), figure = new Figure(spec, new Rig(bones), atlas);
  figure.buildBody();
  const surface = figure.buildFace();
  yield;
  spec.dress(figure);
  yield;
  const geometry = figure.builder.finish();
  surface.update(geometry, NEUTRAL);
  const material = makeJankMaterial({ jitter: 0.35, affine: 0.15, shine: 0.35, ...spec.material, map: atlas.texture, vertexColors: true });
  moulds.set(spec, { bones, material, geometry, surface });
}

/** Build a character. Those made from the same spec object share one texture, one material, and whatever of the mesh the face does not change. */
export function buildPuppet(spec: FigureSpec, director: Director): Puppet {
  for (const _ of prepare(spec)) { /* all at once */ }
  const mould = moulds.get(spec)!, rig = new Rig(mould.bones), surface = mould.surface.twin(), geometry = new BufferGeometry();
  for (const name of ['uv', 'skinIndex', 'skinWeight']) geometry.setAttribute(name, mould.geometry.getAttribute(name));
  for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, mould.geometry.getAttribute(name).clone());
  geometry.setIndex(mould.geometry.index);
  return new Puppet({ rig, geometry, material: mould.material, face: new Face(rig, surface, geometry, spec.face), surface, chains: spec.chains ?? [] }, director);
}
