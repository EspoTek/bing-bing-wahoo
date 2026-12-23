/**
 * South: an empty test map. Flat concrete, measuring textures, a blank building with a dark room in it, a tower, a ramp into the sky,
 * and a lot of crates. Somebody was going to build a level here.
 */
import { lerp } from '../../math.ts';
import { spline, v } from '../geo.ts';
import { all, bend, bulge, jitter, lean } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

const Y = 330, SLAB = { x0: -2400, x1: 3800, z0: 7000, z1: 10900 };
const HALL = { x0: -2100, x1: -300, z0: 8100, z1: 10440, h: 1500 };
const PIT = { x0: -1500, x1: -600, z0: 9600, z1: 10200 };
/** The indoor slide: under the roof hatch, down along the west wall. */
const CHUTE = { x: -1850 };
const TOWER = { x: 3150, z: 10250, h: 3600 };
const RAMP = { x: 1000, z: 8500, run: 3400, rise: 1300, w: 460 };

export function land(w: World): void {
  // The ground comes up to the slab all round, or its edge would be a wall as high as an ankle.
  w.land.pad(SLAB.x0 - 300, SLAB.z0 - 300, SLAB.x1 + 300, SLAB.z1 + 200, Y - 14, 420);
  w.land.hole(PIT.x0, PIT.z0, PIT.x1, PIT.z1);
}

export function build(w: World): void {
  slab(w); hall(w); tower(w); ramp(w); contraption(w);
  // ---- one crate and a plinth. A backflip from one crate ends 60 short, and mashing attack makes a heap two crates high.
  const b = w.brush.at(2950, Y, 9000, 0.3), high = 860;
  b.with({ mat: 'ice', surface: 'ice', grime: 0 }).deform(lean(0.008, -0.01)).box(300, high, 300, { lid: { mat: 'devGrey', surface: 'default' } }); // ice: nobody kicks off it
  w.star('plinth', 2947, 8992, { floor: Y + high });
  w.crate(2600, 8800, Y, 0.4);
  // ---- crates: as many as anybody could want
  for (const [x, z, a] of [[200, 7500, 0], [420, 7620, 0.5], [330, 7760, 0.2], [2700, 9700, 0.1], [2560, 10450, 1], [3500, 9500, 0.7], [-1980, 7750, 0.3]] as const) w.crate(x, z, Y, a);
  for (const [x, z, s, m] of [[2200, 7400, 300, 'planks'], [2540, 7480, 220, 'cardboard'], [2300, 7430, 180, 'planks'], [-2150, 7950, 260, 'metal']] as const) p.deadCrate(w.brush.at(x, x === 2300 ? Y + 300 : Y, z, x), s, m);
  // ---- the corner where somebody was practising: big blocks, a ball, a tree made of boxes
  const m = w.brush.with({ mat: 'devOrange', tex: 256, grime: 0 });
  for (const [x, z, s, y, a] of [[3250, 7550, 360, 0, 0.2], [3500, 7900, 220, 0, 0.9], [3230, 7560, 230, 360, 0.7], [2880, 7820, 150, 0, 1.2], [3480, 7380, 170, 0, 0]] as const) m.at(x, Y + y, z, a).box(s, s, s);
  m.at(3050, Y + 1250, 7700, 0.4).tilt(0.6, 0.5).box(260, 260, 260); m.with({ mat: 'hazard' }).at(3560, Y + 210, 8400).ball(210, 210, 210, 12, 8);
  p.roundTree(w.brush.with({ mat: 'cardboard' }).at(2750, Y, 7250), w.rng, 520, 220, [1, 1, 1]);
  // ---- people for scale: grey, flat
  for (const [x, z, a] of [[600, 7250, 0.2], [-300, 7850, -0.5], [2000, 10500, 2.8]] as const) {
    const f = w.brush.at(x, Y, z, a).with({ mat: 'devGrey', tex: 170 });
    for (const s of [-1, 1]) { f.face([v(-34, 0, 0), v(34, 0, 0), v(46, 118, 0), v(-46, 118, 0)], v(0, 0, s)); f.with({ collide: false }).face([v(-24, 124, 0), v(24, 124, 0), v(28, 158, 0), v(0, 172, 0), v(-28, 158, 0)], v(0, 0, s)); }
  }
  p.trafficCone(w.brush.at(-100, Y, 7100), 150); p.trafficCone(w.brush.at(1300, Y, 7120, 1), 150); p.trafficCone(w.brush.at(600, Y, 10650), 420); p.lamp(w.brush.at(-2250, Y, 10650, 2), 420); p.lamp(w.brush.at(3650, Y, 8900, -2), 420);
  w.here(2600, 10680, Math.PI).billboard(900, 480, 34, { mat: 'screen', tex: 480 });
  // ---- someone to be eaten by, looking at the end of the world
  w.npc('gulper', -1150, 10620, 0, { floor: Y });
  w.npc('slider', 1900, 8700, 0, { floor: Y, path: [v(1700, Y, 8900), v(2900, Y, 9200), v(2300, Y, 10200), v(700, Y, 9400)] });
  // ---- glue against the building: its wall gives way at 440, and there is a lot behind it
  p.glueSpill(w.brush.with({ grime: 0 }).at(-60, Y, 8950));
  // ---- a belt that carries whatever is put on it to a heap nobody has cleared up
  const belt = w.brush.with({ grime: 0 }).at(-1500, Y - 48, 7420); // let into the floor, so that people walk on to it belt.with({ mat: 'conveyor', surface: 'conveyor', push: v(13, 0, 0), tex: 200 }).at(0, 44, 0).box(1300, 14, 210, { skip: 'fb' });
  belt.with({ mat: 'metal' }).box(1300, 44, 170, { skip: 't' }); for (const s of [-1, 1]) belt.with({ mat: 'hazard', tex: 160 }).at(0, 30, s * 116).box(1330, 44, 18);
  for (const [x, y, z, a] of [[-740, 0, 7400, 0.3], [-690, 0, 7540, 1], [-735, 90, 7460, 0.6], [-610, 0, 7430, 0.1]] as const) p.deadCrate(w.brush.at(x, Y + y, z, a), 90, 'cardboard');
  w.coinLine(700, 7450, 980, 8250, 3);
  w.region('construct', SLAB.x0 - 200, 0, SLAB.z0 - 200, SLAB.x1 + 200, 5000, 13600);
}

