/** South-west: a lake with a plug in it, a drowned church, a waterfall you can swim up (and keep swimming), and somebody's bath. */
import { lerp, smoothstep, TAU } from '../../math.ts';
import { spline, v } from '../geo.ts';
import { all, bend, bulge, jitter, lean, twist } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

export const SURFACE = 430;
const MAIN = { x: -6250, z: 5250, r: 2350 }, LOBE = { x: -7950, z: 3150, r: 1250 }, DRAIN = { x: -5900, z: 5750 };
const BOX = { x0: -9450, x1: -3700, z0: 1850, z1: 7800 };
/** The fall comes over the south rim of the highland. */
export const FALL = { x: -8250, z: 2130, w: 520, top: 2130 };
const TUB = { x: -4700, z: 8650, l: 2300, w: 1350, h: 820 };
const ISLE = { x: -7000, z: 4700 };

/** Signed distance to the shore, negative in the water. */
const shore = (x: number, z: number): number => {
  const a = Math.hypot(x - MAIN.x, z - MAIN.z) - MAIN.r - 170 * Math.sin(Math.atan2(z - MAIN.z, x - MAIN.x) * 5), b = Math.hypot(x - LOBE.x, z - LOBE.z) - LOBE.r, k = 500, h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k / 4;
};

export function land(w: World): void {
  const { land } = w;
  // Everything the water box covers has to be higher than the water, or it would be flooded.
  land.shape((x, z, was) => {
    const out = Math.hypot(Math.max(BOX.x0 - 200 - x, 0, x - BOX.x1 - 200), Math.max(BOX.z0 - 200 - z, 0, z - BOX.z1 - 200));
    return Math.max(was, lerp(SURFACE + 65 + 0.25 * Math.max(0, was - 330), was, smoothstep(0, 900, out)));
  });
  land.shape((x, z, was) => {
    const d = shore(x, z);
    if (d > 260) return was;
    const bed = d > 0 ? SURFACE + 25 + d * 0.25 : lerp(SURFACE - 30, -720, smoothstep(0, 1250, -d)) ;
    return d > 0 ? Math.min(was, lerp(bed, was, smoothstep(0, 260, d))) : bed;
  });
  land.shape((x, z, was) => lerp(-1350, was, smoothstep(330, 480, Math.hypot(x - DRAIN.x, z - DRAIN.z))));
  land.plateau({ x: ISLE.x, z: ISLE.z, rx: 330 }, SURFACE + 60, 520);
  // The stream that feeds the fall.
  land.plateau({ x: FALL.x, z: FALL.z - 480, rx: 420, rz: 330 }, FALL.top - 130, 200);
  land.plateau({ x: TUB.x, z: TUB.z, rx: 1000, rz: 1350 }, 380, 600);
  land.paint((x, z, y, flat) => {
    const d = shore(x, z);
    if (Math.hypot(x - DRAIN.x, z - DRAIN.z) < 620 && d < 0) return { mat: 'tiles', tint: [0.8, 0.9, 0.9] };
    if (d < 150 && y < SURFACE + 70) return flat < 0.7 ? { mat: 'rock' } : { mat: 'sand', tint: y < SURFACE ? [0.7, 0.75, 0.75] : [1, 1, 1] };
    return null;
  });
}

