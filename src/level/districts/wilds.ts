/** Everything between the districts: no ten seconds of walking without something that should not be there. */
import { TAU } from '../../math.ts';
import { hash3, spline, v } from '../geo.ts';
import { all, bend, bulge, jitter, lean, twist } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

/** Per rib: up 55 to the lip of the next one, then 45 more over a tread that leans outwards. A quarter step of up to 80 fits in under the 100 that feet snap to. */
const GRATER = { x: 5050, z: 2700, steps: 16, rise: 100, run: 80, lip: 45, yaw: 0.85 };

export function land(w: World): void {
  w.land.plateau({ x: GRATER.x, z: GRATER.z, rx: 600 }, 400, 600);
  w.land.mound(4300, 1300, 900, 170); w.land.mound(-4600, 2300, 900, 160); w.land.mound(3800, 5400, 1200, 230); w.land.mound(-2600, 5600, 1300, 240);
}

export function build(w: World): void {
  const { rng } = w;
  grater(w);
  // ---- west: bowling, for giants
  for (let i = 0; i < 10; i++) { const row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2), k = i - row * (row + 1) / 2, x = -5150 - row * 190, z = 1750 + (k - row / 2) * 210; if (i === 4) w.here(x + 60, z, 1, 60).tilt(1.5).with({ mat: 'plaster' }).lathe([[36, 0], [62, 90], [28, 210], [40, 270], [0, 300]], 6); else { const q = w.here(x, z); q.with({ draw: false }).cyl(50, 38, 295, 5, { bottom: false }); q.with({ mat: 'plaster', collide: false }).lathe([[36, -10], [62, 90], [28, 210], [40, 270], [0, 300]], 6); q.with({ mat: 'plaster', tint: [1, 0.3, 0.3], collide: false }).lathe([[34, 196], [34, 222]], 6); } }
  w.here(-4000, 1950, 0, 190).with({ mat: 'rubber', smooth: true, tint: [1.4, 1, 2] }).ball(200, 200, 200, 12, 8);
  // ---- north-west valley: camp
  w.here(-4350, -2750).with({ mat: 'lava', collide: false }).cyl(46, 0, 130, 6); for (let i = 0; i < 5; i++) w.here(-4350, -2750, i * 1.26, 20).at(0, 0, 60).tilt(0.5).with({ mat: 'log' }).box(26, 26, 150);
  for (const [x, z, a, t] of [[-4800, -2950, 0.9, [1, 0.6, 0.4]], [-3950, -3100, -0.5, [0.5, 0.7, 1]]] as const) { const q = w.here(x, z, a).with({ mat: 'plaster', tint: t }); for (const s of [-1, 1]) q.at(s * 95, 0, 0).tilt(0, s * 0.55).at(0, 0, 0).box(8, 230, 360); q.face([v(-100, 0, -175), v(100, 0, -175), v(0, 185, -175)], v(0, 0, -1)); }
  for (let i = 0; i < 4; i++) w.here(-4350, -2750, i * 1.5 + 0.4).at(0, 0, 230).tilt(0, Math.PI / 2).with({ mat: 'log' }).at(0, -80, 0).cyl(34, 34, 160, 6);
  // ---- east: telephone poles to the village
  const poles = [[2600, 90], [3500, -60], [4400, 30], [5300, 60], [6150, 260]].map(([x, z], i) => { const q = w.here(x!, z!, 1.5).tilt(rng.range(-0.06, 0.06), rng.range(-0.05, 0.05)); p.pole(q, 640, 20, 'bark'); q.at(0, 560, 0).with({ mat: 'bark' }).box(200, 20, 20); return { q, i }; });
  for (let i = 0; i + 1 < poles.length; i++) for (const s of [-90, 90]) p.rope(w.brush, poles[i]!.q.world(v(s, 585, 0)), poles[i + 1]!.q.world(v(s, 585, 0)), 45, 4);
  // A very big chair and table, laid for lunch.
  p.table(w.here(4400, 1250, 0.3), 1150, 800, 560, { mat: 'planks', tint: [1.2, 1, 0.8] }); p.chair(w.here(4250, 2000, Math.PI + 0.3), 1050, [1.2, 1, 0.8]); p.chair(w.here(3600, 1000, 1.7), 1050, [1.2, 1, 0.8]);
  const lunch = w.here(4400, 1250, 0.3, 560).with({ grime: 0 }); lunch.with({ mat: 'tiles' }).at(-120, 0, 60).cyl(170, 250, 30, 12); lunch.at(-120, 75, 60).with({ mat: 'flesh', tint: [0.7, 0.5, 0.45] }).ball(120, 60, 95, 9, 5); lunch.at(-20, 60, -10).with({ mat: 'marble' }).tilt(0.3, 1.2).cyl(18, 18, 190, 6);
  lunch.at(330, 0, -160).with({ mat: 'glass' }).cyl(75, 95, 230, 10); w.coin(4400, w.ground(4400, 1250) + 760, 1250); w.crate(4650, 1500);
  // ---- south-east: one car park space, one car; and chess
  const car = w.here(3650, 3750, 0.9); car.with({ mat: 'concreteDark', grime: 0 }).at(0, -40, 0).box(520, 60, 900); for (const s of [-1, 1]) car.with({ mat: 'plaster', collide: false, grime: 0 }).at(s * 235, 21, 0).box(14, 2, 760);
  const body = car.at(0, 20, 0).deform(all(bulge(260, 0.14), jitter(7))); body.at(0, 50, 0).with({ mat: 'plaster', tint: [0.45, 0.75, 0.6] }).box(270, 110, 620, { seg: [1, 1, 3], top: [0.95, 0.97] }); body.at(0, 160, -30).with({ mat: 'glass' }).box(230, 105, 320, { top: [0.78, 0.7] }); body.at(0, 264, -30).with({ mat: 'plaster', tint: [0.45, 0.75, 0.6] }).box(190, 16, 235);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) car.at(x * 120, 72, z * 190).tilt(0, x * 1.57).with({ mat: 'rubber' }).cyl(56, 56, 46, 9, { lid: { mat: 'metal' } });
  car.at(0, 20 + 160, 330).tilt(-0.9).with({ mat: 'carpet' }).box(200, 8, 140); p.trafficCone(w.here(3350, 4150), 170);
  for (const [i, [x, z]] of ([[2500, 5200], [3000, 5600], [2350, 5950], [3500, 6050]] as const).entries()) { const q = w.here(x, z, i).with({ mat: i % 2 ? 'marble' : 'rubber', tint: i % 2 ? [1, 1, 1] : [1.2, 1.1, 1] }).deform(lean(0.05 * (i % 3 - 1), 0.03)), h = 420 + i * 60; q.with({ draw: false }).lathe([[h * 0.24, -40], [h * 0.24, h * 0.09], [h * 0.1, h * 0.2], [h * 0.12, h * 0.9], [0, h]], 6); q.with({ collide: false }).lathe([[h * 0.24, -40], [h * 0.24, h * 0.08], [h * 0.1, h * 0.26], [h * 0.075, h * 0.62], [h * 0.16, h * 0.7], [h * 0.06, h * 0.76], [h * 0.14, h * 0.88], [0, h]], 8); }
  // ---- south: people waiting for a door
  p.door(w.here(1750, 5000, -1.2), [0.95, 0.35, 0.3]); p.toilet(w.here(1550, 5080, -1.2)); for (let i = 0; i < 6; i++) { const x = 1900 + i * 150, z = 4950 - i * 62 + hash3(i, 2, 3) * 40, q = w.here(x, z, -1.2 + hash3(i, 1, 1) * 0.5).with({ mat: 'cardboard' }), h = 140 + hash3(i, 5, 5) * 60; for (const s of [-1, 1]) { q.face([v(-38, 0, 0), v(38, 0, 0), v(44, h * 0.7, 0), v(-44, h * 0.7, 0)], v(0, 0, s)); q.with({ mat: 'flesh', collide: false }).face([v(-26, h * 0.73, 0), v(26, h * 0.73, 0), v(30, h * 0.95, 0), v(0, h * 1.05, 0), v(-30, h * 0.95, 0)], v(0, 0, s)); } }
  // ---- south-west: washing, a piano, a basketball hoop
  const wash = [[-2300, 4500], [-3300, 4900]].map(([x, z]) => { p.pole(w.here(x!, z!), 560, 20); return v(x!, w.ground(x!, z!) + 540, z!); }); p.rope(w.brush, wash[0]!, wash[1]!, 50);
  for (let i = 0; i < 4; i++) { const t = (i + 0.7) / 4.6, q = w.brush.at(wash[0]!.x + (wash[1]!.x - wash[0]!.x) * t, wash[0]!.y - 45 - 200 * t * (1 - t), wash[0]!.z + (wash[1]!.z - wash[0]!.z) * t, 0.38).with({ mat: 'plaster', grime: 0, tint: ([[1, 0.6, 0.6], [1, 1, 1], [0.6, 0.8, 1], [1, 0.9, 0.5]] as const)[i]! }); q.at(0, -330, 0).deform(bend(330, 0.15 * (i - 1))).box(i % 2 ? 90 : 210, 330, 6, { seg: [1, 2, 1] }); if (i % 2) q.at(0, -330, 50).box(90, 70, 150); }
  const piano = w.here(-2900, 6100, 0.7).tilt(0.12, -0.1); piano.with({ mat: 'rubber' }).box(420, 330, 130, { top: [1, 0.8] }); piano.with({ mat: 'rubber' }).at(0, 170, 100).box(420, 34, 110); piano.with({ mat: 'marble', collide: false }).at(0, 205, 112).box(390, 8, 80); for (let i = 0; i < 9; i++) piano.with({ mat: 'rubber', shade: 0.4, collide: false }).at(-160 + i * 40, 212, 95).box(16, 10, 46);
  p.chair(w.here(-2800, 6300, 0.7 + Math.PI), 170); w.npc('dancer', -2650, 6050, -1);
  p.pole(w.here(-1500, 6100), 620, 24, 'metal'); w.here(-1500, 6100, 2.2, 520).with({ mat: 'plaster' }).at(0, 0, 40).box(330, 230, 14); w.here(-1500, 6100, 2.2, 540).with({ mat: 'rust' }).at(0, 0, 140).tube(Array.from({ length: 9 }, (_, i) => v(Math.sin(i / 8 * TAU) * 85, 0, Math.cos(i / 8 * TAU) * 85)), 9, 4, { caps: false }); w.coin(-1500 + Math.sin(2.2) * 140, w.ground(-1500, 6100) + 540, 6100 + Math.cos(2.2) * 140);
  // ---- north shore: the mountain is held up by planks, and a ship did not see it
  for (let i = 0; i < 5; i++) { const x = -1900 + i * 850, z = -11300 - (i % 2) * 150, g = w.ground(x, z); w.brush.at(x, g - 60, z, Math.PI + (i - 2) * 0.12).tilt(-0.62 - (i % 3) * 0.06).with({ mat: 'planks' }).box(120, 2100, 90); }
  const ship = w.here(3600, -10900, 0.5, -90).tilt(-0.22, 0.24).deform(jitter(9)), hull = ship.with({ mat: 'planks', tint: [0.8, 0.7, 0.65] });
  for (let k = 0; k < 4; k++) hull.sweep(spline([v(0, k * 130, -900), v(330, k * 120, -350), v(330, k * 120, 350), v(0, k * 160, 1000), v(-330, k * 120, 350), v(-330, k * 120, -350), v(0, k * 130, -900)], 2).map(q => v(q.x * (0.55 + k * 0.15), q.y, q.z)), [[-18, 0], [18, 0], [18, 124], [-18, 124]], { caps: false });
  hull.at(0, 330, 0).box(560, 20, 1200, { top: [1, 1] }); p.pole(ship.at(0, 330, 120), 1050, 40, 'bark'); ship.at(0, 1050, 130).with({ mat: 'plaster', tint: [0.85, 0.8, 0.7] }).deform(twist(500, 0.3)).box(560, 420, 8, { seg: [2, 2, 1] }); w.crate(3480, -10350);
  // ---- beaches and sea
  for (const [x, z, a] of [[-9900, -9800, 0.6], [6200, 11000, 2.8], [10900, -3200, 1.6], [-2700, 11300, 3.3]] as const) { const q = w.here(x, z, a); p.pole(q, 330, 9); q.with({ mat: 'plaster', tint: [1, 0.5, 0.45] }).at(0, 290, 0).cyl(200, 10, 80, 8); p.sofa(q.at(120, 0, 60, 0.3), [1, 0.95, 0.6], 200); }
  for (const [x, z, a] of [[13200, -1500, 0.3], [-4000, 13400, 1.7], [4900, 13600, 2.6], [-13500, -8200, 4], [8800, -12600, 5]] as const) { const q = w.brush.at(x, -60, z, a).with({ mat: 'cardboard', grime: 0 }); for (const s of [-1, 1]) q.face([v(-130, 0, 0), v(110, 0, 0), v(40, 210, 0)], v(0, 0, s)); }
  for (const [x, z] of [[12800, 600], [12600, 6200], [-7000, 12800], [1500, -13600], [-13800, -4600]] as const) { const q = w.brush.at(x, -70, z).tilt(0.12, 0.1).with({ grime: 0 }); q.with({ mat: 'plaster', tint: [1, 0.35, 0.3] }).lathe([[0, -120], [120, -50], [130, 60], [60, 230], [40, 330], [0, 330]], 7); q.with({ mat: 'gold', collide: false }).at(0, 330, 0).ball(38, 38, 38, 7, 4); }
  const berg = w.brush.at(-5200, -90, -13400).with({ mat: 'ice', grime: 0, jag: 0.12 }); berg.ball(620, 520, 480, 9, 6, { lump: 0.22, seed: 8 }); p.chair(w.brush.at(-5200, 400, -13380, 0.5), 160);
  // Drowned odds and ends for anybody who dives.
  p.busStop(w.here(12900, 7600, 1).tilt(0.2, 0.1)); p.bathtub(w.here(-12900, 11200, 0.5, 60), 700, 380, 260); p.tv(w.here(6500, 13600, 2), 420); p.table(w.here(-1500, -13900, 0.4), 420, 300, 200);
  // ---- trees and stones wherever there is still room
  for (let i = 0; i < 70; i++) {
    const a = rng.range(0, TAU), r = rng.range(3600, 10800), x = Math.cos(a) * r, z = Math.sin(a) * r, y = w.ground(x, z);
    const free = !w.regions.some(q => q.id !== 'sky' && q.id !== 'surf' && x > q.min.x - 250 && x < q.max.x + 250 && z > q.min.z - 250 && z < q.max.z + 250) && Math.hypot(x - 4400, z - 1250) > 1100 && Math.hypot(x - GRATER.x, z - GRATER.z) > 900 && Math.hypot(x + 6300, z) > 700 && Math.hypot(x + 4350, z + 2750) > 900 && Math.hypot(x - 3650, z - 3750) > 700;
    if (!free || y < 170 || Math.abs(w.ground(x + 80, z) - w.ground(x - 80, z)) + Math.abs(w.ground(x, z + 80) - w.ground(x, z - 80)) > 90) continue;
    const kind = i % 7;
    if (kind < 3) p.roundTree(w.here(x, z), rng, rng.range(380, 620), rng.range(180, 280), rng.pick([[1, 1, 1], [1.2, 1.1, 0.7], [0.85, 1.1, 0.9]]));
    else if (kind === 3) p.cardboardTree(w.here(x, z, rng.range(0, 6)), rng.range(420, 640)); else if (kind === 4) p.boulder(w.here(x, z), rng, rng.range(90, 200)); else if (kind === 5) p.bush(w.here(x, z), rng, rng.range(80, 130)); else p.pine(w.here(x, z), rng, rng.range(420, 640), rng.range(140, 190));
  }
}

