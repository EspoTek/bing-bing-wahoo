/**
 * The cannon: a toilet that has had enough. You stand in it up to the waist; the rim has teeth. Its cistern has the eyes, and leans back until it faces
 * exactly where you are going; while it is loaded a squirt of water shows the way there.
 */
import * as THREE from 'three';
import { alongChain, basicTiles, blotches, setEuler, stain, type Ring, type TileSet, type V3, type Weights } from '../../character/kit/index.ts';
import { TICK, UNIT, type EntityView, type FrameView } from '../../contracts.ts';
import { clamp, turnTo, yawOf } from '../../math.ts';
import { makeJankMaterial } from '../../render/materials.ts';
import { Contraption } from '../contraption.ts';
import { Instances } from '../instances.ts';
import { locate, nowhere } from '../whereabouts.ts';

const RIM = 0.8, HINGE: V3 = [0, 0.78, -0.62];
const EYE = 0.22;

const porcelain = blotches('#dfe6df', ['#ffffff', '#b8ccc0', '#c8b890'], { count: 40, alpha: 0.35, grain: 0.05 });
const tiles: TileSet = {
  bowl: { w: 96, h: 96, paint: (ctx, w, h, random) => { porcelain(ctx, w, h, random); for (let i = 0; i < 12; i++) { ctx.globalAlpha = 0.45; ctx.fillStyle = i % 3 ? '#a07838' : '#6c8c50'; ctx.fillRect(random() * w, h * (0.05 + random() * 0.25), 1 + random() * 3, h * (0.1 + random() * 0.4)); } ctx.globalAlpha = 1; } },
  tank: { w: 96, h: 96, paint: (ctx, w, h, random) => { porcelain(ctx, w, h, random); stain(ctx, w * 0.2, h * 0.8, 9, '#8a6a30', random, 0.4); ctx.strokeStyle = '#7c8c84'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(w * 0.7, 0); for (let y = 0; y < h; y += 7) ctx.lineTo(w * (0.7 + 0.08 * Math.sin(y)), y); ctx.stroke(); ctx.fillStyle = '#ff8c8466'; ctx.fillRect(w * 0.12, h * 0.6, 14, 9); ctx.fillRect(w * 0.76, h * 0.6, 14, 9); } },
  water: { w: 32, h: 32, paint: blotches('#4c9c7c', ['#8cd8b0', '#2c6450', '#b0a040'], { count: 20, alpha: 0.6 }) },
  lips: { w: 64, h: 32, paint: blotches('#d8707c', ['#f0a0a4', '#a83c50', '#e88890'], { count: 30, alpha: 0.5, grain: 0.1 }) },
  pipe: { w: 48, h: 48, paint: (ctx, w, h, random) => { blotches('#a06c38', ['#d09850', '#5c3c20', '#5c8c70'], { count: 30, alpha: 0.5 })(ctx, w, h, random); ctx.fillStyle = '#4a2c14'; for (let y = 6; y < h; y += 14) ctx.fillRect(0, y, w, 2); } },
};
const plain = basicTiles({ skin: '#dfe6df', spots: ['#b8ccc0', '#c8d8d0'], hair: '#3a3a30', strands: ['#686858'], iris: '#c83c2c' });
for (const name of ['tooth', 'eye', 'iris', 'lid', 'hair'] as const) tiles[name] = plain[name]!;

