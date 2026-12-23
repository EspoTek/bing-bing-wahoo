/**
 * Stars. The most desirable thing on the island: gold, fat, wet, and aware of you. On the back they have a bum.
 * Everything is instanced: one draw call per mouth in use, one each for eyes, lids, halos and beams, however many stars there are.
 */
import * as THREE from 'three';
import { TICK, type EntityView, type FrameView } from '../../contracts.ts';
import { clamp, lerp, seeded, smooth, turnTo } from '../../math.ts';
import { GLSL_TOOLS, jank } from '../../render/jank.ts';
import { makeJankMaterial, paintTexture } from '../../render/materials.ts';
import { facets, Instances, joined, type Corner } from '../instances.ts';
import { locate, nowhere } from '../whereabouts.ts';

const TIP = 0.82, DENT = 0.44, PLATE = 0.36, EDGE = 0.13, FACE_Z = 0.3;
const EYE = 0.165, EYE_X = 0.185, EYE_Y = 0.13, EYE_Z = 0.25;
/** A star is wide and a thief's face is the point of a thief: it is held this much higher than the sim says, metres. */
export const HELD_HIGHER = 0.6;
/** Seconds that a collected star goes on for. */
const FAREWELL = 1.5;
const MOUTHS = ['snore', 'smug', 'grin', 'scream'] as const;
type Mouth = (typeof MOUTHS)[number];

export function starBody(): THREE.BufferGeometry {
  // Outline: each arm ends in two corners, so that it is a fat thing and not a weapon.
  const rim: [number, number, number][] = [], plate: [number, number][] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, d = 0.17;
    for (const s of [-1, 1]) rim.push([Math.sin(a + s * d) * TIP, Math.cos(a + s * d) * TIP, EDGE * 0.75]);
    const b = a + Math.PI / 5;
    rim.push([Math.sin(b) * DENT, Math.cos(b) * DENT, EDGE * 1.25]);
    plate.push([Math.sin(b) * PLATE, Math.cos(b) * PLATE]);
  }
  const polygons: Corner[][] = [];
  for (const front of [true, false]) {
    const s = front ? 1 : -1;
    const at = (x: number, y: number, z: number): Corner => ({ p: [x, y, z * s], uv: [(front ? 0.25 : 0.75) + (x * s) / 3.6, 0.5 + y / 1.8] });
    const push = (...c: Corner[]) => polygons.push(front ? c.reverse() : c);
    push(...plate.map(([x, y]) => at(x, y, FACE_Z)));
    for (let k = 0; k < 5; k++) {
      const before = plate[(k + 4) % 5]!, here = plate[k]!, dent0 = rim[((k + 4) % 5) * 3 + 2]!, a = rim[k * 3]!, b = rim[k * 3 + 1]!, dent1 = rim[k * 3 + 2]!;
      const ridge: Corner = at(Math.sin((k / 5) * Math.PI * 2) * PLATE * 0.98, Math.cos((k / 5) * Math.PI * 2) * PLATE * 0.98, FACE_Z + 0.01);
      push(at(before[0], before[1], FACE_Z), at(...dent0), at(...a), ridge);
      push(ridge, at(...a), at(...b));
      push(ridge, at(...b), at(...dent1), at(here[0], here[1], FACE_Z));
      push(at(before[0], before[1], FACE_Z), ridge, at(here[0], here[1], FACE_Z));
    }
  }
  for (let i = 0; i < 15; i++) {
    const a = rim[i]!, b = rim[(i + 1) % 15]!, u = i / 15 * 0.2;
    const c = (p: readonly [number, number, number], s: number): Corner => ({ p: [p[0], p[1], p[2] * s], uv: [0.02 + u, 0.03 + 0.03 * s] });
    polygons.push([c(a, 1), c(b, 1), c(b, -1), c(a, -1)]);
  }
  // Behind, low down: two of them.
  const cheeks = [1, -1].map(s => {
    const g = new THREE.SphereGeometry(0.245, 9, 7);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.93 + (uv.getX(i) - 0.5) * 0.1, 0.1 + (uv.getY(i) - 0.5) * 0.18);
    return g.scale(1, 1.05, 0.8).translate(s * 0.18, -0.15, -FACE_Z + 0.02);
  });
  return joined([facets(polygons), ...cheeks]);
}

