/**
 * North-east: a castle by somebody who was paid by the stair. The front door is painted on. Stairs go round the outside to a roof
 * terrace, where a man takes your star. The big tower is hollow; the thin one is out of reach; the moat has no bottom.
 */
import { lerp, TAU } from '../../math.ts';
import { dir, v } from '../geo.ts';
import { all, bend, bulge, jitter, lean, twist, type Brush } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

const Y = 1700;
/** The great staircase from the meadow: foot, heading, size. */
export const GRAND = { x: 5150, z: -2050, yaw: Math.atan2(1100, -2350), steps: 40, rise: 31.5, run: 66, w: 520 };
const KEEP = { x: 7000, z: -6750, w: 1900, d: 1500, h: 1280 };
/** The hole behind the picture of a door. */
const DOOR = { w: 360, h: 470 };
const SHAFT = { x: 9080, z: -7550, r: 640, h: 3700 };
const BELFRY = { x: 3880, z: -6900, top: Y + KEEP.h + 600 };
/** Glue at the foot of the hill, with the whole hill behind it: 11,300 and out of this universe in a few seconds. */
const GLUE = { x: 8650, z: -3968, y: 330 };
const MOAT = { x0: 5700, x1: 8100, z0: -5400, z1: -4800 };

export function land(w: World): void {
  w.land.plateau({ x: 7000, z: -6500, rx: 2450, rz: 2250 }, Y, 520, 160);
  w.land.pad(5400, -7800, 8400, -4600, Y, 260);
  // Keep the hill below the last steps of the staircase, which it would bury.
  const up = dir(GRAND.yaw), under = (along: number, y: number): { x: number; z: number; y: number } => ({ x: GRAND.x + up.x * along, z: GRAND.z + up.z * along, y });
  w.land.road([under(1500, 1000), under(2350, 1380), under(2760, 1560)], GRAND.w + 160, 180, null);
  w.land.plateau({ x: SHAFT.x, z: SHAFT.z, rx: 1000 }, Y, 420);
  w.land.pad(GLUE.x - 520, GLUE.z - 232, GLUE.x + 520, GLUE.z + 400, GLUE.y, 200); // up to a line of the grid, so that it is flat right to the wall
  w.land.hole(MOAT.x0, MOAT.z0, MOAT.x1, MOAT.z1);
  w.land.road([{ x: 6200, z: -4500 }, { x: 7000, z: -4550 }, { x: 7000, z: -5900 }], 420, 0, { mat: 'tiles', tint: [0.85, 0.8, 0.72] });
}

export function build(w: World): void {
  approach(w);
  moat(w);
  keep(w);
  shaft(w);
  belfry(w);
  // Courtyard furniture.
  p.pedestal(w.here(5560, -5760));
  w.star('castle-north', 5560, -5760, { floor: Y + 96, universe: { x: 0, z: -1 } });
  for (const [x, z] of [[5650, -4650], [8350, -4650], [8350, -5550]] as const) p.lamp(w.here(x, z, w.rng.range(0, 6)), 360);
  for (let i = 0; i < 5; i++) { const x = 7500 + i * 210; w.here(x, -5620 - (i % 2) * 60, 0.1 * i).with({ mat: 'leaves', tint: [0.8, 1, 0.8] }).box(120, 240 + i * 22, 120, { top: [0.5, 0.5] }); }
  w.crate(6400, -4600); w.crate(8250, -5750); w.crate(5500, -6300);
  p.fridge(w.here(5450, -5250, 0.7), 270, [0.9, 1, 0.9]);
  w.npc('orbiter', SHAFT.x + 2700, SHAFT.z, 0, { floor: Y + 1800, path: [v(SHAFT.x, Y + 1800, SHAFT.z)] }); // wide and low enough to be seen from the gate
  // A sheer face for the glue to be up against: a slab that goes deep into the hill.
  w.brush.at(GLUE.x, GLUE.y - 60, GLUE.z - 232 - 600).with({ mat: 'cliff', tex: 420, jag: 0.1 }).deform(jitter(5, 21)).box(920, 1150, 1200, { seg: [3, 3, 3], bottom: false }); for (const [x, r] of [[-620, 260], [640, 210]] as const) p.boulder(w.here(GLUE.x + x, GLUE.z - 180), w.rng, r, 'cliff');
  p.glueSpill(w.brush.with({ grime: 0 }).at(GLUE.x, GLUE.y, GLUE.z, -Math.PI / 2)); p.trafficCone(w.here(GLUE.x - 420, GLUE.z + 330, 0.3), 170);
  w.region('castle', 3900, 900, -9300, 10000, 7200, -3900);
}

