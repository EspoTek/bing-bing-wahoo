/** Where an entity is between two ticks, in the copy of the level that is being drawn. */
import { TICK, UNIT, wrapPU, type EntityView, type FrameView, type Vec3 } from '../contracts.ts';
import { turnTo } from '../math.ts';
import type { Whereabouts } from './person.ts';

export const nowhere = (): Whereabouts => ({ x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, floorY: 0, scale: 1 });

export function locate(e: EntityView, alpha: number, out: Whereabouts): Whereabouts {
  // The short way round, for those who cross the edge of the universe.
  const dx = wrapPU(e.pos.x - e.prevPos.x), dy = e.pos.y - e.prevPos.y, dz = wrapPU(e.pos.z - e.prevPos.z), m = UNIT / TICK;
  out.x = wrapPU(e.pos.x - dx * (1 - alpha)) * UNIT; out.y = (e.pos.y - dy * (1 - alpha)) * UNIT; out.z = wrapPU(e.pos.z - dz * (1 - alpha)) * UNIT;
  out.vx = dx * m; out.vy = dy * m; out.vz = dz * m;
  out.yaw = e.prevYaw + turnTo(e.prevYaw, e.yaw) * alpha;
  out.scale = e.scale;
  return out;
}

const from: Vec3 = { x: 0, y: 0, z: 0 }, to: Vec3 = { x: 0, y: 0, z: 0 };
/** Height of the ground under somebody in the air, metres; 40 m below them if there is none that near. */
export function groundUnder(e: EntityView, frame: FrameView): number {
  Object.assign(from, e.pos); Object.assign(to, e.pos);
  from.y += 60; to.y -= 4000;
  const hit = frame.sim.raycast(from, to);
  return (hit === null ? to.y : from.y - hit) * UNIT;
}
