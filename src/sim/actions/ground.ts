/** Everything done with the feet (or the belly) on the floor, and the jumps that start there. */
import type { Action } from '../../contracts.ts';
import { clamp, DEG, turnTo, yawOf } from '../../math.ts';
import type { Player } from '../player.ts';
import * as T from '../tuning.ts';
import type { ActionDef } from './index.ts';

type GroundAction = Extract<Action, 'idle' | 'walk' | 'brake' | 'turnaround' | 'crouch' | 'crawl' | 'crouchSlide' | 'slide' | 'bellySlide' | 'land' | 'poundLand' | 'punch' | 'getUp'>;

const go = (p: Player, action: Action, arg = 0): true => { p.setAction(action, arg); return true; };

// ------------------------------------------------------------ jumps

/** Whichever jump fits what the player is doing. Used from the ground, and from anything that believes it is the ground. */
export function groundJump(p: Player): void {
  if (steepJump(p)) return;
  const f = p.forwardVel, s = Math.abs(f), chained = p.sinceLanding <= p.lenient(T.CHAIN_WINDOW);
  if (p.heldId !== null) { p.launch('jump', T.JUMP_UP, 0); return; }
  if (p.input.crouch) {
    if (s >= 8 || (p.action === 'crouchSlide' && p.actionArg === 1)) longJump(p); else backflip(p);
    return;
  }
  if (p.action === 'turnaround' || (p.action === 'walk' && (p.prevAction === 'turnaround' && p.actionTicks <= 3 || reversing(p) && !chained))) { sideflip(p); return; }
  p.undoFriction(T.BHOP_WINDOW);
  if (p.sinceLanding <= p.lenient(T.BHOP_WINDOW) && p.speed > T.AIR_FAST) p.glitch('bhop', p.speed / 100);
  // A jump goes where the stick points, within reason.
  if (p.stick > 0 && f >= 0 && s <= T.AIR_FAST) {
    p.yaw = s < 14 ? p.stickYaw : p.yaw + clamp(turnTo(p.yaw, p.stickYaw), -40 * DEG, 40 * DEG);
    p.setForward(s);
  }
  if (chained && p.chain === 1) p.launch('doubleJump', T.DOUBLE_UP, 0);
  else if (chained && p.chain === 2 && p.speed >= 20) p.launch('tripleJump', T.TRIPLE_UP, T.RUN);
  else p.launch('jump', T.JUMP_UP, 0);
}

/**
 * Taking off from something too steep to stand on: whatever part of the speed went uphill is gone, and off it goes downhill, facing that way.
 * Not above STEEP_FREE. False if the floor is no such thing.
 */
function loseUphill(p: Player): boolean {
  if (!(p.grounded || (p.action === 'surf' && p.vel.y > 0)) || !p.slipping || p.floorSurface === 'surf' || p.speed >= T.STEEP_FREE) return false;
  const n = p.floorNormal, flat = Math.hypot(n.x, n.z), x = n.x / flat, z = n.z / flat, down = p.vel.x * x + p.vel.z * z;
  const push = Math.max(down, 0) + T.STEEP_PUSH - down;
  p.vel.x += x * push; p.vel.z += z * push;
  p.alignBody(false);
  return true;
}
/** False if an ordinary jump will do. Backwards long jumps always get away with it: the check looks at which way the body faces. */
export function steepJump(p: Player): boolean {
  if ((p.input.crouch && p.backwards && p.speed > 8) || !loseUphill(p)) return false;
  p.launch('steepJump', T.JUMP_UP, 0);
  p.actionArg = 1;
  return true;
}

/** The heart of it. Forwards is capped. Nobody thought of backwards. */
export function longJump(p: Player): void {
  const f = p.forwardVel, back = p.stick > 0.3 && Math.cos(turnTo(p.yaw, p.stickYaw)) < -0.5;
  if (f < 0) p.setForward(f * T.LONG_GAIN);
  else if (!back) p.setForward(Math.max(f, clamp(f * T.LONG_GAIN, 34, T.LONG_CAP)));
  if (p.forwardVel < -T.LONG_CAP) p.glitch('blj', -p.forwardVel / 100);
  p.use('crouch'); // or it is a ground pound a moment later
  p.launch('longJump', T.LONG_UP, Infinity);
}

export function backflip(p: Player): void {
  p.use('crouch');
  p.setForward(-16);
  p.launch('backflip', T.FLIP_UP, T.RUN);
}

/** Running one way, with the stick pulled the other way. */
const reversing = (p: Player): boolean => p.stick > 0 && p.forwardVel > 14 && Math.abs(turnTo(p.yaw, p.stickYaw)) > 115 * DEG;

