/** Up the fire stairs of the blank building, down its indoor slide, into its far wall, and out of the heap in another direction. */
import { route, type Pilot, type Plan } from '../pilot.ts';
import { roam } from './nav.ts';

const SLIDE = -1850;

function* toTheRoof(p: Pilot): Plan {
  yield* roam(p, [-2290, 8060]);
  yield* p.path([[-2215, 8300], [-2210, 9000]], { near: 80 });
  yield* p.go([-2210, 9930], { near: 80, stop: true });
  yield* p.jump({ x: -1950, y: 1890, z: 9950 });
  yield* p.go([-1500, 8400]);
  yield* p.go([-1470, 8290], { stop: true });
  yield* p.jump({ x: -1480, y: 2076, z: 7945 }, { near: 120 });
  yield* p.go([SLIDE, 7940], { near: 50, stop: true, push: 0.6 });
}

export const sack = route('sack', function* (p) {
  const { me } = p, shelf = p.star('sack');
  yield* p.wake();
  yield* p.tries(4, function* () {
    yield* toTheRoof(p);
    // Down it, straight at the wall.
    if (!(yield* p.until(() => me.action === 'ragdoll', { to: 0 }, 240))) p.fumble('Not into the wall');
    // Hammering jump, and pulling at the way over there.
    if (!(yield* p.coming(() => me.action === 'jump', { to: shelf, mash: { jump: 8 } }, 90))) p.fumble('Never got out of the heap');
    yield* p.fly({ ...shelf, y: shelf.y - 130 });
    yield* p.hold(20, () => ({ to: shelf }));
    if (!p.has('sack')) p.fumble('Not on the shelf');
  });
});
