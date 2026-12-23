/** What every entity is, and what an entity may do to the world. NPC behaviours are written against this file alone. */
import { PU, wrapPU, type EntityKind, type EntityView, type LevelData, type SimEvent, type Vec3 } from '../../contracts.ts';
import type { Rng } from '../../math.ts';
import type { CollisionWorld } from '../collision.ts';
import type { Player } from '../player.ts';
import { HEIGHT } from '../steps.ts';
import type { Star } from './star.ts';

/** From an entity to the player, by the shortest way round the universe. `distance` is to the middle of the body. */
export interface ToPlayer { dx: number; dy: number; dz: number; flat: number; distance: number }

/** Handed to every entity every tick, after the player has moved. */
export interface EntityCtx {
  readonly tick: number;
  readonly rng: Rng;
  readonly level: LevelData;
  /** Floors, ceilings, walls and rays. Level coordinates are fine: it wraps. */
  readonly world: CollisionWorld;
  /** Read anything. To change something, use the methods below. */
  readonly player: Player;
  readonly entities: readonly Entity[];
  /** After every star: the world has stopped pretending. */
  readonly unhinged: boolean;
  emit(e: SimEvent): void;
  toPlayer(from: Vec3): ToPlayer;

  /**
   * Take hold of the player: action becomes `how`, they stop, and from now on their old speed grows (npcStorage).
   * False if something else has them already, or if they are still flying out of this one's mouth. `credit` is the speed they are taken to
   * have come with, for holders that do not count a mere walk.
   */
  holdPlayer(id: number, how: 'swallowed' | 'grabbed', credit?: number): boolean;
  /** Where the held player's feet are, in level coordinates. Call it every tick while holding. */
  moveHeldPlayer(id: number, pos: Vec3): void;
  /** Let go: they fly off along `dir` at `power` plus everything they had stored. */
  releasePlayer(id: number, dir: Vec3, power: number): void;
  /** Hit the player: this is their velocity now. A limp one is a ragdoll, which a jump on the bounce cancels at the higher of the old and new speed. */
  knockPlayer(velocity: Vec3, limp: boolean): void;
  /** Trampoline: up at `speed`, keeping everything sideways. */
  bouncePlayer(speed: number): void;
  /** Move the player bodily, stopping at walls. Their own speed is untouched. */
  shovePlayer(dx: number, dz: number): void;

  /** Stars can be carried off: `steal`, `carry` and `drop` on the star itself. Throws if there is no such star. */
  star(starId: string): Star;
}

export abstract class Entity implements EntityView {
  readonly id: number;
  abstract readonly kind: EntityKind;
  readonly variant: string;
  readonly pos: Vec3;
  readonly prevPos: Vec3;
  yaw: number;
  prevYaw: number;
  scale = 1;
  state = 'idle';
  stateTicks = 0;
  active = true;
  readonly data: Record<string, number> = {};
  constructor(id: number, variant: string, pos: Vec3, yaw: number) {
    this.id = id;
    this.variant = variant;
    this.pos = { ...pos };
    this.prevPos = { ...pos };
    this.yaw = this.prevYaw = yaw;
  }
  setState(state: string): void { this.state = state; this.stateTicks = 0; }
  /** Start of a tick: what was new is old. */
  remember(): void {
    const { pos, prevPos } = this;
    prevPos.x = pos.x; prevPos.y = pos.y; prevPos.z = pos.z;
    this.prevYaw = this.yaw;
    this.stateTicks++;
  }
  /** Appear somewhere else: nothing is drawn in between. */
  jumpTo(pos: Vec3): void { Object.assign(this.pos, pos); Object.assign(this.prevPos, pos); }
  /** Before the player moves. Only for things that carry or push. */
  before(_ctx: EntityCtx): void {}
  /** After the player has moved. */
  abstract update(ctx: EntityCtx): void;
}

/** The copy of a level position that is nearest to a true position. */
export function nearestCopy(pos: Vec3, to: Vec3): Vec3 {
  return { x: pos.x + Math.round((to.x - pos.x) / PU) * PU, y: pos.y, z: pos.z + Math.round((to.z - pos.z) / PU) * PU };
}
/** A true position as the level has it. */
export const inLevel = (pos: Vec3): Vec3 => ({ x: wrapPU(pos.x), y: pos.y, z: wrapPU(pos.z) });

/**
 * Did the player come within `radius` of a level position on the way from last tick to this one? However fast, and in any universe,
 * unless `universe` names the only one that counts.
 */
export function playerPassed(player: Player, point: Vec3, radius: number, universe: { x: number; z: number } | null = null): boolean {
  const { pos: to, prevPos: from } = player;
  if (universe) return closestPass(from, to, { x: point.x + PU * universe.x, y: point.y, z: point.z + PU * universe.z }, HEIGHT) <= radius;
  // Most things are nowhere near.
  const far = radius + HEIGHT;
  if (Math.abs(wrapPU(to.x - point.x)) > far + Math.abs(to.x - from.x) || Math.abs(wrapPU(to.z - point.z)) > far + Math.abs(to.z - from.z)) return false;
  return closestPass(from, to, nearestCopy(point, to), HEIGHT) <= radius;
}

/** How close a body that moved from `from` to `to` this tick came to a point, feet to head. All in the same coordinates. */
function closestPass(from: Vec3, to: Vec3, point: Vec3, height: number): number {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l2 = dx * dx + dy * dy + dz * dz;
  const mid = height / 2;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y - mid) * dy + (point.z - from.z) * dz) / l2)) : 0;
  const x = from.x + dx * t - point.x, y = point.y - (from.y + dy * t), z = from.z + dz * t - point.z;
  return Math.hypot(x, y < 0 ? y : y > height ? y - height : 0, z);
}
