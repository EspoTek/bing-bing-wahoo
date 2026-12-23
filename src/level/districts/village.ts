/**
 * East: eight houses that were drawn by one person and built by another. Alley for wall kicks, roofs for walking on, a sealed house
 * made of paper, a restaurant you should not eat in, a well with a surprise, a lighthouse, and a stack in the sea nobody can get to.
 */
import { lerp, TAU } from '../../math.ts';
import { spline, v } from '../geo.ts';
import { doorway, glass, house } from '../houses.ts';
import { all, bend, bulge, jitter, lean, twist } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

const Y = 650;
const PLAZA = { x: 8350, z: 700 };
const WELL = { x0: 9000, z0: 1200 };
const LIGHT = { x: 10550, z: 3300, h: 1750 };
/** Out of the water, off the cliff and up by the fingertips is 860. */
const STACK = { x: 13650, z: 3500, top: 1000 };
const STEPS = { x: 8950, z: -3100, steps: 19, rise: 25, run: 70 }; // points at the back of the paper house

export function land(w: World): void {
  const { land } = w;
  land.plateau({ x: 8600, z: 600, rx: 2150, rz: 2250 }, Y, 620, 120);
  land.plateau({ x: LIGHT.x, z: LIGHT.z, rx: 620 }, 420, 500);
  land.plateau({ x: STEPS.x, z: STEPS.z - 100, rx: 420 }, Y - STEPS.steps * STEPS.rise, 700);
  land.pad(STEPS.x - 700, STEPS.z + STEPS.steps * STEPS.run - 60, STEPS.x + 700, 0, Y, 200);
  land.hole(WELL.x0, WELL.z0, WELL.x0 + 300, WELL.z0 + 300);
  land.paint((x, z) => (Math.hypot(x - PLAZA.x, z - PLAZA.z) < 720 ? { mat: 'tiles', tint: [0.9, 0.82, 0.7] } : null));
  land.road([{ x: 6400, z: 650 }, { x: PLAZA.x, z: PLAZA.z }, { x: 8850, z: -900 }, { x: STEPS.x, z: -1700 }], 300, 0, { mat: 'tiles', tint: [0.8, 0.72, 0.6] });
  land.road([{ x: PLAZA.x, z: PLAZA.z }, { x: 9500, z: 1900 }, { x: LIGHT.x - 200, z: LIGHT.z - 300 }], 280, 0, { mat: 'dirt' });
  land.mound(STACK.x, STACK.z, 700, 900);
}

