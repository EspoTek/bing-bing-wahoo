/** Stars that take one glitch, each done the way a person would who has just found out about it. */
import type { EntityView, Vec3 } from '../../contracts.ts';
import type { Route } from '../index.ts';
import { STAIRS } from '../../level/districts/meadow.ts';
import { toTheCastle, upTheKeep } from './honest.ts';
import { roam } from '../chains/nav.ts';
import { route, type Pilot, type Plan } from '../pilot.ts';

const SPAWN_TO_HUB = [[330, 2100], [60, 900]] as const;

/** Backwards up the hub stairs, let go at the top, and there is a star in the way. */
function* nail(p: Pilot): Plan {
  yield* p.wake();
  const up = STAIRS.yaw, X = Math.sin(up), Z = Math.cos(up), along = (): number => (p.pos.x - STAIRS.x) * X + (p.pos.z - STAIRS.z) * Z;
  yield* p.path(SPAWN_TO_HUB);
  yield* p.tries(14, function* () {
    // Not back underneath the stairs.
    if (p.pos.x < STAIRS.x - 200) yield* roam(p, [-500, 1200]);
    yield* p.path([[STAIRS.x - X * 500, STAIRS.z - Z * 500], [STAIRS.x + X * 150, STAIRS.z + Z * 150]], { stop: true });
    yield* p.blj(up, () => along() > STAIRS.steps * STAIRS.run + 350, { hz: p.rng.range(7, 10) });
    yield* p.until(() => p.me.grounded, {}, 90);
    p.fumble('Past the nail');
  });
}

/** Under the hook: jump, pause, jump, pause, jump... */
function* bait(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('bait'), high = (): boolean => p.pos.y > star.y - 60;
  yield* p.path([...SPAWN_TO_HUB, [-300, -500]]);
  yield* p.tries(6, function* () {
    yield* p.go(star, { stop: true, near: 50 });
    yield* p.press('jump', {}, 3);
    for (let i = 0; i < 8 && !high(); i++) {
      yield* p.coming(() => p.me.vel.y < 6, () => ({ jump: true, ...(p.dist(star) > 60 ? { to: star, push: 0.4 } : {}) }), 60);
      yield* p.pause();
      yield* p.hold(p.rng.int(2, 7));
      yield* p.press('jump');
    }
    yield* p.until(() => p.me.grounded, { jump: true }, 60);
    p.fumble('Not high enough');
  });
}

/** Into the foot of the ice chute at a run, crouch, and pull back. */
function* upslide(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('upslide'), yaw = Math.atan2(-550, -3300);
  yield* p.path([[330, 2100], [0, 300], [-1700, -700], [-3000, -2000], [-3480, -2650]]);
  yield* p.tries(6, function* () {
    yield* p.path([[-3480, -2650]], { stop: true });
    yield* p.hold(26, { to: yaw });
    yield* p.hold(p.rng.int(2, 4), { to: yaw, crouch: true });
    yield* p.coming(() => p.pos.y > star.y - 160 || p.speed < 4, { to: yaw + Math.PI, crouch: true }, 500);
    yield* p.hold(40, { to: star });
    p.fumble('Slid down again');
  });
}


/** Up the hollow tower, kicking the moment the wall is there. */
function* shaft(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('shaft');
  yield* toTheCastle(p);
  yield* p.path([[7300, -5490], [8500, -5490], [9080, -6300]]);
  yield* p.tries(8, function* () {
    yield* p.path([[9080, -6700], [8700, -7450]], { stop: true });
    // Half a floor at the top, to the north: kick at the star once that is lower than the head, and come down hard as soon as it is underneath.
    const floor = star.y - 130, over = (): boolean => p.pos.y > floor + 20 && p.pos.z < -7600;
    yield* p.hold(14, { to: Math.PI / 2 });
    yield* p.kicks(Math.PI / 2, over, { sharp: true, leave: () => (p.pos.y > floor - 170 ? star : null) });
    yield* p.press('crouch');
    yield* p.until(() => p.me.grounded, {}, 120);
    yield* p.go(star, { near: 40, max: 80, low: floor - 100 });
    p.fumble('Down the tower');
  });
}

