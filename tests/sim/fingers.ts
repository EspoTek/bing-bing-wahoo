/**
 * What comes out when fingers are a little early or late. One row per thing somebody means to do, one column per offset in ticks between the two
 * moments that make it (negative: too early). `node tests/sim/fingers.ts` prints the table; fingers.test.ts says which of it is promised.
 */
import type { Action } from '../../src/contracts.ts';
import { Hands, TestWorld, type Doing } from '../../src/sim/testkit.ts';

const N = 0, S = Math.PI;
/** Things that happen by themselves: not what anybody means. */
const MERE: ReadonlySet<Action> = new Set(['idle', 'walk', 'crouch', 'crouchSlide', 'land', 'brake', 'freefall', 'turnaround', 'wallSlide', 'poundLand', 'bellySlide', 'getUp', 'crawl']);
/** How long before the moment that counts the clock starts. */
const LEAD = 8;

export interface Row {
  means: string;
  offsets: readonly number[];
  world: (t: TestWorld) => TestWorld;
  /** What is done before. */
  ready: (h: Hands) => void;
  /** The moment that counts, if it is not up to the fingers: a landing, a wall, an edge. Tick 0 is the first tick in which this is so. */
  moment?: (h: Hands) => boolean;
  /** Where the stick is, by tick. */
  stick: (tick: number) => number | undefined;
  /** What is pressed, from which tick on and for how long. */
  press: (offset: number) => Partial<Record<'jump' | 'crouch' | 'attack', readonly [at: number, ticks: number]>>;
}

const set = (row: Row): Hands => { const h = new Hands(row.world(new TestWorld()).sim()); row.ready(h); return h; };

/** Every action from the first press on. */
function seen(row: Row, offset: number): Action[] {
  const h = set(row), presses = row.press(offset), out: Action[] = [];
  let from = Math.min(0, ...Object.values(presses).map(p => p[0]));
  if (row.moment) {
    // When will it be? Whoever does the same in the same world finds out.
    const { moment } = row, copy = set(row), left = copy.run(200, { yaw: row.stick(-1) }, () => moment(copy));
    from = -LEAD;
    h.run(left - 1 - LEAD, { yaw: row.stick(-1) });
  }
  for (let t = from; t < offset + 14; t++) {
    const d: Doing = { yaw: row.stick(t) };
    for (const b of ['jump', 'crouch', 'attack'] as const) { const p = presses[b]; if (p && t >= p[0] && t < p[0] + p[1]) d[b] = true; }
    h.run(1, d);
    const { action } = h.sim.player;
    if (out.at(-1) !== action) out.push(action);
  }
  return out;
}
/** The last move that somebody can have meant, or what they stand (or lie) about as if there was none. */
export function got(row: Row, offset: number): Action {
  const all = seen(row, offset);
  return all.findLast(a => !MERE.has(a)) ?? all.at(-1)!;
}

const flat = (t: TestWorld): TestWorld => t.floor(), run = (h: Hands): void => { h.run(24, { yaw: N }); }, still = (h: Hands): void => { h.run(5); };
const forward = (): number => N, none = (): undefined => undefined, range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const grounded = (h: Hands): boolean => h.sim.player.grounded;
const hop = (h: Hands): void => { run(h); h.run(6, { yaw: N, jump: true }); h.run(1, { yaw: N }); };
const leap = (h: Hands): void => { run(h); h.run(1, { yaw: N, crouch: true }); h.run(6, { yaw: N, crouch: true, jump: true }); h.run(1, { yaw: N }); };
const early = range(-6, 8), later = range(1, 15);

