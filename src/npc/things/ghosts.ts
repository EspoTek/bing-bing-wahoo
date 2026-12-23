/**
 * Three stars exist only in other universes. Over their pedestals here hangs the ghost of each: a star under a sheet, pale and see-through, sorry not to be of any use.
 * It sighs. It turns to where it really is, and goes there: one hop for every universe, east or west first and then north or south. There it looks back at whoever is watching,
 * a little hopeful, fades, and comes back over the pedestal. From another universe the hops show the way from there. In its own there is the star itself, and no ghost.
 */
import * as THREE from 'three';
import type { EntityView, FrameView } from '../../contracts.ts';
import { clamp, smooth, turnTo } from '../../math.ts';
import { jank } from '../../render/jank.ts';
import { facets, type Corner } from '../instances.ts';
import { locate, nowhere } from '../whereabouts.ts';

/** Metres from one landing to the next, and how high it goes in between. */
const LEAP = 3, HIGH = 1.3;
/** Seconds: over the pedestal, coming back included; looking where it is about to go; all the hops together, and one of them at most; being there; fading there, and coming back here. */
const HOME = 4.4, LOOK = 1, GOING = 3.8, HOP = 0.7, THERE = 1.5, FADE = 0.8;
/** Further away than this many universes it only shows the direction, and does not arrive. */
const MOST = 9;
const CAPACITY = 8;
/** Metres; nobody sees one from further away. */
const REACH = 150;

/** The landings between here and `dx`, `dz` universes away: [east, south], the first being home. */
export function wayThere(dx: number, dz: number): { steps: (readonly [number, number])[]; arrives: boolean } {
  const all = Math.abs(dx) + Math.abs(dz), share = Math.min(1, MOST / all);
  // Rounded so that neither direction is ever left out.
  const east = Math.sign(dx) * Math.max(Math.round(Math.abs(dx) * share), dx ? 1 : 0), south = Math.sign(dz) * Math.max(Math.round(Math.abs(dz) * share), dz ? 1 : 0);
  const steps: (readonly [number, number])[] = [[0, 0]];
  for (let i = 1; i <= Math.abs(east); i++) steps.push([Math.sign(east) * i, 0]);
  for (let i = 1; i <= Math.abs(south); i++) steps.push([east, Math.sign(south) * i]);
  return { steps, arrives: all <= MOST };
}

export interface Moment {
  act: 'home' | 'look' | 'go' | 'there' | 'fade';
  /** The landing it left last, 0..1 of the way to the next, and 0..1 of how high it is on the way. */
  from: number; on: number; up: number;
  /** Seconds into the act; while going, 0..1 through this hop. */
  t: number;
  /** 0..1: how much of it there is to be seen. */
  there: number;
}
/** What it is doing `t` seconds into a round, with so many hops to do. */
export function momentOf(t: number, hops: number): Moment {
  const hop = Math.min(HOP, GOING / hops), going = hop * hops;
  let u = t % (HOME + LOOK + going + THERE + FADE);
  if (u < HOME) return { act: 'home', from: 0, on: 0, up: 0, t: u, there: smooth(u / FADE) };
  if ((u -= HOME) < LOOK) return { act: 'look', from: 0, on: 0, up: 0, t: u, there: 1 };
  if ((u -= LOOK) < going) {
    // Down into the knees it has not got, over, and down again; a moment on the spot before the next.
    const from = Math.min(Math.floor(u / hop), hops - 1), k = u / hop - from, air = clamp((k - 0.12) / 0.66);
    return { act: 'go', from, on: smooth(air), up: 4 * air * (1 - air), t: k, there: 1 };
  }
  if ((u -= going) < THERE) return { act: 'there', from: hops, on: 0, up: 0, t: u, there: 1 };
  return { act: 'fade', from: hops, on: 0, up: 0, t: u - THERE, there: 1 - smooth((u - THERE) / FADE) };
}

/** Three arms of a star, and below them a sheet: two arms that have gone long and limp, and a tail between them. Puffed up like a cushion, in front and behind. */
function sheet(): THREE.BufferGeometry {
  const at = (degrees: number, r: number): [number, number] => [Math.sin((degrees / 180) * Math.PI) * r, Math.cos((degrees / 180) * Math.PI) * r];
  const right: [number, number][] = [at(10, 0.86), at(36, 0.45), at(62, 0.84), at(82, 0.84), at(106, 0.46), [0.56, -0.62], [0.62, -0.98], [0.38, -1.06], [0.24, -0.72], [0.1, -1.18]];
  const rim = [...right, ...right.map(([x, y]): [number, number] => [-x, y]).reverse()], polygons: Corner[][] = [];
  const corner = ([x, y]: readonly [number, number], k: number, z: number): Corner => ({ p: [x * k, (y + 0.05) * k - 0.05, z], uv: [0, 0] });
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i]!, b = rim[(i + 1) % rim.length]!;
    for (const s of [1, -1]) {
      const push = (...c: Corner[]) => polygons.push(s > 0 ? c.reverse() : c);
      push(corner(a, 1, 0.1 * s), corner(b, 1, 0.1 * s), corner(b, 0.6, 0.36 * s), corner(a, 0.6, 0.36 * s));
      push(corner([0, -0.05], 1, 0.4 * s), corner(a, 0.6, 0.36 * s), corner(b, 0.6, 0.36 * s));
    }
    polygons.push([corner(a, 1, 0.1), corner(b, 1, 0.1), corner(b, 1, -0.1), corner(a, 1, -0.1)]);
  }
  return facets(polygons);
}

