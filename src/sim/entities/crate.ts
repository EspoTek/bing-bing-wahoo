/**
 * Crates: solid boxes to stand on, carry, throw and stack. And the two bugs that come with them:
 *
 * propFly     a crate in the hands is still a floor. Put it under your own feet (crouch in the air while carrying, or grab the one you
 *             stand on) and the two of you lift each other for as long as attack is held.
 * cloneCrate  throwing within a few ticks of grabbing, or losing it in a bonk: the throw removes a crate that the grab has not
 *             finished taking, so it is in both places.
 *
 * state: 'idle' | 'held' | 'ridden' (under its carrier's feet) | 'thrown' | 'broken'. data: size; clone = 1 for a copy; tired, 0..1: about to stop lifting.
 */
import { MAX_CLONES, wrapPU, type CollisionTri, type Vec3 } from '../../contracts.ts';
import { approach, turnTo, yawOf } from '../../math.ts';
import { Body, type CollisionWorld, type WallProbe } from '../collision.ts';
import type { Hands, Player } from '../player.ts';
import { airSteer, tposeCombo } from '../actions/air.ts';
import type { ActionDef } from '../actions/index.ts';
import * as T from '../tuning.ts';
import { Entity, inLevel, nearestCopy, type EntityCtx } from './common.ts';

/** Length of an edge. `pos` is the middle of the bottom. */
const CRATE = 110;
const HALF = CRATE / 2;
const BREAK_SPEED = 90;
const BROKEN_TICKS = 240;
/** Left lying about this long, with nobody near, it goes home. */
const STRAY_TICKS = 1800;
const CLONE_WINDOW = 7;
/** From the middle of the player to the middle of a crate that can be picked up. */
const ARM = 175;
const THROW = 42;
const LIFT = 15;
const PROBES: readonly WallProbe[] = [[20, HALF], [90, HALF]];

function boxTris(): CollisionTri[] {
  const v = (x: number, y: number, z: number): Vec3 => ({ x: x * HALF, y: y * CRATE, z: z * HALF });
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): CollisionTri[] => [{ a, b, c, surface: 'default' }, { a, b: c, c: d, surface: 'default' }];
  return [
    ...quad(v(-1, 1, -1), v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1)),
    ...quad(v(-1, 0, -1), v(1, 0, -1), v(1, 0, 1), v(-1, 0, 1)),
    ...quad(v(-1, 0, 1), v(1, 0, 1), v(1, 1, 1), v(-1, 1, 1)),
    ...quad(v(1, 0, -1), v(-1, 0, -1), v(-1, 1, -1), v(1, 1, -1)),
    ...quad(v(1, 0, 1), v(1, 0, -1), v(1, 1, -1), v(1, 1, 1)),
    ...quad(v(-1, 0, -1), v(-1, 0, 1), v(-1, 1, 1), v(-1, 1, -1)),
  ];
}

export class Crate extends Entity {
  readonly kind = 'crate';
  readonly body: Body;
  readonly vel: Vec3 = { x: 0, y: 0, z: 0 };
  readonly home: Vec3;
  private readonly homeYaw: number;
  /** Null for the ones the level put there; otherwise when it was made. */
  clonedAt: number | null = null;
  /** Lying still on the ground. (On another body it stays awake: that may move.) */
  asleep = false;
  constructor(id: number, pos: Vec3, yaw: number, variant: string) {
    super(id, variant, pos, yaw);
    this.home = { ...pos };
    this.homeYaw = yaw;
    this.body = new Body(id, boxTris());
    this.data.size = CRATE;
    this.data.tired = 0;
    this.syncBody();
    this.body.settle();
  }
  syncBody(): void { this.body.moveTo(this.pos.x, this.pos.y, this.pos.z, this.yaw); }
  put(pos: Vec3, vx: number, vy: number, vz: number): void {
    Object.assign(this.pos, inLevel(pos));
    this.vel.x = vx; this.vel.y = vy; this.vel.z = vz;
    this.body.solid = true;
    this.asleep = false;
    this.syncBody();
    this.body.settle();
  }
  break(ctx: Pick<EntityCtx, 'emit'>): void {
    ctx.emit({ type: 'crateBreak', pos: { ...this.pos } });
    this.active = false;
    this.body.solid = false;
    this.setState('broken');
  }
  private goHome(): void {
    this.jumpTo(this.home);
    this.yaw = this.prevYaw = this.homeYaw;
    this.active = true;
    this.put(this.home, 0, 0, 0);
    this.setState('idle');
  }