function approach(w: World): void {
  const s = GRAND, g = w.ground(s.x, s.z) - 6, b = w.brush.at(s.x, g, s.z, s.yaw), L = s.steps * s.run, H = s.steps * s.rise, up = dir(s.yaw);
  b.with({ mat: 'brick', tex: 280 }).stairs(s.w, s.steps, s.rise, s.run, { slab: 110, risers: { mat: 'brickRed' } });
  for (const k of [-1, 1]) {
    b.with({ mat: 'marble' }).at(k * (s.w / 2 + 24), 0, 0).sweep([v(0, -80, -200), v(0, 0, -30), v(0, H, L)], /* rises out of the ground, or its foot is a wall for ankles */ [[-24, -110], [24, -110], [24, 70], [-24, 70]]);
    for (const z of [250, 1000, 1750, 2500]) b.with({ mat: 'marble' }).at(k * (s.w / 2 + 24), z / s.run * s.rise + 50, z).cyl(34, 26, 120, 7, { lid: { mat: 'gold' } });
  }
  for (const z of [700, 1350, 1950]) { const q = b.world(v(0, 0, z)), low = w.ground(q.x, q.z) - g - 100, hi = z / s.run * s.rise - 90; if (hi - low > 60) b.at(0, low, z).with({ mat: 'brickRed' }).box(s.w * 0.7, hi - low, 200, { top: [1.2, 1.1], bottom: false }); }
  // Landing that ties the last step to the hill.
  b.with({ mat: 'brick' }).at(0, H - 160, L + 190).box(s.w + 100, 160, 400);
  // Close to the banister, so that there is room to do as he does beside him.
  const q = { x: s.x - up.z * 208, z: s.z + up.x * 208 }; w.npc('looper', q.x - up.x * 80, q.z - up.z * 80, s.yaw + Math.PI, { scale: 1.5, path: [v(q.x, g, q.z), v(q.x + up.x * L, g + H, q.z + up.z * L)] });
  for (let i = 0; i < 3; i++) { const q = b.world(v(-120, (i * 12 + 5) * s.rise + 75, (i * 12 + 4.5) * s.run)); w.coin(q.x, q.y, q.z); }
}

function moat(w: World): void {
  const { x0, x1, z0, z1 } = MOAT, deep = 150, dark = (q: { y: number }): number => Math.max(0, (q.y - 900) / 800) ** 1.5;
  const b = w.brush.with({ mat: 'cliff', grime: 0, fade: dark });
  for (const [a, c, n] of [[v(x0, 0, z0), v(x1, 0, z0), v(0, 0, 1)], [v(x0, 0, z1), v(x1, 0, z1), v(0, 0, -1)], [v(x0, 0, z0), v(x0, 0, z1), v(1, 0, 0)], [v(x1, 0, z0), v(x1, 0, z1), v(-1, 0, 0)]] as const)
    b.quad(v(a.x, deep, a.z), v(c.x, deep, c.z), v(c.x, Y, c.z), v(a.x, Y, a.z), n, n.x ? 2 : 6, 5);
  b.with({ surface: 'void', mat: 'rubber', shade: 0 }).face([v(x0, deep, z0), v(x1, deep, z0), v(x1, deep, z1), v(x0, deep, z1)], v(0, 1, 0));
  // A kerb of stones, and a bridge that sags.
  for (let x = x0 + 60; x < x1; x += 150) for (const z of [z0 - 30, z1 + 30]) if (Math.abs(x - 7000) > 250) w.brush.at(x, Y - 20, z, x).with({ mat: 'rock' }).box(120, 60 + (x * 7) % 35, 80, { top: [0.8, 0.8], bottom: false });
  const planks = w.brush.with({ mat: 'planks', grime: 0 });
  const sag = (t: number): number => Y - 46 * Math.sin(t * Math.PI), deck = (t: number, x: number) => v(7000 + x, sag(t), lerp(z0 - 60, z1 + 60, t));
  for (let i = 0; i < 6; i++) { const a = i / 6, c = (i + 1) / 6; planks.with({ draw: false }).face([deck(a, -190), deck(a, 190), deck(c, 190), deck(c, -190)], v(0, 1, 0)); }
  for (let i = 0; i < 10; i++) { const t = (i + 0.5) / 10; planks.with({ collide: false }).at(7000 + (i % 3) * 9, Y - 24 - 46 * Math.sin(t * Math.PI), lerp(z0 - 60, z1 + 60, t), 0.03 * ((i % 3) - 1)).box(380, 24, 68); }
  for (const s of [-1, 1]) { for (const z of [z0 - 70, z1 + 70]) p.pole(w.brush.at(7000 + s * 215, Y, z), 260, 26, 'bark'); p.rope(w.brush, v(7000 + s * 215, Y + 180, z0 - 70), v(7000 + s * 215, Y + 180, z1 + 70), 60); }
  w.coinArc(v(7000, Y + 90, z0 - 40), v(7000, Y + 90, z1 + 40), -10, 2);
}