function sideflip(p: Player): void {
  if (p.stick > 0) p.yaw = p.stickYaw; else p.yaw += Math.PI;
  p.setForward(Math.max(8, Math.abs(p.forwardVel) * 0.5));
  p.launch('sideflip', T.FLIP_UP, T.RUN);
}

// ------------------------------------------------------------ attacks

/** Dive: the one move that turns any speed, whichever way it points, into forward speed. */
export function dive(p: Player): void {
  if (p.action === 'groundPound') {
    p.poundStored += Math.max(T.POUND_LEAST, -p.vel.y) / 2;
    p.vel.y = 0;
  }
  p.unpark();
  p.undoFriction(T.FLIP_WINDOW, T.AIR_FAST);
  const slipped = (!p.backwards || p.speed <= 40) && loseUphill(p), s = p.speed; // a sign flip is not asked where it stands
  if (!p.flipSign() && !slipped && p.stick > 0.3) p.yaw += clamp(turnTo(p.yaw, p.stickYaw), -50 * DEG, 50 * DEG);
  p.setForward(s < T.DIVE_CAP ? Math.min(T.DIVE_CAP, Math.max(s, T.RUN_START) + T.DIVE_GAIN) : s);
  p.vel.y = p.grounded ? 22 : Math.max(p.vel.y, 6);
  p.grounded = false;
  p.use('attack');
  p.setAction('dive');
  p.emit({ type: 'dive' });
}

/** Feet first, from a crouch on the run. */
export function slideKick(p: Player): void {
  p.undoFriction(T.FLIP_WINDOW, T.AIR_FAST);
  p.use('attack');
  p.flipSign();
  p.setForward(Math.max(p.speed, 34));
  p.vel.y = 14;
  p.grounded = false;
  p.setAction('slideKick');
}

/** The attack button on the ground. True if it changed the action. */
function attack(p: Player): boolean {
  if (p.heldId !== null) { p.use('attack'); p.host.hands.throwHeld(); return false; }
  if (p.host.hands.grab()) { p.use('attack'); return p.riding; } // riding: it was the crate underfoot
  if (p.forwardVel >= 28 && p.stick > 0.3 || p.forwardVel < -40) { dive(p); return true; }
  punch(p, 0);
  return true;
}
function punch(p: Player, combo: number): void {
  p.use('attack');
  if (p.stick > 0) p.yaw = p.stickYaw;
  p.setForward(Math.max(Math.abs(p.forwardVel), combo === 2 ? 14 : 10));
  p.setAction('punch', combo);
  p.emit({ type: 'punch', combo });
}

// ------------------------------------------------------------ friction and slopes

const grip = (p: Player): number => T.GRIP[p.floorSurface];

/** Lose speed: a fixed amount and a share, scaled by what the floor is made of. */
function slow(p: Player, fixed: number, share: number): void {
  const f = Math.abs(p.forwardVel), g = grip(p);
  p.setForward(Math.sign(p.forwardVel) * Math.max(0, f - (fixed + f * share) * g));
}

/** Hills help and hinder. */
function hill(p: Player, strength: number): void {
  const n = p.floorNormal;
  if (n.y > 0.985) return;
  p.setForward(p.forwardVel + (n.x * Math.sin(p.yaw) + n.z * Math.cos(p.yaw)) * strength);
}

function steps(p: Player): void {
  p.stride += Math.abs(p.forwardVel);
  if (p.stride < 125 || p.actionTicks % 3 !== 0) return;
  p.stride = 0;
  p.emit({ type: 'step', surface: p.floorSurface, speed: Math.abs(p.forwardVel) });
}

/** The checks nearly every ground action starts with. */
function common(p: Player): boolean {
  if (p.slipping) return go(p, 'slide');
  if (p.pressed('jump')) { groundJump(p); return true; }
  if (p.input.crouch && p.heldId === null) return go(p, Math.abs(p.forwardVel) > 8 ? 'crouchSlide' : 'crouch'); // before attack: both at once is a slide kick
  if (p.pressed('attack') && attack(p)) return true;
  if (p.heldId !== null && p.pressed('crouch')) { p.use('crouch'); p.host.hands.setDown(); }
  return false;
}

