/**
 * Hashes of the built level and of long runs of the sim, tick by tick, for proving that a refactor changes nothing: run before and after, then diff.
 *
 *   node tools/hash.ts [root of another copy of the project]
 *
 * Every bit counts, -0 included. Star hints do not. Random hands in the test world and next to every star, person and cannon of the island; takes a minute or two.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { InputFrame } from '../src/contracts.ts';
import type { Sim as SimType } from '../src/sim/index.ts';

const root = process.argv[2] ?? resolve(import.meta.dirname, '..');
const from = (path: string): Promise<unknown> => import(pathToFileURL(resolve(root, path)).href);
const { Sim } = await from('src/sim/index.ts') as typeof import('../src/sim/index.ts');
const { buildLevel } = await from('src/level/index.ts') as typeof import('../src/level/index.ts');
const { Chaos, messyWorld } = await from('tests/sim/worlds.ts') as typeof import('../tests/sim/worlds.ts');

const float = new Float64Array(1), bits = new Uint32Array(float.buffer);
let h = 0;
function add(v: unknown): void {
  if (typeof v === 'number') { float[0] = v; h = Math.imul(h ^ bits[0]!, 16777619); h = Math.imul(h ^ bits[1]!, 16777619) ^ (h >>> 13); return; }
  if (typeof v === 'object' && v !== null) {
    if (ArrayBuffer.isView(v)) { for (const x of v as Float32Array) add(x); return; }
    for (const [key, value] of Object.entries(v)) if (key !== 'hint') { add(key); add(value); }
    return;
  }
  for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
}
const say = (name: string): void => { console.log(`${name.padEnd(14)} ${(h >>> 0).toString(16).padStart(8, '0')}`); };

/** One or two buttons at a time, held or mashed, with a stick that stays where it is for a while. */
class Calm {
  private r: number;
  private left = 0;
  private yaw = 0;
  private push = 0;
  private plan: Record<string, number> = {};
  private t = 0;
  private down: Record<string, boolean> = {};
  constructor(seed: number) { this.r = seed * 2654435761 >>> 0; }
  private next01(): number { this.r = (Math.imul(this.r ^ (this.r >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return this.r / 4294967296; }
  next(): InputFrame {
    this.t++;
    if (this.left-- <= 0) {
      this.left = 6 + this.next01() * 50;
      this.push = this.next01() < 0.2 ? 0 : 1;
      if (this.next01() < 0.6) this.yaw = this.next01() < 0.3 ? this.yaw + Math.PI : this.next01() * 6.283;
      this.plan = {};
      for (const b of ['jump', 'crouch', 'attack']) if (this.next01() < (b === 'attack' ? 0.25 : 0.4)) this.plan[b] = this.next01() < 0.4 ? 0 : 3 + Math.floor(this.next01() * 5);
    }
    const o: Record<string, unknown> = { moveX: Math.sin(this.yaw) * this.push, moveZ: Math.cos(this.yaw) * this.push, camYaw: 0, resumed: this.next01() < 0.004 };
    for (const b of ['jump', 'crouch', 'attack']) {
      const every = this.plan[b], d = every === undefined ? false : every === 0 || this.t % every < every / 2;
      o[b] = d; o[`${b}Pressed`] = d && !this.down[b]; this.down[b] = d;
    }
    return o as unknown as InputFrame;
  }
}

function run(name: string, sim: SimType, seed: number, ticks: number, kick?: (tick: number) => void): void {
  const hands = seed % 2 ? new Chaos(seed) : new Calm(seed);
  h = 0;
  for (let i = 0; i < ticks; i++) {
    kick?.(i);
    const events = sim.step(hands.next()), p = sim.player;
    add([p.pos, p.vel, p.yaw, p.forwardVel, p.storedSpeed, p.chaos, p.floorY, p.actionTicks, p.actionArg, p.heldId ?? -1, p.holderId ?? -1, p.action, p.prevAction, p.grounded, [...p.glitches]]);
    for (const e of sim.entities) add([e.pos, e.yaw, e.state, e.data]);
    add(events);
  }
  say(name);
}

const level = buildLevel();
for (const [part, value] of Object.entries(level)) { h = 0; add(value); say(`level ${part}`); }

const messy = messyWorld().level();
for (let seed = 1; seed <= 24; seed++) run(`messy ${seed}`, new Sim(messy, { seed }), seed, 4000);
for (const [i, speed] of [-60, 90, -150, 300, 900, -4000, 12000, -60000, 250000].entries()) {
  const sim = new Sim(messy, { seed: i });
  run(`fast ${speed}`, sim, 200 + i, 2500, tick => { if (tick % 90 === 0) { sim.player.vel.y = Math.min(300, Math.abs(speed) / 8); sim.player.setForward(speed); } });
}
const stars = level.entities.flatMap(e => (e.kind === 'star' ? [e.id] : []));
for (const [i, e] of level.entities.filter(e => e.kind === 'star' || e.kind === 'npc' || e.kind === 'cannon').entries()) {
  const sim = new Sim(level, { seed: i, collected: i % 9 === 0 ? stars : [] });
  sim.teleport({ x: e.pos.x, y: e.pos.y + 20, z: e.pos.z + 150 }, i);
  run(`island ${i}`, sim, 300 + i, 1500, tick => { if (tick % 400 === 399) sim.player.setForward((i % 2 ? 1 : -1) * 40 * (1 + i % 11)); });
}
