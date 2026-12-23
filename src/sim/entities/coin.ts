/** Coins. state: 'idle' | 'collected'. */
import type { Vec3 } from '../../contracts.ts';
import { Entity, playerPassed, type EntityCtx } from './common.ts';

const COLLECT = 90;

export class Coin extends Entity {
  readonly kind = 'coin';
  private readonly onCollect: (pos: Vec3) => void;
  constructor(id: number, pos: Vec3, onCollect: (pos: Vec3) => void) {
    super(id, 'coin', pos, 0);
    this.onCollect = onCollect;
  }
  /** Coins stay where they are, and there are a lot of them. */
  override remember(): void { this.prevYaw = this.yaw; this.stateTicks++; }
  update(ctx: EntityCtx): void {
    if (!this.active) return;
    this.yaw += 0.12;
    if (!playerPassed(ctx.player, this.pos, COLLECT)) return;
    this.setState('collected');
    this.active = false;
    this.onCollect(this.pos);
  }
}
