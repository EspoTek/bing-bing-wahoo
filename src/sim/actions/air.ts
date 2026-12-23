/** Everything done in the air. */
import type { Action } from '../../contracts.ts';
import { clamp, DEG, turnTo, yawOf } from '../../math.ts';
import type { Player } from '../player.ts';
import * as T from '../tuning.ts';
import { backflip, dive, groundJump, longJump, rollout, slideAlong, slideKick, steepJump } from './ground.ts';
import type { ActionDef } from './index.ts';
import { tryLedge } from './ledge.ts';

type AirAction = Extract<Action, 'jump' | 'doubleJump' | 'tripleJump' | 'backflip' | 'sideflip' | 'longJump' | 'wallKick' | 'wallSlide' | 'dive' | 'slideKick' | 'rollout' | 'jumpKick' | 'groundPound' | 'freefall' | 'steepJump' | 'surf'>;

const SPIN_TICKS = 9;
/** By the actionArg of freefall: for so many ticks from its beginning, buttons do nothing. */
const STILL_HAMMERING = [0, 0, 4, 10, 0] as const;

// ------------------------------------------------------------ steering

/**
 * The stick in the air. Up to AIR_FAST: a push towards where the stick points, up to running speed in that direction.
 * Above it: only the part of the speed along the stick is limited, not the whole, so holding the stick well off the direction
 * of travel, and turning to keep it there, adds speed for ever.
 */
export function airSteer(p: Player, control = 1): void {
  const s = p.speed;
  if (p.stick === 0) {
    if (s > 0 && !p.backwards) { const k = Math.max(0, s - 0.25) / s; p.vel.x *= k; p.vel.z *= k; }
    p.strafe *= 0.9;
    return;
  }
  const m = p.stick * control, wx = Math.sin(p.stickYaw), wz = Math.cos(p.stickYaw);
  if (s <= T.AIR_FAST) {
    const along = p.vel.x * wx + p.vel.z * wz, add = clamp(T.RUN * p.stick - along, 0, T.AIR_ACCEL * m);
    p.vel.x += wx * add; p.vel.z += wz * add;
    // Sideways drift dies away, so that a change of mind is a change of direction.
    const now = p.vel.x * wx + p.vel.z * wz, k = 0.06 * m * clamp((T.AIR_FAST - s) / 16, 0, 1);
    p.vel.x -= (p.vel.x - wx * now) * k; p.vel.z -= (p.vel.z - wz * now) * k;
    if (!p.backwards && p.speed > 10) p.yaw += clamp(turnTo(p.yaw, yawOf(p.vel.x, p.vel.z)), -5 * DEG, 5 * DEG);
    p.strafe *= 0.9;
    return;
  }
  const c = (p.vel.x * wx + p.vel.z * wz) / s;
  let size = s;
  if (c < T.STRAFE_BACK_COS) size = Math.max(0, s + (2 + s * 0.022) * c * m);
  else if (c < T.STRAFE_COS) {
    const gain = m * Math.max(c, 0.25) * (T.AIR_ACCEL + (s - T.AIR_FAST) * 0.008);
    size += gain;
    p.strafe += gain;
    if (p.strafe > 12) p.glitch('airStrafe', s / 100);
  } else p.strafe *= 0.9;
  const from = yawOf(p.vel.x, p.vel.z), most = ((T.AIR_ACCEL + (s - T.AIR_FAST) * 0.025) * Math.sqrt(1 - Math.min(1, c * c)) * m) / s;
  const turn = clamp(turnTo(from, p.stickYaw), -most, most);
  p.vel.x = Math.sin(from + turn) * size; p.vel.z = Math.cos(from + turn) * size;
  p.yaw += turn;
}

// ------------------------------------------------------------ what the buttons do up here

