/** North: a mountain that ends in a drooping nightcap. Switchback path, log over a gorge, cabin, frozen pond, ice slide, a chute that only goes down. */
import { clamp, lerp, smoothstep, TAU } from '../../math.ts';
import { add, noise2, spline, v } from '../geo.ts';
import { all, bend, jitter, lean, type Warp } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

const M = { x: -300, z: -8300 };
const SHELF = { x: -2050, z: -7300, y: 4000 };
/** The front, with the door in it, looks at the axis of the cone: whoever mashes in there with their back to it comes out through the wall at 300, going up the cone. */
const CABIN = 1.93;
const POND = { x: 2650, z: -7450, y: 3500 };
const ROAD = [
  { x: 1500, z: -3700, y: 470 }, { x: 2100, z: -4500, y: 820 }, { x: -200, z: -4950, y: 1450 }, { x: -2300, z: -5300, y: 2050 }, { x: -2650, z: -5800, y: 2250 },
  { x: -300, z: -5950, y: 2800 }, { x: 1700, z: -6150, y: 3300 }, { x: 2050, z: -6650, y: 3460 }, { x: 0, z: -6850, y: 3780 }, { x: -1500, z: -7100, y: 3980 },
];
const CHUTE = { x: -3650, z: -3600, yaw: Math.atan2(-550, -3300), run: 3300, rise: 1950, y: 470 };

export function land(w: World): void {
  const { land } = w;
  land.shape((x, z, was) => {
    const dx = x - M.x, dz = z - M.z, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz) * (1 + 0.09 * Math.sin(a * 5 + 1) + 0.06 * Math.sin(a * 11 + 2));
    const t = clamp(1 - r / 4600);
    return was + 4450 * t ** 1.08 + (t > 0 ? 170 * smoothstep(0, 0.2, t) * noise2(x / 520, z / 520, 11) : 0);
  });
  land.plateau({ x: SHELF.x, z: SHELF.z, rx: 780, rz: 640 }, SHELF.y, 260);
  land.plateau({ x: POND.x, z: POND.z, rx: 640 }, POND.y, 280);
  land.road(ROAD, 430, 210, { mat: 'dirt', tint: [0.9, 0.86, 0.85] });
  // The gorge that breaks the second leg of the path.
  land.shape((x, z, was) => {
    const t = clamp((z + 6700) / 1500), cx = lerp(760, 560, t), k = (1 - smoothstep(230, 420, Math.abs(x - cx))) * smoothstep(-6750, -6450, z) * (1 - smoothstep(-5450, -5150, z));
    return lerp(was, Math.min(was, lerp(2500, 1750, t)), k);
  });
  const c = CHUTE, dx = Math.sin(c.yaw), dz = Math.cos(c.yaw);
  land.road([{ x: c.x, z: c.z, y: c.y - 60 }, { x: c.x + dx * c.run, z: c.z + dz * c.run, y: c.y + c.rise - 90 }, { x: c.x + dx * (c.run + 700), z: c.z + dz * (c.run + 700), y: c.y + c.rise - 40 }], 900, 300, null);
  land.paint((x, z, y, flat) => {
    if (Math.hypot(x - M.x, z - M.z) > 5200) return null;
    const line = 2700 + 500 * noise2(x / 700, z / 700, 12);
    if (y > line && flat > 0.5) return { mat: 'snow' };
    if (y > 4100) return { mat: 'snow' };
    return y > 900 && flat < 0.86 ? { mat: flat < 0.6 ? 'cliff' : 'rock' } : null;
  });
  // Repaint the path over the snow, and freeze the pond.
  land.road(ROAD.map(({ x, z }) => ({ x, z })), 330, 0, { mat: 'dirt', tint: [0.95, 0.9, 0.9] });
  land.paint((x, z) => (Math.hypot(x - POND.x, z - POND.z) < 520 ? { mat: 'ice', surface: 'ice' } : null));
}