/** A kitchen tool, 1,600 high. Every rib sheds a careful person; a fast one never notices the ribs. */
function grater(w: World): void {
  const g = GRATER, b = w.here(g.x, g.z, g.yaw, -4), rib = b.with({ mat: 'metal', surface: 'verySlippery', grime: 0.2, tex: 300 }), W = 560, H = g.steps * g.rise, L = g.steps * g.run;
  for (let i = 0; i < g.steps; i++) {
    const z0 = i * g.run, y0 = i * g.rise, lip = g.lip;
    // The tread leans outwards; its front edge is lower than its back.
    rib.face([v(-W / 2, y0 + g.rise - lip, z0), v(W / 2, y0 + g.rise - lip, z0), v(W / 2, y0 + g.rise, z0 + g.run), v(-W / 2, y0 + g.rise, z0 + g.run)], v(0, 1, 0));
    rib.with({ collide: false, shade: 0.7 }).face([v(-W / 2, y0, z0), v(W / 2, y0, z0), v(W / 2, y0 + g.rise - lip, z0), v(-W / 2, y0 + g.rise - lip, z0)], v(0, 0, -1));
    if (i % 2 === 0) for (let k = 0; k < 4; k++) rib.with({ collide: false, mat: 'rubber', shade: 0.4 }).at(-180 + k * 120 + (i % 4 ? 40 : 0), y0 + 12, z0 - 3).face([v(-26, 0, 0), v(26, 0, 0), v(0, 34, 0)], v(0, 0, -1));
  }
  const m = b.with({ mat: 'metal', tex: 300 });
  for (const s of [-1, 1]) m.face([v(s * W / 2, -80, 0), v(s * W / 2, -80, L + 330), v(s * W / 2, H, L + 330), v(s * W / 2, H, L), v(s * W / 2, 0, 0)], v(s, 0, 0));
  m.face([v(-W / 2, -80, L + 330), v(W / 2, -80, L + 330), v(W / 2, H, L + 330), v(-W / 2, H, L + 330)], v(0, 0, 1)); m.face([v(-W / 2, H, L), v(W / 2, H, L), v(W / 2, H, L + 330), v(-W / 2, H, L + 330)], v(0, 1, 0));
  for (const s of [-1, 1]) m.at(s * (W / 2 + 18), 0, 0).sweep([v(0, -40, -10), v(0, H + 40, L)], [[-18, -30], [18, -30], [18, 90], [-18, 90]]);
  b.at(0, H, L + 170).with({ mat: 'rubber' }).tube(spline([v(-190, 0, 0), v(-190, 260, 0), v(0, 360, 0), v(190, 260, 0), v(190, 0, 0)], 2), 38, 7);
  // Off-cuts.
  w.here(g.x - 800, g.z + 500, 0.4).with({ mat: 'cheese', tex: 380 }).prism([[-330, -200], [330, -200], [330, 200]], -20, 330); for (let i = 0; i < 6; i++) w.here(g.x - 420 + i * 70, g.z - 420 - (i % 3) * 90, i, 6).with({ mat: 'cheese' }).tilt(0.2, i * 0.4).box(26, 18, 170);
  const s = b.world(v(0, H, L + 170)); w.star('grater', s.x, s.z, { floor: s.y });
  const f = b.world(v(0, 0, -900)), n = b.world(v(0, 0, -150)); w.coinLine(f.x, f.z, n.x, n.z, 2);
}
