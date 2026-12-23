/** Plain arithmetic that more than one part of the game needs. Depends on nothing: no clock, no Math.random. */

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 up to 0, 1 from 1 on, smooth between. */
export const smooth = (t: number): number => { const k = clamp(t); return k * k * (3 - 2 * k); };
/** The same between a and b: 0 at a, 1 at b. Works for a > b too. */
export const smoothstep = (a: number, b: number, v: number): number => smooth((v - a) / (b - a));
/** Move `v` towards `target` by at most `step`. */
export const approach = (v: number, target: number, step: number): number =>
  (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

/** Any angle, wrapped into -PI..PI. */
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Signed shortest turn that takes `from` to `to`. */
export const turnTo = (from: number, to: number): number => wrapAngle(to - from);
export const approachAngle = (from: number, to: number, step: number): number =>
  wrapAngle(from + clamp(turnTo(from, to), -step, step));
/** Yaw of a horizontal vector: 0 faces +Z, growing towards +X. */
export const yawOf = (x: number, z: number): number => Math.atan2(x, z);

/** A repeatable 0..1 for any number, without a pattern that anybody would notice. */
export const scatter = (n: number): number => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Seeded randomness, 0 <= x < 1 (mulberry32). The whole state is one integer. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same, for whoever wants more than a number between 0 and 1. */
export class Rng {
  readonly next: () => number;
  constructor(seed: number) { this.next = seeded(seed); }
  range(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }
  int(lo: number, hi: number): number { return Math.floor(this.range(lo, hi + 1)); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]!; }
}