/** Missing: the one at the end of the back wall, where the stairs arrive, and two to the west, where people leave. */
function battlements(b: Brush, w: number, d: number, y: number, n: number): void {
  for (const s of [-1, 1]) {
    for (let i = 0; i < (s < 0 ? n - 1 : n); i++) b.at(lerp(-w / 2 + 60, w / 2 - 60, i / (n - 1)), y, s * (d / 2 - 28)).box(w / n * 0.52, 118, 56, { bottom: false });
    for (let i = 1; i < n - 2; i++) if (s > 0 || i < 3 || i > 4) b.at(s * (w / 2 - 28), y, lerp(-d / 2 + 60, d / 2 - 60, i / (n - 2))).box(56, 118, d / n * 0.55, { bottom: false });
  }
}
function tower(b: Brush, r: number, h: number, seed: number): void {
  const t = b.deform(all(bulge(h, 0.16), lean(0.03 * Math.sin(seed), 0.03 * Math.cos(seed * 2)), jitter(12, seed)));
  t.with({ mat: 'brick', tex: 300 }).at(0, -80, 0).lathe([[r, 0], [r * 0.92, h * 0.5], [r * 0.95, h + 80], [r * 1.22, h + 170], [r * 1.22, h + 300]], 9);
  t.with({ mat: 'roof', tex: 260 }).at(0, h + 215, 0).deform(bend(h * 0.7, 0.3 * Math.sin(seed * 3))).lathe([[r * 1.45, 0], [r * 0.7, r * 1.3], [0, r * 3]], 9);
  for (let i = 0; i < 3; i++) t.with({ mat: 'rubber', shade: 0.35, collide: false }).at(0, h * (0.4 + i * 0.2), 0, seed + i * 1.9).at(0, 0, r * 0.93).box(60, 130, r * 0.12, { bottom: false });
}

/**
 * Behind the front door, which is paint on paper. The great staircase points straight at it, so whoever goes up that backwards and does not end in the moat ends in here,
 * with somebody who was not expecting anybody. Out again by cannon: 270 is enough for the door.
 */