function build(): Contraption {
  const eyes = [1, -1].map((s): V3 => [s * 0.24, 1.48, -0.5]);
  const thing = new Contraption({
    sheet: 256, radius: 2.4, tiles, material: { shine: 0.75, glow: 0.12 },
    bones: [
      { name: 'foot', parent: null, at: [0, 0, 0] }, { name: 'bowl', parent: 'foot', at: [0, 0.3, 0] }, { name: 'rim', parent: 'bowl', at: [0, RIM, 0] },
      { name: 'tank', parent: 'bowl', at: HINGE }, { name: 'lid', parent: 'tank', at: [0, 1.92, -1.0] }, { name: 'handle', parent: 'tank', at: [0.5, 1.6, -0.58] },
      ...eyes.flatMap((at, i) => { const n = i === 0 ? 'L' : 'R'; return [{ name: `eye${n}`, parent: 'tank', at }, { name: `pupil${n}`, parent: `eye${n}`, at, inherit: true }, { name: `lid${n}`, parent: `eye${n}`, at, inherit: true }]; }),
      { name: 'brow', parent: 'tank', at: [0, 1.78, -0.42] },
    ],
    build(b) {
      const ring = (y: number, r: number, z: number, w: Weights, v: number, tint = 1): Ring => ({ at: [0, y, z], a: [r, 0, 0], b: [0, 0, r * 1.08], w, v, tint });
      const F: Weights = [['foot', 1]], B: Weights = [['bowl', 1]], R: Weights = [['rim', 1]], T: Weights = [['tank', 1]];
      // Pedestal and bowl, then down the inside.
      b.loft([ring(0, 0.48, -0.1, F, 0.05, 0.6), ring(0.06, 0.46, -0.1, F, 0.1, 0.8), ring(0.16, 0.3, -0.12, F, 0.2, 0.8), ring(0.32, 0.31, -0.08, [['foot', 0.5], ['bowl', 0.5]], 0.35, 0.85), ring(0.5, 0.5, 0, B, 0.55), ring(0.68, 0.63, 0, [['bowl', 0.5], ['rim', 0.5]], 0.8), ring(RIM, 0.66, 0, R, 0.95), ring(RIM + 0.02, 0.6, 0, R, 1)], { tile: 'bowl', segs: 14 });
      b.loft([ring(RIM + 0.02, 0.6, 0, R, 1), ring(0.62, 0.5, 0, B, 0.6, 0.7), ring(0.44, 0.44, 0, B, 0.3, 0.4)], { tile: 'bowl', segs: 14 });
      b.loft([{ ...ring(0.52, 0.02, 0, B, 0.5) }, { ...ring(0.5, 0.47, 0, B, 0) }], { tile: 'water', segs: 10 });
      // Where the seat was, lips.
      b.loft(Array.from({ length: 13 }, (_, i): Ring => {
        const a = (i / 12) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), fat = 0.085 + 0.03 * Math.abs(Math.cos(a));
        return { at: [x * 0.62, RIM + 0.05, z * 0.67], a: [x * fat, 0, z * fat], b: [0, fat * 0.8, 0], w: R, v: (i % 4) / 4 };
      }), { tile: 'lips', segs: 7 });
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2 + 0.2, x = Math.sin(a), z = Math.cos(a), long = 0.12 + 0.05 * Math.sin(i * 4.7);
        if (i === 5) continue; // that one went last winter
        b.box([x * 0.54, RIM + 0.07 + long / 2, z * 0.58], [z * 0.05, 0, -x * 0.05], [-x * 0.03, long / 2, -z * 0.03], [x * 0.022, 0, z * 0.022], R, 'tooth');
      }
      // The cistern: a head, more or less.
      const slab = (y: number, w: number, d: number, bones: Weights, v: number): Ring => ({ at: [0, y, -0.84], a: [w, 0, 0], b: [0, 0, d], w: bones, v });
      const square = (a: number) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return Math.pow(c ** 6 + s ** 6, -1 / 6); };
      b.loft([slab(0.86, 0.36, 0.2, T, 0), slab(0.98, 0.47, 0.27, T, 0.12), slab(1.4, 0.52, 0.31, T, 0.55), slab(1.86, 0.5, 0.29, T, 1)], { tile: 'tank', segs: 16, cap: 'both', shape: square });
      const L: Weights = [['lid', 1]];
      b.loft([slab(1.87, 0.54, 0.33, L, 0.7), slab(1.93, 0.56, 0.35, L, 0.8), slab(1.98, 0.5, 0.3, L, 0.95)], { tile: 'tank', segs: 16, cap: 'both', shape: square });
      b.tube([{ at: [0.49, 1.6, -0.56], r: 0.03 }, { at: [0.6, 1.6, -0.52], r: 0.028 }, { at: [0.72, 1.56, -0.5], r: 0.028 }, { at: [0.78, 1.53, -0.5], r: 0.045 }], [0, 0, 1], [['handle', 1]], { tile: 'pipe', segs: 6, cap: 'both' });
      // Pipes that go nowhere good.
      b.tube([{ at: [0, 0.3, -0.35], r: 0.13 }, { at: [0, 0.3, -0.75], r: 0.12 }, { at: [0.12, 0.42, -1.12], r: 0.13 }, { at: [0.35, 0.3, -1.3], r: 0.12 }, { at: [0.5, 0.05, -1.25], r: 0.13 }, { at: [0.52, -0.2, -1.2], r: 0.13 }], [0, 1, 0.1], F, { tile: 'pipe', segs: 7 });
      b.tube([{ at: [-0.2, 0.9, -0.95], r: 0.05 }, { at: [-0.3, 0.6, -1.05], r: 0.05 }, { at: [-0.5, 0.3, -0.9], r: 0.05 }, { at: [-0.6, -0.1, -0.7], r: 0.05 }], [0, 0.2, 1], (_x, y) => alongChain(-y, [-0.95, -0.7], ['tank', 'foot'], 0.3), { tile: 'pipe', segs: 5 });
      eyes.forEach((at, i) => {
        const n = i === 0 ? 'L' : 'R', pr = EYE * 0.5;
        b.blob(at, [EYE, EYE, EYE], [[`eye${n}`, 1]], { tile: 'eye', segs: 10, rings: 7 });
        b.loft([0.02, 0.55, 1].map((t): Ring => ({ at: [at[0], at[1], at[2] + Math.sqrt(EYE * EYE * 1.09 - pr * pr * t * t) + (t === 1 ? -0.006 : 0)], a: [pr * t, 0, 0], b: [0, pr * t, 0], w: [[`pupil${n}`, 1]], v: 1 - t })), { tile: 'iris', segs: 10 });
        b.loft([0, 0.12, 0.5, 1].map((t): Ring => { const a = (t * Math.PI) / 2, q = Math.max(Math.cos(a), 0.02) * EYE * 1.1; return { at: [at[0], at[1] + Math.sin(a) * EYE * 1.1, at[2]], a: [q, 0, 0], b: [0, 0, q], w: [[`lid${n}`, 1]], v: t, tint: t === 0 ? 0.5 : 0.9 }; }), { tile: 'lid', segs: 10 });
      });
      b.tube([-1, -0.5, 0, 0.5, 1].map(t => ({ at: [t * 0.42, 1.78 - 0.05 * Math.abs(t), -0.42] as V3, r: 0.055 * (1.2 - 0.5 * Math.abs(t)) })), [0, 1, 0], [['brow', 1]], { tile: 'hair', segs: 6, cap: 'both' });
    },
  });
  return thing;
}

