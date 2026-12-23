/** Stars that ordinary moves reach. No glitch is used on purpose, and none in the step that gets the star. */
import type { Vec3 } from '../../contracts.ts';
import { turnTo } from '../../math.ts';
import type { Route } from '../index.ts';
import { roam } from '../chains/nav.ts';
import { route, type Pilot, type Plan } from '../pilot.ts';

function* first(p: Pilot): Plan {
  yield* p.wake();
  yield* p.go(p.star('first'), { near: 60 });
}

function* mushrooms(p: Pilot): Plan {
  yield* p.wake();
  const caps = ([[1250, 1545], [1115, 1030], [1475, 642], [1992, 602], [2538, 715]] as const).map(([x, z]) => p.floor(x, z, 3000));
  yield* p.tries(8, function* () {
    // Whoever falls off starts again at the small one.
    yield* p.path([[840, 1660]], { stop: true });
    yield* p.jump(caps[0]!, { from: [1010, 1605] });
    for (const [i, cap] of caps.slice(1).entries()) yield* p.spring(cap, { at: caps[i]!, near: 260 });
  });
}

/** Over the bridge to the gate of the castle. */
export function* toTheCastle(p: Pilot): Plan {
  yield* p.path([[60, 900], [850, 420], [2300, 330], [3900, -1000], [5000, -1700], [5150, -2050], [6200, -4450]]);
  yield* p.path([[6900, -4540], [7000, -4700], [7000, -5000], [7000, -5640]], { near: 70 });
}
/** Round the keep and up to the terrace. */
export function* upTheKeep(p: Pilot): Plan {
  // Fallen into the moat, or off the hill: all the way round again.
  if (p.pos.z > -4300 || p.pos.y < 1500) { if (p.pos.z < -2500) yield* roam(p, [4600, -1300]); yield* toTheCastle(p); }
  yield* p.path([[5600, -5750], [5925, -5850], [5925, -7000], [5925, -7600], [7000, -7625], [7960, -7625], [7700, -7300]], { near: 100 });
}
function* terrace(p: Pilot): Plan {
  yield* p.wake();
  yield* p.tries(5, function* () {
    if (p.pos.y < 2900) yield* upTheKeep(p);
    yield* p.chase('terrace', { low: 2900 });
  });
}

function* plaza(p: Pilot): Plan {
  yield* p.wake();
  yield* p.path([[330, 2100], [60, 900], [850, 420], [2300, 330], [4600, 300], [6600, 700]]);
  yield* p.chase('plaza');
}

function* clocktower(p: Pilot): Plan {
  yield* p.wake();
  yield* p.path([[330, 2100], [60, 900], [850, 420], [2300, 330], [4600, 300], [6600, 0], [6800, -720]]);
  yield* p.tries(12, function* () {
    if (p.pos.y < 1400) {
      yield* p.path([[7000, -720], [7350, -720]], { stop: true });
      const roof = (): boolean => p.me.grounded && p.pos.y > 1450;
      yield* p.kicks(Math.PI, roof);
    }
    // Whichever roof that was: over to the yellow one, along its ridge to the tower.
    if (p.pos.z > -720) yield* p.jump(p.floor(7350, -1000, 1900), { from: [7350, -560], near: 300, dy: 200 });
    const ledge = p.floor(7800, -1180, 1900), low = 1400;
    yield* p.path([[7350, -1170]], { stop: true, low });
    yield* p.jump(ledge, { from: [7520, -1175], near: 170 });
    // Round the ledge to the south side, up the two beams, on to the top.
    const beams = [p.floor(8010, -820, 2100), p.floor(8320, -800, 2400)] as const;
    yield* p.path([[7740, -960], [7740, -810]], { stop: true, low });
    yield* p.jump(beams[0], { from: [7800, -800], near: 130 });
    yield* p.stand();
    yield* p.jump(beams[1], { near: 130 });
    yield* p.go([8240, -740], { stop: true, near: 40, push: 0.5 });
    yield* p.jump(p.floor(8120, -1040, 2600), { near: 200 });
    yield* p.go(p.star('clocktower'), { near: 30, low: 2400 });
  });
}

