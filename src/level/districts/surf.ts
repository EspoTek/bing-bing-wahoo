/**
 * West: a gutter and three ramps hanging in the air over the sea, off the edge of the highland, from somebody's game of a different kind. A duck waits at the end.
 * The gutter is for people who have only just walked out along the board: fall into it anywhere and it carries them, and lets them go at the first ramp at twice a run.
 */
import { add, alongPath, mix, spline, v } from '../geo.ts';
import type { MaterialId, Vec3 } from '../../contracts.ts';
import { lerp, smoothstep, TAU } from '../../math.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

/** The bottom of the gutter, from right under the end of the board, straight at the near side of the first ramp: whoever comes down a bend leaves it along the outer wall. */
const GUTTER = [v(-11812, 2400, -820), v(-11897, 2267, -255), v(-11982, 2143, 310), v(-12067, 2034, 875), v(-12147, 1950, 1400)];
/** Ridge lines. Sides fall away at 60 degrees, so nothing ever lands on them. */
const RAMPS: { path: Vec3[]; mat: MaterialId; tint: readonly [number, number, number] }[] = [
  { path: [v(-12240, 1690, 1950), v(-12110, 1470, 3200), v(-12340, 1330, 4400)], mat: 'gum', tint: [1, 0.85, 1] },
  { path: [v(-12850, 1210, 5050), v(-13000, 1020, 6200), v(-12800, 960, 7200)], mat: 'ice', tint: [0.8, 1, 0.9] },
  { path: [v(-12250, 880, 7850), v(-12050, 760, 8800), v(-11850, 1000, 9800)], mat: 'devOrange', tint: [1, 0.8, 1.2] },
];
const BOARD = { x: -11700, z: -1560, y: 2560, yaw: -0.15 };
const DUCK = { x: -11200, z: 12500, s: 1900 };

export function land(w: World): void {
  w.land.plateau({ x: BOARD.x + 180, z: BOARD.z - 60, rx: 520 }, BOARD.y + 10, 200);
  // The edge of the cliff stays out of the gutter.
  w.land.shape((x, z, was) => { const { d, t } = alongPath(GUTTER, x, z), i = Math.min(Math.floor(t), GUTTER.length - 2); return lerp(Math.min(was, lerp(GUTTER[i]!.y, GUTTER[i + 1]!.y, t - i) - 260), was, 1 - (1 - smoothstep(560, 800, d)) * smoothstep(-1050, -800, z)); });
}

export function build(w: World): void {
  const gutter = spline(GUTTER, 4), narrow = (t: number): number => 1 - 0.3 * smoothstep(0.55, 1, t);
  w.brush.with({ mat: 'devOrange', surface: 'surf', grime: 0, tex: 256 }).sweep(gutter, [[-470, -90], [470, -90], [490, 300], [420, 300], [330, 95], [190, 20], [0, 0], [-190, 20], [-330, 95], [-420, 300], [-490, 300]], { caps: false, grow: narrow });
  for (const s of [-1, 1]) w.brush.with({ mat: 'hazard', surface: 'surf', grime: 0, tex: 200, collide: false }).sweep(gutter, [[s * 455 - 38, 296], [s * 455 + 38, 296], [s * 455 + 38, 312], [s * 455 - 38, 312]], { caps: false, grow: narrow });
  for (const i of [5, 9, 13]) { const c = gutter[i]!; w.coin(c.x, c.y + 85, c.z); }
  for (const r of RAMPS) {
    const path = spline(r.path, 4);
    w.brush.with({ mat: r.mat, tint: r.tint, surface: 'surf', grime: 0, tex: 256 }).sweep(path, [[-450, -780], [450, -780], [0, 0]]);
    // A stripe along the ridge, so that the edge reads from far away.
    w.brush.with({ mat: 'hazard', surface: 'surf', grime: 0, tex: 200, collide: false }).sweep(path, [[-26, -40], [26, -40], [0, 8]], { caps: false });
  }
  // Hoops over the gaps, coins on the line a fast body takes.
  [GUTTER, ...RAMPS.map(r => r.path)].forEach((path, i) => {
    const end = path.at(-1)!, next = RAMPS[i]?.path[0];
    if (!next) return;
    const m = add(mix(end, next, 0.5), v(0, 60, 0)), yaw = Math.atan2(next.x - end.x, next.z - end.z);
    w.brush.at(m.x, m.y, m.z, yaw).with({ mat: 'gold', grime: 0, collide: false }).tube(Array.from({ length: 13 }, (_, k) => v(Math.sin(k / 12 * TAU) * 420, Math.cos(k / 12 * TAU) * 420, 0)), 30, 5, { caps: false });
    w.coin(m.x, m.y, m.z);
  });
  { const c = RAMPS[0]!.path[1]!; w.coin(c.x - 180, c.y - 170, c.z); }
  // Diving board, along the course: whoever stands on it has all of it before them.
  const b = w.brush.at(BOARD.x, BOARD.y, BOARD.z, BOARD.yaw).with({ mat: 'planks' });
  for (let i = 0; i < 9; i++) b.with({ collide: false }).at(0, i * 3, -120 + i * 118, 0.02 * ((i % 3) - 1)).box(300, 26, 108);
  b.with({ draw: false }).at(0, -14, -176).tilt(0.0254).at(0, 14, 528).box(300, 26, 1060); // gaps between boards are for looking at
  for (const s of [-1, 1]) { p.pole(b.at(s * 160, 0, -100), 420, 20); b.at(s * 130, -30, 330).with({ mat: 'metal' }).box(26, 34, 900); }
  p.bunting(w.brush, b.world(v(-160, 400, -100)), b.world(v(160, 400, -100)), 30, 4);
  w.cannon(-10920, -1670, -2.2, 0.5, 90);
  // The duck. Its head is where you end up.
  const d = w.brush.at(DUCK.x, -110, DUCK.z, 2.5); p.duck(d, DUCK.s);
  const top = d.world(v(0, DUCK.s * 0.895, DUCK.s * 0.26));
  p.trafficCone(w.brush.with({ grime: 0 }).at(DUCK.x + 1500, -70, DUCK.z - 300, 0.4).tilt(0.5, 0.3), 230); // its hat, in the water
  w.star('duck', top.x, top.z, { floor: top.y });
  w.region('surf', -15000, -100, -3600, -11300, 5000, 9000); w.region('surf', -15000, -100, 9000, -9500, 5000, 15000);
}