export function build(w: World): void {
  const { rng } = w, at = (x: number, z: number, yaw: number) => w.brush.at(x, Y, z, yaw);
  // ---- the alley: two tall thin houses that lean towards each other
  house(at(7350, -1170, 0), { w: 620, d: 560, h: 860, gable: 230, wall: 'plaster', tint: [1, 0.86, 0.55], beams: true, lean: [0.02, 0.02], seed: 3, front: [glass(-160, 520), glass(140, 560)], back: [glass(0, 300)], right: [glass(60, 420), glass(-120, 120)], left: [doorway(0)] });
  const pink = house(at(7350, -270, Math.PI), { w: 640, d: 580, h: 900, gable: 250, wall: 'plasterPink', roof: 'thatch', beams: true, lean: [-0.03, 0.015], seed: 4, front: [glass(-120, 480), glass(180, 220)], back: [doorway(-140), glass(150, 480)], left: [glass(0, 560)] });
  // The way up for people who do not kick walls: window boxes on the side that looks at the plaza, each a jump higher, and from the last one on to the eaves. From there it is a step over the alley.
  const boxes = [[225, 165], [460, -95], [690, 190]] as const;
  for (const [i, [y, z]] of boxes.entries()) {
    const box = pink.at(-420, y, z).with({ mat: 'planks', tint: [0.75, 0.95, 0.8], grime: 0 }); box.at(0, -28, 0).box(200, 28, 215); box.at(65, -100, 0).tilt(0, -0.7).box(20, 130, 150);
    box.with({ mat: 'plaster', tint: ([[1, 0.9, 0.35], [0.6, 0.8, 1], [1, 0.6, 0.75]] as const)[i]!, collide: false }).at(-92, 0, 0).box(20, 22, 215); for (let k = -2; k <= 2; k++) box.with({ mat: 'leaves', tint: k % 2 ? [1.6, 0.7, 0.7] : [0.9, 1.2, 0.7], collide: false }).at(-92, 34, k * 45, k).ball(26, 22, 26, 5, 3);
    // A coin on it, and one in the air on the way to the next.
    const [u, r] = boxes[i + 1] ?? [860, 300], q = box.world(v(0, 75, 0)), up = pink.world(v(i === 2 ? -370 : -440, (y + u) / 2 + 190, (z + r) / 2)); w.coin(q.x, q.y, q.z); w.coin(up.x, up.y, up.z);
  }
  { const q = pink.world(v(-290, 1025, 270)); w.coin(q.x, q.y, q.z); }
  w.npc('screamer', 7420, -720, -Math.PI / 2);
  p.barrel(w.here(7620, -650), 120); p.barrel(w.here(7060, -800, 1), 100, 'rust');
  for (let i = 0; i < 3; i++) w.coin(7350, Y + 330 + i * 270, -720 + (i % 2 ? 55 : -55));
  w.coinLine(7580, -715, 7350, -720, 2);
  // From the plaza to the window boxes.
  w.coinLine(8060, 330, 7900, -20, 2);
  clocktower(w);
  // ---- the paper house: no door, thin as a stage set, a star in the front room
  const s = { x: 8950, z: -420 };
  const paper = house(at(s.x, s.z, 0.04), { w: 760, d: 620, h: 430, gable: 240, wall: 'plaster', tint: [0.7, 0.88, 1], t: 4, lean: [0.03, 0], seed: 6, front: [glass(-200, 110, 230, 230), glass(180, 110, 230, 230)], back: [glass(-190, 130, 180, 180)], left: [glass(0, 120, 220, 200)], right: [glass(0, 120, 220, 200)], floor: 'carpet' });
  // A porch so low that nobody can jump under it. That is what makes it dangerous.
  const porch = at(s.x, s.z, 0.04).at(0, 0, 312).with({ mat: 'planks', tint: [0.75, 0.9, 1] });
  porch.at(0, 172, 160).tilt(-0.02).box(700, 16, 340); for (const x of [-330, 0, 330]) p.pole(porch.at(x, 0, 315), 172, 14);
  paper.with({ mat: 'planks', tint: [0.8, 0.3, 0.3], collide: false }).at(-8, 0, 313).box(110, 220, 5);
  p.table(at(s.x + 210, s.z - 170, 0.3), 170, 110, 80); p.chair(at(s.x + 60, s.z - 200, 1.1), 130, [1, 0.8, 0.8]); p.tv(at(s.x - 250, s.z - 200, 0.5), 140);
  w.star('paper', s.x - 60, s.z + 40, { floor: Y + 6 });
  steps(w);
  // ---- restaurant
  restaurant(w);
  // ---- three more, one of them the wrong way up
  house(at(9850, 250, -1.35), { w: 640, d: 540, h: 400, gable: 300, wall: 'plaster', tint: [0.75, 1, 0.7], beams: true, turn: 0.12, lean: [0.05, -0.02], seed: 8, roofTint: [0.6, 0.8, 1], front: [doorway(-150), glass(150, 120)], left: [glass(0, 130)], right: [glass(40, 130)], back: [glass(0, 140)] });
  const lounge = at(9850, 250, -1.35).at(0, 6, 0); p.sofa(lounge.at(80, 0, -140), [0.6, 0.9, 1]); p.tv(lounge.at(100, 0, 90, Math.PI), 140);
  house(at(9950, 1450, -1.9), { w: 560, d: 480, h: 640, gable: 260, wall: 'brickRed', roof: 'thatch', lean: [-0.04, 0.03], turn: -0.1, seed: 9, front: [glass(-120, 130), glass(120, 400), glass(-120, 400)], back: [doorway(60), glass(-130, 380)], left: [glass(0, 380)] });
  // One window is a hole down to the ceiling, which is the floor: people do get in there, and somebody was in it for eight minutes.
  const flipped = w.brush.at(9750, Y + 640, -1000, 0.5).tilt(Math.PI + 0.09, 0.1);
  house(flipped, { w: 600, d: 520, h: 420, gable: 290, wall: 'plaster', tint: [1, 0.7, 0.85], beams: true, seed: 10, front: [{ x: -140, y: 60, w: 170, h: 310, kind: 'open' }, glass(140, 120)], back: [glass(0, 120)], left: [glass(0, 130)] });
  flipped.with({ mat: 'gum', surface: 'bounce', tint: [1, 0.8, 0.8] }).at(0, -100, 0).box(500, 14, 420);
  w.coin(9750, Y + 1000, -1000);
  // ---- fronts with no houses behind them
  for (const [i, tint] of ([[1, 0.6, 0.5], [0.7, 0.75, 1], [1, 0.95, 0.6]] as const).entries()) {
    const f = at(7150 + i * 45, 1500 + i * 440, -1.45 + i * 0.12), h = 520 + (i % 2) * 130;
    f.with({ mat: 'plaster', tint, tex: 320 }).sheet(420, h, 1, 1);
    for (const q of [1, -1]) f.with({ mat: 'roof', collide: false }).face([v(-240, h - 30, 6 * q), v(240, h - 30, 6 * q), v(0, h + 190, 6 * q)], v(0, 0, q));
    for (const q of [-110, 110]) f.with({ mat: 'glass', collide: false }).at(q, h * 0.55, 5).box(90, 120, 6); f.with({ mat: 'planks', collide: false, tint: [0.5, 0.7, 0.6] }).at(0, 0, 5).box(110, 215, 6);
    for (const q of [-150, 150]) f.at(q, 0, -120).tilt(0.52).with({ mat: 'planks' }).box(16, h * 0.55, 16);
  }
  // ---- plaza
  p.pedestal(w.here(PLAZA.x, PLAZA.z));
  w.star('plaza-east', PLAZA.x, PLAZA.z, { floor: w.ground(PLAZA.x, PLAZA.z) + 96, universe: { x: 1, z: 0 } });
  const ring = [0.4, 1.5, 2.7, 3.9, 5.2].map(a => v(PLAZA.x + Math.sin(a) * 690, Y, PLAZA.z + Math.cos(a) * 690));
  ring.forEach((q, i) => { p.lamp(w.brush.at(q.x, Y, q.z, i * 1.3 + 3), 560); const n = ring[(i + 1) % 5]!; p.bunting(w.brush, v(q.x, Y + 535, q.z), v(n.x, Y + 535, n.z), 60, 8); /* over the camera, not in front of it */ });
  w.npc('thief', PLAZA.x + 330, PLAZA.z + 120, -1.2, { starId: 'plaza', path: [0, 1, 2, 3, 4, 5].map(i => v(PLAZA.x + Math.sin(i / 6 * TAU) * 520, Y, PLAZA.z + Math.cos(i / 6 * TAU) * 520)) });
  w.star('plaza', PLAZA.x + 330, PLAZA.z - 60);
  p.bench(w.here(PLAZA.x - 480, PLAZA.z + 330, 2.2)); p.bench(w.here(PLAZA.x + 100, PLAZA.z + 600, Math.PI));
  well(w);
  lighthouse(w);
  // Gardens.
  for (const [x, z] of [[6900, 100], [6750, -900], [10300, -300], [10150, 900], [9250, 2650], [7250, 2850], [6750, 2300], [8300, -1900]] as const) p.roundTree(w.here(x, z), rng, rng.range(380, 560), rng.range(170, 250), rng.pick([[1.1, 0.9, 0.6], [1, 1, 1], [0.8, 1.1, 0.7]]));
  for (const [x, z] of [[7650, 60], [9400, -650], [9500, 700], [10250, 1750], [6850, 350], [8750, 2450]] as const) p.bush(w.here(x, z), rng, rng.range(80, 130));
  p.fence(w.here(6650, 1300, 1.4), 620, rng); p.fence(w.here(10350, 300, 1.5), 700, rng);
  for (const [i, x] of [8900, 9060, 9230, 9380].entries()) p.gnome(w.here(x, 2300 + (i % 2) * 90, Math.PI + i * 0.3), 90 + i * 22, i % 2 ? [1, 0.3, 0.3] : [0.3, 0.7, 0.4]);
  w.crate(7900, 1250); w.crate(9500, -180); w.crate(6900, -1500);
  w.region('village', 6200, 300, -2900, 12200, 4500, 4300);
}

