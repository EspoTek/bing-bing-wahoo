/**
 * Moving the player's body: four quarter steps per tick, each a test of the DESTINATION only. What lies between is looked at
 * for one purpose: to know which side of a wall we came from, so that a refused step can leave the player touching it.
 *
 * A destination is legal when it has a floor (at most REACH above the feet), room to stand, and is not inside anything solid.
 * That is the whole of `tunnel`, `upwarp` and `parallel`: nobody checks the way there.
 */
import { SLIP_NY } from './tuning.ts';
import { addContact, type CollisionWorld, type RayHit, type Surface, type WallContact, type WallProbe } from './collision.ts';

export const HEIGHT = 160;
export const RADIUS = 50;
/** Floors up to this far above the feet are stepped onto. */
export const REACH = 100;
/** From the top down, so that the first one to be pushed says how tall the wall is. */
const PROBES: readonly WallProbe[] = [[150, RADIUS], [110, RADIUS], [60, RADIUS], [30, 30]];
/** A step up to this high is walked up, front and all: a kerb, the edge of a slab, a plank. Higher ones are for jumping. */
const STEP_UP = 78;
/** A wall touched at this height is worth calling a wall. */
export const TALL = 110;
/** The body can only be behind a wall it was in front of if it took a quarter step longer than this. */
const MIN_SKIP = 45;
/** Walking off something lower than this is walking down (stairs are up to 78). At speed it is a jump. */
const SNAP_DOWN = 80;
const SNAP_DOWN_FAST = 45;
const FAST = 60;

interface Body3 { x: number; y: number; z: number }

export interface StepOutcome {
  /** Under the player at the end. Null only if the player is somewhere that has no floor at all. */
  floor: Surface | null;
  /** Standing on it. */
  grounded: boolean;
  /** Came down onto a floor during this tick, or walked off one. */
  landed: boolean;
  leftGround: boolean;
  ceiling: boolean;
  /** Every wall touched, once each, in no particular order. */
  walls: WallContact[];
  /** Largest step up in one quarter step. */
  rise: number;
  /** Length of the quarter step that skipped a wall, or 0. */
  skipped: number;
}

interface Place { x: number; y: number; z: number; floor: Surface; landed: boolean; left: boolean; ceiling: boolean; walls: WallContact[]; through: boolean }

/** How much higher it is behind this wall, if it is only the front of a step; or else 0. `at` is where the body stands, touching it. */
function stepUp(world: CollisionWorld, feet: number, at: { x: number; z: number }, c: WallContact): number {
  const [low, thin] = PROBES[PROBES.length - 1]!, reach = (c.height > low ? RADIUS : thin) + 8, x = at.x - c.nx * reach, z = at.z - c.nz * reach;
  const top = world.floorBelow(x, feet + STEP_UP, z);
  if (!top || top.y < feet + low - 2 || top.ny < SLIP_NY[top.surface]) return 0;
  const roof = world.ceilingAbove(x, top.y + 30, z);
  return roof && roof.y < top.y + HEIGHT ? 0 : top.y - feet;
}