const DROPS = 26, GRAVITY = 4;

class Toilet {
  readonly thing = build();
  private recoil = 0; private recoilSpeed = 0;
  private lean = 0.2; private rimSize = 1;
  private beat = -1;
  /** Something left it: a kick. */
  fired(): void { this.recoilSpeed = -9; }

  update(e: EntityView, frame: FrameView, at: { x: number; y: number; z: number; yaw: number }): void {
    const { rig, mesh } = this.thing, { playerPos: hero, dt } = frame, loaded = e.state === 'loaded', t = (e.stateTicks + frame.alpha) * TICK;
    mesh.position.set(at.x, at.y, at.z); mesh.rotation.y = at.yaw;
    this.recoilSpeed += (-this.recoil * 190 - this.recoilSpeed * 9) * Math.min(dt, 0.05); this.recoil += this.recoilSpeed * Math.min(dt, 0.05);
    const beat = Math.floor(frame.time * 12);
    if (beat === this.beat && !loaded) return;
    this.beat = beat;
    const away = Math.hypot(hero.x - at.x, hero.z - at.z), pitch = e.data.pitch!, breath = Math.sin(beat * 0.28), set = (n: string, p: number, y = 0, r = 0) => setEuler(rig.q[rig.id(n)]!, p, y, r);
    // Leaning back as far as the shot goes up: the face is the sight.
    const lean = loaded ? pitch : e.state === 'fired' ? -0.35 * Math.exp(-t * 5) : 0.14 + 0.04 * breath;
    this.lean += (lean - this.lean) * (loaded ? 0.45 : 0.7);
    set('tank', -this.lean * 57.3 + this.recoil * 25, 0, loaded ? Math.sin(beat * 2.9) * 1.5 : 0);
    set('foot', this.recoil * -14); set('bowl', this.recoil * -8);
    rig.scale[rig.id('bowl')]!.set(1 - this.recoil * 0.3, 1 + this.recoil * 0.4, 1 - this.recoil * 0.3);
    const grip = loaded ? 0.86 + 0.05 * Math.sin(beat * 1.9) : away < 4 ? 1.12 : 1 + 0.03 * breath;
    this.rimSize += (grip - this.rimSize) * 0.6; rig.scale[rig.id('rim')]!.set(this.rimSize, loaded ? 1.25 : 1, this.rimSize);
    rig.offset[rig.id('lid')]!.set(0, loaded ? 0.03 + 0.03 * Math.abs(Math.sin(beat * 1.3)) : Math.max(0, this.recoil) * 0.4, 0); set('lid', loaded ? Math.sin(beat * 2.3) * 4 : 0, 0, loaded ? Math.sin(beat * 1.7) * 5 : 0);
    set('handle', 0, 0, e.state === 'fired' && t < 0.7 ? -70 * (1 - t / 0.7) : 0);
    // Eyes: on you, until you are in; then on where you are going.
    const yaw = clamp(turnTo(at.yaw, yawOf(hero.x - at.x, hero.z - at.z)), -0.7, 0.7), wide = loaded ? 1.45 : e.state === 'fired' ? 1.7 : away < 9 ? 1.15 : 1;
    const open = e.state === 'fired' && t < 0.25 ? 0 : loaded ? 1 : away < 9 ? 0.75 : (beat % 47 < 2 ? 0 : 0.4);
    for (const [i, n] of ['L', 'R'].entries()) {
      rig.scale[rig.id(`eye${n}`)]!.setScalar(wide * (i === 0 ? 1 : 0.88));
      set(`pupil${n}`, loaded ? 0 : 12, (loaded ? Math.sin(beat * 2.1 + i * 2) * 4 : (yaw * 57.3 + (i ? -7 : 7)))); set(`lid${n}`, 6 - open * 88, 0, i ? -9 : 9);
      rig.scale[rig.id(`pupil${n}`)]!.set(loaded ? 0.6 : 1, loaded ? 0.6 : 1, 1);
    }
    rig.offset[rig.id('brow')]!.set(0, loaded ? 0.12 : away < 9 ? 0.04 : 0, 0.02); set('brow', 0, 0, loaded ? Math.sin(beat) * 7 : 6);
    this.thing.settle();
  }
}