/** Honest star: alley, roof, ledges, bell. */
function clocktower(w: World): void {
  const x = 8020, z = -1180, h = 1880, b = w.brush.at(x, Y, z, 0.06), t = b.deform(all(twist(h, 0.1), lean(-0.02, 0.03), jitter(6, 11)));
  t.with({ mat: 'brick', tex: 300 }).at(0, -80, 0).box(430, h + 80, 430, { seg: [1, 6, 1], bottom: false, lid: { mat: 'planks' } });
  t.with({ mat: 'marble' }).at(0, 1130, 20).box(680, 40, 840) /* wide enough to run along */; t.with({ mat: 'marble' }).at(0, h - 40, 0).box(600, 40, 600);
  // Loose beams: up, across, up, all on the side that is seen from the plaza.
  const beam = t.with({ mat: 'planks' }); beam.at(0, 1390, 340).box(170, 34, 200); beam.at(290, 1640, 370).box(220, 34, 240);
  for (const a of [0, 1, 2, 3]) {
    const f = t.at(0, h - 360, 0, a * Math.PI / 2).at(0, 0, 216), face = f.with({ collide: false, mat: 'plaster', grime: 0 }), wrong = [0.6, 2.2, 4, 5.3][a]!;
    face.at(0, 110, 0).tilt(-Math.PI / 2).cyl(150, 150, 26, 14, { bottom: false });
    for (const [len, turn] of [[110, wrong], [75, wrong * 2.3]] as const) face.with({ mat: 'rubber', shade: 0.3 }).at(0, 110, 27).tilt(0, turn).at(0, 0, 0).box(12, len, 20);
  }
  const top = t.at(0, h, 0);
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) top.at(i * 250, 0, k * 250).with({ mat: 'planks' }).box(34, 360, 34);
  top.with({ mat: 'roof', tint: [0.6, 0.8, 0.9] }).at(0, 350, 0).deform(bend(620, 0.35)).cyl(470, 0, 620, 4);
  const c = top.world(v(0, 0, 0));
  w.star('clocktower', c.x, c.z, { floor: c.y });
  w.coin(7680, Y + 1260, -1175);
}

