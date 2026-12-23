/**
 * The simulation: 30 ticks a second, deterministic, no DOM. Same level + seed + inputs = same everything.
 * One tick: platforms move -> player moves -> everything else reacts. See README.md.
 */
import { indexPU, PU, wrapPU, type EntityView, type InputFrame, type LevelData, type SimEvent, type SimView, type Vec3 } from '../contracts.ts';
import { Rng, yawOf } from '../math.ts';
import { CollisionWorld } from './collision.ts';
import { Cannon } from './entities/cannon.ts';
import { Coin } from './entities/coin.ts';
import { Entity, type EntityCtx, type ToPlayer } from './entities/common.ts';
import { Crate, CrateHands } from './entities/crate.ts';
import { CAST } from './entities/cast.ts';
import { Platform } from './entities/platform.ts';
import { Star } from './entities/star.ts';
import { Player, type PlayerHost } from './player.ts';
import { HEIGHT, moveBody } from './steps.ts';

export interface SimOptions { collected?: readonly string[]; seed?: number }

/** How far above the spawn the player is let go. */
const DROP_HEIGHT = 2600;
/** Ticks before whatever let go of the player may take hold again. */
const HOLD_REST = 40;

export class Sim implements SimView {
  tick = 0;
  readonly player: Player;
  readonly entities: EntityView[] = [];
  readonly collected = new Set<string>();
  coins = 0;
  readonly level: LevelData;
  /** Every star has been collected and the game has stopped pretending: jump in mid-air as often as you like, windows three times as wide. */
  unhinged = false;
  readonly world: CollisionWorld;
  private readonly rng: Rng;
  private readonly things: Entity[] = [];
  /** Those that do something before the player moves. */
  private readonly movers: Entity[] = [];
  private readonly stars = new Map<string, Star>();
  private readonly hands: CrateHands;
  private readonly ctx: EntityCtx;
  private events: SimEvent[] = [];
  private lastHolder = -1;
  private releasedAt = -Infinity;

  constructor(level: LevelData, options: SimOptions = {}) {
    const { collected = [], seed = 1 } = options;
    this.level = level;
    this.rng = new Rng(seed);
    this.world = new CollisionWorld(level.tris, level.waters);
    for (const id of collected) this.collected.add(id);

    const sim = this, emit = (e: SimEvent): void => { this.events.push(e); };
    const host: PlayerHost = {
      world: this.world, rng: this.rng, killY: level.killY, emit,
      get unhinged() { return sim.unhinged; },
      get hands() { return sim.hands; },
      respawn: reason => this.dropIn(reason),
    };
    this.player = new Player(host, level.spawn.pos, level.spawn.yaw);
    this.hands = new CrateHands({
      player: this.player, world: this.world, emit,
      get tick() { return sim.tick; },
      addCrate: (pos, yaw, variant) => this.addCrate(pos, yaw, variant),
    });
    this.ctx = this.makeCtx(emit);
    this.spawnEntities();
    for (const id of collected) if (!this.stars.has(id)) throw new Error(`Collected star "${id}" is not in this level`);
    this.unhinged = this.starTotal > 0 && this.starCount === this.starTotal;
    this.placeAtSpawn();
  }

  get starCount(): number { return this.collected.size; }
  get starTotal(): number { return this.stars.size; }

  /** Advance by one tick. */
  step(input: InputFrame): SimEvent[] {
    this.events = this.pendingRespawn ? [{ type: 'respawn', reason: 'asked' }] : [];
    this.pendingRespawn = false;
    this.tick++;
    for (const e of this.things) e.remember();
    for (const e of this.movers) e.before(this.ctx);
    this.player.update(input);
    // Clones may be added while we go; they start next tick.
    for (let i = 0, n = this.things.length; i < n; i++) this.things[i]!.update(this.ctx);
    return this.events;
  }

  /** Put the player down somewhere: standing if there is floor right there, falling if not. */
  teleport(pos: Vec3, yaw: number): void { this.player.place(pos, yaw); }
  /** Pause menu "respawn". The event comes out of the next step. */
  respawn(): void {
    this.placeAtSpawn();
    this.pendingRespawn = true;
  }
  /** First thing on a straight line that the camera should not pass: visible, from the front. True coordinates. */
  raycast(from: Vec3, to: Vec3): number | null {
    return this.world.ray(from.x, from.y, from.z, to.x, to.y, to.z, { frontOnly: true, visibleOnly: true })?.distance ?? null;
  }

  // ------------------------------------------------------------ respawning

