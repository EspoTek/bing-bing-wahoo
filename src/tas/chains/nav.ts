/**
 * Finding one's way: what a person does by looking about. A* over the ground that feet can walk (and water arms can swim), from
 * wherever the player happens to be, in whichever universe, and then legs that follow it. Honest moves only.
 */
import { indexPU, PU, wrapPU, type LevelData, type Vec3 } from '../../contracts.ts';
import type { Sim } from '../../sim/index.ts';
import * as T from '../../sim/tuning.ts';
import type { Pilot, Plan, Spot } from '../pilot.ts';
import { xz } from '../pilot.ts';

const CELL = 150;
/** Feet snap up this much, and hop up this much. */
const STEP = 92, HOP = 215;
const BODY = [[150, 50], [110, 50], [60, 50]] as const;

interface Leg { y: number; hop: boolean; wet: boolean }

/** Bottomless places, with a wide berth: nobody walks along the edge of a moat if they can help it. */
const BERTH = 130;
const pits = new WeakMap<LevelData, { minX: number; maxX: number; minZ: number; maxZ: number }[]>();
function overPit(level: LevelData, x: number, z: number): boolean {
  let all = pits.get(level);
  if (!all) pits.set(level, all = level.tris.filter(t => t.surface === 'void').map(({ a, b, c }) => ({ minX: Math.min(a.x, b.x, c.x) - BERTH, maxX: Math.max(a.x, b.x, c.x) + BERTH, minZ: Math.min(a.z, b.z, c.z) - BERTH, maxZ: Math.max(a.z, b.z, c.z) + BERTH })));
  const wx = wrapPU(x), wz = wrapPU(z);
  return all.some(p => wx > p.minX && wx < p.maxX && wz > p.minZ && wz < p.maxZ);
}

/** Can somebody at `from` go straight to (x, z)? What it is like, or null. */
function straight(sim: Sim, from: Vec3, x: number, z: number, hops: boolean): Leg | null {
  const { world } = sim, d = Math.hypot(x - from.x, z - from.z), n = Math.max(1, Math.ceil(d / 60));
  let y = from.y, hop = false, wet = false;
  for (let i = 1; i <= n; i++) {
    const px = from.x + (x - from.x) * i / n, pz = from.z + (z - from.z) * i / n;
    let f = world.floorBelow(px, y + STEP, pz);
    if (hops) {
      const high = world.floorBelow(px, y + HOP, pz);
      if (high && high.y > y + STEP) { f = high; hop = true; }
    }
    if (!f || f.surface === 'lava' || (overPit(sim.level, px, pz) && !overPit(sim.level, from.x, from.z))) return null;
    const water = world.waterAt(px, f.y, pz), swimming = water !== null && f.y + 90 < water.surfaceY;
    const next = swimming ? water.surfaceY - 80 : f.y;
    if (!swimming && next > y - 20 && f.ny < T.SLIP_NY[f.surface] + 0.02) return null;
    wet ||= swimming;
    const at = Math.max(next, y - 40), wall = world.resolveWalls(px, at, pz, BODY);
    if (Math.hypot(wall.x - px, wall.z - pz) > 12) return null;
    const roof = world.ceilingAbove(px, next + 40, pz);
    if (roof && roof.y < next + 165) return null;
    y = next;
  }
  return { y, hop, wet };
}

/** Places to pass on the way from here to there, or null if feet cannot get there. */
export function findWay(sim: Sim, from: Vec3, goal: Vec3, most = 16000): Vec3[] | null {
  interface Node { at: Vec3; cost: number; guess: number; back: Node | null; hop: boolean; done: boolean }
  // The grid lies still, so that a staircase that can be found from one place can be found from all.
  const ox = indexPU(from.x) * PU, oz = indexPU(from.z) * PU, col = (x: number): number => Math.round((x - ox) / CELL), row = (z: number): number => Math.round((z - oz) / CELL);
  const key = (q: Vec3): string => `${col(q.x)},${row(q.z)},${Math.round(q.y / 250)}`;
  const left = (q: Vec3): number => Math.hypot(goal.x - q.x, goal.z - q.z);
  const start: Node = { at: { ...from }, cost: 0, guess: left(from), back: null, hop: false, done: false };
  const seen = new Map([[key(from), start]]), heap: Node[] = [start];
  const up = (i: number): void => { for (; i > 0; i = (i - 1) >> 1) { const p = (i - 1) >> 1; if (heap[p]!.guess <= heap[i]!.guess) return; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; } };
  const take = (): Node => {
    const top = heap[0]!, last = heap.pop()!;
    if (heap.length === 0) return top;
    heap[0] = last;
    for (let i = 0; ;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1]!.guess < heap[k]!.guess) k++; if (heap[i]!.guess <= heap[k]!.guess) break; [heap[i], heap[k]] = [heap[k]!, heap[i]!]; i = k; }
    return top;
  };
  for (let n = 0; heap.length > 0 && n < most; n++) {
    const node = take();
    if (node.done) { n--; continue; }
    node.done = true;
    if (left(node.at) < CELL * 1.5 && Math.abs(node.at.y - goal.y) < 260) {
      const path = [{ ...goal }];
      // Leave out everything that can be cut across.
      let here: Node | null = node;
      const nodes: Node[] = [];
      while (here) { nodes.push(here); here = here.back; }
      nodes.reverse();
      const way: Vec3[] = [];
      for (let i = 0; i < nodes.length - 1;) {
        let j = i + 1;
        while (j + 1 < nodes.length && j - i < 24 && !nodes[j + 1]!.hop) { const leg = straight(sim, nodes[i]!.at, nodes[j + 1]!.at.x, nodes[j + 1]!.at.z, false); if (!leg || Math.abs(leg.y - nodes[j + 1]!.at.y) > 60) break; j++; }
        way.push(nodes[j]!.at); i = j;
      }
      return [...way, ...path];
    }
    const cx = col(node.at.x), cz = row(node.at.z);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, x = ox + (cx + Math.round(Math.sin(a))) * CELL, z = oz + (cz + Math.round(Math.cos(a))) * CELL;
      const leg = straight(sim, node.at, x, z, false) ?? straight(sim, node.at, x, z, true);
      if (!leg) continue;
      const at = { x, y: leg.y, z }, cost = node.cost + Math.hypot(x - node.at.x, z - node.at.z) * (leg.wet ? 1.25 : 1) + (leg.hop ? 260 : 0), k = key(at), was = seen.get(k);
      if (was && was.cost <= cost) continue;
      const next: Node = { at, cost, guess: cost + left(at), back: node, hop: leg.hop, done: false };
      seen.set(k, next); heap.push(next); up(heap.length - 1);
    }
  }
  return null;
}

