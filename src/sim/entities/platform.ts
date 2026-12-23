/** Moving platforms. Where they are depends on the tick alone. state: 'move' | 'wait'. data: phase, 0..1 along the motion. */
import type { EntitySpawn, PlatformMotion } from '../../contracts.ts';
import { Body } from '../collision.ts';
import { Entity, type EntityCtx } from './common.ts';

type PlatformSpawn = Extract<EntitySpawn, { kind: 'platform' }>;

export class Platform extends Entity {
  readonly kind = 'platform';
  readonly body: Body;
  private readonly motion: PlatformMotion;
  private readonly home: { x: number; y: number; z: number; yaw: number };
  constructor(id: number, spawn: PlatformSpawn) {
    super(id, spawn.variant, spawn.pos, spawn.yaw ?? 0); // yaw is optional in the level: unturned
    this.motion = spawn.motion;
    this.home = { ...spawn.pos, yaw: this.yaw };
    this.body = new Body(id, spawn.tris);
    this.body.moveTo(this.pos.x, this.pos.y, this.pos.z, this.yaw);
    this.body.settle();
    this.data.phase = 0;
  }
  override before(ctx: EntityCtx): void {
    const m = this.motion, { pos, home } = this;
    let state = 'move';
    if (m.type === 'spin') {
      this.yaw = home.yaw + m.radPerTick * ctx.tick;
      this.data.phase = (((m.radPerTick * ctx.tick) / (2 * Math.PI)) % 1 + 1) % 1;
    } else if (m.type === 'bob') {
      const s = Math.sin((ctx.tick / m.periodTicks) * 2 * Math.PI);
      pos.x = home.x + m.amplitude.x * s; pos.y = home.y + m.amplitude.y * s; pos.z = home.z + m.amplitude.z * s;
      this.data.phase = (ctx.tick / m.periodTicks) % 1;
    } else {
      // There and back again, waiting at every point.
      const legs = m.points.length - 1, leg = m.ticksPerLeg + m.pauseTicks, t = ctx.tick % (2 * legs * leg);
      const n = Math.floor(t / leg), into = t - n * leg - m.pauseTicks, k = Math.max(0, into) / m.ticksPerLeg;
      const from = n < legs ? n : 2 * legs - n, to = n < legs ? n + 1 : from - 1;
      const a = m.points[from]!, b = m.points[to]!, e = k * k * (3 - 2 * k);
      pos.x = a.x + (b.x - a.x) * e; pos.y = a.y + (b.y - a.y) * e; pos.z = a.z + (b.z - a.z) * e;
      state = into < 0 ? 'wait' : 'move';
      this.data.phase = Math.min(from, to) / legs + (to > from ? e : 1 - e) / legs;
    }
    if (this.state !== state) this.setState(state);
    this.body.settle();
    this.body.moveTo(pos.x, pos.y, pos.z, this.yaw);
  }
  update(): void {}
}
