/**
 * The head: one skin whose pole is the MOUTH. The lips are the first ring, the other rings run from the lips over the face to the back
 * of the skull. So the mouth can take any shape and any width (a grin can go all the way round to the ears) and the
 * rest of the face stretches after it like rubber, without the mesh ever folding. Rewritten on the CPU, but only when the face changes.
 */
import { Vector3, type BufferAttribute, type BufferGeometry } from 'three';
import type { MeshBuilder } from './build.ts';
import type { FaceParams } from './face.ts';
import { clamp, lerp, seeded, smooth, smoothstep } from '../../math.ts';
import type { V3 } from './math.ts';

export interface HeadSpec {
  /** Centre of the skull and its half sizes, bind pose. */
  centre: V3; radii: V3;
  /** Potato-ness. Directions as azimuth (0 = front, + = own left) and elevation, radians. amp is a fraction of the radius. */
  lumps: readonly { az: number; el: number; amp: number; sharp: number }[];
  /** Elevation of the mouth. */
  mouthEl: number;
  /** Metres the jaw drops at jaw = 1. */
  jawDrop: number;
  teeth: { top: number; bottom: number; /** Indices along the top row. */ gold?: readonly number[]; missing?: readonly number[] };
  lipTint: V3;
}

const N = 24;          // points around the lips
const LIP = 3;         // rings that make the lip
const RINGS = 9;       // rings from the lip to just before the back of the skull
const SKIN = N * (LIP + RINGS) + 1;
const CAVITY = N * 3 + 1;

/** Tile coordinates of a direction on the face: distance and angle from the mouth, so there is no seam anywhere. */
export function faceUV(mouthEl: number, az: number, el: number): [number, number] {
  const [psi, phi] = polar(mouthEl, az, el);
  return [0.5 + 0.5 * (psi / Math.PI) * Math.cos(phi), 0.5 + 0.5 * (psi / Math.PI) * Math.sin(phi)];
}
function polar(mouthEl: number, az: number, el: number): [number, number] {
  const x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
  const cu = Math.cos(mouthEl), su = Math.sin(mouthEl);
  return [Math.acos(clamp(y * su + z * cu, -1, 1)), Math.atan2(y * cu - z * su, x)];
}

const ringT = (k: number): number => Math.pow((k + 1) / (RINGS + 1), 1.2);

interface Tooth { u: number; top: boolean; long: number; lean: number; wide: number }

export class HeadSurface {
  readonly spec: HeadSpec;
  private readonly start: number;
  private readonly indexFrom: number;
  private readonly indexTo: number;
  private readonly end: number;
  private readonly teeth: Tooth[] = [];
  private readonly lumpDirs: { x: number; y: number; z: number; amp: number; sharp: number }[];
  private readonly theta = Float32Array.from({ length: N }, (_, j) => (j / N) * Math.PI * 2);
  /** Flesh elsewhere on the head (nose, lids, ears) that blushes along with the face: vertex ranges. */
  private readonly flesh: [number, number][] = [];
  private baseColors: Float32Array | null = null;

  // Dynamic lumps, refreshed by update().
  private readonly cheekL = { x: 0, y: 0, z: 0 };
  private readonly cheekR = { x: 0, y: 0, z: 0 };
  private p: FaceParams;
  /** Middle of the upper lip, middle of the lower lip, and the back of the throat, in bind space. */
  readonly upperLip = new Vector3();
  readonly lowerLip = new Vector3();
  readonly throat = new Vector3();

