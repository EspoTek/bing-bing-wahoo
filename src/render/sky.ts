/** Everything that is too far away to touch: the painted box, the sun and its opinions, clouds on strings, and the other islands. */
import * as THREE from 'three';
import { PU, UNIT, type FrameView, type LevelData } from '../contracts.ts';
import { scatter } from '../math.ts';
import { GLSL_TOOLS, jank, raw } from './jank.ts';
import { air } from './moods.ts';
import { FACE, FACES, type SunFace } from './scenery.ts';
import { painted } from './studio.ts';

// ---------------------------------------------------------------- the box

function boxGeometry(): THREE.BufferGeometry {
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  const corner = (face: number, a: number, b: number): number[] => [[1, b, -a], [-1, b, a], [-b, 1, a], [a, -1, b], [a, b, 1], [-a, b, -1]][face]!;
  for (let f = 0; f < 6; f++) {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      position.push(...corner(f, a, b));
      // Face 2 is the lid: painted for one way round, glued on another.
      const [s, t] = f === 2 ? [b, -a] : [a, b];
      uv.push(((f % 3) + 0.5 + s * 0.499) / 3, (Math.floor(f / 3) + 0.5 + t * 0.499) / 2);
    }
    index.push(f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// ---------------------------------------------------------------- the sun's faces

/** Where the pupils may go, per face: centre of each eye and how far they roam, in face pixels; big = pupil size. */
const EYES: Record<SunFace, readonly [number, number, number, number, number, number] | null> = {
  serious: [21, 37.4, 43, 37.4, 3, 2.6], asleep: null, suspicious: [21, 37, 43, 39, 4, 2.4], alarmed: [20, 38, 44, 38, 4, 2], screaming: [17, 41, 47, 41, 6, 1.7], delighted: [19, 40, 45, 40, 4, 4],
};

const FLAT_VERTEX = /* glsl */`
attribute vec3 tint; varying vec3 vTint; varying vec2 vSt; uniform vec2 uSnap; uniform vec2 uCell;
void main() {
  vTint = tint;
  vSt = tint.x < 0.0 ? (uv + uCell) / vec2(3.0, 2.0) : vec2(-1.0);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  if (clip.w > 0.1) clip.xy = floor(clip.xy / clip.w * uSnap + 0.5) / uSnap * clip.w;
  gl_Position = clip;
}`;
const FLAT_FRAGMENT = /* glsl */`
varying vec3 vTint; varying vec2 vSt; uniform sampler2D uMap; uniform vec3 uFogColor; uniform float uOpen;
void main() {
  vec3 c = vSt.x >= 0.0 ? texture2D(uMap, vSt).rgb : vTint;
  gl_FragColor = vec4(mix(c, uFogColor, 1.0 - uOpen * 0.94), 1.0);
}`;

class Sun {
  readonly object = new THREE.Group();
  private head = new THREE.Group();
  private rays: THREE.Mesh;
  private pupils: THREE.Mesh[];
  private material: THREE.ShaderMaterial;
  private face: SunFace = 'serious';
  private size = 1;
  private still = 0;
  private glance = 9;
  private aim = new THREE.Vector3();
  private sight = new THREE.Vector3(0, 0, 1);
  private stepped = -1;
  private readonly dummy = new THREE.Object3D();

  constructor(texture: THREE.Texture) {
    this.material = new THREE.ShaderMaterial({ vertexShader: FLAT_VERTEX, fragmentShader: FLAT_FRAGMENT, side: THREE.DoubleSide, uniforms: { uSnap: jank.uSnap, uFogColor: jank.uFogColor, uOpen: air.uOpen, uMap: { value: texture }, uCell: { value: new THREE.Vector2() } } });
    const paint = (g: THREE.BufferGeometry, color: string | null): THREE.BufferGeometry => {
      const n = g.getAttribute('position').count, tint = new Float32Array(n * 3), c = color === null ? new THREE.Vector3(-1, 0, 0) : raw(color, new THREE.Vector3());
      for (let i = 0; i < n; i++) c.toArray(tint, i * 3);
      return g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    };
    // The face is one photograph pushed onto the front of a cheap ball; it smears round the sides.
    const ball = new THREE.SphereGeometry(1, 12, 9), p = ball.getAttribute('position'), uv = ball.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) * 0.47, 0.5 + p.getY(i) * 0.47);
    this.head.add(new THREE.Mesh(paint(ball, null), this.material));
    const nose = new THREE.ConeGeometry(0.17, 0.62, 5); nose.rotateX(Math.PI / 2 + 0.25); nose.translate(0, -0.12, 1.15);
    this.head.add(new THREE.Mesh(paint(nose, '#e8700c'), this.material));
    this.pupils = [0, 1].map(() => { const m = new THREE.Mesh(paint(new THREE.CircleGeometry(1, 7), '#140804'), this.material); this.head.add(m); return m; });
    const ray = new THREE.BufferGeometry(), points: number[] = [];
    for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2, l = i % 2 ? 1.65 : 1.95, w = 0.17; points.push(Math.cos(a - w) * 1.12, Math.sin(a - w) * 1.12, 0, Math.cos(a + w) * 1.12, Math.sin(a + w) * 1.12, 0, Math.cos(a) * l, Math.sin(a) * l, 0); }
    ray.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); ray.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2));
    this.rays = new THREE.Mesh(paint(ray, '#ffd038'), this.material);
    this.object.add(this.head, this.rays);
  }

  /** where: direction in the sky. chaos: what it thinks of what you are doing, 0..1. joy: there are no stars left to find, 0..1. */
  update(frame: FrameView, camera: THREE.Camera, where: THREE.Vector3, chaos: number, joy: number): void {
    const player = frame.sim.player, moving = Math.abs(player.forwardVel) > 1 || !player.grounded;
    this.still = moving ? 0 : this.still + frame.dt;
    // The more you break, the closer it leans in to look.
    const size = 50 * (1 + 0.9 * chaos + 0.5 * joy);
    this.size += (size - this.size) * (1 - Math.exp(-frame.dt * 1.5));
    this.object.position.copy(camera.position).addScaledVector(where, 480);
    this.object.scale.setScalar(this.size);
    this.face = joy > 0 ? 'delighted' : chaos > 0.8 ? 'delighted' : chaos > 0.5 ? 'screaming' : chaos > 0.22 ? 'alarmed' : this.still > 45 ? 'asleep' : chaos > 0.06 ? 'suspicious' : 'serious';
    // Puppeteered at 8 fps: it looks somewhere else for a moment now and then, then snaps back to you.
    const beat = Math.floor(frame.time * 8);
    if (beat === this.stepped) return;
    this.stepped = beat;
    this.glance -= 1 / 8;
    if (this.glance < -1.6 || chaos > 0.2) this.glance = 7 + scatter(beat) * 11;
    if (this.glance < 0) this.aim.set(scatter(beat >> 3) * 600 - 300, 40, scatter((beat >> 3) + 0.5) * 600 - 300);
    else this.aim.set(frame.playerPos.x, frame.playerPos.y + 1, frame.playerPos.z);
    this.aim.sub(this.object.position).normalize();
    this.sight.lerp(this.aim, this.face === 'asleep' ? 0.02 : 0.55).normalize();
    this.dummy.position.set(0, 0, 0); this.dummy.lookAt(this.sight);
    this.head.quaternion.copy(this.dummy.quaternion);
    this.head.rotation.z += this.face === 'asleep' ? 0.35 : (joy + chaos * 0.4) * 0.35 * (beat % 4 < 2 ? 1 : -1) + (scatter(beat) - 0.5) * 0.05;
    this.dummy.lookAt(camera.position.x - this.object.position.x, camera.position.y - this.object.position.y, camera.position.z - this.object.position.z);
    this.rays.quaternion.copy(this.dummy.quaternion);
    this.rays.rotateZ(Math.floor(frame.time * (2 + 4 * chaos + 3 * joy)) * 0.12);
    const i = FACES.indexOf(this.face), eyes = EYES[this.face];
    (this.material.uniforms.uCell!.value as THREE.Vector2).set(i % 3, Math.floor(i / 3));
    this.pupils.forEach((pupil, k) => {
      pupil.visible = eyes !== null;
      if (!eyes) return;
      const wobble = this.face === 'delighted' ? (k ? 1 : -1) * 0.7 : 0, roam = eyes[4];
      const x = (eyes[k * 2]! + (scatter(beat + k * 0.4 * chaos) - 0.5) * roam * (0.3 + chaos) + wobble * roam) / FACE - 0.5, y = (eyes[k * 2 + 1]! + (scatter(beat + 0.7) - 0.5) * roam * 0.5) / FACE - 0.5;
      const px = x / 0.47, py = y / 0.47;
      pupil.position.set(px, py, Math.sqrt(Math.max(0.05, 1 - px * px - py * py)) + 0.04);
      pupil.lookAt(this.head.localToWorld(this.dummy.position.set(px * 2.2, py * 2.2, 3)));
      this.dummy.position.set(0, 0, 0);
      pupil.scale.setScalar((eyes[5] / FACE) * 2);
    });
  }
}

