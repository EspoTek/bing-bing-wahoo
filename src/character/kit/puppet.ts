/**
 * A puppet: skeleton + skin + face + loose parts + the clockwork that moves them.
 *
 * Two clocks. The POSE clock (6 to 24 fps, set by the director per tick) moves joints and face, in snaps. The FRAME clock moves everything that
 * must be smooth or rubbery: where he is (exactly where the physics says), which way he faces, squash and stretch, inflation, pupils, moustache, hat, ragdoll.
 */
import { Group, Matrix4, Quaternion, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type Material } from 'three';
import type { Face } from './face.ts';
import type { HeadSurface } from './head.ts';
import { Chain, Ragdoll, type ChainDef, type Placement } from './loose.ts';
import { clamp, DEG } from '../../math.ts';
import { setEuler } from './math.ts';
import { JOINTS, Poser, Stage } from './pose.ts';
import type { Rig } from './rig.ts';

/** What the physics says about him this frame. Metres, metres per second, radians. */
export interface Footing {
  x: number; y: number; z: number; yaw: number;
  vx: number; vy: number; vz: number;
  /** Height of the ground below him (same axis as y). */
  floorY: number;
}

/** Called on every pose tick. Fill in the stage and the face; `dt` is the time since the last tick. */
export type Director = (stage: Stage, puppet: Puppet, dt: number) => void;

/** Things that can be blown up or shrunk, and which bones that means: [bone, x, y, z] exponents. */
const PUFFS = {
  head: [['head', 1, 1, 1]], belly: [['belly', 1, 1, 1]], bum: [['bumL', 1, 1.15, 1.1], ['bumR', 1, 1.15, 1.1]], bumL: [['bumL', 1, 1.15, 1.1]], bumR: [['bumR', 1, 1.15, 1.1]],
  chest: [['chest', 1, 0.6, 1]], torso: [['spine', 1, 0.35, 1], ['chest', 1, 0.35, 1], ['hips', 0.8, 0.2, 0.8], ['belly', 0.5, 0.3, 0.5]], neck: [['neck', 1, 1, 1]], neckLong: [['neck', 0, 1, 0]],
  handL: [['handL', 1, 1, 1]], handR: [['handR', 1, 1, 1]],
  armL: [['armL', 0, 1, 1], ['foreL', 0, 1, 1]], armR: [['armR', 0, 1, 1], ['foreR', 0, 1, 1]],
  armLongL: [['armL', 1, 0, 0], ['foreL', 1, 0, 0]], armLongR: [['armR', 1, 0, 0], ['foreR', 1, 0, 0]],
  legL: [['legL', 1, 0, 1], ['shinL', 1, 0, 1]], legR: [['legR', 1, 0, 1], ['shinR', 1, 0, 1]],
  legLongL: [['legL', 0, 1, 0], ['shinL', 0, 1, 0]], legLongR: [['legR', 0, 1, 0], ['shinR', 0, 1, 0]],
  footL: [['footL', 1, 1, 1]], footR: [['footR', 1, 1, 1]],
  nose: [['noseA', 1, 1, 1]], ears: [['earL', 0.7, 1.7, 1], ['earR', 0.7, 1.7, 1]],
} as const satisfies Record<string, readonly (readonly [string, number, number, number])[]>;
export type PuffPart = keyof typeof PUFFS;
const PUFF_PARTS = Object.keys(PUFFS) as PuffPart[];

class Puff {
  value = 1; velocity = 0;
  /** Set by the director every tick (1 = normal), and a one-off on top of it. */
  steady = 1; burst = 1; burstFor = 0;
  constructor(readonly bones: { id: number; e: readonly [number, number, number] }[]) {}
}

interface PuppetParts {
  rig: Rig; geometry: BufferGeometry; material: Material; face: Face; surface: HeadSurface;
  chains: readonly ChainDef[];
}

/** The bones that share out a wringing between them, and how much each takes: the head all that is left, so it is always the last to know. */
const WRUNG = [['spine', 0.2], ['chest', 0.3], ['neck', 0.2], ['head', 0.3]] as const;
/** How much of a stretch (see `smear`) the head keeps out of: 1 all, 0 none. The face is what tells a man from a smear. */
const FACE_FIRST = 0.8;

export class Puppet {
  /** Put this in the scene, under parents that neither move nor scale. Its position is the character's position; set its scale for a bigger or smaller one. */
  readonly object = new Group();
  readonly mesh: SkinnedMesh;
  readonly rig: Rig;
  readonly face: Face;
  readonly stage = new Stage();
  director: Director;

