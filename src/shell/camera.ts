/**
 * The chase camera: a cameraman on a rubber lead.
 *
 * It orbits a focus point that follows the player loosely, and works in metres, wrapped into the level like FrameView.playerPos.
 * Steps by the dt it is given, reads no clock, uses no randomness. `yaw` is what the controls are relative to, so nothing here
 * turns it except the player and the auto-follow; shots, close-ups, shakes and tilts only change the picture. So does `swing`, for as long as the
 * stick is held where it was: whoever holds a key goes on in the same direction, and the next key they press goes by the picture they see.
 *
 * It goes by how far the player really got (`prevPos` to `pos`), not by their velocity: whoever is pressed against a wall at 13,000 stands still.
 */
import { PU, UNIT, type Action, type FrameView, type PlayerView, type SimEvent, type SimView, type Vec3 } from '../contracts.ts';
import { clamp, lerp, smooth, wrapAngle } from '../math.ts';
import { basis, behind, dot, hitOrNull, mix, PER_SECOND, toward, truePoint, type Basis } from './camera-math.ts';
import { Shakes, Shots, type CameraPose } from './camera-shots.ts';
import { Walls } from './camera-walls.ts';

export type { CameraPose } from './camera-shots.ts';

/** Tuning. Metres, seconds, radians; speeds in sim units per tick. */
export const CAMERA = {
  /** Resting distance and tilt (positive looks down). */
  distance: 6.4, pitch: 0.27, minPitch: -1.1, maxPitch: 1.4,
  /** Heights above the feet: what the camera looks at, and what must stay visible. */
  eye: 1.15, head: 1.25,
  fov: 60,
  /** Extra distance and field of view that speed adds, and the speed at which two thirds of it is there. */
  speedDistance: 3, speedFov: 42, speedScale: 320,
  /** Where the island is only streaks he is all there is to see: from `rushFrom` on, and wholly `rushOver` later, the camera comes in to him. */
  rushFrom: 800, rushOver: 3000, rushDistance: 4.6, rushFov: 84,
  waterDistance: 4.6, indoorDistance: 3.7,
  /** Between two walls, one ahead and one behind, less than `gap` apart: this share of the gap, and not less than `gapDistance`. */
  gap: 13, gapShare: 0.42, gapDistance: 3,
  /** How much of the slope of the ground the camera tilts with. */
  slope: 0.45,
  /** Wider when looking over his head, so that he stays in the picture. */
  overheadFov: 14,
  /** How fast the focus catches up: along the ground (this much more of it at full speed), up and down when grounded, up and down in the air. */
  followRate: 11, followFast: 3, groundRate: 5.5, airRate: 8,
  /** Metres the focus may be away from him, at rest and at full speed; `leashGive` more when it is pulled hard. */
  leashSlow: 10, leashFast: 2.4, leashGive: 0.8,
  /** A jump that stays under this height does not move the camera. In one that goes on and on, the camera gets this far above him in the end. */
  hop: 2.35, above: 1.2,
  /** Seconds of travel to look ahead, and the most metres of it. */
  leadTime: 0.16, leadMax: 2.4,
  /** Auto-follow: top turning speed, pause after the player touches the camera, strength while running sideways and in the air. */
  autoRate: 1.15, autoPause: 1.5, autoStrafe: 0.28, autoAir: 0.3,
  /** Kicking himself up between two walls less than this far apart: the camera goes to where it sees both from the side, this fast. The same for hanging from an edge. */
  kickGap: 13, kickRate: 2.2,
  /** No room behind somebody who stands still: after so many seconds the camera swings round to where there is, this fast. `roomy`: metres that are plenty. */
  squeezeWait: 0.3, swingRate: 2.4, roomy: 3.6,
  /** But not so soon after their own hand has put it there. */
  handsOff: 1,
  /** The stick has a new meaning when it has turned by this much. */
  regrip: 0.6,
  /** Backwards faster than this, the camera stops turning by itself. */
  holdSpeed: -20,
  /** Seconds the player may be out of the picture before the camera is on them again. */
  lostTime: 0.4,
} as const;

/** Moving further than this in a frame, beyond what the speed explains, is a teleport. */
const TELEPORT = 25;

