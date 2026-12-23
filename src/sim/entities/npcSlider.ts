/**
 * Slides along a loop in one rigid pose. Whoever is in the way gets a good look at the face first, and is then removed: a limp knock at 66, which
 * is above what a ragdoll needs, so a jump on the bounce (ragdollCancel) makes a gift of it.
 */
import type { Vec3 } from '../../contracts.ts';
import { yawOf } from '../../math.ts';
import type { EntityCtx } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

const SPEED = 15, POSES = 6;
const SHOVE = 10, STARE = 5, SNAP = 6;
const TOUCH = 100, SHOVE_SPEED = 66, SHOVE_UP = 30, GENTLE = 22;
/** Ticks before the next one. */
const MERCY = 100;

export class Slider extends Npc {
  /** Next point of the path. */
  private next = 0;
  private sinceShove = MERCY;
  constructor(id: number, spawn: NpcSpawn) {
    super(id, spawn, 'slide');
    this.data.pose = 0;
    const [first] = this.path(2) as [Vec3];
    if (Math.hypot(first.x - spawn.pos.x, first.z - spawn.pos.z) < 50) this.next = 1; // already there
  }
  protected override get home(): { pos: Vec3; yaw: number } { return { pos: this.path(2)[this.next]!, yaw: this.yaw }; }

  private snap(ctx: EntityCtx): void {
    this.yaw += [Math.PI / 2, -Math.PI / 2, Math.PI][ctx.rng.int(0, 2)]!;
    this.data.pose = (this.data.pose! + ctx.rng.int(1, POSES - 1)) % POSES;
    this.setState('snap');
  }

  /** That way, unless it goes over an edge or into the water: then towards the middle of the loop, and not very hard. Nobody should have to climb the mountain twice. */
  private wayOut(yaw: number, ctx: EntityCtx): { yaw: number; gently: boolean } {
    const { pos } = this, { world } = ctx, x = Math.sin(yaw), z = Math.cos(yaw);
    for (const d of [400, 700, 1000, 1400, 1900, 2600]) {
      const floor = world.floorBelow(pos.x + x * d, pos.y + 200, pos.z + z * d);
      if (floor && floor.y > pos.y - 250 && floor.surface !== 'void' && !world.waterAt(pos.x + x * d, floor.y + 20, pos.z + z * d)) continue;
      const path = this.path(2), mx = path.reduce((s, p) => s + p.x, 0) / path.length, mz = path.reduce((s, p) => s + p.z, 0) / path.length;
      return { yaw: yawOf(mx - pos.x, mz - pos.z), gently: true };
    }
    return { yaw, gently: false };
  }

  protected act(ctx: EntityCtx): void {
    const to = ctx.toPlayer(this.pos), { player } = ctx, wild = ctx.unhinged ? 4 : 1, reach = TOUCH * this.scale;
    this.sinceShove++;
    this.gaze(this.state === 'shove' || (this.sinceShove < 70 && to.flat < 1500) ? to : null, 0.4);
    if (this.state === 'shove') {
      if (this.stateTicks === STARE && to.flat < reach * 1.9 && Math.abs(to.dy) < 150 && player.holderId === null) {
        const { yaw, gently } = this.wayOut(to.flat > 1 ? yawOf(to.dx, to.dz) : this.yaw, ctx), v = gently ? GENTLE : SHOVE_SPEED * wild;
        this.knock({ x: Math.sin(yaw) * v, y: gently ? GENTLE : SHOVE_UP * Math.sqrt(wild), z: Math.cos(yaw) * v }, ctx);
        this.say('shove', ctx);
      }
      if (this.stateTicks >= SHOVE) this.snap(ctx);
      return;
    }
    if (this.state === 'snap') { if (this.stateTicks >= SNAP / wild) this.setState('slide'); return; }

    if (to.flat < reach && Math.abs(to.dy) < 150 * this.scale && this.sinceShove > MERCY / wild && player.holderId === null && player.action !== 'ragdoll') {
      this.sinceShove = 0;
      this.setState('shove');
      return;
    }
    const { pos } = this, path = this.path(2), goal = path[this.next]!, dx = goal.x - pos.x, dz = goal.z - pos.z, left = Math.hypot(dx, dz), step = SPEED * wild;
    if (left <= step) {
      pos.x = goal.x; pos.z = goal.z;
      this.next = (this.next + 1) % path.length;
      this.stand(ctx);
      this.snap(ctx);
      return;
    }
    pos.x += (dx / left) * step; pos.z += (dz / left) * step;
    this.stand(ctx);
  }
}
