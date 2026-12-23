/** Goes round and round something, arms out, serious about it. Nothing touches him. */
import type { EntityCtx } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

const SPEED = 15;

export class Orbiter extends Npc {
  protected override readonly solid = false;
  private readonly middle;
  private readonly radius: number;
  constructor(id: number, spawn: NpcSpawn) {
    super(id, spawn, 'orbit');
    const middle = this.middle = this.path(1)[0]!, dx = spawn.pos.x - middle.x, dz = spawn.pos.z - middle.z;
    this.radius = Math.hypot(dx, dz);
    this.data.angle = Math.atan2(dx, dz);
    this.data.roll = 0;
  }
  protected act(ctx: EntityCtx): void {
    const { data, middle, radius, pos } = this, fast = ctx.unhinged ? 6 : 1, t = this.stateTicks;
    const a = data.angle = (data.angle! + (SPEED * fast) / radius) % (2 * Math.PI);
    pos.x = middle.x + Math.sin(a) * radius; pos.z = middle.z + Math.cos(a) * radius;
    pos.y = this.spawn.pos.y + Math.sin(t * 0.021) * 160;
    this.yaw = a + Math.PI / 2;
    // Leaning into it: the middle is on his left, and + is right wing down.
    data.roll = -(0.42 + Math.sin(t * 0.035) * 0.16) * (fast > 1 ? 2.5 : 1);
    const to = ctx.toPlayer(pos);
    this.gaze(to.distance < 1500 ? to : null, 0.05);
  }
}
