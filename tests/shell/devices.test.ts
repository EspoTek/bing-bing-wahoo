/** The devices without a browser: listeners are caught, and called by hand. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Devices } from '../../src/shell/devices.ts';
import { defaultOptions } from '../../src/shell/options.ts';

const listeners: Record<string, (e?: unknown) => void> = {};
let paused = false, away = 0;
const devices = (): Devices => new Devices({} as HTMLCanvasElement, { gesture() {}, pause() {}, menu() {}, away() { away++; }, isPaused: () => paused });
const browser = (navigator: object): void => { vi.stubGlobal('navigator', navigator); };
const pad = (axes: number[], pressed: number[] = []): object => ({ index: 0, id: 'pad', mapping: 'standard', axes, buttons: Array.from({ length: 16 }, (_, i) => ({ value: pressed.includes(i) ? 1 : 0 })) });

beforeEach(() => {
  paused = false; away = 0;
  vi.stubGlobal('addEventListener', (type: string, f: (e?: unknown) => void) => { listeners[type] = f; });
  vi.stubGlobal('document', { addEventListener() {}, pointerLockElement: null });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('gamepads', () => {
  it('a pad with two sticks moves and turns', () => {
    browser({ getGamepads: () => [null, pad([1, 0, 1, 0], [0])] });
    const d = devices(), turned = d.poll(1 / 60, defaultOptions());
    expect(d.stick().x).toBeCloseTo(1); expect(turned.yaw).toBeLessThan(0);
    expect(d.buttons.jump.take()).toEqual({ pressed: true, held: true });
  });
  it('a standard pad with two axes has one stick, and that is all', () => {
    browser({ getGamepads: () => [pad([0, -1], [0])] });
    const d = devices(), turned = d.poll(1 / 60, defaultOptions());
    expect(d.stick().y).toBeCloseTo(1); expect([turned.yaw, turned.pitch]).toEqual([0, 0]);
    expect(d.buttons.jump.take().pressed).toBe(true);
    for (const axes of [[], [1], [1, 0, 1]]) { browser({ getGamepads: () => [pad(axes)] }); expect(() => d.poll(1 / 60, defaultOptions())).not.toThrow(); }
  });
  it('no pads where the browser has none to show or will not show them: said once', () => {
    const said = vi.spyOn(console, 'info').mockImplementation(() => {});
    for (const navigator of [{}, { getGamepads() { throw new DOMException('Access to the feature "gamepad" is disallowed by permissions policy.', 'SecurityError'); } }]) {
      browser(navigator); said.mockClear();
      const d = devices();
      for (let i = 0; i < 5; i++) d.poll(1 / 60, defaultOptions());
      expect(d.stick()).toEqual({ x: 0, y: 0 });
      expect(said).toHaveBeenCalledTimes(1);
    }
  });
  it('a press that ended the splash screen is not a jump, and the button counts again as soon as it is pressed anew', () => {
    const d = devices(), show = (...pressed: number[]) => { browser({ getGamepads: () => [pad([0, 0], pressed)] }); d.poll(1 / 60, defaultOptions()); };
    show(0); d.forgetPresses();
    expect(d.buttons.jump.take()).toEqual({ pressed: false, held: true });
    show(); show(0);
    expect(d.buttons.jump.take()).toEqual({ pressed: true, held: true });
  });
  it('any other error is an error', () => {
    browser({ getGamepads() { throw new TypeError('no'); } });
    expect(() => devices().poll(1 / 60, defaultOptions())).toThrow(TypeError);
  });
});

describe('another window', () => {
  it('lets go of everything and says so, whether or not the pointer was locked', () => {
    browser({ getGamepads: () => [] });
    const d = devices();
    listeners.keydown!({ code: 'KeyW', preventDefault() {}, repeat: false });
    listeners.keydown!({ code: 'Space', preventDefault() {}, repeat: false });
    expect(d.stick().y).toBe(1);
    listeners.blur!();
    expect(d.stick().y).toBe(0); expect(d.buttons.jump.take().held).toBe(false); expect(away).toBe(1);
  });
});