/** Sliding on anything but the feet: velocity is free of the body, hills pull, the stick only nudges. */
export function slideAlong(p: Player, fixed: number, share: number, pull: number, invert: boolean): void {
  const n = p.floorNormal, s = p.speed, backwards = p.backwards, flat = Math.hypot(n.x, n.z);
  let { x, z } = p.vel;
  const uphill = s > 0 && flat > 0.05 ? -(x * n.x + z * n.z) / (s * flat) : 0;
  if (invert && uphill > 0.2 && s > 5 && p.stickAlong(x / s, z / s) < -0.2) {
    // Friction with the sign the wrong way round.
    x *= T.SLOPE_INVERT_GAIN; z *= T.SLOPE_INVERT_GAIN;
    p.glitch('slopeInvert', s / 50);
  } else {
    const keep = s > 0 ? Math.max(0, s - (fixed + s * share) * grip(p)) / s : 0;
    x = x * keep + n.x * n.y * T.GRAVITY * pull; z = z * keep + n.z * n.y * T.GRAVITY * pull;
    if (p.stick > 0 && s > 1) {
      // Lean: turn the velocity a little, never change its size.
      const now = Math.hypot(x, z), a = clamp(turnTo(yawOf(x, z), p.stickYaw), -2.5 * DEG, 2.5 * DEG) * (p.stickAlong(x / now, z / now) < -0.7 ? 0 : 1);
      const c = Math.cos(a), sn = Math.sin(a);
      [x, z] = [x * c + z * sn, z * c - x * sn];
    }
  }
  p.vel.x = x; p.vel.z = z;
  const after = Math.hypot(x, z);
  if (after > 1) {
    const target = backwards ? yawOf(-x, -z) : yawOf(x, z);
    p.yaw += clamp(turnTo(p.yaw, target), -14 * DEG, 14 * DEG);
  }
  p.forwardVel = (backwards ? -1 : 1) * after;
}
/** After free sliding, the speed belongs to the body again. */
const gather = (p: Player): void => p.alignBody(p.backwards);

// ------------------------------------------------------------ the actions

