/**
 * Stuck in a corner, shaking harder and harder. Then it all comes out upwards: this is cornerPop, seen from outside. A roof does not stop him, nor
 * does the hill on top of it: whoever is up there sees a man leave the ground and, some time later, go back in. Then he is stuck again.
 */
import type { EntityCtx } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

const SHAKE = 210, POP = 6, FLY = 62, UP = 88, HIGH = 5200;

export class Vibrator extends Npc {
  protected override readonly solid = false;
  private up = 0;
  constructor(id: number, spawn: NpcSpawn) { super(id, spawn, 'shake'); this.data.strain = 0; }

  protected act(ctx: EntityCtx): void {
    const { data, pos, spawn: { pos: home } } = this, t = this.stateTicks;
    switch (this.state) {
      case 'shake': {
        const whole = ctx.unhinged ? SHAKE / 5 : SHAKE, s = data.strain = Math.min(1, t / whole), wide = 1 + 13 * s * s * s;
        pos.x = home.x + Math.sin(this.yaw + Math.PI / 2) * wide * (t % 2 === 0 ? 1 : -1);
        pos.z = home.z + Math.cos(this.yaw + Math.PI / 2) * wide * (t % 2 === 0 ? 1 : -1);
        pos.y = home.y;
        const to = ctx.toPlayer(pos);
        this.gaze(to.flat < 900 ? to : null);
        if (t % 70 === 40 && s < 0.9) this.say('talk', ctx);
        if (s >= 1) { this.setState('pop'); this.say('hurt', ctx); }
        return;
      }
      case 'pop':
        // One moment of peace.
        pos.x = home.x; pos.z = home.z;
        if (t < POP) return;
        this.up = UP * (ctx.unhinged ? 3 : 1);
        this.say('launch', ctx);
        this.setState('fly');
        return;
      case 'fly':
        this.yaw += 0.9;
        this.up = Math.max(this.up - 0.6, 30);
        pos.y = Math.min(home.y + HIGH, pos.y + this.up);
        if (t < FLY) return;
        this.up = 0;
        this.setState('fall');
        return;
      case 'fall':
        data.strain = 0;
        this.yaw += 0.13;
        this.up = Math.min(75, this.up + 3.5);
        pos.y = Math.max(home.y, pos.y - this.up);
        if (pos.y > home.y) return;
        this.yaw = this.spawn.yaw;
        this.say('hurt', ctx);
        this.setState('shake');
    }
  }
}
