/** What the three camera files share. Metres, wrapped into the level like FrameView.playerPos, unless it says otherwise. */
import { PU, TICK, UNIT, type FrameView, type Vec3 } from '../contracts.ts';
import { lerp, scatter } from '../math.ts';

/** Sim speed (units per tick) to metres per second. */
export const PER_SECOND = UNIT / TICK;

/** Share of the way to go in dt at `rate` per second. */
export const toward = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** Repeatable noise in -1..1. */
export const noise = (n: number): number => scatter(n) * 2 - 1;

export function dot(a: Vec3, b: Vec3): number { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function distance(a: Vec3, b: Vec3): number { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
export function mix(a: Vec3, b: Vec3, t: number): Vec3 { return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) }; }

export interface Basis { yaw: number; pitch: number; dir: Vec3; right: Vec3; up: Vec3 }

/** View axes for a yaw and a downward pitch. */
export function basis(yaw: number, pitch: number): Basis {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return { yaw, pitch, dir: { x: sy * cp, y: -sp, z: cy * cp }, right: { x: -cy, y: 0, z: sy }, up: { x: sy * sp, y: cp, z: cy * sp } };
}

/** `length` back from `from`, against the direction of view. */
export function behind(from: Vec3, v: Basis, length: number): Vec3 {
  return { x: from.x - v.dir.x * length, y: from.y - v.dir.y * length, z: from.z - v.dir.z * length };
}

/** Wrapped metres to the sim's true coordinates, `above` metres higher. */
export function truePoint(frame: FrameView, p: Vec3, above = 0): Vec3 {
  return { x: p.x / UNIT + frame.universe.x * PU, y: (p.y + above) / UNIT, z: p.z / UNIT + frame.universe.z * PU };
}

/** Free metres on a straight line, or null when all of it is free. */
export function hitOrNull(frame: FrameView, from: Vec3, to: Vec3): number | null {
  const hit = frame.sim.raycast(truePoint(frame, from), truePoint(frame, to));
  return hit === null ? null : hit * UNIT;
}