/**
 * Go there, over land and water, looking again whenever it does not work out. `y`: height of the place, if it is not simply the ground.
 * Fumbles when there is no way on foot.
 */
export function* roam(p: Pilot, to: Spot, o: { y?: number; near?: number; stop?: boolean; tries?: number } = {}): Plan {
  const { x, z } = xz(to), { near = 130, stop = false, tries = 7 } = o;
  const y = o.y ?? p.sim.world.floorBelow(x, 1e5, z)?.y;
  if (y === undefined) p.fumble(`Nothing to stand on at ${x}, ${z}`);
  let turn = p.rng.range(-Math.PI, Math.PI);
  for (let i = 0; i < tries; i++) {
    yield* calm(p);
    const floor = p.me.inWater ? p.pos.y : p.me.floorY;
    const way = findWay(p.sim, { x: p.pos.x, y: floor, z: p.pos.z }, { x, y, z });
    if (!way) {
      // Behind a cliff, in a hedge, wherever: push about until something gives.
      p.fumbles.push(`No way on foot to ${Math.round(x)}, ${Math.round(z)} from ${Math.round(p.pos.x)}, ${Math.round(p.pos.y)}, ${Math.round(p.pos.z)}`);
      yield* p.hold(80, { to: turn, mash: { jump: 3 } });
      turn += 2.4;
      continue;
    }
    yield* p.hold(p.rng.int(4, 10));
    if (yield* follow(p, way, near)) {
      if (stop) yield* p.stand();
      return;
    }
    // Hung up on a corner that looked further away. Not that way again.
    yield* p.hold(p.rng.int(25, 45), { to: turn });
    turn += 2.4;
  }
  p.fumble(`Lost on the way to ${Math.round(x)}, ${Math.round(z)}`);
}

/** Along the way. False when it is time to look again. */
function* follow(p: Pilot, way: readonly Vec3[], near: number): Plan<boolean> {
  for (const [i, q] of way.entries()) {
    const last = i === way.length - 1, close = last ? near : 110;
    let best = Infinity, since = 0;
    while (p.dist(q) > close) {
      const d = p.dist(q);
      if (d < best - 10) { best = d; since = 0; } else since++;
      if (p.me.action === 'ledgeHang') { yield* p.climb(); continue; }
      if (since > 70) return false;
      if (p.me.action === 'ragdoll' || p.me.holderId !== null) return false;
      if (p.me.swimming) { yield p.frame({ to: q, mash: { jump: 3 } }); continue; }
      if (since === 18 || since === 45 || (q.y > p.pos.y + STEP && d < 230 && p.me.grounded && p.speed < 26)) { yield* p.press('jump', { to: q }, 12); continue; }
      yield p.frame({ to: q, push: last && d < 260 ? Math.max(0.5, d / 260) : 1 });
    }
  }
  return true;
}
/** Hands off until nothing moves any more: standing, or floating. */
export function* calm(p: Pilot): Plan {
  const { me } = p, limp = (): boolean => ['ragdoll', 'bonk', 'respawn', 'getUp', 'poundLand', 'groundPound'].includes(me.action);
  yield* p.hold(3);
  let quiet = 0;
  yield* p.coming(() => { quiet = me.holderId === null && !limp() && (me.grounded || me.swimming) && p.speed < 40 ? quiet + 1 : 0; return quiet > 3; }, {}, 900);
}