function parlour(w: World, b: Brush): void {
  const x = 330, h = 560, z0 = -14, z1 = -680, { w: dw, h: dh } = DOOR;
  b.at(0, 0, z0).with({ mat: 'planks', tint: [0.75, 0.45, 0.35] }).sheet(dw + 40, dh + 20);
  const wall = b.with({ mat: 'wallpaper', grime: 0, shade: 0.9, tex: 260 });
  wall.with({ mat: 'carpet', tint: [1, 0.55, 0.5] }).face([v(-x, 4, z0), v(x, 4, z0), v(x, 4, z1), v(-x, 4, z1)], v(0, 1, 0)); wall.with({ mat: 'planks', shade: 1.3 }).face([v(-x, h, z0), v(x, h, z0), v(x, h, z1), v(-x, h, z1)], v(0, -1, 0));
  wall.face([v(-x, 0, z1), v(x, 0, z1), v(x, h, z1), v(-x, h, z1)], v(0, 0, 1)); for (const s of [-1, 1]) wall.face([v(s * x, 0, z0), v(s * x, 0, z1), v(s * x, h, z1), v(s * x, h, z0)], v(-s, 0, 0));
  for (const [a, c, y] of [[-x, -dw / 2, 0], [dw / 2, x, 0], [-dw / 2, dw / 2, dh]] as const) wall.face([v(a, y, z0 - 12), v(c, y, z0 - 12), v(c, h, z0 - 12), v(a, h, z0 - 12)], v(0, 0, -1));
  // A throne, somebody next to it, and dinner.
  const dais = b.at(0, 4, z1 + 105); dais.with({ mat: 'marble', grime: 0 }).box(300, 34, 190); p.toilet(dais.at(0, 34, -10).with({ grime: 0 }).scale(1.35), [1.3, 1.1, 0.45]);
  for (const s of [-1, 1]) { p.pole(dais.at(s * 135, 0, -70), 400, 12, 'gold'); p.lamp(b.at(s * 290, 4, z0 - 120, s * -1.6), 240); } dais.with({ mat: 'flag', tint: [0.9, 0.3, 0.35], grime: 0, collide: false }).at(0, 390, -70).tilt(0.2).box(330, 10, 190);
  p.table(b.at(-215, 4, -330, Math.PI / 2), 210, 110, 84, { mat: 'planks' }); b.at(-215, 88, -330).with({ mat: 'pizza', tex: 120, grime: 0 }).cyl(48, 48, 8, 10); p.chair(b.at(-215, 4, -190, Math.PI), 130, [1, 0.6, 0.6]);
  const man = b.world(v(-195, 4, z1 + 90)), gun = b.world(v(150, 4, -415)); // its line goes through the door and between the posts of the bridge
  w.npc('watcher', man.x, man.z, 0, { floor: man.y }); w.cannon(gun.x, gun.z, -0.112, 0.1, 270, gun.y);
  for (const i of [-1, 0, 1]) { const c = b.world(v(i * 90, 4 + 75 + (i ? 0 : 60), z1 + 250)); w.coin(c.x, c.y, c.z); }
}

