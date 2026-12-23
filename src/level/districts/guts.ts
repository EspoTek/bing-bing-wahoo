/**
 * South-east: somebody enormous, asleep, sunk into the ground up to the chin, facing the hub with their mouth open. In over the tongue,
 * up past the tonsils (or off the uvula), and out through the nose or an ear.
 */
import { spline, v } from '../geo.ts';
import type { Vec3 } from '../../contracts.ts';
import { lerp, smoothstep, TAU } from '../../math.ts';
import { all, bend, bulge, jitter, type Brush } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

const HEAD = { x: 7300, z: 7100, yaw: -2.36 }, Y = 430;
const FAR = { x: 11750, z: 10900, top: 1080 };
const RX = 1500, RZ = 1750, MID = 1050, TOP = 1850;
/** The mouth: half its width as an angle, its bottom and its top. */
const MOUTH = { a: 0.46, y0: 60, y1: 690 };

export function land(w: World): void {
  w.land.plateau({ x: HEAD.x, z: HEAD.z, rx: 2300 }, Y, 900);
  w.land.mound(HEAD.x + 1500, HEAD.z + 1500, 1500, 420);
  w.land.mound(FAR.x, FAR.z, 600, 700);
  w.land.paint((x, z) => { const d = Math.hypot(x - HEAD.x, z - HEAD.z); return d < 1500 ? { mat: 'dirt', tint: [1, 0.85, 0.8] } : null; });
}

/** The skin at angle a (0 = the face) and height y. */
function skin(a: number, y: number): Vec3 {
  const up = Math.min(1, Math.max(0, (y - MID) / TOP)), k = y > MID ? Math.sqrt(Math.max(0, 1 - up * up)) : 1 - 0.1 * ((MID - y) / MID) ** 2;
  const front = Math.max(0, Math.cos(a)), side = Math.abs(Math.sin(a));
  let r = k * (1 + 0.03 * Math.sin(a * 7 + y / 300));
  r += 0.13 * front ** 6 * smoothstep(2100, 1850, y) * smoothstep(1500, 1750, y); // brow
  r -= 0.1 * front ** 2 * smoothstep(1750, 1600, y) * smoothstep(1050, 1300, y) * smoothstep(0.12, 0.3, Math.abs(a)) * smoothstep(0.75, 0.55, Math.abs(a)); // eye sockets
  r += 0.09 * smoothstep(0.45, 0.7, Math.abs(a)) * smoothstep(1.2, 0.9, Math.abs(a)) * smoothstep(300, 600, y) * smoothstep(1100, 800, y); // cheeks
  r += 0.12 * front ** 4 * smoothstep(260, 60, y); // chin
  return v(Math.sin(a) * RX * r * (1 + 0.04 * side), y, Math.cos(a) * RZ * r);
}

export function build(w: World): void {
  const b = w.brush.at(HEAD.x, Y, HEAD.z, HEAD.yaw).with({ tex: 420 });
  shell(b, w);
  face(b, w);
  inside(b, w);
  out(w);
  // The head is turned by an eighth, so a square region is a diamond in it and never sticks out. The nose gets its own.
  w.region('guts', HEAD.x - 1080, Y - 50, HEAD.z - 1080, HEAD.x + 1080, Y + 1900, HEAD.z + 1080); w.region('guts', HEAD.x - 1500, Y + 820, HEAD.z - 1500, HEAD.x - 950, Y + 1350, HEAD.z - 950);
}

