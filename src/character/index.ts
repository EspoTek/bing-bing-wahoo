/** The hero, alive. See README.md. */
import { Vector3, type Object3D } from 'three';
import { SWALLOW_TICKS, TICK, UNIT, type Action, type FrameView, type SimEvent } from '../contracts.ts';
import { clamp, lerp, turnTo } from '../math.ts';
import { absurdity, Act, FOOTING } from './hero/act.ts';
import { ACTIONS, backwards, gale, windAt, windFace } from './hero/actions.ts';
import { Fidgeter } from './hero/fidgets.ts';
import { heroLook } from './hero/look.ts';
import { Reactions } from './hero/reactions.ts';
import { buildPuppet, type Footing, type Puppet } from './kit/index.ts';

/** Actions in which going backwards at speed takes over the whole body. */
const BACKWARDS: ReadonlySet<Action> = new Set<Action>(['walk', 'land', 'crouch', 'crouchSlide', 'slide', 'jump', 'doubleJump', 'longJump', 'freefall', 'steepJump', 'turnaround', 'brake', 'idle']);
/** Those in which a strong wind does; the number is how many seconds of the trick itself are to be seen first. */
const WINDY: Partial<Record<Action, number>> = { jump: 0.1, doubleJump: 0.1, tripleJump: 0.5, backflip: 0.62, sideflip: 0.5, longJump: 0.1, freefall: 0, steepJump: 0, wallKick: 0.35, jumpKick: 0.3 };
/** ...and those that the wind cannot touch. */
const CALM: ReadonlySet<Action> = new Set<Action>(['tpose', 'swallowed', 'grabbed', 'ragdoll', 'respawn', 'ledgeHang', 'ledgeClimb', 'wallSlide', 'bonk']);
/** From this much wind on nothing else is possible. */
const TOO_WINDY = 0.12;


