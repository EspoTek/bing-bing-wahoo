/**
 * Five stars in twenty seconds: what the game is about. Two ground pounds in the pocket for the hook; backwards up the stairs and through the nail's
 * star; round, arms out, and thirteen thousand units over the island in one glide to the duck; off its head into the end of the world; off
 * that, faster, along the south coast, and straight down on to the platform. Nothing is slower at the end than it was at the beginning.
 */
import { STAIRS } from '../../level/districts/meadow.ts';
import { route, type Pilot, type Plan } from '../pilot.ts';
import { roam } from './nav.ts';

const X = Math.sin(STAIRS.yaw), Z = Math.cos(STAIRS.yaw), SOUTH = 0;

/** Two pounds stored under the hook, and up. */
function* hook(p: Pilot): Plan {
  const { me } = p, bait = p.star('bait');
  yield* p.go(bait, { near: 60, stop: true });
  yield* p.press('jump', {}, 2);
  yield* p.coming(() => me.vel.y < 6, { jump: true }, 25);
  for (let i = 0; i < 2; i++) yield* p.store();
  yield* p.coming(() => me.grounded && p.speed < 3, {}, 120);
  yield* p.go(bait, { near: 50, stop: true });
  yield* p.press('jump', {}, 2);
  yield* p.coming(() => p.has('bait') || me.vel.y < 0, () => ({ ...p.hover(bait), jump: true }), 60);
  if (!p.has('bait')) p.fumble('Past the hook');
}
/** Backwards up the stairs and through the star. Ends in mid-air, at 270 or so. */
function* stairs(p: Pilot): Plan {
  if (p.pos.x < STAIRS.x - 200) yield* roam(p, [-500, 1200]);
  yield* p.path([[STAIRS.x - X * 500, STAIRS.z - Z * 500], [STAIRS.x + X * 150, STAIRS.z + Z * 150]], { stop: true });
  yield* p.blj(STAIRS.yaw, () => (p.pos.x - STAIRS.x) * X + (p.pos.z - STAIRS.z) * Z > STAIRS.steps * STAIRS.run + 350);
  yield* p.coming(() => p.has('nail') || p.me.grounded, {}, 90);
  if (!p.has('nail')) p.fumble('Past the nail');
}
/** Attack, jump, crouch, all at once: round (signFlip) and arms out (tposeGlide). */
function* glide(p: Pilot): Plan {
  const { me } = p, duck = p.star('duck');
  yield* p.press('attack', { to: duck }, 2);
  yield* p.hold(1, { to: duck, jump: true });
  yield* p.hold(2, { to: duck, jump: true, crouch: true });
  yield* p.coming(() => p.has('duck') || me.action !== 'tpose', { to: duck }, 90);
  yield* p.hold(2, { to: duck });
  if (!p.has('duck')) p.fumble('Past the duck');
}
/** Into the end of the world and off it (firstie), a dive to bend it east, and down. */
function* coast(p: Pilot): Plan {
  const { me } = p, runway = p.star('runway');
  const wall = (): boolean => me.wall !== null && me.wall.tall && me.now - me.wall.last <= 1 && p.pos.z > 14000;
  for (let i = 0; i < 4 && !wall(); i++) {
    yield* p.coming(() => wall() || me.grounded || me.action === 'surf' || me.swimming, { to: SOUTH }, 60);
    if (me.swimming) p.fumble('In the drink after the duck');
    if (!wall()) yield* p.press('jump', { to: SOUTH }, 4);
  }
  yield* p.hold(p.rng.int(0, 2), { to: runway });
  yield* p.press('jump', { to: Math.PI * 0.72 }, 2);
  yield* p.hold(p.rng.int(1, 3), { to: runway, jump: true });
  yield* p.press('attack', { to: runway });
  yield* p.coming(() => p.dist(runway) < p.speed * p.rng.range(0.6, 1.1) + 60 || me.grounded || me.swimming, { to: runway }, 90);
  yield* p.press('crouch');
  yield* p.coming(() => me.grounded || me.swimming, {}, 120);
  if (me.swimming) p.fumble('In the drink before the runway');
  yield* p.go(runway, { max: 60, near: 40 });
}

/** first, bait, nail, duck, runway. No second try at the last two: a run is a run. */
export const anyFive = route('runway', function* (p) {
  yield* p.wake();
  yield* p.path([[690, 1780], [150, 700]]);
  yield* p.tries(4, () => hook(p));
  yield* p.tries(8, () => stairs(p));
  yield* glide(p);
  yield* coast(p);
});