export function build(w: World): void {
  const { rng } = w;
  w.waters.push({ minX: FALL.x - FALL.w / 2, maxX: FALL.x + FALL.w / 2, minZ: FALL.z - 90, maxZ: FALL.z + 420, surfaceY: FALL.top + 10, floorY: SURFACE - 200 });
  w.waters.push({ minX: FALL.x - 430, maxX: FALL.x + 430, minZ: FALL.z - 830, maxZ: FALL.z - 90, surfaceY: FALL.top + 10, floorY: FALL.top - 200 });
  w.waters.push({ minX: BOX.x0, maxX: BOX.x1, minZ: BOX.z0, maxZ: BOX.z1, surfaceY: SURFACE, floorY: -1500 });
  waterfall(w);
  drain(w);
  church(w);
  bathtub(w);
  // ---- island with a door on it
  p.door(w.here(ISLE.x + 60, ISLE.z - 40, 0.8), [0.5, 0.8, 0.9], 0.7); p.palm(w.here(ISLE.x - 140, ISLE.z + 60), rng, 620); p.palm(w.here(ISLE.x - 60, ISLE.z + 180), rng, 480);
  w.coin(ISLE.x + 90, SURFACE + 150, ISLE.z + 20); w.crate(ISLE.x + 170, ISLE.z + 90);
  // ---- lily pads that go up and down, from the jetty to the island
  for (const [i, x, z, r] of [[0, -4900, 4350, 210], [1, -5450, 4250, 190], [2, -6000, 4450, 220], [3, -6480, 4560, 180]] as const) {
    w.platform('lily', v(x, SURFACE + 12, z), { type: 'bob', amplitude: v(0, 26 + i * 6, 0), periodTicks: 90 + i * 17 }, k => {
      k.with({ mat: 'leaves', tint: [0.7, 1, 0.5], tex: 420 }).lathe([[r * 0.8, -14], [r, 0], [r * 1.02, 16], [r * 0.9, 8], [0, 8]], 12);
      if (i % 2) for (let q = 0; q < 6; q++) k.with({ mat: 'plasterPink', collide: false }).at(r * 0.4, 8, -r * 0.3, q * TAU / 6).tilt(-0.7).box(34, 90, 8, { top: [0.2, 1] });
    });
    if (i % 2) w.coin(x, SURFACE + 120, z);
  }
  // ---- jetty
  const jetty = w.brush.at(-4000, SURFACE + 46, 4300, -Math.PI / 2 - 0.05).with({ mat: 'planks', grime: 0.2 });
  jetty.with({ draw: false }).at(0, 0, 310).box(230, 18, 690, { bottom: false, skip: 'fblr' }); // from above only: people walk in under it from the beach
  for (let i = 0; i < 11; i++) jetty.with({ collide: false }).at((i % 3) * 7 - 7, 0, i * 62, 0.05 * ((i * 7) % 3 - 1)).box(230, 18, 52);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) jetty.at(s * 112, -420, 40 + i * 190).with({ mat: 'bark' }).cyl(17, 13, 490 + (i % 2) * 40, 5, { bottom: false });
  p.lamp(jetty.at(-90, 18, 630, 2), 260);
  // The trail from the hub: along the jetty, over the water, and down to the plughole.
  for (const i of [150, 480]) { const q = jetty.world(v(0, 93, i)); w.coin(q.x, q.y, q.z); }
  for (const [x, z] of [[-4950, 4660], [-5250, 5010], [-5560, 5370]] as const) w.coin(x, SURFACE, z);
  // ---- things people threw in
  for (const [x, z, y, make] of [
    [-6900, 5900, -0.3, (b: ReturnType<World['here']>) => p.busStop(b)], [-5300, 5000, 0.2, (b: ReturnType<World['here']>) => p.toilet(b.scale(1.6))], [-7300, 5400, 0.1, (b: ReturnType<World['here']>) => p.sofa(b.scale(1.4), [0.7, 1, 0.8])],
    [-6300, 6900, 0.25, (b: ReturnType<World['here']>) => p.fridge(b, 380)], [-7900, 3300, 0.15, (b: ReturnType<World['here']>) => p.tv(b, 420)],
  ] as const) make(w.here(x, z, x * 0.01).tilt(y, y * 0.7));
  for (let i = 0; i < 9; i++) { const a = i * 2.2, r = 700 + i * 130, x = MAIN.x + Math.sin(a) * r, z = MAIN.z + Math.cos(a) * r; w.here(x, z, a).with({ mat: 'leaves', tint: [0.5, 0.9, 0.6], collide: false }).deform(all(bend(700, 0.6), twist(700, 2))).box(70, 650, 10, { seg: [1, 4, 1], top: [0.2, 1] }); }
  // ---- reeds, willows and pots of nothing round the shore
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = MAIN.r + 330 + rng.range(0, 260), x = MAIN.x + Math.sin(a) * r, z = MAIN.z + Math.cos(a) * r; if (w.ground(x, z) < SURFACE + 20 || w.ground(x, z) > 900 || Math.hypot(x + 4000, z - 4300) < 450) continue; if (i % 3) p.roundTree(w.here(x, z), rng, rng.range(420, 600), rng.range(200, 280), [0.85, 1.05, 0.75]); else p.boulder(w.here(x, z), rng, rng.range(110, 210)); }
  w.npc('swimmer', -6500, 4300, 0.5, { floor: 1050, path: [0, 1, 2, 3, 4].map(i => v(-6300 + Math.sin(i / 5 * TAU) * 1300, 950 + (i % 2) * 330, 4700 + Math.cos(i / 5 * TAU) * 1100)) });
  w.region('lake', -9900, -1500, 1700, -3300, 2600, 10300);
}

