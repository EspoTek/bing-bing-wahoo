/**
 * What all of the cast have in common: they look at people, they can be hit, they are flung across the map, and they come home as if
 * nothing had happened. One subclass per variant (npcGulper.ts ...), listed in cast.ts. States and data are those of docs/CAST.md.
 */
import type { EntitySpawn, NpcVariant, SimEvent, Vec3 } from '../../contracts.ts';
import { approachAngle, clamp, turnTo, wrapAngle, yawOf } from '../../math.ts';
import { Entity, playerPassed, type EntityCtx, type ToPlayer } from './common.ts';

export type NpcSpawn = Extract<EntitySpawn, { kind: 'npc' }>;
type What = Extract<SimEvent, { type: 'npc' }>['what'];

/** Somebody has been hit: how fast that was going, and which way. `kind`: a fist, a body thrown on purpose, or just very fast. */
export interface Blow { speed: number; yaw: number; kind: 'punch' | 'dive' | 'ram' }

/** Nobody weighs anything. */
const FLING = 95, FLING_UP = 64, FLING_MOST = 900;
const FLUNG_GRAVITY = 3;
/** Running into people faster than this counts as hitting them. */
const RAM = 60;
/** Ticks on a wall before sliding off it, ticks on the floor before going home, and the most that a flight may take. */
const SPLAT = 14, LIE = 42, LOST = 900;

export abstract class Npc extends Entity {
  readonly kind = 'npc';
  declare readonly variant: NpcVariant;
  readonly spawn: NpcSpawn;
  /** The state they live in: where they begin, and what they go back to. */
  protected readonly rest: string;
  /** False: blows go straight through. */
  protected readonly solid: boolean = true;
  /** How far past their skin a dive still counts. */
  protected readonly grasp: number = 62;

  private readonly fly: Vec3 = { x: 0, y: 0, z: 0 };
  /** Counting down on a wall, counting up on the floor. */
  private splat = 0;
  /** Ticks for which nothing touches them: whoever they have just hit is still on the way out through them. */
  private untouchable = 0;
  private lying = 0;
  private readonly trip = { x: 0, y: 0, z: 0, ticks: 0 };

  constructor(id: number, spawn: NpcSpawn, rest: string) {
    super(id, spawn.variant, spawn.pos, spawn.yaw);
    this.spawn = spawn;
    if (spawn.scale !== undefined) this.scale = spawn.scale;
    this.rest = this.state = rest;
    this.data.look = 0;
    this.data.lookPitch = 0;
  }

  /** One tick of being themselves. */
  protected abstract act(ctx: EntityCtx): void;
  /** Hit. False if it is not going to send them anywhere. */
  protected struck(_blow: Blow, _ctx: EntityCtx): boolean { return true; }
  /** Where they come back to, and which way round. */
  protected get home(): { pos: Vec3; yaw: number } { return this.spawn; }
  /** Back from being flung. */
  protected arrive(_ctx: EntityCtx): void { this.setState(this.rest); }

  update(ctx: EntityCtx): void {
    if (this.state === 'flung') { this.tumble(ctx); return; }
    if (this.untouchable > 0) this.untouchable--;
    const blow = this.solid && this.untouchable === 0 ? this.blow(ctx) : null;
    if (blow && this.struck(blow, ctx)) { this.fling(blow.speed, blow.yaw, ctx); return; }
    if (this.state === 'returning') this.comeHome(ctx); else this.act(ctx);
  }

