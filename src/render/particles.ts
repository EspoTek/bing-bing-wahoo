/**
 * Dust, splashes, splinters, stars round the head. Two pools, two draw calls: `cards` are cut-out sprites that face the camera,
 * `bits` are lumps with corners, or, drawn out long, the lines that air leaves. Everything is animated at 12 fps while the world runs at 60, as if somebody moved it by hand.
 */
import * as THREE from 'three';
import type { Vec3 } from '../contracts.ts';
import { jank, raw } from './jank.ts';
import { CARD, SHEET_ROWS } from './scenery.ts';
import { painted } from './studio.ts';

export const FPS = 12;
type Card = keyof typeof CARD;
const CARDS = 320, BITS = 220;

/** A pool as plain arrays: x y z, vx vy vz, age, life, size, grow, spin, angle, gravity, r g b, and for cards the frame row, for bits how long a line it is (0: a lump). */
const F = 17;
const K = { vx: 3, vy: 4, vz: 5, age: 6, life: 7, size: 8, grow: 9, spin: 10, angle: 11, fall: 12, r: 13, g: 14, b: 15, extra: 16 } as const;

interface Spawn { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; size: number; /** Size gained per second. */ grow?: number; spin?: number; angle?: number; /** m/s² downwards. */ fall?: number; color: string }

class Pool {
  readonly data: Float32Array;
  private next = 0;
  readonly size: number;
  constructor(size: number) { this.size = size; this.data = new Float32Array(size * F); }
  add(s: Spawn, extra: number): void {
    const o = this.next * F, d = this.data;
    this.next = (this.next + 1) % this.size;
    raw(s.color, tmp);
    d[o] = s.x; d[o + 1] = s.y; d[o + 2] = s.z; d[o + 3] = s.vx ?? 0; d[o + 4] = s.vy ?? 0; d[o + 5] = s.vz ?? 0;
    d[o + 6] = 0; d[o + 7] = s.life; d[o + 8] = s.size; d[o + 9] = s.grow ?? 0; d[o + 10] = s.spin ?? 0; d[o + 11] = s.angle ?? 0; d[o + 12] = s.fall ?? 0;
    d[o + 13] = tmp.x; d[o + 14] = tmp.y; d[o + 15] = tmp.z; d[o + K.extra] = extra;
  }
  step(dt: number): void {
    const d = this.data;
    for (let o = 0; o < d.length; o += F) {
      if (d[o + K.age]! >= d[o + K.life]!) continue;
      d[o + K.age]! += dt; d[o + K.vy]! -= d[o + K.fall]! * dt;
      const drag = 1 - Math.min(0.9, dt * 1.6);
      d[o + K.vx]! *= drag; d[o + K.vz]! *= drag; if (d[o + K.fall] === 0) d[o + K.vy]! *= drag;
      d[o]! += d[o + K.vx]! * dt; d[o + 1]! += d[o + K.vy]! * dt; d[o + 2]! += d[o + K.vz]! * dt;
      d[o + K.size]! += d[o + K.grow]! * dt; d[o + K.angle]! += d[o + K.spin]! * dt;
    }
  }
}
const tmp = new THREE.Vector3(), AHEAD = new THREE.Vector3(0, 0, 1);

