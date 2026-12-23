/** Plays a route headless and says what happened. For tests and for `node tools/routes.ts`. */
import type { GlitchId, InputFrame, LevelData, Vec3 } from '../contracts.ts';
import { Sim } from '../sim/index.ts';
import type { Route } from './index.ts';
import { Fumble } from './pilot.ts';

export interface Played {
  star: string;
  got: boolean;
  /** From the drop at the spawn to the star. */
  ticks: number;
  /** Every glitch that went off: how often, how strong at most, and when first. */
  glitches: Map<GlitchId, { times: number; power: number; first: number; last: number }>;
  /** Other stars picked up on the way. */
  also: string[];
  respawns: number;
  end: Vec3;
  why: string;
  fumbles: readonly string[];
}

/** Throws if a frame asks for something that no hand can do. */
export class HandsCheck {
  private readonly presses = { jump: [] as number[], crouch: [] as number[], attack: [] as number[] };
  private tick = 0;
  see(f: InputFrame): void {
    this.tick++;
    if (Math.hypot(f.moveX, f.moveZ) > 1.0001) throw new Error('Stick beyond its rim');
    for (const b of ['jump', 'crouch', 'attack'] as const) {
      if (!f[`${b}Pressed`]) continue;
      const all = this.presses[b];
      all.push(this.tick);
      // A wheel burst is at most six in a row, and only for jump. The rest is one finger.
      let run = 1;
      while (all.length > run && all[all.length - 1 - run] === this.tick - run) run++;
      if (run > (b === 'jump' ? 6 : 1)) throw new Error(`${b} pressed ${run} ticks in a row, tick ${this.tick}`);
      const second = all.filter(t => t > this.tick - 30), finger = second.filter((t, i) => second[i - 1] !== t - 1 && second[i + 1] !== t + 1);
      if (finger.length > 11) throw new Error(`${b} pressed ${finger.length} times in a second, tick ${this.tick}`);
    }
  }
}

/** `make`: the route's factory, `ROUTES[name]`. */
export function play(level: LevelData, name: string, make: (seed: number) => Route, seed = 1, o: { max?: number; watch?: (sim: Sim, f: InputFrame) => void } = {}): Played {
  const { max = 20000, watch } = o, sim = new Sim(level), route = make(seed), check = new HandsCheck();
  const out: Played = { star: name, got: false, ticks: 0, glitches: new Map(), also: [], respawns: 0, end: sim.player.pos, why: '', fumbles: [] };
  route.start(sim);
  try {
    while (sim.tick < max) {
      const f = route.next(sim);
      if (!f) break;
      check.see(f);
      for (const e of sim.step(f)) {
        if (e.type === 'glitch') {
          const g = out.glitches.get(e.id);
          if (g) { g.times++; g.power = Math.max(g.power, e.power); g.last = sim.tick; } else out.glitches.set(e.id, { times: 1, power: e.power, first: sim.tick, last: sim.tick });
        } else if (e.type === 'star' && e.starId !== name) out.also.push(e.starId);
        else if (e.type === 'respawn') out.respawns++;
      }
      watch?.(sim, f);
    }
  } catch (e) {
    if (!(e instanceof Fumble)) throw e;
    out.why = e.message;
  }
  out.fumbles = route.fumbles;
  out.got = sim.collected.has(name);
  out.ticks = sim.tick;
  if (!out.got && !out.why) out.why = sim.tick >= max ? 'Ran out of time' : 'The recipe ended without the star';
  return out;
}