/** Up the roofed steps behind it, backwards, and in through the wall. */
function* paper(p: Pilot): Plan {
  yield* p.wake();
  yield* p.path([[60, 900], [850, 420], [2300, 330], [4600, 300], [6600, 0], [6500, -2000], [8000, -3500]]);
  yield* p.tries(8, function* () {
    if (p.dist([8950, -3450]) > 1500) yield* roam(p, [8950, -3450]);
    yield* p.path([[8950, -3450], [8950, -2850]], { stop: true });
    // The wall holds until it does not.
    yield* p.blj(0, () => p.pos.z > -650, { hz: p.rng.range(7, 10) });
    yield* p.go(p.star('paper'), { max: 60, near: 40 });
    p.fumble('In at the back and out at the front');
  });
}

/** Lean into the corner until it gives. */
function* cleft(p: Pilot): Plan {
  yield* p.wake();
  const yaw = -0.42 + Math.PI, tip = [-6300, -8350] as const, star = p.star('cleft');
  yield* p.path([[330, 2100], [0, 300], [-1700, -700], [-3300, -2300], [-5000, -3000], [-6600, -3300], [-6600, -3800], [-6600, -4600], [-6600, -5200], [-6700, -5500]]);
  yield* p.tries(8, function* () {
    yield* p.path([[-6300, -6200], [-6500, -7300], [tip[0] - Math.sin(yaw) * 330, tip[1] - Math.cos(yaw) * 330]]);
    yield* p.until(() => p.me.vel.y > 50, { to: yaw }, 160);
    yield* p.fly({ ...star, y: star.y - 130 });
    yield* p.go(star, { low: star.y - 300, max: 90 });
  });
}

/** In at the foot of the waterfall, out of the top of it, and on through the air. */
function* toilet(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('toilet');
  yield* p.path([[330, 2100], [-1900, 2300], [-3500, 3600]]);
  yield* p.until(() => p.me.swimming, { to: star }, 200);
  yield* p.tries(6, function* () {
    yield* p.swim({ x: -8250, y: 350, z: 2700 }, { near: 200 });
    yield* p.coming(() => p.pos.y > 3300, () => ({ to: [-8250, 2250], push: p.dist([-8250, 2250]) > 100 ? 1 : 0.1, jump: true, mash: { attack: 2 } }), 700);
    yield* p.swim(star, { near: 80 });
  });
}

/** A crate in the hands, then under the feet, and up. */
function* tower(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('tower');
  yield* p.path([[330, 2100], [700, 4600], [600, 6900], [2300, 9300]]);
  yield* p.tries(6, function* () {
    yield* p.ride([2700, 9700]);
    yield* p.coming(() => p.pos.y > star.y + 20, () => ({ ...p.hover([2350, 9850]), attack: true }), 500);
    yield* p.coming(() => p.dist(star) < 120, () => ({ ...p.hover(star), attack: p.pos.y < star.y + 60 }), 300);
    yield* p.until(() => p.me.grounded, () => p.hover(star), 200);
    p.fumble('Fell off the crate');
  });
}