export class Cannons {
  readonly object = new THREE.Group();
  private readonly all = new Map<number, Toilet>();
  private readonly drops: Instances;
  private readonly at = nowhere();
  readonly eye = new THREE.Vector3();
  constructor() {
    this.drops = new Instances(new THREE.IcosahedronGeometry(0.11, 0), makeJankMaterial({ color: '#9cf0e0', glow: 0.7, shine: 0.6, jitter: 0.4 }), DROPS);
    this.object.add(this.drops.mesh);
  }
  begin(): void { this.drops.begin(); }
  end(): void { this.drops.end(); }
  fired(id: number): void { this.all.get(id)?.fired(); }

  show(e: EntityView, frame: FrameView): void {
    const at = locate(e, frame.alpha, this.at);
    let toilet = this.all.get(e.id);
    if (!toilet) { this.all.set(e.id, toilet = new Toilet()); this.object.add(toilet.thing.mesh); }
    toilet.thing.mesh.visible = Math.hypot(at.x - this.eye.x, at.z - this.eye.z) < 160;
    if (!toilet.thing.mesh.visible) return;
    toilet.update(e, frame, at);
    if (e.state === 'loaded') this.squirt(e, frame, at);
  }
  /** The first second of the flight ahead, in drops. */
  private squirt(e: EntityView, frame: FrameView, at: { x: number; y: number; z: number; yaw: number }): void {
    const pitch = e.data.pitch!, power = e.data.power! + Math.abs(frame.sim.player.storedSpeed), flat = Math.cos(pitch), vx = Math.sin(at.yaw) * flat * power, vy = Math.sin(pitch) * power, vz = Math.cos(at.yaw) * flat * power;
    for (let i = 0; i < DROPS; i++) {
      const n = ((i + (frame.time * 9) % 1) / DROPS) * 24, s = 1.15 - n / 30;
      P.set(at.x + (vx * n) * UNIT, at.y + 1.6 + (vy * n - (GRAVITY / 2) * n * n) * UNIT, at.z + (vz * n) * UNIT);
      this.drops.add(M.compose(P, Q.identity(), S.set(s, s * 1.3, s)));
    }
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