function steps(w: World): void {
  const s = STEPS, b = w.brush.at(s.x, Y - s.steps * s.rise, s.z);
  b.with({ mat: 'rock', tint: [1.1, 1.05, 0.95] }).stairs(440, s.steps, s.rise, s.run, { under: 160 });
  for (const k of [-1, 1]) b.with({ mat: 'brick' }).at(k * 250, 0, 0).sweep([v(0, -95, -220), v(0, 0, -20), v(0, s.steps * s.rise, s.steps * s.run)], [[-26, -200], [26, -200], [26, 85], [-26, 85]]);
  for (const k of [-1, 1]) p.lamp(b.at(k * 300, 0, -60, k > 0 ? -1.5 : 1.5), 330);
  // A roof for the rain, over the stairs and on to the back of the paper house. Headroom of 168 all the way: that is what makes it quick.
  const L = s.steps * s.run, H = s.steps * s.rise, z0 = 0, z1 = s.z * -1 - 820, low = 168 + s.rise, high = H + 168, bendAt = L - 70;
  b.with({ mat: 'thatch', grime: 0 }).sweep([v(0, low, z0), v(0, high, bendAt), v(0, high, z1)], [[-290, 0], [290, 0], [310, 26], [0, 170], [-310, 26]]);
  for (const k of [-1, 1]) for (let i = 0; i < 8; i++) { const z = z0 + 40 + i * 270, y = Math.min(z / L, 1) * H; b.at(k * 268, y - 60, z).with({ mat: 'bark' }).box(30, 300, 30); }
}