const material = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  transparent: true, uniforms: { uTime: jank.uTime, uSnap: jank.uSnap, uFogColor: jank.uFogColor, uSunDir: jank.uSunDir },
  vertexShader: /* glsl */`
    // ghost: how much of it there is, smile (-1..1), lids (0 shut, 1 open), size of the eyes. gaze: where to, and its own phase; how fast it is going, for the sheet.
    attribute vec4 ghost, gaze;
    varying vec3 vP, vN, vFlat, vWorld; varying vec4 vGhost, vGaze; varying float vAway;
    uniform float uTime; uniform vec2 uSnap;
    void main() {
      vP = position; vFlat = normal; vGhost = ghost; vGaze = gaze;
      // The lower it is, the more it is cloth.
      float loose = smoothstep(-0.25, -1.15, position.y), w = uTime * 2.4 + gaze.z;
      vec3 p = position;
      p.x += loose * (0.1 * sin(w + position.y * 3.0) + 0.05 * sin(w * 1.7 + position.x * 5.0));
      p.y += loose * 0.07 * sin(w * 1.3 + position.x * 6.0);
      p.z += loose * (0.12 * sin(w * 0.9 + position.x * 4.0) - 0.45 * gaze.w);
      vec4 world = instanceMatrix * vec4(p, 1.0);
      vN = normalize(mat3(instanceMatrix) * normal); vWorld = world.xyz; vAway = distance(world.xyz, cameraPosition);
      vec4 clip = projectionMatrix * viewMatrix * world;
      if (clip.w > 0.15) { vec2 grid = uSnap * 1.6; clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w; }
      gl_Position = clip;
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vP, vN, vFlat, vWorld; varying vec4 vGhost, vGaze; varying float vAway;
    uniform vec3 uFogColor, uSunDir;
    void main() {
      vec3 n = normalize(vN);
      float lit = 0.5 + 0.5 * dot(n, uSunDir), low = smoothstep(-0.35, -1.15, vP.y);
      vec3 c = mix(vec3(0.98, 0.80, 0.44), vec3(1.0, 0.97, 0.80), lit);
      // Thinner towards the hem, and a light round the edge. Never quite solid, never quite gone.
      float edge = 1.0 - abs(dot(n, normalize(cameraPosition - vWorld)));
      c = mix(c, vec3(1.0, 1.0, 0.94), smoothstep(0.35, 0.9, edge));
      float body = mix(0.8, 0.46, low);
      if (vFlat.z > 0.1) {
        // Eyes that look up from under, with lids that slope outwards, and brows to match.
        for (float s = -1.0; s < 1.5; s += 2.0) {
          float r = 0.165 * vGhost.w;
          vec2 e = (vP.xy - vec2(0.205 * s * mix(1.0, vGhost.w, 0.6), 0.1)) / r;
          float d = length(e), lid = 1.15 - 1.9 * (1.0 - vGhost.z) - 0.42 * e.x * s;
          if (d < 1.0) {
            body = 0.96;
            c = e.y > lid ? vec3(0.93, 0.80, 0.55) : distance(e, vGaze.xy * 0.42) < 0.46 ? vec3(0.13, 0.09, 0.16) : vec3(1.0);
            if (d > 0.84 || abs(e.y - lid) < 0.09) c = vec3(0.42, 0.30, 0.24);
          }
          vec2 b = (vP.xy - vec2(0.215 * s * mix(1.0, vGhost.w, 0.6), 0.1 + r * 1.38)) / r;
          if (abs(b.x) < 0.75 && abs(b.y + 0.5 * b.x * s) < 0.16) { c = vec3(0.42, 0.30, 0.24); body = 0.9; }
        }
        // Mouth: down at the corners, up when it has arrived.
        float bend = vP.y + 0.2 - vGhost.y * (vP.x * vP.x * 2.6 - 0.03);
        if (abs(bend) < 0.028 && abs(vP.x) < 0.125) { c = vec3(0.42, 0.30, 0.24); body = 0.9; }
      }
      c = mix(c, uFogColor, clamp(vAway * 0.003, 0.0, 0.35));
      // In nobody's way, the camera's included.
      gl_FragColor = vec4(c, body * vGhost.x * smoothstep(1.2, 4.5, vAway));
    }`,
});

interface Haunt { /** When its first round began, so that one begins at its beginning when somebody gets near. */ since: number; yaw: number; lean: number }

export class Ghosts {
  readonly object: THREE.InstancedMesh;
  readonly eye = new THREE.Vector3();
  private count = 0;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly gaze: THREE.InstancedBufferAttribute;
  private readonly at = nowhere();
  private readonly haunts = new Map<number, Haunt>();

