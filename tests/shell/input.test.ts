import { describe, expect, it } from 'vitest';
import { PauseSwitch } from '../../src/shell/pause.ts';
import { Button, MashDetector, MAX_WAITING, TAP_TICKS } from '../../src/shell/press-queue.ts';
import { deadzone, digital, stronger, toWorld, WheelCounter } from '../../src/shell/stick.ts';

const take = (b: Button, n: number) => Array.from({ length: n }, () => b.take());

describe('Button', () => {
  it('delivers a tap between two ticks once, and as held for that tick', () => {
    const b = new Button();
    b.down('Space', true);
    b.up('Space');
    expect(take(b, 3)).toEqual([{ pressed: true, held: true }, { pressed: false, held: false }, { pressed: false, held: false }]);
  });

  it('is held for as long as the key is, with one press', () => {
    const b = new Button();
    b.down('Space', true);
    b.down('Space', true); // key repeat
    expect(take(b, 3)).toEqual([{ pressed: true, held: true }, { pressed: false, held: true }, { pressed: false, held: true }]);
    b.up('Space');
    expect(b.take()).toEqual({ pressed: false, held: false });
  });

  it('hands out presses that came together one per tick, and forgets those beyond the limit', () => {
    const b = new Button();
    for (let i = 0; i < 20; i++) { b.down('Space', true); b.up('Space'); }
    const got = take(b, MAX_WAITING + 4).map(t => t.pressed);
    expect(got.filter(Boolean)).toHaveLength(MAX_WAITING);
    expect(got.slice(0, MAX_WAITING).every(Boolean)).toBe(true);
  });

  it('counts a second key as a press of its own while the first is held', () => {
    const b = new Button();
    b.down('Space', true);
    b.take();
    b.down('pad0.0', true);
    expect(b.take()).toEqual({ pressed: true, held: true });
    b.up('Space');
    expect(b.take().held).toBe(true);
    b.up('pad0.0');
    expect(b.take().held).toBe(false);
  });

  it('holds a wheel notch for a few ticks by itself', () => {
    const b = new Button();
    b.tap();
    const got = take(b, TAP_TICKS + 1);
    expect(got.map(t => t.pressed)).toEqual([true, false, false, false, false]);
    expect(got.map(t => t.held)).toEqual([true, true, true, true, false]);
  });

  it('knows about keys pressed in the menu, without a press', () => {
    const b = new Button();
    b.down('ShiftLeft', false);
    expect(b.take()).toEqual({ pressed: false, held: true });
  });

  it('keeps a press made just before pausing for the first tick after', () => {
    const b = new Button();
    b.down('Space', true); // no tick runs, the game pauses
    b.up('Space');
    expect(b.take().pressed).toBe(true);
  });

  it('lets go of everything on release', () => {
    const b = new Button();
    b.down('Space', true);
    b.tap();
    b.release();
    expect(b.take()).toEqual({ pressed: false, held: false });
  });
});

describe('PauseSwitch', () => {
  it('tells exactly one tick about the resume, however late that tick comes', () => {
    const s = new PauseSwitch();
    expect(s.takeResumed()).toBe(false);
    expect(s.pause()).toBe(true);
    expect(s.paused).toBe(true);
    s.resume();
    expect(s.paused).toBe(false);
    expect([s.takeResumed(), s.takeResumed()]).toEqual([true, false]);
  });

  it('does not pause again before that tick has run, and does right after', () => {
    const s = new PauseSwitch();
    s.pause();
    s.resume();
    expect(s.pause()).toBe(false);
    expect(s.paused).toBe(false);
    s.takeResumed();
    expect(s.pause()).toBe(true);
  });
});

describe('MashDetector', () => {
  it('needs three quick presses, and stops soon after the last', () => {
    const m = new MashDetector();
    const press = (gap: number) => { m.step(true); for (let i = 1; i < gap; i++) m.step(false); };
    press(4); press(4);
    expect(m.mashing).toBe(false);
    press(1);
    expect(m.mashing).toBe(true);
    for (let i = 0; i < 20; i++) m.step(false);
    expect(m.mashing).toBe(false);
  });
  it('does not mistake ordinary jumping for it', () => {
    const m = new MashDetector();
    for (let i = 0; i < 200; i++) { m.step(i % 22 === 0); expect(m.mashing).toBe(false); }
  });
});

describe('sticks', () => {
  it('has a round deadzone that keeps the direction and reaches full tilt', () => {
    expect(deadzone(0.1, 0.1)).toEqual({ x: 0, y: 0 });
    const s = deadzone(0.6, 0.6);
    expect(s.x).toBeCloseTo(s.y);
    expect(Math.hypot(...Object.values(deadzone(1, 1)))).toBeCloseTo(1);
    expect(deadzone(0, 1).y).toBe(1);
    expect(deadzone(0.17, 0).x).toBeLessThan(0.05);
  });

  it('makes diagonals as long as straight lines, and opposite keys cancel', () => {
    const d = digital(false, true, true, false);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
    expect(digital(true, true, true, false)).toEqual({ x: 0, y: 1 });
  });

  it('takes the stick that is pushed further', () => {
    expect(stronger({ x: 0.2, y: 0 }, { x: 0, y: -0.9 })).toEqual({ x: 0, y: -0.9 });
  });

  it('turns the stick with the camera: forward is where it looks, right is on its right', () => {
    for (const yaw of [0, 1, Math.PI / 2, -2.5, 3.1]) {
      const f = toWorld({ x: 0, y: 1 }, yaw);
      expect(f.moveX).toBeCloseTo(Math.sin(yaw));
      expect(f.moveZ).toBeCloseTo(Math.cos(yaw));
      const r = toWorld({ x: 1, y: 0 }, yaw);
      // forward x up, with y up
      expect(r.moveX).toBeCloseTo(-f.moveZ);
      expect(r.moveZ).toBeCloseTo(f.moveX);
    }
  });
});

describe('WheelCounter', () => {
  const wheel = (deltas: number[], more: Partial<{ deltaMode: number; gap: number; sideways: boolean }> = {}) => {
    const w = new WheelCounter();
    return deltas.map((d, i) => w.presses({
      deltaX: more.sideways ? d : 0, deltaY: more.sideways ? 0 : d, deltaMode: more.deltaMode ?? 0, timeStamp: i * (more.gap ?? 16),
    }));
  };
  it('makes one press per notch, either way, whatever the browser calls a notch', () => {
    for (const px of [53, 100, 120, -100, -120]) expect(wheel([px, px, px])).toEqual([1, 1, 1]);
    expect(wheel([3, -3], { deltaMode: 1 })).toEqual([1, 1]);
  });
  it('counts notches that were merged into one event', () => { expect(wheel([240, 360, 200])).toEqual([2, 3, 2]); });
  it('works with shift held, when the browser scrolls sideways', () => { expect(wheel([120, -120], { sideways: true })).toEqual([1, 1]); });
  it('adds up a trackpad: one press per 40 px', () => {
    expect(wheel(Array(20).fill(8)).reduce((a, b) => a + b)).toBe(4);
    expect(wheel([30, -30, 30, -30])).toEqual([0, 0, 0, 0]);
    expect(wheel([30, 30], { gap: 500 })).toEqual([0, 0]);
  });
});
