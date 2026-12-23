/**
 * The player: what they are doing, how fast, and the bookkeeping that the bugs live in.
 * What each action does is in actions/; this file is the machine they run on.
 *
 * Velocity is one vector, `vel`. On the ground it always lies along the body (forwardVel, signed). In the air the two part
 * company, and a velocity that points against the body is "negative speed": no cap applies to it and no wall stops it.
 */
import { indexPU, NO_INPUT, type Action, type GlitchId, type InputFrame, type PlayerView, type SimEvent, type SurfaceId, type Vec3 } from '../contracts.ts';
import { clamp, type Rng, turnTo, wrapAngle, yawOf } from '../math.ts';
import { ACTIONS, type ActionDef } from './actions/index.ts';
import type { Body, CollisionWorld, Surface } from './collision.ts';
import { GlitchBoard } from './glitches.ts';
import { HEIGHT, moveBody, RADIUS, REACH, TALL, type StepOutcome } from './steps.ts';
import * as T from './tuning.ts';

/** Where a leaning body feels for walls. */
const LEAN = [[110, RADIUS]] as const;

type ButtonName = 'jump' | 'crouch' | 'attack';

/** What the player's hands can do; implemented by the crates. */
export interface Hands {
  /** Pick up whatever is in reach. False if nothing is. */
  grab(speed?: number): boolean;
  /** `bonked`: it was knocked out of them. */
  throwHeld(bonked?: boolean): void;
  setDown(): void;
  /** Put what is held under the feet, without letting go. */
  standOnHeld(): void;
  /** After the player has moved: bring along what is held. */
  follow(): void;
  /** What the player does while standing on what they hold. */
  readonly riding: ActionDef;
}

export interface PlayerHost {
  readonly world: CollisionWorld;
  readonly rng: Rng;
  readonly killY: number;
  readonly unhinged: boolean;
  readonly hands: Hands;
  emit(e: SimEvent): void;
  respawn(reason: 'fell' | 'burnt'): void;
}

/** Walls nobody can slide down slowly or kick off. */
const SLICK: ReadonlySet<SurfaceId> = new Set(['slippery', 'verySlippery', 'ice']);

/** A wall touched in the air, remembered for kicking off it: its normal, when it was first and last touched, and how fast the body came. */
interface WallMemory { nx: number; nz: number; began: number; last: number; vx: number; vz: number; tall: boolean; /** Nothing to push off. */ slick: boolean }
interface Ledge { /** Where the feet go. */ x: number; y: number; z: number; nx: number; nz: number; body: Body | null; /** Speed on arrival. */ speed: number; /** Caught from absurdly far away. */ magnet: boolean }

export class Player implements PlayerView {
  readonly pos: Vec3;
  readonly prevPos: Vec3;
  yaw: number;
  prevYaw: number;
  forwardVel = 0;
  readonly vel: Vec3 = { x: 0, y: 0, z: 0 };
  action: Action = 'idle';
  actionTicks = 0;
  actionArg = 0;
  prevAction: Action = 'idle';
  grounded = true;
  /** The floor under the player, near or far. */
  floor: Surface;
  wallNormal: Vec3 | null = null;
  heldId: number | null = null;
  holderId: number | null = null;
  moveX = 0;
  moveZ = 0;

  // ---- input
  input: Readonly<InputFrame> = NO_INPUT;
  stick = 0;
  stickYaw = 0;
  /** Ticks since each button went down; Infinity once something has used the press. */
  private readonly age: Record<ButtonName, number> = { jump: Infinity, crouch: Infinity, attack: Infinity };
  /** Tick of the last press, used or not. */
  readonly pressedAt: Record<ButtonName, number> = { jump: -Infinity, crouch: -Infinity, attack: -Infinity };

