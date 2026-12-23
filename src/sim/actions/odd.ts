/** Not quite moving: hurt, limp, held, stuck in the wrong pose, falling out of the sky, celebrating. */
import type { Action } from '../../contracts.ts';
import { clamp, DEG, turnTo } from '../../math.ts';
import type { Player } from '../player.ts';
import * as T from '../tuning.ts';
import { airSteer, falseGround } from './air.ts';
import { dive, groundJump } from './ground.ts';
import type { ActionDef } from './index.ts';
import { LEDGE } from './ledge.ts';

type OddAction = Extract<Action, 'ledgeHang' | 'ledgeClimb' | 'bonk' | 'ragdoll' | 'tpose' | 'swallowed' | 'grabbed' | 'respawn' | 'starDance'>;

/** While held, the speed someone had goes on growing, and struggling makes it worse. */
const held: ActionDef = {
  decide(p) {
    const h = p.hold!;
    if (++h.ticks <= T.HOLD_TICKS) h.speed *= T.HOLD_GAIN;
    const { jumpPressed, crouchPressed, attackPressed } = p.input;
    for (const down of [jumpPressed, crouchPressed, attackPressed]) if (down) h.speed = h.speed * T.HOLD_PRESS_GAIN + T.HOLD_PRESS * h.presses++;
    h.speed = Math.min(h.speed, T.OVERFLOW);
    if (h.speed > 60) p.glitch('npcStorage', h.speed / 100);
    return false;
  },
  move() { /* whoever holds the player moves them */ },
};

/** Out of the ragdoll, on a bounce, with everything it had. */
function ragdollCancel(p: Player): boolean {
  if (!p.pressed('jump', T.RAGDOLL_WINDOW) || p.sinceBounce > p.lenient(T.RAGDOLL_WINDOW)) return false;
  if (p.stick > 0) p.yaw = p.stickYaw;
  p.setForward(p.ragdollSpeed);
  p.launch('jump', T.JUMP_UP, 0);
  p.glitch('ragdollCancel', p.speed / 60);
  return true;
}

/** Hurt, and going nowhere for two seconds, whatever the reason: up. */
function comeRound(p: Player): boolean {
  if (p.actionTicks < 60 || p.stayed < 60) return false;
  p.setForward(0);
  p.vel.y = 0;
  p.grounded = true;
  p.setAction('getUp', 1);
  return true;
}

export const ODD: Record<OddAction, ActionDef> = {
  ...LEDGE,

  bonk: {
    decide: p => falseGround(p) || comeRound(p),
    move(p) { p.airMove(T.GRAVITY); },
    land(p) { p.alignBody(true); p.setForward(p.forwardVel * 0.5); p.setAction('getUp', 1); },
  },

  ragdoll: {
    decide(p) { return p.noclip === 0 && (ragdollCancel(p) || falseGround(p) || comeRound(p)); },
    move(p) {
      if (p.noclip > 0) { p.ghostMove(); return; }
      const vx = p.vel.x, vz = p.vel.z;
      p.yaw += 0.09 * Math.min(3, p.speed / 20);
      p.airMove(3);
      // Bounce off walls instead of sliding along them.
      const n = p.wallNormal;
      if (p.action === 'ragdoll' && n) {
        const into = vx * n.x + vz * n.z;
        if (into < -5) { p.vel.x = (vx - 2 * into * n.x) * 0.6; p.vel.z = (vz - 2 * into * n.z) * 0.6; p.sinceBounce = 0; }
      }
    },
    land(p, impact) {
      p.sinceBounce = 0;
      p.vel.x *= 0.8; p.vel.z *= 0.8;
      if (impact < 12 && p.speed < 12) { p.alignBody(p.backwards); p.setAction('getUp', 1); return; }
      p.vel.y = Math.max(9, Math.min(70, impact * 0.55));
      p.grounded = false;
    },
  },

  tpose: {
    decide(p) {
      if (p.actionTicks <= 5) { p.use('jump'); p.use('crouch'); p.use('attack'); return false; }
      if (falseGround(p)) return true;
      if (p.pressed('attack')) { dive(p); return true; }
      if (!p.pressed('jump') && !p.pressed('crouch')) return false;
      p.use('jump'); p.use('crouch');
      p.setAction('freefall');
      return true;
    },
    move(p) {
      if (p.stick > 0) {
        const goal = p.backwards ? p.stickYaw + Math.PI : p.stickYaw, turn = clamp(turnTo(p.yaw, goal), -1.6 * DEG, 1.6 * DEG), f = p.forwardVel;
        p.yaw += turn;
        p.setForward(f);
      }
      p.glitch('tposeGlide', 1 + p.speed / 100);
      p.airMove(T.GRAVITY / 8, 22);
      if (p.action === 'tpose' && p.wallNormal) p.setAction('freefall');
    },
  },

  swallowed: held,
  grabbed: held,

  // Limp, out of the sky. actionArg 1: after the first bounce.
  respawn: {
    decide: () => false,
    move(p) { airSteer(p, 0.4); p.yaw += 0.03; p.airMove(3); },
    land(p, impact) {
      if (p.actionArg === 0 && impact > 30) {
        p.setAction('respawn', 1);
        p.vel.y = 20;
        p.grounded = false;
        return;
      }
      p.alignBody(false);
      p.setAction('getUp', 2);
    },
  },

  starDance: {
    decide(p) {
      if (p.slipping) { p.setAction('slide'); return true; }
      if (p.pressed('jump')) { groundJump(p); return true; }
      if (p.stick > 0 || p.input.crouch || p.pressed('attack')) { p.setAction(p.stick > 0 ? 'walk' : 'idle'); return true; }
      if (p.actionTicks < 50) return false;
      p.setAction('idle');
      return true;
    },
    move(p) { p.setForward(p.forwardVel * 0.97); p.groundMove(); },
  },
};