  constructor() {
    const g = sheet(), four = () => new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('ghost', this.look = four()); g.setAttribute('gaze', this.gaze = four());
    this.object = new THREE.InstancedMesh(g, material(), CAPACITY);
    this.object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.object.frustumCulled = false;
    this.object.count = 0;
  }

  begin(): void { this.count = 0; }
  end(): void {
    const { object, count } = this;
    object.count = count; object.visible = count > 0;
    if (count) object.instanceMatrix.needsUpdate = this.look.needsUpdate = this.gaze.needsUpdate = true;
  }

  /** A star that is somewhere else (data.elsewhere, ux, uz) and not here. */
  show(e: EntityView, frame: FrameView): void {
    if (!e.data.elsewhere || e.active || e.state === 'collected') return;
    const at = locate(e, frame.alpha, this.at), { eye } = this, { playerPos: hero, universe: here, time } = frame, away = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
    if (away > REACH) { this.haunts.delete(e.id); return; }
    let h = this.haunts.get(e.id);
    // Not all of them in step.
    if (!h) this.haunts.set(e.id, h = { since: time - (e.id % 3) * 0.7, yaw: Math.atan2(eye.x - at.x, eye.z - at.z), lean: 0 });
    const dx = e.data.ux! - here.x, dz = e.data.uz! - here.z;
    // On the way in the numbers change a tick before the star does.
    if (dx === 0 && dz === 0) return;
    const { steps, arrives } = wayThere(dx, dz), hops = steps.length - 1, m = momentOf(time - h.since, hops), phase = e.id * 1.9;
    const from = steps[m.from]!, to = steps[Math.min(m.from + 1, hops)]!, last = steps[Math.max(Math.min(m.from + 1, hops) - 1, 0)]!;
    const x = at.x + (from[0] + (to[0] - from[0]) * m.on) * LEAP, z = at.z + (from[1] + (to[1] - from[1]) * m.on) * LEAP;
    // Never less than a dozen pixels tall, and at a distance mostly eyes.
    const size = Math.max(1.15, away * 0.042), far = clamp((away - 12) / 40);

    // At home and once there it faces whoever has come; in between, where it is going, leaning into it, with half an eye on them.
    const watched = m.act === 'home' || m.act === 'there' || m.act === 'fade', near = Math.hypot(hero.x - x, hero.y + 0.8 - at.y, hero.z - z);
    const toEye = Math.atan2(eye.x - x, eye.z - z), way = Math.atan2(to[0] - last[0], to[1] - last[1]);
    const goal = !watched ? way + clamp(turnTo(way, toEye), -0.8, 0.8) : near < 14 ? Math.atan2(hero.x - x, hero.z - z) : toEye;
    h.yaw += turnTo(h.yaw, goal) * (1 - Math.exp(-frame.dt * 5));
    h.lean += ((m.act === 'look' ? 0.3 : m.act === 'go' ? 0.42 : 0) - h.lean) * (1 - Math.exp(-frame.dt * 6));

    // One sigh a round: up, held, and all of it out again, with the eyes shut.
    const sigh = m.act === 'home' ? smooth((m.t - 1.6) / 0.7) * (1 - smooth((m.t - 2.5) / 0.35)) : 0, spent = m.act === 'home' ? smooth((m.t - 2.5) / 0.35) * (1 - smooth((m.t - 3.2) / 0.8)) : 0;
    const crouch = m.act === 'go' ? Math.max(1 - m.t / 0.12, clamp((m.t - 0.78) / 0.22), 0) : 0, tall = 1 + 0.09 * sigh - 0.13 * spent - 0.2 * Math.sin(crouch * Math.PI) + 0.16 * m.up, wide = 1 / Math.sqrt(tall);
    // Looks at him, then at its own feet: it is sorry.
    const shy = Math.sin(time * 0.9 + phase) < -0.2, gx = watched ? (shy ? 0.45 * Math.sign(Math.sin(time * 0.31 + phase)) : 0) : 0, gy = m.act === 'home' ? (shy || spent > 0.3 ? -0.7 : 0.25) : 0.1;
    const lids = m.act === 'home' ? 0.72 - 0.5 * Math.max(sigh, spent) : 0.95;
    // Whoever walks through it gets less of it.
    const body = m.there * (0.3 + 0.7 * clamp((near - 0.6) / 1.4));
    if (this.count >= CAPACITY) throw new Error(`Ghosts: more than ${CAPACITY}`);
    E.set(h.lean, h.yaw, 0.07 * Math.sin(time * 1.3 + phase), 'YXZ');
    this.object.setMatrixAt(this.count, M.compose(P.set(x, at.y + m.up * HIGH + 0.08 * Math.sin(time * 1.7 + phase) + 0.35 * size, z), Q.setFromEuler(E), S.set(size * wide, size * tall, size * wide)));
    this.look.setXYZW(this.count, body, m.act === 'there' && arrives ? 1 : -1, lids, 1 + 0.3 * far);
    this.gaze.setXYZW(this.count++, gx, gy, phase, m.act === 'go' ? m.up : 0);
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
