/**
 * Small worlds and pretend players, for tests and for whoever writes routes.
 *
 *   const sim = new TestWorld().floor().stairs(0, 0, 0, 40, 30, 60).sim();
 *   const hands = new Hands(sim);
 *   hands.run(20, { yaw: 0 });                                    // stick forwards
 *   hands.run(90, { yaw: 0, crouch: true, mash: { jump: 8 } });   // and hammer jump at 8 Hz
 */
import { NO_INPUT, type CollisionTri, type EntitySpawn, type InputFrame, type LevelData, type SimEvent, type SurfaceId, type Vec3 } from '../contracts.ts';
import { Rng } from '../math.ts';
import { Sim, type SimOptions } from './index.ts';

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export class TestWorld {
  readonly tris: CollisionTri[] = [];
  readonly waters: LevelData['waters'] = [];
  readonly entities: EntitySpawn[] = [];
  spawn = v(0, 0, 0);
  killY = -5000;

  /** Corners counter-clockwise as seen from the front. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, surface: SurfaceId = 'default', push?: Vec3): this {
    for (const t of [{ a, b, c }, { a, b: c, c: d }]) this.tris.push({ ...t, surface, ...(push ? { push } : {}) });
    return this;
  }
  /** Level ground around (x, z). */
  floor(o: { x?: number; y?: number; z?: number; size?: number; surface?: SurfaceId; push?: Vec3 } = {}): this {
    const { x = 0, y = 0, z = 0, size = 14000, surface = 'default', push } = o;
    return this.quad(v(x - size, y, z - size), v(x - size, y, z + size), v(x + size, y, z + size), v(x + size, y, z - size), surface, push);
  }
  /** A slab whose underside is at height y. */
  ceiling(x: number, y: number, z: number, w: number, d: number): this { return this.box(x, y, z, w, 20, d); }
  /** A closed solid box standing on (x, y, z). */
  box(x: number, y: number, z: number, w: number, h: number, d: number, surface: SurfaceId = 'default'): this {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h;
    this.quad(v(a, t, c), v(a, t, e), v(b, t, e), v(b, t, c), surface);
    this.quad(v(a, y, c), v(b, y, c), v(b, y, e), v(a, y, e), surface);
    this.quad(v(a, y, e), v(b, y, e), v(b, t, e), v(a, t, e), surface);
    this.quad(v(b, y, c), v(a, y, c), v(a, t, c), v(b, t, c), surface);
    this.quad(v(b, y, e), v(b, y, c), v(b, t, c), v(b, t, e), surface);
    return this.quad(v(a, y, c), v(a, y, e), v(a, t, e), v(a, t, c), surface);
  }
  /** One sheet, solid from both sides and as thick as nothing, from (x0, z0) to (x1, z1). */
  paper(x0: number, z0: number, x1: number, z1: number, y = 0, h = 1000): this {
    const a = v(x0, y, z0), b = v(x1, y, z1), c = v(x1, y + h, z1), d = v(x0, y + h, z0);
    return this.quad(a, b, c, d).quad(b, a, d, c);
  }
  /** Stairs going up along +Z from (x, y, z), treads only (as the level builds them), with a landing `end` long on top. */
  stairs(x: number, y: number, z: number, steps: number, rise: number, run: number, o: { width?: number; end?: number; surface?: SurfaceId } = {}): this {
    const { width = 600, end = 600, surface = 'default' } = o, a = x - width / 2, b = x + width / 2;
    for (let i = 0; i < steps; i++) {
      const h = y + rise * (i + 1), z0 = z + run * i, z1 = i === steps - 1 ? z0 + end : z0 + run;
      this.quad(v(a, h, z0), v(a, h, z1), v(b, h, z1), v(b, h, z0), surface);
    }
    return this;
  }
  /** A slope rising along +Z. */
  ramp(x: number, y: number, z: number, width: number, run: number, rise: number, surface: SurfaceId = 'default'): this {
    const a = x - width / 2, b = x + width / 2;
    return this.quad(v(a, y, z), v(a, y + rise, z + run), v(b, y + rise, z + run), v(b, y, z), surface);
  }
  water(minX: number, maxX: number, minZ: number, maxZ: number, surfaceY: number, floorY: number): this {
    this.waters.push({ minX, maxX, minZ, maxZ, surfaceY, floorY });
    return this;
  }
  entity(...e: EntitySpawn[]): this { this.entities.push(...e); return this; }
  /** Walls round the edge of everything, facing in, as the real level has. */
  worldWalls(half = 15000, y = -2000, h = 60000): this {
    const s = half, t = y + h;
    this.quad(v(-s, y, -s), v(s, y, -s), v(s, t, -s), v(-s, t, -s));
    this.quad(v(s, y, s), v(-s, y, s), v(-s, t, s), v(s, t, s));
    this.quad(v(-s, y, s), v(-s, y, -s), v(-s, t, -s), v(-s, t, s));
    return this.quad(v(s, y, -s), v(s, y, s), v(s, t, s), v(s, t, -s));
  }

  level(): LevelData {
    return {
      tris: this.tris, meshes: [], waters: this.waters, entities: this.entities, regions: [],
      spawn: { pos: this.spawn, yaw: 0, camYaw: 0 }, killY: this.killY, halfSize: 14000,
    };
  }
  /** A sim with the player already standing at the spawn. */
  sim(options: SimOptions = {}): Sim {
    const sim = new Sim(this.level(), options);
    sim.teleport(this.spawn, 0);
    return sim;
  }
}

