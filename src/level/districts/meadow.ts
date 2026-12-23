/**
 * The hub: where you are dumped. Rolling grass, the first star, the staircase that goes nowhere (and is the first glitch machine),
 * giant mushrooms, giant vegetables, a record player the size of a house, a fishing rod with a star on the hook.
 */
import { add, dir, mix, mul, spline, v } from '../geo.ts';
import { bend, jitter, lean } from '../kit.ts';
import * as p from '../props.ts';
import type { Vec3 } from '../../contracts.ts';
import type { World } from '../world.ts';

/** The staircase: foot, heading (up the stairs), and its size. The nail stands on the same line. */
export const STAIRS = { x: -850, z: 380, yaw: Math.atan2(-1, -0.12), steps: 40, rise: 34, run: 70, w: 700 };
export const SPAWN = { x: 420, z: 3050 };
/** On the way from the mattress to the mushrooms: whoever has just taken it has their star in the picture, and so has whoever lies on the mattress. */
export const FIRST = { x: 700, z: 1700 };
const RECORD = { x: 1500, z: -900 };
const ROD = { x: -1350, z: -2150 };

export function land(w: World): void {
  const { land } = w;
  land.plateau({ x: 0, z: 600, rx: 3000 }, 400, 1500);
  land.mound(-2600, 2900, 1100, 170); land.mound(2700, 2500, 1300, 210); land.mound(-900, -2500, 1200, 190); land.mound(2600, -300, 900, 130);
  land.plateau({ x: SPAWN.x, z: SPAWN.z, rx: 350 }, 455, 700);
  land.mound(FIRST.x, FIRST.z, 620, 190);
  land.plateau({ x: STAIRS.x, z: STAIRS.z, rx: 500 }, 400, 500);
  land.plateau({ x: 0, z: 0, rx: 520 }, 400, 400);
  land.plateau({ x: RECORD.x, z: RECORD.z, rx: 900 }, 410, 400);
  // Paths out of the hub, one to everything.
  const dirt = { mat: 'dirt' } as const, hub = { x: 0, z: 0 };
  const paths: (readonly { x: number; z: number }[])[] = [
    [{ x: SPAWN.x, z: SPAWN.z + 200 }, { x: 330, z: 2100 }, { x: 60, z: 900 }, hub], [{ x: SPAWN.x, z: SPAWN.z - 300 }, FIRST, { x: 1250, z: 1540 }],
    [hub, { x: 2300, z: 500 }, { x: 4600, z: 300 }, { x: 6600, z: 700 }],
    [{ x: 2300, z: 500 }, { x: 3900, z: -1000 }, { x: 5150, z: -2000 }],
    [hub, { x: 500, z: -2100 }, { x: 1500, z: -3700 }],
    [hub, { x: -1700, z: -700 }, { x: -3300, z: -2300 }],
    [{ x: STAIRS.x, z: STAIRS.z }, { x: -1900, z: 2300 }, { x: -3500, z: 3600 }],
    [{ x: SPAWN.x, z: SPAWN.z + 200 }, { x: 700, z: 4600 }, { x: 600, z: 6900 }],
    [{ x: 330, z: 2100 }, { x: 2600, z: 3600 }, { x: 5000, z: 5000 }, { x: 5900, z: 5700 }],
  ];
  for (const path of paths) land.road(path, 330, 120, dirt);
}