function keep(w: World): void {
  const k = KEEP, b = w.brush.at(k.x, Y, k.z), stone = b.deform(jitter(10, 7)).with({ mat: 'brick', tex: 300 });
  stone.box(k.w, k.h, k.d, { seg: [4, 3, 3], lid: { mat: 'tilesDark', tint: [1.4, 1.3, 1.2] }, bottom: false, skip: 'f' });
  // The front, in three pieces round a doorway that only looks like a picture of one: see `parlour`.
  for (const [x0, x1, y0] of [[-k.w / 2, -DOOR.w / 2, 0], [DOOR.w / 2, k.w / 2, 0], [-DOOR.w / 2, DOOR.w / 2, DOOR.h]] as const) stone.quad(v(x0, y0, k.d / 2), v(x1, y0, k.d / 2), v(x1, k.h, k.d / 2), v(x0, k.h, k.d / 2), v(0, 0, 1), x1 - x0 > 400 ? 2 : 1, 3);
  for (const s of [-1, 1]) b.with({ mat: 'brick', tex: 300 }).at(s * (k.w / 2 - 14), 0, k.d / 2 - 14).box(64, k.h - 4, 64, { bottom: false });
  parlour(w, b.at(0, 0, k.d / 2));
  battlements(b.with({ mat: 'brick' }), k.w, k.d, k.h, 9);
  // The front door: paint, a real knob, and a real doormat.
  const f = b.at(0, 0, k.d / 2 + 12).with({ collide: false }), paint = f.with({ collide: false, grime: 0.2 });
  paint.with({ mat: 'planks', tint: [0.75, 0.45, 0.35] }).face([v(-190, 0, 0), v(190, 0, 0), v(190, 330, 0), v(120, 450, 0), v(0, 500, 0), v(-120, 450, 0), v(-190, 330, 0)], v(0, 0, 1));
  for (const x of [-190, 190]) f.with({ mat: 'marble' }).at(x, 0, 0).box(50, 350, 50);
  f.with({ mat: 'marble' }).at(0, 500, 0).box(330, 60, 60);
  f.with({ mat: 'gold' }).at(110, 200, 0).ball(22, 22, 26, 7, 4); f.with({ mat: 'carpet', tint: [1, 0.9, 0.5] }).at(0, 0, 130).box(300, 14, 170);
  // Windows that look in on nothing.
  for (const [x, y] of [[-330, 640], [-300, 940], [310, 820], [640, 600], [0, 760]] as const) { f.with({ mat: 'marble' }).at(x, y, -4).box(150, 210, 30); paint.with({ mat: 'glass', tint: [0.5, 0.6, 0.8] }).at(x, y + 22, 18).box(106, 166, 6); }
  // Banner with nothing on it.
  for (const x of [-860, 860]) { paint.with({ mat: 'flag', tint: [0.9, 0.3, 0.35] }).at(x, 420, 20).box(180, 620, 8, { top: [1, 1] }); }
  // Four flights round the outside: west wall, back, east wall half way, and across.
  const step = b.with({ mat: 'tiles', tint: [0.95, 0.88, 0.78], tex: 200 }), side = { mat: 'brickRed' } as const;
  const rise = k.h / 40, flight = (x: number, z: number, yaw: number, y: number, n: number, run: number): void => step.at(x, y, z, yaw).stairs(250, n, rise, run, { under: y, risers: side });
  const wx = -k.w / 2 - 125, bz = -k.d / 2 - 125;
  flight(wx, k.d / 2 + 60, Math.PI, 0, 18, 84);
  step.at(wx, 0, bz - 20).box(250, 18 * rise, 220, { bottom: false });
  flight(wx + 130, bz, Math.PI / 2, 18 * rise, 22, 84);
  step.at(k.w / 2 + 78, 0, bz).box(254, k.h, 250, { bottom: false });
  for (let i = 0; i < 2; i++) { const t = (i + 1) / 3; w.coin(k.x + wx, Y + lerp(60, 17, 1 - t) + t * 18 * rise + 50, k.z + k.d / 2 - 60 - t * 1300); }
  for (let i = 0; i < 2; i++) w.coin(k.x + wx + 720 + i * 840, Y + 18 * rise + 100 + (590 + i * 840) / 84 * rise, k.z + bz);
  // Terrace: a table laid for nobody, and the man.
  const top = b.at(0, k.h, 0), roof = Y + k.h;
  p.table(top.at(-500, 0, -300, 0.2), 420, 170, 95, { mat: 'planks' }); for (const [x, z, a] of [[-620, -450, 0.2], [-420, -470, -0.1], [-520, -140, 3.3]] as const) p.chair(top.at(x, 0, z, a), 130);
  p.pole(top.at(700, 0, 520), 700, 24); top.with({ mat: 'flag', tint: [1, 0.85, 0.3], collide: false }).at(700, 470, 520, 1).at(150, 0, 0).box(300, 190, 6);
  // An awning, 172 high, on the line from the lift to the pink tower: under it every backwards jump is a short one, and the end of it is about 100. From there it is one more landing to the edge.
  for (const x of [860, 470, 80, -310]) for (const s of [-1, 1]) p.pole(top.at(x, 0, -44 + s * 172), 172, 13, 'metal');
  for (let i = 0; i < 10; i++) top.with({ mat: 'plaster', tint: i % 2 ? [1, 1, 1] : [0.95, 0.35, 0.4], grime: 0 }).at(-275 + i * 122, 172, -44).box(122, 14, 370, { top: [1, 0.96] });
  w.npc('thief', k.x + 60, k.z + 250, 0, { floor: roof, starId: 'terrace', path: [v(k.x - 700, roof, k.z - 480), v(k.x + 700, roof, k.z - 480), v(k.x + 700, roof, k.z + 420), v(k.x - 700, roof, k.z + 420)] });
  w.star('terrace', k.x + 60, k.z + 400, { floor: roof });
  tower(w.brush.at(k.x - 610, Y, k.z + k.d / 2 + 120), 210, 1650, 1); tower(w.brush.at(k.x + k.w / 2 + 90, Y, k.z + k.d / 2 + 60), 260, 2150, 2);
  tower(w.brush.at(k.x - 260, Y + k.h, k.z - k.d / 2 + 230), 200, 900, 3);
  // The lift: straight up into a low arch at terrace height.
  const lx = k.x + k.w / 2 + 280, lz = k.z - 60, a = w.brush.at(lx, roof, lz, Math.PI / 2);
  w.platform('lift', v(lx, Y + 6, lz), { type: 'path', points: [v(lx, Y + 6, lz), v(lx, roof - 4, lz)], ticksPerLeg: 130, pauseTicks: 70 }, q => {
    q.with({ mat: 'hazard', tex: 160 }).at(0, -34, 0).box(470, 34, 470, { lid: { mat: 'metal' } });
  });
  a.with({ mat: 'brick' }).at(0, -30, 0).arch(660, 330, 380, 500, 235, 5);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) w.brush.at(lx + x * 262, Y - 40, lz + z * 262).with({ mat: 'rust' }).box(38, k.h + (z * x > 0 ? 20 : 60), 38);
}