/** How hard each action lets the auto-follow turn the camera. Whatever is not listed counts as running (1) or as air. */
const AUTO: Partial<Record<Action, number>> = {
  wallSlide: 0, ledgeHang: 0, ledgeClimb: 0, bonk: 0, ragdoll: 0, swallowed: 0, grabbed: 0, starDance: 0,
  surf: 0.6, tpose: 0.6, swim: 0.6, swimDash: 0.6, swimIdle: 0.3,
};

export class ChaseCamera {
  yaw = 0;
  /** How far the picture is turned away from `yaw` at the moment. */
  private swing = 0;
  /** Where the stick pointed, relative to `yaw`, before that. Null: nowhere. */
  private grip: number | null = null;
  pitch: number = CAMERA.pitch;
  /** 0..1: scales close-ups, tilts and shakes. */
  weirdness = 1;
  /** Set by the shell: the player is hammering jump, so hold still. */
  mashing = false;
  /** Where his head is drawn, in metres, for the close-ups. */
  head: ((p: Vec3) => Vec3) = p => ({ x: p.x, y: p.y + CAMERA.head, z: p.z });

  private started = false;
  private readonly focus: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly lead: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly last: Vec3 = { x: 0, y: 0, z: 0 };
  private lastUniverse = { x: 0, z: 0 };

