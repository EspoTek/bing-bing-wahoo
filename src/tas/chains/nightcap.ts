/**
 * Up the mountain on foot. In the cabin the roof is low under the eaves: back against the wall beside the door, blj until it gives way,
 * and out through it backwards, up the nightcap (speed is height, and the cone is a ramp), round (signFlip), and down on to the deckchair.
 */
import { turnTo, yawOf } from '../../math.ts';
import { route, type Pilot, type Plan } from '../pilot.ts';
import { toThePond } from '../routes/honest.ts';
import { roam } from './nav.ts';

/** The cabin (districts/mountain.ts): its middle, and which way its front looks: at the cone. */
const CABIN = { x: -2300, z: -7550, front: 1.93 };
/** A place in it or before it: x to the left of somebody looking out of the front, z towards the front (the wall is at 240). */
const inside = (x: number, z: number): readonly [number, number] => [CABIN.x + x * Math.cos(CABIN.front) + z * Math.sin(CABIN.front), CABIN.z - x * Math.sin(CABIN.front) + z * Math.cos(CABIN.front)];

export function* overTheTop(p: Pilot): Plan {
  const { me } = p, star = p.star('nightcap'), way = CABIN.front;
  // In at the door, and to the bit of wall next to it.
  yield* p.go(inside(-150, 420), { near: 60, stop: true });
  yield* p.path([inside(-150, 240), inside(-120, 60), inside(0, 90)], { near: 55, stop: true });
  const past = (): number => (p.pos.x - CABIN.x) * Math.sin(way) + (p.pos.z - CABIN.z) * Math.cos(way);
  yield* p.blj(way, () => past() > 300, { max: 500 });
  // Out, and it will not have been noticed before the next landing: crouch goes, jump stays down.
  yield* p.coming(() => me.grounded, { to: way, crouch: true }, 30);
  yield* p.press('jump', { to: way }, 2);
  // Up as long as it goes up. Round when the way there is no longer the way it is going.
  yield* p.coming(() => (p.pos.y > star.y - 250 && Math.cos(turnTo(yawOf(me.vel.x, me.vel.z), p.yawTo(star))) < 0.7) || me.vel.y < -15 || p.dist(star) < p.speed, { to: star, jump: true }, 120);
  yield* p.press('attack', { to: star });
  yield* p.coming(() => p.dist(star) < p.speed * p.rng.range(0.5, 1.2) + 60 || me.grounded, { to: star }, 90);
  if (!me.grounded && p.pos.y > star.y - 60) yield* p.press('crouch', { to: star });
  yield* p.coming(() => me.grounded, { to: star, push: 0.3 }, 120);
  // On the parasol, as often as not: off the edge of it.
  if (p.pos.y > star.y - 400) { yield* p.go(star, { near: 60, max: 90 }); yield* p.hold(50, () => (p.dist(star) > 30 ? { to: star, push: 0.4 } : {})); }
  p.fumble('Not on the summit');
}

export const nightcap = route('nightcap', function* (p) {
  yield* p.wake();
  yield* p.tries(5, function* () {
    if (p.pos.y < 3800 || p.dist([-2050, -7300]) > 1200) {
      // Wherever that was: back to where the path begins.
      if (p.dist([330, 2100]) > 1600) yield* roam(p, [330, 2100]);
      yield* toThePond(p);
      yield* p.path([[1800, -6700], [0, -6850], [-1500, -7050]], { low: 3300 });
    }
    yield* roam(p, inside(-150, 420), { stop: true });
    yield* overTheTop(p);
  });
});
