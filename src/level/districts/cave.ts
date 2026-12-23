/**
 * North-west: the highland, and what is under it. A low passage with steps, a lava hall with stones that move, a crystal grotto, two
 * corners too tight to stand in, and a hole in the roof that only goes one way.
 */
import { lerp, smoothstep, TAU } from '../../math.ts';
import { noise2, v } from '../geo.ts';
import { jitter } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

const TOP = 2300, F = 430;
const MOUTH = { x0: -6900, x1: -6300, z0: -3900, z1: -3600 };
const SINK = { x0: -9000, x1: -8400, z0: -6600, z1: -6000 };
const LAVA = { x: -7450, z: -6350, rx: 950, rz: 780, y: 300 };
/** The cleft: walls meet at its tip, and above the tip is a chimney. */
const TIP = { x: -6300, z: -8350 };
/** Another one, with somebody stuck in it. */
const TAKEN = { x: -10150, z: -5350 };

export function land(w: World): void {
  const { land } = w;
  land.plateau({ x: -8200, z: -6300, rx: 3300, rz: 2900 }, TOP, 420, 200);
  land.plateau({ x: -9750, z: -1500, rx: 1750, rz: 3300 }, 2480, 420, 180);
  land.plateau({ x: -8650, z: 900, rx: 1500, rz: 1250 }, 2120, 380, 120);
  land.shape((x, z, was) => was + (was > 2000 ? 90 * noise2(x / 600, z / 600, 21) : 0));
  land.road([{ x: -3300, z: -2300, y: 430 }, { x: -4700, z: -1900, y: 830 }, { x: -6100, z: -1200, y: 1400 }, { x: -7500, z: -1050, y: 1960 }, { x: -8700, z: -1500, y: 2470 }], 480, 380, { mat: 'dirt' });
  land.road([{ x: -3300, z: -2350, y: 430 }, { x: -5000, z: -3000, y: 430 }, { x: -6600, z: -3250, y: F }], 420, 260, { mat: 'dirt' });
  // Cut the cliff straight where the way in is.
  land.pad(-7000, -4300, -6200, -3900, TOP, 260); land.pad(-7100, -3600, -6100, -3150, F, 40);
  // The road into the painted tunnel, which stands level.
  land.plateau({ x: -9050, z: -600, rx: 560 }, 2328, 260); land.road([{ x: -7900, z: -465 }, { x: BATH.x, z: BATH.z }], 260, 0, { mat: 'concreteDark' });
  land.pad(SINK.x0 - 60, SINK.z0 - 60, SINK.x1 + 60, SINK.z1 + 60, TOP, 300);
  land.hole(MOUTH.x0, MOUTH.z0, MOUTH.x1, MOUTH.z1); land.hole(SINK.x0, SINK.z0, SINK.x1, SINK.z1);
}