function slab(w: World): void {
  const b = w.brush.with({ mat: 'concrete', grime: 0, tex: 600 }), s = SLAB, xs = [s.x0, -1500, -600, 600, 1900, 2700, s.x1], zs = [s.z0, 8100, 9000, 9600, 10200, s.z1];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const [x0, x1, z0, z1] = [xs[i]!, xs[i + 1]!, zs[j]!, zs[j + 1]!];
    if (x0 === PIT.x0 && z0 === PIT.z0) continue;
    const mat = x0 >= 2700 && z1 <= 8100 ? 'tilesDark' : (i * 3 + j) % 4 === 0 ? 'devGrey' : (i + j * 2) % 7 === 1 ? 'devOrange' : 'concrete';
    b.with({ mat, tex: mat === 'concrete' ? 600 : 256 }).face([v(x0, Y, z0), v(x1, Y, z0), v(x1, Y, z1), v(x0, Y, z1)], v(0, 1, 0));
  }
  const edge = b.with({ mat: 'hazard', tex: 160 });
  for (const [a, c, n] of [[v(s.x0, 0, s.z0), v(s.x1, 0, s.z0), v(0, 0, -1)], [v(s.x0, 0, s.z1), v(s.x1, 0, s.z1), v(0, 0, 1)], [v(s.x0, 0, s.z0), v(s.x0, 0, s.z1), v(-1, 0, 0)], [v(s.x1, 0, s.z0), v(s.x1, 0, s.z1), v(1, 0, 0)]] as const)
    edge.quad(v(a.x, Y - 90, a.z), v(c.x, Y - 90, c.z), v(c.x, Y, c.z), v(a.x, Y, a.z), n);
}