/** The presses of a person hammering a button: `hz` times a second, each a bit early or late, held for part of the gap. */
export class Masher {
  private next = 0;
  private until = 0;
  private readonly rng: Rng;
  private readonly gap: number;
  private readonly jitter: number;
  constructor(hz: number, seed = 1, jitter = 0.25) {
    this.rng = new Rng(seed);
    this.gap = 30 / hz;
    this.jitter = jitter;
  }
  /** Once per tick. */
  take(tick: number): { pressed: boolean; held: boolean } {
    const pressed = tick >= this.next;
    if (pressed) {
      const wait = this.gap * (1 + this.rng.range(-this.jitter, this.jitter));
      this.until = tick + wait * 0.5;
      this.next = Math.max(tick + 1, (this.next === 0 ? tick : this.next) + wait);
    }
    return { pressed, held: pressed || tick < this.until };
  }
}

export interface Doing {
  /** Stick direction in world space; leave out for a stick at rest. */
  yaw?: number;
  /** Stick deflection, 1 if left out. */
  push?: number;
  /** Buttons held down for the whole run. The first tick is a press if it was up before. */
  jump?: boolean; crouch?: boolean; attack?: boolean;
  /** Buttons hammered, in presses per second. */
  mash?: Partial<Record<'jump' | 'crouch' | 'attack', number>>;
  camYaw?: number;
  /** First tick after unpausing. */
  resumed?: boolean;
}

/** Drives a sim the way hands would: say what is held, and presses follow from it. */
export class Hands {
  readonly events: SimEvent[] = [];
  private readonly down = { jump: false, crouch: false, attack: false };
  private readonly mashers = new Map<string, Masher>();
  readonly sim: Sim;
  private readonly seed: number;
  constructor(sim: Sim, seed = 1) { this.sim = sim; this.seed = seed; }

  /** The input frame for the next tick of doing this. */
  frame(d: Doing): InputFrame {
    const f: InputFrame = { ...NO_INPUT, camYaw: d.camYaw ?? 0, resumed: d.resumed ?? false };
    if (d.yaw !== undefined) { const m = d.push ?? 1; f.moveX = Math.sin(d.yaw) * m; f.moveZ = Math.cos(d.yaw) * m; }
    for (const b of ['jump', 'crouch', 'attack'] as const) {
      const hz = d.mash?.[b];
      let pressed: boolean, held: boolean;
      if (hz !== undefined) {
        let m = this.mashers.get(b);
        if (!m) this.mashers.set(b, m = new Masher(hz, this.seed + b.length));
        ({ pressed, held } = m.take(this.sim.tick));
      } else {
        this.mashers.delete(b);
        held = d[b] === true;
        pressed = held && !this.down[b];
      }
      this.down[b] = held;
      f[b] = held;
      f[`${b}Pressed`] = pressed;
    }
    return f;
  }
  /** Do one thing for some ticks, or until `stop` says so. Returns how many ticks went by. */
  run(ticks: number, d: Doing | ((sim: Sim, i: number) => Doing) = {}, stop?: (sim: Sim) => boolean): number {
    for (let i = 0; i < ticks; i++) {
      this.events.push(...this.sim.step(this.frame(typeof d === 'function' ? d(this.sim, i) : { ...d, resumed: d.resumed === true && i === 0 })));
      if (stop?.(this.sim)) return i + 1;
    }
    return ticks;
  }
  /** Press and release. */
  tap(button: 'jump' | 'crouch' | 'attack', d: Doing = {}, ticks = 3): void { this.run(ticks, { ...d, [button]: true }); this.run(1, { ...d, [button]: false }); }
  glitched(id: string): boolean { return this.events.some(e => e.type === 'glitch' && e.id === id); }
}