export function build(w: World): void {
  const { rng } = w;
  // ---- the first star: you see it, you walk to it
  w.star('first', FIRST.x, FIRST.z);
  w.coinLine(450, 2750, 645, 1960, 5);
  trails(w);
  staircase(w);
  mushrooms(w);
  record(w);
  fishingRod(w);
  p.pedestal(w.here(0, 0));
  w.star('far-far', 0, 0, { floor: w.ground(0, 0) + 96, universe: { x: 3, z: 2 } });
  // Flags in a ring round the empty pedestal, high enough not to hang in front of the camera.
  const poles = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2 + 0.3, x = Math.sin(a) * 640, z = Math.cos(a) * 640; p.pole(w.here(x, z).tilt(rng.range(-0.08, 0.08), rng.range(-0.08, 0.08)), 580); return v(x, w.ground(x, z) + 565, z); });
  poles.forEach((from, i) => p.bunting(w.brush, from, poles[(i + 1) % 6]!, 60, 9));
  // Looper on their own little flight of stairs, always in the corner of your eye.
  const l = { x: 3000, z: -2150, yaw: 0.9 }, up = dir(l.yaw), foot = w.here(l.x, l.z, l.yaw);
  foot.with({ mat: 'brick' }).stairs(280, 16, 36, 66, { under: 200, risers: { mat: 'brickRed' } });
  w.npc('looper', l.x - up.x * 90, l.z - up.z * 90, l.yaw + Math.PI, { scale: 1.5, path: [v(l.x, w.ground(l.x, l.z), l.z), add(v(l.x, w.ground(l.x, l.z) + 16 * 36, l.z), mul(up, 16 * 66))] });
  // Allotment of things that grew too much.
  for (const [x, z, h] of [[-2250, 3100, 620], [-2750, 3300, 480], [-2500, 2650, 380], [-3050, 2850, 700]] as const) p.carrot(w.here(x, z, rng.range(0, 6)), h);
  p.pumpkin(w.here(-1750, 3350), 330); p.pumpkin(w.here(-1300, 3650, 1), 210, [0.95, 0.75, 0.2]); p.pumpkin(w.here(-2850, 3900, 2), 260, [0.75, 0.9, 0.4]);
  p.carrot(w.here(-1500, 2750, 2), 330, 'plasterPink', [1, 0.75, 0.95]);
  w.coinArc(v(-2250, w.ground(-2250, 3100) + 560, 3100), v(-3050, w.ground(-3050, 2850) + 640, 2850), 200, 3);
  // A trampoline of a person, as far from the fishing rod as a pound on them carries (over 2,000 high), and one who slides about the hub without moving their legs.
  w.npc('belly', -2350, 1250, 1);
  w.npc('slider', -200, 1250, 0, { path: w.over([[-200, 0, 1250], [-650, 0, 1150], [-750, 0, 1650], [-250, 0, 1700]]) });
  // Tree clumps: canopies are floors.
  for (const [x, z, n] of [[1400, 3300, 4], [3300, 1500, 5], [-3300, 1500, 4], [400, -3000, 4], [3000, 3300, 4], [-2700, -500, 3]] as const) {
    for (let i = 0; i < n; i++) { const a = i * 2.4, r = 130 + i * 105, tx = x + Math.sin(a) * r, tz = z + Math.cos(a) * r; p.roundTree(w.here(tx, tz), rng, rng.range(420, 640), rng.range(210, 300), rng.pick([[1, 1, 1], [1.1, 1, 0.7], [0.8, 1.05, 0.8]])); }
  }
  p.signpost(w.here(230, 2400), [Math.PI + 0.7, -0.6, 1.9]);
  p.bench(w.here(760, 2700, -1.2)); p.fence(w.here(1150, 2650, 1.1), 700, rng); p.fence(w.here(-250, 2900, -1.25), 620, rng);
  // The spawn itself: a mattress, dropped from a height.
  const m = w.here(SPAWN.x, SPAWN.z + 260, 0.35);
  m.with({ mat: 'wallpaper', tint: [0.85, 0.9, 1], tex: 160 }).deform(jitter(8)).box(230, 34, 330, { seg: [2, 1, 3] });
  p.toilet(w.here(1000, 3420, -2.2));
  w.crate(-120, 2350); w.crate(1750, 300); w.crate(-700, 250);
  // Dominoes: too big to push.
  for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.17, x = 2300 + Math.sin(a) * 1300, z = -1500 + Math.cos(a) * 1300 - 900; w.here(x, z, a + Math.PI / 2, -30).tilt(i > 5 ? -0.45 : 0).with({ mat: 'tiles', tint: [0.96, 0.94, 0.9], tex: 260 }).box(210, 420, 52); }
}