function shell(b: Brush, w: World): void {
  const m = MOUTH.a, as = [-Math.PI, -2.75, -2.35, -2, -1.75, -1.4, -1.1, -0.8, -m, -0.23, 0, 0.23, m, 0.8, 1.1, 1.4, 1.75, 2, 2.35, 2.75, Math.PI];
  const ys = [-140, MOUTH.y0, 280, 490, MOUTH.y1, 880, 1050, 1280, 1500, 1680, 1850, 2100, 2400, 2660, 2830, 2900];
  const hole = (a: number, y: number): boolean => (Math.abs(a) < m && y > MOUTH.y0 && y < MOUTH.y1) || (Math.abs(a) < 0.23 && y > 880 && y < 1280) || (a > 1.4 && a < 1.75 && y > 1050 && y < 1500);
  const stone = b.with({ mat: 'cliff', jag: 0.1 });
  for (let i = 0; i + 1 < as.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const a0 = as[i]!, a1 = as[i + 1]!, y0 = ys[j]!, y1 = ys[j + 1]!, am = (a0 + a1) / 2, ym = (y0 + y1) / 2;
    if (hole(am, ym)) continue;
    const q = [skin(a0, y0), skin(a1, y0), skin(a1, y1), skin(a0, y1)] as const, out = v(Math.sin(am) * RX, ym > 1800 ? 800 : 0, Math.cos(am) * RZ);
    const near = Math.abs(am) < 1.1 && ym < 1000 || Math.abs(am) < 0.35;
    const k = stone.with({ mat: ym > 2350 ? 'grassDark' : near ? 'flesh' : ym > 1850 && Math.abs(am) > 0.6 ? 'rock' : 'cliff', tint: near ? [0.92, 0.86, 0.82] : [1, 1, 1] });
    k.face([q[0], q[1], q[2]], out); k.face([q[0], q[2], q[3]], out);
  }
  // Hair, such as it is.
  for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 180 + i * 85, y = MID + TOP * Math.sqrt(Math.max(0, 1 - (r / RX) ** 2)); const at = b.world(v(Math.sin(a) * r, y - 40, Math.cos(a) * r * 1.1)); p.roundTree(w.brush.at(at.x, at.y, at.z, i), w.rng, w.rng.range(330, 520), w.rng.range(170, 240), i % 3 ? [0.9, 1, 0.8] : [1.6, 0.9, 0.4]); }
  // One sideburn, an earring, a nail in the temple.
  b.with({ mat: 'gold', grime: 0, collide: false }).at(-RX * 1.12, 560, -80).tube(Array.from({ length: 11 }, (_, i) => v(0, Math.cos(i / 10 * TAU) * 190, Math.sin(i / 10 * TAU) * 190)), 26, 6, { caps: false });
  b.with({ mat: 'metal' }).at(-RX * 0.94, 2150, 260).tilt(0, 1.1).cyl(34, 34, 420, 7, { lid: { mat: 'rust' } });
}

