/** One performance per Action. The record type makes it impossible to forget one. */
import type { Action } from '../../contracts.ts';
import { clamp, DEG, smooth, TAU } from '../../math.ts';
import type { Expression, PuffPart, V3 } from '../kit/index.ts';
import { absurdity, shudder, type Act } from './act.ts';
import { M, P } from './poses.ts';

const saw = (t: number) => t - Math.floor(t);

/** Tiny legs under a large man: swing by gait phase, `stride` 1 = as far as they go. */
export function legs(a: Act, phase: number, stride: number, lift: number): void {
  for (const side of ['L', 'R'] as const) {
    const w = TAU * (phase + (side === 'R' ? 0.5 : 0)), swing = Math.sin(w), up = Math.max(0, Math.cos(w));
    const thigh: V3 = [0.22, -1 + up * lift * 0.5, swing * stride + up * lift * 0.5], shin: V3 = [0.06, -1, swing * stride * 0.7 - up * lift * 1.3];
    a.s.leg(side, thigh, shin, [swing > 0 ? -22 * stride : 30 * stride * -swing + up * 25, 16, 0]);
  }
}

/** Legs as a cartoon wheel: thigh and shin point anywhere at all. */
function wheel(a: Act, turnsPerSecond: number): void {
  for (const side of ['L', 'R'] as const) {
    // From the top forwards and down; the boot at right angles to the spoke.
    const turn = saw(a.now * turnsPerSecond + (side === 'R' ? 0.5 : 0)), w = TAU * turn, v: V3 = [0.35, Math.cos(w), Math.sin(w)];
    a.s.leg(side, v, v, [180 + turn * 360, 20, 0]);
  }
  a.s.stretch('legL', 1.9).stretch('legR', 1.9).stretch('shinL', 1.5).stretch('shinR', 1.5).grow('footL', 1.35).grow('footR', 1.35);
}

/** That wall has been kicked off once too often: both soles run down it behind him, again and again, and he can see the ground from here. */
function slipping(a: Act): void {
  const { s } = a;
  s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 2.5;
  a.take(Math.floor(a.t * 14) % 2 ? P.flapUp : P.flapDown);
  s.turn('hips', 24);
  for (const side of ['L', 'R'] as const) {
    const down = saw(a.now * 8 + (side === 'R' ? 0.5 : 0)), leg: V3 = [0.3, 0.35 - down * 1.25, -1];
    s.leg(side, leg, leg, [-75, 14, 0]);
  }
  s.stretch('legL', 1.6).stretch('legR', 1.6).stretch('shinL', 1.5).stretch('shinR', 1.5).grow('footL', 1.5).grow('footR', 1.5);
  a.p.puff('neckLong', 1.5);
  a.face('terror');
}

/** When he has stopped bothering with legs: one rigid pose per run, whatever the ground does. */
const SLIDES: readonly { hold(a: Act): void; face: Expression }[] = [
  { hold: a => a.take(P.plank), face: 'seriousness' },
  { hold: a => a.take(P.sofa), face: 'smug' },
  { hold: a => { a.take(P.chair); a.s.plant = 0; a.s.root.set(0, -0.06, 0); }, face: 'seriousness' },
  { hold: a => a.take(P.tadaa), face: 'seriousness' },
  { hold: a => { a.take(P.sit); a.s.arm('R', [0.4, -1, 0], [0.2, -1, 0.2]); a.alongFloor(); }, face: 'vacant' },
];

/** How hard the wind blows at the speed he has, in any direction: 0 up to 180 units per tick, 1 at 1,600. */
export const windAt = ({ x, y, z }: { x: number; y: number; z: number }): number => clamp(Math.log2(Math.max(Math.hypot(x, y, z), 1) / 180) / 3.15, 0, 1);

/** Too fast to hold on to his own arms and legs: they stream away behind him, wherever that is, longer the faster, and he hangs in front of them like the front of a kite. */
export function gale(a: Act, wind: number): void {
  const { s } = a, v = a.v.vel, speed = Math.hypot(v.x, v.y, v.z), [ox, oy, oz] = a.ahead(v), back: V3 = [-ox / speed, -oy / speed, -oz / speed];
  // Leaning into it, by as much of it as comes from in front; the limbs are given in his own axes.
  const lean = -46 * back[2] * (1 - Math.abs(back[1])), c = Math.cos(lean * DEG), n = Math.sin(lean * DEG), up = back[1] * c + back[2] * n, on = back[2] * c - back[1] * n;
  a.take(P.gale); s.fps = 24; s.stiffness = 0.9; s.damping = 0.2; s.jitter = 0; s.pivot = 0.75; s.spinAbout(1, 0, 0, lean);
  for (const side of ['L', 'R'] as const) {
    const out = back[0] * (side === 'L' ? 1 : -1), w = a.now * 31 + (side === 'R' ? 2.2 : 0), wave = 0.2 * Math.sin(w), whip = 0.42 * Math.sin(w - 1.4);
    s.arm(side, [0.8 + out, up + 0.35 + wave, on], [0.32 + out, up + 0.12 + whip, on], [0, 25 * Math.sin(w - 2.6), 0]);
    s.leg(side, [0.42 + out, up + wave * 0.6, on], [0.2 + out, up - whip * 0.7, on], [75, 12, 0]);
    s.stretch(`arm${side}`, 1.2 + 1.1 * wind).stretch(`fore${side}`, 1.2 + 1.3 * wind).stretch(`leg${side}`, 1.1 + 0.8 * wind).stretch(`shin${side}`, 1.1 + 1.0 * wind);
  }
  puffPair(a, 'hand', 1.25 + 0.45 * wind); puffPair(a, 'foot', 1.2 + 0.4 * wind);
  a.p.puff('neckLong', 1.2 + 0.6 * wind);
  // The one thing that points the other way is his face: he would like you to see this.
  a.lookBack(); s.neckLimit = 172; s.turn('head', 8);
  a.face('scream');
}