/** Crouch, attack and jump all at once: there is no name for that. */
export function tposeCombo(p: Player): boolean {
  const { jump, crouch, attack } = p.pressedAt, last = Math.max(jump, crouch, attack);
  if (last !== p.now || last - Math.min(jump, crouch, attack) > p.lenient(T.COMBO_WINDOW)) return false;
  p.unpark();
  if (p.heldId !== null) p.host.hands.throwHeld();
  p.use('jump'); p.use('crouch'); p.use('attack');
  if (p.speed < 18) p.setForward(18); else p.alignBody(p.backwards);
  p.vel.y = clamp(p.vel.y, -4, 30);
  p.setAction('tpose');
  p.glitch('tposeGlide', 1 + p.speed / 100);
  return true;
}

/** Jumping when the game believes there is a floor: just off an edge, just after unpausing, or when it has stopped caring. */
export function falseGround(p: Player): boolean {
  if (!p.pressed('jump') || (p.coyote === 0 && p.ghostGround === 0 && !p.host.unhinged)) return false;
  p.unpark();
  if (p.coyote > 0) { groundJump(p); return true; }
  const paused = p.ghostGround > 0;
  if (paused) p.glitch('pauseBuffer', 1 + p.speed / 100);
  p.chain = p.action === 'jump' ? 1 : p.action === 'doubleJump' ? 2 : 0;
  p.sinceLanding = 0;
  p.alignBody(p.backwards);
  p.landSpeed = p.forwardVel;
  p.swimming = false;
  groundJump(p);
  // The game gets tired of being paused.
  if (paused && !p.host.unhinged && ++p.pauses > T.PAUSE_JUMPS) p.vel.y *= Math.SQRT1_2 ** (p.pauses - T.PAUSE_JUMPS);
  return true;
}

function wallKick(p: Player): boolean {
  const w = p.wall;
  if (!w || !w.tall || w.slick || p.heldId !== null || p.input.crouch || p.now - w.last > p.lenient(3) || !p.pressed('jump')) return false;
  const s = Math.hypot(w.vx, w.vz), firstie = p.now - w.began <= p.lenient(T.FIRSTIE_WINDOW);
  const backwards = s > 8 && w.vx * Math.sin(p.yaw) + w.vz * Math.cos(p.yaw) < 0 && p.action !== 'wallSlide';
  // Off the wall the way a ball would go, unless the stick knows better.
  let x = -w.nx, z = -w.nz;
  if (s > 1) { x = w.vx / s; z = w.vz / s; }
  const into = x * w.nx + z * w.nz;
  x -= 2 * into * w.nx; z -= 2 * into * w.nz;
  if (p.stickAlong(w.nx, w.nz) > 0.25) { x = Math.sin(p.stickYaw); z = Math.cos(p.stickYaw); }
  else if (x * w.nx + z * w.nz < 0.4) { x += w.nx; z += w.nz; }
  p.yaw = yawOf(x, z);
  p.setForward(firstie ? Math.max(24, s * T.FIRSTIE_GAIN) : clamp(s, 24, T.RUN));
  if (firstie && s >= 20) p.glitch('firstie', s / 50);
  if (backwards && s > 40) p.glitch('signFlip', s / 100);
  // Kicks have to alternate. Off the same wall again (or one that does not face it) there is less and less in it.
  const off = p.kickedOff, again = off && w.nx * off.nx + w.nz * off.nz > -0.3 && s < T.KICK_SAME_FREE ? off.again + 1 : 0, rise = p.vel.y;
  const up = again > 0 ? T.KICK_AGAIN_UP * T.KICK_SAME_WALL ** again : firstie || p.kicks === 0 ? T.KICK_UP : T.KICK_AGAIN_UP;
  p.kicks++;
  p.kickedOff = { nx: w.nx, nz: w.nz, again };
  p.launch('wallKick', up, T.RUN);
  if (again > 0) p.vel.y = Math.max(p.vel.y, rise); // it takes nothing away either
  p.actionArg = again;
  return true;
}