/** From outside: pizza. */
function restaurant(w: World): void {
  const x = 8000, z = 2050, b = w.brush.at(x, Y, z, Math.PI + 0.08), W = 1100, D = 800, H = 430;
  const h = house(b, { w: W, d: D, h: H, gable: 210, wall: 'brickRed', roof: 'planks', roofTint: [0.6, 0.85, 0.6], seed: 12, lean: [0.02, 0.01], front: [doorway(0, 200, 250), glass(-330, 90, 260, 210), glass(330, 90, 260, 210)], left: [glass(-150, 120)], right: [glass(150, 120)], floor: 'flesh', inside: 'gum', chimney: false });
  // Awning and the thing on the roof, which turns.
  for (let i = 0; i < 9; i++) h.with({ mat: 'plaster', tint: i % 2 ? [1, 1, 1] : [1, 0.3, 0.3], grime: 0 }).at(-W / 2 + 80 + i * (W - 160) / 8, 300, D / 2 + 70).tilt(-0.45).box((W - 160) / 8, 24, 170);
  p.pole(b.at(0, H + 170, 60), 330, 26, 'metal');
  const top = b.world(v(0, H + 520, 60));
  w.platform('pizza', top, { type: 'spin', radPerTick: -0.028 }, k => {
    k.with({ mat: 'pizza', tex: 900 }).cyl(400, 400, 26, 16); k.with({ mat: 'cheese' }).at(0, 10, 0).lathe([[400, 0], [425, 20], [400, 40], [370, 24]], 16);
    for (let i = 0; i < 6; i++) k.with({ mat: 'flesh', tint: [1, 0.55, 0.5] }).at(Math.sin(i * 1.05) * 240, 26, Math.cos(i * 1.05) * 240).cyl(58, 52, 9, 8, { bottom: false });
    k.with({ mat: 'teeth', collide: false }).at(0, 26, 0).ball(40, 26, 40, 8, 4);
  });
  // Inside: seating for people who stick to the ceiling, and a counter with a ribcage.
  const floor = b.at(0, 6, 0), fl = Y + 6;
  for (const [i, k] of [[-330, 180], [330, 200], [-340, -140]] as const) { p.table(floor.at(i, 0, k, 0.2), 170, 170, 95, { mat: 'planks', tint: [1, 0.8, 0.8] }); const roof = floor.at(i + 20, H - 14, k + 20).tilt(Math.PI); p.chair(roof.at(95, 0, 10, -1.6), 130, [1, 0.5, 0.5]); p.chair(roof.at(-95, 0, -10, 1.6), 130, [1, 0.5, 0.5]); }
  floor.with({ mat: 'pizza', tex: 170 }).at(-330, 96, 180).cyl(70, 70, 8, 10);
  floor.with({ mat: 'tiles' }).at(180, 0, -190).box(560, 110, 70); floor.with({ mat: 'metal' }).at(180, 110, -190).box(590, 12, 92);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) floor.with({ mat: 'marble', grime: 0, collide: false }).tube(spline([v(-20 + i * 70, 130, -330), v(-20 + i * 70 + 8, 240, -330 + s * 90), v(-20 + i * 70 + 12, 330, -330 + s * 100)], 2), 11, 4, { grow: t => 1.2 - t });
  floor.with({ mat: 'flesh' }).at(150, 128, -330).tilt(0, 1.45).at(0, -210, 0).cyl(26, 20, 420, 6);
  const g = b.world(v(-330, 6, -290));
  w.npc('gulper', g.x, g.z, 0.75 + Math.PI, { floor: fl, scale: 0.9 });
  const q = b.world(v(330, 6, 60)); w.npc('watcher', q.x, q.z, 0.1, { floor: fl });
  // The sign stands in the street with nothing on it but pizza.
  p.pole(w.here(7480, 1480), 260, 18, 'metal'); w.here(7480, 1480, 2.6, 250).billboard(300, 220, 22, { mat: 'pizza', tex: 200 });
}

/** Down the well is a cellar with a cannon in it, pointing out of the well. */
function well(w: World): void {
  const cx = WELL.x0 + 150, cz = WELL.z0 + 150, deep = 70, r = 128, b = w.brush.at(cx, Y, cz), n = 12;
  // Square of ground round a round hole.
  const rim = b.with({ mat: 'tiles', tint: [0.8, 0.72, 0.6] });
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + TAU / 24, c = (i + 1) / n * TAU + TAU / 24, sq = (q: number) => { const k = 156 / Math.max(Math.abs(Math.sin(q)), Math.abs(Math.cos(q))); return v(Math.sin(q) * k, 0, Math.cos(q) * k); };
    rim.face([v(Math.sin(a) * r, 0, Math.cos(a) * r), sq(a), sq(c), v(Math.sin(c) * r, 0, Math.cos(c) * r)], v(0, 1, 0));
  }
  b.with({ mat: 'rock' }).lathe([[r + 44, -10], [r + 40, 88], [r, 92], [r, 0]], n);
  const dark = b.with({ mat: 'brick', grime: 0, fade: q => lerp(0.3, 1, Math.max(0, Math.min(1, (q.y - 250) / 420))) });
  dark.lathe([[r, deep - Y + 330], [r, -120], [r, 10]], n, { inward: true });
  // Cellar.
  const cellar = w.brush.at(cx, deep, cz).with({ mat: 'cliff', grime: 0, shade: 0.42, tex: 320 });
  cellar.cavern({ x0: -700, z0: -700, x1: 700, z1: 700, cell: 200, inside: (x, z) => Math.hypot(x, z * 1.1) - 560 - 60 * Math.sin(x / 160), floor: (x, z) => 14 * Math.sin(x / 130 + z / 90), ceil: (x, z) => 330 + 70 * Math.max(0, 1 - Math.hypot(x, z) / 600) - (Math.hypot(x, z) < 200 ? 70 : 0), sky: (x, z) => Math.hypot(x, z) < 160, floorLook: () => ({ mat: 'rock', shade: 0.5 }), bulge: 60 });
  cellar.with({ mat: 'brick' }).at(0, 300, 0).lathe([[r, 60], [r, 30], [350, 40], [350, 80]], n);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; w.coin(cx + Math.sin(a) * 330, deep + 85, cz + Math.cos(a) * 330); }
  p.fridge(cellar.with({ shade: 0.6 }).at(-360, 0, -190, 0.9), 230); p.toilet(cellar.with({ shade: 0.6 }).at(340, 0, -200, -0.7));
  w.cannon(cx, cz, -Math.PI / 2, 1.475, 108, deep + 10);
  // It had a roof on two posts, until somebody came out of the well.
  b.at(r + 22, 80, 0).tilt(0, -0.12).with({ mat: 'planks' }).box(22, 230, 22); b.at(-r - 22, 80, 0).with({ mat: 'planks' }).box(22, 90, 22);
  w.here(cx + 330, cz - 230, 0.6, 30).tilt(0.5, 0.75).with({ mat: 'roof' }).deform(twist(200, 0.3)).cyl(250, 0, 170, 4);
}