  override remember(): void { super.remember(); this.body.settle(); }

  update(ctx: EntityCtx): void {
    if (ctx.player.heldId === this.id) return; // CrateHands moves it
    if (this.state === 'broken') {
      if (this.clonedAt === null && this.stateTicks > BROKEN_TICKS && ctx.toPlayer(this.home).distance > 250) this.goHome();
      return;
    }
    const { player } = ctx;
    if (player.action === 'poundLand' && player.actionTicks === 0 && player.floor.body === this.body) { this.break(ctx); return; }
    if (this.clonedAt === null && this.stateTicks > STRAY_TICKS && Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > 200) {
      if (ctx.toPlayer(this.pos).distance > 3000 && ctx.toPlayer(this.home).distance > 1500) { this.goHome(); return; }
      this.stateTicks = 0;
    }
    if (!this.asleep) this.fly(ctx);
  }

  private fly(ctx: EntityCtx): void {
    const { world } = ctx, { pos, vel, body } = this;
    const under = world.floorBelow(pos.x, pos.y + 30, pos.z, body);
    if (under?.body && pos.y - under.y < 2) {
      const { dx, dy, dz, turn } = under.body.carry(pos.x, pos.z);
      pos.x += dx; pos.y += dy; pos.z += dz;
      this.yaw += turn;
    }
    let hitWall = 0, landed = false;
    for (let q = 0; q < 4 && !landed; q++) {
      const y0 = pos.y;
      const wall = world.resolveWalls(pos.x + vel.x / 4, y0 + vel.y / 4, pos.z + vel.z / 4, PROBES, body);
      for (const c of wall.contacts) {
        const into = vel.x * c.nx + vel.z * c.nz;
        if (into >= 0) continue;
        hitWall = Math.max(hitWall, -into);
        vel.x -= 1.4 * into * c.nx; vel.z -= 1.4 * into * c.nz;
      }
      const y = y0 + vel.y / 4, floor = world.floorBelow(wall.x, Math.max(y0, y) + 30, wall.z, body);
      if (!floor) { vel.x = -vel.x * 0.3; vel.z = -vel.z * 0.3; pos.y = y; continue; } // nothing there to be over
      pos.x = wrapPU(wall.x); pos.z = wrapPU(wall.z);
      pos.y = Math.max(y, floor.y);
      if (y > floor.y) continue;
      landed = true;
      if (floor.surface === 'lava' || floor.surface === 'void') { this.break(ctx); return; }
      if (-vel.y > BREAK_SPEED) { this.break(ctx); return; }
      vel.y = floor.surface === 'bounce' ? Math.max(40, -vel.y) : vel.y < -14 ? -vel.y * 0.25 : 0;
      vel.x *= 0.72; vel.z *= 0.72;
      if (floor.ny < T.SLIP_NY[floor.surface]) { vel.x += floor.nx * 6; vel.z += floor.nz * 6; }
      else if (Math.hypot(vel.x, vel.z) < 1 && vel.y === 0) {
        vel.x = vel.z = 0;
        this.asleep = floor.body === null;
      }
    }
    if (hitWall > BREAK_SPEED) { this.break(ctx); return; }
    if (pos.y < ctx.level.killY) { this.break(ctx); return; }
    if (landed) { if (this.state !== 'idle') this.setState('idle'); } else vel.y = Math.max(-T.TERMINAL, vel.y - T.GRAVITY);
    this.syncBody();
  }
}