  // ---- memory
  now = 0;
  /** Ticks left in which a jump still counts as from the ground: after walking off an edge, and after unpausing. */
  coyote = 0;
  ghostGround = 0;
  /** Which jump of the chain the last landing came from, and how long ago. */
  chain = 0;
  sinceLanding = Infinity;
  landSpeed = 0;
  wall: WallMemory | null = null;
  /** Wall kicks since the ground, the wall that was kicked last, and how many times running it was not one facing the one before. */
  kicks = 0;
  kickedOff: { nx: number; nz: number; again: number } | null = null;
  /** Jumps out of the pause menu, and ticks of being lifted by a carried crate, since the ground (forgotten with the kicks). */
  pauses = 0;
  lifted = 0;
  /** The jump kick has been used in this jump. */
  kicked = false;
  /** Standing on the thing in one's own hands. The action is 'crouch' meanwhile. */
  riding = false;
  /** Horizontal velocity put aside by a ground pound. */
  parked: { x: number; z: number } | null = null;
  /** Fall speed owed by cancelled ground pounds. */
  poundStored = 0;
  /** Speed before the body went limp. */
  ragdollSpeed = 0;
  sinceBounce = Infinity;
  /** Being held by something: the speed that is owed, for how long already, and how many buttons were pressed meanwhile. */
  hold: { speed: number; ticks: number; presses: number } | null = null;
  ledge: Ledge | null = null;
  /** The bug behind airSwim: cleared by touching ground, not by leaving the water. */
  swimming = false;
  /** Velocity of what the player stands on. */
  readonly ride: Vec3 = { x: 0, y: 0, z: 0 };
  /** How much height the last tick on the ground gained. */
  climb = 0;
  /** Leaning into a corner: for how long, and how hard it will let go. The pop is found in the middle of a move and applied at the end of the tick. */
  private cornerTicks = 0;
  private cornerPower = 0;
  private pendingPop: Vec3 | null = null;
  private lavaBounces = 0;
  /** Ticks left without collision: on the way out of something solid. */
  noclip = 0;
  /** Ground covered since the last footstep. */
  stride = 0;
  /** Speed gained by the air strafe going on now. */
  strafe = 0;
  /** No grabbing ledges before this tick: one was just let go of. */
  ledgeRest = 0;
  private danceUntil = 0;
  private universe: { x: number; z: number };
  /** Where the body last was that is worth calling somewhere else, and since when. */
  private stayAt: Vec3;
  private stayedSince = 0;
  /** The same for somebody who is trying to get away from there, and for how long they have been. */
  private stuckAt: Vec3;
  private stuckTicks = 0;
  readonly board: GlitchBoard;
  readonly host: PlayerHost;

  constructor(host: PlayerHost, pos: Vec3, yaw: number) {
    this.host = host;
    this.pos = { ...pos };
    this.prevPos = { ...pos };
    this.stuckAt = { ...pos };
    this.stayAt = { ...pos };
    this.yaw = this.prevYaw = yaw;
    this.floor = this.floorAt();
    this.universe = { x: indexPU(pos.x), z: indexPU(pos.z) };
    this.board = new GlitchBoard(e => host.emit(e));
  }

  // ------------------------------------------------------------ PlayerView odds and ends
  get floorY(): number { return this.floor.y; }
  get floorNormal(): Vec3 { return { x: this.floor.nx, y: this.floor.ny, z: this.floor.nz }; }
  get floorSurface(): SurfaceId { return this.floor.surface; }
  get glitches(): ReadonlySet<GlitchId> { return this.board.active; }
  get chaos(): number { return this.board.chaos; }
  get inWater(): boolean {
    if (this.swimming) return true;
    const w = this.host.world.waterAt(this.pos.x, this.pos.y, this.pos.z);
    return w !== null && this.pos.y < w.surfaceY;
  }
  get storedSpeed(): number { return this.poundStored * 2 + (this.hold ? this.hold.speed : 0); }

  // ------------------------------------------------------------ input
  /** Was this button pressed within the last few ticks, and has nothing used that press yet? */
  pressed(button: ButtonName, window = button === 'jump' ? T.JUMP_BUFFER : T.PRESS_BUFFER): boolean { return this.age[button] <= this.lenient(window); }
  /** This press has been answered. */
  use(button: ButtonName): void { this.age[button] = Infinity; }
  lenient(window: number): number { return this.host.unhinged ? window * T.UNHINGED_WINDOWS : window; }
  /** cos of the angle between the stick and a horizontal direction, times how far the stick is pushed. */
  stickAlong(x: number, z: number): number { return this.stick * (Math.sin(this.stickYaw) * x + Math.cos(this.stickYaw) * z); }