  private pendingRespawn = false;
  private dropIn(reason: 'fell' | 'burnt'): void {
    this.placeAtSpawn();
    this.events.push({ type: 'respawn', reason });
  }
  /** Out of the sky, limp. */
  private placeAtSpawn(): void {
    const { pos, yaw } = this.level.spawn;
    const roof = this.world.ceilingAbove(pos.x, pos.y + 80, pos.z);
    this.player.place({ x: pos.x, y: pos.y + Math.min(DROP_HEIGHT, roof ? roof.y - pos.y - HEIGHT - 10 : Infinity), z: pos.z }, yaw);
    this.player.setAction('respawn');
  }

  // ------------------------------------------------------------ entities

  private add<E extends Entity>(e: E): E {
    this.things.push(e); this.entities.push(e);
    if (e.before !== Entity.prototype.before) this.movers.push(e);
    return e;
  }
  private addCrate(pos: Vec3, yaw: number, variant: string): Crate {
    const crate = this.add(new Crate(this.things.length, pos, yaw, variant));
    this.hands.crates.push(crate);
    this.world.bodies.push(crate.body);
    return crate;
  }
  private spawnEntities(): void {
    for (const s of this.level.entities) {
      const id = this.things.length;
      switch (s.kind) {
        case 'star': {
          if (this.stars.has(s.id)) throw new Error(`Two stars are called "${s.id}"`);
          this.stars.set(s.id, this.add(new Star(id, s, this.stars.size, this.collected.has(s.id), star => this.collectStar(star))));
          break;
        }
        case 'coin': this.add(new Coin(id, s.pos, pos => this.events.push({ type: 'coin', pos: { ...pos }, total: ++this.coins }))); break;
        case 'crate': this.addCrate(s.pos, s.yaw ?? 0, s.variant ?? 'wood'); break; // both optional in the level
        case 'cannon': this.add(new Cannon(id, s)); break;
        case 'platform': this.world.bodies.push(this.add(new Platform(id, s)).body); break;
        case 'npc': this.add(new CAST[s.variant](id, s)); break;
      }
    }
  }

  private collectStar(star: Star): void {
    this.collected.add(star.starId);
    this.events.push({ type: 'star', starId: star.starId, index: star.index, count: this.starCount, total: this.starTotal, pos: { ...star.pos } });
    this.player.celebrate();
    if (this.starCount < this.starTotal) return;
    this.unhinged = true;
    this.events.push({ type: 'allStars' });
  }

  // ------------------------------------------------------------ what entities may do

  private makeCtx(emit: (e: SimEvent) => void): EntityCtx {
    const sim = this, { player, world } = this;
    const held = (id: number): void => { if (player.holderId !== id) throw new Error(`Entity ${id} is not holding the player (${player.holderId} is)`); };
    return {
      get tick() { return sim.tick; },
      get unhinged() { return sim.unhinged; },
      rng: this.rng, level: this.level, world, player, entities: this.things, emit,
      toPlayer(from): ToPlayer {
        const dx = wrapPU(player.pos.x - from.x), dy = player.pos.y - from.y, dz = wrapPU(player.pos.z - from.z), flat = Math.hypot(dx, dz);
        return { dx, dy, dz, flat, distance: Math.hypot(flat, dy + HEIGHT / 2) };
      },
      holdPlayer: (id, how, credit = player.speed) => {
        if (player.holderId !== null || player.noclip > 0 || (id === this.lastHolder && this.tick - this.releasedAt < HOLD_REST)) return false;
        player.holdBy(id, how, credit);
        return true;
      },
      moveHeldPlayer(id, pos) {
        held(id);
        // The copy of that place in the universe the player is in.
        player.pos.x = pos.x + PU * indexPU(player.pos.x); player.pos.y = pos.y; player.pos.z = pos.z + PU * indexPU(player.pos.z);
      },
      releasePlayer: (id, dir, power) => {
        held(id);
        player.release(dir.x, dir.y, dir.z, power);
        this.lastHolder = id;
        this.releasedAt = this.tick;
      },
      knockPlayer(v, limp) { player.knock(v.x, v.y, v.z, limp); },
      bouncePlayer(speed) {
        if (player.holderId !== null) return;
        player.bounce(speed);
        player.setAction('freefall', 4);
      },
      shovePlayer(dx, dz) {
        if (player.holderId !== null || player.noclip > 0) return;
        moveBody(world, player.pos, dx, 0, dz, player.grounded, () => true);
        if (Math.hypot(dx, dz) > 12 && player.speed < 5) player.yaw = yawOf(dx, dz);
      },
      star: id => {
        const star = this.stars.get(id);
        if (!star) throw new Error(`No star called "${id}"`);
        return star;
      },
    };
  }
}