function staircase(w: World): void {
  const s = STAIRS, g = w.ground(s.x, s.z), b = w.brush.at(s.x, g, s.z, s.yaw), top = s.steps * s.rise, length = s.steps * s.run;
  b.with({ mat: 'marble', tex: 300 }).stairs(s.w, s.steps, s.rise, s.run, { slab: 130, risers: { mat: 'tiles', tint: [0.75, 0.9, 1] } });
  // Kerbs, low enough to fall over.
  for (const k of [-1, 1]) b.with({ mat: 'brick' }).at(k * (s.w / 2 + 28), -10, 0).sweep([v(0, -66, -160), v(0, 0, 0), v(0, top, length)], [[-28, -120], [28, -120], [28, 62], [-28, 62]]);
  // Legs of the viaduct, no two alike.
  // The first fills the gate from wall to wall: a slot beside it caught people.
  for (const [i, z] of [900, 1500, 2050, 2560].entries()) {
    const under = z / s.run * s.rise - 120, at = b.world(v(0, 0, z)), low = w.ground(at.x, at.z) - g - 80;
    b.at(0, low, z).deform(lean(0, i % 2 ? 0.03 : -0.03)).with({ mat: i % 2 ? 'brick' : 'brickRed' }).arch(i === 0 ? 840 : s.w * 0.92, under - low + 30, 190, s.w * 0.52, (under - low) * 0.72, 5);
  }
  // The low arch. Its roof is flat and the stairs are not: 440 of headroom going in, about 200 coming out.
  const far = 15, oh = far * s.rise + 215;
  const gate = b.at(0, -60, far * s.run - 230).with({ mat: 'brick', tex: 280 });
  gate.arch(1080, oh + 260, 460, 820, oh + 60, 8);
  for (const k of [-1, 1]) for (const z of [-165, 0, 165]) gate.at(k * 470, oh + 260, z).box(100, 100, 95, { top: [0.85, 0.85] });
  gate.with({ mat: 'roof' }).at(0, oh + 260, 0).deform(bend(480, 0.3)).cyl(270, 0, 480, 7);
  // The top: a landing with nothing after it.
  const head = b.at(0, top, length + 330);
  head.with({ mat: 'marble' }).at(0, -130, 0).box(840, 130, 660);
  for (const x of [-380, 380]) { p.lamp(head.at(x, 0, 0, x > 0 ? -1.5 : 1.5), 330); head.with({ mat: 'brick' }).at(x, 0, -180).box(60, 70, 280); }
  head.at(0, -1000, 60).with({ mat: 'brickRed' }).box(300, 880, 300, { top: [1.7, 1.7], bottom: false });
  p.bench(head.at(-150, 0, -100, 2.6));
  // The nail, on the line of flight.
  const c = b.world(v(0, 0, length + 660 + 2100)), ground = w.ground(c.x, c.z), floor = g + top + 40, h = floor - ground;
  const nail = w.brush.at(c.x, ground, c.z, 2).with({ mat: 'metal', tex: 300 }).deform(bend(h * 1.6, 0.1));
  nail.with({ smooth: true }).lathe([[40, -100], [115, 420], [125, h - 260], [170, h - 90]], 10);
  nail.lathe([[170, h - 90], [430, h - 60], [450, h - 25], [430, h]], 14);
  nail.face(Array.from({ length: 14 }, (_, i) => v(Math.sin(i / 14 * Math.PI * 2) * 430, h, Math.cos(i / 14 * Math.PI * 2) * 430)), v(0, 1, 0));
  const tip = nail.world(v(0, h, 0));
  w.star('nail', tip.x, tip.z, { floor: tip.y });
  // Coins say where a person flying off the top backwards would go.
  w.coinArc(head.world(v(0, 120, 300)), v(tip.x, tip.y + 200, tip.z), 500, 7);
  w.coinLine(s.x + 400, s.z + 50, s.x + 100, s.z, 2);
  for (let i = 0; i < 4; i++) { const q = b.world(v(0, (i * 9 + 6) * s.rise + 75, (i * 9 + 5.5) * s.run)); w.coin(q.x, q.y, q.z); }
}