export function build(w: World): void {
  const { rng } = w;
  nightcap(w);
  // ---- log over the gorge
  const a = v(120, 2990, -5985), b = v(1330, 3190, -6090);
  w.brush.with({ mat: 'log', grime: 0, tex: 240 }).tube([a, add(v(0, -25, 0), v((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)), b], 95, 8, { roll: t => t * 0.05 });
  w.coinArc(add(a, v(200, 190, 0)), add(b, v(-150, 170, 0)), 10, 3);
  cabin(w);
  slide(w);
  chute(w);
  gondola(w);
  // ---- trees: green below, snowed on above
  for (let i = 0; i < 64; i++) {
    const ang = rng.range(0, TAU), r = rng.range(1900, 5000), x = M.x + Math.cos(ang) * r, z = M.z + Math.sin(ang) * r, y = w.ground(x, z);
    const slope = Math.abs(w.ground(x + 90, z) - w.ground(x - 90, z)) + Math.abs(w.ground(x, z + 90) - w.ground(x, z - 90));
    const near = Math.min(...ROAD.map((q, k) => { const n = ROAD[k + 1]; return n ? Math.min(Math.hypot(x - q.x, z - q.z), Math.hypot(x - (q.x + n.x) / 2, z - (q.z + n.z) / 2)) : 1e9; }));
    if (slope > 230 || y < 250 || near < 420 || Math.hypot(x - SHELF.x, z - SHELF.z) < 800 || Math.hypot(x - POND.x, z - POND.z) < 700 || (x < -3000 && x > -4900 && z > -8200)) continue;
    p.pine(w.here(x, z), rng, rng.range(420, 760), rng.range(150, 230), { snow: y > 2300 });
  }
  for (const [x, z, r] of [[1750, -4950, 170], [-1200, -5550, 220], [900, -4350, 200], [-2900, -5300, 160], [1150, -6750, 190], [-700, -7250, 150]] as const) p.boulder(w.here(x, z), rng, r);
  // A bank of snow round the back of the pond: ice, a hand on the back from the man who slides about on it, and it was 3,000 down. The gaps are the path and the slide.
  w.brush.with({ mat: 'snow', surface: 'notSlippery', grime: 0, jag: 0.06 }).deform(jitter(14, 8)).sweep(Array.from({ length: 14 }, (_, i) => { const a = lerp(1.2, 4.9, i / 13); return v(POND.x + Math.sin(a) * 610, POND.y, POND.z + Math.cos(a) * 610); }), [[-75, -70], [85, -200], [50, 135], [-40, 145]]);
  // Snowmen, one of them upside down.
  for (const [x, z, flip] of [[POND.x + 470, POND.z - 60, false], [POND.x - 470, POND.z + 330, true]] as const) {
    const s = w.here(x, z, 2).with({ mat: 'snow', smooth: true }), size = flip ? [55, 80, 115] : [115, 80, 55];
    let y = 0; for (const r of size) { s.at(0, y + r * 0.85, 0).ball(r, r * 0.95, r, 9, 5); y += r * 1.65; }
    s.with({ mat: 'plaster', tint: [1, 0.45, 0.1], smooth: false }).at(0, flip ? 45 : y - 45, flip ? 50 : 50).tilt(-1.57).cyl(12, 0, 80, 5);
  }
  w.npc('slider', POND.x, POND.z, 0, { path: [0, 1, 2, 3, 4].map(i => v(POND.x + Math.sin(i * 2.5) * 380, POND.y, POND.z + Math.cos(i * 2.5) * 380)) });
  w.crate(SHELF.x - 100, SHELF.z + 380); w.crate(ROAD[4]!.x + 40, ROAD[4]!.z);
  // The trail from the hub: up the path, over the log, and to the pond, where the slide begins.
  for (const [a, b, n] of [[{ x: 1650, z: -3900 }, ROAD[1]!, 2], [{ x: 1700, z: -4580 }, ROAD[2]!, 4], [{ x: -650, z: -5020 }, ROAD[3]!, 4], [ROAD[4]!, ROAD[4]!, 1], [{ x: -2150, z: -5830 }, ROAD[5]!, 4], [ROAD[6]!, ROAD[7]!, 2], [{ x: 2250, z: -6900 }, { x: 2650, z: -7150 }, 2]] as const) w.coinLine(a.x, a.z, b.x, b.z, n);
  w.coinLine(-300, -6890, -1100, -7030, 2);
  w.region('mountain', -5000, 300, -13000, 4300, 1e5, -3500);
}

/** The top third is a cone that has given up. */
function nightcap(w: World): void {
  const straight = 3900, floppy = 2700, angle = 1.75, base = 3100, yaw = 1.05;
  const droop: Warp = q => { const o = bend(floppy, angle)(v(q.x, q.y - straight, q.z)); return v(o.x, o.y + straight, o.z); };
  const b = w.brush.at(M.x, base, M.z, yaw).deform(all(jitter(35, 4), droop)).with({ grime: 0, tex: 420, jag: 0.09 });
  const rows = 17, r = (t: number): number => (t < 0.55 ? lerp(1750, 520, (t / 0.55) ** 0.72) : lerp(520, 95, (t - 0.55) / 0.45)), at = (i: number): [number, number] => [r(i / rows), i / rows * (straight + floppy)];
  for (let i = 0; i < rows; i++) b.with(i < 4 ? { mat: 'cliff' } : i % 3 === 0 ? { mat: 'ice', surface: 'verySlippery', tint: [0.85, 0.92, 1] } : { mat: 'snow', surface: i < 7 ? 'slippery' : 'default' }).lathe([at(i), at(i + 1)], 12);
  const tip = b.world(v(0, straight + floppy, 0));
  w.brush.at(tip.x, tip.y - 230, tip.z).with({ mat: 'snow', grime: 0, jag: 0.12 }).ball(330, 310, 330, 11, 7, { lump: 0.07 });
  // Somebody has a deckchair up here.
  const crest = straight + floppy * (Math.PI / 2 - 0.25) / angle, top = b.world(v(0, crest, 0)), y = top.y + r(crest / (straight + floppy)) + 35;
  const deck = w.brush.at(top.x, y, top.z, yaw + 0.15).with({ grime: 0 });
  deck.with({ mat: 'planks' }).at(0, -40, 0).box(620, 40, 520); for (const [i, k] of [[-240, -190], [240, -190], [240, 190], [-240, 190]] as const) p.pole(deck.at(i, -330, k), 300, 22);
  p.sofa(deck.at(-90, 0, -60, 0.5), [1, 0.8, 0.3], 240); p.pole(deck.at(170, 0, -150), 330, 9); deck.with({ mat: 'flag', tint: [1, 0.4, 0.5] }).at(170, 260, -150).tilt(0.15).cyl(210, 20, 80, 8);
  const seat = deck.world(v(110, 0, 90));
  w.star('nightcap', seat.x, seat.z, { floor: seat.y });
}

function cabin(w: World): void {
  const b = w.brush.at(SHELF.x - 250, SHELF.y - 6, SHELF.z - 250, CABIN).deform(all(jitter(9, 2), lean(0.05, 0.02)));
  const log = b.with({ mat: 'log', tex: 240 }), W = 620, D = 480, H = 270;
  log.at(0, 0, D / 2).wall(W, H, 36, [{ x: -150, y: 0, w: 130, h: 215, kind: 'open' }, { x: 130, y: 95, w: 140, h: 110, kind: 'glass' }]);
  log.at(0, 0, -D / 2, Math.PI).wall(W, H, 36, [{ x: 0, y: 95, w: 160, h: 110, kind: 'glass' }]);
  for (const s of [-1, 1]) log.at(s * W / 2, 0, 0, s * Math.PI / 2).wall(D + 34, H, 36, s > 0 ? [{ x: 0, y: 95, w: 120, h: 110, kind: 'glass' }] : []);
  b.with({ mat: 'planks', shade: 0.7 }).at(0, -28, 0).box(W, 40, D, { bottom: false });
  for (const s of [-1, 1]) {
    log.face([v(s * W / 2, H, -D / 2), v(s * W / 2, H, D / 2), v(s * W / 2, H + 250, 0)], v(s, 0, 0));
    b.with({ mat: 'snow', surface: 'notSlippery' }).at(0, H + 262, 0, s > 0 ? 0 : Math.PI).tilt(-0.8).at(0, -10, 195).box(W + 150, 34, 400);
  }
  b.with({ mat: 'rock' }).at(200, H + 40, -110).box(95, 330, 95, { top: [0.85, 0.85] });
  const floor = w.brush.at(SHELF.x - 250, SHELF.y + 6, SHELF.z - 250, CABIN);
  p.table(floor.at(120, 0, -80), 200, 120, 90); p.tv(floor.at(-170, 0, -130, 0.6), 130);
  p.bench(w.brush.at(SHELF.x + 250, SHELF.y, SHELF.z + 420, 0)); p.lamp(w.here(SHELF.x + 470, SHELF.z + 210, 2), 330);
  p.fence(w.here(SHELF.x - 120, SHELF.z + 570, 0.05), 640, w.rng);
  w.npc('dancer', SHELF.x - 230, SHELF.z - 200, 0.7, { floor: SHELF.y + 8 });
}

/** Down the east side in a gutter of ice, off the end and on to the haystack. */
function slide(w: World): void {
  // Every bend is wide enough to be ridden at 90 without leaving it over the outer wall, and the end points at the hay.
  const path = spline([v(2950, 3520, -7050), v(3400, 3240, -6500), v(3720, 2820, -5750), v(3660, 2420, -5050), v(3350, 2040, -4480), v(2970, 1720, -3900), v(2554, 1480, -3352), v(2314, 1375, -3032), v(2074, 1365, -2712)], 3);
  w.brush.with({ mat: 'ice', surface: 'verySlippery', grime: 0, tex: 300 }).sweep(path, [[-330, -70], [330, -70], [345, 330], [290, 330], [235, 110], [130, 18], [0, 0], [-130, 18], [-235, 110], [-290, 330], [-345, 330]], { caps: false, grow: t => 1 - 0.45 * smoothstep(0.6, 0.95, t) });
  // A gate at the top of it, with flags, or from the pond it is only some more ice.
  { const [a, q] = [path[0]!, path[1]!], yaw = Math.atan2(q.x - a.x, q.z - a.z), gate = w.brush.at(a.x, a.y, a.z, yaw).with({ grime: 0 }), top = [-1, 1].map(s => { p.pole(gate.at(s * 370, -160, 0), 760, 26, 'planks', [1, 0.4, 0.35]); return gate.world(v(s * 370, 590, 0)); });
    p.bunting(w.brush, top[0]!, top[1]!, 70, 7);
    for (const z of [-130, 330]) { const c = gate.world(v(0, 0, z)); w.coin(c.x, z < 0 ? POND.y + 75 : c.y + (q.y - a.y) * z / Math.hypot(q.x - a.x, q.z - a.z) + 85, c.z); } }
  for (const i of [4, 7, 10, 13, 16, 19, 22]) {
    const q = path[i]!, g = w.ground(q.x, q.z);
    if (q.y - g < 120) continue;
    w.brush.at(q.x, g - 80, q.z, i).with({ mat: 'planks' }).cyl(60, 34, q.y - g + 20, 6, { bottom: false });
  }
  path.forEach((q, i) => { if (i % 6 === 3) w.coin(q.x + (i % 2 ? 70 : -70), q.y + 85, q.z); });
  const e = path[path.length - 1]!, hx = 1690, hz = -2200, hay = w.here(hx, hz, 0.4), g = w.ground(hx, hz), top = e.y - 85; // a body leaving at 90 goes through the star, a slow one lands under it
  // 840 high, upright and with nothing to kick off (a slope could be run up): this star comes from above.
  const h = top - g, stack = hay.deform(jitter(16, 13)).with({ mat: 'thatch', jag: 0.12 });
  stack.with({ surface: 'slippery' }).lathe([[405, -40], [452, h * 0.4], [448, h * 0.75], [418, h - 14]], 11); stack.lathe([[418, h - 14], [180, h + 6], [0, h + 10]], 11);
  hay.with({ mat: 'thatch' }).at(-1060, 0, -60, 0.4).box(210, 190, 330); hay.with({ mat: 'thatch' }).at(-940, 0, 330, 1.2).box(210, 170, 300);
  // On the near side of it: nobody comes off the lip quite straight, and here that matters less.
  w.star('slide', lerp(hx, e.x, 0.36), lerp(hz, e.z, 0.36), { floor: top });
}

/** A chute you can only come down. Unless friction has its sign wrong. */
function chute(w: World): void {
  const c = CHUTE, b = w.brush.at(c.x, c.y, c.z, c.yaw), n = 9;
  const ice = b.with({ mat: 'ice', surface: 'verySlippery', grime: 0, tex: 420, tint: [0.85, 0.95, 1] });
  for (let i = 0; i < n; i++) ice.face([v(-330, i / n * c.rise, i / n * c.run), v(330, i / n * c.rise, i / n * c.run), v(330, (i + 1) / n * c.rise, (i + 1) / n * c.run), v(-330, (i + 1) / n * c.rise, (i + 1) / n * c.run)], v(0, 1, 0));
  for (const s of [-1, 1]) b.with({ mat: 'snow', grime: 0 }).at(s * 390, -60, 0).sweep([v(0, 0, -60), v(0, c.rise, c.run)], [[-70, -160], [70, -160], [60, 320], [-60, 320]]);
  // At the top: a niche of ice with the star in it, and no other way in.
  const t = b.at(0, c.rise, c.run);
  t.with({ mat: 'snow' }).at(0, -40, 260).box(780, 40, 560); t.at(0, 0, 520).with({ mat: 'ice', tint: [0.8, 0.9, 1] }).wall(900, 640, 80);
  for (const s of [-1, 1]) t.at(s * 400, 0, 260, Math.PI / 2).with({ mat: 'ice', tint: [0.8, 0.9, 1] }).wall(560, 640, 80);
  t.with({ mat: 'snow' }).at(0, 600, 250).box(1000, 120, 660, { top: [0.8, 0.8] });
  for (let i = 0; i < 6; i++) t.with({ mat: 'ice', collide: false }).at(-300 + i * 120, 600, 10 + (i % 2) * 60).tilt(Math.PI).cyl(26, 0, 130 + (i * 53) % 90, 5);
  const s = t.world(v(0, 0, 300));
  w.star('upslide', s.x, s.z, { floor: s.y });
  for (let i = 0; i < 2; i++) { const q = b.world(v(0, i / 4 * c.rise + 110, i / 4 * c.run + 180)); w.coin(q.x, q.y, q.z); }
}

/** A wardrobe on a wire, open at both ends: in from the south, out to the shelf. */
function gondola(w: World): void {
  const low = v(-2450, w.ground(-2450, -3950) + 40, -3950), high = v(SHELF.x - 420, SHELF.y + 10, SHELF.z + 760);
  w.platform('gondola', low, { type: 'path', points: [low, high], ticksPerLeg: 230, pauseTicks: 60 }, k => {
    const m = k.with({ mat: 'planks', tint: [0.8, 0.55, 0.45], tex: 220 });
    m.box(420, 26, 320); for (const s of [-1, 1]) m.at(s * 197, 26, 0).box(26, 330, 290);
    m.at(0, 356, 0).box(470, 30, 360); k.with({ mat: 'metal' }).at(0, 386, 0).cyl(12, 12, 230, 5); k.with({ mat: 'rust' }).at(0, 600, 0).box(40, 40, 170);
  }, 0.1);
  for (const [q, h] of [[low, 760], [high, 800]] as const) for (const s of [-1, 1]) p.pole(w.brush.at(q.x + s * 330, Math.min(w.ground(q.x + s * 330, q.z), q.y - 40), q.z), h + 200, 38, 'rust');
  for (const [q, h] of [[low, 760], [high, 800]] as const) w.brush.with({ mat: 'rust' }).at(q.x, q.y + h - 130, q.z).box(760, 40, 40);
  p.rope(w.brush, add(low, v(0, 630, 0)), add(high, v(0, 630, 0)), 25, 9);
}