export class CrateHands implements Hands {
  readonly crates: Crate[] = [];
  private readonly host: { player: Player; world: CollisionWorld; emit: EntityCtx['emit']; tick: number; addCrate(pos: Vec3, yaw: number, variant: string): Crate };
  private grabbedAt = -Infinity;
  private grabbedFrom: Vec3 = { x: 0, y: 0, z: 0 };
  private lift = 0;
  constructor(host: CrateHands['host']) { this.host = host; }

  private get held(): Crate {
    const c = this.crates.find(c => c.id === this.host.player.heldId);
    if (!c) throw new Error(`The player holds entity ${this.host.player.heldId}, which is not a crate`);
    return c;
  }
  private wakeAll(): void { for (const c of this.crates) c.asleep = false; }

  /** `speed`: of somebody diving. They also get what they are about to run into. */
  grab(speed = 0): boolean {
    const { player } = this.host, fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    if (player.heldId !== null) return false;
    let best: Crate | null = null, nearest = Math.max(ARM, 100 + speed), under: Crate | null = null;
    for (const c of this.crates) {
      if (!c.active || !c.body.solid) continue;
      if (player.grounded && player.floor.body === c.body) under = c;
      const at = nearestCopy(c.pos, player.pos), dx = at.x - player.pos.x, dz = at.z - player.pos.z, dy = at.y - player.pos.y, d = Math.hypot(dx, dz);
      if (d >= nearest || dy < -105 || dy > 130 || Math.abs(turnTo(player.yaw, yawOf(dx, dz))) > 1.2 || (d >= ARM && Math.abs(dx * fz - dz * fx) > CRATE)) continue;
      nearest = d; best = c;
    }
    const crate = best ?? under;
    if (!crate) return false;
    this.grabbedAt = this.host.tick;
    this.grabbedFrom = { ...crate.pos };
    crate.body.solid = false;
    crate.setState('held');
    player.heldId = crate.id;
    this.host.emit({ type: 'grab', id: crate.id });
    this.wakeAll();
    if (crate === under) this.standOnHeld();
    return true;
  }

