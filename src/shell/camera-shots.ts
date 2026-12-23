/**
 * The cameraman is not well. Everything here changes the picture only, never what the controls are relative to.
 *
 * `Shots`: scenes that need another place than behind his back. While one lasts the view is turned away from `ChaseCamera.yaw` by `turn`,
 * and the stick goes on meaning what it meant.
 * `Shakes`: the crash zoom into his face, the drunken tilt, the shakes.
 */
import { wrapPU, type EntityView, type FrameView, type SimEvent, type Vec3 } from '../contracts.ts';
import { clamp, lerp, smooth, wrapAngle } from '../math.ts';
import { basis, behind, distance, hitOrNull, noise, toward } from './camera-math.ts';

export interface CameraPose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number }

/** Metres, seconds, radians; speeds in sim units per tick. */
export const SHOTS = {
  /** Backwards against something solid, going nowhere: from this speed on we look him in the face; at the second one it is as bad as it gets. */
  pinned: 130, worst: 11000,
  /** Seconds of it before the camera moves, seconds without it before the camera leaves, seconds to get there and back. */
  patience: 0.1, leave: 0.3, go: 0.5, back: 0.35,
  /** From the start of it to the worst. */
  distance: [2.9, 1.3], pitch: [0.02, -0.3], fov: [62, 86], shake: [0.02, 0.26],
  /** Somebody's enormous face is in his: from behind him, small, with all of her over him. `screamAbove`: the camera looks this far over his head. */
  screamDistance: 4.8, screamPitch: 0.06, screamFov: 64, screamAbove: 0.7,
  closeUpTime: 0.4,
} as const;

/** What the chase camera mixes into its own idea of a picture: all of it at `weight` 1. */
export interface Shot { weight: number; turn: number; pitch: number; distance: number; fov: number; above: number }

export class Shots {
  private kind: 'pinned' | 'scream' | null = null;
  private on = false;
  /** 0..1, how far into it the camera is, in time. */
  private way = 0;
  private wanted = 0;
  private unwanted = 0;
  /** Angle between the view and what the controls are relative to. */
  private turn = 0;
  private strain = 0;

  reset(): void { this.kind = null; this.on = false; this.way = this.wanted = this.unwanted = this.turn = this.strain = 0; }

  /** How hard he is being pressed, 0..1, for the shakes. */
  get stress(): number { return this.kind === 'pinned' ? this.strain * smooth(this.way) : 0; }

  /** `went`: how far he really got this tick, along the ground. `yaw`: what the controls are relative to. */
  update(dt: number, frame: FrameView, went: number, yaw: number, face: Vec3): Shot {
    const { player, entities } = frame.sim, speed = Math.hypot(player.vel.x, player.vel.z);
    const holder = player.holderId === null ? undefined : entities.find(e => e.id === player.holderId);
    const screamer = holder?.kind === 'npc' && holder.variant === 'screamer' ? holder : null;
    const pinned = player.forwardVel < -SHOTS.pinned && went < 12;
    this.wanted = pinned || screamer ? this.wanted + dt : 0;
    this.unwanted = pinned || screamer ? 0 : this.unwanted + dt;
    if (this.way === 0) this.kind = null;
    if (!this.kind && this.wanted > (screamer ? 0 : SHOTS.patience)) this.begin(frame, yaw, face, screamer);
    if (this.on && this.unwanted > (this.kind === 'pinned' && went < 40 ? SHOTS.leave : 0)) this.on = false;
    if (pinned) this.strain = clamp(Math.log(speed / SHOTS.pinned) / Math.log(SHOTS.worst / SHOTS.pinned), 0, 1);
    this.way = clamp(this.way + (this.on ? dt / SHOTS.go : -dt / SHOTS.back), 0, 1);

    const weight = smooth(this.way), k = this.strain, along = (range: readonly [number, number]) => lerp(range[0], range[1], k);
    if (this.kind === 'scream') return { weight, turn: this.turn * weight, pitch: SHOTS.screamPitch, distance: SHOTS.screamDistance, fov: SHOTS.screamFov, above: SHOTS.screamAbove };
    return { weight, turn: this.turn * weight, pitch: along(SHOTS.pitch), distance: along(SHOTS.distance), fov: along(SHOTS.fov), above: 0 };
  }