/** What so much air does to a face. Laid over whatever is on it. From 10,000 on the eyes have made their peace; the cheeks have not. */
export function windFace(a: Act, wind: number): void {
  if (wind < 0.05) return;
  const { face } = a.p, flap = Math.floor(a.now * 22) % 2 ? 1 : -1, calm = clamp(absurdity(a.speed) - 1, 0, 1);
  face.mix('gale', wind * (a.back ? 0.55 : 0.9)).add({ cheekL: 0.22 * wind * flap, cheekR: -0.22 * wind * flap, mouthX: 0.07 * wind * flap, stache: 14 * wind * flap });
  if (calm > 0) face.add({ lidL: -0.4 * calm, lidR: -0.3 * calm, googly: -0.6 * calm, browL: 0.05 * calm, browR: 0.05 * calm, browArch: 1.2 * calm, browTilt: 0.35 * calm });
}

function walk(a: Act): void {
  const { s, speed, phase } = a;
  if (a.back && speed > 12) { backwards(a); return; }
  s.fps = 24; s.jitter = 0.6;
  if (a.v.prevAction === 'idle' && a.t < 0.14 && speed <= 46 && a.v.heldId === null) {
    a.take(P.startle); wheel(a, 4.4); s.jitter = 0; s.stiffness = 1; s.damping = 0;
    a.p.puff('neckLong', 2.1); a.face('ooh');
    return;
  }
  const lean = clamp(a.turning * -4, -22, 22);
  if (speed <= 14) {
    // Slowly means that nobody is supposed to notice. Four pictures to a stride, knees up to the belly, hands held like a mole's; and between them nothing moves at all.
    const step = Math.floor(saw(phase * 0.8) * 4) / 4 + 0.06, side = Math.cos(TAU * step);
    a.take(P.sneak); s.fps = 12; s.stiffness = 1; s.damping = 0; s.jitter = 0;
    legs(a, step, 0.7, 1.7);
    s.turn('hips', 0, 0, side * -12).turn('chest', 0, side * 14, side * 10).turn('head', 0, side * -26, side * 6);
    a.p.puff('footL', side > 0 ? 1.35 : 1); a.p.puff('footR', side < 0 ? 1.35 : 1);
    cheeks(a, side, 0.35);
    a.face('smug');
  } else if (speed <= 46) {
    // The run: waddling from side to side, leaning back, two enormous hands flapping at the end of the arms.
    const w = TAU * phase, k = clamp(speed / 32, 0.55, 1.3), flap = Math.sin(w * 2);
    a.take(P.stand);
    s.turn('hips', -7 * k, Math.sin(w) * 9, Math.sin(w) * 10 * k).turn('spine', -3, -Math.sin(w) * 6, -Math.sin(w) * 9 * k).turn('chest', 6, -Math.sin(w) * 10, 0).turn('neck', 5, 0, -Math.sin(w) * 3).turn('head', 2 + flap * 6, 0, Math.sin(w) * 5);
    legs(a, phase, 1.05 * k, 0.9);
    s.arm('L', [1, -0.2 + 0.4 * flap, -0.2], [0.9, 0.3 + 0.5 * flap, -0.05], [0, -55 * flap - 5, 0]).arm('R', [1, -0.2 + 0.4 * flap, -0.2], [0.9, 0.3 + 0.5 * flap, -0.05], [0, -55 * flap - 5, 0]);
    s.hold('L', 0.05 - 0.2 * flap).hold('R', 0.05 - 0.2 * flap);
    s.root.y = Math.abs(Math.cos(w)) * 0.045 * k;
    s.stiffness = 0.95; s.damping = 0.18;
    a.face('neutral').p.face.add({ jaw: 0.1 + 0.12 * Math.max(flap, 0), browL: 0.01, browR: 0.01, mouthW: 0.08 });
    a.p.puff('belly', 1 + 0.07 * flap);
    cheeks(a, Math.sin(w), 0.4 * k);
  } else if (speed <= 100) {
    // Chest down, arms thrown away behind, legs too fast for the frame rate.
    a.take(P.sprint);
    legs(a, saw(a.now * 5.5 + Math.random() * 0.08), 1.5, 1.4);
    s.root.y = 0.03; s.stiffness = 1; s.damping = 0;
    cheeks(a, Math.floor(a.now * 11) % 2 ? 1 : -1, 0.55);
    a.s.turn('head', shudder(3), 0, shudder(3));
    a.face('strain').p.face.mix('joy', 0.35);
  } else if (speed <= 220 || a.slideStyle < 0.3) {
    // A wheel where the legs were, and above it nothing moves at all.
    a.take(a.slideStyle < 0.3 && speed > 220 ? P.plank : P.sprint);
    // Not faster: at twenty-four pictures a second it would seem to stand still.
    wheel(a, 4.4);
    s.root.set(0, 0.42, 0); s.plant = 0; s.stiffness = 1; s.damping = 0; s.jitter = 0;
    a.face(speed <= 220 ? 'manic' : 'seriousness');
    if (speed <= 220) a.p.puff('head', 1.1);
  } else if (speed > 900) {
    // The heels have stayed on the ground. Everything above them is hearsay.
    const wind = windAt(a.v.vel);
    a.take(P.skid); s.stiffness = 1; s.damping = 0; s.jitter = 0.6;
    for (const side of ['L', 'R'] as const) {
      const w = a.now * 31 + (side === 'R' ? 2.2 : 0);
      s.arm(side, [0.75, 0.3 + 0.2 * Math.sin(w), -1], [0.3, 0.1 + 0.4 * Math.sin(w - 1.4), -1], [0, 25 * Math.sin(w - 2.6), 0]).stretch(`arm${side}`, 1.3 + wind).stretch(`fore${side}`, 1.3 + wind);
    }
    puffPair(a, 'hand', 1.5); a.p.puff('neckLong', 1.6);
    a.lookBack(); s.neckLimit = 172;
    a.face('manic');
  } else {
    const slide = SLIDES[Math.floor(((a.slideStyle - 0.3) / 0.7) * SLIDES.length) % SLIDES.length]!;
    slide.hold(a);
    s.jitter = 0;
    a.face(slide.face);
  }
  if (speed <= 220) s.turn('spine', 0, 0, lean).turn('chest', 0, a.turning * 5, 0);
}