export class PlayerCharacter {
  readonly object: Object3D;
  /** For the lab, NPCs that want his face, and anyone who needs a hand or a foot in world space: `puppet.partWorld('handR')`. */
  readonly puppet: Puppet;
  readonly reactions: Reactions;
  readonly fidgeter = new Fidgeter();
  private readonly act = new Act();
  private readonly footing: Footing = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, floorY: 0 };
  private action: Action | null = null;
  private ticks = -1;
  private backFor = 0;
  private fell = false;
  private wasPaused = false;

  constructor() {
    this.puppet = buildPuppet(heroLook, (stage, puppet, dt) => this.direct(stage, puppet, dt));
    this.object = this.puppet.object;
    this.reactions = new Reactions(this.puppet);
    this.act.p = this.puppet; this.act.s = this.puppet.stage;
  }

  /** Middle of his head in three.js space, as drawn (squash, stretch, ragdoll and all). Fills `out` if you pass one. */
  headWorld(out = new Vector3()): Vector3 { return this.puppet.headWorld(out); }

  onEvents(events: SimEvent[], frame: FrameView): void {
    this.sense(frame);
    for (const e of events) {
      if (e.type === 'jump' && e.action === 'longJump' && frame.sim.player.forwardVel < 0) this.act.again++;
      this.reactions.onEvent(e, this.act);
    }
  }

  update(frame: FrameView): void {
    const { player: v } = frame.sim, a = this.act, dt = frame.paused ? 0 : frame.dt;
    this.sense(frame);
    a.now += dt;
    if (v.action !== this.action || v.actionTicks < this.ticks) {
      // Having been dropped from the sky, he looks at whoever is responsible.
      if (v.action === 'idle' && this.action === 'getUp' && this.fell) this.fidgeter.begin('stare');
      this.fell = v.action === 'respawn' || (this.fell && v.action === 'getUp');
      this.action = v.action; a.first = true; a.dice = Math.random(); a.footingUntil = -1;
      this.puppet.cue();
    }
    this.ticks = v.actionTicks;
    // While the world stood still he has found something to stand on.
    if (this.wasPaused && !frame.paused && !v.grounded && !v.inWater && v.holderId === null) { a.footingUntil = a.now + FOOTING; this.puppet.cue(); }
    this.wasPaused = frame.paused;
    // Stride grows with speed, or his feet would be a blur at a walk.
    const metres = a.speed * UNIT * (dt / TICK);
    a.phase += metres / lerp(0.75, 2.3, clamp(a.speed / 32, 0, 1));
    if (a.speed < 40) a.slideStyle = a.dice;
    a.idleFor = v.action === 'idle' ? a.idleFor + dt : 0;
    if (v.action !== 'idle') this.fidgeter.stop();
    this.backFor = a.back && a.speed > 8 ? 0 : this.backFor + dt;
    if (this.backFor > 0.8) a.again = 0;

    const p = frame.playerPos, m = UNIT / TICK, f = this.footing;
    f.x = p.x; f.y = p.y; f.z = p.z; f.yaw = frame.playerYaw;
    f.vx = v.vel.x * m; f.vy = v.vel.y * m; f.vz = v.vel.z * m; f.floorY = v.floorY * UNIT;
    this.reactions.frame(dt, this.facing(), v);
    this.smear(a.pinned ? 0 : v.vel.x, a.pinned ? 0 : v.vel.y, a.pinned ? 0 : v.vel.z);
    this.puppet.update(frame.dt, f);
    // All the way inside somebody there is nothing of him to be seen; until then his legs are (src/npc has a pair of its own for that).
    this.object.visible = v.action !== 'swallowed' || v.actionTicks < SWALLOW_TICKS;
  }

  /** Some things are done for the camera: he slides round to it without moving his feet. */
  private facing(): number | null {
    const { action, yaw } = this.act.v, f = this.footing, cam = this.puppet.seenFrom;
    if (action !== 'idle' && action !== 'starDance') return null;
    return action === 'starDance' || this.fidgeter.showing ? Math.atan2(cam.x - f.x, cam.z - f.z) - yaw : 0;
  }

  /** Rubber: longer the way he is going, up to about twice his length. His face stays out of it (kit/puppet.ts). */
  private smear(x: number, y: number, z: number): void {
    const speed = Math.hypot(x, y, z), longer = 0.45 * Math.min(absurdity(speed), 2.4) + this.reactions.stretch;
    if (longer < 0.01 || speed < 1) { this.puppet.smear.set(0, 0, 0); return; }
    this.puppet.smear.set(x, y, z).multiplyScalar(longer / speed);
  }

  private sense(frame: FrameView): void {
    const v = frame.sim.player, a = this.act;
    a.v = v; a.frame = frame;
    a.speed = Math.abs(v.forwardVel); a.back = v.forwardVel < -4; a.vy = v.vel.y;
    a.pinned = a.speed > 100 && Math.hypot(v.pos.x - v.prevPos.x, v.pos.z - v.prevPos.z) < a.speed * 0.1;
    a.t = Math.max(v.actionTicks - 1 + frame.alpha, 0) * TICK;
    a.turning = turnTo(v.prevYaw, v.yaw) / TICK;
  }

  private direct(_stage: unknown, puppet: Puppet, dt: number): void {
    const a = this.act;
    a.dt = dt;
    puppet.lookAt = null;
    const wind = a.pinned || CALM.has(a.v.action) ? 0 : windAt(a.v.vel), after = WINDY[a.v.action];
    if (a.back && a.speed > 26 && BACKWARDS.has(a.v.action)) backwards(a);
    else if (wind > TOO_WINDY && after !== undefined && a.t >= after && a.v.heldId === null) gale(a, wind);
    else ACTIONS[a.v.action](a);
    if (a.v.action === 'idle' && !a.frame.paused) this.fidgeter.run(a);
    windFace(a, wind);
    this.reactions.overlay(a);
    // The world has stopped. He has noticed.
    if (a.frame.paused) { a.stare(); a.s.headTurn = 0.9; a.s.neckLimit = 170; puppet.face.express('seriousness'); }
    a.first = false;
  }
}