  constructor(b: MeshBuilder, spec: HeadSpec, neutral: FaceParams) {
    this.spec = spec;
    this.p = neutral;
    this.lumpDirs = spec.lumps.map(l => ({ x: Math.sin(l.az) * Math.cos(l.el), y: Math.sin(l.el), z: Math.cos(l.az) * Math.cos(l.el), amp: l.amp, sharp: l.sharp }));
    const ce = -0.28;
    this.cheekL.x = Math.sin(0.82) * Math.cos(ce); this.cheekL.y = Math.sin(ce); this.cheekL.z = Math.cos(0.82) * Math.cos(ce);
    this.cheekR.x = -this.cheekL.x; this.cheekR.y = this.cheekL.y; this.cheekR.z = this.cheekL.z;

    const onHead = [['head', 1]] as const;
    this.start = b.vertexCount;
    this.indexFrom = b.indices.length;
    b.newGroup();
    // Skin. Texture coordinates are where each ring sits when the face is at rest.
    for (let i = 0; i < LIP + RINGS; i++) for (let j = 0; j < N; j++) {
      const psi = i < LIP ? 0.16 + i * 0.045 : lerp(0.27, Math.PI, ringT(i - LIP));
      const u = 0.5 + 0.5 * (psi / Math.PI) * Math.cos(this.theta[j]!), v = 0.5 + 0.5 * (psi / Math.PI) * Math.sin(this.theta[j]!);
      b.vertex(0, 0, 0, 'face', u, v, onHead, i < 2 ? spec.lipTint : i === 2 ? spec.lipTint.map(c => (1 + c) / 2) as unknown as V3 : 1);
    }
    const back = b.vertex(0, 0, 0, 'face', 1, 0.5, onHead);
    const quad = (o: number, i0: number, i1: number, j: number) => {
      const k = (j + 1) % N;
      b.triangle(o + i0 + j, o + i1 + j, o + i1 + k); b.triangle(o + i0 + j, o + i1 + k, o + i0 + k);
    };
    for (let i = 0; i + 1 < LIP + RINGS; i++) for (let j = 0; j < N; j++) quad(this.start, i * N, (i + 1) * N, j);
    for (let j = 0; j < N; j++) b.triangle(this.start + (LIP + RINGS - 1) * N + j, back, this.start + (LIP + RINGS - 1) * N + ((j + 1) % N));

    // Inside of the mouth: deepest ring first, so that it winds like the skin does.
    b.newGroup();
    const cave = b.vertexCount;
    for (let i = 0; i < 3; i++) for (let j = 0; j < N; j++) {
      const r = [0.45, 0.8, 1][i]! * 0.5;
      b.vertex(0, 0, 0, 'mouth', 0.5 + r * Math.cos(this.theta[j]!), 0.5 + r * Math.sin(this.theta[j]!), onHead, [0.22, 0.5, 0.85][i]!);
    }
    const throat = b.vertex(0, 0, 0, 'mouth', 0.5, 0.5, onHead, 0.05);
    for (let i = 0; i < 2; i++) for (let j = 0; j < N; j++) quad(cave, i * N, (i + 1) * N, j);
    for (let j = 0; j < N; j++) b.triangle(throat, cave + j, cave + ((j + 1) % N));

    // Teeth.
    const random = seeded(41);
    const row = (count: number, top: boolean) => {
      for (let k = 0; k < count; k++) {
        if (top && spec.teeth.missing?.includes(k)) continue;
        const gold = top && spec.teeth.gold?.includes(k);
        this.teeth.push({ u: ((k + 0.5) / count) * 2 - 1, top, long: 0.8 + random() * 0.4, lean: (random() - 0.5) * 0.35, wide: 1.9 / count * (0.88 + random() * 0.14) });
        b.newGroup();
        const o = b.vertexCount, tile = gold ? 'gold' : 'tooth';
        for (let c = 0; c < 8; c++) b.vertex(0, 0, 0, tile, (c & 1) === 0 ? 0.05 : 0.95, c < 4 ? (c < 2 ? 1 : 0) : 0.5, onHead, c < 4 ? 1 : 0.6);
        // 0,1 gum left/right; 2,3 tip left/right; 4..7 the same behind.
        const face = (p: number, q: number, r: number, s: number) => { b.triangle(o + p, o + q, o + r); b.triangle(o + p, o + r, o + s); };
        if (top) { face(0, 2, 3, 1); face(4, 6, 2, 0); face(1, 3, 7, 5); face(2, 6, 7, 3); } else { face(0, 1, 3, 2); face(4, 0, 2, 6); face(1, 5, 7, 3); face(2, 3, 7, 6); }
      }
    };
    row(spec.teeth.top, true);
    row(spec.teeth.bottom, false);
    this.indexTo = b.indices.length;
    this.end = b.vertexCount;
    this.flesh.push([this.start, this.start + SKIN]);
  }

  /** The same head for somebody else: another geometry with the same vertices, another face on it. */
  twin(): HeadSurface {
    return Object.assign(Object.create(HeadSurface.prototype) as HeadSurface, this, { upperLip: this.upperLip.clone(), lowerLip: this.lowerLip.clone(), throat: this.throat.clone() });
  }

