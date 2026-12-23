/** Grabbing ledges, hanging from them and getting up. */
import type { Action } from '../../contracts.ts';
import { yawOf } from '../../math.ts';
import type { RayHit, Surface } from '../collision.ts';
import type { Player } from '../player.ts';
import { HEIGHT, RADIUS, REACH } from '../steps.ts';
import * as T from '../tuning.ts';
import type { ActionDef } from './index.ts';

/** Feet hang this far below the ledge. */
const HANG = 155;
/** Whoever was moved further than this by catching hold of something did not do it with their arms. */
const MAGNET = 130;
/** An honest arm, from the middle of the body, and the height above the feet at which it feels for a wall. */
const ARM = RADIUS + 16, CHEST = 62;

/** Something to hold on to: a point on the wall just under the edge, the way out from it, and the floor on top. */
interface Grip { x: number; z: number; nx: number; nz: number; top: Surface }

/**
 * The highest edge on top of a wall that was hit coming from (dx, dz), if there is one between two heights, with room to stand on it. `inset`: how far in to
 * look for it.
 */
function gripOn(p: Player, hit: RayHit, dx: number, dz: number, low: number, high: number, inset: number): Grip | null {
  const { world } = p.host, flat = Math.hypot(hit.nx, hit.nz), nx = hit.nx / flat, nz = hit.nz / flat, x = hit.x - nx * inset, z = hit.z - nz * inset;
  if (nx * dx + nz * dz > -0.5) return null;
  for (let top = world.floorBelow(x, high, z); top && top.y >= low; top = world.floorBelow(x, top.y - 1, z)) {
    if (top.ny < 0.7 || top.surface === 'lava' || top.surface === 'void') continue;
    const over = top.y + 40, roof = world.ceilingAbove(x, top.y + 1, z);
    if (roof && roof.y < top.y + HEIGHT) continue;
    // A wall that goes on above it means a floor indoors; and it may be the top of something that is inside of something else.
    if (world.ray(hit.x + nx * RADIUS, over, hit.z + nz * RADIUS, x, over, z, { walls: true, frontOnly: true }) || world.inside(x, over, z)) continue;
    return { x: hit.x, z: hit.z, nx, nz, top };
  }
  return null;
}

/**
 * Is there a ledge in front? "In front" is where the body is about to be, and nobody checked that against the length of an arm: at speed 1000 the
 * hands close on a roof thirty metres away and sixty metres up (ledgeMagnet). It has to be on a wall that they would otherwise hit: whoever flies over
 * it, or low enough on to it to land, is left alone. So is whoever holds crouch. A ground pound, which is the brake, only gets what is at hand.
 */
function findGrip(p: Player, s: number): Grip | null {
  const pounding = p.action === 'groundPound';
  if (p.heldId !== null || p.ledgeRest > p.now || p.vel.y > 12 || (p.input.crouch && !pounding)) return null;
  let dx: number, dz: number;
  if (p.stick > 0.3) { dx = Math.sin(p.stickYaw); dz = Math.cos(p.stickYaw); }
  else if (p.wallNormal && s <= T.RAGDOLL_SPEED) { dx = -p.wallNormal.x; dz = -p.wallNormal.z; }
  else return null;
  const { world } = p.host, { x, y, z } = p.pos;
  const look = (reach: number, at: number, drop: number): RayHit | null => world.ray(x, at, z, x + dx * reach, at + drop, z + dz * reach, { walls: true, frontOnly: true });
  if (s <= T.RAGDOLL_SPEED || pounding) {
    const hit = look(ARM, y + CHEST, 0);
    return hit && gripOn(p, hit, dx, dz, y + 65, y + 172 + Math.max(0, -p.vel.y) * 0.5, 22);
  }
  if (p.vel.x * dx + p.vel.z * dz < 0.5 * s) return null;
  // Down as far as they will have come down by then, or to the floor.
  const reach = ARM + s * T.MAGNET_AHEAD, hit = look(reach, y + CHEST, Math.max(Math.min(0, p.vel.y) * T.MAGNET_AHEAD, Math.min(0, p.floorY - y)));
  const grip = hit && gripOn(p, hit, dx, dz, hit.y - CHEST + REACH, hit.y - CHEST + 172 + s * T.MAGNET_UP, 60);
  if (!grip) return null;
  // Walls lean, and roofs hang over and slope. The edge itself is somewhere else than the wall under it.
  const rim = look(reach, grip.top.y - 10, 0);
  return rim ? gripOn(p, rim, dx, dz, grip.top.y - 60, grip.top.y + 60, 22) : grip;
}