// ---------------------------------------------------------------- clouds

const CLOUDS = 20;
/** The clouds hop when there are no stars left to find. */
const joyful = { value: 0 };
function cloudMesh(): THREE.Mesh {
  // Six vertices a cloud plus four for its string; the shader does the travelling.
  const position: number[] = [], uv: number[] = [], orbit: number[] = [], index: number[] = [];
  for (let i = 0; i < CLOUDS; i++) {
    const kind = i % 7 === 3 ? 3 : i % 3, size = 46 + scatter(i) * 62, radius = 250 + scatter(i + 0.2) * 260, height = 58 + scatter(i + 0.4) * 150, angle = (i / CLOUDS) * Math.PI * 2 + scatter(i + 0.6), speed = (0.006 + 0.012 * scatter(i + 0.8)) * (i % 3 ? 1 : -1.6);
    const quad = (x0: number, y0: number, x1: number, y1: number, u0: number, u1: number, v0: number, v1: number): void => {
      const n = position.length / 3;
      for (const [x, y, u, v] of [[x0, y0, u0, v0], [x1, y0, u1, v0], [x1, y1, u1, v1], [x0, y1, u0, v1]] as const) { position.push(x, y, i); uv.push(u, v); orbit.push(radius, angle, speed, height); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    quad(-size / 2, -size / 2, size / 2, size / 2, kind / 4, (kind + 1) / 4, 0, 1);
    quad(size * 0.05 - 0.45, size * (kind === 3 ? -0.05 : 0.1), size * 0.05 + 0.45, 400, 9, 9, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('orbit', new THREE.Float32BufferAttribute(orbit, 4)); g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uMap: { value: painted('clouds') }, uTime: jank.uTime, uStep: jank.uStep, uSnap: jank.uSnap, uFogColor: jank.uFogColor, uOpen: air.uOpen, uSkyTint: air.uSkyTint, uJoy: joyful },
    vertexShader: /* glsl */`
      attribute vec4 orbit; varying vec2 vSt; uniform float uStep, uJoy; uniform vec2 uSnap;
      void main() {
        vSt = uv;
        float beat = floor(uStep * 12.0 + position.z * 0.37);
        float a = orbit.y + orbit.z * uStep;
        vec3 at = vec3(sin(a) * orbit.x, orbit.w + sin(beat * 0.11 + position.z) * 1.4 + uJoy * abs(sin(uStep * 2.2 + position.z)) * 14.0, cos(a) * orbit.x);
        // Hung from a nail: rocks a little, always flat on.
        float tilt = 0.03 * sin(beat * 0.17 + position.z * 2.0);
        vec2 q = vec2(position.x - position.y * tilt, position.y + position.x * tilt);
        vec4 clip = projectionMatrix * viewMatrix * vec4(at + vec3(cos(a), 0.0, -sin(a)) * q.x + vec3(0.0, q.y, 0.0), 1.0);
        if (clip.w > 0.1) clip.xy = floor(clip.xy / clip.w * uSnap + 0.5) / uSnap * clip.w;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vSt; uniform sampler2D uMap; uniform vec3 uFogColor, uSkyTint; uniform float uOpen;
      void main() {
        vec4 c = vSt.x > 2.0 ? vec4(0.42, 0.42, 0.45, 1.0) : texture2D(uMap, vSt);
        if (c.a < 0.5) discard;
        c.rgb *= uSkyTint;
        gl_FragColor = vec4(mix(c.rgb, uFogColor, 1.0 - uOpen * (vSt.x > 2.0 ? 0.45 : 0.86)), 1.0);
      }`,
  }));
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- the other islands

const CELLS = 84;
/** The whole level boiled down to a sheet thrown over it. Nothing at all for an empty world (a stub level). */
function sheetOver(level: LevelData): THREE.BufferGeometry {
  const half = level.halfSize, cell = (half * 2) / CELLS, top = new Float32Array(CELLS * CELLS).fill(-Infinity), sea = level.waters.reduce((y, w) => (w.maxX - w.minX > half * 1.5 ? Math.max(y, w.surfaceY) : y), -Infinity);
  const plot = (x: number, y: number, z: number): void => { const i = Math.floor((x + half) / cell), j = Math.floor((z + half) / cell); if (i >= 0 && j >= 0 && i < CELLS && j < CELLS && y > top[j * CELLS + i]!) top[j * CELLS + i] = y; };
  for (const t of level.tris) {
    if (t.invisible) continue;
    const n = Math.min(24, Math.ceil(Math.max(Math.abs(t.a.x - t.b.x), Math.abs(t.a.z - t.b.z), Math.abs(t.c.x - t.b.x), Math.abs(t.c.z - t.b.z), Math.abs(t.a.x - t.c.x), Math.abs(t.a.z - t.c.z)) / cell * 1.5) + 1);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; plot(t.a.x * w + t.b.x * u + t.c.x * v, t.a.y * w + t.b.y * u + t.c.y * v, t.a.z * w + t.b.z * u + t.c.z * v); }
  }
  const floor = Number.isFinite(sea) ? sea : Math.min(...level.tris.map(t => Math.min(t.a.y, t.b.y, t.c.y))) - 1;
  const position: number[] = [], index: number[] = [];
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) position.push(((i + 0.5) * cell - half) * UNIT, Math.max(top[j * CELLS + i]!, floor) * UNIT, ((j + 0.5) * cell - half) * UNIT);
  for (let j = 0; j + 1 < CELLS; j++) for (let i = 0; i + 1 < CELLS; i++) {
    const a = j * CELLS + i, b = a + 1, c = a + CELLS, d = c + 1;
    if (Math.max(top[a]!, top[b]!, top[c]!, top[d]!) > floor + 40) index.push(a, c, d, a, d, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setIndex(index);
  return g;
}
/** ...and drawn eight times, in the haze at the end of the sea: at every place where it is also. */
function ghostMesh(): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFogColor: jank.uFogColor, uSnap: jank.uSnap, uSunDir: jank.uSunDir, uOpen: air.uOpen },
    vertexShader: /* glsl */`
      varying vec3 vW; uniform vec2 uSnap;
      void main() {
        vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz;
        vec4 clip = projectionMatrix * viewMatrix * w;
        if (clip.w > 0.1) clip.xy = floor(clip.xy / clip.w * uSnap * 0.5 + 0.5) / uSnap * 2.0 * clip.w;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vW; uniform float uOpen; uniform vec3 uFogColor, uSunDir;
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        vec3 c = uFogColor * mix(vec3(0.56, 0.66, 0.84), vec3(0.8, 0.86, 0.94), dot(n, uSunDir) * 0.5 + 0.5);
        gl_FragColor = vec4(mix(c, uFogColor, 1.0 - uOpen * (0.4 + 0.4 * clamp(vW.y / 70.0, 0.0, 1.0))), 1.0);
      }`,
  }), 8);
  const at4 = new THREE.Matrix4();
  let n = 0;
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (x || z) m.setMatrixAt(n++, at4.makeTranslation(x * PU * UNIT, 0, z * PU * UNIT));
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- all of it