/** Outside: nothing at all. Inside: a slide from the roof into a wall, a hole, and a shelf; and a room with the light off. */
function hall(w: World): void {
  const { x0, x1, z0, z1, h } = HALL, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, t = 60, b = w.brush.at(cx, Y, cz).with({ mat: 'devGrey', tex: 256 });
  const inside = { mat: 'concrete', grime: 0, shade: 0.72, tex: 420 } as const, half = { x: W / 2 - t / 2, z: D / 2 - t / 2 };
  b.at(0, 0, -half.z, Math.PI).wall(W, h, t, [{ x: 600, y: 0, w: 380, h: 400, kind: 'open' }, { x: -380, y: 0, w: 170, h: 250, kind: 'open' }], inside);
  b.at(0, 0, half.z).wall(W, h, t, [{ x: 330, y: 420, w: 900, h: 560, kind: 'glass' }], inside);
  b.at(half.x, 0, 0, Math.PI / 2).wall(D - t * 2, h, t, [{ x: -530, y: 640, w: 340, h: 340, kind: 'glass' }], inside);
  b.at(-half.x, 0, 0, -Math.PI / 2).wall(D - t * 2, h, t, [], inside);
  // The roof, in four pieces round the hatch.
  const X0 = -W / 2 - 20, X1 = W / 2 + 20, Z0 = -D / 2 - 20, Z1 = D / 2 + 20, hx0 = CHUTE.x - cx - 210, hx1 = CHUTE.x - cx + 210, hz0 = 8150 - cz, hz1 = 8480 - cz;
  for (const [a, c, e, f] of [[X0, Z0, X1, hz0], [X0, hz1, X1, Z1], [X0, hz0, hx0, hz1], [hx1, hz0, X1, hz1]] as const) b.with({ mat: 'concreteDark', tex: 420 }).at((a + e) / 2, h, (c + f) / 2).box(e - a, 60, f - c, { lid: { mat: 'concrete' } });
  for (const s of [-1, 1]) b.with({ mat: 'hazard', tex: 160 }).at((hx0 + hx1) / 2 + s * 225, h + 60, (hz0 + hz1) / 2).box(30, 50, hz1 - hz0);
  // The dark room: walls, ceiling and floor of its own, all black. North-east quarter, its door is the small one.
  const d = { x0: -1230, x1: x1 - t, z0: z0 + t, z1: 9330, h: 520 }, black = w.brush.with({ mat: 'rubber', grime: 0, shade: 0.05, tex: 500, fade: q => 1 + 7 * Math.max(0, 1 - (q.z - d.z0) / 260) });
  const at = (x: number, y: number, z: number) => v(x, Y + y, z), door = { x0: cx + 380 - 85, x1: cx + 380 + 85, h: 250 };
  black.quad(at(d.x0, 1, d.z0), at(d.x1, 1, d.z0), at(d.x1, 1, d.z1), at(d.x0, 1, d.z1), v(0, 1, 0), 3, 4);
  black.quad(at(d.x0, d.h, d.z0), at(d.x1, d.h, d.z0), at(d.x1, d.h, d.z1), at(d.x0, d.h, d.z1), v(0, -1, 0));
  black.quad(at(d.x0, 0, d.z1), at(d.x1, 0, d.z1), at(d.x1, d.h, d.z1), at(d.x0, d.h, d.z1), v(0, 0, -1)); black.quad(at(d.x0, 0, d.z0), at(d.x0, 0, d.z1), at(d.x0, d.h, d.z1), at(d.x0, d.h, d.z0), v(1, 0, 0), 4, 1); black.quad(at(d.x1 - 2, 0, d.z0), at(d.x1 - 2, 0, d.z1), at(d.x1 - 2, d.h, d.z1), at(d.x1 - 2, d.h, d.z0), v(-1, 0, 0), 4, 1);
  for (const [a, c, y] of [[d.x0, door.x0, 0], [door.x0, door.x1, door.h], [door.x1, d.x1, 0]] as const) black.quad(at(a, y, d.z0 + 2), at(c, y, d.z0 + 2), at(c, d.h, d.z0 + 2), at(a, d.h, d.z0 + 2), v(0, 0, 1));
  // Its outside, seen from the hall, and its flat roof.
  const skin = w.brush.with({ ...inside, mat: 'devOrange', tex: 256 });
  skin.quad(at(d.x0 - 40, 0, d.z0 - 10), at(d.x0 - 40, 0, d.z1 + 40), at(d.x0 - 40, d.h + 30, d.z1 + 40), at(d.x0 - 40, d.h + 30, d.z0 - 10), v(-1, 0, 0)); skin.quad(at(d.x0 - 40, 0, d.z1 + 40), at(d.x1, 0, d.z1 + 40), at(d.x1, d.h + 30, d.z1 + 40), at(d.x0 - 40, d.h + 30, d.z1 + 40), v(0, 0, 1));
  skin.quad(at(d.x0 - 40, d.h + 30, d.z0 - 10), at(d.x1, d.h + 30, d.z0 - 10), at(d.x1, d.h + 30, d.z1 + 40), at(d.x0 - 40, d.h + 30, d.z1 + 40), v(0, 1, 0));
  w.npc('watcher', -480, 9180, Math.PI, { floor: Y + 1 });
  p.chair(w.brush.with({ shade: 0.06, grime: 0 }).at(-900, Y, 9100, 2.6), 130);
  // In through the hatch in the roof, down an indoor slide, and into the far wall: all of that speed, pointing nowhere...
  const q0 = CHUTE, chute = w.brush.with({ mat: 'metal', surface: 'verySlippery', grime: 0, shade: 0.9, tex: 256 });
  const line = [v(q0.x, Y + 1745, 8010), v(q0.x, Y + 1180, 8500), v(q0.x, Y + 640, 8980), v(q0.x, Y + 285, 9330), v(q0.x, Y + 218, 9490)]; // never steeper further down, or people fly off it
  // A tray at the end of it: you fly off, meet the wall, and come back to the tray in a heap. Heaps bounce, and a bounce is all it takes.
  w.brush.with({ mat: 'devOrange', grime: 0 }).at(q0.x, Y + 170, 9600).box(520, 46, 260); for (const k of [-1, 1]) w.brush.with({ mat: 'metal', grime: 0 }).at(q0.x + k * 230, Y, 9600).box(26, 170, 26);
  // The start sticks out over the edge of the roof: two steps up and a walk along a plank.
  const up = w.brush.with({ mat: 'metal', grime: 0, tex: 256 }).at(0, Y + h + 60, 0); up.at(-1740, 140, 7940).box(680, 46, 150); up.at(-1470, 0, 8055).box(140, 124, 80); up.at(-1470, 0, 8135).box(140, 62, 80);
  for (const x of [-2050, -1430]) up.at(x, -1560, 7900).box(30, 1700, 30);
  chute.sweep(spline(line, 3), [[-200, -40], [200, -40], [200, 90], [168, 90], [160, 0], [-160, 0], [-168, 90], [-200, 90]], { caps: false });
  for (const z of [8700, 9150]) for (const x of [q0.x - 180, q0.x + 180]) w.brush.with({ mat: 'metal', grime: 0 }).at(x, Y, z).box(26, z < 9000 ? 1100 : 500, 26);
  w.brush.with({ mat: 'hazard', grime: 0, tex: 200, collide: false }).at(q0.x, Y + 30, z1 - t - 3).box(420, 420, 6);
  // ... come off that wall like a sack, get up facing the shelf, and cross the hole.
  const q = PIT, dark = (o: { y: number }): number => Math.max(0, (o.y - 90) / 240) ** 1.4, sides = w.brush.with({ mat: 'devGrey', grime: 0, fade: dark });
  for (const [a, c, n] of [[v(q.x0, 0, q.z0), v(q.x1, 0, q.z0), v(0, 0, 1)], [v(q.x0, 0, q.z1), v(q.x1, 0, q.z1), v(0, 0, -1)], [v(q.x0, 0, q.z0), v(q.x0, 0, q.z1), v(1, 0, 0)], [v(q.x1, 0, q.z0), v(q.x1, 0, q.z1), v(-1, 0, 0)]] as const)
    sides.quad(v(a.x, 15, a.z), v(c.x, 15, c.z), v(c.x, Y, c.z), v(a.x, Y, a.z), n, 3, 3);
  w.brush.with({ mat: 'rubber', shade: 0, surface: 'void' }).face([v(q.x0, 15, q.z0), v(q.x1, 15, q.z0), v(q.x1, 15, q.z1), v(q.x0, 15, q.z1)], v(0, 1, 0));
  const shelf = w.brush.at(-465, Y + 560, 9750).with({ mat: 'devOrange', grime: 0 }); shelf.box(270, 60, 800, { lid: { mat: 'carpet' } }); p.sofa(shelf.at(40, 60, 180, -1.5), [0.7, 0.7, 0.75], 240); p.pole(shelf.at(60, 60, -260), 200, 9); shelf.with({ mat: 'gold' }).at(60, 250, -260).cyl(60, 34, 70, 8);
  w.star('sack', -490, 9760, { floor: Y + 620 });
  // Fire stairs to the roof, on the outside, for the view.
  w.brush.at(x0 - 110, Y, z0 + 150).with({ mat: 'rust', tex: 220 }).stairs(200, 24, 62.5, 70, { slab: 40 }); w.brush.at(x0 - 110, Y + h - 40, z0 + 1920).with({ mat: 'rust' }).box(210, 40, 260);
  for (let i = 0; i < 4; i++) w.brush.at(x0 - 110, Y - 10, z0 + 500 + i * 400).with({ mat: 'rust' }).box(26, (350 + i * 400) / 70 * 62.5 - 30, 26);
  p.toilet(w.brush.at(cx + 500, Y + h + 60, cz - 500, 0.6)); p.tv(w.brush.at(cx - 300, Y + h + 60, cz + 500, 2.4), 240); w.coin(cx + 500, Y + h + 240, cz - 500);
  w.coin(x0 - 110, Y + 62.5 * 12 + 75, z0 + 150 + 70 * 11.5);
}