  /** Where he looks, in three.js space, or null for straight ahead. */
  lookAt: Vector3 | null = null;
  /** Stretch along a direction in world axes: shape becomes `1 + amount` times as long that way, the head much less. Set every frame it is wanted; zero it after. */
  readonly smear = new Vector3();
  /** Extra shift in character space, metres, on the frame clock (a sideways slide, a shiver). */
  readonly nudge = new Vector3();
  /** Turn relative to the physics yaw, on the frame clock, radians. */
  twist = 0;
  /** Wrung like a towel: the head this much further round than the hips, radians, and everything in between its share. Frame clock. */
  wring = 0;
  readonly triangles: number;
  /** Where the camera was the last time this puppet was drawn, three.js space. */
  readonly seenFrom = new Vector3();

  private readonly poser = new Poser();
  private readonly chains: Chain[];
  private readonly ragdoll: Ragdoll;
  private readonly puffs: Record<PuffPart, Puff>;
  private readonly jointIds: readonly number[];
  private readonly fingerIds: number[][] = [];
  /** Fists of their own, if this character has them (wardrobe.ts): they take the place of closed fingers. */
  private readonly fistIds: readonly [number, number] | null;
  private readonly soles: Vector3[];
  private readonly footIds: [number, number];
  private readonly headId: number;
  private readonly place: Placement = { q: new Quaternion(), p: new Vector3() };
  private readonly spin = new Quaternion();
  private readonly shift = new Vector3();
  private pivot = 0.6;
  private limp = 0;
  private sincePose = 0;
  private due = true;
  private squash = 1;
  private squashSpeed = 0;
  private limpWanted = 0;
  private readonly girth = new Vector3(1, 1, 1);
  private spaz = 0;
  private readonly velocity = new Vector3();
  private readonly kick = new Vector3();
  private readonly headKick = new Vector3();
  private readonly headDown = new Vector3();
  private skip = 0;
  private readonly hatId: number | null;
  private firstFrame = true;
  private readonly wrung: { id: number; share: number; posed: Quaternion }[];
  /** Everything that hangs on the head, the head included, parents first. */
  private readonly headAndAll: readonly number[];
  /** What the head does about a stretch: turns some of it back, about its own origin. */
  private readonly unstretch = new Matrix4();
  private stretched = false;