export class Particles {
  readonly object = new THREE.Group();
  private cards = new Pool(CARDS);
  private bits = new Pool(BITS);
  private cardMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private bitMesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private place: THREE.InstancedBufferAttribute;
  private look: THREE.InstancedBufferAttribute;
  private bitColor: THREE.InstancedBufferAttribute;
  private owed = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('place', this.place); g.setAttribute('look', this.look);
    this.cardMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      defines: { RING: `${CARD.ring}.0`, ROWS: `${SHEET_ROWS}.0` },
      uniforms: { uMap: { value: painted('sheet') }, uFogColor: jank.uFogColor, uFogRange: jank.uFogRange, uSnap: jank.uSnap },
      vertexShader: /* glsl */`
        attribute vec4 place; attribute vec4 look; varying vec2 vSt, vCorner; varying vec3 vC; varying float vFog, vRing; uniform vec2 uFogRange, uSnap;
        void main() {
          float cell = floor(look.x), a = fract(look.x) * 12.566 - 6.283, row = floor(cell / 4.0);
          vSt = (vec2(cell - row * 4.0, row) + position.xy * 0.5 + 0.5) / vec2(4.0, ROWS);
          vC = look.yzw; vCorner = position.xy;
          // Rings are drawn by hand, a line of the same width however big they get: their radius, or 0 for everything else.
          vRing = row == RING ? 0.31 + 0.19 * (cell - row * 4.0) : 0.0;
          vec4 view = viewMatrix * vec4(place.xyz, 1.0);
          vec2 r = vec2(position.x * cos(a) - position.y * sin(a), position.x * sin(a) + position.y * cos(a));
          // Nothing this small may ever fill the picture: right in front of the lens they shrink.
          view.xy += r * place.w * clamp((-view.z - 0.3) / 2.2, 0.0, 1.0);
          view.z += 0.25;
          vFog = clamp((-view.z - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0);
          vec4 clip = projectionMatrix * view;
          if (clip.w > 0.1) clip.xy = floor(clip.xy / clip.w * uSnap + 0.5) / uSnap * clip.w;
          gl_Position = clip;
        }`,
      fragmentShader: /* glsl */`varying vec2 vSt, vCorner; varying vec3 vC; varying float vFog, vRing; uniform sampler2D uMap; uniform vec3 uFogColor; void main() { vec4 t = texture2D(uMap, vSt); if (vRing > 0.0) { vec2 a = abs(vCorner); float d = max(max(a.x, a.y), (a.x + a.y) * 0.7071); t = vec4(1.0, 1.0, 1.0, abs(d - vRing) < 1.1 * length(vec2(dFdx(vCorner.x), dFdy(vCorner.x))) ? 1.0 : 0.0); } if (t.a < 0.5) discard; gl_FragColor = vec4(mix(t.rgb * vC, uFogColor, vFog), 1.0); }`,
    }));
    this.cardMesh.frustumCulled = false;
    g.instanceCount = 0;

    // A lump: a box somebody sat on.
    const box = new THREE.BoxGeometry(1, 1, 1), v = box.getAttribute('position');
    for (let i = 0; i < v.count; i++) if (v.getY(i) > 0) v.setXYZ(i, v.getX(i) * 0.55 + 0.1, v.getY(i), v.getZ(i) * 0.7);
    box.computeVertexNormals();
    this.bitMesh = new THREE.InstancedMesh(box, new THREE.ShaderMaterial({
      uniforms: { uFogColor: jank.uFogColor, uFogRange: jank.uFogRange, uSnap: jank.uSnap, uSky: jank.uSkyLight, uGround: jank.uGroundLight, uSun: jank.uSunColor, uDir: jank.uSunDir },
      vertexShader: /* glsl */`
        attribute vec4 paint; varying vec3 vC; varying float vFog; uniform vec2 uFogRange, uSnap; uniform vec3 uSky, uGround, uSun, uDir;
        void main() {
          vec4 view = viewMatrix * instanceMatrix * vec4(position, 1.0);
          vec3 n = normalize(mat3(instanceMatrix) * normal);
          float h = dot(n, uDir) * 0.5 + 0.5;
          vC = paint.rgb * (mix(uGround, uSky, n.y * 0.5 + 0.5) + uSun * h * h);
          if (paint.a > 0.0) {
            // A line in the air: about as many pixels wide wherever it is, so it never becomes a beam in front of the lens. Not lit, being nothing.
            vec4 axis = viewMatrix * instanceMatrix * vec4(0.0, 0.0, position.z, 1.0);
            view = axis + (view - axis) * clamp(-axis.z, 0.2, 90.0) * 0.0045; vC = paint.rgb * 0.95;
          }
          vFog = clamp((-view.z - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0);
          vec4 clip = projectionMatrix * view;
          if (clip.w > 0.1) clip.xy = floor(clip.xy / clip.w * uSnap + 0.5) / uSnap * clip.w;
          gl_Position = clip;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vFog; uniform vec3 uFogColor;
        void main() { gl_FragColor = vec4(mix(vC, uFogColor, vFog), 1.0); }`,
    }), BITS);
    this.bitColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.bitMesh.geometry.setAttribute('paint', this.bitColor);
    this.bitMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bitMesh.frustumCulled = false;
    this.bitMesh.count = 0;
    this.object.add(this.cardMesh, this.bitMesh);
  }

  card(kind: Card, s: Spawn): void { this.cards.add(s, CARD[kind]); }
  bit(s: Spawn): void { this.bits.add(s, 0); }
  /** A line in the air from a to b, getting thinner until it is gone. width: 1 is a pixel and a bit, at any distance. */
  line(a: Vec3, b: Vec3, width: number, life: number, color: string): void {
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, long = Math.hypot(x, y, z);
    if (long < 0.05) return;
    // It hardly moves: that is only how it knows which way it lies.
    this.bits.add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, vx: (x / long) * 0.01, vy: (y / long) * 0.01, vz: (z / long) * 0.01, life, size: width, color }, long);
  }

  update(dt: number): void {
    // Time passes in whole twelfths of a second, however the frames fall.
    this.owed += Math.min(dt, 0.25);
    const steps = Math.floor(this.owed * FPS);
    this.owed -= steps / FPS;
    for (let i = 0; i < steps; i++) { this.cards.step(1 / FPS); this.bits.step(1 / FPS); }
    this.draw();
  }

  private draw(): void {
    let n = 0, d = this.cards.data;
    const place = this.place.array as Float32Array, look = this.look.array as Float32Array, paint = this.bitColor.array as Float32Array;
    for (let o = 0; o < d.length; o += F) {
      const t = d[o + K.age]! / d[o + K.life]!;
      if (!(t < 1)) continue;
      const k = n++ * 4, turn = d[o + K.angle]! / (Math.PI * 4);
      place[k] = d[o]!; place[k + 1] = d[o + 1]!; place[k + 2] = d[o + 2]!; place[k + 3] = d[o + K.size]!;
      look[k] = d[o + K.extra]! * 4 + Math.min(3, Math.floor(t * 4)) + (((turn % 1) + 1.5) % 1) * 0.9999; look[k + 1] = d[o + K.r]!; look[k + 2] = d[o + K.g]!; look[k + 3] = d[o + K.b]!;
    }
    this.cardMesh.geometry.instanceCount = n; this.cardMesh.visible = n > 0;
    this.place.needsUpdate = this.look.needsUpdate = n > 0;
    n = 0; d = this.bits.data;
    for (let o = 0; o < d.length; o += F) {
      const t = d[o + K.age]! / d[o + K.life]!;
      if (!(t < 1)) continue;
      const a = d[o + K.angle]!, long = d[o + K.extra]!;
      if (long > 0) {
        this.q.setFromUnitVectors(AHEAD, this.p.set(d[o + K.vx]!, d[o + K.vy]!, d[o + K.vz]!).normalize());
        const size = d[o + K.size]! * (1 - 0.6 * t);
        this.s.set(size, size, long);
      } else {
        const size = d[o + K.size]! * (t > 0.75 ? 0.6 : 1);
        this.e.set(a, a * 1.7 + o, a * 0.6); this.q.setFromEuler(this.e);
        this.s.set(size, size * 0.55, size * (0.6 + ((o / F) % 5) * 0.45));
      }
      this.m.compose(this.p.set(d[o]!, d[o + 1]!, d[o + 2]!), this.q, this.s);
      this.bitMesh.setMatrixAt(n, this.m);
      paint[n * 4] = d[o + K.r]!; paint[n * 4 + 1] = d[o + K.g]!; paint[n * 4 + 2] = d[o + K.b]!; paint[n * 4 + 3] = long > 0 ? 1 : 0;
      n++;
    }
    this.bitMesh.count = n; this.bitMesh.visible = n > 0;
    this.bitMesh.instanceMatrix.needsUpdate = this.bitColor.needsUpdate = n > 0;
  }
}
