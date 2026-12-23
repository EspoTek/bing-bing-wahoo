import { describe, expect, it } from 'vitest';
import { Pace } from '../../src/render/pace.ts';

/** A machine: seconds per frame so many steps down, and seconds of it that are the processor's. */
function play(machine: (slower: number) => number, work = 0.004, seconds = 40): Pace {
  const pace = new Pace();
  for (let t = 0; t < seconds;) { const dt = machine(pace.slower); t += dt; pace.frame(dt, work); }
  return pace;
}
describe('a machine that cannot keep up', () => {
  it('leaves a fast one alone, and a 50 Hz television', () => { expect(play(() => 1 / 60).slower).toBe(0); expect(play(() => 1 / 50).slower).toBe(0); });
  it('makes the picture smaller until it does, and no smaller', () => {
    expect(play(n => Math.max(1 / 60, 0.026 * 0.7 ** n)).slower).toBe(1);
    expect(play(n => Math.max(1 / 60, 0.035 * 0.7 ** n)).slower).toBe(2);
  });
  it('gives the size back when that was not it', () => { expect(play(() => 1 / 30).slower).toBe(0); });
  it('does not even try when the processor is what is slow', () => {
    const pace = new Pace();
    for (let i = 0; i < 2000; i++) { pace.frame(0.03, 0.02); expect(pace.slower).toBe(0); }
  });
  it('stops after a few steps on a hopeless one', () => { expect(play(n => 0.09 * 0.7 ** n).slower).toBe(3); });
});