  constructor(parts: PuppetParts, director: Director) {
    const { rig, geometry, material, face, chains } = parts;
    this.rig = rig; this.face = face; this.director = director;
    this.mesh = new SkinnedMesh(geometry, material);
    this.mesh.bindMode = 'detached';
    this.mesh.bind(rig.skeleton, new Matrix4());
    this.mesh.matrixAutoUpdate = false;
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 3.2);
    this.mesh.frustumCulled = true;
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => { this.seenFrom.setFromMatrixPosition(camera.matrixWorld); };
    this.object.add(this.mesh);
    this.triangles = geometry.index!.count / 3;
    this.jointIds = JOINTS.map(j => rig.id(j));
    for (const side of ['L', 'R']) for (const f of ['thumb', 'index', 'middle', 'little']) this.fingerIds.push([rig.id(`${f}1${side}`), rig.id(`${f}2${side}`)]);
    this.fistIds = rig.has('fistL') ? [rig.id('fistL'), rig.id('fistR')] : null;
    this.footIds = [rig.id('footL'), rig.id('footR')];
    this.headId = rig.id('head');
    this.hatId = rig.has('hat0') ? rig.id('hat0') : null;
    const ankle = rig.bind[this.footIds[0]]!.y;
    this.wrung = WRUNG.map(([bone, share]) => ({ id: rig.id(bone), share, posed: new Quaternion() }));
    this.headAndAll = rig.under(this.headId);
    this.soles = [new Vector3(0, -ankle, -0.05), new Vector3(0, -ankle, 0.15)];
    this.chains = chains.map(c => new Chain(rig, c));
    this.ragdoll = new Ragdoll(rig);
    this.puffs = Object.fromEntries(PUFF_PARTS.map(k => [k, new Puff(PUFFS[k].map(([bone, ...e]) => ({ id: rig.id(bone), e })))])) as unknown as Record<PuffPart, Puff>;
  }

  // ---------------------------------------------------------------- for directors and event handlers

  /** Keep a part this big from now until the next pose tick; call it on every tick you want it. 1 = normal. */
  puff(part: PuffPart, size: number): void { this.puffs[part].steady = size; }
  /** Blow a part up for a while, then let go. It overshoots both ways. */
  inflate(part: PuffPart, size: number, seconds: number): void { const p = this.puffs[part]; p.burst = size; p.burstFor = seconds; }
  /** Push on the squash spring: negative squashes, positive stretches. 3 is a hop, 8 is a crash. */
  bump(speed: number): void { this.squashSpeed = clamp(this.squashSpeed + speed, -16, 16); }
  /** Pose again right now instead of waiting for the pose clock: call it when what he is doing changes. */
  cue(): void { this.due = true; }
  /** Bones again, this instant, where a ragdoll was. */
  stiffen(): void { this.limp = this.limpWanted = this.spaz = 0; this.due = true; }
  /** A chaotic shove into every ragdoll joint. */
  shake(amount: number): void { this.spaz = Math.max(this.spaz, amount); }

  /** Middle of the head, three.js space. */
  headWorld(out = new Vector3()): Vector3 { return this.partWorld('head', out, 0.24); }
  /** A bone's origin (raised by `up` metres in its own space), three.js space. */
  partWorld(bone: string, out = new Vector3(), up = 0): Vector3 {
    const id = this.rig.id(bone);
    out.set(0, up, 0).multiply(this.rig.ws[id]!).applyQuaternion(this.rig.wq[id]!).add(this.rig.wp[id]!);
    if (this.stretched && this.headAndAll.includes(id)) out.applyMatrix4(this.unstretch);
    return out.applyMatrix4(this.mesh.matrix).multiply(this.object.scale).add(this.object.position);
  }

  // ---------------------------------------------------------------- clockwork

  /**
   * Once per rendered frame. far = true is the cheap mode for characters that are small on screen: slow pose clock, no loose physics,
   * face rebuilt rarely; about a quarter of the cost.
   */
  update(dt: number, on: Footing, far = false): void {
    // How his speed changed since the last frame drives everything loose. Clamped: at 10,000 the moustache must survive.
    this.kick.set(on.vx - this.velocity.x, on.vy - this.velocity.y, on.vz - this.velocity.z).negate();
    if (this.firstFrame) this.kick.set(0, 0, 0);
    this.firstFrame = false;
    if (this.kick.length() > 5) this.kick.setLength(5);
    this.velocity.set(on.vx, on.vy, on.vz);

    this.sincePose += dt;
    const fps = far ? Math.min(this.stage.fps, 8) : this.stage.fps;
    const tick = this.due || this.sincePose >= 1 / fps - 0.002;
    if (tick) { this.poseTick(this.sincePose, far); this.sincePose = 0; this.due = false; }

    this.springs(dt);
    if (tick || !far) {
      for (const w of this.wrung) this.rig.q[w.id]!.copy(w.posed).premultiply(QY.setFromAxisAngle(UP, this.wring * w.share));
      // Stretching throws the hat up off the head; it comes back down.
      if (this.hatId !== null) this.rig.offset[this.hatId]!.set(0, Math.max(0, this.squash - 1.04) * 0.35, 0);
      this.rig.solve();
      this.placement(on);
      if (this.limp > 0.01) this.ragdoll.update(dt, this.place, this.kick, this.windOf(), (on.floorY - on.y) / this.object.scale.y, this.limp, this.spaz); else this.ragdoll.sleep();
      this.spaz = Math.max(0, this.spaz - dt * 2);
      if (far) for (const c of this.chains) c.settle(); else for (const c of this.chains) c.update(dt, this.place, this.kick, this.windOf());
      if (!far) this.rollEyes(dt);
      this.rig.write();
      this.keepFace();
    }
    this.compose(on);
  }

  private poseTick(dt: number, far: boolean): void {
    const { stage, rig, face } = this;
    stage.begin();
    for (const k of PUFF_PARTS) this.puffs[k].steady = 1;
    face.lookX = face.lookY = 0;
    this.director(stage, this, dt);
    this.poser.step(stage);
    const shown = this.poser.shown;
    for (let i = 0; i < JOINTS.length; i++) { rig.q[this.jointIds[i]!]!.copy(shown.q[i]!); rig.scale[this.jointIds[i]!]!.copy(shown.s[i]!); }
    this.curl(shown.fingers);
    this.look();
    for (const w of this.wrung) w.posed.copy(rig.q[w.id]!);
    this.spin.copy(stage.spin).multiply(shown.tilt);
    this.pivot = stage.pivot; this.shift.copy(shown.shift);
    this.limpWanted = stage.limp;
    this.girth.set(1 + 0.22 * stage.flat, 1 + 0.08 * stage.flat, 1 - 0.78 * stage.flat);
    // Feet on the floor: find the lowest sole and lower the hips by that much.
    const hips = rig.offset[this.jointIds[0]!]!.copy(shown.root);
    if (shown.plant > 0) {
      rig.solve();
      let low = Infinity;
      for (const f of this.footIds) for (const s of this.soles) low = Math.min(low, V.copy(s).multiply(rig.ws[f]!).applyQuaternion(rig.wq[f]!).add(rig.wp[f]!).y);
      hips.y += (shown.root.y - low) * shown.plant;
    }
    if (!far || this.skip++ % 4 === 0) face.tick(dt);
  }

  private curl(fingers: Float32Array): void {
    if (this.fistIds) for (const hand of [0, 1] as const) {
      const closed = Math.min(fingers[hand * 4]!, fingers[hand * 4 + 1]!, fingers[hand * 4 + 2]!, fingers[hand * 4 + 3]!) > 0.8;
      this.rig.scale[this.fistIds[hand]]!.setScalar(closed ? 1 : 0.02);
      for (let i = 0; i < 4; i++) this.rig.scale[this.fingerIds[hand * 4 + i]![0]!]!.setScalar(closed ? 0.02 : 1);
    }
    for (let i = 0; i < 8; i++) {
      const [a, b] = this.fingerIds[i]!, c = fingers[i]!, side = i < 4 ? 1 : -1, f = i % 4;
      if (f === 0) { setEuler(this.rig.q[a!]!, c * 75, side * c * 25, 0); setEuler(this.rig.q[b!]!, c * 40, side * c * 30, 0); continue; }
      const splay = Math.max(0.35 - c, 0) * [0, 38, 0, -38][f]!;
      setEuler(this.rig.q[a!]!, 0, -side * splay, -side * c * 88);
      setEuler(this.rig.q[b!]!, 0, 0, -side * c * 95);
    }
  }

  /** Split "look over there" between neck, head and eyes. */
  private look(): void {
    if (!this.lookAt) return;
    const { rig, stage, face } = this, neck = rig.id('neck'), chest = rig.id('chest');
    const head = this.headWorld(V);
    W.copy(this.lookAt).sub(head);
    if (W.lengthSq() < 1e-6) return;
    // Into the chest's own axes, using last frame's placement.
    Q.copy(this.place.q).multiply(rig.wq[chest]!).invert();
    W.normalize().applyQuaternion(Q);
    let yaw = Math.atan2(W.x, W.z) / DEG;
    if (yaw * stage.overShoulder < -90) yaw += 360 * stage.overShoulder;
    const pitch = -Math.asin(clamp(W.y, -1, 1)) / DEG;
    const y = clamp(yaw * stage.headTurn, -stage.neckLimit, stage.neckLimit), p = clamp(pitch * stage.headTurn, -50, 50);
    setEuler(Q, p * 0.35, y * 0.35, 0); rig.q[neck]!.premultiply(Q);
    setEuler(Q, p * 0.65, y * 0.65, 0); rig.q[this.headId]!.premultiply(Q);
    face.lookX = clamp((yaw - y) * DEG, -0.8, 0.8); face.lookY = clamp((-(pitch - p)) * DEG, -0.8, 0.8);
  }

  private springs(dt: number): void {
    // Somebody who was off screen gets half a second at once: in steps longer than about 0.05 s these springs explode.
    const steps = clamp(Math.ceil(dt / 0.017), 1, 30), h = dt / steps;
    for (const part of PUFF_PARTS) {
      const p = this.puffs[part];
      if (p.burstFor > 0) p.burstFor -= dt;
      const target = p.burstFor > 0 ? p.steady * p.burst : p.steady;
      if (Math.abs(target - p.value) < 1e-4 && Math.abs(p.velocity) < 1e-3) { p.value = target; p.velocity = 0; continue; }
      for (let s = 0; s < steps; s++) { p.velocity += ((target - p.value) * 260 - p.velocity * 15) * h; p.value += p.velocity * h; }
      p.value = Math.max(p.value, 0.05);
    }
    for (const part of PUFF_PARTS) for (const b of this.puffs[part].bones) this.rig.puff[b.id]!.set(1, 1, 1);
    for (const part of PUFF_PARTS) {
      const v = this.puffs[part].value;
      if (v !== 1) for (const b of this.puffs[part].bones) { const s = this.rig.puff[b.id]!; s.x *= Math.pow(v, b.e[0]); s.y *= Math.pow(v, b.e[1]); s.z *= Math.pow(v, b.e[2]); }
    }
    for (let s = 0; s < steps; s++) { this.squashSpeed += ((1 - this.squash) * 420 - this.squashSpeed * 17) * h; this.squash += this.squashSpeed * h; }
    this.squash = clamp(this.squash, 0.35, 2.2);
    this.limp += clamp(this.limpWanted - this.limp, -dt * 5, dt * 12);
  }

  private placement(on: Footing): void {
    const yaw = QY.setFromAxisAngle(UP, on.yaw + this.twist);
    // Turn about the pivot, then face the right way.
    const { q, p } = this.place;
    V.set(0, this.pivot, 0);
    p.copy(V).applyQuaternion(this.spin).negate().add(V).add(this.nudge).add(this.shift).applyQuaternion(yaw);
    q.copy(yaw).multiply(this.spin);
  }

  /** How much longer and how much thinner a stretch makes him. */
  private stretchOf(): { long: number; thin: number } { const s = this.smear.length(); return { long: 1 + s, thin: Math.pow(1 + s, -0.25) }; }

  /** Take most of the stretch back out of the head and all that hangs on it. */
  private keepFace(): void {
    this.stretched = this.smear.lengthSq() > 1e-6;
    if (!this.stretched) return;
    const { long, thin } = this.stretchOf(), across = Math.pow(thin, -FACE_FIRST), a = Math.pow(long, -FACE_FIRST) - across, h = this.rig.wp[this.headId]!;
    const { x, y, z } = V.copy(this.smear).normalize().applyQuaternion(Q.copy(this.place.q).invert());
    this.unstretch.set(across + a * x * x, a * x * y, a * x * z, 0, a * y * x, across + a * y * y, a * y * z, 0, a * z * x, a * z * y, across + a * z * z, 0, 0, 0, 0, 1)
      .multiply(M2.makeTranslation(-h.x, -h.y, -h.z)).premultiply(M2.makeTranslation(h.x, h.y, h.z));
    this.rig.reshape(this.headAndAll, this.unstretch);
  }

  private windOf(): Vector3 { WIND.copy(this.velocity); if (WIND.length() > 45) WIND.setLength(45); return WIND; }

  private rollEyes(dt: number): void {
    Q.copy(this.place.q).multiply(this.rig.wq[this.headId]!).invert();
    this.headKick.copy(this.kick).negate().applyQuaternion(Q);
    this.headDown.set(0, -1, 0).applyQuaternion(Q);
    this.face.roll(dt, this.headKick, this.headDown);
  }

  private compose(on: Footing): void {
    this.object.position.set(on.x, on.y, on.z);
    this.placement(on);
    const m = this.mesh.matrix.compose(this.place.p, this.place.q, this.girth);
    const k = this.squash;
    if (k !== 1) { const w = 1 / Math.sqrt(k); m.premultiply(M.makeScale(w, k, w)); }
    const s = this.smear.length();
    if (s > 0.001) {
      const { x, y, z } = V.copy(this.smear).multiplyScalar(1 / s), c = 0.75, { long, thin } = this.stretchOf(), a = long - thin;
      // Longer one way, thinner across.
      M.set(thin + a * x * x, a * x * y, a * x * z, 0, a * y * x, thin + a * y * y, a * y * z, 0, a * z * x, a * z * y, thin + a * z * z, 0, 0, 0, 0, 1);
      // Around his middle, and mostly trailing behind.
      M2.makeTranslation(0, -c, 0); m.premultiply(M2).premultiply(M); M2.makeTranslation(-x * s * 0.3, c - y * s * 0.3, -z * s * 0.3); m.premultiply(M2);
    }
    this.mesh.matrixWorldNeedsUpdate = true;
  }
}

const V = new Vector3(), W = new Vector3(), WIND = new Vector3(), UP = new Vector3(0, 1, 0);
const Q = new Quaternion(), QY = new Quaternion(), M = new Matrix4(), M2 = new Matrix4();
