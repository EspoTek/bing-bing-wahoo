/**
 * Out of this universe, and into the right one. All of it is one trick, done again and again:
 * back against the castle hill, on the glue, blj until the screen gives up; let go of jump for a beat; jump; dive where you want to go
 * (signFlip); count under your breath; ground pound. Every copy of the island has the same glue, so getting lost is only a detour.
 */
import { indexPU, PU, type Vec3 } from '../../contracts.ts';
import { route, type Pilot, type Plan } from '../pilot.ts';
import { calm, roam } from './nav.ts';

const GLUE = { x: 8650, z: -3950 };
const NORTH = Math.PI, EAST = Math.PI / 2, SOUTH = 0, WEST = -Math.PI / 2;
/** How far a quarter step must reach to get over the nothing between two copies, times four. */
const ESCAPE = 11300;

interface Copy { x: number; z: number }
const here = (p: Pilot): Copy => ({ x: indexPU(p.pos.x), z: indexPU(p.pos.z) });

/** To the glue of the copy the player is in. */
function* toTheGlue(p: Pilot): Plan {
  const u = here(p);
  yield* roam(p, { x: GLUE.x + u.x * PU, z: GLUE.z + u.z * PU }, { stop: true });
}

/** From the glue to the copy `to`, which is due north, east, south or west of here. Lands somewhere in it, more or less. */
function* cross(p: Pilot, way: number, to: Copy): Plan {
  const enough = p.rng.range(13500, 14500);
  yield* p.blj(NORTH, () => p.me.forwardVel < -enough);
  // Jump, dive, pound: one, two, three. Any faster and it is all "at once", which is a T-pose at thirteen thousand.
  if (way === EAST) { // nothing in the way but a beach
    yield* p.hold(p.rng.int(3, 4), { crouch: true });
    yield* p.press('attack', { to: way, crouch: true }, 1);
  } else {
    yield* p.hold(p.rng.int(1, 2), { crouch: true });
    yield* p.press('jump', {}, 3);
    // Over the hill it goes backwards, which is north. For anywhere else: turn the speed round.
    if (way !== NORTH) yield* p.press('attack', { to: way }, 1); else yield* p.hold(1);
  }
  if (p.speed < ESCAPE) p.fumble(`Only ${Math.round(p.speed)} left`);
  // They know the feel of it, not the number.
  const left = (to.x * PU - p.pos.x) * Math.sin(way) + (to.z * PU - p.pos.z) * Math.cos(way);
  yield* p.hold(Math.max(way === EAST ? 1 : 2, Math.round(left / (p.speed * p.rng.range(0.93, 1.07))) + p.rng.int(-1, 0)), { to: way });
  yield* brake(p, way);
}
/** Down, now. And again if that turned out to be something else. */
function* brake(p: Pilot, way: number): Plan {
  for (let i = 0; i < 5; i++) {
    yield* p.press('crouch', { to: way });
    yield* p.hold(p.rng.int(3, 5));
    if (p.me.action === 'groundPound' || p.me.grounded || p.me.swimming) break;
  }
  yield* calm(p);
}

/** Down a hole: whoever falls out of the world comes down again where they started, in the first copy of it. */
function* home(p: Pilot): Plan {
  const u = here(p), there = (x: number, z: number): { x: number; z: number } => ({ x: x + u.x * PU, z: z + u.z * PU });
  yield* roam(p, there(-1750, 9000), { y: 330 }); // the floor of it, not its roof
  yield* p.until(() => p.me.action === 'respawn', { to: there(-1050, 9900) }, 120);
  yield* p.wake();
}

/** Keep at it until in the right copy. */
function* travel(p: Pilot, to: Copy): Plan {
  yield* p.tries(6, function* () {
    for (let i = 0; i < 9; i++) {
      const u = here(p), dx = to.x - u.x, dz = to.z - u.z;
      if (dx === 0 && dz === 0) return;
      // Too far gone to be worth it. The floor of the blank building has a hole in it, and holes lead home.
      if (Math.abs(dx) + Math.abs(dz) > 12) { yield* home(p); continue; }
      yield* toTheGlue(p);
      yield* Math.abs(dx) >= Math.abs(dz) ? cross(p, dx > 0 ? EAST : WEST, { x: to.x, z: u.z }) : cross(p, dz > 0 ? SOUTH : NORTH, { x: u.x, z: to.z });
    }
    p.fumble(`Lost among the universes, in ${here(p).x}, ${here(p).z}`);
  });
}

/** A star on a pedestal, in one copy only. `stairs`: the way up to it that one has to know, from the foot. */
const elsewhere = (star: string, u: Copy, at: Vec3, stairs: readonly (readonly [number, number])[] = []) => route(star, function* (p) {
  const there = (x: number, z: number): { x: number; z: number } => ({ x: x + u.x * PU, z: z + u.z * PU });
  yield* p.wake();
  yield* p.tries(4, function* () {
    yield* travel(p, u);
    if (stairs.length > 0 && p.pos.y < at.y - 300) {
      const [foot, ...rest] = stairs.map(([x, z]) => there(x, z));
      yield* roam(p, foot!);
      yield* p.path(rest);
    }
    yield* roam(p, there(at.x, at.z), { y: at.y, near: 60 });
  });
});

export const plazaEast = elsewhere('plaza-east', { x: 1, z: 0 }, { x: 8350, y: 746, z: 700 });
export const castleNorth = elsewhere('castle-north', { x: 0, z: -1 }, { x: 5560, y: 1796, z: -5760 }, [[5120, -1960], [5700, -3225], [6290, -4490]]);
export const farFar = elsewhere('far-far', { x: 3, z: 2 }, { x: 0, y: 496, z: 0 });