/** What goes on in his shorts while he runs: one at a time, `side` -1..1. It is what one sees most of. */
function cheeks(a: Act, side: number, much: number): void {
  a.p.puff('bumL', 1.12 + much * Math.max(0, side)); a.p.puff('bumR', 1.12 + much * Math.max(0, -side));
}

/**
 * Travelling backwards, by any means: bum leading, the rest following it as best it can. He does not look where this is going. He looks at whoever is doing it to him, wherever
 * they stand. Every hop pumps the seat up further, and what goes into the seat comes out of the belly; the legs, on either side of it, beat like the wings of something that ought not to fly.
 */
const HAPPIER: readonly Expression[] = ['confusion', 'ooh', 'smug', 'joy', 'manic', 'bliss', 'slasher', 'enlightenment'];
export function backwards(a: Act): void {
  const { s } = a, n = Math.max(a.again, Math.floor(Math.log2(Math.max(a.speed, 16) / 16)));
  const full = Math.min(n, 12), fresh = clamp(1 - a.t / 0.14, 0, 1), wind = a.pinned ? 0 : windAt(a.v.vel);
  a.take(P.bumFirst);
  s.fps = 24; s.jitter = 0.6;
  a.lookBack(); s.neckLimit = 178;
  a.p.puff('bum', 1.35 + full * 0.17 + 0.75 * fresh); a.p.puff('belly', 1 - 0.03 * full); a.p.puff('neckLong', 1 + 0.09 * full + 0.5 * fresh);
  puffPair(a, 'foot', 1.35);
  if (!a.v.grounded) for (const side of ['L', 'R'] as const) {
    const w = TAU * a.now * (4.6 + full * 0.25) + (side === 'R' ? Math.PI : 0), beat = 1 - 0.6 * wind;
    s.leg(side, [1, 0.1 + 0.75 * beat * Math.sin(w), 0.45 + wind], [0.75, 0.15 + 0.95 * beat * Math.sin(w - 0.9), 0.3 + 1.5 * wind], [-35, 40, 0]);
    s.arm(side, [0.75, 0.55 + 0.12 * Math.sin(w * 0.5), 0.75 + wind], [0.45, 0.8 - 0.4 * wind, 0.55 + wind], [0, -25, 0]);
    s.stretch(`leg${side}`, 1.35 + 0.5 * wind).stretch(`shin${side}`, 1.3 + 0.9 * wind).stretch(`arm${side}`, 1.15 + 1.1 * wind).stretch(`fore${side}`, 1.15 + 1.2 * wind);
  }
  if (a.pinned) {
    // It has to go somewhere. It goes into the rest of him, and he hums.
    const x = Math.min(Math.log2(a.speed / 100), 7);
    s.fps = 24; s.jitter = 1 + x * 0.8; s.root.set(shudder(0.008 * x), shudder(0.008 * x), 0);
    a.p.puff('head', 1 + 0.07 * x); a.p.puff('belly', 1 + 0.12 * x); a.p.puff('bum', 1.6 + 0.25 * x + shudder(0.1)); puffPair(a, 'hand', 1 + 0.05 * x);
  }
  if (a.v.grounded) { s.root.y = 0.02; legs(a, a.phase, 0.7, 0.4); s.root.z = -0.05; }
  a.face(HAPPIER[Math.min(n, HAPPIER.length - 1)]!);
  // Each time it works again, it shows.
  if (fresh > 0 && !a.pinned) a.p.face.add({ eyeL: 0.35 * fresh, eyeR: 0.35 * fresh, jaw: 0.45 * fresh, upper: 0.1 * fresh, browL: 0.07 * fresh, browR: 0.07 * fresh, cheekL: 0.15 * fresh, cheekR: 0.15 * fresh, bend: 0.2 * fresh });
}