const oval = (x: number, z: number, cx: number, cz: number, rx: number, rz: number): number => (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * Math.min(rx, rz);
/** A wedge with its tip at (tx, tz), opening towards `yaw`, half-angle `half`, `long` deep. */
const wedge = (x: number, z: number, tx: number, tz: number, yaw: number, half: number, long: number): number => {
  const dx = x - tx, dz = z - tz, along = dx * Math.sin(yaw) + dz * Math.cos(yaw), across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
  return Math.max(across * Math.cos(half) - along * Math.sin(half), along - long);
};
const inside = (x: number, z: number): number => Math.min(
  Math.max(Math.abs(x + 6600) - 230, z + 3900, -5400 - z),           // the low passage
  oval(x, z, -7650, -6250, 1650, 1150),                               // lava hall
  oval(x, z, -9750, -7350, 850, 760), Math.max(Math.abs(x + z * 0 + 9000 + (z + 6900) * 0.5) - 260, Math.abs(z + 6900) - 700), // grotto and the way to it
  wedge(x, z, TIP.x, TIP.z, -0.42, 0.33, 1500),                       // the cleft
  wedge(x, z, TAKEN.x, TAKEN.z, 1.75, 0.36, 1200),                    // the other one
);
const floorAt = (x: number, z: number): number => {
  if (z > -5400 && x > -7000 && x < -6200) return F + 34 * Math.max(0, Math.min(14, Math.floor((-4150 - z) / 80))); // steps up through the passage
  const hall = F + 34 * 14 - 100 - 270 * smoothstep(-5300, -5900, z), pool = oval(x, z, LAVA.x, LAVA.z, LAVA.rx, LAVA.rz);
  const y = pool < 0 ? LAVA.y - 120 : hall + 22 * noise2(x / 260, z / 260, 31);
  return lerp(y, 720 + 30 * noise2(x / 200, z / 200, 32), smoothstep(-6650, -7150, z) * smoothstep(-8500, -9000, x));
};
/** Never less than 235 over the floor: enough to walk, not enough to jump. */
const ceilAt = (x: number, z: number): number => Math.max(floorAt(x, z) + 235, roofAt(x, z));
const roofAt = (x: number, z: number): number => {
  if (z > -5250 && x > -7000 && x < -6200) return 0;
  const tip = Math.hypot(x - TIP.x, z - TIP.z), sink = x > SINK.x0 - 320 && x < SINK.x1 + 320 && z > SINK.z0 - 320 && z < SINK.z1 + 320;
  if (sink) return 1500;
  const hall = 1450 + 130 * noise2(x / 420, z / 420, 33) - 620 * smoothstep(0.5, 1.15, Math.hypot((x + 7650) / 1650, (z + 6250) / 1150));
  return Math.max(tip < 620 ? 2060 : 0, x < -9000 && z < -6500 ? 1790 + 90 * noise2(x / 200, z / 200, 34) : z < -7100 ? 1000 : hall);
};

export function build(w: World): void {
  const rock = w.brush.with({ mat: 'cliff', grime: 0, shade: 0.72, tex: 380, jag: 0.14 });
  const floor = rock.cavern({
    x0: -10800, z0: -8900, x1: -5800, z1: -3900, cell: 200, inside, bulge: 70, floor: floorAt, ceil: ceilAt,
    floorLook: (x, z) => (oval(x, z, LAVA.x, LAVA.z, LAVA.rx, LAVA.rz) < 0 ? { mat: 'rock', shade: 0.6 } : x < -9000 && z < -6500 ? { mat: 'ice', shade: 0.75, tint: [0.7, 0.8, 1] } : { mat: 'rock', shade: 0.85 }),
    // The chimney of the cleft is ice: nobody kicks off ice, so the walls do not help. The corner does.
    wallLook: (x, z) => (Math.hypot(x - TIP.x, z - TIP.z) < 900 ? { mat: 'ice', surface: 'ice', shade: 0.75, tint: [0.75, 0.9, 1.05] } : {}),
    ceilLook: { mat: 'rock', shade: 0.6 }, tips: [TIP, TAKEN], door: (_x, z) => z > -3910, sky: (x, z) => x > SINK.x0 && x < SINK.x1 && z > SINK.z0 && z < SINK.z1,
  });
  // ---- lava, glowing on whatever is near it
  const hot = w.brush.with({ mat: 'lava', surface: 'lava', grime: 0, tex: 420 }), ring = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return v(LAVA.x + Math.sin(a) * LAVA.rx * 1.08, LAVA.y, LAVA.z + Math.cos(a) * LAVA.rz * 1.08); });
  for (let i = 0; i < 14; i++) hot.face([v(LAVA.x, LAVA.y, LAVA.z), ring[i]!, ring[(i + 1) % 14]!], v(0, 1, 0));
  for (const [i, path] of [[v(-6750, LAVA.y + 60, -6350), v(-8450, LAVA.y + 60, -6250)], [v(-7300, LAVA.y + 170, -5750), v(-7700, LAVA.y + 330, -6950)]].entries())
    w.platform('stone', path[0]!, { type: 'path', points: path, ticksPerLeg: 150 - i * 30, pauseTicks: 25 }, k => { k.with({ mat: 'rock', jag: 0.12 }).deform(jitter(12, i)).lathe([[60, -120], [190, -50], [200, 0]], 8); k.with({ mat: 'rock' }).lathe([[200, 0], [0, 0]].map(q => [q[0]!, q[1]!] as const), 8); });
  for (let i = 0; i < 2; i++) w.coin(-7200 - i * 800, LAVA.y + 230, -6330);
  // ---- stalagmites and stalactites
  for (const [x, z, h, r] of [[-6750, -5650, 420, 110], [-8850, -5780, 330, 90], [-7200, -7150, 380, 100], [-8500, -7050, 520, 120], [-6450, -6500, 300, 80]] as const) { rock.at(x, floorAt(x, z) - 40, z).deform(jitter(14, 3)).cyl(r, 0, h, 6, { bottom: false }); rock.at(x + 130, ceilAt(x + 130, z) + 60, z - 90).tilt(Math.PI).deform(jitter(14, 5)).cyl(r * 0.9, 0, h * 0.8, 6, { bottom: false }); }
  // ---- grotto: crystals, and the star on the biggest
  const tints = [[0.8, 0.6, 1.1], [0.6, 1, 1.1], [1.2, 0.7, 0.95]] as const;
  for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 330 + (i % 5) * 95, x = -9750 + Math.sin(a) * r, z = -7350 + Math.cos(a) * r * 0.85; p.crystal(w.brush.at(x, floorAt(x, z) - 20, z, a + Math.PI), 200 + (i * 97) % 330, tints[i % 3]!, 0.1 + (i % 4) * 0.12); }
  const g = w.brush.at(-9850, 720, -7480).with({ mat: 'ice', grime: 0, tint: [0.75, 0.65, 1.1], jag: 0.15 });
  for (const [x, z, h, r] of [[330, 260, 270, 130], [60, 330, 520, 120], [-190, 120, 740, 170]] as const) g.at(x, -40, z).deform(jitter(10, h)).cyl(r * 0.8, r, h, 6, { bottom: false });
  w.star('geode', -10040, -7360, { floor: 1420 });
  w.coin(-9520, 1040, -7220); w.coin(-9790, 1290, -7150);
  // ---- the cleft: 38 degrees between the walls, a chimney over the tip, and a shelf at the top of it
  const cx = TIP.x + Math.sin(-0.42) * 430, cz = TIP.z + Math.cos(-0.42) * 430;
  w.brush.at(cx, 1560, cz, -0.42).with({ mat: 'rock', grime: 0, shade: 0.8 }).deform(jitter(8, 2)).box(330, 60, 190, { seg: [2, 1, 1] });
  for (let i = 0; i < 2; i++) w.coin(TIP.x + Math.sin(-0.42) * 240, 780 + i * 420, TIP.z + Math.cos(-0.42) * 240);
  p.crystal(w.brush.at(cx - 90, 1610, cz + 20, 1), 130, [0.6, 1, 1.1]);
  w.star('cleft', cx, cz, { floor: 1620 });
  const stuck = { x: TAKEN.x + Math.sin(1.75) * 170, z: TAKEN.z + Math.cos(1.75) * 170 };
  w.npc('vibrator', stuck.x, stuck.z, 1.75 + Math.PI, { floor: floor(stuck.x, stuck.z) });
  // ---- shaft of the sinkhole
  const s = SINK, wall = w.brush.with({ mat: 'cliff', grime: 0, fade: q => lerp(0.5, 1, smoothstep(1450, TOP, q.y)) });
  for (const [a, c, n] of [[v(s.x0, 0, s.z0), v(s.x1, 0, s.z0), v(0, 0, 1)], [v(s.x0, 0, s.z1), v(s.x1, 0, s.z1), v(0, 0, -1)], [v(s.x0, 0, s.z0), v(s.x0, 0, s.z1), v(1, 0, 0)], [v(s.x1, 0, s.z0), v(s.x1, 0, s.z1), v(-1, 0, 0)]] as const)
    wall.quad(v(a.x, 1470, a.z), v(c.x, 1470, c.z), v(c.x, TOP, c.z), v(a.x, TOP, a.z), n, 2, 3);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; p.boulder(w.here(-8700 + Math.sin(a) * 480, -6300 + Math.cos(a) * 480), w.rng, w.rng.range(80, 140)); }
  for (let i = 0; i < 2; i++) w.coin(-8700, 1100 + i * 600, -6300);
  p.sofa(w.brush.at(-8750, floor(-8750, -6300), -6300, 2.5).with({ shade: 0.8 }), [0.9, 0.6, 0.4]); // somebody else fell in and made the best of it
  door(w);
  highland(w);
  w.crate(-7250, -5480, floor(-7250, -5480)); w.crate(-9150, -6900, floor(-9150, -6900));
  w.npc('screamer', -6600, -5650, 0.2, { floor: floor(-6600, -5650) });
  w.region('cave', -11000, 100, -9100, -5650, 2080, -3650);
}