  /** Vertices from..to (made after the head itself) take the face's colour: noses, lids, ears. */
  alsoFlesh(from: number, to: number): void { this.flesh.push([from, to]); }

  private radius(x: number, y: number, z: number): number {
    let r = 1;
    for (const l of this.lumpDirs) {
      const f = 1 - (1 - (x * l.x + y * l.y + z * l.z)) * l.sharp;
      if (f > 0) r += l.amp * f * f;
    }
    const p = this.p, puff = (c: { x: number; y: number; z: number }, amp: number, sharp: number) => {
      const f = 1 - (1 - (x * c.x + y * c.y + z * c.z)) * sharp;
      if (f > 0) r += amp * f * f * (3 - 2 * f);
    };
    if (p.cheekL !== 0) puff(this.cheekL, p.cheekL, 2.2);
    if (p.cheekR !== 0) puff(this.cheekR, p.cheekR, 2.2);
    if (p.cranium !== 0) { const f = 1 - (1 - y) * 0.95; if (f > 0) r += p.cranium * f * f; }
    if (p.chin !== 0) { const f = 1 - (1 - (y * -0.85 + z * 0.52)) * 2; if (f > 0) r += p.chin * f * f; }
    return r;
  }

  private place(x: number, y: number, z: number, extra: number, out: Vector3): Vector3 {
    const { centre: c, radii: s } = this.spec, p = this.p, r = this.radius(x, y, z) + extra;
    return out.set(c[0] + x * s[0] * p.headW * r, c[1] + s[1] * (p.headH - 1) + y * s[1] * p.headH * r, c[2] + z * s[2] * r);
  }

  /** A point on the skin (ignoring the mouth), `out` metres off it, for hanging features on. */
  at(az: number, el: number, off: number, out: Vector3): Vector3 {
    const x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
    this.place(x, y, z, 0, out);
    out.x += x * off; out.y += y * off; out.z += z * off;
    return out;
  }