/** Not in water, and swimming all the same. On his back: there is no need to look where one is going, and he can see who is watching. */
function swimAir(a: Act, going: boolean): void {
  const { s } = a, w = TAU * a.now * 0.85;
  s.fps = 15; s.jitter = 0; s.stiffness = 0.95; s.damping = 0.15; s.pivot = 0.7;
  a.take(going ? P.backstroke : P.lounge);
  if (going) {
    for (const side of ['L', 'R'] as const) {
      // Up out of nothing by the hip, over, and in behind the head, with a palm like a paddle.
      const t = w + (side === 'R' ? Math.PI : 0), up = Math.max(0, Math.sin(t)), kick = Math.sin(a.now * TAU * 2.6 + (side === 'R' ? Math.PI : 0));
      s.arm(side, [0.45, -Math.cos(t), Math.sin(t)], [0.15, -Math.cos(t - 0.35), Math.sin(t - 0.35)], [0, -20, 0]);
      a.p.puff(`hand${side}`, 1.5 + 0.8 * up); a.p.puff(`armLong${side}`, 1.35 + 0.35 * up);
      s.leg(side, [0.2, -1, 0.1 + 0.4 * kick], [0.08, -1, 0.45 * Math.sin(a.now * TAU * 2.6 + (side === 'R' ? Math.PI : 0) - 0.8)], [30, 14, 0]);
    }
    s.turn('hips', 0, Math.sin(w) * 10, 0);
  } else s.turn('footR', 0, Math.sin(a.now * 5) * 24, 0).turn('hips', 0, 0, Math.sin(a.now * 1.3) * 6);
  // Belly up; the head still goes first.
  s.spinAbout(0, 0, 1, 180); pitchToVelocity(a, 0.6);
  a.p.puff('belly', 1.15 + 0.08 * Math.sin(a.now * 2.6)); a.p.puff('neckLong', 1.6); puffPair(a, 'foot', 1.3);
  a.stare(); s.headTurn = 0.75; s.neckLimit = 100;
  a.face('smug', 1.15);
}

function falling(a: Act): void {
  // actionArg 1: bum on fire. 2: fired or spat out. 3: popped out of a corner. 4: off a trampoline.
  const { s } = a, how = a.v.actionArg;
  if (how === 1 && a.t < 1.6) {
    s.fps = 15; s.take(P.burnt); s.turn('legL', Math.floor(a.t * 15) % 2 ? 35 : -20).turn('legR', Math.floor(a.t * 15) % 2 ? -20 : 35);
    a.p.puff('bum', 1.7 + 0.2 * Math.sin(a.t * 40)); a.face('scream'); return;
  }
  if (how === 2 && a.t < 1.8) {
    // Shot out of something: everything he has trails behind, and once round about the long way to begin with.
    gale(a, Math.max(windAt(a.v.vel), 0.45)); s.spinAbout(0.15, 0, 1, 360 * smooth(a.t / 0.7)); return;
  }
  if (how === 3 && a.t < 0.8) {
    // The spot has burst, and he is what was in it.
    const k = clamp(a.t / 0.8, 0, 1);
    s.fps = 24; s.take(P.pencil); s.stiffness = 1; s.damping = 0; s.jitter = 1; s.spinAbout(0, 1, 0, 360 * (1 - (1 - k) ** 2));
    a.p.puff('legLongL', 2.6 - 1.4 * k); a.p.puff('legLongR', 2.6 - 1.4 * k); a.p.puff('torso', 0.72 + 0.28 * k); a.p.puff('head', 1.25); puffPair(a, 'foot', 1.5); a.face('scream'); return;
  }
  if (how === 4 && a.t < 0.8) { s.fps = 15; s.take(P.star); s.pivot = 0.6; s.spinAbout(1, 0, 0, 360 * clamp(a.t / 0.7, 0, 1)); a.face('joy'); return; }
  if (a.t < 1.6) {
    // Arms are wings if you believe.
    s.fps = 12; s.stiffness = 1; s.damping = 0;
    s.take(Math.floor(a.t * 9) % 2 ? P.flapUp : P.flapDown);
    s.tilt.identity();
    a.face(a.t < 0.7 ? 'ooh' : 'terror');
  } else if (a.t < 3.2) {
    s.take(P.cat); s.limp = clamp((a.t - 1.6) * 3, 0, 1);
    a.face('scream').p.face.add({ jaw: shudder(0.2) });
  } else {
    // Long falls get boring.
    s.take(P.sofa); s.stiffness = 0.7; s.jitter = 0;
    a.face('seriousness'); a.stare(); s.headTurn = 0.9;
  }
}

const puffPair = (a: Act, part: 'hand' | 'foot' | 'arm' | 'leg', k: number) => { a.p.puff(`${part}L` as PuffPart, k); a.p.puff(`${part}R` as PuffPart, k); };

