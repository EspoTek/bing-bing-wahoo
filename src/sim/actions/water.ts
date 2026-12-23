/** Swimming. Also swimming where there is no water, because `swimming` is only cleared by touching ground. */
import type { Action } from '../../contracts.ts';
import { approach, DEG } from '../../math.ts';
import type { Player } from '../player.ts';
import { moveBody } from '../steps.ts';
import * as T from '../tuning.ts';
import { tposeCombo } from './air.ts';
import type { ActionDef } from './index.ts';

/** Floating, the feet are this far under the surface. */
const FLOAT = 80;
/** Coming up faster than this, the surface does not stop anyone. */
const BREACH = 20;
const CRUISE = 20;

/** Height of the surface of the water the feet are in. */
const surfaceAt = (p: Player): number | null => p.host.world.waterAt(p.pos.x, p.pos.y, p.pos.z)?.surfaceY ?? null;

function decide(p: Player): boolean {
  if (tposeCombo(p)) { p.swimming = false; return true; }
  const surface = surfaceAt(p), wet = surface !== null && p.pos.y < surface - FLOAT + 1;
  if (p.pressed('jump')) {
    if (wet && p.pos.y > surface - FLOAT - 14 && p.vel.y < BREACH) {
      // From the surface it is an ordinary jump, and an ordinary jump is not swimming.
      p.swimming = false;
      p.emit({ type: 'splash', speed: p.speed, pos: { x: p.pos.x, y: surface, z: p.pos.z }, entering: false });
      p.launch('jump', T.JUMP_UP + 6, 0);
      return true;
    }
    p.use('jump');
    p.vel.y = Math.max(p.vel.y, wet ? 16 : 12);
    p.setForward(p.forwardVel < 26 ? Math.min(26, p.forwardVel + 7) : p.forwardVel);
    p.setAction('swim', 1);
    return true;
  }
  if (p.pressed('attack') && (p.action !== 'swimDash' || p.actionTicks > 12)) {
    p.use('attack');
    if (p.stick > 0) p.yaw = p.stickYaw;
    p.setForward(Math.max(44, p.forwardVel + 4));
    p.vel.y = p.input.jump ? (wet ? 36 : 22) : p.input.crouch ? -34 : p.vel.y * 0.3;
    p.setAction('swimDash');
    return true;
  }
  if (p.action === 'swimDash' && p.actionTicks < 18) return false;
  const want = p.stick > 0 || p.input.jump || p.input.crouch ? 'swim' : 'swimIdle';
  if (p.action === want || (want === 'swimIdle' && p.actionTicks < 12)) return false;
  p.setAction(want);
  return true;
}

function move(p: Player): void {
  const surface = surfaceAt(p), wet = surface !== null && p.pos.y < surface - FLOAT + 1, dashing = p.action === 'swimDash';
  if (p.stick > 0) p.turnToStick((p.forwardVel < 24 ? 13 : 7) * DEG);
  const f = p.forwardVel, top = CRUISE * p.stick;
  p.setForward(f < top ? Math.min(top, f + 1.3) : Math.max(top, f - (dashing ? 0.6 : 0.5) - f * (f > 60 ? 0.008 : 0.02)));
  const want = p.input.jump ? (wet ? 13 : 8) : p.input.crouch ? -14 - p.haste : wet ? 0.6 : -1.8 - p.haste;
  p.vel.y = approach(p.vel.y, want, 1.5);

  const before = p.vel.y, splash = (y: number, entering: boolean): void =>
    p.emit({ type: 'splash', speed: Math.hypot(p.speed, before), pos: { x: p.pos.x, y, z: p.pos.z }, entering });
  const out = moveBody(p.host.world, p.pos, p.vel.x, before, p.vel.z, false, () => true);
  p.take(out);
  if (out.ceiling) p.vel.y = Math.min(0, p.vel.y);
  const now = surfaceAt(p);
  if (out.landed && (now === null || now - p.floorY < FLOAT + 30)) { p.land(-before); return; }
  if (wet && p.pos.y > surface - FLOAT) {
    if (before > BREACH) splash(surface, false);
    else { p.pos.y = surface - FLOAT; p.vel.y = Math.min(0, p.vel.y); }
  } else if (!wet && now !== null && p.pos.y < now - FLOAT) splash(now, true);
  if (now === null || p.pos.y > now - FLOAT + 30) p.glitch('airSwim', 1 + Math.max(0, p.heightAboveFloor) / 1000);
}

// swim, actionArg 1: a stroke. swimDash: the fast one, up with jump held, down with crouch.
export const WATER: Record<Extract<Action, 'swimIdle' | 'swim' | 'swimDash'>, ActionDef> = {
  swimIdle: { decide, move },
  swim: { decide, move },
  swimDash: { decide, move },
};