  // ------------------------------------------------------------ for the subclasses
  protected say(what: What, ctx: EntityCtx): void { ctx.emit({ type: 'npc', id: this.id, variant: this.variant, what }); }
  /** The level must have given them somewhere to go. */
  protected path(least: number): readonly Vec3[] {
    const { path } = this.spawn;
    if (!path || path.length < least) throw new Error(`${this.variant} at (${this.spawn.pos.x}, ${this.spawn.pos.z}) needs a path of ${least} points or more`);
    return path;
  }
  /** Hit the player: limp, and not against the one who did it. */
  protected knock(velocity: Vec3, ctx: EntityCtx): void { this.untouchable = 25; ctx.knockPlayer(velocity, true); }
  /** Let go of the player, likewise. */
  protected release(dir: Vec3, power: number, ctx: EntityCtx): void { this.untouchable = 10; ctx.releasePlayer(this.id, dir, power); }
  /** Point the head: at the player, or (null) straight ahead, by at most `rate` radians per tick. */
  protected gaze(to: ToPlayer | null, rate = 0.12): void {
    const { data } = this, eyes = 145 * this.scale;
    const yaw = to ? turnTo(this.yaw, yawOf(to.dx, to.dz)) : 0, pitch = to ? Math.atan2(to.dy + 130 - eyes, Math.max(30, to.flat)) : 0;
    data.look = approachAngle(data.look!, yaw, rate);
    data.lookPitch = data.lookPitch! + clamp(pitch - data.lookPitch!, -rate, rate);
  }
  /** Turn the body, without the head coming along. */
  protected turn(to: number, rate: number): void {
    const before = this.yaw;
    this.yaw = approachAngle(before, to, rate);
    this.data.look = wrapAngle(this.data.look! - turnTo(before, this.yaw));
  }
  /** Down (or up a step) to the floor. */
  protected stand(ctx: EntityCtx): void {
    const { pos } = this, floor = ctx.world.floorBelow(pos.x, pos.y + 90, pos.z);
    if (!floor) throw new Error(`${this.variant} ${this.id} has no floor under it at (${pos.x}, ${pos.y}, ${pos.z})`);
    pos.y = floor.y;
  }

  // ------------------------------------------------------------ being hit
  private blow(ctx: EntityCtx): Blow | null {
    const { player } = ctx, { action, actionTicks, vel, speed } = player, { scale } = this;
    if (player.holderId !== null) return null;
    if ((action === 'punch' && actionTicks <= 5) || (action === 'jumpKick' && actionTicks <= 8)) {
      // A fist is an arm's length ahead.
      const { dx, dy, dz } = ctx.toPlayer(this.pos), x = dx + Math.sin(player.yaw) * 70, z = dz + Math.cos(player.yaw) * 70;
      if (Math.hypot(x, z) < 60 * scale + 62 && dy > -120 && dy < 170 * scale) return { kind: 'punch', speed: Math.max(speed, player.actionArg === 2 ? 45 : 20), yaw: player.yaw };
    }
    const diving = action === 'dive' || action === 'slideKick' || (action === 'bellySlide' && speed > 16);
    if (!diving && speed <= RAM) return null;
    if (!playerPassed(player, { x: this.pos.x, y: this.pos.y + 85 * scale, z: this.pos.z }, 50 * scale + this.grasp)) return null;
    return { kind: diving ? 'dive' : 'ram', speed, yaw: yawOf(vel.x, vel.z) };
  }

  /** Off they go. `speed` is how fast whatever hit them was. */
  fling(speed: number, yaw: number, ctx: EntityCtx): void {
    const wild = ctx.unhinged ? 2.5 : 1, flat = Math.min(FLING_MOST, (FLING + speed * 0.9) * ctx.rng.range(0.9, 1.25) * wild);
    this.fly.x = Math.sin(yaw) * flat; this.fly.z = Math.cos(yaw) * flat;
    this.fly.y = Math.min(200, (FLING_UP + speed * 0.15) * Math.sqrt(wild));
    this.pos.y += 20;
    this.data.spin = ctx.rng.range(0.3, 0.6) * (ctx.rng.next() < 0.5 ? -1 : 1);
    this.splat = this.lying = 0;
    this.say('hurt', ctx);
    this.setState('flung');
  }