  // ------------------------------------------------------------ speed
  get speed(): number { return Math.hypot(this.vel.x, this.vel.z); }
  /** Moving against the way the body faces. */
  get backwards(): boolean { return this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw) < 0; }
  setForward(f: number): void {
    this.forwardVel = f;
    this.vel.x = Math.sin(this.yaw) * f;
    this.vel.z = Math.cos(this.yaw) * f;
  }
  /** Turn the body until all of the velocity lies along it, keeping the sign. */
  alignBody(backwards: boolean): void {
    const s = this.speed;
    if (s > 1) this.yaw = backwards ? yawOf(-this.vel.x, -this.vel.z) : yawOf(this.vel.x, this.vel.z);
    this.setForward(backwards ? -s : s);
  }

  /** For whoever is off again at most `window` ticks after landing: the friction since then never happened. (Unless they landed slower than `above`.) */
  undoFriction(window: number, above = 0): void {
    const was = Math.abs(this.landSpeed);
    if (this.grounded && this.sinceLanding <= this.lenient(window) && was > above && was > this.speed) this.setForward(this.landSpeed);
  }
  /**
   * The bug behind signFlip. Whatever re-aims the body takes the size of the speed and forgets its sign: whoever was going backwards now faces where the
   * stick points, and is about to go there. False, and nothing happens, if they were not.
   */
  flipSign(): boolean {
    const s = this.speed;
    if (!this.backwards || s <= 8) return false;
    if (this.stick > 0.3) this.yaw = this.stickYaw;
    if (s > 40) this.glitch('signFlip', s / 100);
    return true;
  }

  setAction(action: Action, arg = 0): void {
    if (action !== 'crouch') this.riding = false;
    this.prevAction = this.action;
    this.action = action;
    this.actionTicks = 0;
    this.actionArg = arg;
  }
  emit(e: SimEvent): void { this.host.emit(e); }
  glitch(id: GlitchId, power: number): void { this.board.report(id, power, this.pos); }

  // ------------------------------------------------------------ one tick
  update(input: InputFrame): void {
    this.now++;
    Object.assign(this.prevPos, this.pos);
    this.prevYaw = this.yaw;
    this.readInput(input);
    this.board.tick(this.now);
    this.actionTicks++;
    this.sinceLanding++;
    this.sinceBounce++;
    if (this.coyote > 0) this.coyote--;
    if (this.ghostGround > 0) this.ghostGround--;
    this.wallNormal = null;
    this.rideFloor();
    if (input.resumed && !this.grounded && this.holderId === null && !this.swimming) {
      this.ghostGround = this.lenient(T.PAUSE_WINDOW);
      this.vel.y = Math.max(0, this.vel.y);
    }
    for (let i = 0; i < 4 && this.doing.decide(this); i++);
    this.doing.move(this);
    this.settle();
    this.checkWater();
    this.noteMoving();
    this.checkStuck();
    this.checkUniverse();
    this.maybeDance();
    this.host.hands.follow();
    if (this.pos.y < this.host.killY) this.host.respawn('fell');
  }

  private get doing(): ActionDef { return this.riding ? this.host.hands.riding : ACTIONS[this.action]; }

  private readInput(input: InputFrame): void {
    this.input = input;
    this.moveX = input.moveX;
    this.moveZ = input.moveZ;
    const m = Math.hypot(input.moveX, input.moveZ);
    this.stick = m < 0.08 ? 0 : Math.min(1, m);
    if (this.stick > 0) this.stickYaw = yawOf(input.moveX, input.moveZ);
    const press = (b: ButtonName, down: boolean): void => {
      if (down) { this.age[b] = 0; this.pressedAt[b] = this.now; } else this.age[b]++;
    };
    press('jump', input.jumpPressed);
    press('crouch', input.crouchPressed);
    press('attack', input.attackPressed);
  }

  /** Be carried by whatever we stand on. */
  private rideFloor(): void {
    const { body, push } = this.floor, { ride, pos } = this;
    ride.x = ride.y = ride.z = 0;
    if (!this.grounded) return;
    if (body?.solid) {
      const { dx, dy, dz, turn } = body.carry(pos.x, pos.z);
      ride.x = dx; ride.y = dy; ride.z = dz;
      pos.x += dx; pos.y += dy; pos.z += dz;
      this.yaw += turn;
    }
    if (push) { ride.x += push.x; ride.z += push.z; } // groundMove does the moving
  }

  // ------------------------------------------------------------ floors
  canStand = (f: Surface): boolean => f.ny >= T.SLIP_NY[f.surface] || (this.action === 'crawl' && f.ny >= 0.5);
  isSurf(f: Surface): boolean {
    return f.surface === 'surf' || (f.ny < T.SURF_NY && f.surface !== 'sticky' && Math.hypot(this.vel.x, this.vel.y, this.vel.z) > T.SURF_SPEED);
  }
  /** Too steep to stand on. */
  get slipping(): boolean { return !this.canStand(this.floor); }
  get heightAboveFloor(): number { return this.pos.y - this.floor.y; }
  /** The floor under the feet, or a stand-in at killY where there is none at all. */
  floorAt(): Surface {
    return this.host.world.floorBelow(this.pos.x, this.pos.y + REACH, this.pos.z)
      ?? { y: this.host.killY, nx: 0, ny: 1, nz: 0, surface: 'default', push: null, body: null };
  }

  /** Learn from a move: what is underfoot, what was touched, what was skipped. */
  take(out: StepOutcome): void {
    this.floor = out.floor ?? this.floorAt();
    if (out.skipped > 0) this.glitch('tunnel', 1 + out.skipped / 100);
    if (out.rise > 40 && this.speed > 60) this.glitch('upwarp', out.rise / 50);
    if (out.walls.length > 0) {
      const w = this.strongest(out);
      this.wallNormal = { x: w.nx, y: 0, z: w.nz };
    }
    this.checkCorner(out);
  }
  /** The touched wall that is most in the way. */
  private strongest(out: StepOutcome): StepOutcome['walls'][number] {
    return out.walls.reduce((a, b) => (this.vel.x * b.nx + this.vel.z * b.nz < this.vel.x * a.nx + this.vel.z * a.nz ? b : a));
  }

  // ------------------------------------------------------------ moving on the ground
  groundMove(): void {
    const y0 = this.pos.y, { push } = this.floor;
    const out = moveBody(this.host.world, this.pos, this.vel.x + (push ? push.x : 0), 0, this.vel.z + (push ? push.z : 0), true, this.canStand, this.backwards);
    this.take(out);
    const climbed = this.climb;
    this.climb = this.pos.y - y0;
    if (out.leftGround) {
      this.grounded = false;
      this.coyote = this.lenient(T.COYOTE);
      // Running up something and off the end of it is a ramp. Being warped up it counts as steep, not as a lift shaft.
      const lift = Math.min(Math.max(climbed, this.climb), this.speed / 2);
      this.vel.y = lift > 5 ? lift * 0.8 : 0;
      this.vel.x += this.ride.x; this.vel.z += this.ride.z;
      this.setAction('freefall');
      return;
    }
    this.grounded = true;
    this.vel.y = 0;
    if (out.walls.length > 0) this.hitWallOnGround(out);
    if (this.grounded) this.touchFloor(0);
  }

  private hitWallOnGround(out: StepOutcome): void {
    const w = this.strongest(out), s = this.speed;
    if (s === 0 || this.backwards) return; // negative speed does not believe in walls
    const into = -(this.vel.x * w.nx + this.vel.z * w.nz) / s;
    if (into > 0.8) {
      if (s > T.RAGDOLL_SPEED && w.height >= TALL) this.bonk(w.nx, w.nz);
      else this.setForward(Math.min(s, Math.max(6, s * 0.6)));
    } else if (into > 0) this.setForward(s * (1 - 0.12 * into * into));
  }

  /** Surfaces that do something to whoever touches them. True if they did. */
  private touchFloor(impact: number): boolean {
    switch (this.floor.surface) {
      case 'void': this.host.respawn('fell'); return true;
      case 'lava':
        if (++this.lavaBounces > 4) { this.lavaBounces = 0; this.host.respawn('burnt'); return true; }
        this.bounce(84);
        this.setAction('freefall', 1);
        return true;
      case 'bounce': {
        const pound = this.action === 'groundPound';
        this.bounce(Math.max(pound ? 110 : 72, impact * (pound ? T.POUND_BOUNCE : 1.04)));
        this.setAction('freefall', 4);
        return true;
      }
      default: this.lavaBounces = 0; return false;
    }
  }
  /** Thrown up, keeping everything sideways, a ground pound's included. */
  bounce(up: number): void {
    this.unpark();
    this.vel.y = up;
    this.grounded = false;
    this.kicked = false;
    this.forgetKicks();
    this.emit({ type: 'bounce', speed: up });
  }

  // ------------------------------------------------------------ moving through the air
  airMove(gravity: number, terminal = T.TERMINAL): void {
    const vy = this.vel.y, before = { x: this.vel.x, z: this.vel.z };
    const out = moveBody(this.host.world, this.pos, before.x, vy, before.z, false, this.canStand, this.backwards);
    this.grounded = false;
    this.take(out);
    if (out.ceiling && vy > 0) {
      this.vel.y = 0;
      if (vy > 80 && !out.landed) { this.goLimp(Math.max(vy, this.speed), 0.3); this.vel.y = -20; return; }
    }
    this.fall(gravity, terminal);
    if (out.landed) { this.land(-vy); return; }
    // Glue has long arms.
    if (this.floor.surface === 'sticky' && this.heightAboveFloor < 70 && this.vel.y <= 12) {
      this.pos.y = this.floor.y;
      this.land(-vy);
      return;
    }
    if (out.walls.length > 0) this.hitWallInAir(out, before);
  }
  /** Lay the velocity along a slope. For somebody fast it is all of it: a ramp turns speed, it does not eat it. A mere fall loses what points into it. */
  alongSlope(n: Vec3): void {
    const v = this.vel, into = v.x * n.x + v.y * n.y + v.z * n.z, was = Math.hypot(v.x, v.y, v.z), fast = this.speed > T.STEEP_FREE;
    if (into >= 0) return;
    v.x -= n.x * into; v.y -= n.y * into; v.z -= n.z * into;
    if (!fast) return;
    const left = Math.hypot(v.x, v.y, v.z);
    if (left > 0) { v.x *= was / left; v.y *= was / left; v.z *= was / left; }
  }
  /** A tick of sliding along something too steep to land on. The velocity already lies along it. */
  surfMove(): void {
    const vy = this.vel.y, before = { x: this.vel.x, z: this.vel.z }, was = this.floor;
    const out = moveBody(this.host.world, this.pos, before.x, vy, before.z, false, this.canStand);
    this.take(out);
    if (out.ceiling) this.vel.y = Math.min(0, vy);
    if (out.walls.length > 0) this.hitWallInAir(out, before);
    const f = this.floor;
    if (this.isSurf(f) && (out.landed || this.heightAboveFloor < 12)) {
      this.pos.y = f.y;
      this.alongSlope(this.floorNormal);
      return;
    }
    if (out.landed) { this.land(-vy); return; }
    this.setAction('freefall');
    if (this.stickAlong(was.nx, was.nz) > 0.3 * Math.hypot(was.nx, was.nz)) {
      this.vel.x *= T.SURF_EXIT_GAIN; this.vel.y *= T.SURF_EXIT_GAIN; this.vel.z *= T.SURF_EXIT_GAIN;
      this.glitch('surfBoost', this.speed / 60);
    }
  }
  /** Gravity. Falling from absurdly high goes absurdly fast, so that it ends; but never too fast to be a number, or settle() would turn it into going up. */
  fall(gravity: number, terminal = T.TERMINAL): void {
    if (this.vel.y > 0 && this.pos.y > T.THICK_SKY) this.vel.y *= T.THICK_SKY_DRAG;
    const limit = Math.min(T.OVERFLOW, terminal + Math.max(0, this.heightAboveFloor - 3000) * 0.03);
    const pull = this.vel.y <= 0 ? gravity * (1 + Math.max(0, this.heightAboveFloor - T.HIGH_UP) / 2500) : gravity;
    this.vel.y = Math.max(Math.min(this.vel.y, -limit), this.vel.y - pull);
  }

  /** How much faster those go down who are not falling, but swimming in the air, riding a crate or sliding down a wall: nothing at all, until they are absurdly high. */
  get haste(): number { return Math.min(T.OVERFLOW / 2, Math.max(0, this.heightAboveFloor - T.HIGH_UP) * 0.03); }

  private hitWallInAir(out: StepOutcome, before: { x: number; z: number }): void {
    const w = this.strongest(out), s = Math.hypot(before.x, before.z), tall = w.height >= TALL;
    if (this.wall && this.now - this.wall.last <= 3 && this.wall.nx * w.nx + this.wall.nz * w.nz > 0.9) {
      this.wall.last = this.now;
      this.wall.tall ||= tall;
    } else this.wall = { nx: w.nx, nz: w.nz, began: this.now, last: this.now, vx: before.x, vz: before.z, tall, slick: SLICK.has(w.surface) };
    if (s < 0.01 || this.backwards) return; // negative speed does not believe in walls
    const into = -(before.x * w.nx + before.z * w.nz) / s;
    if (into <= 0) return;
    if (tall && into > 0.7 && s > 16) {
      if (ACTIONS[this.action].bonks) { this.bonk(w.nx, w.nz); return; }
      if (s > T.RAGDOLL_SPEED && ACTIONS[this.action].kicks) {
        // Flat against the wall for a moment: kick now, or go limp.
        this.setForward(0);
        this.vel.y = 0;
        this.yaw = yawOf(-w.nx, -w.nz);
        this.setAction('wallSlide', 1);
        return;
      }
    }
    const vx = before.x + w.nx * into * s, vz = before.z + w.nz * into * s, left = Math.hypot(vx, vz);
    // A glancing touch turns the speed along the wall instead of eating it.
    const keep = into < 0.7 && left > 0 ? (s * (1 - 0.2 * into)) / left : 1;
    this.vel.x = vx * keep; this.vel.z = vz * keep;
    const arriving = this.wall.began === this.now && into > 0.5;
    if (tall && !this.wall.slick && ACTIONS[this.action].kicks && this.vel.y <= 0 && this.heldId === null && this.heightAboveFloor > 60
      && (arriving || this.stickAlong(w.nx, w.nz) < -0.3)) {
      this.yaw = yawOf(-w.nx, -w.nz);
      this.setAction('wallSlide');
    }
  }

  // ------------------------------------------------------------ landing
  /** Came down on `floor`. `impact` is the downward speed. */
  land(impact: number): void {
    const f = this.floor;
    impact = Math.max(0, impact);
    if (this.touchFloor(impact)) return;
    if (this.action === 'groundPound') this.brake();
    if (this.isSurf(f)) {
      if (this.action !== 'surf') this.setAction('surf', this.backwards && this.speed > T.AIR_FAST ? 1 : 0);
      return;
    }
    this.grounded = true;
    this.pos.y = f.y;
    this.vel.y = 0;
    this.forgetKicks();
    this.kicked = false;
    this.wall = null;
    this.ghostGround = 0;
    this.swimming = false;
    this.climb = 0;
    this.emit({ type: 'land', impact, surface: f.surface });
    if (!this.canStand(f)) { this.unpark(); this.setAction('slide'); return; }
    const def = ACTIONS[this.action];
    if (def.land) { def.land(this, impact); return; }
    // Small backwards drift is only a drift: turn round. Real negative speed survives.
    const backwards = this.backwards && (this.action === 'longJump' || this.action === 'backflip' || this.speed > T.AIR_FAST);
    this.chain = this.action === 'jump' || this.prevAction === 'jump' && this.action === 'freefall' ? 1 : this.action === 'doubleJump' ? 2 : 0;
    this.alignBody(backwards);
    this.landSpeed = this.forwardVel;
    this.sinceLanding = 0;
    if (this.input.crouch && this.heldId === null) this.setAction(this.speed > 6 || this.action === 'longJump' ? 'crouchSlide' : 'crouch', this.action === 'longJump' ? 1 : 0);
    else if (this.stick > 0) this.setAction('walk');
    else this.setAction('land', impact > 60 ? 1 : 0);
  }

  // ------------------------------------------------------------ taking off
  /** Leave the ground (or whatever it is) with a jump. Height grows with speed above `from`. */
  launch(action: Action, up: number, from: number): void {
    let vy = up + T.speedToHeight(Math.max(0, this.speed - from));
    if (this.grounded && this.floor.surface === 'sticky') vy *= 0.5;
    if (this.poundStored > 0) {
      vy += this.poundStored * 2;
      this.glitch('poundStorage', this.poundStored / T.POUND_LEAST * 2);
      this.poundStored = 0;
    }
    if (this.grounded) {
      this.vel.x += this.ride.x; this.vel.z += this.ride.z;
      // A backwards long jump leaves the lift's speed behind, so the lift catches up with it: that is what makes a blj on one.
      if (action !== 'longJump' || this.forwardVel >= 0) vy += Math.max(0, this.ride.y);
    }
    this.vel.y = vy;
    this.grounded = false;
    this.coyote = 0;
    this.ghostGround = 0;
    this.wall = null;
    this.use('jump');
    this.setAction(action);
    this.emit({ type: 'jump', action, speed: this.speed });
  }

  /** Solid ground, a trampoline, a ledge, water: from here on any wall is as good as new, and the game has had its rest. */
  forgetKicks(): void { this.kicks = 0; this.kickedOff = null; this.pauses = 0; this.lifted = 0; }

  // A ground pound puts the speed aside. Coming out of it in mid-air brings it back.
  park(): void {
    this.parked = { x: this.vel.x, z: this.vel.z };
    this.vel.x = this.vel.z = 0;
  }
  unpark(): void {
    if (!this.parked) return;
    this.vel.x = this.parked.x; this.vel.z = this.parked.z;
    this.parked = null;
  }
  /** The emergency brake, and the only one there is: a ground pound that comes down, on anything but a trampoline, throws it all away. */
  private brake(): void { this.parked = null; this.poundStored = 0; }

  // ------------------------------------------------------------ being hurt, held and thrown
  /** Hit something head first. */
  bonk(nx: number, nz: number): void {
    const s = this.speed;
    this.emit({ type: 'bonk', speed: s, pos: { ...this.pos } });
    if (this.heldId !== null) this.host.hands.throwHeld(true);
    if (s > T.RAGDOLL_SPEED) {
      const into = this.vel.x * nx + this.vel.z * nz;
      this.vel.x -= 2 * into * nx; this.vel.z -= 2 * into * nz;
      this.goLimp(s, Math.min(0.45, 60 / s));
      this.vel.y = 24 + Math.min(40, s * 0.1);
      return;
    }
    this.yaw = yawOf(-nx, -nz);
    this.setForward(-16);
    this.vel.y = this.grounded ? 16 : Math.max(10, this.vel.y);
    this.grounded = false;
    this.setAction('bonk');
  }
  /** Become a ragdoll that remembers it was once going at `speed`. */
  goLimp(speed: number, keep: number): void {
    if (this.heldId !== null) this.host.hands.throwHeld(true);
    this.ragdollSpeed = speed;
    this.vel.x *= keep; this.vel.z *= keep;
    this.grounded = false;
    this.sinceBounce = Infinity;
    this.setAction('ragdoll');
  }
  /** Something else moves the player from now on. Their speed is not lost: it grows. */
  holdBy(id: number, how: 'swallowed' | 'grabbed', credit: number): void {
    this.unpark();
    if (this.heldId !== null) this.host.hands.setDown();
    this.hold = { speed: credit, ticks: 0, presses: 0 };
    this.holderId = id;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.forwardVel = 0;
    this.grounded = false;
    this.swimming = false;
    this.ledge = null;
    this.setAction(how);
  }
  /** Let go: `power` plus everything that was remembered, along a direction. No more than a number can hold: this comes after settle(), so nothing else would stop it. */
  release(x: number, y: number, z: number, power: number): void {
    if (!this.hold) throw new Error('release() of a player that nothing is holding');
    const total = Math.min(power + this.hold.speed, T.OVERFLOW), l = Math.hypot(x, y, z);
    if (l === 0) throw new Error('release() needs a direction');
    this.hold = null;
    this.holderId = null;
    this.vel.x = (x / l) * total; this.vel.y = (y / l) * total; this.vel.z = (z / l) * total;
    if (this.speed > 1) this.yaw = yawOf(this.vel.x, this.vel.z);
    this.forwardVel = this.speed;
    this.setAction('freefall', 2);
  }
  /** Knocked away. Limp ones can be cancelled like any ragdoll. */
  knock(x: number, y: number, z: number, limp: boolean): void {
    if (this.holderId !== null) return; // whoever has hold of the player keeps them
    this.unpark();
    this.ledge = null;
    const s = Math.max(this.speed, Math.hypot(x, z));
    this.vel.x = x; this.vel.y = y; this.vel.z = z;
    if (limp) this.goLimp(s, 1);
    else { this.grounded = false; if (Math.hypot(x, z) > 1) this.yaw = yawOf(-x, -z); this.setAction('bonk'); }
  }

  /** A star! Dance about it at the first quiet moment, if there is one soon: any input at all, and momentum goes first. */
  celebrate(): void { this.danceUntil = this.now + 45; }
  private maybeDance(): void {
    const { jump, crouch, attack } = this.input;
    if (this.now > this.danceUntil || !this.grounded || this.stick > 0 || jump || crouch || attack || this.heldId !== null || !ACTIONS[this.action].dances) return;
    this.danceUntil = 0;
    this.setAction('starDance');
  }

  // ------------------------------------------------------------ the strange ones
  /** Two walls less than about 100 degrees apart, and someone pushing into both. */
  private checkCorner(out: StepOutcome): void {
    // Leaning is enough: what counts is where the stick would take the body, not how fast it still moves.
    const leaning = this.stick > 0.3 && (out.walls.length > 0 || this.cornerTicks > 0)
      ? this.host.world.resolveWalls(this.pos.x + Math.sin(this.stickYaw) * 9, this.pos.y, this.pos.z + Math.cos(this.stickYaw) * 9, LEAN).contacts : [];
    const pushed = leaning.filter(w => this.stickAlong(w.nx, w.nz) < -0.15);
    let corner: [typeof pushed[number], typeof pushed[number]] | null = null;
    for (const a of pushed) for (const b of pushed) if (a !== b && a.nx * b.nx + a.nz * b.nz < 0.2) corner = [a, b];
    if (!corner) {
      this.cornerTicks = Math.max(0, this.cornerTicks - 2);
      if (this.cornerTicks === 0) this.cornerPower = 0;
      return;
    }
    const boost = Math.hypot(this.vel.x, this.vel.z) / 40;
    this.cornerTicks += 1 + boost;
    this.cornerPower += 1 + boost * 2 + (this.input.jumpPressed || this.input.attackPressed || this.input.crouchPressed ? 7 : 0);
    // Each wall pushes into the other, and the body cannot decide.
    const shake = Math.min(1, this.cornerTicks / T.CORNER_TICKS) * 5, side = this.now % 2 === 0 ? 1 : -1;
    this.pos.x += (corner[0].nx - corner[1].nx) * shake * side + corner[0].nx + corner[1].nx;
    this.pos.z += (corner[0].nz - corner[1].nz) * shake * side + corner[0].nz + corner[1].nz;
    this.yaw += side * shake * 0.05;
    if (this.cornerTicks < T.CORNER_TICKS) return;
    const power = 60 + this.cornerPower;
    const roof = this.host.world.ceilingAbove(this.pos.x, this.pos.y + 80, this.pos.z);
    const x = corner[0].nx + corner[1].nx, z = corner[0].nz + corner[1].nz, l = Math.max(0.01, Math.hypot(x, z));
    const up = !roof || roof.y - this.pos.y > HEIGHT + 60;
    this.cornerTicks = 0;
    this.cornerPower = 0;
    this.pendingPop = up ? { x: (x / l) * 6, y: power, z: (z / l) * 6 } : { x: (x / l) * power, y: 12, z: (z / l) * power };
    this.glitch('cornerPop', power / 60);
  }

  /** End of the tick: whatever was decided in the middle of a move, and numbers that no longer fit. */
  private settle(): void {
    if (this.pendingPop) {
      this.unpark();
      Object.assign(this.vel, this.pendingPop);
      this.pendingPop = null;
      this.grounded = false;
      this.setAction('freefall', 3);
    }
    let broke = 0;
    for (const axis of ['x', 'y', 'z'] as const) {
      const v = this.vel[axis];
      if (Math.abs(v) <= T.OVERFLOW) continue;
      broke = Math.max(broke, Math.abs(v));
      this.vel[axis] = v - 2 * T.OVERFLOW * Math.round(v / (2 * T.OVERFLOW));
    }
    if (broke > 0) {
      this.glitch('overflow', broke / T.OVERFLOW * 20);
      this.alignBody(false);
    }
    if (!this.grounded) this.forwardVel = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw);
    this.yaw = wrapAngle(this.yaw);
  }

  private checkUniverse(): void {
    const x = indexPU(this.pos.x), z = indexPU(this.pos.z);
    if (x === this.universe.x && z === this.universe.z) return;
    this.universe = { x, z };
    this.emit({ type: 'universe', x, z });
    if (this.action !== 'respawn') this.glitch('parallel', 2 + Math.log2(1 + Math.hypot(x, z))); // being fetched home is no glitch
  }

  private checkWater(): void {
    if (this.swimming || this.holderId !== null || this.noclip > 0) return;
    const w = this.host.world.waterAt(this.pos.x, this.pos.y, this.pos.z);
    if (!w || this.pos.y + 90 >= w.surfaceY) return;
    this.emit({ type: 'splash', speed: Math.hypot(this.speed, this.vel.y), pos: { x: this.pos.x, y: w.surfaceY, z: this.pos.z }, entering: true });
    if (this.heldId !== null) this.host.hands.setDown();
    if (this.action === 'groundPound') this.brake();
    if (!this.flipSign() && this.speed > 4) this.yaw = yawOf(this.vel.x, this.vel.z);
    this.setForward(this.speed);
    this.vel.y = Math.max(-30, this.vel.y * 0.4);
    this.swimming = true;
    this.grounded = false;
    this.ledge = null;
    this.forgetKicks();
    this.setAction('swimIdle');
  }

  /** Ticks since the body was last moved by more than 30. */
  get stayed(): number { return this.now - this.stayedSince; }
  private noteMoving(): void {
    const { pos, stayAt } = this;
    if (Math.hypot(pos.x - stayAt.x, pos.y - stayAt.y, pos.z - stayAt.z) <= 30) return;
    Object.assign(stayAt, pos);
    this.stayedSince = this.now;
  }

  /**
   * Trying without getting anywhere, with nowhere to go: thrown out. After four seconds if there is no way up either; after eight if there is, because
   * jumping has only led back down.
   */
  private checkStuck(): void {
    const trying = this.stick > 0.5 || this.now - Math.max(this.pressedAt.jump, this.pressedAt.crouch, this.pressedAt.attack) < 30;
    const moved = Math.hypot(this.pos.x - this.stuckAt.x, this.pos.z - this.stuckAt.z) > 60 || Math.abs(this.pos.y - this.stuckAt.y) > 400;
    if (moved || this.holderId !== null || this.ledge) {
      Object.assign(this.stuckAt, this.pos);
      this.stuckTicks = 0;
    }
    if (!trying) return;
    this.stuckTicks++;
    if (this.stuckTicks === 120 ? !this.trapped(false) : this.stuckTicks < 240 || !this.grounded || !this.trapped(true)) return;
    this.stuckTicks = 0;
    this.noclip = 24;
    const a = this.host.rng.range(-Math.PI, Math.PI);
    this.ledge = null;
    this.vel.x = Math.sin(a) * 30; this.vel.y = 95; this.vel.z = Math.cos(a) * 30;
    this.emit({ type: 'bonk', speed: 95, pos: { ...this.pos } });
    this.goLimp(95, 1);
  }
  /** Is there a wall in every direction, and a ceiling too, unless `jumped` in vain already? */
  private trapped(jumped: boolean): boolean {
    const free = (vx: number, vy: number, vz: number): boolean => {
      const p = { ...this.pos };
      for (let i = 0; i < 3; i++) moveBody(this.host.world, p, vx, vy, vz, false, () => true);
      return Math.hypot(p.x - this.pos.x, p.y - this.pos.y, p.z - this.pos.z) > 60;
    };
    if (!jumped && free(0, 50, 0)) return false;
    for (let i = 0; i < 8; i++) if (free(Math.sin(i * Math.PI / 4) * 40, 0, Math.cos(i * Math.PI / 4) * 40)) return false;
    return true;
  }
  /** One tick of flying through everything. Ends when there is room again. */
  ghostMove(): void {
    this.pos.x += this.vel.x; this.pos.y += this.vel.y; this.pos.z += this.vel.z;
    this.vel.y = Math.max(this.vel.y - 1, 20);
    if (--this.noclip === 0 && this.host.world.inside(this.pos.x, this.pos.y + REACH, this.pos.z)) this.noclip = 1;
  }

  // ------------------------------------------------------------ being put somewhere
  /** Drop every state and appear somewhere. */
  place(pos: Vec3, yaw: number): void {
    if (this.heldId !== null) this.host.hands.setDown();
    Object.assign(this.pos, pos);
    Object.assign(this.prevPos, pos);
    Object.assign(this.stuckAt, pos);
    Object.assign(this.stayAt, pos);
    this.stayedSince = this.now;
    this.yaw = this.prevYaw = yaw;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.forwardVel = 0;
    this.hold = null; this.holderId = null; this.ledge = null; this.parked = null; this.wall = null; this.pendingPop = null;
    this.poundStored = 0; this.noclip = 0; this.stuckTicks = 0; this.coyote = 0; this.ghostGround = 0; this.chain = 0; this.forgetKicks();
    this.landSpeed = 0; this.sinceLanding = Infinity; this.strafe = 0; this.ledgeRest = 0;
    this.cornerTicks = 0; this.cornerPower = 0; this.climb = 0; this.lavaBounces = 0;
    this.swimming = false; this.kicked = false;
    this.floor = this.floorAt();
    this.grounded = this.heightAboveFloor < 5;
    if (this.grounded) this.pos.y = this.prevPos.y = this.floor.y;
    this.setAction(this.grounded ? 'idle' : 'freefall');
  }

  /** Turn towards the stick, quick at first and settling smoothly. Returns how far is left. */
  turnToStick(maxStep: number): number {
    const left = turnTo(this.yaw, this.stickYaw);
    this.yaw += clamp(left, -Math.min(maxStep, Math.max(0.07, Math.abs(left) * 0.45)), Math.min(maxStep, Math.max(0.07, Math.abs(left) * 0.45)));
    return turnTo(this.yaw, this.stickYaw);
  }
}