  /** Rebuild the skin for these parameters. */
  update(geometry: BufferGeometry, p: FaceParams): void {
    this.p = p;
    const pos = geometry.attributes.position!.array as Float32Array;
    const { mouthEl } = this.spec, cu = Math.cos(mouthEl), su = Math.sin(mouthEl);
    const W = Math.max(p.mouthW, 0.06), e = lerp(1, 0.45, clamp(p.square, 0, 1));
    const lipW = 0.075 * p.lip, bulge = 0.055 * p.lip;
    const drop = p.jaw * this.spec.jawDrop, forward = p.jaw * this.spec.jawDrop * 0.4;

    for (let j = 0; j < N; j++) {
      const th = this.theta[j]!, c = Math.cos(th), s = Math.sin(th);
      const lx = W * Math.sign(c) * Math.pow(Math.abs(c), e), half = s >= 0 ? 0.018 + p.upper : 0.018 + p.lower;
      const ly = half * Math.sign(s) * Math.pow(Math.abs(s), e);
      // Direction of this lip point, as distance and angle from the mouth's pole.
      const el = mouthEl + ly, x0 = Math.sin(lx) * Math.cos(el), y0 = Math.sin(el), z0 = Math.cos(lx) * Math.cos(el);
      const psi0 = Math.acos(clamp(y0 * su + z0 * cu, -1, 1));
      let phi0 = Math.atan2(y0 * cu - z0 * su, x0);
      while (phi0 - th > Math.PI) phi0 -= Math.PI * 2;
      while (phi0 - th < -Math.PI) phi0 += Math.PI * 2;
      const down = Math.pow(Math.max(-s, 0), 0.55);

      for (let i = 0; i < LIP + RINGS; i++) {
        const t = i < LIP ? 0 : ringT(i - LIP);
        const psi = i < LIP ? psi0 + lipW * (i / 2) : lerp(psi0 + lipW, Math.PI, t);
        const phi = lerp(phi0, th, smooth(t * 1.4));
        const sp = Math.sin(psi), a = sp * Math.cos(phi), b = sp * Math.sin(phi), d = Math.cos(psi);
        // Back to a direction, then bend the whole neighbourhood: smiles, sneers, wandering mouths.
        let y = d * su + b * cu, z = d * cu - b * su, x = a;
        const win = (1 - t) * (1 - t);
        const az = Math.atan2(x, z), q = clamp(az / W, -1, 1);
        const lift = (p.bend * (q * q - 0.35) + p.skew * q * 0.5 + p.mouthY) * win;
        if (lift !== 0 || p.mouthX !== 0) {
          const el2 = clamp(Math.asin(clamp(y, -1, 1)) + lift, -1.5, 1.5), az2 = az + p.mouthX * win;
          x = Math.sin(az2) * Math.cos(el2); y = Math.sin(el2); z = Math.cos(az2) * Math.cos(el2);
        }
        const near = 1 - clamp(t / 0.3, 0, 1);
        const v = this.place(x, y, z, (i === 1 ? bulge : i === 0 ? bulge * 0.3 : 0) + p.pucker * near * near * 0.45, P);
        const jaw = down * (1 - smoothstep(0.22, 0.6, t));
        v.y -= drop * jaw; v.z += forward * jaw; v.x += p.jawX * jaw;
        const o = (this.start + i * N + j) * 3;
        pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
      }
    }
    // Back of the skull: opposite the mouth.
    this.place(0, -su, -cu, 0, P).toArray(pos, (this.start + (LIP + RINGS) * N) * 3);

    // The cave behind the lips.
    const lip = this.start * 3, cave = (this.start + SKIN) * 3, mid = M.set(0, 0, 0);
    for (let j = 0; j < N; j++) { mid.x += pos[lip + j * 3]!; mid.y += pos[lip + j * 3 + 1]!; mid.z += pos[lip + j * 3 + 2]!; }
    mid.multiplyScalar(1 / N);
    const { centre } = this.spec;
    const depth = Math.min(0.2, mid.z - centre[2] + 0.05);
    this.throat.set(mid.x, lerp(mid.y, centre[1], 0.25), mid.z - Math.max(depth, 0.06));
    for (let j = 0; j < N; j++) {
      const lx = pos[lip + j * 3]!, ly = pos[lip + j * 3 + 1]!, lz = pos[lip + j * 3 + 2]!;
      for (let i = 0; i < 3; i++) {
        const k = [0.75, 0.3, 0][i]!, o = cave + (i * N + j) * 3;
        pos[o] = lerp(lx, this.throat.x, k); pos[o + 1] = lerp(ly, this.throat.y, k); pos[o + 2] = lerp(lz, this.throat.z, i === 1 ? 0.45 : k);
      }
    }
    this.throat.toArray(pos, cave + N * 3 * 3);
    const outer = lip + 2 * N * 3;
    this.upperLip.fromArray(pos, outer + (N / 4) * 3);
    this.lowerLip.fromArray(pos, lip + ((3 * N) / 4) * 3);

    this.placeTeeth(pos, p);
    this.normals(geometry);
    this.blush(geometry, p);
    const count = (this.end - this.start) * 3;
    for (const name of ['position', 'normal'] as const) {
      const attribute = geometry.attributes[name] as BufferAttribute;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(this.start * 3, count);
      attribute.needsUpdate = true;
    }
  }

