/** Can an ordinary player get from here to there? Tries the ordinary moves on the real sim, one link of a route at a time. */
import type { Vec3 } from '../../src/contracts.ts';
import type { Sim } from '../../src/sim/index.ts';
import { Hands, type Doing } from '../../src/sim/testkit.ts';

const HONEST = ['run', 'jump', 'double', 'triple', 'sideflip', 'backflip', 'long', 'kicks', 'mash'] as const;
export type Move = (typeof HONEST)[number];
export interface Hop { from: Vec3; to: Vec3; /** How close counts as there, sideways. */ near?: number; moves?: readonly Move[]; /** Allowed above and below the target height. */ dy?: number }

/** `glitches`: what the engine says went wrong on the way. An honest hop has none. */
export function hop(sim: Sim, { from, to, near = 170, moves = HONEST, dy = 130 }: Hop): { move: Move; wait: number; glitches: string[] } | null {
  const yaw = Math.atan2(to.x - from.x, to.z - from.z), p = sim.player;
  const toward = (): number => Math.atan2(to.x - p.pos.x, to.z - p.pos.z), dist = (): number => Math.hypot(to.x - p.pos.x, to.z - p.pos.z);
  const there = (): boolean => dist() < near && Math.abs(p.pos.y - to.y) < dy && (p.grounded || p.action === 'ledgeHang' || p.action === 'ledgeClimb' || p.inWater);
  for (const move of moves) for (const wait of move === 'run' ? [0] : move === 'backflip' || move === 'sideflip' ? [0, 6, 12] : [0, 4, 8, 12, 16, 22, 30, 40]) {
    const h = new Hands(sim, wait + 1), done = () => ({ move, wait, glitches: [...new Set(h.events.flatMap(e => (e.type === 'glitch' ? [e.id] : [])))] });
    sim.teleport({ ...from, y: from.y + 5 }, yaw);
    h.run(3, {});
    /** Steer for it; let go when over it; climb up when hanging. */
    const go = (extra: Doing = {}) => (): Doing => (p.action === 'ledgeHang' ? { yaw: toward(), jump: sim.tick % 6 < 3 } : dist() < 45 ? extra : { yaw: toward(), push: dist() < 110 ? 0.5 : 1, ...extra });
    if (move === 'run') { if (h.run(260, go(), there) < 260 || there()) return done(); continue; }
    if (move === 'backflip') { h.run(wait, { yaw }); h.run(8, {}); h.run(3, { crouch: true }); h.run(1, { crouch: true, jump: true, yaw }); h.run(12, { jump: true, yaw }); }
    else if (move === 'sideflip') { h.run(12, { yaw: yaw + Math.PI }); h.run(3 + wait / 3, { yaw }); h.run(12, { yaw, jump: true }); }
    else {
      h.run(wait, { yaw });
      if (move === 'long') { h.run(1, { yaw, crouch: true }); h.run(10, { yaw, crouch: true, jump: true }); }
      else if (move === 'kicks') { h.run(300, () => ({ yaw: p.action === 'ledgeHang' || dist() < 260 ? toward() : p.wallNormal ? Math.atan2(p.wallNormal.x, p.wallNormal.z) + Math.PI : p.yaw, mash: { jump: 9 } }), () => there() && p.grounded); }
      // No idea at all: stick at it, jump, jump, jump. Doubles, triples and kicks come out of that by themselves.
      else if (move === 'mash') h.run(400, () => ({ yaw: toward(), mash: { jump: 5 + wait % 4 } }), () => there() && p.grounded);
      else for (let i = 0; i < { jump: 1, double: 2, triple: 3 }[move]; i++) { h.run(1, go({ jump: true })()); h.run(14, go({ jump: true }), () => p.vel.y < 0); if (i + 1 < { jump: 1, double: 2, triple: 3 }[move]) { h.run(60, go(), () => p.grounded); if (there()) break; } }
    }
    h.run(130, go(), there);
    if (there()) return done();
  }
  return null;
}
