/** Every pool, lake and sea: slabs of blue jelly with hard edges, all in one draw call. The sea has none: it goes on into the haze. */
import * as THREE from 'three';
import { UNIT, type WaterBox } from '../contracts.ts';
import { GLSL_TOOLS, jank } from './jank.ts';
import { air } from './moods.ts';
import { painted } from './studio.ts';

/** Metres: what is wider than this is the sea. And where the lines of its grid are beyond its own edge, as far as anybody can see. */
const SEA = 200, BEYOND = [190, 260, 420, 700, 1150] as const;
/** The lines of a pool's grid, every three metres or so. */
function grid(from: number, size: number): number[] {
  const n = Math.max(2, Math.min(44, Math.round(size / 3))), lines = Array.from({ length: n + 1 }, (_, i) => from + (size * i) / n);
  if (size < SEA) return lines;
  const out = BEYOND.filter(d => d > from + size);
  return [...out.map(d => from + size / 2 - d).reverse(), ...lines, ...out.map(d => from + size / 2 + d)];
}

export class Water {
  readonly object: THREE.Mesh;
  private boxes: readonly WaterBox[] = [];
  fill(boxes: readonly WaterBox[]): void {
    this.boxes = boxes;
    const position: number[] = [], index: number[] = [], skirt: number[] = [];
    for (const b of boxes) {
      const x0 = b.minX * UNIT, z0 = b.minZ * UNIT, w = (b.maxX - b.minX) * UNIT, d = (b.maxZ - b.minZ) * UNIT, y = b.surfaceY * UNIT, deep = b.floorY * UNIT;
      // Taller than it is wide: a waterfall. Its sides pour, and are told so by a minus sign.
      const pours = y - deep > Math.max(w, d) ? -1 : 1;
      const xs = grid(x0, w), zs = grid(z0, d), nx = xs.length - 1, nz = zs.length - 1, first = position.length / 3;
      for (const z of zs) for (const x of xs) { position.push(x, y, z); skirt.push(0); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = first + j * (nx + 1) + i; index.push(k, k + nx + 1, k + nx + 2, k, k + nx + 2, k + 1); }
      if (w > SEA) continue;
      // The sides go all the way down.
      const side = (from: number, stride: number, count: number): void => {
        for (let i = 0; i < count; i++) {
          const a = first + from + i * stride, c = a + stride, n = position.length / 3;
          for (const k of [a, c]) { position.push(position[k * 3]!, y, position[k * 3 + 2]!); skirt.push(0.5 * pours); }
          for (const k of [c, a]) { position.push(position[k * 3]!, deep, position[k * 3 + 2]!); skirt.push(pours); }
          index.push(n, n + 1, n + 2, n, n + 2, n + 3);
        }
      };
      side(0, 1, nx); side(nz * (nx + 1), 1, nx); side(0, nx + 1, nz); side(nx, nx + 1, nz);
    }
    const g = this.object.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('skirt', new THREE.Float32BufferAttribute(skirt, 1)); g.setIndex(index);
  }
  constructor() {
    this.object = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uMap: { value: painted('water') }, uWater: air.uWater, uFogColor: jank.uFogColor, uFogRange: jank.uFogRange, uStep: jank.uStep, uSnap: jank.uSnap, uBlob: jank.uBlob, uLight: jank.uSunColor, uPlayer: { value: this.player } },
      vertexShader: /* glsl */`
        attribute float skirt; varying vec3 vW; varying float vSkirt; uniform float uStep; uniform vec2 uSnap;
        void main() {
          vW = position; vSkirt = skirt;
          vec3 p = position;
          float wave = sin(p.x * 0.42 + uStep * 1.7) + sin(p.z * 0.53 - uStep * 1.3) + 0.6 * sin((p.x + p.z) * 0.21 + uStep * 2.3);
          p.y += (abs(skirt) < 0.8 ? 1.0 : 0.0) * wave * 0.045 - 0.03;
          vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
          if (clip.w > 0.15) clip.xy = floor(clip.xy / clip.w * uSnap + 0.5) / uSnap * clip.w;
          gl_Position = clip;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vW; varying float vSkirt; uniform sampler2D uMap; uniform vec3 uWater, uFogColor, uLight; uniform vec2 uFogRange; uniform vec4 uBlob, uPlayer; uniform float uStep;
        ${GLSL_TOOLS}
        void main() {
          float beat = floor(uStep * 12.0) / 12.0;
          bool side = abs(vSkirt) > 0.25, pours = vSkirt < -0.25;
          vec2 st = pours ? vec2((vW.x + vW.z) * 2.2, vW.y * 0.7 + beat * 9.0) : side ? vec2(vW.x + vW.z, vW.y) : vW.xz;
          // Two sheets of the same photograph, pulled in different directions.
          float a = texture2D(uMap, st * 0.105 + vec2(beat * 0.041, beat * 0.023)).g, b = texture2D(uMap, st.yx * 0.071 - vec2(beat * 0.029, beat * 0.047)).g;
          float lines = smoothstep(1.05, 1.7, a + b), body = 0.5 * (a + b);
          vec3 light = 0.45 + 0.55 * uLight;
          vec3 c = uWater * (0.5 + 0.55 * body) * light + lines * 0.48 * light;
          float far = distance(vW, cameraPosition), alpha = 0.66 + 0.3 * lines;
          vec3 look = (cameraPosition - vW) / far;
          // Low angles: a mirror for the haze.
          if (pours) { c += 0.16 * body; alpha = 0.55 + 0.4 * lines; }
          float graze = side ? 0.0 : (1.0 - abs(look.y)) * (1.0 - abs(look.y)); graze *= graze;
          c = mix(c, uFogColor * 0.9, graze * 0.55); alpha = mix(alpha, 0.94, graze);
          // The player's shadow lies on the water as well, and their feet leave a ring in it.
          vec2 off = vW.xz - uPlayer.xz;
          float edge = max(max(abs(off.x), abs(off.y)), (abs(off.x) + abs(off.y)) * 0.7071), above = uPlayer.y - vW.y;
          if (!side && above > -0.2 && edge < uBlob.w) { c *= 0.35; alpha = 0.9; }
          float ring = length(off) - 0.7 - 0.5 * fract(beat * 1.5);
          if (!side && abs(above) < 1.2 && abs(ring) < 0.1) { c = vec3(1.0); alpha = 0.9; }
          float fog = clamp((far - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0);
          fog = floor(fog * 9.0 + bayer4(gl_FragCoord.xy) * 0.9) / 9.0;
          gl_FragColor = vec4(mix(c, uFogColor, min(fog, 1.0)), alpha);
        }`,
    }));
    this.object.name = 'water';
    this.object.frustumCulled = false;
    this.object.renderOrder = 10;
  }
  private readonly player = new THREE.Vector4();

  /** Is this point (metres) inside a pool? */
  contains(p: { x: number; y: number; z: number }): boolean {
    const x = p.x / UNIT, y = p.y / UNIT, z = p.z / UNIT;
    for (const b of this.boxes) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && y < b.surfaceY && y > b.floorY) return true;
    return false;
  }
  update(player: { x: number; y: number; z: number }): void { this.player.set(player.x, player.y, player.z, 0); }
}
