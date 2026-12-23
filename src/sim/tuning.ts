/** Every number that shapes how the game feels. Speeds are units per tick, 30 ticks per second. */
import type { SurfaceId } from '../contracts.ts';

// ---- running
export const RUN = 32;
/** Speed the first step already has. */
export const RUN_START = 11;
export const CARRY_RUN = 26;

// ---- jumping
export const GRAVITY = 4;
export const TERMINAL = 75;
export const JUMP_UP = 42;
export const DOUBLE_UP = 52;
export const TRIPLE_UP = 69;
export const FLIP_UP = 62;
export const KICK_UP = 62;
export const KICK_AGAIN_UP = 52;
/** A kick off a wall that does not face the one kicked last is worth half of KICK_AGAIN_UP, the next one a quarter: one wall is not a ladder. */
export const KICK_SAME_WALL = 0.5;
/** Unless it comes in faster than this. */
export const KICK_SAME_FREE = 60;
export const LONG_UP = 30;
export const LONG_GRAVITY = 2.5;
export const LONG_CAP = 48;
export const LONG_GAIN = 1.5;
/** Horizontal speed becomes height at this rate, straight up to SPEED_KNEE and like a square root after it. Never capped. */
const HEIGHT_PER_SPEED = 0.25;
const SPEED_KNEE = 400;
export const speedToHeight = (speed: number): number =>
  HEIGHT_PER_SPEED * (speed <= SPEED_KNEE ? speed : SPEED_KNEE + 2 * Math.sqrt(SPEED_KNEE) * (Math.sqrt(speed) - Math.sqrt(SPEED_KNEE)));
/** Above this the sky gets thick on the way up, so that nobody is gone for minutes. */
export const THICK_SKY = 30000;
export const THICK_SKY_DRAG = 0.95;
/** Above this gravity is stronger on the way down, or somebody hammering buttons hangs up there for minutes. */
export const HIGH_UP = 10000;

// ---- input leniency, in ticks
export const JUMP_BUFFER = 4;
export const PRESS_BUFFER = 3;
export const COYOTE = 4;
/** Crouch (or attack and then crouch) this soon after leaving the ground was meant to come first: a long jump, a backflip, a slide kick. */
export const LATE_CROUCH = 3;
/** This low, or down within PRESS_BUFFER ticks, a press of crouch can be meant for the landing. */
export const LOW = 110;
/** A jump this soon after landing is the next one of the chain. */
export const CHAIN_WINDOW = 8;

// ---- jumping on something too steep to stand on
/** Slower than this, such a jump has no uphill part. Faster, nobody dares to say anything. */
export const STEEP_FREE = 60;
/** It goes off downhill at least this fast, and the stick can hardly argue. */
export const STEEP_PUSH = 12;
export const STEEP_CONTROL = 0.25;

// ---- air
export const AIR_ACCEL = 1.9;
/** Below this the air behaves; above it, it behaves like Source. */
export const AIR_FAST = 48;
/** cos of the angle to the direction of travel inside which holding the stick gains nothing (44 degrees). */
export const STRAFE_COS = 0.72;
export const STRAFE_BACK_COS = -0.17;

// ---- diving
export const DIVE_GAIN = 15;
export const DIVE_CAP = 48;

// ---- glitches
/** What a backwards long jump keeps per tick in the air. A whole flight of it, times LONG_GAIN, is a little over 1. */
export const BLJ_DRAG = 0.986;
/** Fall speed a ground pound is worth when it is cancelled at once; later on it is worth the speed it has. Half is stored, doubled when paid. */
export const POUND_LEAST = 44;
/** The share of a ground pound's impact that a trampoline gives back. A pound starts at 50, so from 0.97 up pound after pound would go higher for ever, without a glitch. */
export const POUND_BOUNCE = 0.9;
export const FIRSTIE_WINDOW = 5;
export const FIRSTIE_GAIN = 1.2;
export const BHOP_WINDOW = 3;
/** Above RAGDOLL_SPEED hands close on ledges as far ahead as the body goes in so many ticks, and as far up as it would in so many. */
export const MAGNET_AHEAD = 3;
export const MAGNET_UP = 6;
/** For so long after catching a ledge a jump has all the speed back that came with it: an honest one, and one from absurdly far away, which takes some getting used to. */
export const LEDGE_LEAP = 12;
export const MAGNET_LEAP = 20;
/** A dive or a slide kick this soon after landing has all the speed that landed. Longer than for jumps: it takes letting go, looking and another finger. */
export const FLIP_WINDOW = 8;
/** Head-on into a wall above this, and the body gives up. */
export const RAGDOLL_SPEED = 60;
export const RAGDOLL_WINDOW = 5;
export const PAUSE_WINDOW = 15;
/** This many full jumps out of the pause menu in one flight; every further one goes half as high as the one before. */
export const PAUSE_JUMPS = 4;
/** A crate under its carrier's feet lifts for this long, trembles for the last part of it, and then sinks until it has stood on something. */
export const LIFT_TICKS = 300;
export const LIFT_TREMBLE = 60;
export const COMBO_WINDOW = 5;
export const CORNER_TICKS = 40;
export const SLOPE_INVERT_GAIN = 1.02;
/** Being held: the speed somebody came with grows by this much a tick, but only for so long. */
export const HOLD_GAIN = 1.03;
export const HOLD_TICKS = 110;
/** And with every press of a button by this much, plus this for every press before it. The first one costs nothing: it may be what fires the cannon. */
export const HOLD_PRESS_GAIN = 1.05;
export const HOLD_PRESS = 3;
/** Speeds beyond this do not fit. */
export const OVERFLOW = 2 ** 15;
/** After every star has been collected, windows are this many times longer. */
export const UNHINGED_WINDOWS = 3;

// ---- floors
/** Normal.y below which a floor cannot be stood on. */
export const SLIP_NY: Record<SurfaceId, number> = {
  default: 0.73, notSlippery: 0.5, slippery: 0.94, verySlippery: 0.985, ice: 0.94, surf: 2, bounce: 0.5, sticky: 0.3, conveyor: 0.6, lava: 0.5, void: 0.5,
};
/** How much of the usual ground friction a surface has. */
export const GRIP: Record<SurfaceId, number> = {
  default: 1, notSlippery: 1.3, slippery: 0.5, verySlippery: 0.2, ice: 0.12, surf: 0, bounce: 1, sticky: 1.6, conveyor: 1, lava: 1, void: 1,
};
/** Steeper than 50 degrees at speed: surfed, not landed on. */
export const SURF_NY = 0.643;
export const SURF_SPEED = 45;
export const SURF_EXIT_GAIN = 1.1;
/** How hard the stick turns someone who is surfing. Gravity pulls down a 60 degree ramp at 3.5. */
export const SURF_STEER = 9;
/** And how much harder per unit of speed, so that fast is still steerable. */
export const SURF_STEER_FAST = 0.015;