  private begin(frame: FrameView, yaw: number, face: Vec3, screamer: EntityView | null): void {
    this.kind = screamer ? 'scream' : 'pinned';
    this.on = true;
    // His face: from the front. Hers: past him.
    const { player } = frame.sim, look = screamer ? Math.atan2(screamer.pos.x - wrapPU(player.pos.x), screamer.pos.z - wrapPU(player.pos.z)) : player.yaw + Math.PI, length = screamer ? SHOTS.screamDistance : SHOTS.distance[0];
    let best = -Infinity;
    for (const angle of screamer ? [0.2, -0.2, 0.7, -0.7, 1.2, -1.2] : [0.45, -0.45, 0.8, -0.8, 1.2, -1.2]) {
      const view = basis(look + angle, 0), room = hitOrNull(frame, face, behind(face, view, length)) ?? length, turn = wrapAngle(look + angle - yaw);
      const score = Math.min(room, length) - Math.abs(angle) * 0.6 - Math.abs(turn) * 0.15;
      if (score > best) { best = score; this.turn = turn; }
    }
  }
}

export class Shakes {
  private time = 0;
  private roll = 0;
  private shake = 0;
  /** Seconds into the close-up, or null. */
  private closeUp: number | null = null;
  private from = 0;
  /** A close-up is wanted: how long to keep looking for room for it, and how long to leave him alone afterwards. */
  private wanted = { until: 0, rest: 0 };
  private rest = 0;

  reset(): void { this.closeUp = null; this.wanted.until = 0; }

  onEvents(events: readonly SimEvent[], weirdness: number): void {
    for (const e of events) {
      if (e.type === 'pound') this.shake = Math.max(this.shake, clamp(e.impact / 600, 0.1, 0.35));
      else if (e.type === 'land' && e.impact > 60) this.shake = Math.max(this.shake, clamp(e.impact / 1500, 0.04, 0.3));
      else if (e.type === 'bonk' && e.speed > 80) this.want(20, weirdness);
      else if (e.type === 'npc' && e.what === 'scream') this.want(6, weirdness);
    }
  }

  private want(rest: number, weirdness: number): void {
    if (weirdness > 0 && this.closeUp === null && this.rest === 0) this.wanted = { until: this.time + 0.6, rest: rest / weirdness };
  }

  /** Whoever hits a wall is looking at that wall. Wait until they have bounced far enough off it for a camera to fit. */
  private findRoom(frame: FrameView, face: Vec3): void {
    this.from = 2.6;
    const hit = hitOrNull(frame, face, this.place(frame, face, 0));
    if (hit !== null) this.from = hit - 0.22;
    if (this.from < 1.1) return;
    this.closeUp = 0;
    this.rest = this.wanted.rest;
    this.wanted.until = 0;
  }

  private place(frame: FrameView, face: Vec3, t: number): Vec3 {
    const away = t < 0.09 ? this.from - ((this.from - 0.85) * t) / 0.09 : 0.85 - 0.35 * (t - 0.09), yaw = frame.playerYaw + 0.22;
    return { x: face.x + Math.sin(yaw) * away, y: face.y - 0.12 * away, z: face.z + Math.cos(yaw) * away };
  }

  /** On top of the good camera. `stress`: see Shots. */
  apply(dt: number, frame: FrameView, pose: CameraPose, face: Vec3, stress: number, w: number): CameraPose {
    this.time += dt;
    const drunk = 0.13 * w * smooth((frame.sim.player.chaos - 3) / 9) * Math.sin(this.time * 0.8);
    this.roll += (drunk - this.roll) * toward(1.5, dt);
    this.shake *= Math.exp(-8 * dt);
    this.rest = Math.max(0, this.rest - dt);
    if (this.time < this.wanted.until) this.findRoom(frame, face);
    // Shakes hold each position for a moment, like everything else in this world. The worse it is, the shorter.
    const beat = Math.floor(this.time * (22 + 18 * stress));
    const s = (this.shake + (stress > 0 ? lerp(SHOTS.shake[0], SHOTS.shake[1], stress * stress) : 0)) * w;

    if (this.closeUp !== null) {
      this.closeUp += dt;
      if (this.closeUp < SHOTS.closeUpTime) {
        const from = this.place(frame, face, this.closeUp), d = { x: face.x - from.x, y: face.y - from.y, z: face.z - from.z };
        return { ...from, yaw: Math.atan2(d.x, d.z), pitch: -Math.atan2(d.y, Math.hypot(d.x, d.z)) + noise(beat) * 0.02, roll: noise(beat + 50) * 0.1, fov: 74 };
      }
      this.closeUp = null;
    }
    // Close to him, the same shake is a bigger one: less of it goes into the place and more into the tilt.
    const near = Math.min(1, distance(pose, face) / 4);
    return {
      ...pose, x: pose.x + noise(beat) * s * 0.5 * near, y: pose.y + noise(beat + 9) * s * near, z: pose.z + noise(beat + 23) * s * 0.5 * near,
      roll: this.roll + noise(beat + 31) * (s * 0.12 + 0.09 * w * stress * stress),
    };
  }
}