export class Sky {
  readonly object = new THREE.Group();
  private box: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private sun: Sun;
  private clouds: THREE.Mesh;
  private ghosts = ghostMesh();

  constructor() {
    this.box = new THREE.Mesh(boxGeometry(), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthWrite: false,
      uniforms: { uMap: { value: painted('sky') }, uFogColor: jank.uFogColor, uSkyTint: air.uSkyTint, uOpen: air.uOpen },
      vertexShader: /* glsl */`varying vec2 vSt; varying vec3 vDir; void main() { vSt = uv; vDir = position; gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 10.0, 1.0)).xyww; }`,
      fragmentShader: /* glsl */`
        varying vec2 vSt; varying vec3 vDir; uniform sampler2D uMap; uniform vec3 uFogColor, uSkyTint; uniform float uOpen;
        ${GLSL_TOOLS}
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = texture2D(uMap, vSt).rgb * uSkyTint;
          float haze = smoothstep(0.26, 0.0, abs(d.y + 0.015));
          haze = floor(haze * 10.0 + bayer4(gl_FragCoord.xy)) / 10.0;
          gl_FragColor = vec4(mix(c, uFogColor, clamp(max(haze, 1.0 - uOpen), 0.0, 1.0)), 1.0);
        }`,
    }));
    this.box.frustumCulled = false;
    // Last of what is solid, at the very back, so that only what is really sky gets painted.
    this.box.renderOrder = 5;
    this.sun = new Sun(painted('sun'));
    this.clouds = cloudMesh();
    this.object.add(this.box, this.sun.object, this.clouds, this.ghosts);
  }
  /** See what the island looks like from far away. */
  survey(level: LevelData): void { this.ghosts.geometry = sheetOver(level); }

  /** chaos and joy: 0..1, for the sun's face; see there. The sky is the same in every universe. */
  update(frame: FrameView, camera: THREE.Camera, chaos: number, joy: number): void {
    this.sun.update(frame, camera, jank.uSunDir.value, chaos, joy);
    joyful.value = joy;
    this.sun.object.visible = this.clouds.visible = this.ghosts.visible = air.uOpen.value > 0.02;
  }
}