  private placeTeeth(pos: Float32Array, p: FaceParams): void {
    const lip = this.start * 3, half = N / 2, { centre } = this.spec;
    let o = (this.start + SKIN + CAVITY) * 3;
    // A point on the inner lip: u = -1 (own right corner) .. 1 (own left corner).
    const along = (u: number, top: boolean, out: Vector3) => {
      const f = clamp((1 - u) / 2, 0, 1) * half, i = Math.min(Math.floor(f), half - 1), k = f - i;
      const a = lip + (top ? i : (N - i) % N) * 3, b = lip + (top ? i + 1 : N - i - 1) * 3;
      return out.set(lerp(pos[a]!, pos[b]!, k), lerp(pos[a + 1]!, pos[b + 1]!, k), lerp(pos[a + 2]!, pos[b + 2]!, k));
    };
    for (const tooth of this.teeth) {
      const w = tooth.wide / 2;
      const left = along(tooth.u - w, tooth.top, T1), right = along(tooth.u + w, tooth.top, T2), across = along(tooth.u, !tooth.top, T3);
      const mx = (left.x + right.x) / 2, my = (left.y + right.y) / 2, mz = (left.z + right.z) / 2;
      let dx = across.x - mx, dy = across.y - my, dz = across.z - mz;
      const gap = Math.hypot(dx, dy, dz);
      const show = tooth.top ? p.teethTop : p.teethBot;
      if (gap > 1e-6) { dx /= gap; dy /= gap; dz /= gap; } else dy = tooth.top ? -1 : 1;
      const long = lerp(Math.min(0.075 * show * tooth.long, gap * 0.62), gap * (tooth.top ? 0.53 : 0.5), clamp(p.clench, 0, 1)) * (1 + p.sharp * 0.25 * tooth.long);
      const tip = lerp(0.92, 0.06, clamp(p.sharp, 0, 1));
      // Inwards: towards the middle of the skull, level.
      let ix = centre[0] - mx, iz = centre[2] - mz;
      const il = Math.hypot(ix, iz) || 1; ix /= il; iz /= il;
      const inset = 0.006, thick = 0.016;
      const lean = tooth.lean * long;
      for (let back = 0; back < 2; back++) {
        const d = inset + back * thick;
        for (const end of [left, right]) { pos[o++] = end.x + ix * d - dx * 0.012; pos[o++] = end.y - dy * 0.012; pos[o++] = end.z + iz * d - dz * 0.012; }
        for (const end of [left, right]) {
          pos[o++] = lerp(mx, end.x, tip) + dx * long + ix * d + lean * (right.x - left.x > 0 ? 1 : -1) * 0.5;
          pos[o++] = lerp(my, end.y, tip) + dy * long;
          pos[o++] = lerp(mz, end.z, tip) + dz * long + iz * d;
        }
      }
    }
  }

  private normals(geometry: BufferGeometry): void {
    const pos = geometry.attributes.position!.array as Float32Array, nor = geometry.attributes.normal!.array as Float32Array;
    const index = geometry.index!.array;
    nor.fill(0, this.start * 3, this.end * 3);
    for (let t = this.indexFrom; t < this.indexTo; t += 3) {
      const a = index[t]! * 3, b = index[t + 1]! * 3, c = index[t + 2]! * 3;
      const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!;
      const vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      nor[a]! += x; nor[a + 1]! += y; nor[a + 2]! += z;
      nor[b]! += x; nor[b + 1]! += y; nor[b + 2]! += z;
      nor[c]! += x; nor[c + 1]! += y; nor[c + 2]! += z;
    }
    for (let o = this.start * 3; o < this.end * 3; o += 3) {
      const l = Math.hypot(nor[o]!, nor[o + 1]!, nor[o + 2]!) || 1;
      nor[o]! /= l; nor[o + 1]! /= l; nor[o + 2]! /= l;
    }
  }

  private lastBlush = NaN;
  /** Red with effort, purple without air, green with nausea, white with fear. */
  private blush(geometry: BufferGeometry, p: FaceParams): void {
    const key = p.red + p.purple * 7.3 + p.green * 31.7 + p.pale * 101.9;
    if (key === this.lastBlush) return;
    this.lastBlush = key;
    const attribute = geometry.attributes.color as BufferAttribute, colors = attribute.array as Float32Array;
    this.baseColors ??= colors.slice();
    const linear = (c: number) => Math.pow(Math.max(c, 0), 2.2);
    const r = linear((1 - 0.3 * p.purple - 0.3 * p.green + 0.1 * p.pale) * (1 + 0.1 * p.red));
    const g = linear((1 - 0.5 * p.red) * (1 - 0.55 * p.purple) * (1 + 0.18 * p.pale));
    const b = linear((1 - 0.55 * p.red) * (1 - 0.05 * p.purple) * (1 - 0.35 * p.green) * (1 + 0.35 * p.pale));
    attribute.clearUpdateRanges();
    for (const [from, to] of this.flesh) {
      for (let i = from * 3; i < to * 3; i += 3) { colors[i] = this.baseColors[i]! * r; colors[i + 1] = this.baseColors[i + 1]! * g; colors[i + 2] = this.baseColors[i + 2]! * b; }
      attribute.addUpdateRange(from * 3, (to - from) * 3);
    }
    attribute.needsUpdate = true;
  }
}

const P = new Vector3(), M = new Vector3(), T1 = new Vector3(), T2 = new Vector3(), T3 = new Vector3();