function tryPlace(world: CollisionWorld, from: Body3, dx: number, dy: number, dz: number, grounded: boolean, crossing: RayHit | null): Place | null {
  const flat = Math.hypot(dx, dz), ty = from.y + dy;
  let hit = world.resolveWalls(from.x + dx, ty, from.z + dz, PROBES);
  if (grounded && hit.contacts.length > 0) {
    // Stairs have no fronts to stub a toe on. Where something else has one, it is felt from up there.
    const up = Math.max(...hit.contacts.map(c => stepUp(world, ty, hit, c)));
    if (up > 0) hit = world.resolveWalls(from.x + dx, ty + up, from.z + dz, PROBES);
  }
  if (grounded && crossing && crossing.top <= ty + STEP_UP + 1) {
    // Past the front of a step and over the top of it: that is on to it, not through it. (Past a low sheet with nothing on top there is only the ground.)
    const top = world.floorBelow(hit.x, ty + STEP_UP, hit.z);
    if (top && top.y > ty + 26) crossing = null;
  }
  const behind = crossing !== null && (hit.x - crossing.x) * crossing.nx + (hit.z - crossing.z) * crossing.nz < 0;
  if (behind && flat < MIN_SKIP) return null;

  const floor = world.floorBelow(hit.x, Math.max(from.y, ty) + REACH, hit.z);
  if (!floor) return null;
  const left = grounded && ty - floor.y > (flat * 4 > FAST ? SNAP_DOWN_FAST : SNAP_DOWN);
  const landed = !grounded && ty <= floor.y;
  let y = grounded && !left ? floor.y : Math.max(ty, floor.y);

  // Going up in longer steps than the player is wide skips ceilings, as it does walls.
  const roof = world.ceilingAbove(hit.x, y + (dy > RADIUS ? HEIGHT - RADIUS : 30), hit.z);
  let ceiling = false;
  if (roof && y + HEIGHT > roof.y) {
    const lowered = roof.y - HEIGHT;
    // Bumping a head while going up is fine. Being pushed down, or having no room to stand, is not.
    if (!grounded && !landed && dy > 0 && lowered >= floor.y && lowered >= from.y - 30) { ceiling = true; y = lowered; }
    else {
      // Unless the head was in something already: fast enough to skip half of a ceiling, a crate come down on it, a lift gone up. Then
      // anything that does not make it worse will do.
      const over = world.ceilingAbove(from.x, from.y + 30, from.z), deep = over ? from.y + HEIGHT - over.y : 0;
      if (deep <= 0) return null;
      if (dy > 0 && !grounded && !landed) { ceiling = true; y = from.y; }
      if (y + HEIGHT - roof.y > deep + 1) return null;
    }
  }
  if ((behind || flat > RADIUS || dy > RADIUS) && world.entered(from.x, from.y + 60, from.z, hit.x, y + 60, hit.z) > 0) return null;
  return { x: hit.x, y, z: hit.z, floor, landed, left, ceiling, walls: hit.contacts, through: behind && crossing!.top > y + 1 };
}

interface Quarter { place: Place | null; walls: WallContact[] }

/** One quarter step, or as much of it as is legal. */
function quarter(world: CollisionWorld, from: Body3, dx: number, dy: number, dz: number, grounded: boolean, pinned = false): Quarter {
  const flat = Math.hypot(dx, dz);
  const crossing = flat > 0 ? world.ray(from.x, from.y + 60, from.z, from.x + dx, from.y + 60 + dy, from.z + dz, { walls: true, frontOnly: true }) : null;
  const go = (x: number, z: number): Place | null => tryPlace(world, from, x, dy, z, grounded, null);
  let place = tryPlace(world, from, dx, dy, dz, grounded, crossing);
  if (place) return { place, walls: place.walls };
  if (crossing) {
    // Refused by a wall: end up touching it.
    const l = Math.hypot(crossing.nx, crossing.nz), nx = crossing.nx / l, nz = crossing.nz / l;
    place = go(crossing.x + nx * RADIUS - from.x, crossing.z + nz * RADIUS - from.z) ?? go(0, 0);
    const touched: WallContact = { nx, nz, height: crossing.top > from.y + TALL ? 150 : 60, top: crossing.top, surface: crossing.surface };
    return { place, walls: [touched, ...(place ? place.walls : [])] };
  }
  if (flat <= 100) {
    if (!pinned) {
      // A ceiling that comes down to the floor at a slant is a wall to somebody upright: slide along it.
      const roof = world.ceilingAbove(from.x + dx, from.y + 30, from.z + dz), lean = roof ? Math.hypot(roof.nx, roof.nz) : 0;
      if (roof && lean > 0.2 && roof.y < from.y + dy + HEIGHT) {
        const nx = roof.nx / lean, nz = roof.nz / lean, into = dx * nx + dz * nz;
        if (into < 0) place = go(dx - nx * (into - 0.5), dz - nz * (into - 0.5));
      }
    }
    place ??= go(dx, 0) ?? go(0, dz);
  }
  // Something steep, or the edge of everything: get as close as shorter steps can.
  for (let k = 0.5; !place && flat * k > 6; k /= 2) place = go(dx * k, dz * k);
  place ??= go(0, 0);
  return { place, walls: place ? place.walls : [] };
}

