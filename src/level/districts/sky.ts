/** Above everything: bits of ground that came loose, furniture, a rainbow, and a moon made of what you think. */
import { lerp, TAU } from '../../math.ts';
import { v } from '../geo.ts';
import type { Brush } from '../kit.ts';
import { jitter } from '../kit.ts';
import * as p from '../props.ts';
import type { World } from '../world.ts';

export const MOON = { x: 2300, y: 9000, z: 700, r: 640 };
/** Chunks of lawn: x, height of the grass, z, radius. */
const TOILET = [-5700, 2980, 3250, 430] as const, STOP = [-3850, 3850, 2350, 330] as const, ROOM = [-1900, 4650, 3400, 470] as const, FRIDGE = [900, 5550, 3900, 300] as const, PALM = [3100, 6450, 2500, 780] as const;

export function land(): void {}

function lawn(w: World, [x, y, z, r]: readonly [number, number, number, number]): Brush {
  const b = w.brush.at(x, y, z, x).with({ grime: 0 }).deform(jitter(r * 0.05, Math.round(z)));
  b.with({ mat: 'cliff', tex: 380, jag: 0.12 }).lathe([[0, -r * 1.35], [r * 0.28, -r * 0.95], [r * 0.7, -r * 0.42], [r, -50]], 9); b.with({ mat: 'grass' }).lathe([[r, -50], [r * 0.96, 0], [0, 6]], 9);
  return w.brush.at(x, y + 4, z).with({ grime: 0 });
}