function lighthouse(w: World): void {
  const { x, z, h } = LIGHT, g = w.ground(x, z), b = w.brush.at(x, g, z), t = b.deform(all(bend(h * 1.5, 0.12), bulge(h, -0.1)));
  const rows = 6, r = (i: number): number => lerp(300, 205, i / rows);
  for (let i = 0; i < rows; i++) t.with({ mat: 'plaster', tint: i % 2 ? [1, 1, 1] : [1, 0.32, 0.3], tex: 400 }).lathe([[r(i), h * i / rows - (i ? 0 : 90)], [r(i + 1), h * (i + 1) / rows]], 12);
  t.with({ mat: 'planks' }).spiral(200, 420, 46, h / 46, 0.27, 0.4);
  // The gallery, open where the stairs come up through it.
  const deck = t.with({ mat: 'metal' }).at(0, h - 44, 0), end = 0.4 + 46 * 0.27 - TAU * 2, start = 0.4 + 37 * 0.27 - TAU, rail = [[200, 0], [430, 0], [455, 44], [200, 44]] as const;
  deck.cyl(212, 212, 44, 12); deck.lathe(rail, 9, { from: end, to: start });
  for (const [a, turn] of [[end, -1], [start, 1]] as const) deck.face(rail.map(([r, y]) => v(Math.sin(a) * r, y, Math.cos(a) * r)), v(Math.cos(a) * turn, 0, -Math.sin(a) * turn));
  const lampRoom = t.at(0, h, 0);
  lampRoom.with({ mat: 'glass' }).cyl(130, 130, 190, 8); lampRoom.with({ mat: 'roof' }).at(0, 190, 0).cyl(190, 0, 170, 8); lampRoom.with({ mat: 'gold', grime: 0, collide: false }).at(0, 95, 0).ball(75, 75, 75, 8, 5);
  for (let i = 0; i < 12; i++) if (i !== 3 && i !== 4) lampRoom.at(0, 0, 0, i / 12 * TAU).at(0, 0, 440).with({ mat: 'metal', collide: false }).box(12, 90, 12); // gap in the railing, facing the stack
  for (let i = 0; i < 3; i++) { const a = 0.4 + (i * 14 + 5) * 0.27, q = t.world(v(Math.sin(a) * 320, (i * 14 + 6) * h / 46 + 75, Math.cos(a) * 320)); w.coin(q.x, q.y, q.z); }
  // The stack.
  const s = STACK, low = w.ground(s.x, s.z), k = w.brush.at(s.x, low - 60, s.z).with({ mat: 'cliff', grime: 0, tex: 400, jag: 0.12 }).deform(all(jitter(28, 6), twist(2000, 0.6))), H = s.top - low + 60;
  k.lathe([[430, 0], [330, H * 0.4], [210, H * 0.7], [250, H * 0.88], [330, H * 0.97]], 9); k.with({ mat: 'grass' }).lathe([[330, H * 0.97], [300, H], [0, H]], 9);
  p.chair(w.brush.at(s.x - 90, s.top, s.z - 60, 1.1), 150, [0.6, 0.8, 1]); p.roundTree(w.brush.at(s.x + 150, s.top, s.z - 110), w.rng, 330, 130);
  w.star('stack', s.x, s.z + 60, { floor: s.top });
}
