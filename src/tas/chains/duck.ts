/** Off the diving board, down a gutter, along three ramps that nobody can stand on, faster on each, and off the last one on to the head of a rubber duck. */
import type { Vec3 } from '../../contracts.ts';
import { clamp, turnTo, yawOf } from '../../math.ts';
import { route, type Pilot, type Plan, type Want } from '../pilot.ts';
import { roam } from './nav.ts';

/** Ridge lines from north to south (districts/surf.ts), and the side of each that faces the one before it. */
const RAMPS: { ridge: readonly (readonly [x: number, z: number])[]; side: 1 | -1 }[] = [
  { ridge: [[-12240, 1950], [-12110, 3200], [-12340, 4400]], side: -1 },
  { ridge: [[-12850, 5050], [-13000, 6200], [-12800, 7200]], side: 1 },
  { ridge: [[-12250, 7850], [-12050, 8800], [-11850, 9800]], side: -1 },
];
type Ramp = (typeof RAMPS)[number];
const start = (r: Ramp): number => r.ridge[0]![1], end = (r: Ramp): number => r.ridge[2]![1];
/** Where the ridge is at this z. */
function ridgeX(r: Ramp, z: number): number {
  const [a, b, c] = r.ridge as readonly [readonly [number, number], readonly [number, number], readonly [number, number]], [p, q] = z < b[1] ? [a, b] : [b, c];
  return p[0] + (q[0] - p[0]) * clamp((z - p[1]) / (q[1] - p[1]), 0, 1);
}

/** Where the gutter starts and ends. */
const GUTTER = { from: [-11832, -686], to: [-12147, 1400] } as const;
/** The near side of a ramp, just below the ridge, a bit further on. */
function aimAt(p: Pilot, r: Ramp): Want {
  const { vel } = p.me, z = Math.max(p.pos.z, start(r)) + 350, ticks = Math.max(4, (z - p.pos.z) / Math.max(20, vel.z));
  // Only as much stick across the way as it takes to get there: more is past it.
  return { to: Math.atan2(clamp(((ridgeX(r, z) + r.side * 80 - p.pos.x) / ticks - vel.x) / 4, -1.5, 1.5), 1) };
}
/** From the air on to it. */
function* land(p: Pilot, r: Ramp): Plan {
  yield* p.coming(() => p.me.action === 'surf' && p.pos.z > start(r) || p.me.swimming || p.me.action === 'ragdoll', () => aimAt(p, r), 120);
  if (p.me.action !== 'surf') p.fumble('Missed a ramp');
}
/** Along it: the stick in to the slope, no more than it takes to stay up. */
function* surf(p: Pilot, r: Ramp): Plan {
  const { me } = p;
  // Over a bend in it the feet leave it for a moment.
  let off = 0;
  yield* p.coming(() => { off = me.action === 'surf' ? 0 : off + 1; return p.pos.z + me.vel.z * 1.5 > end(r) || off > 8; }, () => {
    const z = Math.min(p.pos.z + me.vel.z * 9, end(r)), low = (p.pos.x + me.vel.x * 9 - ridgeX(r, z)) * r.side;
    return { to: Math.atan2(-r.side * clamp((low - 100) / 45, -1, 7), 1) };
  }, 300);
}
/** Through the air at speed, turning until it points at the thing. */
function* fly(p: Pilot, at: Vec3): Plan {
  const { me } = p;
  yield* p.coming(() => me.grounded || me.swimming || p.dist(at) < p.speed, () => {
    const going = yawOf(me.vel.x, me.vel.z), off = turnTo(going, p.yawTo(at));
    // To turn, the stick goes across the way, not along it.
    return { to: Math.abs(off) > 0.04 ? going + Math.sign(off) * 1.5 : going, jump: me.vel.y > 0 };
  }, 160);
}

export function* threeRamps(p: Pilot): Plan {
  const { me } = p, star = p.star('duck');
  yield* p.go([-11770, -1100], { near: 100 });
  yield* p.coming(() => !me.grounded, { to: GUTTER.from }, 60);
  // Into the gutter, and down it. There is nothing to do in there but to point at the far end.
  yield* p.coming(() => me.action === 'surf' || me.swimming, { to: GUTTER.to }, 90);
  yield* p.coming(() => me.action !== 'surf', { to: [GUTTER.to[0], GUTTER.to[1] + 500], push: 0.5 }, 200);
  if (p.pos.z < GUTTER.to[1] - 200) p.fumble('Out of the gutter');
  for (const r of RAMPS.slice(0, 2)) {
    yield* land(p, r);
    yield* surf(p, r);
    // Away from the slope while leaving it: that is a tenth more.
    yield* p.hold(5, { to: r.side * Math.PI / 2 });
  }
  // The last one only to jump off, pressed before the feet are there.
  const last = RAMPS[2]!, lead = p.rng.int(1, 3);
  yield* p.coming(() => me.action === 'surf' || me.swimming || (me.floorSurface === 'surf' && me.vel.y < 0 && p.fallTime(me.floorY) <= lead), () => aimAt(p, last), 120);
  yield* p.press('jump', { to: star }, 5);
  yield* fly(p, star);
  yield* p.hold(12, { to: star });
  p.fumble('Past the duck');
}

export const duck = route('duck', function* (p) {
  yield* p.wake();
  yield* p.tries(5, function* () {
    yield* roam(p, [-11300, -1450], { stop: true });
    yield* p.path([[-11690, -1640]], { stop: true });
    yield* threeRamps(p);
  });
});
