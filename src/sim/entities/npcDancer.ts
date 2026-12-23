/**
 * Dances. Whoever comes close and moves is stared at instead, in the middle of the step, with no expression whatever. Stand still for a
 * while and it goes on. Move, and it stops.
 */
import type { EntityCtx } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

const BEAT = 16, BEATS_PER_MOVE = 8, MOVES = 8;
const CLOSE = 620, AWAY = 760;
/** How long nobody may move before the dance goes on. */
const PATIENCE = 75;

export class Dancer extends Npc {
  private count = 0;
  private beats = 0;
  private still = 0;
  constructor(id: number, spawn: NpcSpawn) { super(id, spawn, 'dance'); this.data.move = 0; this.data.beat = 0; }

  protected act(ctx: EntityCtx): void {
    const { data } = this, to = ctx.toPlayer(this.pos), { player } = ctx;
    this.still = player.speed > 4 || Math.abs(player.vel.y) > 4 ? 0 : this.still + 1;
    if (this.state === 'freeze') {
      this.gaze(to, 0.5);
      if (to.flat > AWAY || Math.abs(to.dy) > 400 || this.still > PATIENCE) this.setState('dance');
      return;
    }
    this.gaze(null, 0.3);
    if (to.flat < CLOSE && Math.abs(to.dy) < 300 && this.still < PATIENCE && this.stateTicks > 10 && !ctx.unhinged) {
      this.setState('freeze');
      this.say('notice', ctx);
      return;
    }
    const beat = ctx.unhinged ? BEAT / 2 : BEAT;
    if (++this.count >= beat) {
      this.count = 0;
      if (++this.beats % BEATS_PER_MOVE === 0) data.move = (data.move! + ctx.rng.int(1, MOVES - 1)) % MOVES; // another one than this
    }
    data.beat = this.count / beat;
  }
}
