/** Small helpers shared by the whole kit. Nothing here allocates per call unless it says so. */
import { Quaternion, Vector3 } from 'three';
import { DEG } from '../../math.ts';

/**
 * CHARACTER SPACE: metres, feet at the origin, facing +Z, Y up. So +X is the character's own LEFT.
 * Every bone is axis-aligned in the bind pose, and the bind pose is a T-pose: an unposed character T-poses.
 */
export type V3 = readonly [number, number, number];

/** Presentation-only randomness. */
export const chance = (p: number): boolean => Math.random() < p;
export const between = (a: number, b: number): number => a + (b - a) * Math.random();
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

const HX = new Quaternion(), HY = new Quaternion(), HZ = new Quaternion();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/**
 * Degrees. pitch + nods forward, yaw + turns to the character's own left (+X), roll + tips the head towards the own right shoulder.
 * Yaw is outermost, then pitch, then roll.
 */
export function setEuler(q: Quaternion, pitch: number, yaw: number, roll: number): Quaternion {
  HX.setFromAxisAngle(X, pitch * DEG);
  HY.setFromAxisAngle(Y, yaw * DEG);
  HZ.setFromAxisAngle(Z, roll * DEG);
  return q.copy(HY).multiply(HX).multiply(HZ);
}

/** Rotation vector (axis * angle) of the shortest way round. */
export function toRotvec(q: Quaternion, out: Vector3): Vector3 {
  const sign = q.w < 0 ? -1 : 1;
  const s = Math.hypot(q.x, q.y, q.z);
  if (s < 1e-9) return out.set(0, 0, 0);
  const angle = 2 * Math.atan2(s, q.w * sign);
  return out.set(q.x, q.y, q.z).multiplyScalar((sign * angle) / s);
}

export function fromRotvec(v: Vector3, out: Quaternion): Quaternion {
  const angle = v.length();
  if (angle < 1e-9) return out.identity();
  const s = Math.sin(angle / 2) / angle;
  return out.set(v.x * s, v.y * s, v.z * s, Math.cos(angle / 2));
}