  throwHeld(bonked = false): void {
    const { player } = this.host, crate = this.held;
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), run = Math.max(0, player.vel.x * fx + player.vel.z * fz);
    const speed = (bonked ? -14 : THROW + run);
    this.letGo(crate);
    crate.put({ x: player.pos.x + fx * 30, y: player.pos.y + 90, z: player.pos.z + fz * 30 }, fx * speed, bonked ? 30 : 24, fz * speed);
    crate.jumpTo(crate.pos);
    crate.setState('thrown');
    this.host.emit({ type: 'throw', id: crate.id, speed });
    if (bonked || this.host.tick - this.grabbedAt <= player.lenient(CLONE_WINDOW)) this.clone(crate, bonked ? inLevel(player.pos) : this.grabbedFrom);
  }

  setDown(): void {
    const { player, world } = this.host, crate = this.held;
    this.letGo(crate);
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), { x, y, z } = player.pos;
    const wall = world.ray(x, y + 60, z, x + fx * 160, y + 60, z + fz * 160, { walls: true, frontOnly: true });
    const ahead = Math.min(108, wall ? wall.distance - HALF : Infinity);
    crate.put({ x: x + fx * ahead, y: y + 20, z: z + fz * ahead }, 0, 0, 0);
    crate.setState('idle');
  }

  standOnHeld(): void {
    const { player } = this.host;
    if (player.grounded) { player.grounded = false; player.vel.y = 0; } // it was the floor. Now it is luggage.
    else player.pos.y += 20;
    this.lift = Math.max(0, Math.min(player.vel.y, LIFT));
    player.setAction('crouch');
    player.riding = true;
    this.follow();
  }

  private letGo(crate: Crate): void {
    this.host.player.heldId = null;
    this.host.player.riding = false;
    crate.data.tired = 0;
    crate.jumpTo(crate.pos);
    this.wakeAll();
  }

  private clone(from: Crate, pos: Vec3): void {
    const { player } = this.host, clones = this.crates.filter(c => c.clonedAt !== null);
    let copy = clones.find(c => !c.active);
    if (!copy && clones.length >= MAX_CLONES) {
      copy = clones.reduce((a, b) => (b.clonedAt! < a.clonedAt! ? b : a));
      copy.break(this.host);
    }
    copy ??= this.host.addCrate(pos, from.yaw, from.variant);
    copy.data.clone = 1;
    copy.clonedAt = this.host.tick;
    copy.active = true;
    copy.jumpTo(pos);
    copy.put(pos, 0, 0, 0);
    copy.setState('idle');
    player.glitch('cloneCrate', 1 + this.crates.filter(c => c.clonedAt !== null && c.active).length / 4);
  }

  /** After the player has moved: the crate is where the hands (or the feet) are. */
  follow(): void {
    const { player } = this.host;
    if (player.heldId === null) return;
    const crate = this.held, fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), { x, y, z } = player.pos;
    const at = inLevel(player.riding ? { x, y: y - CRATE, z } : { x: x + fx * 62, y: y + 62, z: z + fz * 62 });
    // Crossing into another universe is a wrap, not a journey.
    if (Math.abs(at.x - crate.pos.x) > 16384 || Math.abs(at.z - crate.pos.z) > 16384) crate.jumpTo(at);
    Object.assign(crate.pos, at);
    crate.yaw = player.yaw;
    const state = player.riding ? 'ridden' : 'held';
    if (crate.state !== state) crate.setState(state);
    crate.syncBody();
  }

  /** What the player does while standing on the crate they are holding. */
  readonly riding: ActionDef = {
    decide: p => {
      if (tposeCombo(p)) return true;
      if (p.pressed('jump')) {
        // Off it, and back into the hands: ready to be stood on again, higher.
        p.launch('jump', T.JUMP_UP, 0);
        return true;
      }
      p.use('attack');
      if (p.pressed('crouch') && p.actionTicks > 4) {
        p.use('crouch');
        const crate = this.held, at = { x: p.pos.x, y: p.pos.y - CRATE - 1, z: p.pos.z };
        this.letGo(crate);
        crate.put(at, p.vel.x, -10, p.vel.z);
        crate.setState('thrown');
        p.setAction('freefall');
        return true;
      }
      return false;
    },
    move: p => {
      airSteer(p, 1.2);
      const tired = !p.host.unhinged && p.lifted >= T.LIFT_TICKS;
      if (p.input.attack) p.lifted++;
      this.held.data.tired = Math.max(0, Math.min(1, 1 - (T.LIFT_TICKS - p.lifted) / T.LIFT_TREMBLE));
      this.lift = p.input.attack ? approach(this.lift, tired ? -6 - p.haste : LIFT, 1.4) : Math.max(-45 - p.haste, this.lift - 2.4);
      p.vel.y = this.lift;
      p.airMove(0);
      if (!p.riding || p.action !== 'crouch') return;
      if (p.input.attack || p.actionTicks > 6) p.glitch('propFly', 1 + p.heightAboveFloor / 800);
      if (p.pos.y - CRATE > p.floorY || this.lift > 0) return;
      // The crate has landed, with someone on it.
      const crate = this.held;
      p.pos.y = p.floorY + CRATE;
      this.letGo(crate);
      crate.put({ x: p.pos.x, y: p.pos.y - CRATE, z: p.pos.z }, 0, 0, 0);
      crate.setState('idle');
      p.floor = p.floorAt();
      p.grounded = true;
      p.forgetKicks();
      p.alignBody(p.backwards);
      p.setAction('idle');
    },
  };
}