const GOLD = '#ffc81e';
function skin(mouth: Mouth): THREE.CanvasTexture {
  return paintTexture(256, 128, ctx => {
    const random = seeded(77);
    ctx.fillStyle = GOLD; ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 70; i++) {
      const x = random() * 256, y = random() * 128, r = 6 + random() * 18, g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, ['#fff0a0', '#ff9c00', '#ffdc50'][Math.floor(random() * 3)]!); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.35; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    // One unit of the star is 71 texels here; the middle of the face is (64, 64).
    const blush = (x: number, y: number, r: number, colour: string) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, colour); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    blush(42, 68, 10, '#ff5c4ccc'); blush(86, 68, 10, '#ff5c4ccc');
    // Skin, not gold: bottom right corner of the sheet, out of the way of the arms.
    ctx.fillStyle = '#ffa48c'; ctx.fillRect(218, 98, 38, 30); blush(238, 114, 15, '#ff6c74');
    blush(192, 74, 26, '#a8480099');
    ctx.lineJoin = 'round';
    const shape = (points: [number, number][]) => { ctx.beginPath(); for (const [x, y] of points) ctx.lineTo(64 + x, 64 + y); ctx.closePath(); };
    const ink = '#4a1408';
    if (mouth === 'snore') {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(66, 78, 5, 4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8587c'; ctx.fillRect(66, 79, 4, 3);
      ctx.fillStyle = '#bff0ff'; ctx.fillRect(70, 80, 2, 12); ctx.fillRect(69, 90, 4, 4); // and he dribbles
    } else if (mouth === 'smug') {
      ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(48, 77); ctx.quadraticCurveTo(66, 88, 84, 70); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(82, 66); ctx.lineTo(87, 74); ctx.stroke();
      ctx.fillStyle = '#fff6d8'; ctx.fillRect(72, 77, 4, 4);
    } else if (mouth === 'grin') {
      ctx.fillStyle = ink; shape([[-24, 6], [-14, 11], [0, 13], [14, 11], [24, 6], [18, 20], [8, 26], [-8, 26], [-18, 20]]); ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#fff6d8'; ctx.fillRect(38, 66, 52, 13); ctx.fillStyle = '#efe0b0'; ctx.fillRect(38, 85, 52, 8);
      ctx.fillStyle = ink; for (let x = 40; x < 90; x += 6) ctx.fillRect(x, 60, 1, 40);
      ctx.restore();
    } else {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(64, 84, 15, 19, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#fff6d8'; ctx.fillRect(44, 62, 40, 9); ctx.fillStyle = ink; for (let x = 50; x < 84; x += 6) ctx.fillRect(x, 60, 1, 12);
      ctx.fillStyle = '#e8587c'; ctx.beginPath(); ctx.ellipse(64, 101, 11, 10, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
  });
}
function eyeball(): THREE.BufferGeometry { return new THREE.SphereGeometry(EYE, 9, 7).rotateY(-Math.PI / 2); }
const eyePaint = (): THREE.CanvasTexture => paintTexture(64, 32, ctx => {
  ctx.fillStyle = '#fffbec'; ctx.fillRect(0, 0, 64, 32);
  ctx.strokeStyle = '#e04838'; ctx.lineWidth = 1; ctx.globalAlpha = 0.55;
  for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i % 2 ? 14 : 50, 4 + i * 3); ctx.lineTo(i % 2 ? 23 : 41, 8 + ((i * 7) % 17)); ctx.stroke(); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1c1008'; ctx.beginPath(); ctx.ellipse(32, 16, 6, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(28, 11, 3, 3);
});

/** Light you can see from the other side of the island. It ignores fog and never gets thinner than a couple of pixels. */
function glow(kind: 'halo' | 'beam'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthWrite: false, side: THREE.DoubleSide, uniforms: { uStep: jank.uStep },
    vertexShader: /* glsl */`
      varying vec2 vP; varying float vAway, vSeed; uniform float uStep;
      void main() {
        vec3 at = instanceMatrix[3].xyz; float size = length(instanceMatrix[1].xyz);
        vec3 to = cameraPosition - at; vAway = length(to); vSeed = fract(at.x * 0.37 + at.z * 0.73);
        vP = position.xy;
        ${kind === 'halo' ? /* glsl */`
        float r = max(1.5, vAway * 0.05) * size;
        vec4 v = viewMatrix * vec4(at, 1.0); v.xy += position.xy * r; v.z += 0.1;
        gl_Position = projectionMatrix * v;` : /* glsl */`
        vec3 side = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-4, 0.0, 0.0));
        float w = max(0.3, vAway * 0.008) * size * (1.0 - 0.35 * position.y);
        vec3 p = at + side * position.x * w; p.y += position.y * (11.0 + vAway * 0.09) * size;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);`}
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP; varying float vAway, vSeed; uniform float uStep;
      ${GLSL_TOOLS}
      void main() {
        float grid = bayer4(gl_FragCoord.xy), k, near = smoothstep(4.0, 26.0, vAway);
        ${kind === 'halo' ? /* glsl */`
        float r = length(vP), a = atan(vP.y, vP.x);
        float rays = step(0.0, sin(a * 7.0 + uStep * 1.3 + vSeed * 6.0)) * (0.62 + 0.38 * sin(a * 3.0 - uStep * 2.1));
        // From far off there is a solid heart to it: the star itself is only a few pixels then.
        k = (1.0 - r) * mix(0.35, 1.25, rays) * mix(0.3, 1.0, near) + 1.2 * smoothstep(0.42, 0.12, r) * smoothstep(25.0, 60.0, vAway);
        if (r > 1.0) discard;` : /* glsl */`
        k = (1.0 - vP.y) * (1.0 - vP.y) * (1.0 - abs(vP.x) * 0.75) * mix(0.0, 1.2, near) * (0.86 + 0.14 * sin(vP.y * 40.0 - uStep * 9.0));`}
        if (k <= grid * 0.92 + 0.05) discard;
        gl_FragColor = vec4(mix(vec3(1.0, 0.80, 0.16), vec3(1.0, 0.98, 0.78), clamp(k * 1.1 - 0.1, 0.0, 1.0)), 1.0);
      }`,
  });
}

