/**
 * Somebody who lies on their back, inflated. A trampoline that is glad about it: 65 up for whoever just lands, 92 with jump held, 130
 * for a ground pound; more for whoever comes from higher up.
 */
import { BELLY } from '../../contracts.ts';
import { POUND_BOUNCE } from '../tuning.ts';
import type { EntityCtx } from './common.ts';
import { Npc, type Blow, type NpcSpawn } from './npc.ts';

const BOUNCE = 65, HELD = 92, POUND = 130;
const SQUASH = 15, WOBBLE = 40;

export class Belly extends Npc {
  constructor(id: number, spawn: NpcSpawn) { super(id, spawn, 'idle'); this.data.force = 0; }

  /** Down on top of it is a landing, not an attack. */
  protected override struck(_blow: Blow, ctx: EntityCtx): boolean { return !this.landedOn(ctx); }
  private landedOn(ctx: EntityCtx): boolean {
    const { player } = ctx, { scale, pos } = this, top = BELLY.top * scale, to = ctx.toPlayer(pos);
    // Where the feet were a tick ago counts: at -75 a tick nobody is ever seen to touch it.
    return !player.grounded && player.vel.y <= 0 && to.flat < BELLY.reach * scale + 20 && to.dy < top && player.prevPos.y > pos.y + top * 0.35 && player.holderId === null;
  }

  protected act(ctx: EntityCtx): void {
    const { player } = ctx, { data } = this, to = ctx.toPlayer(this.pos);
    this.gaze(to.flat < 900 ? to : null);
    if (this.landedOn(ctx)) {
      const impact = -player.vel.y, pound = player.action === 'groundPound';
      const up = pound ? Math.max(POUND, impact * POUND_BOUNCE) : Math.max(player.input.jump ? HELD : BOUNCE, impact * (player.input.jump ? 1.12 : 0.8));
      ctx.bouncePlayer(up * (ctx.unhinged ? 2 : 1));
      data.force = Math.min(1, up / 180);
      this.setState('squash');
      this.say(pound ? 'hurt' : 'talk', ctx);
      return;
    }
    // Not to be walked through: soft, but there is a lot of it.
    const inside = BELLY.reach * this.scale - to.flat;
    if (inside > 0 && to.dy > -60 && to.dy < BELLY.top * this.scale * 0.8 && to.flat > 1 && player.speed < 60) {
      const push = Math.min(player.speed < 5 ? 12 : 30, inside * 0.5 + 4); // more than 12 would turn somebody round who only stands there
      ctx.shovePlayer((to.dx / to.flat) * push, (to.dz / to.flat) * push);
    }
    if (this.state === 'squash' && this.stateTicks >= SQUASH) this.setState('wobble');
    else if (this.state === 'wobble' && this.stateTicks >= WOBBLE * (ctx.unhinged ? 4 : 1)) { data.force = 0; this.setState('idle'); }
  }
}