/** One crate, a hammered button, a heap of crates, and a backflip off the top of it. */
function* plinth(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('plinth'), top = { x: star.x, y: star.y - 130, z: star.z };
  yield* p.path([[330, 2100], [700, 4600], [600, 6900], [2100, 8300]]);
  yield* p.tries(8, function* () {
    const crates = p.sim.entities.filter(e => e.kind === 'crate'), near = (e: EntityView, r: number): boolean => e.active && Math.hypot(e.pos.x - star.x, e.pos.z - star.z) < r;
    // Anything two high, not too far from the plinth, will do to stand on.
    const high = (): readonly EntityView[] => p.sim.entities.filter(e => e.kind === 'crate' && e.pos.y > 420 && near(e, 480));
    if (high().length === 0) {
      // A crate on the ground with room to stand on the far side of it.
      const behind = ({ x, z }: Vec3): readonly [number, number] => { const l = Math.hypot(x - star.x, z - star.z); return [x + (x - star.x) / l * 105, z + (z - star.z) / l * 105]; };
      const free = crates.filter(e => near(e, 640) && e.pos.y < 340 && !crates.some(o => o !== e && o.active && Math.hypot(o.pos.x - behind(e.pos)[0], o.pos.z - behind(e.pos)[1]) < 125));
      if (free.length === 0) p.fumble('No way to get at a crate');
      const { pos } = free.reduce((a, b) => (p.dist(b.pos) < p.dist(a.pos) ? b : a));
      if (p.dist(star) < Math.hypot(pos.x - star.x, pos.z - star.z) + 60) yield* p.path([[behind(pos)[0] * 2 - pos.x, behind(pos)[1] * 2 - pos.z]], { near: 100 });
      yield* p.multiply(pos, star, 8);
      yield* p.hold(15);
    }
    if (high().length === 0) p.fumble('No heap to speak of');
    const pick = high()[p.rng.int(0, high().length - 1)]!, on = { x: pick.pos.x, y: pick.pos.y + 110, z: pick.pos.z }, up = (): boolean => p.me.grounded && Math.abs(p.pos.y - on.y) < 20;
    // A few steps back, as far as there is room.
    yield* p.hold(16, { to: p.yawTo(star) + Math.PI });
    yield* p.stand();
    for (let i = 0; i < 6 && !up(); i++) {
      yield* p.coming(() => p.speed > 14 || p.dist(on) < 170, { to: on }, 20);
      yield* p.press('jump', { to: on });
      yield* p.fly(on);
      yield* p.stand();
    }
    if (!up()) p.fumble('Not up on the heap');
    yield* p.jump(top, { kind: 'backflip', near: 220 });
    yield* p.go(star, { near: 40, max: 60, low: 1100 });
  });
}

/** Hop at the ramp from the far side of the concrete, and off the end of it. */
function* runway(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('runway');
  yield* p.path([[330, 2100], [700, 4600]]);
  yield* p.tries(8, function* () {
    yield* p.path([[700, 5600], [850, 6000]]);
    yield* p.hops(() => p.yawTo([1000, p.pos.z + 800]), () => p.pos.z > 11650);
    yield* p.coming(() => p.me.grounded || p.pos.z > 11820, { to: star }, 20);
    yield* p.press('jump', { to: star }, 2);
    yield* p.fly({ ...star, y: star.y - 130 });
    yield* p.go(star, { near: 40, max: 60, low: 1500 });
  });
}

/** Round and round the lighthouse, out through the gap in the railing, and everything at once. */
function* stack(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('stack'), foot = p.floor(10550, 3300 + 700).y;
  yield* p.path([[60, 900], [850, 420], [2300, 330], [4600, 300], [6600, 700], [8350, 1500], [9500, 1900], [10300, 2800]]);
  yield* p.tries(4, function* () {
    yield* p.tries(6, function* () {
      const angle = (i: number): number => 0.4 + i * 0.27;
      yield* roam(p, [10550 + Math.sin(angle(-3)) * 480, 3300 + Math.cos(angle(-3)) * 480], { near: 60 });
      for (let i = 0; i < 45; i++) yield* p.go([10550 + Math.sin(angle(i)) * 325, 3300 + Math.cos(angle(i)) * 325], { near: 70, push: 0.8, low: foot - 40 + (i - 6) * 38, max: 60 });
    });
    // A run-up along the gallery.
    yield* p.go([10630, 3620], { stop: true, low: 2000 });
    yield* p.go([10800, 3450], { near: 60, low: 2000 });
    yield* p.coming(() => p.pos.x > 10890, { to: star }, 12);
    yield* p.hold(1, { to: star, crouch: true });
    yield* p.hold(p.rng.int(5, 9), { to: star, crouch: true, jump: true });
    yield* p.hold(2, { to: star });
    yield* p.tpose({ to: star });
    // Over the island: out of the T, and straight down.
    const short = p.rng.range(200, 290);
    yield* p.coming(() => p.me.action !== 'tpose' || p.dist(star) < short, { to: star }, 400);
    yield* p.press('crouch', {}, 1);
    yield* p.press('crouch', {}, 1);
    yield* p.until(() => p.me.grounded || p.me.swimming, {}, 100);
    if (p.me.swimming) p.fumble('Missed the island');
    yield* p.go(star, { near: 40, max: 60, low: 700 });
  });
}

