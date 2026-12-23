import { finish, finishLoop, type Rng } from './dsp.ts';

/** A sound that can be played by name. Rendered once per take, in the worker, before it is needed. */
export interface Clip {
  /** How many different recordings of it there are; the player never hears the same one twice running. */
  takes: number;
  /** Mix level against the music, which sits at 0. */
  db: number;
  /** Loops: where to jump back to from the end, in seconds. Absent for one-shots. */
  loopFrom?: number;
  render(r: Rng, take: number): Float32Array<ArrayBuffer>;
}

export const once = (takes: number, db: number, render: (r: Rng, take: number) => Float32Array): Clip => ({ takes, db, render: (r, take) => finish(render(r, take)) });
/** `render` must return something seamless from its end to loopFrom. */
export const loop = (db: number, render: (r: Rng) => Float32Array, loopFrom = 0): Clip => ({ takes: 1, db, loopFrom, render: r => finishLoop(render(r)) });