/** The way in: teeth of rock round a hole, tall enough to cover the cut in the hill. */
function door(w: World): void {
  const b = w.brush.at(-6600, F - 60, -3740).with({ mat: 'cliff', tex: 420, jag: 0.12 }).deform(jitter(26, 12));
  b.arch(760, TOP - F + 130, 400, 440, 430, 6);
  w.brush.with({ mat: 'dirt', grime: 0, shade: 0.85 }).face([v(-6900, F, -3990), v(-6300, F, -3990), v(-6300, F, -3520), v(-6900, F, -3520)], v(0, 1, 0));
  for (const s of [-1, 1]) for (const [k, h] of [[0, 900], [1, 1500]] as const) b.at(s * (430 + k * 130), 0, 40 - k * 60, s * 0.3).box(260, h, 330, { top: [0.6, 0.6], bottom: false });
  for (const s of [-1, 1]) { p.pole(w.here(-6600 + s * 330, -3420), 230, 14, 'bark'); w.here(-6600 + s * 330, -3420, 0, 225).with({ mat: 'lava', grime: 0, collide: false }).ball(34, 46, 34, 6, 4); }
}

/** On the line from the hub stairs over the nail, where that comes down on the highland at 200 to 300, backwards: a tunnel, says the picture. It is a bathroom. */
const BATH = { x: -8890, z: -585, yaw: Math.atan2(1, 0.12) };
function bathroom(w: World): void {
  const b = w.brush.at(BATH.x, 2335, BATH.z, BATH.yaw), tile = { mat: 'tiles', tint: [0.75, 0.95, 1], tex: 300 } as const;
  p.paintedTunnel(b, 1000, 640, [1.1, 0.95, 0.8]);
  for (const s of [-1, 1]) b.at(s * 340, 0, -90).tilt(0.42).with({ mat: 'planks' }).box(24, 560, 24);
  // The room behind it: three walls and no roof, one of them with a way out in it.
  b.with({ ...tile, tint: [1, 1, 1] }).at(0, -300, -470).box(720, 308, 860, { bottom: false });
  b.at(0, 0, -880).with(tile).wall(720, 430, 60); b.at(-345, 0, -455).with(tile).wall(790, 300, 30, [], tile); b.at(345, 0, -455, Math.PI / 2).with(tile).wall(790, 300, 30, [{ x: 160, y: 0, w: 190, h: 260, kind: 'open' }], tile);
  p.toilet(b.at(-170, 8, -770), [1, 0.85, 0.9]); p.bathtub(b.at(150, 62, -690, 0.1), 420, 220, 170); p.lamp(b.at(-290, 8, -420, 1.5), 300);
  b.at(-60, 8, -640).with({ mat: 'carpet', tint: [0.6, 1, 0.8], collide: false }).box(170, 6, 110);
  // He is in it. Foam, for decency.
  const man = b.world(v(150, 147, -690)); w.npc('watcher', man.x, man.z, BATH.yaw, { floor: man.y });
  for (let i = 0; i < 7; i++) b.at(150 + Math.sin(i * 0.9) * 62, 176, -690 + Math.cos(i * 0.9) * 150).with({ mat: 'snow', grime: 0, collide: false }).ball(48, 30, 52, 6, 3, { lump: 0.2, seed: i });
  const c = b.world(v(-60, 83, -640)); w.coin(c.x, c.y, c.z);
}