function waterfall(w: World): void {
  const f = FALL, sheet = w.brush.at(f.x, 0, f.z).with({ mat: 'glass', collide: false, grime: 0, tex: 380, jag: 0.12 });
  // Three curtains, each its own shape, over the lip and into the lake.
  for (const [k, off, wide] of [[0, 0, 500], [1, 55, 380], [2, 105, 250]] as const) {
    const line = spline([v(0, f.top + 14, -260), v(0, f.top + 12, 60 + off), v(0, f.top - 160, 205 + off), v(0, f.top - 800, 275 + off), v(0, SURFACE + 200, 300 + off), v(0, SURFACE - 60, 310 + off)], 2);
    for (const s of [1, -1]) sheet.patch(4, line.length - 1, (i, j) => { const q = line[j]!; return v((i / 4 - 0.5) * wide * (1 + 0.12 * Math.sin(j * 2 + k)), q.y, q.z + 26 * Math.sin(i * 2.2 + j + k)); }, () => v(0, 0.3 * s, s));
  }
  for (let i = 0; i < 7; i++) sheet.with({ mat: 'snow' }).at(-240 + i * 80, SURFACE, 330 + (i % 3) * 60).ball(75, 46, 70, 7, 3, { lump: 0.2, seed: i });
  for (const s of [-1, 1]) p.boulder(w.brush.at(f.x + s * 370, f.top - 20, f.z + 20), w.rng, 190);
  w.coinArc(v(f.x, SURFACE + 200, f.z + 220), v(f.x, f.top + 100, f.z + 120), 0, 3);
}

function drain(w: World): void {
  const d = DRAIN, b = w.brush.at(d.x, -700, d.z).with({ mat: 'metal', grime: 0, shade: 0.8, tex: 300 });
  b.lathe([[520, -40], [540, 30], [470, 62], [400, 40], [390, -500]], 16);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.3; b.with({ mat: 'rust', collide: false }).at(Math.sin(a) * 250, 10, Math.cos(a) * 250, a).box(60, 34, 320); } // bars to look at: whoever comes up under them with the star had a roof over their head
  w.star('plughole', d.x, d.z);
  for (let i = 0; i < 3; i++) w.coin(d.x, SURFACE - 250 - i * 420, d.z);
  // The plug, on its chain, lying next to the job.
  const plug = w.here(d.x + 900, d.z - 500, 0.4, 90).tilt(0.35, 0.2); plug.with({ mat: 'rubber', smooth: true }).lathe([[0, -120], [330, -120], [390, 60], [390, 110], [120, 130], [0, 130]], 14); plug.with({ mat: 'metal' }).at(0, 130, 0).tube([0, 1, 2, 3, 4, 5, 6].map(i => v(0, 70 - Math.cos(i / 6 * TAU) * 70, Math.sin(i / 6 * TAU) * 70)), 16, 5, { caps: false });
  p.rope(w.brush, v(d.x + 860, w.ground(d.x + 860, d.z - 500) + 260, d.z - 480), v(d.x + 380, -660, d.z - 150), 60, 16, 'metal');
}