  private untouched = Infinity;
  private hold = 0;
  /** How far he may be above the focus at the moment. */
  private slack: number = CAMERA.hop;
  /** How fast he really gets about, smoothed; and the same as 0..1. */
  private speed = 0;
  private get fast(): number { return 1 - Math.exp(-Math.max(0, this.speed - 45) / CAMERA.speedScale); }
  private indoor = 0;
  /** Metres between the wall ahead and the wall behind, slowly; at most `gap`. */
  private gap: number = CAMERA.gap;
  /** Kicking himself up a gap: the direction of view along it. Null when there is only one wall. */
  private climb: number | null = null;
  /** From him (0) to the middle of that gap (0.5: halfway there): where the camera looks. */
  private aside = 0;
  private readonly middle: Vec3 = { x: 0, y: 0, z: 0 };
  private action: Action = 'idle';
  private tilt = 0;
  private slope = 0;
  private distance: number = CAMERA.distance;
  private fov: number = CAMERA.fov;
  private lost = 0;
  /** Seconds without room behind him, and the direction of view that would have some. */
  private squeezed = 0;
  private wayOut: number | null = null;
  private readonly walls = new Walls();
  private readonly shots = new Shots();
  private readonly shakes = new Shakes();
  private pose: CameraPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: CAMERA.fov };

  /** Direction of the picture, shots apart. */
  private get look(): number { return wrapAngle(this.yaw + this.swing); }

  /** The player turns the camera. */
  turn(yaw: number, pitch: number): void {
    if (yaw === 0 && pitch === 0) return;
    this.untouched = 0;
    this.wayOut = null;
    this.yaw = wrapAngle(this.yaw + yaw);
    this.pitch = clamp(this.pitch + pitch, CAMERA.minPitch, CAMERA.maxPitch);
  }

  onEvents(events: readonly SimEvent[]): void { this.shakes.onEvents(events, this.weirdness); }

  /** Straight to the player, as after a respawn. */
  private jumpTo(frame: FrameView): void {
    const { player, level } = frame.sim;
    const p = frame.playerPos;
    const atSpawn = Math.hypot(player.pos.x - level.spawn.pos.x, player.pos.z - level.spawn.pos.z) < 100;
    this.yaw = wrapAngle(atSpawn ? level.spawn.camYaw : player.yaw);
    this.pitch = CAMERA.pitch;
    Object.assign(this.focus, { x: p.x, y: p.y + CAMERA.eye, z: p.z });
    Object.assign(this.lead, { x: 0, y: 0, z: 0 });
    this.tilt = this.slope = this.lost = this.speed = this.indoor = this.hold = this.swing = this.squeezed = 0;
    this.climb = this.wayOut = this.grip = null;
    this.aside = 0;
    this.slack = CAMERA.hop;
    this.gap = CAMERA.gap;
    this.distance = CAMERA.distance;
    this.fov = CAMERA.fov;
    this.walls.reset();
    this.shots.reset();
    this.shakes.reset();
    this.untouched = Infinity;
  }

  /** Once per frame. While paused the last picture is kept. */
  update(frame: FrameView, aspect: number): CameraPose {
    if (this.started && (frame.paused || frame.dt === 0)) return this.pose;
    const { dt, sim, playerPos: p, universe: u } = frame;
    const { player } = sim, { pos, prevPos } = player;
    /** What they really did in this tick, in units. */
    const went = { x: pos.x - prevPos.x, y: pos.y - prevPos.y, z: pos.z - prevPos.z };

    const believed = Math.hypot(player.vel.x, player.vel.y, player.vel.z);

    if (!this.started) {
      this.started = true;
      this.jumpTo(frame);
    } else {
      // The world wrapped around the player: everything remembered moves with it.
      const wrapX = (this.lastUniverse.x - u.x) * PU * UNIT;
      const wrapZ = (this.lastUniverse.z - u.z) * PU * UNIT;
      for (const point of [this.focus, this.last, this.middle]) { point.x += wrapX; point.z += wrapZ; }
      const moved = Math.hypot(p.x - this.last.x, p.y - this.last.y, p.z - this.last.z);
      if (moved > TELEPORT + 2.5 * believed * PER_SECOND * dt) this.jumpTo(frame);
    }
    Object.assign(this.last, p);
    this.lastUniverse = { x: u.x, z: u.z };
    // Hands that close on a roof thirty metres away (ledgeMagnet) are not speed.
    const speed = Math.min(believed, Math.hypot(went.x, went.y, went.z));
    this.speed += (speed - this.speed) * toward(speed > this.speed ? 4 : 1.8, dt);

    if (player.action === 'wallKick' && this.action !== 'wallKick') {
      // Once it stands side on it stays there, whichever way exactly he kicks off next.
      const side = this.climbOrNull(frame, went);
      if (this.climb === null || side === null || Math.abs(Math.sin(side - this.climb)) > 0.64) this.climb = side;
    }
    else if (player.grounded || player.inWater || Math.hypot(p.x - this.middle.x, p.z - this.middle.z) > CAMERA.kickGap * 0.75) this.climb = null;
    this.aside += ((this.climb === null ? 0 : 0.5) - this.aside) * toward(5, dt);
    this.action = player.action;
    this.regrip(player);
    this.squeeze(dt, frame, Math.hypot(went.x, went.z));
    this.autoFollow(dt, player, went);
    this.moveFocus(dt, player, p, went);
    this.aim(dt, frame);
    const face = this.head(p), { walls } = this;
    const shot = this.shots.update(dt, frame, Math.hypot(went.x, went.z), this.look, face), w = shot.weight;
    const own = clamp(this.pitch + this.tilt + this.slope, CAMERA.minPitch, CAMERA.maxPitch) + walls.lift;
    const view = basis(wrapAngle(this.look + shot.turn), lerp(own, shot.pitch, w));
    const reach = lerp(this.distance, shot.distance, w), fov = lerp(this.fov + CAMERA.overheadFov * smooth(walls.lift - 0.4), shot.fov, w);
    this.keepInPicture(dt, p, view, reach, fov, aspect);
    const at = walls.place(dt, frame, {
      pivot: mix({ x: p.x, y: p.y + CAMERA.head, z: p.z }, face, w), view, climb: player.action === 'wallKick' || player.action === 'wallSlide' ? 0 : 1 - w,
      stand: v => behind(mix(this.focus, { ...face, y: face.y + shot.above }, w), v, reach),
      going: { x: went.x * PER_SECOND, y: player.grounded ? went.y * PER_SECOND : 0, z: went.z * PER_SECOND }, along: 1 - this.aside,
    });
    const pose = { ...at, yaw: view.yaw, pitch: view.pitch - walls.gazeAhead * (1 - w), roll: 0, fov };
    this.pose = this.shakes.apply(dt, frame, pose, face, this.shots.stress, this.weirdness);
    return this.pose;
  }

  /** When the stick is let go, or turned to somewhere else, from then on it means what the picture says. */
  private regrip(player: PlayerView): void {
    const { grip } = this, now = Math.hypot(player.moveX, player.moveZ) > 0.1 ? wrapAngle(Math.atan2(player.moveX, player.moveZ) - this.yaw) : null;
    if (this.swing === 0) { this.grip = now; return; }
    if (now !== null && grip !== null && Math.abs(wrapAngle(now - grip)) < CAMERA.regrip) return;
    this.yaw = this.look;
    this.swing = 0;
    this.grip = null;
  }
  /** Turn the picture towards `to` by no more than `step`; the controls along with it only if nobody is holding the stick. */
  private swingTo(to: number, step: number): void {
    const off = wrapAngle(to - this.look), by = Math.sign(off) * Math.min(Math.abs(off), step);
    if (this.grip === null) this.yaw = wrapAngle(this.yaw + by); else this.swing = wrapAngle(this.swing + by);
  }

  /** Somebody who stands about with a wall between him and the camera: do not look down at his hat for ever, step aside. */
  private squeeze(dt: number, frame: FrameView, went: number): void {
    const { player } = frame.sim, quiet = went < 4 && (player.grounded || player.inWater) && player.holderId === null && this.untouched > CAMERA.handsOff && !this.mashing && player.forwardVel > CAMERA.holdSpeed;
    if (!quiet) { this.squeezed = 0; this.wayOut = null; return; }
    if (this.wayOut !== null) {
      this.swingTo(this.wayOut, CAMERA.swingRate * dt);
      if (Math.abs(wrapAngle(this.wayOut - this.look)) < 0.01) { this.wayOut = null; this.squeezed = -1; } // look again in a while, if that was no good
      return;
    }
    this.squeezed = this.walls.squeezed ? this.squeezed + dt : Math.min(this.squeezed, 0);
    if (this.squeezed > CAMERA.squeezeWait) { this.wayOut = this.wayOutOrNull(frame); this.squeezed = -1; }
  }
  /** The smallest turn that gives the camera room, or the roomiest if there is none. Null: it is as good here as anywhere. */
  private wayOutOrNull(frame: FrameView): number | null {
    const p = frame.playerPos, head = { x: p.x, y: p.y + CAMERA.head, z: p.z }, room = (turn: number): number => {
      const view = basis(this.look + turn, this.pitch), whole = Math.min(this.distance, CAMERA.distance);
      return this.walls.room(frame, head, behind(head, view, whole), view);
    };
    let best = 0, most = room(0) + 0.8;
    for (const turn of [0.45, -0.45, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.1, -2.1, 2.7, -2.7]) {
      const free = room(turn);
      if (free >= CAMERA.roomy) return this.look + turn;
      if (free > most + 0.3) { most = free; best = turn; }
    }
    return best === 0 ? null : this.look + best;
  }

  /** Swing gently round behind a running player. Never while they steer the camera, go backwards or mash jump. */
  private autoFollow(dt: number, player: PlayerView, went: Vec3): void {
    this.untouched += dt;
    this.hold = this.mashing || player.forwardVel < CAMERA.holdSpeed ? 0.5 : Math.max(0, this.hold - dt);
    const ground = Math.hypot(went.x, went.z), allowed = clamp(this.untouched - CAMERA.autoPause, 0, 1);
    // Up between two walls: side on. Hanging from an edge with idle hands: to where he looks, or else there is only his head to see.
    const wanted = player.action === 'wallKick' ? this.climb : player.action === 'ledgeHang' && Math.hypot(player.moveX, player.moveZ) < 0.1 ? player.yaw : null;
    if (this.hold === 0 && wanted !== null) this.swingTo(wanted, allowed * CAMERA.kickRate * dt);
    if (this.hold > 0 || player.forwardVel < 8 || ground < 8 || player.action === 'wallKick') return;
    const strength = allowed * Math.min(1, ground / 32) * (AUTO[player.action] ?? (player.grounded ? 1 : CAMERA.autoAir));
    const off = wrapAngle(Math.atan2(went.x, went.z) - this.look);
    // Strongest for a diagonal run, weak for running sideways, nothing for running at the camera.
    const a = Math.abs(off);
    const sideways = CAMERA.autoStrafe * (a < Math.PI / 2 ? Math.sin(a) : Math.max(0, Math.sin(a) + Math.cos(a)));
    const shape = Math.max(a < Math.PI / 2 ? Math.sin(2 * a) : 0, sideways);
    const by = Math.sign(off) * Math.min(a, shape * strength * CAMERA.autoRate * dt);
    if (this.swing === 0) this.yaw = wrapAngle(this.yaw + by); else this.swing = wrapAngle(this.swing + by);
  }

  /** Side on to a wall kick, looking along the gap, where there is room for a camera. Remembers the middle of it. */
  private climbOrNull(frame: FrameView, went: Vec3): number | null {
    const p = frame.playerPos, from = { x: p.x, y: p.y + CAMERA.head, z: p.z }, along = Math.atan2(went.x, went.z);
    const across = hitOrNull(frame, from, behind(from, basis(along + Math.PI, 0), CAMERA.kickGap));
    if (across === null) return null;
    const middle = Object.assign(this.middle, behind(from, basis(along + Math.PI, 0), across / 2));
    const [best] = [along + Math.PI / 2, along - Math.PI / 2].map(yaw => {
      const room = hitOrNull(frame, middle, behind(middle, basis(yaw, 0), CAMERA.distance)) ?? CAMERA.distance;
      return { yaw: wrapAngle(yaw), worth: room - Math.abs(wrapAngle(yaw - this.look)) };
    }).sort((a, b) => b.worth - a.worth);
    return best!.yaw;
  }

  private moveFocus(dt: number, player: PlayerView, p: Vec3, went: Vec3): void {
    const along = Math.hypot(went.x, went.z) * PER_SECOND;
    const lead = along > 0 ? Math.min(CAMERA.leadMax, along * CAMERA.leadTime) / along * PER_SECOND : 0;
    const settle = toward(2.5, dt);
    this.lead.x += (went.x * lead - this.lead.x) * settle;
    this.lead.z += (went.z * lead - this.lead.z) * settle;
    const near = toward(CAMERA.followRate * (1 + CAMERA.followFast * this.fast), dt);
    // Between two walls the camera does not run to and fro with him.
    const goal = mix({ x: p.x + this.lead.x, y: 0, z: p.z + this.lead.z }, this.middle, this.aside);
    this.focus.x += (goal.x - this.focus.x) * near;
    this.focus.z += (goal.z - this.focus.z) * near;

    // Up and down: on the ground, follow the feet; in the air, stay put until a jump turns out to be a big one.
    const above = p.y - (this.focus.y - CAMERA.eye);
    if (player.grounded || player.inWater) {
      this.slack = CAMERA.hop;
      this.focus.y += above * toward(CAMERA.groundRate, dt);
    } else if (above > this.slack) {
      this.focus.y += (above - this.slack) * toward(CAMERA.airRate, dt);
      if (went.y > 15) this.slack += (-CAMERA.above - this.slack) * toward(2.5, dt);
    } else if (above < 0 && went.y < 0) this.focus.y += above * toward(CAMERA.airRate, dt);

    // However fast he is, he stays in the picture.
    const eye = { x: p.x, y: p.y + CAMERA.eye, z: p.z }, leash = lerp(CAMERA.leashSlow, CAMERA.leashFast, this.fast);
    const far = Math.hypot(this.focus.x - eye.x, this.focus.y - eye.y, this.focus.z - eye.z);
    if (far > leash) Object.assign(this.focus, mix(eye, this.focus, (leash + CAMERA.leashGive * (1 - Math.exp(-(far - leash) / CAMERA.leashGive))) / far));
  }

  /** Angle of the ground along the direction of view, uphill positive. Measured over a few steps, because the treads of a staircase are flat. */
  private steepness(sim: SimView): number {
    const { pos, floorY, inWater } = sim.player, reach = 200, high = 250, low = 350;
    if (inWater || pos.y - floorY > 300) return 0;
    const drop = (by: number): number | null => {
      const x = pos.x + Math.sin(this.look) * by, z = pos.z + Math.cos(this.look) * by;
      return sim.raycast({ x, y: floorY + high, z }, { x, y: floorY - low, z });
    };
    const ahead = drop(reach), behind = drop(-reach);
    return ahead === null || behind === null ? 0 : Math.atan((behind - ahead) / (2 * reach));
  }

  /** Distance, field of view, and the tilts that keep the landing spot and the slope ahead in sight. */
  private aim(dt: number, frame: FrameView): void {
    const { sim } = frame;
    const { player } = sim;
    const swimming = player.inWater && !player.glitches.has('airSwim');
    const height = player.grounded || player.inWater ? 0 : Math.max(0, (player.pos.y - player.floorY) * UNIT - 1.5);
    const falling = player.grounded || player.inWater ? 0 : clamp((-player.vel.y - 20) / 55, 0, 1);
    // Whoever is on the way up is looking up.
    const rising = player.grounded ? 0 : smooth(player.vel.y / 45);
    const down = 0.42 * smooth(height / 9) * (this.climb === null ? 1 - 0.8 * rising : 0.2) + 0.22 * falling;
    this.tilt += (down - this.tilt) * toward(down > this.tilt ? 2.6 : 3.4, dt);

    const { pos } = player, head = { x: pos.x, y: pos.y + 150, z: pos.z };
    this.slope += (-CAMERA.slope * this.steepness(sim) - this.slope) * toward(1.8, dt);
    const roof = sim.raycast(head, { x: head.x, y: head.y + 650, z: head.z });
    const covered = roof === null ? 0 : smooth((650 - roof) / 300);
    this.indoor += (covered - this.indoor) * toward(2, dt);

    const sx = Math.sin(this.look) * CAMERA.gap / UNIT, sz = Math.cos(this.look) * CAMERA.gap / UNIT;
    const from = this.climb !== null ? { ...truePoint(frame, this.focus), y: head.y } : head;
    const ahead = sim.raycast(from, { x: from.x + sx, y: from.y, z: from.z + sz }), back = sim.raycast(from, { x: from.x - sx, y: from.y, z: from.z - sz });
    const gap = ahead === null || back === null ? CAMERA.gap : Math.min(CAMERA.gap, (ahead + back) * UNIT);
    this.gap += (gap - this.gap) * toward(gap < this.gap ? 4 : 1.2, dt);

    const { fast } = this, rush = smooth((this.speed - CAMERA.rushFrom) / CAMERA.rushOver);
    const open = (swimming ? CAMERA.waterDistance : CAMERA.distance) + Math.min(3.5, height * 0.14);
    const inside = lerp(open + (CAMERA.indoorDistance - open) * this.indoor * (1 - fast) + CAMERA.speedDistance * fast, CAMERA.rushDistance, rush);
    const distance = this.gap < CAMERA.gap - 0.1 ? Math.min(inside, Math.max(CAMERA.gapDistance, this.gap * CAMERA.gapShare)) : inside;
    this.distance += (distance - this.distance) * toward(2.8, dt);
    this.fov += (lerp(CAMERA.fov + CAMERA.speedFov * fast, CAMERA.rushFov, rush) - this.fov) * toward(3.5, dt);
  }

  /**
   * The rubber lead. A player who gets away may leave the picture for a moment; after `lostTime` the camera is back on them,
   * at any speed, because the focus is moved by exactly what is missing.
   */
  private keepInPicture(dt: number, p: Vec3, v: Basis, reach: number, fov: number, aspect: number): void {
    const up = Math.tan((fov * Math.PI) / 360);
    const rel = { x: p.x - this.focus.x, y: p.y + 0.8 - this.focus.y, z: p.z - this.focus.z };
    const depth = dot(rel, v.dir) + reach;
    const right = dot(rel, v.right);
    const high = dot(rel, v.up);
    const wantDepth = clamp(depth, reach * 0.45, reach * 1.35 + 2.5);
    const sideMax = wantDepth * up * aspect * 0.7;
    const highMax = wantDepth * up * 0.68;
    const out = { depth: depth - wantDepth, right: right - clamp(right, -sideMax, sideMax), high: high - clamp(high, -highMax, highMax) };
    const isOut = out.depth !== 0 || out.right !== 0 || out.high !== 0;
    this.lost = isOut ? Math.min(CAMERA.lostTime, this.lost + dt) : Math.max(0, this.lost - 2 * dt);
    const w = smooth(this.lost / CAMERA.lostTime);
    for (const k of ['x', 'y', 'z'] as const) this.focus[k] += w * (v.dir[k] * out.depth + v.right[k] * out.right + v.up[k] * out.high);
  }
}