/** Backwards under the awning on the terrace, half a jump off the edge at a hundred and something, and the pink tower, six metres higher, comes to meet the hands. */
function* belfry(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('belfry'), roof = p.floor(7000, -6300, 3150).y, west = -Math.PI / 2;
  yield* p.tries(8, function* () {
    if (p.pos.y < roof - 50) yield* upTheKeep(p);
    yield* p.path([[7860, -7200], [7850, -7050], [7800, -6794]], { stop: true, near: 70, low: roof - 50 });
    yield* p.blj(west, () => p.pos.x < 6760, { hz: p.rng.range(7, 10) });
    // Out from under it, feet on the ground: jump, just before the edge, far too low for the tower. Then nothing but the stick.
    yield* p.coming(() => p.me.grounded || p.pos.x < 5900, { to: west }, 60);
    yield* p.press('jump', { to: star }, p.rng.int(4, 7));
    yield* p.coming(() => p.me.action === 'ledgeHang' || p.pos.y < roof - 300, { to: star }, 40);
    if (p.me.action !== 'ledgeHang') p.fumble(`Too slow for the tower, at ${Math.round(p.speed)}`);
    // Jump would be off again, over the roof and down the far side: just lean on the stick.
    yield* p.coming(() => p.me.grounded, { to: star }, 60);
    yield* p.go(star, { near: 50, max: 60, low: 3300 });
  });
}

/** Backwards up the cheese grater. */
function* grater(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('grater'), yaw = 0.85, foot = [5050 - Math.sin(yaw) * 120, 2700 - Math.cos(yaw) * 120] as const;
  yield* p.path([[330, 2100], [2600, 2300], [4200, 1950]]);
  yield* p.tries(8, function* () {
    yield* p.path([[4400, 2130], foot], { stop: true });
    yield* p.blj(yaw, () => p.pos.y > star.y - 200, { hz: 9, max: 300 });
    yield* p.go(star, { near: 40, max: 60, low: 1700 });
  });
}

/** Into the mouth on the south-east shore, struggle, and out again over the sea. */
function* spat(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('spat'), mouth = [9100, 8750] as const;
  yield* p.path([[330, 2100], [2600, 3600], [4900, 5200], [5000, 7000], [6300, 9100]]);
  yield* p.tries(6, function* () {
    yield* p.go([8500, 9000]);
    yield* p.coming(() => p.me.holderId !== null, { to: mouth }, 300);
    yield* p.coming(() => p.me.holderId === null, {}, 200);
    yield* p.fly({ ...star, y: star.y - 130 });
    yield* p.go(star, { near: 50, max: 80, low: 900 });
  });
}

export const GLITCH: Record<string, (seed?: number) => Route> = {
  nail: route('nail', nail),
  bait: route('bait', bait),
  upslide: route('upslide', upslide),
  shaft: route('shaft', shaft),
  paper: route('paper', paper),
  cleft: route('cleft', cleft),
  toilet: route('toilet', toilet),
  tower: route('tower', tower),
  plinth: route('plinth', plinth),
  runway: route('runway', runway),
  spat: route('spat', spat),
  stack: route('stack', stack),
  belfry: route('belfry', belfry),
  grater: route('grater', grater),
};