/** Only the spire is dry. */
function church(w: World): void {
  const x = -5350, z = 4150, g = w.ground(x, z), h = SURFACE + 160 - g, b = w.here(x, z, 0.5).deform(all(lean(0.09, 0.03), jitter(12, 8))).with({ mat: 'brick', tex: 300, tint: [0.75, 0.9, 0.85] });
  b.at(0, -80, 0).box(420, h + 80, 420, { seg: [1, 4, 1], bottom: false }); b.with({ mat: 'roof', tint: [0.6, 0.75, 0.75] }).at(0, h, 0).deform(twist(700, 0.35)).cyl(330, 0, 760, 6);
  b.with({ mat: 'gold' }).at(0, h + 750, 0).ball(34, 34, 34, 7, 4); b.at(0, -60, 620).box(560, h * 0.4 + 60, 860, { bottom: false });
  for (const s of [-1, 1]) b.with({ mat: 'roof', tint: [0.6, 0.75, 0.75] }).face([v(s * 310, h * 0.36, 170), v(s * 310, h * 0.36, 1080), v(0, h * 0.72, 1080), v(0, h * 0.72, 170)], v(s, 1, 0));
  b.face([v(-280, h * 0.38, 1048), v(280, h * 0.38, 1048), v(0, h * 0.7, 1048)], v(0, 0, 1));
}

function bathtub(w: World): void {
  const t = TUB, g = 380, b = w.brush.at(t.x, g + t.h * 0.25, t.z), level = g + t.h * 0.25 + t.h * 0.84;
  p.bathtub(b, t.l, t.w, t.h);
  // Two boxes, because the tub gets narrower downwards and water is drawn with sides.
  for (const [k, from, to] of [[0.4, 0.62, 1.09], [0.26, 0.44, 0.62]] as const) w.waters.push({ minX: t.x - t.w * k, maxX: t.x + t.w * k, minZ: t.z - t.l * k, maxZ: t.z + t.l * k, surfaceY: g + t.h * to, floorY: g + t.h * from });
  // Foam round the edge, where a square of water meets a round tub.
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, k = 0.8, cx = Math.cos(a), sx = Math.sin(a), x = Math.sign(cx) * Math.abs(cx) ** 0.45 * t.w / 2 * k, z = Math.sign(sx) * Math.abs(sx) ** 0.45 * t.l / 2 * k; b.with({ mat: 'snow', grime: 0, collide: false }).at(x, t.h * 0.84, z).ball(w.rng.range(90, 150), w.rng.range(50, 90), w.rng.range(90, 150), 6, 3, { lump: 0.15, seed: i }); }
  // Taps, one of them running.
  const end = b.at(0, t.h * 1.02, -t.l / 2 - 40); end.with({ mat: 'tiles' }).at(0, -t.h * 1.2, -150).box(900, t.h * 1.2, 330, { bottom: false }); p.tap(end.at(0, 0, -130), 850);
  b.with({ mat: 'glass', collide: false, grime: 0, tex: 300 }).at(0, t.h * 0.8, -t.l / 2 + 408).deform(bulge(800, -0.25)).cyl(75, 60, 830, 8);
  // Towel over the side: the way up. Soap on the corner, brush in the water.
  const towel = b.with({ mat: 'plaster', tint: [0.55, 0.8, 1], surface: 'notSlippery', tex: 300 });
  towel.sweep([v(t.w * 0.5 + 1500, -t.h * 0.27, 200), v(t.w * 0.5 + 800, t.h * 0.32, 180), v(t.w * 0.5 + 90, t.h * 1.06, 200), v(t.w * 0.44, t.h * 1.07, 200), v(t.w * 0.38, t.h * 0.7, 200)], [[-230, -16], [230, -16], [230, 16], [-230, 16]]);
  b.with({ mat: 'gum', smooth: true }).at(-t.w * 0.5, t.h * 1.13, t.l * 0.35).ball(200, 75, 130, 10, 5);
  const q = b.world(v(-120, 0, 380));
  w.platform('duck', v(q.x, level - 60, q.z), { type: 'bob', amplitude: v(0, 40, 0), periodTicks: 110 }, k => p.duck(k, 620), 1.9);
  for (let i = 0; i < 3; i++) { const o = b.world(v(-150 + i * 120, 0, -500 + i * 260)); w.coin(o.x, level - 220, o.z); }
  w.npc('belly', t.x + 1350, t.z - 900, 2.2);
}