/** cos of how far from head on somebody going backwards may hit a wall and still just stay there (28 degrees). */
const PIN_COS = 0.88;

/**
 * Move `pos` by a velocity. `pos` is changed in place. `pinned`: for negative speed, which does not slide along a wall it hits more or
 * less head on, but stays where it is. (At -3000 the smallest angle would otherwise be 150 units sideways per tick.)
 */
export function moveBody(world: CollisionWorld, pos: Body3, vx: number, vy: number, vz: number, startGrounded: boolean, canStand: (floor: Surface) => boolean, pinned = false): StepOutcome {
  const out: StepOutcome = { floor: null, grounded: startGrounded, landed: false, leftGround: false, ceiling: false, walls: [], rise: 0, skipped: 0 };
  let dx = vx / 4, dy = startGrounded ? 0 : vy / 4, dz = vz / 4;

  for (let q = 0; q < 4; q++) {
    const was = pos.y;
    let step = quarter(world, pos, dx, dy, dz, out.grounded, pinned);
    if (!step.place) {
      // No floor at all below: nothing to refuse, just down. Otherwise squashed: stay put.
      if (!out.grounded && !world.floorBelow(pos.x, pos.y + REACH, pos.z)) { pos.y += dy; continue; }
      if (!out.grounded && dy > 0) out.ceiling = true;
      break;
    }
    if (step.walls.some(c => dx * c.nx + dz * c.nz < -RADIUS)) {
      // Touching the wall now, with steps longer than the player is thick. One more go from here: either it is skipped or it holds.
      const again = quarter(world, step.place, dx, 0, dz, out.grounded);
      if (again.place?.through) step = { ...again, place: { ...again.place, landed: again.place.landed || step.place.landed } };
    }
    let place = step.place!;
    if (pinned && !place.through && step.walls.some(c => dx * c.nx + dz * c.nz < -PIN_COS * Math.hypot(dx, dz))) {
      if (Math.hypot(place.x - pos.x, place.z - pos.z) < RADIUS) place = tryPlace(world, pos, 0, dy, 0, out.grounded, null) ?? place;
      dx = dz = 0;
    }
    if (out.grounded || place.landed) out.rise = Math.max(out.rise, place.y - was);
    if (place.through) out.skipped = Math.max(out.skipped, Math.hypot(dx, dz));
    pos.x = place.x; pos.y = place.y; pos.z = place.z;
    out.floor = place.floor;
    for (const c of step.walls) {
      addContact(out.walls, { ...c });
      // The rest of the tick slides along it.
      const into = dx * c.nx + dz * c.nz;
      if (into < 0) { dx -= c.nx * into; dz -= c.nz * into; }
    }
    if (place.ceiling) { out.ceiling = true; dy = 0; }
    if (place.left) { out.leftGround = true; out.grounded = false; dy = 0; }
    if (!place.landed) continue;
    out.landed = true;
    if (canStand(place.floor)) {
      out.grounded = true;
      dy = 0;
    } else {
      // Too steep: the rest of the tick runs along the slope.
      const { nx, ny, nz } = place.floor, into = dx * nx + dy * ny + dz * nz;
      if (into < 0) { dx -= nx * into; dy -= ny * into; dz -= nz * into; }
    }
  }
  out.floor ??= world.floorBelow(pos.x, pos.y + REACH, pos.z);
  // Touched something and went off the end of it within the tick: that is no landing on whatever lies far below.
  if (out.landed && !out.grounded && out.floor && pos.y - out.floor.y > 40) out.landed = false;
  return out;
}