/** Up the mountain to the frozen pond. */
export function* toThePond(p: Pilot): Plan {
  yield* p.path([[330, 2100], [300, 0], [500, -2100], [1500, -3700], [2100, -4500]]);
  yield* p.path([[-200, -4950], [-2300, -5300], [-2650, -5800], [-300, -5950]], { low: 700 });
  yield* p.go([40, -5975], { near: 60 });
  // The log is a jump up.
  yield* p.press('jump', { to: [1300, -6085] }, 8);
  yield* p.path([[1300, -6085], [1700, -6150], [2050, -6650]], { near: 90, low: 2500 });
}
function* slide(p: Pilot): Plan {
  yield* p.wake();
  yield* p.tries(5, function* () {
    yield* toThePond(p);
    yield* p.path([[2350, -7000], [2850, -7080]], { near: 90, low: 3000 });
    // Down the gutter. Let go of the stick where it runs straight: leaning on its walls throws people out.
    const line = [[3400, -6500], [3720, -5750], [3660, -5050], [3350, -4480], [2970, -3900], [2554, -3352], [2314, -3032], [2074, -2712]] as const, star = p.star('slide');
    for (const at of line) yield* p.until(() => p.dist(at) < 330 || p.me.grounded && p.pos.y < 420, () => (Math.abs(turnTo(Math.atan2(p.me.vel.x, p.me.vel.z), p.yawTo(at))) < 0.12 ? {} : { to: at }), 200);
    yield* p.fly(star);
    yield* p.go(star, { near: 40, low: star.y - 300 });
  });
}

function* plughole(p: Pilot): Plan {
  yield* p.wake();
  const star = p.star('plughole');
  yield* p.path([[330, 2100], [-1900, 2300], [-3500, 3600]]);
  yield* p.until(() => p.me.swimming, { to: star }, 200);
  yield* p.swim({ x: star.x, y: 350, z: star.z }, { near: 120, slow: true });
  yield* p.swim({ ...star, y: star.y - 200 }, { near: 60, slow: true });
}

/** A place inside the head: x to its left, z out of its face, y over the ground there. */
const head = (p: Pilot, x: number, z: number, y: number): Vec3 => { const c = Math.cos(-2.36), s = Math.sin(-2.36); return p.floor(7300 + x * c + z * s, 7100 - x * s + z * c, 430 + y); };
function* nostril(p: Pilot): Plan {
  yield* p.wake();
  const at = (x: number, z: number, y: number): Vec3 => head(p, x, z, y), pad = at(130, -210, 300), out = at(330, 0, 1300), star = p.star('nostril');
  yield* p.path([[330, 2100], [2600, 3600], at(0, 3300, 300)]);
  yield* p.tries(8, function* () {
    yield* p.path([at(0, 2400, 300), at(0, 1500, 300), at(40, 500, 300)]);
    // The pink thing throws people up. Hold jump and lean back out of the hole once above it.
    yield* p.go(pad, { near: 200, push: 0.7 });
    yield* p.until(() => p.pos.y > 1445 || (p.me.grounded && p.pos.y > 1300), () => ({ ...(p.dist(pad) > 50 ? { to: pad, push: 0.6 } : {}), jump: true }), 150);
    yield* p.fly(out);
    if (p.pos.y < 1300) p.fumble('Back in the mouth');
    yield* p.path([at(100, 300, 1300), at(-190, 700, 1300)], { near: 100, low: 1300 });
    yield* p.go(star, { near: 60, low: 1200 });
  });
}

function* geode(p: Pilot): Plan {
  yield* p.wake();
  yield* p.path([[330, 2100], [0, 300], [-1700, -700], [-3300, -2300], [-5000, -3000], [-6600, -3300], [-6600, -3800], [-6600, -4600], [-6600, -5200], [-6600, -5500]]);
  yield* p.path([[-7300, -5500], [-8300, -5600], [-8900, -6200], [-9400, -7000]]);
  const steps = [p.floor(-9520, -7220, 1100), p.floor(-9790, -7150, 1400), p.floor(-10040, -7360, 1500)];
  yield* p.tries(6, function* () {
    for (const s of steps) yield* p.jump(s);
  });
}

export const HONEST: Record<string, (seed?: number) => Route> = {
  first: route('first', first),
  mushrooms: route('mushrooms', mushrooms),
  slide: route('slide', slide),
  terrace: route('terrace', terrace),
  plaza: route('plaza', plaza),
  clocktower: route('clocktower', clocktower),
  plughole: route('plughole', plughole),
  nostril: route('nostril', nostril),
  geode: route('geode', geode),
};