/** Hollow, 1200 across, no stairs. Too wide to wall-kick up honestly, exactly right for doing it on the first frame. */
function shaft(w: World): void {
  const { x, z, r, h } = SHAFT, b = w.brush.at(x, Y, z), n = 12, door = 0.0;
  const skin = b.deform(all(bulge(h, 0.1), twist(h, 0.25), jitter(14, 5))).with({ mat: 'brick', tex: 320 });
  const open = [door - 0.24, door + 0.24];
  for (const [y0, y1, from, to, m] of [[-120, 300, open[1]!, TAU + open[0]!, 11], [300, h, 0, TAU, n]] as const) skin.lathe(y0 < 0 ? [[r * 1.24, y0], [r * 1.2, y1]] : [[r * 1.2, y0], [r * 1.12, h * 0.35], [r * 1.1, h * 0.7], [r * 1.15, y1]], m, { from, to });
  skin.with({ mat: 'marble' }).lathe([[r * 1.17, 270], [r * 1.27, 280], [r * 1.27, 330], [r * 1.17, 345]], n);
  // Dark at the bottom, light at the top, and two broad stripes of light bars facing each other, east and west: those are the walls to kick, and one can see oneself pass the bars.
  const inner = w.brush.at(x, Y, z).with({ mat: 'tilesDark', tint: [1.3, 1.2, 1.35], tex: 320, grime: 0, fade: q => 0.4 + 0.6 * ((q.y - Y) / h) ** 1.4 }), sixth = TAU / 6, bar = 200;
  inner.lathe([[r, 0], [r, 300]], 11, { inward: true, from: open[1]!, to: TAU + open[0]! }); inner.lathe([[r, 300], [r, h * 0.36], [r, h * 0.68], [r, h]], n, { inward: true });
  // Painted on: a hand's breadth in front of the wall, so that no light comes through where the pieces meet.
  const bars = inner.with({ mat: 'plaster', jag: 0.02, shade: 1.15, fade: () => 1, collide: false });
  for (const from of [sixth, sixth * 4]) for (let y = 0, i = 0; y < h - 1; y += bar, i++) bars.with({ tint: i % 2 ? [1, 0.55, 0.3] : [1, 1, 0.92] }).lathe([[r - 7, y], [r - 7, Math.min(y + bar, h)]], 2, { inward: true, from, to: from + sixth });
  // One very big bulb, under a white ceiling.
  w.brush.at(x, Y + h + 150, z).with({ mat: 'gold', shade: 1.6, tint: [1, 1, 0.8], grime: 0, collide: false, smooth: true }).ball(85, 100, 85, 10, 7);
  // A trim over the joint above the door.
  inner.with({ mat: 'marble', collide: false, fade: () => 0.8 }).lathe([[r + 4, 274], [r - 12, 280], [r - 12, 320], [r + 4, 326]], n, { inward: true });
  // Doorway through the thickness of the wall.
  const a = open[0]! * r * 1.02, jamb = b.with({ mat: 'marble' });
  for (const s of [-1, 1]) jamb.at(s * -a + s * 18, -40, r * 1.09).box(46, 380, r * 0.32); jamb.at(0, 296, r * 1.09).box(-a * 2 + 80, 44, r * 0.34);
  b.with({ mat: 'tilesDark', grime: 0, shade: 0.8 }).at(0, -20, 0).cyl(r * 1.12, r * 1.12, 28, 12, { bottom: false });
  // Half a floor near the top; the other half is the way up.
  const y = h - 780, arc = Array.from({ length: 7 }, (_, i): readonly [number, number] => { const q = Math.PI / 2 + i / 6 * Math.PI; return [Math.sin(q) * (r + 8), Math.cos(q) * (r + 8)]; });
  b.with({ mat: 'planks', grime: 0 }).prism(arc, y - 40, y);
  w.star('shaft', x, z - 330, { floor: Y + y });
  for (let i = 0; i < 3; i++) w.coin(x + (i % 2 ? 380 : -380), Y + 500 + i * 740, z + 60);
  // Windows at the top, for people who come in some other way, and a hat.
  b.with({ mat: 'roof', tex: 300 }).at(0, h + 260, 0).deform(all(bend(1900, 0.55), jitter(20, 3))).lathe([[r * 1.6, -30], [r * 0.95, 480], [r * 0.4, 1250], [0, 1900]], 12);
  b.with({ mat: 'plaster', tint: [1, 0.97, 0.82], shade: 1.6, grime: 0 }).at(0, h + 228, 0).cyl(r * 1.5, r * 1.6, 6, 12);
  for (let i = 0; i < 6; i++) b.at(0, h - 30, 0, i / 6 * TAU + 0.3).at(0, 0, r * 1.06).with({ mat: 'brick' }).box(150, 300, 90);
  p.barrel(w.here(x - 180, z + 960, 1), 130); p.barrel(w.here(x + 210, z + 900, 2), 110, 'rust');
}