function groundPound(p: Player): void {
  p.use('crouch');
  p.park();
  // One pound per jump gets the little lift. Pounding out of a dive only slows the fall.
  p.vel.y = p.action === 'dive' || p.poundStored > 0 ? -16 : 11;
  p.setAction('groundPound');
}

/** Is a press of crouch meant for the landing? */
const landingSoon = (p: Player): boolean => p.heightAboveFloor < Math.max(T.LOW, -p.vel.y * T.PRESS_BUFFER);

/** Crouch in an ordinary jump or fall. True if it led to something. */
function crouchInAir(p: Player): boolean {
  if (!p.pressed('crouch')) return false;
  if (p.heldId !== null) { p.use('crouch'); p.host.hands.standOnHeld(); return true; }
  const late = p.actionTicks;
  if (late <= T.LATE_CROUCH && (p.action === 'jump' || p.action === 'doubleJump' || p.action === 'tripleJump')) {
    // Fingers are not that exact. It becomes what it would have been, from where it has got to.
    p.alignBody(p.backwards);
    if (p.speed > 10) longJump(p); else backflip(p);
    p.vel.y -= T.LONG_GRAVITY * late;
    return true;
  }
  if (p.now - p.pressedAt.crouch > late && p.action !== 'freefall') return false; // from before this jump: it belongs to whatever came before
  if (p.speed > 10 && p.speed <= T.AIR_FAST && landingSoon(p)) return false; // on the run. Standing still it is a pound, and at speed it is the brake
  groundPound(p);
  return true;
}

/** Buttons that work in any ordinary jump or fall. */
function airCancels(p: Player): boolean {
  if (tposeCombo(p) || falseGround(p) || wallKick(p) || crouchInAir(p)) return true;
  if (p.pressed('attack')) {
    if (p.heldId !== null) { p.use('attack'); p.host.hands.throwHeld(); return false; }
    if (p.stick > 0.3 || p.speed > 20) { dive(p); return true; }
    if (!p.kicked) {
      p.use('attack');
      p.kicked = true;
      p.vel.y = Math.max(p.vel.y, 20);
      p.setAction('jumpKick');
      return true;
    }
  }
  return false;
}

/** After moving: ledges, and jumps that only just clear the top of a wall. */
function reachOut(p: Player): void {
  if (p.grounded || p.action === 'ragdoll' || p.action === 'bonk') return;
  if (tryLedge(p)) return;
  const w = p.wall;
  if (w && w.last === p.now - 1 && p.now - w.began <= 14 && p.wallNormal === null && p.stickAlong(w.nx, w.nz) < -0.4) {
    const s = Math.hypot(w.vx, w.vz), into = -(w.vx * w.nx + w.vz * w.nz);
    if (s < T.RAGDOLL_SPEED && into > 0) { p.vel.x -= w.nx * into * 0.8; p.vel.z -= w.nz * into * 0.8; }
  }
}

/** An ordinary flight. Letting go of jump early cuts the rise down to `cut`. */
function fly(p: Player, cut: number, control = 1): void {
  airSteer(p, control);
  if (!p.input.jump && p.vel.y > cut) p.vel.y = Math.max(cut, p.vel.y * 0.5);
  p.airMove(T.GRAVITY);
  reachOut(p);
}
const flight = (cut: number): ActionDef => ({ kicks: true, decide: airCancels, move: p => fly(p, cut) });

const landOnBelly = (p: Player): void => { p.alignBody(p.backwards && p.speed > 8); p.setAction('bellySlide'); };

