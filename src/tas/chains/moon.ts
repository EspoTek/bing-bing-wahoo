/** Out of the lake without noticing, up through the air to the lawn with the palm, and a pocketful of ground pounds to the moon. */
import type { Vec3 } from '../../contracts.ts';
import { route, type Pilot, type Plan } from '../pilot.ts';
import { calm, roam } from './nav.ts';

/** The big lawn (districts/sky.ts). */
const LAWN: Vec3 = { x: 3000, y: 6454, z: 2300 };
/** Its east end: from here there is grass all the way to the west, between the palm and the fat man. */
const EAST_END = [3700, 2330] as const, WEST = -Math.PI / 2;

/** Where nothing hangs over the lawn, and a place beside the moon: not under it, it is round, and hard from below. */
const CLEAR = [3250, 1950] as const, BESIDE = [3080, 1230] as const;

export function* offTheLawn(p: Pilot): Plan {
  const { me } = p, moon = p.star('moon'), top = moon.y - 130;
  yield* p.go(EAST_END, { near: 70, stop: true, low: LAWN.y - 200 });
  yield* p.face(WEST);
  yield* p.press('jump', {}, 2);
  yield* p.coming(() => me.vel.y < 8, { jump: true }, 20);
  for (let i = 0; i < 3; i++) yield* p.store({ to: WEST, push: 0.2 });
  yield* p.coming(() => me.grounded, {}, 90);
  if (p.pos.y < LAWN.y - 100) p.fumble('Dived off the lawn');
  // On the belly it goes where the stick leans: round to the south, where there is more grass. What is in the pocket stays there.
  yield* p.coming(() => me.action !== 'bellySlide', { to: 0 }, 90);
  yield* p.stand();
  yield* p.go(CLEAR, { near: 70, stop: true, low: LAWN.y - 200 });
  yield* p.press('jump', {}, 2);
  yield* p.coming(() => p.pos.y > top + 100, () => ({ ...p.hover(BESIDE), jump: true }), 60);
  yield* p.coming(() => me.grounded || p.pos.y < top - 200 || (me.vel.y < 0 && p.dist(moon) < 90), () => ({ ...p.hover(moon), jump: me.vel.y > 0 }), 300);
  if (!me.grounded && p.pos.y > top + 100) { yield* p.press('crouch'); yield* p.coming(() => me.grounded, {}, 120); }
  if (p.pos.y > top - 200) yield* p.go(moon, { near: 50, max: 60 });
  p.fumble('Past the moon');
}

function* upToTheLawn(p: Pilot): Plan {
  const { me } = p;
  yield* calm(p);
  // Along the jetty and off the end of it.
  if (!me.swimming || p.dist([-5600, 4900]) > 900) { yield* roam(p, [-3700, 4360]); yield* p.go([-4780, 4400]); yield* p.press('jump', { to: [-5600, 4900] }, 8); yield* p.coming(() => me.swimming, { to: [-5600, 4900] }, 60); }
  // Down, turn, and up through the surface with jump held, dashing.
  yield* p.swim({ x: -5600, y: 330, z: 4900 }, { near: 200 });
  yield* p.swim({ x: -5600, y: -250, z: 4900 }, { near: 160 });
  yield* p.coming(() => p.pos.y > 900 || me.grounded, { to: LAWN, push: 0.3, jump: true, mash: { attack: 2.4 } }, 200);
  if (p.pos.y < 700) p.fumble('Only a jump');
  // Up beside it first: from below there is only its underside.
  yield* p.swim({ x: LAWN.x - 1300, y: LAWN.y + 260, z: LAWN.z - 500 }, { near: 200, max: 1500 });
  yield* p.swim({ ...LAWN, y: LAWN.y + 170 }, { near: 160, max: 300 });
  yield* p.coming(() => me.grounded, () => ({ crouch: true, ...(p.dist(LAWN) > 60 ? { to: LAWN, push: 0.5 } : {}) }), 120);
}

export const moon = route('moon', function* (p) {
  const { me } = p;
  yield* p.wake();
  yield* p.tries(5, function* () {
    if (p.pos.y < LAWN.y - 300) yield* upToTheLawn(p);
    yield* offTheLawn(p);
  });
});
