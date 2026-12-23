/**
 * Faces a wall. Then the head comes round, without the rest. Then all of it comes, at great speed, and screams into the player's face from closer
 * than anybody should be, and then it leaves backwards, without looking away. Being screamed at is being held: npcStorage multiplies whatever speed the
 * player had by three, and they are let go in the direction they were going. Who was not going anywhere is blown away from the face.
 */
import type { Vec3 } from '../../contracts.ts';
import { approach, clamp, turnTo, yawOf } from '../../math.ts';
import { RUN } from '../tuning.ts';
import type { EntityCtx, ToPlayer } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

const SEES = 950, TOO_FAR = 1900;
const TURN = 34, STARE = 26, RUSH = 90, SCREAM = 36, FACE = 92;
/** Ticks between two screams: funny things are rare. */
const REST = 450;

export class Screamer extends Npc {
  private sinceScream = REST;
  private speed = 0;
  private from: Vec3 = { x: 0, y: 0, z: 0 };
  /** How the player was moving when they were caught. */
  private was: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(id: number, spawn: NpcSpawn) { super(id, spawn, 'idle'); this.data.mouth = 0; }

  private sees(to: ToPlayer, ctx: EntityCtx): boolean {
    const { pos } = this;
    return !ctx.world.ray(pos.x, pos.y + 120, pos.z, pos.x + to.dx, pos.y + to.dy + 120, pos.z + to.dz, { walls: true, frontOnly: true });
  }

  protected act(ctx: EntityCtx): void {
    const to = ctx.toPlayer(this.pos), { player } = ctx, { data, pos, spawn } = this, wild = ctx.unhinged ? 2 : 1;
    this.sinceScream++;
    if (this.state !== 'scream') data.mouth = approach(data.mouth!, 0, 0.1);
    switch (this.state) {
      case 'idle':
        this.gaze(null, 0.05);
        if (to.flat > SEES * wild || Math.abs(to.dy) > 500 || this.sinceScream < REST / (wild * wild * wild) || player.holderId !== null || player.action === 'respawn' || !this.sees(to, ctx)) return;
        this.setState('notice');
        this.say('notice', ctx);
        return;
      case 'notice': {
        // The long way round, at a constant speed, and only the head.
        const goal = turnTo(this.yaw, yawOf(to.dx, to.dz)), k = Math.min(1, (this.stateTicks * wild) / TURN);
        data.look = goal * k;
        data.lookPitch = Math.atan2(to.dy, Math.max(60, to.flat)) * k;
        if (to.flat > SEES * wild * 1.5) { this.setState('idle'); return; }
        if (this.stateTicks * wild < TURN + STARE) return;
        if (!this.sees(to, ctx)) { this.setState('idle'); return; }
        this.speed = 20;
        this.setState('rush');
        return;
      }
      case 'rush': {
        this.speed = Math.min(150, this.speed * 1.12 + 3);
        this.turn(yawOf(to.dx, to.dz), 0.5);
        this.gaze(to, 0.5);
        const step = Math.min(this.speed, Math.max(0, to.flat - FACE)), far = Math.max(1, to.flat);
        pos.x += (to.dx / far) * step; pos.z += (to.dz / far) * step;
        pos.y += clamp(to.dy, -this.speed, this.speed);
        const home = Math.hypot(pos.x - spawn.pos.x, pos.z - spawn.pos.z);
        if (this.stateTicks > RUSH || home > TOO_FAR * wild || player.holderId !== null) { this.leaveThem(); return; }
        if (to.flat > FACE + step + 25 || Math.abs(to.dy) > 60) return;
        this.was = { ...player.vel };
        if (!ctx.holdPlayer(this.id, 'grabbed', player.speed > RUN * 1.1 ? player.speed : 0)) { this.leaveThem(); return; }
        this.sinceScream = 0;
        this.setState('scream');
        this.say('scream', ctx);
        return;
      }
      case 'scream': {
        if (player.holderId !== this.id) { this.leaveThem(); return; }
        ctx.moveHeldPlayer(this.id, { x: pos.x + to.dx, y: pos.y + to.dy, z: pos.z + to.dz }); // where they are
        this.yaw = yawOf(to.dx, to.dz);
        this.gaze(to, 1);
        data.mouth = Math.min(1, 0.4 + this.stateTicks * 0.15) * (1 - 0.12 * (this.stateTicks % 2));
        if (this.stateTicks < SCREAM) return;
        const { was } = this, going = Math.hypot(was.x, was.z) > RUN * 1.1;
        this.release(going ? { x: was.x, y: Math.max(was.y, Math.hypot(was.x, was.z) * 0.2), z: was.z } : { x: Math.sin(this.yaw), y: 0.6, z: Math.cos(this.yaw) }, (going ? 10 : 46) * wild, ctx);
        this.leaveThem();
        return;
      }
      case 'leave': {
        const t = Math.min(1, this.stateTicks / (45 / wild)), k = t * t * (3 - 2 * t), { from } = this;
        pos.x = from.x + (spawn.pos.x - from.x) * k; pos.y = from.y + (spawn.pos.y - from.y) * k; pos.z = from.z + (spawn.pos.z - from.z) * k;
        this.gaze(to, 0.3);
        if (t < 1) return;
        // One more look. Then back to the wall.
        if (this.stateTicks < 45 / wild + 20) return;
        this.turn(spawn.yaw, 0.2);
        if (Math.abs(turnTo(this.yaw, spawn.yaw)) < 0.01) this.setState('idle');
      }
    }
  }
  private leaveThem(): void { this.sinceScream = 0; Object.assign(this.from, this.pos); this.setState('leave'); }
}