function highland(w: World): void {
  bathroom(w);
  // Standing stones, which are fridges.
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = -9800 + Math.sin(a) * 620, z = -2900 + Math.cos(a) * 620; if (i !== 4) p.fridge(w.here(x, z, a + Math.PI).tilt(w.rng.range(-0.08, 0.08), w.rng.range(-0.08, 0.08)), 430 + (i % 3) * 50, i % 4 === 2 ? [0.7, 0.9, 0.7] : [1, 1, 0.97]); }
  w.here(-9800 + Math.sin(0.35) * 620, -2900 + Math.cos(0.35) * 620, 0.35, 440).with({ mat: 'plaster' }).box(560, 90, 190);
  w.npc('watcher', -9800, -2900, 1.2);
  for (const [x, z, h] of [[-7600, -4600, 560], [-6700, -5400, 640], [-6000, -6700, 580], [-9900, -7900, 520], [-10600, -6600, 600], [-7300, -8100, 560], [-9000, -4300, 500], [-10700, -3700, 540], [-8500, 300, 520], [-9300, 900, 560]] as const) p.pine(w.here(x, z), w.rng, h, h * 0.3, { tint: [0.9, 1, 0.7] });
  p.table(w.here(-6900, -6900, 0.4), 900, 520, 420, { mat: 'planks', tint: [1, 0.9, 0.8] }); p.chair(w.here(-7000, -7500, 0.1), 900, [1, 0.9, 0.8]); w.coin(-6900, w.ground(-6900, -6900) + 510, -6900);
  w.crate(-7900, -4100);
}
