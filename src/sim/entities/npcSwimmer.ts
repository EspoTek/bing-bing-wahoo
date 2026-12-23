/** Swims along a loop in the air. Now and then stops over somebody who has to walk, and looks down at them for as long as pity takes. */
import type { Vec3 } from '../../contracts.ts';
import { yawOf } from '../../math.ts';
import type { EntityCtx } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

const SPEED = 20, STROKE = 40, LOOK = 85, LOOK_AGAIN = 400;

export class Swimmer extends Npc {
  /** Where along the loop: whole numbers are the points of the path. */
  private at = 0;
  private looked = LOOK_AGAIN;
  constructor(id: number, spawn: NpcSpawn) {
    super(id, spawn, 'swim');
    this.data.stroke = 0;
    this.path(3);
    Object.assign(this.pos, this.place(0)); Object.assign(this.prevPos, this.pos);
  }
  protected override get home(): { pos: Vec3; yaw: number } { return { pos: this.place(this.at), yaw: this.yaw }; }

  /** The smooth loop through all of the points (Catmull-Rom). */
  private place(u: number): Vec3 {
    const path = this.path(3), n = path.length, i = Math.floor(u) % n, t = u - Math.floor(u);
    const p = path[(i + n - 1) % n]!, q = path[i]!, r = path[(i + 1) % n]!, s = path[(i + 2) % n]!;
    const mix = (a: number, b: number, c: number, d: number): number => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    return { x: mix(p.x, q.x, r.x, s.x), y: mix(p.y, q.y, r.y, s.y), z: mix(p.z, q.z, r.z, s.z) };
  }

  protected act(ctx: EntityCtx): void {
    const { data, pos } = this, to = ctx.toPlayer(pos);
    this.looked++;
    if (this.state === 'look') {
      this.gaze(to, 0.09);
      pos.y += Math.sin(this.stateTicks * 0.15) * 0.8;
      data.stroke = (data.stroke! + 0.25 / STROKE) % 1; // treading air
      if (this.stateTicks >= LOOK) { this.looked = 0; this.setState('swim'); }
      return;
    }
    this.gaze(null);
    if (to.flat < 1100 && to.dy < 0 && this.looked > LOOK_AGAIN && ctx.player.holderId === null) { this.setState('look'); this.say('notice', ctx); return; }
    const fast = ctx.unhinged ? 5 : 1;
    data.stroke = (data.stroke! + fast / STROKE) % 1;
    // A push with every stroke.
    const step = SPEED * fast * (1 + 0.45 * Math.sin(data.stroke! * 4 * Math.PI)), ahead = this.place(this.at + 0.01);
    const here = this.place(this.at), length = Math.hypot(ahead.x - here.x, ahead.y - here.y, ahead.z - here.z) / 0.01;
    this.at = (this.at + step / length) % this.path(3).length;
    const next = this.place(this.at), k = Math.min(1, 0.15 + this.stateTicks * 0.05); // from wherever looking or being flung has left them
    pos.x += (next.x - pos.x) * k; pos.y += (next.y - pos.y) * k; pos.z += (next.z - pos.z) * k;
    this.turn(yawOf(next.x - here.x, next.z - here.z), 0.12);
  }
}
