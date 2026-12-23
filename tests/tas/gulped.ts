/**
 * Who walks into a gulper, and where they end up. node tests/tas/gulped.ts [people=60] [which=south]
 * They walk in from anywhere, and after the time it takes to understand what has happened they either wait or hammer something, 6 to 8 presses a second:
 * one button, two, all three, or the direction keys as well. They go on hammering for a second or two after they are out.
 */
import { indexPU, NO_INPUT, type InputFrame, type LevelData } from '../../src/contracts.ts';
import { Rng, wrapAngle, yawOf } from '../../src/math.ts';
import { buildLevel } from '../../src/level/index.ts';
import { Sim } from '../../src/sim/index.ts';

/** Roughly where they are. */
export const GULPERS: Record<string, readonly [x: number, z: number]> = { south: [-1150, 10620], shore: [9100, 8750], kitchen: [8600, 2500] };
export const KINDS = ['waits', 'one button', 'two buttons', 'three buttons', 'buttons and directions'] as const;
export interface Gulped { kind: (typeof KINDS)[number]; hz: number; presses: number; speed: number; universe: { x: number; z: number }; end: { x: number; y: number; z: number }; seconds: number }

export function gulped(level: LevelData, which: string, kind: Gulped['kind'], seed: number): Gulped | null {
  const sim = new Sim(level, { seed }), p = sim.player, rng = new Rng(seed * 977 + 5), hz = rng.range(6, 8);
  const [gx, gz] = GULPERS[which]!, near = (e: { pos: { x: number; z: number } }): number => Math.hypot(e.pos.x - gx, e.pos.z - gz);
  const mouth = sim.entities.filter(e => e.kind === 'npc' && e.variant === 'gulper').reduce((a, b) => (near(b) < near(a) ? b : a));
  // From wherever there is level ground and nothing in between.
  let from = 0, start = mouth.pos;
  for (let tries = 0; start === mouth.pos; tries++) {
    if (tries > 200) throw new Error(`Nobody can walk up to the gulper ${which}`);
    from = rng.range(-Math.PI, Math.PI);
    const d = rng.range(250, 600), x = mouth.pos.x + Math.sin(from) * d, z = mouth.pos.z + Math.cos(from) * d, f = sim.world.floorBelow(x, mouth.pos.y + 100, z);
    if (f && Math.abs(f.y - mouth.pos.y) < 40 && sim.raycast({ x, y: f.y + 80, z }, { ...mouth.pos, y: mouth.pos.y + 80 }) === null) start = { x, y: f.y, z };
  }
  sim.teleport(start, 0);
  const buttons = (['jump', 'crouch', 'attack'] as const).map(b => ({ b, r: rng.next() })).sort((a, b) => a.r - b.r).map(q => q.b), some = kind === 'one button' ? 1 : kind === 'two buttons' ? 2 : 3;
  let inside = -1, out = -1, next = Infinity, presses = 0, speed = 0, key = 0, held: { b: 'jump' | 'crouch' | 'attack'; until: number } | null = null, still = 0;
  const mashFor = rng.range(15, 60), react = rng.int(8, 22), pushes = rng.next() < 0.6;
  while (sim.tick < (inside < 0 ? 400 : 6000)) {
    const f: InputFrame = { ...NO_INPUT };
    const walk = (yaw: number): void => { f.moveX = Math.sin(yaw); f.moveZ = Math.cos(yaw); };
    if (inside < 0) walk(yawOf(mouth.pos.x - p.pos.x, mouth.pos.z - p.pos.z)); // straight in
    else {
      const mashing = kind !== 'waits' && sim.tick >= inside + react && (out < 0 || sim.tick < out + mashFor);
      if (mashing) {
        if (next === Infinity) next = sim.tick;
        if (sim.tick >= next) {
          next += (30 / hz) * rng.range(0.75, 1.25);
          if (kind === 'buttons and directions' && rng.next() < 0.5) { key = (key + rng.int(1, 3)) % 4; if (out < 0) presses++; } else { const b = buttons[rng.int(0, some - 1)]!; held = { b, until: sim.tick + 2 }; f[`${b}Pressed`] = true; if (out < 0) presses++; }
        }
        if (kind === 'buttons and directions') walk(wrapAngle((key * Math.PI) / 2));
      } else if (pushes && out < 0 && kind !== 'buttons and directions') walk(from + Math.PI);
      if (held && sim.tick < held.until) f[held.b] = true;
    }
    sim.step(f);
    if (inside < 0 && p.holderId !== null) inside = sim.tick;
    if (inside >= 0 && out < 0 && p.holderId === null) { out = sim.tick; speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z); }
    still = out > 0 && (p.grounded || p.swimming) && p.speed < 40 ? still + 1 : 0;
    if (still > 20) break;
  }
  if (inside < 0) return null; // walked past
  if (out < 0) throw new Error(`Never let go, seed ${seed}`);
  return { kind, hz, presses, speed, universe: { x: indexPU(p.pos.x), z: indexPU(p.pos.z) }, end: { ...p.pos }, seconds: (sim.tick - out) / 30 };
}

function main(): void {
  const [people = '60', which = 'south'] = process.argv.slice(2), n = Number(people), level = buildLevel();
  for (const kind of KINDS) {
    const all: Gulped[] = [];
    for (let seed = 1; all.length < n; seed++) { const g = gulped(level, which, kind, seed); if (g) all.push(g); }
    const away = all.filter(g => g.universe.x !== 0 || g.universe.z !== 0);
    const far = away.map(g => Math.abs(g.universe.x) + Math.abs(g.universe.z)).sort((a, b) => a - b), mid = <T>(l: T[]): T | undefined => l[l.length >> 1], speeds = all.map(g => Math.round(g.speed)).sort((a, b) => a - b);
    console.log(`${kind.padEnd(24)} ${away.length}/${n} in another universe; speed ${speeds[0]} / ${mid(speeds)} / ${speeds.at(-1)}, presses ${mid(all.map(g => g.presses).sort((a, b) => a - b))}, universes away ${far[0] ?? '-'} / ${mid(far) ?? '-'} / ${far.at(-1) ?? '-'}, down after ${mid(all.map(g => g.seconds).sort((a, b) => a - b))!.toFixed(1)} s`);
    if (kind === 'waits') console.log(`   ends at ${all.slice(0, 6).map(g => `${Math.round(g.end.x)},${Math.round(g.end.y)},${Math.round(g.end.z)}`).join('  ')}`);
  }
}
if (process.argv[1] === import.meta.filename) main();