export const ACTIONS: Record<Action, (a: Act) => void> = {
  idle(a) {
    // Weight from one foot to the other; breathing with the whole belly.
    const { s } = a, beat = Math.floor(a.now / 1.9) % 4;
    s.fps = 8; s.stiffness = 0.55; s.damping = 0.35; s.jitter = 0.5;
    s.take([P.stand, P.standL, P.stand, M.standR][beat]!);
    // In, in, in, hold; and all of it out at once.
    const t = a.now % 2.7, breath = t < 1.5 ? Math.floor(t * 4) / 5 : t < 2.1 ? 1.2 : -0.6;
    s.turn('chest', -5 * breath).turn('head', 4 * breath);
    a.p.puff('belly', 1.02 + 0.1 * breath); a.p.puff('torso', 1 + 0.09 * breath); a.p.puff('neckLong', 1 + 0.25 * breath);
    a.p.puff('bum', 1.12);
    if (t >= 2.1 && t - a.dt < 2.1) a.p.bump(-2.6);
    a.face('neutral');
  },
  walk,
  brake(a) {
    a.s.fps = 15; a.s.stiffness = 0.95;
    const lot = [P.brakeA, P.brakeB, M.brakeA, M.brakeB];
    a.s.take(lot[Math.floor(a.t * 11) % 4]!);
    a.face(a.t < 0.12 ? 'ooh' : 'strain');
    puffPair(a, 'foot', 1.35);
  },
  turnaround(a) { a.s.fps = 24; a.take(P.turn); a.s.turn('hips', 0, 0, a.t * 40); a.face('confusion'); },
  crouch(a) {
    a.s.fps = 10; a.take(P.crouch);
    a.s.turn('hips', 0, 0, Math.floor(a.t * 3) % 2 ? 3 : -3);
    a.p.puff('bum', 1.12); a.p.puff('belly', 1.12);
    a.face('neutral').p.face.add({ lidL: -0.25, lidR: -0.3, browTilt: 0.5 });
  },
  crawl(a) {
    // Hands do the walking.
    const { s } = a, w = TAU * a.phase * 1.3, c = Math.sin(w);
    s.fps = 12; a.take(P.crouch);
    s.turn('hips', 24, 0, c * 9).turn('neck', -20).turn('head', -14, 0, c * 8);
    s.arm('L', [0.5, -0.5 + 0.35 * Math.max(0, Math.cos(w)), 0.8 + 0.7 * c], [0.2, -1, 0.5 + 0.4 * c], [0, -60, 0]).arm('R', [0.5, -0.5 + 0.35 * Math.max(0, -Math.cos(w)), 0.8 - 0.7 * c], [0.2, -1, 0.5 - 0.4 * c], [0, -60, 0]);
    s.leg('L', [0.9, -0.15, 0.55 - 0.35 * c], [-0.1, -1, -0.6 - 0.3 * c], [0, 34, 0]).leg('R', [0.9, -0.15, 0.55 + 0.35 * c], [-0.1, -1, -0.6 + 0.3 * c], [0, 34, 0]);
    a.p.puff('bum', 1.25 + 0.1 * c);
    a.face('smug');
  },
  crouchSlide(a) {
    if (a.back) { backwards(a); return; }
    a.s.fps = 12; a.take(P.sit); a.alongFloor();
    a.s.turn('hips', shudder(3), 0, shudder(4));
    a.face(a.speed > 60 ? 'joy' : 'smug');
  },
  slide(a) {
    if (a.back) { backwards(a); return; }
    a.s.fps = 12; a.take(P.sitWhee); a.alongFloor();
    a.s.turn('hips', shudder(4), 0, Math.sin(a.t * 14) * 8);
    a.face(a.speed > 90 ? 'manic' : 'joy');
    a.p.puff('bum', 1.2);
  },
  bellySlide(a) {
    // Chin first. The ground moves his face about.
    a.s.fps = 12; a.take(P.prone); a.s.pivot = 0; a.alongFloor();
    a.s.turn('hips', 0, 0, Math.sin(a.t * 17) * 7);
    a.face('pain').p.face.add({ mouthX: shudder(0.3), cheekL: 0.2 + shudder(0.2), cheekR: 0.2 + shudder(0.2), jawX: shudder(0.05) });
  },
  land(a) {
    a.s.fps = 24; a.s.stiffness = 1; a.s.damping = 0;
    a.take(P.land);
    if (a.t > 0.09) { a.s.mix(P.stand, clamp((a.t - 0.09) * 9, 0, 1)); a.s.stiffness = 0.7; a.s.damping = 0.35; }
    a.face('neutral').p.face.add({ lidL: -0.4, lidR: -0.4, jaw: 0.1 });
  },
  poundLand(a) {
    a.s.fps = 24; a.take(P.splat); a.s.jitter = 0;
    a.p.puff('bum', a.t < 0.2 ? 2.6 : 1.35); puffPair(a, 'leg', a.t < 0.2 ? 1.5 : 1); a.p.puff('neckLong', a.t < 0.1 ? 0.2 : a.t < 0.2 ? 2.4 : 1);
    if (a.t < 0.3) a.face('pain'); else { a.face('seriousness'); a.s.jitter = 0; }
  },
  punch(a) {
    // Cocked for one picture, then out in one piece with a ham on the end of it, held for slightly too long while the air goes out.
    const { s } = a, combo = a.v.actionArg % 3, wind = a.t < 0.03;
    s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 0;
    if (a.v.actionArg === 3) { a.take(P.sweep); s.pivot = 0; s.spinAbout(0, 1, 0, 90 + a.t * 1150); a.p.puff('footR', 2); a.face('ooh'); return; }
    if (combo === 2) { a.take(P.kick); a.p.puff('footR', wind ? 1.4 : a.t < 0.28 ? 4 : 1.6); a.face('seriousness').lookBack(); return; }
    const right = combo === 0;
    s.take(wind ? (right ? P.windup : M.windupL) : right ? P.punch : M.punchL);
    a.p.puff(right ? 'handR' : 'handL', wind ? 1.7 : a.t < 0.17 ? 3.4 : 1.2); a.p.puff(right ? 'armR' : 'armL', wind ? 1 : 1.35);
    a.face(wind ? 'strain' : right ? 'rage' : 'manic');
  },
  slideKick(a) { a.s.fps = 24; a.take(P.slideKick); a.alongFloor(); a.p.puff('footR', a.t < 0.2 ? 3 : 1.9); a.face(a.back ? 'manic' : 'rage'); a.s.jitter = 1.5; },
  getUp(a) {
    // Straight up off the floor in one piece, like a rake that has been stepped on.
    // actionArg 0: from the belly, 1: from the back, 2: from the back, after some thought.
    const { s } = a, late = a.v.actionArg === 2 ? 0.45 : 0, k = clamp((a.t - late) / 0.28, 0, 1), from = a.v.actionArg === 0 ? 86 : -88;
    s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 0;
    if (a.t < late) { a.take(P.flat); s.pivot = 0; a.face('dead'); return; }
    a.take(P.plank); s.pivot = 0; s.spinAbout(1, 0, 0, k < 1 ? from * (1 - k * k) : -Math.sign(from) * 14 * Math.exp(-(a.t - late - 0.28) * 14));
    s.shift.set(0, 0.24 * (1 - k), (from > 0 ? -0.65 : 0.6) * (1 - k * k));
    a.face('seriousness');
  },

  jump(a) {
    const { s } = a;
    s.fps = 15; s.stiffness = 0.95;
    if (a.vy > 8) { a.take(P.pencil); a.face('ooh'); }
    else if (a.vy > -22) { a.take(P.cat); a.face('joy', 0.8); if (a.dice > 0.55) a.lookBack(); }
    else { s.take(Math.floor(a.t * 11) % 2 ? P.flapUp : P.flapDown); a.face('terror', 0.7); }
    if (a.back) backwards(a);
  },
  doubleJump(a) {
    const { s } = a;
    s.fps = 15;
    // Stiff as a gingerbread man; only the head goes round, once.
    if (a.vy > -10) { a.take(P.star); puffPair(a, 'hand', 1.7); puffPair(a, 'foot', 1.4); a.face('joy'); if (a.vy < 26) { s.jitter = 0; s.stiffness = 1; s.damping = 0; s.turn('head', 0, clamp((26 - a.vy) / 36, 0, 1) * 360); } } else { s.take(Math.floor(a.t * 11) % 2 ? P.flapUp : P.flapDown); a.face('terror', 0.7); }
    if (a.back) backwards(a);
  },
  tripleJump(a) {
    // Three somersaults, about an axis nobody would choose.
    const { s } = a, k = clamp(a.t / 0.85, 0, 1);
    s.fps = 24; s.stiffness = 0.8; s.pivot = 0.62;
    a.take(k < 1 ? P.spanner : P.star);
    s.spinAbout(0.55, 0.35, 0.75, 1080 * (1 - Math.pow(1 - k, 1.7)));
    if (k < 1) { a.face('manic'); a.p.puff('head', 1.18); } else { a.face('seriousness').lookBack(); s.take(P.t); s.stiffness = 1; s.damping = 0; s.jitter = 0; }
  },
  backflip(a) {
    // A plank goes over backwards. The plank does not mind.
    const { s } = a, k = clamp(a.t / 0.62, 0, 1);
    s.fps = 20; s.stiffness = 1; s.damping = 0; s.jitter = 0; s.pivot = 0.75;
    a.take(P.plank); s.spinAbout(1, 0, 0, -360 * k);
    a.face('seriousness');
    if (k >= 1) { a.take(P.cat); s.stiffness = 0.8; s.damping = 0.3; a.face('ooh'); if (a.vy < -8) a.lookBack(); }
  },
  sideflip(a) {
    const { s } = a, k = clamp(a.t / 0.5, 0, 1);
    s.fps = 20; s.pivot = 0.7;
    a.take(P.star); s.spinAbout(0, 0, 1, -360 * k);
    puffPair(a, 'foot', 1.6);
    a.face(k < 1 ? 'joy' : 'ooh');
  },
  longJump(a) {
    if (a.back) { backwards(a); return; }
    const { s } = a;
    s.fps = 12; a.take(P.superman); s.pivot = 0.55;
    s.turn('legL', Math.floor(a.t * 12) % 2 ? 14 : -14).turn('legR', Math.floor(a.t * 12) % 2 ? -14 : 14);
    if (a.vy < -6) s.spinAbout(1, 0, 0, clamp((-a.vy - 6) * 0.8, 0, 18));
    a.p.puff('armLongL', 1.25); a.p.puff('armLongR', 1.25);
    if (a.t < 0.36) a.face(a.speed > 60 ? 'manic' : 'joy'); else a.lookBack().face(a.t < 0.6 ? 'joy' : 'seriousness');
  },
  wallKick(a) {
    const { s } = a;
    // actionArg: how many times running he has asked too much of the same wall.
    if (a.v.actionArg > 0 && a.t < 0.55) { slipping(a); return; }
    s.fps = 20; a.take(a.t < 0.35 ? P.wallKick : a.vy > -15 ? P.star : P.cat);
    if (a.t < 0.35) s.spinAbout(0, 0, 1, (0.35 - a.t) * 70);
    a.p.puff('footR', a.t < 0.2 ? 2.2 : 1);
    a.face(a.t < 0.35 ? 'rage' : 'joy');
  },
  wallSlide(a) {
    const { s } = a;
    s.fps = 10; s.stiffness = 1; s.damping = 0; s.jitter = 1.6;
    a.take(P.smear);
    // actionArg 1: hit it far too fast. Otherwise he only squeaks.
    s.flat = a.v.actionArg === 1 ? 1 : 0.72;
    if (a.v.actionArg === 1) { s.jitter = 0; puffPair(a, 'hand', 1.4); a.p.puff('head', 1.25); }
    s.shift.y = Math.floor(a.t * 10) % 3 === 0 ? 0.03 : 0;
    a.face('pain').p.face.add({ mouthX: 0.3, cheekL: 0.4, jawX: 0.08, noseTilt: 30, eyeL: 0.4 });
  },
  dive(a) {
    const { s } = a;
    // Fists first, and they get there first.
    const out = a.t < 0.2;
    s.fps = out ? 24 : 15; a.take(P.superman); s.spinAbout(1, 0, 0, clamp(20 - a.vy * 0.6, 0, 60)); s.pivot = 0.6;
    s.turn('legL', 0, 0, 14).turn('legR', 0, 0, -14).hold('L', 1).hold('R', 1);
    if (out) { s.stiffness = 1; s.damping = 0; s.jitter = 0; }
    puffPair(a, 'hand', out ? 2.6 : 1.7); a.p.puff('armLongL', out ? 2 : 1.3); a.p.puff('armLongR', out ? 2 : 1.3); a.p.puff('legLongL', out ? 1.5 : 1); a.p.puff('legLongR', out ? 1.5 : 1);
    a.face(a.speed > 60 ? 'scream' : 'manic');
  },
  rollout(a) {
    const { s } = a;
    s.fps = 24; a.take(P.tuck); s.stiffness = 1; s.damping = 0; s.pivot = 0.5;
    s.spinAbout(1, 0, 0, a.t * 1100);
    a.p.puff('torso', 1.2); a.p.puff('head', 0.75); puffPair(a, 'foot', 0.8);
    a.face('confusion');
  },
  jumpKick(a) {
    a.s.fps = 24; a.s.stiffness = 1; a.s.damping = 0.1;
    if (a.t < 0.3) { a.take(P.jumpKick); a.face('rage'); } else { a.take(P.cat); a.s.stretch('legR', 1.5).stretch('shinR', 1.6); a.face('ooh'); }
  },
  groundPound(a) {
    const { s } = a, spin = clamp(a.t / 0.3, 0, 1);
    s.fps = 24; s.stiffness = 1; s.damping = 0.1; s.pivot = 0.6;
    if (spin < 1) { a.take(P.poundUp); s.spinAbout(1, 0, 0, 360 * spin); a.p.puff('bum', 1 + spin); a.face('strain'); }
    else { a.take(P.poundDown); a.p.puff('bum', Math.min(2.3 + (a.t - 0.3) * 2.2, 4)); a.p.puff('head', 0.85); s.jitter = 1.5; a.face('stuffed'); }
  },
  freefall: falling,
  steepJump(a) { a.s.fps = 15; a.s.take(Math.floor(a.t * 12) % 2 ? P.flapUp : P.cat); a.s.turn('hips', -20); a.face('terror'); },
  surf(a) {
    const { s } = a;
    s.fps = 10; a.take(P.surf); a.alongFloor(0.75);
    s.turn('hips', 0, 0, Math.sin(a.now * 7) * 5).turn('chest', 0, 0, -Math.sin(a.now * 7 - 0.6) * 8);
    s.headTurn = 0;
    a.face(a.speed > 120 ? 'manic' : 'smug');
  },

  ledgeHang(a) {
    // The arms have agreed to it. The rest of him keeps going down.
    const { s } = a, late = a.now - a.yankedAt, sink = a.t < 0.1 ? 0.35 : 0.06 + clamp(a.t * 0.16, 0, 0.4);
    s.fps = 10; a.take(P.hang); s.shift.y -= sink;
    const swing = Math.sin(a.t * 3.4);
    s.leg('L', [0.2, -1, 0.25 * swing], [0.05, -1, 0.35 * swing - 0.1], [40, 8, 0]).leg('R', [0.2, -1, -0.25 * swing], [0.05, -1, -0.35 * swing - 0.1], [40, 8, 0]);
    a.face(a.t > 2.5 ? 'betrayal' : 'strain');
    if (a.t > 2.5) { a.stare(); s.headTurn = 0.85; s.neckLimit = 150; }
    if (late < 0.75) {
      // From far away the hands got here first, on arms like rubber bands; the body follows, goes flat against the wall, and hangs there quivering.
      const yank = Math.exp(-late * 5) * Math.cos(late * 12), pull = Math.max(yank, 0), hit = Math.max(-yank, 0);
      s.fps = 24; s.stiffness = 1; s.damping = 0; s.shift.y -= 0.35 * pull; s.shift.z -= 1.9 * pull; s.flat = clamp(hit * 2.4, 0, 0.8);
      s.leg('L', [0.4, -0.7, -pull * 2], [0.2, -0.6, -pull * 2], [60, 10, 0]).leg('R', [0.3, -0.8, -pull * 2], [0.2, -0.7, -pull * 2], [60, 10, 0]);
      puffPair(a, 'hand', 1.7); a.p.puff('head', 1 + 0.35 * hit); a.p.puff('neckLong', 1 + pull);
      a.face(yank > 0 ? 'scream' : 'pain');
    }
    // The edge is 1.55 m above the physics' feet and half a metre in front; the arms are as long as that takes.
    const { x, y, z } = s.shift, long = Math.hypot(y + 0.84 - 1.6, z - 0.5) / 0.4;
    for (const side of ['L', 'R'] as const) { a.grip(side, [0.3 + Math.abs(x), (0.84 + y + 1.6) / 2 + 0.05, (z + 0.5) / 2], [0.24, 1.6, 0.5], [0, 35, 0]); a.p.puff(`arm${side}`, clamp(1 / Math.sqrt(long), 0.6, 1)); }
  },
  ledgeClimb(a) {
    const { s } = a;
    s.fps = 15; s.stiffness = 1; s.damping = 0;
    if (a.t < 0.35) { a.take(P.flop); s.root.set(0, 0.05, 0.1); s.turn('legL', Math.floor(a.t * 15) % 2 ? 30 : -10).turn('legR', Math.floor(a.t * 15) % 2 ? -10 : 30); a.p.puff('bum', 1.5); a.face('strain'); }
    else { a.take(P.stand); a.face('seriousness'); }
  },
  swimIdle(a) {
    if (a.v.glitches.has('airSwim')) { swimAir(a, false); return; }
    const { s } = a, w = a.now * 5;
    s.fps = 10; a.take(P.float);
    s.arm('L', [0.9, -0.15 + 0.25 * Math.sin(w), 0.5], [0.5, 0.15 + 0.5 * Math.sin(w), 1], [0, 20, 0]).arm('R', [0.9, -0.15 - 0.25 * Math.sin(w), 0.5], [0.5, 0.15 - 0.5 * Math.sin(w), 1], [0, 20, 0]);
    s.leg('L', [0.6, -0.6, 0.6 + 0.4 * Math.sin(w)], [0.5, -1, -0.5 + 0.4 * Math.sin(w)], [25, 30, 0]).leg('R', [0.6, -0.6, 0.6 - 0.4 * Math.sin(w)], [0.5, -1, -0.5 - 0.4 * Math.sin(w)], [25, 30, 0]);
    a.p.puff('belly', 1.2); a.p.puff('chest', 1.1);
    a.face('stuffed', 0.75);
  },
  swim(a) {
    if (a.v.glitches.has('airSwim')) { swimAir(a, true); return; }
    // One stroke, then a glide that goes on slightly too long.
    const { s } = a, beat = a.t % 0.9;
    s.fps = 12; a.take(beat < 0.18 ? P.strokeB : P.strokeA); s.pivot = 0.6;
    pitchToVelocity(a);
    a.p.puff('belly', 1.15); puffPair(a, 'foot', beat < 0.25 ? 1.8 : 1.3);
    a.face('stuffed', 0.7);
  },
  swimDash(a) {
    const { s } = a;
    s.fps = 24; a.take(P.torpedo); s.pivot = 0.6; s.stiffness = 1; s.damping = 0;
    s.spinAbout(0, 0, 1, a.t * 900); pitchToVelocity(a);
    puffPair(a, 'foot', 1.7);
    a.face(a.v.glitches.has('airSwim') ? 'smug' : 'manic');
  },

  bonk(a) {
    const { s } = a;
    s.fps = 15; s.pivot = 0.4;
    if (!a.v.grounded || a.t < 0.12) {
      a.take(P.bonk);
      if (a.t < 0.12) { s.stiffness = 1; s.damping = 0; }
      s.spinAbout(1, 0, 0, -clamp(a.t * 90, 0, 50));
      a.face('pain').p.face.add({ popL: 0.12, popR: 0.09, nose: -0.6, eyeL: 0.3, pucker: 0.2 });
    } else { a.take(P.flat); s.pivot = 0; s.stiffness = 0.9; a.face('dead'); }
  },
  ragdoll(a) {
    a.s.fps = 15; a.take(P.cat); a.s.limp = 1;
    if (a.first) a.p.shake(1.2);
    a.face(a.v.grounded && a.speed < 5 ? 'dead' : Math.floor(a.t * 2.5) % 3 === 2 ? 'dead' : 'scream');
  },
  tpose(a) {
    // Nothing is wrong.
    const { s } = a;
    s.fps = 24; s.stiffness = 1; s.damping = 0; s.jitter = 0; s.headTurn = 0;
    a.take(P.t); a.face('seriousness'); a.p.face.snap();
  },
  swallowed(a) {
    // Head first into somebody: only the legs still have an opinion.
    const { s } = a;
    s.fps = 12; a.take(P.pencil); s.pivot = 0.75; s.spinAbout(1, 0, 0, 172 + shudder(6));
    legs(a, a.now * 3.1, 1.1, 1.2);
    puffPair(a, 'foot', 1.3);
    a.face('terror');
  },
  grabbed(a) {
    const { s } = a;
    s.fps = 15; a.take(P.held); s.jitter = 3;
    s.root.y = 0.06; s.turn('hips', shudder(5), shudder(8), shudder(5));
    const k = clamp(a.t * 0.5, 0, 1);
    a.p.puff('neckLong', 1 + k * 0.8);
    a.face('terror', 0.8 + k * 0.5);
  },
  respawn(a) {
    // Dropped back in like laundry.
    a.s.fps = 12; a.take(P.cat); a.s.limp = 1;
    if (a.first) a.p.shake(0.8);
    a.face('dead');
  },
  starDance(a) {
    const { s } = a, t = a.t;
    s.fps = 12; s.stiffness = 1; s.damping = 0.1; s.jitter = 0; s.headTurn = 0;
    if (t < 0.3) { a.take(P.star); s.plant = 1; s.spinAbout(0, 1, 0, t * 2400); a.face('manic'); return; }
    if (t < 0.95) {
      const i = Math.floor((t - 0.3) * 7.7) % 2;
      s.take(i ? P.hipL : M.hipR); a.p.puff('belly', i ? 1.35 : 0.95); a.p.puff('bum', i ? 1 : 1.5); a.p.puff('head', i ? 1.1 : 0.95);
      a.face(i ? 'joy' : 'bliss');
      return;
    }
    // And hold. He means it.
    a.take(P.tadaa); a.p.puff('handR', 1.6);
    if (t < 1.3) a.face('joy'); else { a.face('seriousness'); a.stare(); s.headTurn = 0.8; }
  },
};

/** Point headfirst along the way he is moving, up and down included; or only partly. */
function pitchToVelocity(a: Act, partly = 1): void {
  const v = a.v.vel, flat = Math.hypot(v.x, v.z);
  if (flat + Math.abs(v.y) > 1.5) a.s.spinAbout(1, 0, 0, partly * clamp((-Math.atan2(v.y, Math.max(flat, 1)) * 180) / Math.PI, -80, 80));
}