/** Coins from star to star, for people who were never told where anything is: from the first one to the mushrooms, and out of the hub to the village, the pond and the lake. */
function trails(w: World): void {
  w.coinLine(860, 1650, 1060, 1590, 2);
  // East: over the trampoline, along the road, on to the plaza, where the thief is.
  const up = (x: number, y: number, z: number): Vec3 => v(x, w.ground(x, z) + y, z);
  w.coinArc(up(3320, 420, 710), up(4350, 160, 340), 260, 4); w.coinLine(4750, 310, 6500, 680, 5); w.coinLine(6950, 670, 7750, 690, 3);
  // North: to the mountain. It goes on in mountain.ts.
  w.coinLine(110, -480, 470, -1950, 5); w.coinLine(640, -2330, 1420, -3570, 4);
  // West: to the jetty. It goes on in lake.ts.
  w.coinLine(-1060, 800, -1850, 2230, 5); w.coinLine(-2200, 2540, -3500, 3600, 5);
}

function mushrooms(w: World): void {
  // Round from the first star to the road to the village, each a jump higher than the one before. The first is a step, and its rim is bumped into, not got stuck under. The last
  // is low enough for its star to be in the picture from the mattress and from the first star, and the way on to it looks along the road.
  const list: [number, number, number, number, [number, number, number]][] = [
    [1250, 1540, 84, 230, [1, 0.45, 0.4]], [1110, 1030, 238, 250, [1, 0.8, 0.35]], [1480, 650, 360, 255, [0.75, 0.6, 1]], [2000, 590, 485, 260, [1, 0.5, 0.65]], [2520, 710, 615, 320, [1, 0.35, 0.3]],
  ];
  const tops = list.map(([mx, mz, h, r, tint], i) => {
    const b = w.here(mx, mz, i * 1.9);
    p.mushroom(b, h, r, { mat: 'plaster', tint, surface: 'notSlippery' }, 0.06); // feet hold on the rim: whoever makes the jump has made it
    const t = b.deform(bend(h, 0.06)).world(v(0, h, 0));
    // Spots, for scale.
    for (let k = 0; k < 5; k++) { const a = k * 1.3 + i; b.deform(bend(h, 0.06)).with({ mat: 'plaster', collide: false, grime: 0 }).at(Math.sin(a) * r * 0.68, h * 0.965, Math.cos(a) * r * 0.68, a).tilt(-0.28).ball(r * 0.16, h * 0.022 + 5, r * 0.16, 6, 2); }
    return t;
  });
  const last = tops[4]!;
  w.star('mushrooms', last.x, last.z, { floor: last.y });
  // A coin on every cap, and one in the air where a jump to the next one goes.
  for (let i = 0; i < 4; i++) { const a = add(tops[i]!, v(0, 80, 0)), b = add(tops[i + 1]!, v(0, 80, 0)), m = mix(a, b, 0.5); w.coin(a.x, a.y, a.z); w.coin(m.x, m.y + 110, m.z); }
  // Off the last one on to a trampoline, and on towards the village.
  p.mushroom(w.here(3250, 720), 150, 270, { mat: 'gum', surface: 'bounce' });
  p.mushroom(w.here(1450, 2250, 1), 260, 170, { mat: 'cheese' }); p.mushroom(w.here(1300, 2000, 3), 150, 110, { mat: 'cheese' });
}

