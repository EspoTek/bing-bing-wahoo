/**
 * Numbers about the camera over every route, headless, in 20 s: how much of the time he is behind something, how long at most, camera inside geometry, way ahead not in sight, in-and-out, jumps.
 *
 *   HANDS=none|mouse [SEEDS=1,2] [OUT=file.json] node tools/camera-metrics.ts [name,name|all]
 *   TRACE=1 [FROM=tick] [TO=tick]    a line per tick instead
 *   SET="walls.close=3,camera.hop=2" with other numbers;  CAM=old/camera.ts  with another camera;  SNAP=copy/of/src  in another world, so that numbers stay comparable while the island is worked on
 *
 * Run it before and after touching src/shell/camera*.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { indexPU, TICK, UNIT, PU, wrapPU, type FrameView, type Vec3 } from '../src/contracts.ts';
const SNAP = process.env.SNAP ?? resolve(import.meta.dirname, '../src'), at = (p: string) => pathToFileURL(resolve(SNAP, p)).href;
const { buildLevel } = await import(at('level/index.ts')), { ROUTES } = await import(at('tas/index.ts')), { Fumble } = await import(at('tas/pilot.ts')), { Sim } = await import(at('sim/index.ts'));
const { ChaseCamera } = await import(pathToFileURL(resolve(process.env.CAM ?? resolve(import.meta.dirname, '../src/shell/camera.ts'))).href);
const { MashDetector } = await import('../src/shell/press-queue.ts');
if (process.env.SET) { const w = await import("../src/shell/camera-walls.ts"), c = await import("../src/shell/camera.ts"), s = await import("../src/shell/camera-shots.ts"), all: Record<string, any> = { walls: w.WALLS, camera: c.CAMERA, shots: s.SHOTS }; for (const p of process.env.SET.split(",")) { const [k, v] = p.split("="), [m, n] = k!.split("."); if (!(n! in all[m!])) throw new Error(p); all[m!][n!] = Number(v); } }
const HANDS = process.env.HANDS ?? 'none', SEEDS = (process.env.SEEDS ?? '1').split(',').map(Number), ASPECT = 16 / 9, SUB = 2;
const TRACE = process.env.TRACE, FROM = Number(process.env.FROM ?? 0), TO = Number(process.env.TO ?? 1e9);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const level = buildLevel();

export interface Row { name: string; frames: number; hidden: number; longest: number; half: number; inside: number; blind: number; moving: number; small: number; close: number; steep: number; pumps: number; yawSpikes: number; pitchSpikes: number; distSpikes: number; ms: number; hiddenAt: number[]; pumpAt: number[] }

function run(name: string, seed: number): Row {
  const sim = new Sim(level), route = ROUTES[name](seed), camera = new ChaseCamera(), open = new ChaseCamera(), mash = new MashDetector();
  // The same camera in a world without walls: what it does that this one does not is because of the walls.
  const nowhere = { ...{}, get tick() { return sim.tick; }, player: sim.player, entities: sim.entities, level, raycast: () => null };
  const row: Row = { name, frames: 0, hidden: 0, longest: 0, half: 0, inside: 0, blind: 0, moving: 0, small: 0, close: 0, steep: 0, pumps: 0, yawSpikes: 0, pitchSpikes: 0, distSpikes: 0, ms: 0, hiddenAt: [], pumpAt: [] };
  camera.yaw = open.yaw = level.spawn.camYaw;
  route.start(sim);
  let time = 0, streak = 0, last: { yaw: number; pitch: number; d: number } | null = null, extreme = 0, dir = 1, turnedAt = -1e9;
  const frame = (alpha: number, dt: number): FrameView => {
    const { pos, prevPos, yaw } = sim.player, q = (k: 'x' | 'y' | 'z') => prevPos[k] + (pos[k] - prevPos[k]) * alpha, x = q('x'), z = q('z');
    return { sim, dt, time, alpha, playerPos: { x: wrapPU(x) * UNIT, y: q('y') * UNIT, z: wrapPU(z) * UNIT }, playerYaw: yaw, camYaw: camera.yaw, universe: { x: indexPU(x), z: indexPU(z) }, paused: false };
  };
  const present = (alpha: number, dt: number, events: readonly unknown[]) => {
    time += dt;
    const f = frame(alpha, dt), p = f.playerPos;
    if (events.length) { camera.onEvents(events, f); open.onEvents(events, f); }
    const t0 = performance.now(), pose = camera.update(f, ASPECT); row.ms += performance.now() - t0;
    const free = open.update({ ...f, sim: nowhere }, ASPECT);
    if (sim.tick < 60) return; // falling out of the sky
    const T = (v: Vec3): Vec3 => ({ x: v.x / UNIT + f.universe.x * PU, y: v.y / UNIT, z: v.z / UNIT + f.universe.z * PU });
    const sy = Math.sin(pose.yaw), cy = Math.cos(pose.yaw), sp = Math.sin(pose.pitch), cp = Math.cos(pose.pitch), t = Math.tan(pose.fov * Math.PI / 360);
    const project = (v: Vec3) => { const rx = v.x - pose.x, ry = v.y - pose.y, rz = v.z - pose.z, flat = rx * sy + rz * cy, depth = flat * cp - ry * sp; return { depth, x: (-rx * cy + rz * sy) / (depth * t * ASPECT), y: (flat * sp + ry * cp) / (depth * t) }; };
    const inPicture = (v: Vec3) => { const s = project(v); return s.depth > 0.1 && Math.abs(s.x) < 1 && Math.abs(s.y) < 1; };
    const eye = T(pose), points: [number, number][] = [[1.45, 0], [0.95, 0], [0.5, 0], [1.05, 0.32], [1.05, -0.32]];
    let seen = 0;
    for (const [up, side] of points) { const v = { x: p.x - cy * side, y: p.y + up, z: p.z + sy * side }; if (inPicture(v) && sim.raycast(eye, T(v)) === null) seen++; }
    const first = sim.world.ray(eye.x, eye.y, eye.z, ...Object.values(T({ x: p.x, y: p.y + 1, z: p.z })) as [number, number, number], { visibleOnly: true });
    const inside = first !== null && !first.front, hidden = seen < 2, d = Math.hypot(pose.x - p.x, pose.y - p.y - 1, pose.z - p.z);
    row.frames++;
    if (hidden) { row.hidden++; streak++; row.longest = Math.max(row.longest, streak); if (streak === 1) row.hiddenAt.push(sim.tick); } else streak = 0;
    if (seen < 4) row.half++;
    if (inside) row.inside++;
    const { pos, prevPos } = sim.player, v = { x: pos.x - prevPos.x, y: pos.y - prevPos.y, z: pos.z - prevPos.z }, went = Math.hypot(v.x, v.y, v.z);
    let blind = false;
    if (went > 12) {
      row.moving++;
      const ahead = Math.min(8, went * UNIT * 15) / went, goal = { x: p.x + v.x * ahead, y: p.y + 0.8 + Math.max(v.y * ahead, -3), z: p.z + v.z * ahead };
      const far = Math.hypot(goal.x - pose.x, goal.y - pose.y, goal.z - pose.z) / UNIT, hit = sim.raycast(eye, T(goal));
      blind = !inPicture(goal) || (hit !== null && hit < far - 200);
      if (blind) row.blind++;
    }
    const size = 1.6 / (Math.max(0.3, project({ x: p.x, y: p.y + 0.8, z: p.z }).depth) * 2 * t);
    if (size < 0.07) row.small++;
    if (d < 1.6) row.close++;
    if (pose.pitch > 0.95) row.steep++;
    const pulled = Math.hypot(free.x - p.x, free.y - p.y - 1, free.z - p.z) - d, now = { yaw: pose.yaw, pitch: pose.pitch - free.pitch, d: pulled };
    if (last) {
      if (Math.abs(wrap(now.yaw - last.yaw)) / dt > 4) row.yawSpikes++;
      if (Math.abs(now.pitch - last.pitch) / dt > 2) row.pitchSpikes++;
      if (Math.abs(now.d - last.d) / dt > 12) row.distSpikes++;
      if (dir >= 0 ? pulled > extreme : pulled < extreme) extreme = pulled;
      if (Math.abs(pulled - extreme) > 0.8) { const w = pulled > extreme ? 1 : -1; if (w !== dir) { if (row.frames - turnedAt < 45 * SUB) { row.pumps++; row.pumpAt.push(sim.tick); } turnedAt = row.frames; dir = w; } extreme = pulled; }
    } else extreme = pulled;
    last = now;
    if (TRACE && alpha === 1 && sim.tick >= FROM && sim.tick <= TO) {
      const m = sim.player;
      console.log(`${sim.tick} ${m.action.padEnd(10)} f ${m.forwardVel.toFixed(0).padStart(5)} went ${went.toFixed(0).padStart(4)} at ${[pos.x, pos.y, pos.z].map(q => Math.round(q))} | yaw ${pose.yaw.toFixed(2)} pitch ${pose.pitch.toFixed(2)} fov ${pose.fov.toFixed(0)} d ${d.toFixed(2)} size ${(size * 100).toFixed(0)}% seen ${seen}/5${inside ? ' INSIDE' : ''}${blind ? ' blind' : ''} cam ${[pose.x, pose.y, pose.z].map(q => q.toFixed(1))}`);
    }
  };
  try {
    for (;;) {
      if (sim.tick > 12000) break;
      const input = route.next(sim);
      if (!input) break;
      mash.step(input.jumpPressed); camera.mashing = open.mashing = mash.mashing;
      if (HANDS === 'mouse') {
        const { vel, forwardVel } = sim.player, s = Math.hypot(vel.x, vel.z);
        if (s >= 8 && forwardVel >= -20 && !sim.player.action.startsWith('wall')) camera.turn(Math.max(-0.1, Math.min(0.1, wrap(Math.atan2(vel.x, vel.z) - camera.yaw) * 0.16)), 0);
        open.yaw = camera.yaw;
      }
      const events = sim.step(input);
      for (let i = 1; i <= SUB; i++) present(i / SUB, TICK / SUB, i === 1 ? events : []);
    }
  } catch (e) { if (!(e instanceof Fumble)) throw e; }
  return row;
}

const pct = (n: number, of: number) => (of ? (100 * n / of).toFixed(1) : '-').padStart(6);
const HEAD = 'route          s | hidden% longest(s)  half% | inside% | blind% | small% close% steep% | pumps/min | spikes/min yaw pitch dist |  ms';
const print = (r: Row) => { const min = r.frames / SUB / 30 / 60; console.log(`${r.name.padEnd(12)} ${(min * 60).toFixed(0).padStart(4)} | ${pct(r.hidden, r.frames)} ${(r.longest / SUB / 30).toFixed(2).padStart(8)}  ${pct(r.half, r.frames)} | ${pct(r.inside, r.frames)} | ${pct(r.blind, r.moving)} | ${pct(r.small, r.frames)} ${pct(r.close, r.frames)} ${pct(r.steep, r.frames)} | ${(r.pumps / min).toFixed(1).padStart(7)} | ${[r.yawSpikes, r.pitchSpikes, r.distSpikes].map(n => (n / min).toFixed(0).padStart(5)).join(' ')} | ${(r.ms / r.frames).toFixed(3)}${process.env.WHERE ? `  ${process.env.WHERE === 'pumps' ? r.pumpAt.slice(0, 20) : r.hiddenAt.slice(0, 12)}` : ''}`); };
const add = (name: string, rows: Row[]): Row => rows.reduce((a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, k === 'name' ? name : k === 'longest' ? Math.max(v as number, b.longest) : k === 'hiddenAt' || k === 'pumpAt' ? [...(v as number[]), ...(b[k as 'hiddenAt'])] : (v as number) + (b[k as keyof Row] as number)])) as unknown as Row);
const names = !process.argv[2] || process.argv[2] === 'all' ? Object.keys(ROUTES) : process.argv[2].split(',');
if (!TRACE) console.log(HEAD);
const rows: Row[] = [];
for (const n of names) { const all = SEEDS.map(s => run(n, s)), r = add(n, all); rows.push(r); if (!TRACE) print(r); }
if (!TRACE && rows.length > 1) print(add('ALL', rows));
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(rows));