  private tumble(ctx: EntityCtx): void {
    const { pos, fly, data } = this, { world } = ctx;
    if (this.lying > 0) { if (++this.lying > LIE) this.leave(); return; }
    if (this.stateTicks > LOST) { this.leave(); return; }
    if (this.splat > 0) {
      if (--this.splat === 0) data.spin = 0.2;
      return;
    }
    fly.y = Math.max(-90, fly.y - FLUNG_GRAVITY);
    const speed = Math.hypot(fly.x, fly.z), wall = speed > 1 ? world.ray(pos.x, pos.y + 60, pos.z, pos.x + fly.x, pos.y + 60 + fly.y, pos.z + fly.z, { walls: true, frontOnly: true }) : null;
    if (wall) {
      const l = Math.hypot(wall.nx, wall.nz), nx = wall.nx / l, nz = wall.nz / l, into = fly.x * nx + fly.z * nz;
      pos.x = wall.x + nx * 25; pos.z = wall.z + nz * 25; pos.y = wall.y - 60;
      // Flat on it for a moment. Then the rest of the fall.
      fly.x = (fly.x - 2 * into * nx) * 0.18; fly.z = (fly.z - 2 * into * nz) * 0.18;
      if (into < -40) { this.splat = SPLAT; data.spin = 0; fly.y = 0; this.say('hurt', ctx); } else fly.y *= 0.5;
      return;
    }
    const y0 = pos.y;
    pos.x += fly.x; pos.y += fly.y; pos.z += fly.z;
    this.bowl(speed, ctx);
    const floor = world.floorBelow(pos.x, Math.max(y0, pos.y) + 60 + speed, pos.z); // as far up as a hillside may have risen meanwhile
    if (!floor) { this.leave(); return; } // inside a mountain, or off the edge of everything: there is no coming down from there
    if (pos.y > floor.y) return;
    if (floor.surface === 'void') { this.leave(); return; }
    pos.y = floor.y;
    const steep = floor.ny < 0.6;
    fly.x = fly.x * 0.72 + (steep ? floor.nx * 20 : 0); fly.z = fly.z * 0.72 + (steep ? floor.nz * 20 : 0);
    fly.y = floor.surface === 'bounce' ? 70 : fly.y < -9 ? -fly.y * 0.52 : 0;
    data.spin = data.spin! * 0.75;
    if (fly.y === 0 && Math.hypot(fly.x, fly.z) < 7) { data.spin = 0; this.lying = 1; }
  }
  /** Somebody flying through somebody else. */
  private bowl(speed: number, ctx: EntityCtx): void {
    if (speed < 40) return;
    for (const e of ctx.entities) {
      if (!(e instanceof Npc) || e === this || !e.solid || e.state === 'flung' || Math.abs(e.pos.y - this.pos.y) > 170) continue;
      if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < 60 + speed * 0.6 && e.struck({ kind: 'ram', speed, yaw: yawOf(this.fly.x, this.fly.z) }, ctx)) e.fling(speed * 0.5, yawOf(this.fly.x, this.fly.z), ctx);
    }
  }

  // ------------------------------------------------------------ and coming home
  private leave(): void {
    const { pos, trip } = this, { home } = this;
    Object.assign(trip, pos);
    trip.ticks = clamp(Math.hypot(home.pos.x - pos.x, home.pos.z - pos.z) / 70, 30, 210);
    this.data.spin = 0; this.data.look = 0; this.data.lookPitch = 0;
    this.yaw = home.yaw;
    this.setState('returning');
  }
  private comeHome(ctx: EntityCtx): void {
    const { pos, trip } = this, to = this.home.pos, t = Math.min(1, this.stateTicks / trip.ticks), k = t * t * (3 - 2 * t);
    pos.x = trip.x + (to.x - trip.x) * k; pos.z = trip.z + (to.z - trip.z) * k;
    // Over the ground if it is roughly on the way; otherwise straight through whatever there is.
    const line = trip.y + (to.y - trip.y) * k, ground = t < 0.97 ? ctx.world.floorBelow(pos.x, line + 400, pos.z) : null;
    pos.y += clamp((ground && ground.y > line ? ground.y : line) - pos.y, -70, 70);
    if (t < 1 || Math.abs(pos.y - to.y) > 1) return;
    Object.assign(pos, to); // sums do not come out even
    this.yaw = this.home.yaw;
    this.arrive(ctx);
  }
}
