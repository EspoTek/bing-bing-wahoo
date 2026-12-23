/** Coins: chocolate money that has been in somebody's pocket. One draw call for all of them. */
import * as THREE from 'three';
import { TICK, UNIT, wrapPU, type EntityView, type FrameView } from '../../contracts.ts';
import { seeded } from '../../math.ts';
import { makeJankMaterial, paintTexture } from '../../render/materials.ts';
import { facets, Instances, type Corner } from '../instances.ts';

const R = 0.3, THICK = 0.055, SIDES = 9;
/** Nobody can see one from further away than this, metres. */
const REACH = 95;
const POP = 0.32;

function shape(): THREE.BufferGeometry {
  // Not quite round, and thicker in the middle.
  const rim = Array.from({ length: SIDES }, (_, i) => { const a = (i / SIDES) * Math.PI * 2, r = R * (1 + 0.05 * Math.sin(i * 2.7)); return [Math.sin(a) * r, Math.cos(a) * r] as const; });
  const polygons: Corner[][] = [];
  for (const s of [1, -1]) for (let i = 0; i < SIDES; i++) {
    const [ax, ay] = rim[i]!, [bx, by] = rim[(i + 1) % SIDES]!, uv = (x: number, y: number) => [0.5 + (s * x) / (R * 2.3), 0.5 + y / (R * 2.3)] as const;
    const c: Corner = { p: [0, 0, THICK * 1.5 * s], uv: uv(0, 0) }, a: Corner = { p: [ax, ay, THICK * s], uv: uv(ax, ay) }, b: Corner = { p: [bx, by, THICK * s], uv: uv(bx, by) };
    polygons.push(s > 0 ? [c, b, a] : [c, a, b]);
  }
  for (let i = 0; i < SIDES; i++) {
    const [ax, ay] = rim[i]!, [bx, by] = rim[(i + 1) % SIDES]!, uv = [0.02, 0.02] as const;
    polygons.push([{ p: [ax, ay, THICK], uv }, { p: [bx, by, THICK], uv }, { p: [bx, by, -THICK], uv }, { p: [ax, ay, -THICK], uv }]);
  }
  return facets(polygons);
}
const paint = (): THREE.CanvasTexture => paintTexture(48, 48, ctx => {
  const random = seeded(5);
  ctx.fillStyle = '#ffb400'; ctx.fillRect(0, 0, 48, 48);
  for (let i = 0; i < 40; i++) { ctx.globalAlpha = 0.4; ctx.fillStyle = random() < 0.5 ? '#ffe060' : '#e08400'; ctx.fillRect(random() * 48, random() * 48, 2 + random() * 5, 2); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#a85800'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(24, 24, 19, 0, 7); ctx.stroke();
  // Somebody's head, in profile, winking. The nose does most of the work.
  ctx.fillStyle = '#8a4400';
  ctx.beginPath(); for (const [x, y] of [[17, 11], [28, 10], [32, 17], [31, 21], [39, 26], [32, 28], [33, 32], [29, 37], [19, 37], [14, 28], [13, 18]] as const) ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd24a'; ctx.fillRect(24, 19, 6, 2); ctx.fillRect(28, 31, 6, 2);
  ctx.fillStyle = '#5c2800'; ctx.fillRect(26, 28, 9, 3);
});

export class Coins {
  readonly object: THREE.Object3D;
  private readonly all: Instances;
  readonly eye = new THREE.Vector3();
  constructor(count: number) {
    this.all = new Instances(shape(), makeJankMaterial({ map: paint(), glow: 0.4, shine: 0.9, jitter: 0.6, affine: 0.1 }), count);
    this.object = this.all.mesh;
  }
  begin(): void { this.all.begin(); }
  end(): void { this.all.end(); }
  show(e: EntityView, frame: FrameView): void {
    const gone = e.active ? -1 : (e.stateTicks + frame.alpha) * TICK;
    if (gone > POP) return;
    // They never move, and most of them are somewhere else.
    const x = wrapPU(e.pos.x) * UNIT, y = e.pos.y * UNIT, z = wrapPU(e.pos.z) * UNIT;
    if (Math.abs(x - this.eye.x) > REACH || Math.abs(z - this.eye.z) > REACH) return;
    // They turn on a clock of their own, eight pictures a second, in a wave across the field.
    const beat = Math.floor(frame.time * 9 + (x + z) * 0.6), yaw = beat * 0.42;
    if (gone < 0) M.compose(P.set(x, y + Math.sin(beat * 0.5) * 0.05, z), Q.setFromEuler(E.set(0, yaw, 0.12 * Math.sin(beat * 0.8))), S.setScalar(1));
    else { const k = gone / POP; M.compose(P.set(x, y + 1.6 * Math.sqrt(k), z), Q.setFromEuler(E.set(k * 4, yaw * 3, 0)), S.set(1 - k * k, 1 + k, 1 - k * k)); }
    this.all.add(M);
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