function tower(w: World): void {
  const t = TOWER, b = w.brush.at(t.x, Y, t.z, 0.12).deform(all(bend(t.h * 2, 0.07), bulge(t.h, -0.05))).with({ mat: 'concrete', tex: 420 });
  b.box(640, t.h, 640, { seg: [1, 6, 1], bottom: false, top: [0.94, 0.94], lid: { mat: 'devOrange', tex: 256 } });
  for (const y of [900, 1800, 2700]) b.with({ mat: 'hazard', collide: false }).at(0, y, 0).box(638, 46, 638, { bottom: false });
  const top = b.world(v(0, t.h, 0)), d = w.brush.at(top.x, top.y, top.z);
  p.pole(d.at(-220, 0, -220), 560, 14, 'metal'); d.with({ mat: 'hazard', collide: false }).at(-220, 520, -220).ball(40, 40, 40, 8, 5); p.fridge(d.at(170, 0, -170, 0.5), 240);
  w.star('tower', top.x, top.z, { floor: top.y });
  for (let i = 0; i < 2; i++) w.coin(t.x - 420, Y + 700 + i * 1300, t.z - 60);
}

function ramp(w: World): void {
  const r = RAMP, b = w.brush.at(r.x, Y - 2, r.z);
  b.with({ mat: 'devOrange', tex: 256, grime: 0 }).sweep([v(0, -20, 0), v(0, r.rise * 0.5 - 20, r.run * 0.5), v(0, r.rise - 20, r.run)], [[-r.w / 2, -24], [r.w / 2, -24], [r.w / 2, 20], [-r.w / 2, 20]]);
  { const low = 610; b.with({ mat: 'devOrange', tex: 256, grime: 0 }).ramp(r.w - 6, low, low / r.run * r.rise - 24, 40); } // solid where it is too low to walk under
  for (let i = 1; i < 6; i++) { const z = i * r.run / 5.6, y = z / r.run * r.rise - 40; for (const s of [-1, 1]) { const g = w.ground(r.x + s * 190, r.z + z) - Y - 60; b.at(s * 190, g, z).with({ mat: 'metal' }).box(26, y - g, 26); } b.at(0, y * 0.5, z).tilt(0, 0.7).with({ mat: 'metal', collide: false }).box(480, 16, 14); }
  for (let i = 0; i < 3; i++) w.coin(r.x, Y + lerp(0.3, 0.9, i / 2) * r.rise + 80, r.z + lerp(0.3, 0.9, i / 2) * r.run);
  // Under the high end of it: a tunnel, says the picture. A large man lies behind it, asleep, and whoever comes through comes down on him.
  p.paintedTunnel(w.brush.at(r.x, Y, 10700, Math.PI), 620, 520, [0.85, 0.9, 1]); w.npc('belly', r.x, 11060, Math.PI / 2, { scale: 1.25 });
  // A square of floor that was never attached to anything, a good deal further than anyone can jump.
  const x = r.x + 130, z = r.z + r.run + 2080, y = Y + r.rise + 120;
  w.brush.at(x, y - 60, z, 0.2).with({ mat: 'devOrange', grime: 0 }).box(780, 60, 780, { lid: { mat: 'devGrey' } }); p.deadCrate(w.brush.with({ grime: 0 }).at(x + 250, y, z + 230, 0.6), 130);
  w.star('runway', x, z, { floor: y });
}