/** A turntable you can ride. The arm is a ramp up to nothing much. */
function record(w: World): void {
  const { x, z } = RECORD, g = w.ground(x, z), b = w.brush.at(x, g, z, 0.5);
  b.at(120, -40, 60).with({ mat: 'planks', tint: [0.75, 0.5, 0.4], tex: 420 }).box(1900, 150, 1650, { lid: { mat: 'planks' }, seg: [1, 1, 1] });
  w.platform('record', v(x, g + 118, z), { type: 'spin', radPerTick: 0.02 }, k => {
    k.with({ mat: 'rubber', tint: [0.45, 0.45, 0.5], tex: 500 }).cyl(690, 690, 34, 20);
    k.with({ mat: 'pizza', tex: 420 }).at(0, 34, 0).cyl(235, 235, 6, 12); k.with({ mat: 'metal' }).at(0, 40, 0).cyl(26, 20, 90, 6);
    for (const r of [340, 470, 590]) k.with({ mat: 'rubber', tint: [0.8, 0.8, 0.85], collide: false }).at(0, 35, 0).lathe([[r + 12, 0], [r, 1]], 20);
    k.with({ mat: 'flesh', tint: [1, 0.8, 0.7] }).at(500, 34, 0).box(90, 60, 60);
  });
  // Its loudspeaker, on the line from the end of the ice slide over the hay: whoever comes off that at 70 to 100 with the stick held forward finds their hands on top of it (ledgeMagnet).
  const box = w.here(1285, -1665, 2.5, -30), front = box.at(0, 0, -153, Math.PI).with({ collide: false, grime: 0 }); // towards the hub
  box.with({ mat: 'rubber', tint: [0.75, 0.7, 0.8], tex: 400 }).box(400, 830, 300, { lid: { mat: 'planks', tint: [0.75, 0.5, 0.4] } });
  for (const [y, r] of [[250, 150], [560, 90]] as const) { front.with({ mat: 'metal' }).at(0, y, 0).tilt(-Math.PI / 2).cyl(r + 14, r, 12, 12, { bottom: false, lid: { mat: 'cardboard', shade: 0.6 } }); front.with({ mat: 'cardboard' }).at(0, y, 8).ball(r * 0.36, r * 0.36, 26, 8, 4); }
  w.coin(1285, w.ground(1285, -1665) + 880, -1665);
  const arm = b.with({ mat: 'metal', grime: 0, tex: 300 });
  arm.at(900, 110, -480).cyl(120, 95, 260, 9);
  // Solid from above only: it comes down to the record, and heads got wedged under it.
  const along = [v(900, 330, -480), v(860, 340, 100), v(640, 260, 420), v(480, 195, 470)];
  arm.with({ collide: false }).sweep(along, [[-55, -22], [55, -22], [55, 22], [-55, 22]]);
  for (let i = 0; i < 3; i++) { const a = along[i]!, c = along[i + 1]!, l = Math.hypot(c.x - a.x, c.z - a.z), side = v((c.z - a.z) / l * 55, 22, (a.x - c.x) / l * 55), other = v(-side.x, 22, -side.z); arm.with({ draw: false }).face([add(a, side), add(a, other), add(c, other), add(c, side)], v(0, 1, 0)); }
  arm.at(450, 118, 480, -1.2).tilt(-0.2).box(130, 70, 200);
  for (const [i, q] of [[-650, 640], [-520, 700]].entries()) b.with({ mat: 'metal' }).at(q[0]!, 110, q[1]!).cyl(55, 45, 60 + i * 30, 8);
}

/** Bait. */
function fishingRod(w: World): void {
  const b = w.here(ROD.x, ROD.z, 0.55), path = spline([v(0, -80, 0), v(0, 700, 90), v(0, 1500, 330), v(0, 2050, 800), v(0, 2180, 1250)], 3);
  b.with({ mat: 'planks', tint: [0.7, 0.45, 0.3] }).tube(path, 52, 7, { grow: t => 1 - 0.72 * t });
  b.with({ mat: 'cardboard' }).tube([v(0, -60, -8), v(0, 330, 32)], 78, 7);
  b.with({ mat: 'metal' }).at(95, 330, 40).tilt(0, 1.57).cyl(95, 95, 80, 10);
  const tip = b.world(v(0, 2170, 1250)), g = w.ground(tip.x, tip.z), hook = g + 1180;
  p.rope(w.brush, tip, v(tip.x, hook + 170, tip.z), 0, 4);
  w.brush.at(tip.x, hook, tip.z, 0.8).with({ mat: 'metal', grime: 0, collide: false }).tube(spline([v(0, 170, 0), v(0, 40, 0), v(0, -75, 40), v(0, -40, 110), v(0, 10, 112)], 3), 11, 5, { grow: t => (t > 0.95 ? 0.2 : 1) });
  w.star('bait', tip.x, tip.z + 6, { floor: g, lift: hook - g + 20 });
  for (let i = 0; i < 3; i++) w.coin(tip.x, g + 230 + i * 300, tip.z);
}
