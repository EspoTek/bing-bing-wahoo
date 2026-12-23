/** Stars: collected by coming near, stolen and dropped by thieves. Some exist in one parallel universe only. */
import { indexPU, type EntitySpawn, type Vec3 } from '../../contracts.ts';
import { Entity, playerPassed, type EntityCtx } from './common.ts';

const COLLECT = 120;
/** A dropped star cannot be caught before it has been seen to fly. */
const DROP_GRACE = 12;

type StarSpawn = Extract<EntitySpawn, { kind: 'star' }>;

/**
 * state: 'idle' | 'stolen' (a thief moves it) | 'dropped' (flying) | 'collected'.
 * data: index; elsewhere = 1 and ux, uz for a star that is in one parallel universe only; by = id of the thief.
 */
export class Star extends Entity {
  readonly kind = 'star';
  readonly starId: string;
  readonly index: number;
  private readonly universe: { x: number; z: number } | null;
  private readonly onCollect: (star: Star) => void;
  private readonly vel: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(id: number, spawn: StarSpawn, index: number, collected: boolean, onCollect: (star: Star) => void) {
    super(id, 'star', spawn.pos, 0);
    this.starId = spawn.id;
    this.index = index;
    this.universe = spawn.universe && (spawn.universe.x !== 0 || spawn.universe.z !== 0) ? spawn.universe : null;
    this.onCollect = onCollect;
    this.data.index = index;
    if (this.universe) { this.data.elsewhere = 1; this.data.ux = this.universe.x; this.data.uz = this.universe.z; }
    if (collected) { this.setState('collected'); this.active = false; }
  }

  /** A thief has it: it can no longer be collected, and goes where `carry` puts it. */
  steal(by: number): void { this.data.by = by; this.setState('stolen'); }
  carry(pos: Vec3): void { Object.assign(this.pos, pos); }
  /** Thrown away. It comes to rest over the floor and can be collected again. */
  drop(velocity: Vec3): void { delete this.data.by; Object.assign(this.vel, velocity); this.setState('dropped'); }

  update(ctx: EntityCtx): void {
    if (this.state === 'collected') return;
    const { pos } = ctx.player;
    if (this.universe) this.active = indexPU(pos.x) === this.universe.x && indexPU(pos.z) === this.universe.z;
    this.yaw += 0.07;
    if (this.state === 'stolen') return;
    if (this.state === 'dropped') {
      this.fly(ctx);
      if (this.stateTicks < DROP_GRACE) return;
    }
    if (!playerPassed(ctx.player, this.pos, COLLECT, this.universe)) return;
    this.setState('collected');
    this.active = false;
    this.onCollect(this);
  }

  private fly(ctx: EntityCtx): void {
    const { vel, pos } = this;
    const hit = ctx.world.resolveWalls(pos.x + vel.x, pos.y - 60, pos.z + vel.z, [[30, 50]]);
    pos.x = hit.x; pos.z = hit.z;
    pos.y += vel.y;
    vel.y = Math.max(-40, vel.y - 2.5);
    const floor = ctx.world.floorBelow(pos.x, pos.y, pos.z);
    const rest = floor ? floor.y + 130 : pos.y;
    if (pos.y > rest) return;
    pos.y = rest;
    if (vel.y < -12) { vel.y *= -0.5; vel.x *= 0.6; vel.z *= 0.6; } else this.setState('idle');
  }
}