function face(b: Brush, w: World): void {
  const m = MOUTH;
  // Lips: one fat tube round the hole.
  const rim: Vec3[] = [];
  for (let i = 0; i <= 6; i++) rim.push(skin(lerp(-m.a, m.a, i / 6), m.y1 + 40 * Math.sin(i / 6 * Math.PI)));
  for (const y of [430, 200]) rim.push(skin(m.a + 0.02, y));
  for (let i = 0; i <= 6; i++) rim.push(skin(lerp(m.a, -m.a, i / 6), m.y0 - 25 - 70 * Math.sin(i / 6 * Math.PI)));
  for (const y of [200, 430, m.y1]) rim.push(skin(-m.a - 0.02, y));
  b.with({ mat: 'gum', smooth: true, tint: [0.95, 0.75, 0.78] }).tube(rim.map(q => v(q.x * 1.02, q.y, q.z * 1.02)), 105, 7, { caps: false, grow: t => 1 + 0.25 * Math.sin(t * 9) });
  // Teeth. Upper ones hang, lower ones leave a gap for the tongue; one is gold; one is a door.
  for (let i = 0; i < 7; i++) {
    const a = lerp(-m.a * 0.86, m.a * 0.86, i / 6), s = skin(a, m.y1 - 40), t = b.at(s.x * 0.94, 0, s.z * 0.94, a).with({ mat: i === 4 ? 'gold' : 'marble', tint: i === 4 ? [1, 1, 1] : [1, 0.95, 0.74], tex: 260 });
    if (i !== 2) t.at(0, m.y1 + 30, 0).tilt(Math.PI, 0.05 * (i - 3)).box(150, 175 + (i % 3) * 45, 95, { top: [0.72, 0.6] });
    if (i !== 3 && i !== 2) t.at(0, m.y0 - 40, 10).box(140, 170 + ((i * 2) % 3) * 40, 95, { top: [0.72, 0.6] });
  }
  const g = skin(-m.a * 0.29, m.y1), at = b.world(v(g.x * 0.94, 0, g.z * 0.94));
  w.platform('tooth', v(at.x, Y + 480, at.z), { type: 'bob', amplitude: v(0, 210, 0), periodTicks: 100 }, k => { k.with({ mat: 'marble', tint: [1, 0.95, 0.74], tex: 260 }).box(165, 230, 110, { top: [1.15, 1.2] }); }, HEAD.yaw - m.a * 0.29);
  // Eyes, shut. The left one not quite.
  for (const s of [-1, 1]) {
    const e = skin(s * 0.43, 1470), lid = b.at(e.x * 0.98, e.y, e.z * 0.98, s * 0.43).with({ mat: 'flesh', tint: [0.88, 0.78, 0.8], smooth: true });
    lid.ball(310, 230, 190, 12, 7);
    if (s < 0) { b.at(e.x * 0.98, e.y - 25, e.z * 0.98, s * 0.43).with({ mat: 'marble', grime: 0, smooth: true, collide: false }).ball(285, 120, 215, 12, 6); b.at(e.x * 0.98, e.y - 50, e.z * 0.98, s * 0.43).with({ mat: 'rubber', shade: 0.4, grime: 0, collide: false }).at(60, 0, 190).ball(52, 60, 40, 8, 5); }
    for (let i = 0; i < 6; i++) lid.with({ mat: 'rubber', shade: 0.4, collide: false, smooth: false }).at(-200 + i * 80, -110 - 40 * Math.sin(i / 5 * Math.PI), 150 + 40 * Math.sin(i / 5 * Math.PI)).tilt(-0.5).box(20, 14, 130, { top: [0.4, 1] });
    b.at(e.x * 1.03, 1800, e.z * 1.06, s * 0.43).tilt(0.1, s * -0.16).with({ mat: 'bark' }).at(0, -60, 0).box(520, 130, 150, { top: [0.8, 0.6] });
  }
  // The nose is hollow: skin outside, two passages inside (made in `inside`).
  const n = b.with({ mat: 'flesh', tint: [1, 0.84, 0.8], smooth: true });
  n.sweep(spline([v(0, 1640, 1560), v(0, 1420, 1780), v(0, 1150, 2060), v(0, 960, 2150)], 2), Array.from({ length: 10 }, (_, i): [number, number] => { const a = i / 10 * TAU; return [Math.cos(a) * 330, Math.sin(a) * 230]; }), { grow: t => 0.4 + 0.75 * smoothstep(0, 0.75, t), caps: false });
  for (const s of [-1, 1]) n.with({ mat: 'gum' }).at(s * 185, 930, 2075).tilt(0.3).lathe([[205, 60], [215, -10], [175, -45], [128, -20], [118, 70]], 12);
  n.at(0, 935, 2075).tilt(0.3).with({ smooth: false }).box(120, 50, 330); n.at(0, 950, 1905).box(560, 60, 120);
  // Ear on the open side is a balcony; the other is only an ear.
  for (const s of [-1, 1]) {
    const e = skin(s * 1.57, 1280), ear = b.at(e.x, 1280, e.z, s * 1.57).with({ mat: 'flesh', smooth: true, tint: [0.95, 0.8, 0.76] });
    ear.tube(spline([v(-60, -330, 0), v(-250, -130, 90), v(-330, 170, 170), v(-170, 420, 170), v(130, 440, 110), v(300, 210, 60), v(260, -80, 60), v(80, -330, 60), v(-60, -330, 0)], 2), 85, 7, { caps: false });
    if (s < 0) ear.at(0, 60, 20).ball(240, 330, 60, 10, 6);
    else ear.with({ mat: 'cheese', smooth: false }).at(0, -280, 60).box(420, 60, 330, { top: [0.8, 1] });
  }
}