export const AIR: Record<AirAction, ActionDef> = {
  jump: flight(14),
  doubleJump: flight(14),
  // actionArg 1: off a slope, too slow to argue with it.
  steepJump: { ...flight(14), move(p) { fly(p, 14, p.actionArg === 1 ? T.STEEP_CONTROL : 1); } },
  // The big ones keep their height, but not their absurd height.
  tripleJump: flight(90),
  backflip: flight(90),
  sideflip: flight(90),
  // actionArg: how many times running it was not a wall facing the one before. From 1 up the feet find less and less to push off.
  wallKick: flight(90),
  rollout: flight(90),
  // actionArg 1: bum on fire. 2: fired or spat out. 3: popped out of a corner. 4: trampoline.
  freefall: {
    ...flight(Infinity),
    decide(p) {
      // Whoever was hammering buttons to get out of the corner, or of the gulper, is still hammering.
      if (p.actionTicks >= STILL_HAMMERING[p.actionArg]!) return airCancels(p);
      p.use('jump'); p.use('crouch'); p.use('attack');
      return false;
    },
  },

  longJump: {
    kicks: true,
    decide(p) {
      if (tposeCombo(p) || falseGround(p) || wallKick(p)) return true;
      if (p.pressed('attack')) { dive(p); return true; }
      // Crouch is held all the time in a blj: only a new press is a pound, and not when it can only be meant for the landing.
      if (p.pressed('crouch', 0) && p.actionTicks > 4 && !landingSoon(p)) { groundPound(p); return true; }
      return false;
    },
    move(p) {
      airSteer(p, 0.85);
      if (p.backwards) { p.vel.x *= T.BLJ_DRAG; p.vel.z *= T.BLJ_DRAG; }
      p.airMove(T.LONG_GRAVITY);
      reachOut(p);
    },
  },

  // actionArg 1: hit it too fast. A few ticks flat against the wall; then the edge of its roof, if it is near enough for that speed (ledgeMagnet), or limp.
  wallSlide: {
    decide(p) {
      if (tposeCombo(p) || falseGround(p) || wallKick(p)) return true;
      const w = p.wall!;
      if (p.actionArg === 1) {
        if (p.actionTicks <= p.lenient(T.FIRSTIE_WINDOW)) return false;
        p.vel.x = w.vx; p.vel.z = w.vz;
        if (!tryLedge(p)) p.bonk(w.nx, w.nz);
        return true;
      }
      if (p.pressed('crouch') || (p.actionTicks > 3 && p.stickAlong(w.nx, w.nz) > 0.5)) {
        p.use('crouch');
        p.vel.x = w.nx * 8; p.vel.z = w.nz * 8;
        p.setAction('freefall');
        return true;
      }
      if (p.pressed('attack')) { p.yaw = yawOf(w.nx, w.nz); dive(p); return true; }
      return false;
    },
    move(p) {
      const w = p.wall!;
      if (p.actionArg === 1) { w.last = p.now; p.wallNormal = { x: w.nx, y: 0, z: w.nz }; return; }
      p.vel.x = -w.nx * 6; p.vel.z = -w.nz * 6;
      if (p.stickAlong(w.nx, w.nz) < 0) { p.vel.x = Math.sin(p.stickYaw) * 8 * p.stick - w.nx * 4; p.vel.z = Math.cos(p.stickYaw) * 8 * p.stick - w.nz * 4; }
      p.vel.y = Math.max(p.vel.y, -13 - p.haste);
      p.airMove(2, 13);
      if (p.action !== 'wallSlide') return;
      if (p.wallNormal === null) { p.setAction('freefall'); reachOut(p); return; }
      p.yaw = yawOf(-w.nx, -w.nz);
      tryLedge(p);
    },
  },

  dive: {
    bonks: true,
    decide(p) {
      if (tposeCombo(p) || falseGround(p)) return true;
      if (!p.pressed('crouch')) return false;
      if (p.actionTicks <= T.LATE_CROUCH && p.speed <= T.AIR_FAST && p.heightAboveFloor < T.LOW) slideKick(p); else groundPound(p);
      return true;
    },
    move(p) {
      airSteer(p, 0.5);
      // Hands close on whatever this tick would run into. After it there is only a crate-shaped bruise.
      if (p.host.hands.grab(p.speed)) p.setAction('freefall');
      p.airMove(T.GRAVITY);
    },
    land: landOnBelly,
  },

  // Starts with a hop; actionArg 1 once it is sliding on the ground.
  slideKick: {
    bonks: true,
    decide(p) {
      if (!p.grounded) return tposeCombo(p) || falseGround(p);
      if (p.pressed('jump')) { rollout(p); return true; }
      if (p.slipping) { p.setAction('slide'); return true; }
      if (p.speed > 8) return false;
      p.alignBody(p.backwards);
      p.setAction(p.input.crouch ? 'crouch' : 'getUp');
      return true;
    },
    move(p) {
      if (p.grounded) { slideAlong(p, 0.7, 0.03, 1, false); p.groundMove(); }
      else { airSteer(p, 0.4); p.airMove(T.GRAVITY); }
    },
    land(p) { p.alignBody(false); p.setAction('slideKick', 1); },
  },

  jumpKick: {
    kicks: true,
    decide(p) {
      if (airCancels(p)) return true;
      if (p.actionTicks < 14) return false;
      p.setAction('freefall');
      return true;
    },
    move(p) { airSteer(p); p.airMove(T.GRAVITY); reachOut(p); },
  },

  groundPound: {
    decide(p) {
      if (tposeCombo(p) || falseGround(p)) return true;
      if (p.pressed('attack')) { dive(p); return true; }
      return false;
    },
    move(p) {
      if (p.actionTicks < SPIN_TICKS) p.airMove(p.vel.y > 0 ? 1.4 : 0);
      else {
        if (p.actionTicks === SPIN_TICKS) p.vel.y = -50;
        p.airMove(T.GRAVITY, 260);
      }
      if (p.action === 'groundPound' && p.actionTicks < SPIN_TICKS + 5) tryLedge(p);
    },
    land(p, impact) {
      p.setForward(0);
      p.emit({ type: 'pound', impact });
      p.setAction('poundLand');
    },
  },

  // actionArg 1: backwards.
  surf: {
    decide(p) {
      if (tposeCombo(p) || falseGround(p)) return true;
      if (p.pressed('jump')) {
        if (steepJump(p)) return true;
        const rising = Math.max(0, p.vel.y);
        p.alignBody(p.backwards);
        if (p.input.crouch) longJump(p); else p.launch('steepJump', T.JUMP_UP, 0);
        p.vel.y += rising;
        return true;
      }
      if (p.pressed('attack')) { dive(p); return true; }
      return false;
    },
    move(p) {
      const n = p.floorNormal, v = p.vel;
      if (p.stick > 0) {
        // The stick, laid flat on the ramp. It turns the velocity and never changes its size: height is the only fuel.
        let x = Math.sin(p.stickYaw), z = Math.cos(p.stickYaw);
        const k = x * n.x + z * n.z, y = -k * n.y;
        x -= k * n.x; z -= k * n.z;
        const l = Math.hypot(x, y, z), before = Math.hypot(v.x, v.y, v.z), push = ((T.SURF_STEER + before * T.SURF_STEER_FAST) * p.stick) / Math.max(0.01, l);
        v.x += x * push; v.y += y * push; v.z += z * push;
        const after = Math.hypot(v.x, v.y, v.z);
        if (before > T.RUN && after > 0) { v.x *= before / after; v.y *= before / after; v.z *= before / after; }
      }
      if (p.actionTicks <= 1) p.alongSlope(n);
      v.y -= T.GRAVITY;
      const into = v.x * n.x + v.y * n.y + v.z * n.z;
      if (into < 0) { v.x -= n.x * into; v.y -= n.y * into; v.z -= n.z * into; }
      if (p.speed > 4) p.yaw += clamp(turnTo(p.yaw, p.actionArg === 1 ? yawOf(-v.x, -v.z) : yawOf(v.x, v.z)), -16 * DEG, 16 * DEG);
      p.surfMove();
    },
  },
};