/** Across nothing from the terrace: 1900 out, 600 up. A person at 90 to 130 arrives just past the top of a jump, with the ledge in front of their nose. */
function belfry(w: World): void {
  const { x, z, top } = BELFRY, g = w.ground(x, z) - 150, h = top - g, b = w.brush.at(x, g, z), t = b.deform(all(lean(0.035, 0.012), twist(h, 0.2), bulge(h, -0.12)));
  t.with({ mat: 'plasterPink', tex: 330 }).box(430, h - 330, 430, { seg: [1, 5, 1], top: [0.92, 0.92], bottom: false });
  for (let i = 1; i < 5; i++) t.with({ mat: 'marble', collide: false }).at(0, h * i / 5.2, 0).box(470, 46, 470); // to look at only: hands would find them
  t.with({ mat: 'marble' }).at(0, h - 330, 0).box(470, 110, 470, { top: [1.4, 1.4] }); t.with({ mat: 'marble' }).at(0, h - 220, 0).box(680, 220, 680);
  const c = t.world(v(0, h, 0)), d = w.brush.at(c.x, c.y, c.z, 0.2);
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) d.at(i * 290, 0, k * 290).with({ mat: 'marble', collide: false }).cyl(34, 28, 430, 7);
  d.with({ mat: 'roof' }).at(0, 430, 0).deform(twist(500, 0.4)).cyl(440, 0, 520, 4); d.with({ mat: 'gold', smooth: true }).at(0, 210, 0).lathe([[150, 0], [110, 40], [90, 130], [40, 175], [0, 180]], 10);
  p.rope(d, v(0, 390, 0), v(0, 430, 0), 0, 8);
  w.star('belfry', c.x + 150, c.z + 90, { floor: c.y });
  w.coinArc(v(KEEP.x - KEEP.w / 2 - 60, Y + KEEP.h + 200, z), v(c.x + 420, c.y + 150, z), 320, 3);
}
