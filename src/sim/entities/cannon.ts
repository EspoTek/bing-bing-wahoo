/**
 * Cannons: walk in, aim with the stick, fire with jump. Sitting in one is being held, so the speed you arrived with grows meanwhile.
 * state: 'idle' | 'loaded' | 'fired'. data: pitch (radians above level), power.
 */
import type { EntitySpawn } from '../../contracts.ts';
import { clamp, DEG, wrapAngle } from '../../math.ts';
import { Entity, type EntityCtx } from './common.ts';

type CannonSpawn = Extract<EntitySpawn, { kind: 'cannon' }>;
const COOLDOWN = 45;

export class Cannon extends Entity {
  readonly kind = 'cannon';
  constructor(id: number, spawn: CannonSpawn) {
    super(id, 'cannon', spawn.pos, spawn.yaw);
    this.data.pitch = spawn.pitch;
    this.data.power = spawn.power;
  }
  update(ctx: EntityCtx): void {
    if (this.state === 'fired' && this.stateTicks > COOLDOWN) this.setState('idle');
    if (this.state === 'idle') {
      const { flat, dy } = ctx.toPlayer(this.pos);
      if (flat < 85 && dy > -60 && dy < 170 && ctx.holdPlayer(this.id, 'grabbed')) this.setState('loaded');
    }
    if (this.state !== 'loaded') return;
    const { player } = ctx, { x, y, z } = this.pos;
    if (player.holderId !== this.id) { this.setState('idle'); return; } // respawned out of it
    // Sideways turns the barrel, up and down tips it, as seen by the camera.
    const s = Math.sin(player.input.camYaw), c = Math.cos(player.input.camYaw);
    this.yaw = wrapAngle(this.yaw - (player.moveZ * s - player.moveX * c) * 0.04);
    this.data.pitch = clamp(this.data.pitch! + (player.moveX * s + player.moveZ * c) * 0.03, 4 * DEG, 86 * DEG);
    ctx.moveHeldPlayer(this.id, { x, y: y + 40, z });
    if (this.stateTicks < 4 || !player.pressed('jump')) return;
    player.use('jump');
    const flat = Math.cos(this.data.pitch), up = Math.sin(this.data.pitch), dir = { x: Math.sin(this.yaw) * flat, y: up, z: Math.cos(this.yaw) * flat };
    ctx.moveHeldPlayer(this.id, { x: x + dir.x * 120, y: y + 60 + dir.y * 120, z: z + dir.z * 120 });
    ctx.releasePlayer(this.id, dir, this.data.power!);
    ctx.emit({ type: 'throw', id: this.id, speed: Math.hypot(player.vel.x, player.vel.y, player.vel.z) });
    this.setState('fired');
  }
}