interface Nerves { /** Turned this far, radians. */ yaw: number; turnedAt: number; startled: number; near: boolean; open: number; /** Metres above where it is. */ lift: number }

export class Stars {
  readonly object = new THREE.Group();
  private readonly bodies: Record<Mouth, Instances>;
  private readonly eyes: Instances;
  private readonly lids: Instances;
  private readonly halos: Instances;
  private readonly beams: Instances;
  private readonly nerves = new Map<number, Nerves>();
  private readonly at = nowhere();

  constructor(count: number) {
    const shape = starBody(), look = { glow: 0.42, shine: 0.85, jitter: 0.4, affine: 0.1 };
    this.bodies = Object.fromEntries(MOUTHS.map(m => [m, new Instances(shape, makeJankMaterial({ ...look, map: skin(m) }), count)])) as Record<Mouth, Instances>;
    this.eyes = new Instances(eyeball(), makeJankMaterial({ map: eyePaint(), glow: 0.5, shine: 0.6, jitter: 0.4, affine: 0 }), count * 2);
    // A lid is the upper half of a slightly bigger ball, hinged at the sides.
    this.lids = new Instances(new THREE.SphereGeometry(EYE * 1.1, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), makeJankMaterial({ color: '#e08a10', glow: 0.3, shine: 0.5, jitter: 0.4, doubleSided: true }), count * 2);
    this.halos = new Instances(new THREE.PlaneGeometry(2, 2), glow('halo'), count);
    this.beams = new Instances(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), glow('beam'), count);
    this.halos.mesh.renderOrder = this.beams.mesh.renderOrder = 2;
    for (const i of this.all()) this.object.add(i.mesh);
  }
  private *all(): Generator<Instances> { yield* Object.values(this.bodies); yield this.eyes; yield this.lids; yield this.halos; yield this.beams; }

  begin(): void { for (const i of this.all()) i.begin(); }
  end(): void { for (const i of this.all()) i.end(); }

  /** One star, this frame. Those that are gone or somewhere else are left out by this, too. */
  show(e: EntityView, frame: FrameView): void {
    const leaving = e.state === 'collected' ? (e.stateTicks + frame.alpha) * TICK : -1;
    if (leaving >= 0 ? leaving >= FAREWELL || !this.nerves.has(e.id) : !e.active) return;
    const at = locate(e, frame.alpha, this.at), { playerPos: hero, time } = frame;
    let n = this.nerves.get(e.id);
    if (!n) this.nerves.set(e.id, n = { yaw: e.id * 2.4, turnedAt: 0, startled: -9, near: false, open: 0, lift: 0 });
    const temper = e.id % 3, step = Math.floor(time * 10) / 10, beat = Math.floor(time * 10);
    const dx = hero.x - at.x, dy = hero.y + 1 - at.y, dz = hero.z - at.z, away = Math.hypot(dx, dy, dz), toHero = Math.atan2(dx, dz);
    if (leaving >= 0) { this.leave(n, leaving, frame); return; }

    // In somebody's hands. It would rather not be.
    const taken = e.state === 'stolen';
    n.lift += ((taken ? HELD_HIGHER : 0) - n.lift) * (1 - Math.exp(-frame.dt * 12));
    at.y += n.lift;
    const near = taken || away < (n.near ? 11 : 8.5);
    if (near && !n.near) n.startled = time;
    n.near = near;
    const shock = clamp(1 - (time - n.startled) / 0.5, 0, 1);
    // From afar they turn, in jerks, now and then the other way. When you come close they stop, and look at you.
    if (beat !== n.turnedAt) {
      n.turnedAt = beat;
      if (near) n.yaw += clamp(turnTo(n.yaw, toHero), -1, 1) * 0.6;
      else if ((beat + e.id * 5) % 23 > 5) n.yaw += (beat + e.id) % 61 < 4 ? -0.5 : 0.21;
    }
    const bob = Math.sin(step * 2.2 + e.id) * 0.07, wobble = near ? Math.sin(beat * 2.1) * 0.05 : Math.sin(beat * 0.9 + e.id) * 0.09;
    const panic = taken ? Math.sin(beat * 2.7) * 0.12 : 0, breath = 1 + Math.sin(step * (temper === 0 && !near ? 1.6 : 3.1) + e.id) * 0.05, scale = (taken ? 0.86 : 1) + 0.35 * shock * Math.sin(shock * 20);
    P.set(at.x, at.y + bob + shock * 0.25, at.z); Q.setFromEuler(E.set(0, n.yaw, wobble + panic)); S.set(scale / breath, scale * breath, scale);
    const awake = temper !== 0 || near || time - n.startled < 1.5;
    const wanted = !awake ? 0 : shock > 0 || taken ? 1 : temper === 1 ? 0.5 : near ? 0.95 : temper === 2 ? 0.8 : 0.35;
    n.open += clamp(wanted - n.open, -0.12, 0.35);
    this.draw(n, shock > 0.2 || (taken && beat % 9 < 6) ? 'scream' : !awake ? 'snore' : temper === 2 ? 'grin' : 'smug', near ? V.set(hero.x, hero.y + 1.3, hero.z) : null, shock, e.id);
    M.makeScale(1, 1, 1).setPosition(at.x, at.y, at.z);
    this.halos.add(M); this.beams.add(M);
  }

  /** P, Q and S say where the body is. */
  private draw(n: Nerves, mouth: Mouth, target: THREE.Vector3 | null, pop: number, id: number): void {
    M.compose(P, Q, S);
    this.bodies[mouth].add(M);
    for (const s of [1, -1]) {
      const size = 1 + pop * (s > 0 ? 0.7 : 0.45), ex = s * EYE_X, ey = EYE_Y + s * 0.012, ez = EYE_Z + pop * 0.12;
      let yaw = s * 0.12, pitch = 0;
      if (target) {
        // In the star's own axes: how far round to look. The left one is a bit off.
        W.copy(target).sub(P).applyQuaternion(IQ.copy(Q).invert());
        yaw = clamp(Math.atan2(W.x - ex, Math.max(W.z, 0.3)), -0.85, 0.85) + (s > 0 ? 0.09 : 0); pitch = clamp(-Math.atan2(W.y - ey, Math.hypot(W.x, W.z)), -0.7, 0.7);
      } else if (id % 3 === 2) { yaw = Math.sin(n.turnedAt * 0.37 + id) * 0.5; }
      O.set(ex, ey, ez); L.compose(O, EQ.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')), U.setScalar(size)).premultiply(M);
      this.eyes.add(L);
      L.compose(O, EQ.setFromEuler(E.set(1.45 - n.open * 2.7, 0, s * (id % 3 === 1 ? -0.22 : 0.1))), U.setScalar(size)).premultiply(M);
      this.lids.add(L);
    }
  }

  /** Being collected: horror; up over his hat, once round; there it finds that it likes it; and then in, all the way, like a sword down a throat. */
  private leave(n: Nerves, t: number, frame: FrameView): void {
    const { playerPos: hero } = frame, at = this.at, up = smooth((t - 0.16) / 0.32), going = smooth((t - 1.08) / 0.34), shock = 1 - smooth((t - 0.1) / 0.2);
    P.set(lerp(at.x, hero.x, up), lerp(at.y, hero.y + 3.05, up) + 0.12 * Math.sin(t * 7) * (1 - going) - going * 1.7, lerp(at.z, hero.z, up));
    // Down first, before it goes; and round only the once.
    const breath = 1 + 0.32 * shock * Math.sin(t * 38) + 0.12 * Math.sin(t * 15) * (1 - going), low = smooth((t - 0.86) / 0.18) * (1 - going);
    Q.setFromEuler(E.set(0, Math.atan2(this.eye.x - hero.x, this.eye.z - hero.z), -Math.PI * 2 * smooth((t - 0.2) / 0.6)));
    const size = 1.2 - 0.1 * shock, thin = lerp(1, 0.14, going);
    S.set(size * thin * (2 - breath) * (1 + 0.25 * low), size * breath * lerp(1, 2.4, going) * (1 - 0.3 * low) * (going > 0.97 ? 0.01 : 1), size * thin);
    n.open = t < 0.45 ? 1 : lerp(n.open, going > 0.05 ? 1 : 0.9, 0.3);
    this.draw(n, t < 0.42 ? 'scream' : 'grin', this.eye, Math.max(shock, 0.8 * going), 2);
    M.makeScale(1.6 - going, 1.6 - going, 1.6 - going).setPosition(P.x, P.y, P.z);
    this.halos.add(M);
  }
  /** Where the camera is; EntityCast keeps it up to date. */
  readonly eye = new THREE.Vector3();
}

const P = new THREE.Vector3(), S = new THREE.Vector3(), O = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3();
const Q = new THREE.Quaternion(), EQ = new THREE.Quaternion(), IQ = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), L = new THREE.Matrix4();