/** Built by a child or an expert. */
function contraption(w: World): void {
  const b = w.brush.at(2150, Y, 8450, 0.7);
  p.bathtub(b.at(0, 95, 0), 420, 230, 150);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.at(x * 135, 75 + (x + z) * 8, z * 150).tilt(0, x * 1.57).with({ mat: 'rubber' }).cyl(75, 75, 44, 10, { lid: { mat: 'metal' } });
  b.at(0, 160, -260).tilt(-1.4).with({ mat: 'metal' }).cyl(95, 60, 200, 9); b.at(0, 160, -430).with({ mat: 'hazard' }).ball(70, 70, 70, 8, 5);
  p.chair(b.at(0, 125, -40), 150); p.fridge(b.at(60, 130, 130, 0.5).tilt(0.5), 170); p.pole(b.at(-90, 150, 100), 330, 7, 'metal'); b.at(-90, 440, 100).with({ mat: 'flag', collide: false }).at(75, 0, 0).box(140, 95, 4);
  for (let i = 0; i < 4; i++) b.at(260 + i * 85, 42, 180 - (i % 2) * 90, i).with({ mat: 'leaves', tint: [0.8, 1.3, 0.6], smooth: true }).ball(44, 42, 58, 8, 5);
  b.with({ mat: 'cardboard' }).at(-330, 0, -120, 0.4).deform(jitter(6)).box(190, 120, 150);
}