export const GROUND: Record<GroundAction, ActionDef> = {
  idle: {
    dances: true,
    decide(p) {
      if (common(p)) return true;
      if (p.stick > 0) {
        if (Math.abs(p.forwardVel) < 12) p.yaw = p.stickYaw;
        p.setForward(Math.max(p.forwardVel, T.RUN_START * p.stick));
        return go(p, 'walk');
      }
      return false;
    },
    move(p) {
      if (p.actionArg === 0 && p.actionTicks > 150) p.setAction('idle', p.host.rng.int(1, 6));
      else if (p.actionArg !== 0 && p.actionTicks > 110) p.setAction('idle');
      slow(p, 2, 0.3);
      p.groundMove();
    },
  },

  walk: {
    decide(p) {
      if (common(p)) return true;
      if (p.stick === 0) return go(p, Math.abs(p.forwardVel) > 8 ? 'brake' : 'idle');
      if (reversing(p)) return go(p, 'turnaround');
      return false;
    },
    move(p) {
      const f = p.forwardVel, g = Math.min(1, grip(p));
      p.turnToStick((f < 12 && f >= 0 ? 45 : f < 48 ? 15 : 11) * DEG * (0.25 + 0.75 * g));
      const top = (p.heldId !== null ? T.CARRY_RUN : T.RUN) * p.stick * (p.floorSurface === 'sticky' ? 0.45 : 1);
      if (f < 0) p.setForward(Math.min(0, f + Math.max(1.1, -f * 0.02) * g)); // moonwalking
      else if (f < top) p.setForward(Math.min(top, f + (2.3 - f * 0.04) * (0.3 + 0.7 * g)));
      else p.setForward(Math.max(top, f - (1 + (f - top) * 0.015) * g));
      hill(p, 1.7);
      p.groundMove();
      if (p.action === 'walk') steps(p);
    },
  },

  brake: {
    dances: true,
    decide(p) {
      if (common(p)) return true;
      if (p.stick > 0) return go(p, 'walk');
      return Math.abs(p.forwardVel) < 1 ? go(p, 'idle') : false;
    },
    move(p) { slow(p, 2, 0.055); hill(p, 1); p.groundMove(); },
  },

  turnaround: {
    decide(p) {
      if (common(p)) return true;
      if (p.stick === 0) return go(p, 'brake');
      if (Math.abs(turnTo(p.yaw, p.stickYaw)) < 90 * DEG) return go(p, 'walk');
      if (p.forwardVel <= 1) {
        p.yaw = p.stickYaw;
        p.setForward(T.RUN_START);
        return go(p, 'walk');
      }
      return false;
    },
    move(p) { slow(p, 3.4, 0.06); p.groundMove(); },
  },

  crouch: {
    decide(p) {
      if (p.slipping) return go(p, 'slide');
      if (p.pressed('jump')) { groundJump(p); return true; }
      if (p.pressed('attack')) { punch(p, 3); return true; }
      if (!p.input.crouch) return go(p, 'idle');
      if (Math.abs(p.forwardVel) > 8) return go(p, 'crouchSlide');
      return p.stick > 0 ? go(p, 'crawl') : false;
    },
    move(p) { slow(p, 1.5, 0.15); p.groundMove(); },
  },

  crawl: {
    decide(p) {
      if (p.slipping) return go(p, 'slide');
      if (p.pressed('jump')) { groundJump(p); return true; }
      if (p.pressed('attack')) { punch(p, 3); return true; }
      if (!p.input.crouch) return go(p, 'idle');
      return p.stick === 0 ? go(p, 'crouch') : false;
    },
    move(p) {
      p.turnToStick(12 * DEG);
      p.setForward(7 * p.stick);
      p.groundMove();
      if (p.action === 'crawl') steps(p);
    },
  },

  // actionArg 1: landed from a long jump, so the next jump is one too, however slow.
  crouchSlide: {
    decide(p) {
      if (p.pressed('jump')) { groundJump(p); return true; }
      if (p.pressed('attack')) { slideKick(p); return true; }
      if (!p.input.crouch) { gather(p); return go(p, p.stick > 0 ? 'walk' : 'brake'); }
      if (p.actionTicks > (p.actionArg === 1 ? 6 : 0) && p.speed < 4) return go(p, p.slipping ? 'slide' : 'crouch');
      return false;
    },
    move(p) { slideAlong(p, 0.35, 0.028, 0.8, true); p.groundMove(); },
  },

  slide: {
    decide(p) {
      if (p.pressed('jump')) {
        if (steepJump(p)) return true;
        if (p.input.crouch && p.speed > 8) { gather(p); longJump(p); return true; }
        p.vel.x += p.floorNormal.x * 10; p.vel.z += p.floorNormal.z * 10;
        p.alignBody(p.backwards);
        p.launch(p.slipping ? 'steepJump' : 'jump', T.JUMP_UP, 0);
        return true;
      }
      if (p.pressed('attack')) { dive(p); return true; }
      if (p.isSurf(p.floor)) {
        p.grounded = false;
        return go(p, 'surf', p.backwards ? 1 : 0);
      }
      if (!p.slipping && (p.speed < 12 || p.actionTicks > 12)) { gather(p); return go(p, p.stick > 0 ? 'walk' : 'brake'); }
      return false;
    },
    move(p) { slideAlong(p, p.slipping ? 0 : 0.6, p.slipping ? 0.012 : 0.04, 1, false); p.groundMove(); },
  },

  bellySlide: {
    decide(p) {
      if (p.pressed('jump') || p.pressed('attack')) { rollout(p); return true; }
      if (p.slipping) return go(p, 'slide');
      if (p.speed < 5) { p.setForward(0); return go(p, 'getUp'); }
      return false;
    },
    move(p) { slideAlong(p, 0.6, 0.032, 1, false); p.groundMove(); },
  },

  // actionArg 1: a hard one.
  land: {
    dances: true,
    decide(p) {
      if (common(p)) return true;
      if (p.stick > 0) return go(p, 'walk');
      return p.actionTicks > (p.actionArg === 1 ? 8 : 5) ? go(p, p.speed > 8 ? 'brake' : 'idle') : false;
    },
    move(p) { slow(p, 2, 0.06); p.groundMove(); },
  },

  poundLand: {
    decide(p) {
      if (p.slipping) return go(p, 'slide');
      if (p.actionTicks >= 2 && p.pressed('jump')) { groundJump(p); return true; }
      if (p.actionTicks < 9) return false;
      return go(p, p.input.crouch ? 'crouch' : 'idle');
    },
    move(p) { p.setForward(0); p.groundMove(); },
  },

  // actionArg 0, 1: fists. 2: the kick that ends the combo. 3: a sweep, from crouching.
  punch: {
    decide(p) {
      if (p.slipping) return go(p, 'slide');
      if (p.pressed('jump')) { groundJump(p); return true; }
      const long = p.actionArg >= 2;
      if (p.actionTicks >= 3 && p.actionArg < 2 && p.pressed('attack')) { punch(p, p.actionArg + 1); return true; }
      if (p.actionTicks < (long ? 11 : 7)) return false;
      if (p.input.crouch) return go(p, 'crouch');
      return go(p, p.stick > 0 ? 'walk' : 'idle');
    },
    move(p) { slow(p, 0.5, 0.12); p.groundMove(); },
  },

  // actionArg 1: from lying on the back. 2: after falling from the sky.
  getUp: {
    dances: true,
    decide(p) {
      if (p.slipping) return go(p, 'slide');
      if (p.actionTicks >= 2 && p.pressed('jump')) { groundJump(p); return true; }
      if (p.actionTicks >= 6 && p.stick > 0) return go(p, 'walk');
      return p.actionTicks >= (p.actionArg === 2 ? 26 : 12) ? go(p, 'idle') : false;
    },
    move(p) { slow(p, 2, 0.1); p.groundMove(); },
  },
};

/** Up from the belly without stopping. */
export function rollout(p: Player): void {
  p.use('attack');
  if (!p.flipSign() && p.speed > 1) p.yaw = yawOf(p.vel.x, p.vel.z);
  p.setForward(p.speed);
  p.launch('rollout', 32, Infinity);
}
