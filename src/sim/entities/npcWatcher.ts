/**
 * Stands. Turns nothing but the head. Never moves while anybody could see it; when the camera has been looking elsewhere for a while, is nearer.
 * After three times, is back where they were, and has always been there.
 */
import type { Vec3 } from '../../contracts.ts';
import { DEG, turnTo, yawOf } from '../../math.ts';
import { inLevel, type EntityCtx } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

/** How far behind the player the camera is, at most, and half of the widest picture it takes (with some to spare). */
const CAMERA = 700, HALF_VIEW = 66 * DEG;
const UNSEEN = 48, INTEREST = 3000;
/** How near to the player, by how often. */
const NEARER = [1700, 1250, 920] as const;
const ANGLES = [0, 0.35, -0.35, 0.8, -0.8].map(a => a + Math.PI);

export class Watcher extends Npc {
  private unseen = 0;
  /** Has moved, and nobody has noticed yet. */
  private surprise = false;
  constructor(id: number, spawn: NpcSpawn) { super(id, spawn, 'watch'); this.data.near = 0; }
  protected override arrive(ctx: EntityCtx): void { this.data.near = 0; super.arrive(ctx); }

  protected act(ctx: EntityCtx): void {
    const { data, pos } = this, to = ctx.toPlayer(pos);
    this.gaze(to.flat < 2500 ? to : null, 0.06);
    if (this.inView(-to.dx, -to.dz, ctx)) {
      if (this.surprise && to.flat < 2500) { this.surprise = false; this.say('notice', ctx); }
      this.unseen = 0;
      return;
    }
    if (++this.unseen < (ctx.unhinged ? UNSEEN / 6 : UNSEEN) || (data.near === 0 && to.flat > INTEREST)) return;
    this.unseen = 0;
    if (data.near! >= NEARER.length || to.flat > INTEREST * 1.5) {
      data.near = 0;
      this.move(this.spawn.pos, this.spawn.yaw);
      this.surprise = false;
      return;
    }
    const place = this.placeNear(ctx, Math.min(NEARER[data.near!]!, to.flat * 0.75));
    if (!place) return; // nowhere good. Later, perhaps.
    data.near!++;
    this.surprise = true;
    const { dx, dz } = ctx.toPlayer(place);
    this.move(place, yawOf(dx, dz));
  }

  private move(pos: Vec3, yaw: number): void {
    this.jumpTo(pos);
    this.yaw = this.prevYaw = yaw;
    this.data.look = this.data.lookPitch = 0;
    this.setState('watch');
  }
  /** Could something at (x, z) from the player be in the picture? */
  private inView(x: number, z: number, ctx: EntityCtx): boolean {
    const { camYaw } = ctx.player.input, cx = x + Math.sin(camYaw) * CAMERA, cz = z + Math.cos(camYaw) * CAMERA;
    return Math.hypot(cx, cz) < 150 || Math.abs(turnTo(camYaw, yawOf(cx, cz))) < HALF_VIEW;
  }
  /** Behind the camera, on the floor, in the open. */
  private placeNear(ctx: EntityCtx, distance: number): Vec3 | null {
    const { player, world } = ctx, { x: px, y: py, z: pz } = player.pos, eye = 140;
    if (!player.grounded) return null;
    for (const angle of ANGLES) {
      const a = player.input.camYaw + angle, dx = Math.sin(a) * distance, dz = Math.cos(a) * distance;
      if (this.inView(dx, dz, ctx)) continue;
      const floor = world.floorBelow(px + dx, py + 260, pz + dz);
      if (!floor || floor.ny < 0.8 || floor.y < py - 350 || floor.body || floor.surface === 'void' || floor.surface === 'lava') continue;
      if (world.resolveWalls(px + dx, floor.y, pz + dz, [[60, 70], [130, 70]]).contacts.length > 0 || world.waterAt(px + dx, floor.y + 20, pz + dz)) continue;
      if (world.ray(px, py + eye, pz, px + dx, floor.y + eye, pz + dz, { walls: true })) continue;
      return inLevel({ x: px + dx, y: floor.y, z: pz + dz });
    }
    return null;
  }
}