function inside(b: Brush, w: World): void {
  const room = b.with({ mat: 'gum', grime: 0, shade: 0.88, tex: 330, jag: 0.1 }), wet = { mat: 'flesh', tint: [1, 0.72, 0.7] } as const;
  const oval = (x: number, z: number, cx: number, cz: number, rx: number, rz: number): number => (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * Math.min(rx, rz);
  const throat = (x: number, z: number): number => Math.hypot(x, z + 330);
  // ---- mouth: floor is the bed of the tongue, roof is ribbed
  const mouth = (x: number, z: number): number => Math.min(oval(x, z, 0, 180, 1080, 900), Math.max(Math.abs(x) - 640, z - 1700, 500 - z));
  room.cavern({
    x0: -1200, z0: -800, x1: 1200, z1: 1600, cell: 200, inside: mouth, bulge: 90,
    floor: (x, z) => 25 + 60 * smoothstep(700, 1500, z) + 0.00016 * x * x + 18 * Math.sin(x / 110 + z / 170), floorLook: () => wet,
    ceil: (x, z) => 940 - 250 * smoothstep(300, 1500, z) - 0.00022 * x * x + 26 * Math.sin(z / 62),
    door: (_x, z) => z > 1560, sky: (x, z) => throat(x, z) < 290, ceilLook: { tint: [0.9, 0.7, 0.75] },
  });
  // ---- tongue, unrolled out of the mouth like a carpet for somebody important
  b.with({ mat: 'gum', grime: 0, smooth: true, tint: [1, 0.62, 0.66], tex: 300 }).sweep(
    spline([v(0, 70, -420), v(0, 130, 100), v(0, 165, 700), v(0, 150, 1300), v(0, 130, 1800), v(0, 60, 2250), v(0, 14, 2800), v(0, 12, 3300), v(0, 60, 3520), v(0, 150, 3500)], 2),
    [[-330, -55], [330, -55], [345, 0], [190, 26], [0, 2], [-190, 26], [-345, 0]], { grow: t => 0.75 + 0.3 * Math.sin(Math.min(1, t * 1.15) * Math.PI) });
  // Tonsils, for climbing. The uvula, for hitting.
  const t = room.with({ mat: 'flesh', smooth: true, surface: 'notSlippery' });
  t.at(-620, 300, -100).ball(260, 170, 250, 10, 6); t.at(-150, 560, -480).ball(210, 160, 200, 10, 6); t.at(620, 200, -60).ball(270, 180, 250, 10, 6);
  const u = room.at(170, 0, 330).with({ mat: 'gum', surface: 'bounce', smooth: true, tint: [1, 0.55, 0.6] });
  u.deform(bend(400, 0)).lathe([[0, 330], [95, 350], [140, 430], [105, 540], [48, 640], [60, 950]], 10);
  room.with({ mat: 'gum', surface: 'bounce', tint: [1, 0.5, 0.55], smooth: true }).at(130, 110, -210).ball(230, 150, 210, 12, 5);
  w.npc('belly', ...xz(b, 420, 700), HEAD.yaw + 1, { floor: Y + 60 });
  // ---- sinus above the mouth: two nostrils forward, one ear canal
  const F = 1010, C = 1640, sinus = (x: number, z: number): number => Math.min(oval(x, z, 0, 0, 820, 700), Math.max(Math.abs(Math.abs(x) - 190) - 105, 0 - z, z - 2100), Math.max(Math.abs(z) - 170, 300 - x, x - 1700));
  const ground = (x: number, z: number): number => F + 14 * Math.sin(x / 90) + (z > 800 ? -0.07 * (z - 800) : 0) + (x > 700 ? 0.05 * (x - 700) : 0);
  room.with({ shade: 0.8, mat: 'gum', tint: [0.95, 0.85, 0.7] }).cavern({
    x0: -910, z0: -780, x1: 1560, z1: 1950, cell: 130, inside: sinus, bulge: 30,
    floor: ground, floorLook: (_x, z) => (z > 900 ? { mat: 'cheese', surface: 'slippery', tint: [0.7, 0.9, 0.4] } : wet),
    ceil: (x, z) => Math.max(ground(x, z) + 250, C - 340 * smoothstep(500, 900, z) - 260 * smoothstep(700, 1100, x) + 20 * Math.sin(x / 70 + z / 90) - 0.0003 * Math.min(800, Math.abs(x)) ** 2),
    door: (x, z) => z > 1900 || x > 1500, hole: (x, z) => throat(x, z) < 250, ceilLook: { tint: [0.8, 0.6, 0.65] },
  });
  room.at(0, 0, -330).lathe([[270, 900], [255, 1022]], 12, { inward: true });
  const s = b.world(v(-190, F - 60, 1720));
  w.star('nostril', s.x, s.z, { floor: s.y });
  for (const z of [1000, 1350]) { const c = b.world(v(-190, F + 40, z)); w.coin(c.x, c.y, c.z); }
  for (const x of [900, 1350]) { const c = b.world(v(x, F + 95, 0)); w.coin(c.x, c.y, c.z); }
  for (const [x, y, z] of [[-620, 545, -100], [-150, 800, -480], [30, 980, -330]] as const) { const c = b.world(v(x, y, z)); w.coin(c.x, c.y, c.z); }
  for (let i = 0; i < 3; i++) { const c = b.world(v(0, 120 + i * 40, 3000 - i * 600)); w.coin(c.x, c.y, c.z); }
  // Someone lives in here.
  const home = b.at(-430, F, -250, 1.2); p.sofa(home, [0.7, 0.8, 0.4], 240); p.lamp(b.at(-560, F, 120, 0.4), 260); p.tv(b.at(-120, F + 6, 330, -2.5), 130);
  w.npc('watcher', ...xz(b, -390, -200), HEAD.yaw + 1.2, { floor: Y + F + 60 });
  w.crate(...xz(b, 480, -240), Y + F + 5);
}
/** World x and z of a point in the head's own space. */
function xz(b: Brush, x: number, z: number): [number, number] { const q = b.world(v(x, 0, z)); return [q.x, q.z]; }

function out(w: World): void {
  // A gulper with their back to the island, looking at a lump of rock with a star on it.
  const g = { x: 9100, z: 8750 }, yaw = Math.atan2(FAR.x - g.x, FAR.z - g.z);
  w.npc('gulper', g.x, g.z, yaw, { scale: 1.2 });
  w.coinLine(g.x - Math.sin(yaw) * 560, g.z - Math.cos(yaw) * 560, g.x - Math.sin(yaw) * 260, g.z - Math.cos(yaw) * 260, 2);
  const low = w.ground(FAR.x, FAR.z) - 80, h = FAR.top - low, k = w.brush.at(FAR.x, low, FAR.z).with({ mat: 'cliff', grime: 0, tex: 420, jag: 0.12 }).deform(all(jitter(24, 9), bulge(h, -0.25)));
  k.lathe([[460, 0], [330, h * 0.5], [360, h * 0.86], [560, h * 0.97]], 9); k.with({ mat: 'grass' }).lathe([[560, h * 0.97], [540, h], [0, h]], 9);
  p.tv(w.brush.at(FAR.x + 180, FAR.top, FAR.z + 120, yaw + Math.PI), 260); p.sofa(w.brush.at(FAR.x - 190, FAR.top, FAR.z - 200, yaw), [1, 0.6, 0.6]);
  w.star('spat', FAR.x, FAR.z, { floor: FAR.top });
  // Graves, for the ones who went in.
  for (let i = 0; i < 9; i++) p.grave(w.here(5300 + (i % 3) * 190, 7900 + Math.floor(i / 3) * 230, -0.6 + (i % 2) * 0.3), w.rng);
  p.fence(w.here(5480, 7720, 0.1), 700, w.rng); p.lamp(w.here(5180, 7700, 0.6), 340);
  // The fork they dropped.
  const fork = w.here(4550, 6150, 0.9).tilt(0, 0.42).with({ mat: 'metal', tex: 300 }); fork.at(0, -120, 0).box(110, 1100, 46, { top: [1.3, 1] }); fork.at(0, 980, 0).box(340, 150, 50); for (let i = 0; i < 4; i++) fork.at(-135 + i * 90, 1130, 0).box(44, 520, 42, { top: [0.5, 0.6] });
  p.boulder(w.here(5250, 6350), w.rng, 260, 'pizza'); w.here(6300, 5350, 0.3).with({ mat: 'teeth', tint: [1, 0.95, 0.8] }).tilt(0.5, 0.3).box(210, 330, 170, { top: [0.7, 0.7] });
}
