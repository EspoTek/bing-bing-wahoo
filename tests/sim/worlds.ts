/** A world with some of everything in it, and hands that do anything at all. */
import { NO_INPUT, type InputFrame, type NpcVariant } from '../../src/contracts.ts';
import { Rng } from '../../src/math.ts';
import type { Sim } from '../../src/sim/index.ts';
import { CAST } from '../../src/sim/entities/cast.ts';
import { TestWorld } from '../../src/sim/testkit.ts';

/** `detail` = terrain cells along one side. 100 is about as many triangles as the real level has. */
export function messyWorld(detail = 40): TestWorld {
  const t = new TestWorld(), rng = new Rng(7), half = 15000, cell = (half * 2) / detail;
  const h = (i: number, j: number): number => {
    const x = i * cell - half, z = j * cell - half, r = Math.hypot(x, z);
    if (r > 11000) return -1600;
    return 600 * Math.sin(x / 1700) * Math.cos(z / 1300) + (r < 2500 ? 0 : 300 * Math.sin(x / 500) + 200 * Math.sin(z / 370)) + (r > 9000 ? -(r - 9000) * 0.8 : 0);
  };
  const v = (i: number, j: number) => ({ x: i * cell - half, y: h(i, j), z: j * cell - half });
  for (let i = 0; i < detail; i++) for (let j = 0; j < detail; j++) t.quad(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j), (['default', 'default', 'default', 'slippery', 'ice', 'sticky', 'notSlippery'] as const)[(i * 7 + j * 3) % 7]);
  t.worldWalls(half, -2000, 60000).water(-half, half, -half, half, 0, -1600);
  for (let i = 0; i < detail * 6; i++) {
    const x = rng.range(-9000, 9000), z = rng.range(-9000, 9000), y = rng.range(-300, 1500), size = rng.range(80, 900);
    const kind = rng.int(0, 7);
    if (kind <= 2) t.box(x, y, z, size, rng.range(20, 900), rng.range(80, 900));
    else if (kind === 3) t.stairs(x, y, z, rng.int(4, 30), rng.range(20, 78), rng.range(30, 90));
    else if (kind === 4) t.paper(x, z, x + rng.range(-900, 900), z + rng.range(200, 900), y, 700);
    else if (kind === 5) t.ramp(x, y, z, size, rng.range(100, 1500), rng.range(100, 2500), rng.next() < 0.5 ? 'surf' : 'default');
    else if (kind === 6) t.ceiling(x, y + rng.range(100, 400), z, size, size);
    else t.floor({ x, y, z, size: size / 2, surface: (['bounce', 'lava', 'conveyor', 'void', 'verySlippery'] as const)[rng.int(0, 4)], push: { x: 9, y: 0, z: -5 } });
  }
  const at = () => ({ x: rng.range(-6000, 6000), y: 1700, z: rng.range(-6000, 6000) });
  const slab = () => new TestWorld().box(0, 0, 0, 500, 60, 500).tris;
  for (let i = 0; i < 12; i++) t.entity({ kind: 'crate', pos: { ...at(), y: 800 } }, { kind: 'coin', pos: at() }, { kind: 'star', id: `s${i}`, pos: at() });
  t.entity({ kind: 'star', id: 'elsewhere', pos: { x: 0, y: 300, z: 0 }, universe: { x: -1, z: 2 } }, { kind: 'cannon', pos: { x: 500, y: 0, z: 500 }, yaw: 1, pitch: 0.7, power: 120 });
  for (const type of ['path', 'spin', 'bob'] as const) {
    const pos = { ...at(), y: 500 };
    t.entity({ kind: 'platform', pos, variant: type, tris: slab(), meshes: [], motion: type === 'path' ? { type, points: [pos, { ...pos, y: 1500 }, { ...pos, x: pos.x + 2000, y: 900 }], ticksPerLeg: 60, pauseTicks: 10 } : type === 'spin' ? { type, radPerTick: 0.06 } : { type, amplitude: { x: 0, y: 400, z: 300 }, periodTicks: 90 } });
  }
  for (const variant of Object.keys(CAST) as NpcVariant[]) for (let i = 0; i < 2; i++) {
    const pos = { ...at(), y: 900 }, path = [[0, 0, 0], [900, 300, 100], [1100, 200, 1200], [-200, 100, 800]].map(([x, y, z]) => ({ x: pos.x + x!, y: pos.y + y!, z: pos.z + z! }));
    t.entity({ kind: 'npc', variant, pos: variant === 'orbiter' ? { ...pos, x: pos.x + 700 } : pos, yaw: 0, path, ...(variant === 'thief' ? { starId: `s${i}` } : {}) });
  }
  t.spawn = { x: 0, y: 700, z: 0 };
  return t;
}

/** Somebody small has the controller: holds things for random times, mashes, pauses. */
export class Chaos {
  private readonly rng: Rng;
  private yaw = 0;
  private push = 0;
  private left = 0;
  private readonly bias = { jump: 0.3, crouch: 0.3, attack: 0.1 };
  private last = { jump: false, crouch: false, attack: false };
  constructor(seed: number) { this.rng = new Rng(seed); }
  next(): InputFrame {
    const { rng, last } = this;
    if (this.left-- <= 0) {
      this.left = rng.int(2, 60);
      this.yaw = rng.range(-Math.PI, Math.PI);
      this.push = rng.next() < 0.2 ? 0 : rng.next() < 0.7 ? 1 : rng.next();
      this.bias.jump = rng.next(); this.bias.crouch = rng.next(); this.bias.attack = rng.next() * 0.5;
    }
    const f: InputFrame = { ...NO_INPUT, moveX: Math.sin(this.yaw) * this.push, moveZ: Math.cos(this.yaw) * this.push, resumed: rng.next() < 0.01 };
    for (const b of ['jump', 'crouch', 'attack'] as const) { f[b] = rng.next() < this.bias[b]; f[`${b}Pressed`] = f[b] && !last[b]; last[b] = f[b]; }
    return f;
  }
}

/** Every number the player and the entities have, checked and folded into one. */
export function fingerprint(sim: Sim): number {
  const p = sim.player;
  let h = 0;
  const add = (label: string, v: number): void => {
    if (!Number.isFinite(v)) throw new Error(`${label} is ${v} at tick ${sim.tick} (${p.action}, prev ${p.prevAction})`);
    h = (Math.imul(h, 31) + Math.floor(v * 1000) % 1000003) | 0;
  };
  add('x', p.pos.x); add('y', p.pos.y); add('z', p.pos.z); add('vx', p.vel.x); add('vy', p.vel.y); add('vz', p.vel.z);
  add('yaw', p.yaw); add('forward', p.forwardVel); add('stored', p.storedSpeed); add('chaos', p.chaos); add('floor', p.floorY);
  for (const e of sim.entities) { add(`${e.kind}.x`, e.pos.x); add(`${e.kind}.y`, e.pos.y); add(`${e.kind}.z`, e.pos.z); add(`${e.kind}.yaw`, e.yaw); }
  return h;
}
