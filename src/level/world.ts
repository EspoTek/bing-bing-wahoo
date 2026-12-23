/** What the districts build into: the land, one big brush, and lists of everything that is not geometry. */
import type { CollisionTri, EntitySpawn, LevelMesh, NpcVariant, PlatformMotion, Region, Vec3, WaterBox } from '../contracts.ts';
import { lerp, Rng } from '../math.ts';
import { add, mix, v } from './geo.ts';
import { Sink, type Brush, type Look } from './kit.ts';
import { Land } from './terrain.ts';

/** How high the middle of a star and of a coin float over the floor they belong to. Crates, cannons and NPCs are placed by their feet. */
export const STAR_LIFT = 130;
export const COIN_LIFT = 75;

export class World {
  readonly land = new Land();
  readonly rng = new Rng(20261223);
  readonly entities: EntitySpawn[] = [];
  readonly waters: WaterBox[] = [];
  readonly regions: Region[] = [];
  private sink: Sink | null = null;

  bakeLand(): void {
    this.land.bake();
    this.sink = new Sink('island', this.land.ground);
    this.land.build(this.sink.brush());
  }
  get brush(): Brush {
    if (!this.sink) throw new Error('Building before the land was baked');
    return this.sink.brush();
  }
  get tris(): CollisionTri[] { if (!this.sink) throw new Error('No land yet'); return this.sink.tris; }
  meshes(): LevelMesh[] { if (!this.sink) throw new Error('No land yet'); return this.sink.meshes(); }
  ground(x: number, z: number): number { return this.land.ground(x, z); }
  /** A brush standing on the ground, `dy` above it. */
  here(x: number, z: number, yaw = 0, dy = 0): Brush { return this.brush.at(x, this.ground(x, z) + dy, z, yaw); }

  /** `floor` is the height of the floor the star floats over; left out, it is the ground. */
  star(id: string, x: number, z: number, o: { floor?: number; lift?: number; universe?: { x: number; z: number } } = {}): void {
    const pos = v(x, (o.floor ?? this.ground(x, z)) + (o.lift ?? STAR_LIFT), z);
    this.entities.push({ kind: 'star', id, pos, ...(o.universe ? { universe: o.universe } : {}) });
  }
  coin(x: number, y: number, z: number): void { this.entities.push({ kind: 'coin', pos: v(x, y, z) }); }
  /** Coins along the ground between two points. */
  coinLine(x0: number, z0: number, x1: number, z1: number, n: number): void {
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : i / (n - 1), x = lerp(x0, x1, t), z = lerp(z0, z1, t); this.coin(x, this.ground(x, z) + COIN_LIFT, z); }
  }
  /** Coins on the parabola of a jump: `rise` over the straight line in the middle. */
  coinArc(a: Vec3, b: Vec3, rise: number, n: number): void {
    for (let i = 0; i < n; i++) { const t = i / (n - 1), p = mix(a, b, t); this.coin(p.x, p.y + 4 * rise * t * (1 - t), p.z); }
  }
  crate(x: number, z: number, floor = this.ground(x, z), yaw = 0, variant = 'wood'): void { this.entities.push({ kind: 'crate', pos: v(x, floor, z), yaw, variant }); }
  npc(variant: NpcVariant, x: number, z: number, yaw: number, o: { floor?: number; scale?: number; path?: Vec3[]; starId?: string } = {}): void {
    const { floor, ...rest } = o;
    this.entities.push({ kind: 'npc', variant, pos: v(x, floor ?? this.ground(x, z), z), yaw, ...rest });
  }
  cannon(x: number, z: number, yaw: number, pitch: number, power: number, floor = this.ground(x, z)): void { this.entities.push({ kind: 'cannon', pos: v(x, floor, z), yaw, pitch, power }); }
  /** A thing that moves. `make` draws it round its own origin; its triangles and meshes stay in that local space. */
  platform(variant: string, pos: Vec3, motion: PlatformMotion, make: (b: Brush) => void, yaw = 0, look: Partial<Look> = {}): void {
    const sink = new Sink(variant, null, 1e6);
    make(sink.brush({ grime: 0, ...look }));
    this.entities.push({ kind: 'platform', pos, yaw, variant, tris: sink.tris, meshes: sink.meshes(), motion });
  }
  region(id: Region['id'], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    this.regions.push({ id, min: v(x0, y0, z0), max: v(x1, y1, z1) });
  }
  /** Points given as offsets from the ground. */
  over(points: readonly (readonly [number, number, number])[]): Vec3[] { return points.map(([x, up, z]) => add(v(x, this.ground(x, z), z), v(0, up, 0))); }
}