export const ROWS = {
  backflip: { means: 'backflip: standing; crouch, then jump', offsets: early, world: flat, ready: still, stick: none, press: o => ({ crouch: [0, 12], jump: [o, 6] }) },
  longJump: { means: 'long jump: running; crouch, then jump', offsets: early, world: flat, ready: run, stick: forward, press: o => ({ crouch: [0, 12], jump: [o, 6] }) },
  longJumpTap: { means: 'long jump: running; a tap on crouch, then jump', offsets: early, world: flat, ready: run, stick: forward, press: o => ({ crouch: [0, 2], jump: [o, 6] }) },
  slideKick: { means: 'slide kick: running; crouch, then attack', offsets: early, world: flat, ready: run, stick: forward, press: o => ({ crouch: [0, 12], attack: [o, 3] }) },
  pound: { means: 'ground pound: a running jump, then crouch', offsets: later, world: flat, ready: run, stick: forward, press: o => ({ jump: [0, 6], crouch: [o, 3] }) },
  poundStill: { means: 'ground pound: a standing jump, then crouch', offsets: later, world: flat, ready: still, stick: none, press: o => ({ jump: [0, 6], crouch: [o, 3] }) },
  dive: { means: 'dive: a running jump, then attack', offsets: later, world: flat, ready: run, stick: forward, press: o => ({ jump: [0, 6], attack: [o, 3] }) },
  jumpKick: { means: 'jump kick: a standing jump, then attack', offsets: later, world: flat, ready: still, stick: none, press: o => ({ jump: [0, 6], attack: [o, 3] }) },
  sideflip: { means: 'sideflip: running; stick back, then jump', offsets: range(-3, 11), world: flat, ready: run, stick: t => (t < 0 ? N : S), press: o => ({ jump: [o, 6] }) },
  doubleJump: { means: 'double jump: landing, then jump', offsets: early, world: flat, ready: hop, moment: grounded, stick: forward, press: o => ({ jump: [o, 6] }) },
  jumpToLong: { means: 'long jump out of a jump: landing, then crouch, and jump 2 later', offsets: early, world: flat, ready: hop, moment: grounded, stick: forward, press: o => ({ crouch: [o, 10], jump: [o + 2, 6] }) },
  longToLong: { means: 'long jump out of a long jump: landing, then crouch, and jump 2 later', offsets: early, world: flat, ready: leap, moment: grounded, stick: forward, press: o => ({ crouch: [o, 10], jump: [o + 2, 6] }) },
  longToJump: { means: 'jump out of a long jump: landing, then jump', offsets: early, world: flat, ready: leap, moment: grounded, stick: forward, press: o => ({ jump: [o, 6] }) },
  rollout: { means: 'rollout: a dive, landing, then jump', offsets: early, world: flat, ready: h => { hop(h); h.run(1, { yaw: N, attack: true }); }, moment: grounded, stick: forward, press: o => ({ jump: [o, 6] }) },
  wallKick: { means: 'wall kick: touching the wall, then jump', offsets: early, world: t => t.floor().box(0, 0, 1700, 4000, 4000, 400), ready: h => { h.run(30, { yaw: N }); h.run(9, { yaw: N, jump: true }); }, moment: h => h.sim.player.wallNormal !== null, stick: forward, press: o => ({ jump: [o, 5] }) },
  coyote: { means: 'jump off an edge: past it, then jump', offsets: early, world: t => t.floor({ y: -3000 }).box(0, -200, 300, 1000, 200, 2600), ready: h => { h.run(30, { yaw: N }); }, moment: h => !h.sim.player.grounded, stick: forward, press: o => ({ jump: [o, 6] }) },
} satisfies Record<string, Row>;

/** One line per row, one word per offset. */
export function table(): string {
  const lines: string[] = [];
  for (const row of Object.values<Row>(ROWS)) {
    // Neighbours that come out the same are one entry.
    const runs: { a: number; b: number; what: Action }[] = [];
    for (const o of row.offsets) { const what = got(row, o), last = runs.at(-1); if (last?.what === what) last.b = o; else runs.push({ a: o, b: o, what }); }
    lines.push(`${row.means}\n      ${runs.map(r => `${r.a === r.b ? r.a : `${r.a} to ${r.b}`}: ${r.what}`).join('   ')}`);
  }
  return lines.join('\n');
}
if (process.argv[1] === import.meta.filename) console.log(table());