export function build(w: World): void {
  p.toilet(lawn(w, TOILET).scale(2.2)); p.bush(w.brush.with({ grime: 0 }).at(TOILET[0] + 280, TOILET[1], TOILET[2] + 60), w.rng, 90);
  w.star('toilet', TOILET[0], TOILET[2], { floor: TOILET[1] + 4, lift: 400 });
  p.busStop(lawn(w, STOP)); w.npc('watcher', STOP[0] + 40, STOP[2] + 60, 0.4, { floor: STOP[1] + 4 });
  const room = lawn(w, ROOM); room.with({ mat: 'carpet', tex: 260 }).at(0, 2, 0, 0.5).box(560, 8, 420); p.sofa(room.at(0, 10, -130, 0.5), [0.95, 0.75, 0.4]); p.tv(room.at(110, 10, 190, 0.5 + Math.PI), 170); p.lamp(room.at(-230, 8, -120, 1), 260); p.door(room.at(-60, 4, 330, 0.5), [1, 0.5, 0.4], 0.4);
  p.fridge(lawn(w, FRIDGE).at(0, 0, 0, 0.7), 330, [1, 0.8, 0.75]); w.crate(FRIDGE[0] - 140, FRIDGE[2] + 60, FRIDGE[1] + 4);
  p.palm(lawn(w, PALM).at(-460, 0, 260), w.rng, 520); w.npc('belly', PALM[0] + 280, PALM[2] + 360, 1, { floor: PALM[1] + 4, scale: 1.2 });
  // A sofa that goes back and forth between the living room and the fridge, for snacks.
  const from = v(ROOM[0] + 700, ROOM[1] + 60, ROOM[2] + 120), to = v(FRIDGE[0] - 560, FRIDGE[1] + 40, FRIDGE[2] + 40);
  w.platform('sofa', from, { type: 'path', points: [from, to], ticksPerLeg: 170, pauseTicks: 50 }, b => p.sofa(b, [0.6, 0.85, 0.7], 340), Math.PI / 2);
  // ---- the moon, with a bite out of it
  const m = w.brush.at(MOON.x, MOON.y, MOON.z, 0.6).with({ mat: 'cheese', grime: 0, tex: 420, jag: 0.05 });
  m.deform(q => { const dx = q.x - MOON.r * 0.95, dy = q.y - MOON.r * 0.15, dz = q.z - MOON.r * 0.4, d = Math.hypot(dx, dy, dz), k = MOON.r * 0.72; return d < k ? v(q.x + dx * 0.0 - (k - d) * 0.9, q.y, q.z - (k - d) * 0.35) : q; }).ball(MOON.r, MOON.r * 0.94, MOON.r, 16, 10);
  for (const [a, e, r] of [[2.6, 0.5, 120], [3.6, -0.1, 160], [4.7, 0.6, 90], [3.1, -0.7, 110]] as const) m.at(Math.sin(a) * Math.cos(e) * MOON.r * 0.97, Math.sin(e) * MOON.r * 0.93, Math.cos(a) * Math.cos(e) * MOON.r * 0.97, a).tilt(e - 0.0).with({ shade: 0.6, collide: false }).ball(r, r, r * 0.12, 8, 4);
  p.pole(w.brush.with({ grime: 0 }).at(MOON.x - 60, MOON.y + MOON.r * 0.92, MOON.z), 330, 8, 'metal'); w.brush.with({ mat: 'flag', grime: 0, collide: false }).at(MOON.x - 60, MOON.y + MOON.r * 0.92 + 210, MOON.z, 0.6).at(85, 0, 0).box(170, 110, 4);
  w.star('moon', MOON.x + 60, MOON.z, { floor: MOON.y + MOON.r * 0.94 });
  // ---- things that floated off
  const loose = (x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0): Brush => w.brush.at(x, y, z, yaw).with({ grime: 0 }).tilt(pitch, roll);
  p.sofa(loose(-3300, 3200, 900, 1.1, 0.2, -0.3), [1, 0.6, 0.75]); p.tv(loose(-4700, 3300, 1500, 2.2, -0.2, 0.3), 200); p.chair(loose(-2700, 4300, 1900, 0.4, 0.5, 0.2), 200, [0.8, 0.9, 1]); p.toilet(loose(200, 5100, 2700, 2, 0.4, -0.2).scale(1.3)); p.bathtub(loose(2100, 5900, 3500, 0.7, 0.15, 0.1), 420, 220, 160);
  p.fridge(loose(2500, 7300, 1300, 0.7, 0.9, 0.3), 260); p.door(loose(1700, 7900, 1400, 0.9), [0.5, 0.7, 0.9], 1.2); p.duck(loose(3300, 7700, 700, 2.4, 0.2), 330); p.table(loose(1200, 6700, 3000, 0.3, -0.2, 0.15), 300, 180, 110); p.trafficCone(loose(3400, 8300, 1300, 1, 0.3, 0.2), 240);
  w.npc('swimmer', 1500, 2500, 1, { floor: 6100, path: [0, 1, 2, 3].map(i => v(1400 + Math.sin(i / 4 * TAU) * 1500, 5900 + i * 300, 2600 + Math.cos(i / 4 * TAU) * 1300)) });
  rainbow(w);
  w.region('sky', -11000, 2750, -3500, 6500, 1e5, 9000);
}

/** From the duck pond to the moon. */
function rainbow(w: World): void {
  const n = 14, R = 5600, b = w.brush.at(-1500, 2300, 1500, 0.35).with({ grime: 0, collide: false, tex: 256, jag: 0.02 });
  const bands = [[1, 0.25, 0.25], [1, 0.6, 0.15], [1, 0.95, 0.3], [0.35, 0.9, 0.4], [0.35, 0.55, 1], [0.65, 0.35, 0.9]] as const;
  bands.forEach((tint, k) => {
    const r0 = R - k * 95, r1 = r0 - 95, look = b.with({ mat: 'plaster', tint });
    for (let i = 0; i < n; i++) {
      const a = lerp(-0.12, Math.PI + 0.12, i / n), c = lerp(-0.12, Math.PI + 0.12, (i + 1) / n), at = (r: number, q: number) => v(Math.cos(q) * r, Math.sin(q) * r, 0);
      for (const s of [1, -1]) look.face([at(r1, a), at(r0, a), at(r0, c), at(r1, c)], v(0, 0, s));
    }
  });
}