/** Catch hold of a ledge, if there is one. */
export function tryLedge(p: Player): boolean {
  const s = p.parked ? Math.hypot(p.parked.x, p.parked.z) : p.speed, grip = findGrip(p, s);
  if (!grip) return false;
  const { x, y, z } = p.pos, { nx, nz, top } = grip;
  if (p.action === 'groundPound') { p.poundStored += T.POUND_LEAST / 2; p.glitch('poundStorage', p.poundStored / T.POUND_LEAST); }
  p.unpark();
  p.pos.x = grip.x + nx * RADIUS; p.pos.z = grip.z + nz * RADIUS;
  const under = p.host.world.floorBelow(p.pos.x, top.y - 60, p.pos.z);
  p.pos.y = Math.max(top.y - HANG, under ? under.y : -Infinity);
  const pulled = Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z), magnet = pulled > MAGNET;
  if (magnet) p.glitch('ledgeMagnet', pulled / 150);
  p.ledge = { x: grip.x - nx * 40, y: top.y, z: grip.z - nz * 40, nx, nz, body: top.body, speed: s, magnet };
  p.yaw = yawOf(-nx, -nz);
  p.setForward(0);
  p.vel.y = 0;
  p.wallNormal = { x: nx, y: 0, z: nz };
  p.forgetKicks();
  p.setAction('ledgeHang');
  p.emit({ type: 'ledge' });
  return true;
}

function follow(p: Player): void {
  const l = p.ledge!, b = l.body;
  if (!b) return;
  const dx = b.x - b.prevX, dy = b.y - b.prevY, dz = b.z - b.prevZ;
  l.x += dx; l.y += dy; l.z += dz;
  p.pos.x += dx; p.pos.y += dy; p.pos.z += dz;
}

function letGo(p: Player): void {
  const l = p.ledge!;
  p.vel.x = l.nx * 6; p.vel.z = l.nz * 6;
  p.ledge = null;
  p.ledgeRest = p.now + 12;
  p.setAction('freefall');
}

export const LEDGE: Record<Extract<Action, 'ledgeHang' | 'ledgeClimb'>, ActionDef> = {
  ledgeHang: {
    decide(p) {
      const l = p.ledge!;
      if (p.pressed('jump')) {
        if (l.speed > 40 && p.actionTicks <= p.lenient(l.magnet ? T.MAGNET_LEAP : T.LEDGE_LEAP)) {
          // Never really stopped.
          p.pos.x = l.x; p.pos.y = l.y; p.pos.z = l.z;
          p.ledge = null;
          if (p.stick > 0.3 && p.stickAlong(l.nx, l.nz) < 0.3) p.yaw = p.stickYaw;
          p.setForward(l.speed);
          p.launch('jump', T.JUMP_UP, 0);
          return true;
        }
        p.use('jump');
        p.setAction('ledgeClimb', 1);
        return true;
      }
      if (p.pressed('crouch') || (p.actionTicks > 3 && p.stickAlong(l.nx, l.nz) > 0.5)) { p.use('crouch'); letGo(p); return true; }
      // Leaning on the stick climbs up. But not while there is speed to be had: nobody lets go of the stick to find that out.
      if (p.pressed('attack') || (p.actionTicks > (l.magnet ? T.MAGNET_LEAP : 6) && p.stickAlong(l.nx, l.nz) < -0.5)) { p.use('attack'); p.setAction('ledgeClimb'); return true; }
      return false;
    },
    move: follow,
  },
  // actionArg 1: hurried.
  ledgeClimb: {
    decide(p) {
      if (p.actionTicks < (p.actionArg === 1 ? 6 : 11)) return false;
      const l = p.ledge!;
      p.pos.x = l.x; p.pos.y = l.y; p.pos.z = l.z;
      p.ledge = null;
      p.grounded = true;
      p.floor = p.floorAt();
      p.setAction('idle');
      return true;
    },
    move(p) {
      follow(p);
      const l = p.ledge!, left = Math.max(1, (p.actionArg === 1 ? 6 : 11) - p.actionTicks);
      // Up first, then in.
      p.pos.y += (l.y - p.pos.y) / Math.max(1, left - 2);
      if (left <= 4) { p.pos.x += (l.x - p.pos.x) / left; p.pos.z += (l.z - p.pos.z) / left; }
    },
  },
};
