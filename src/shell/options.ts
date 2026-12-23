/** Every setting: what it is called in the menu, its range and where it starts. The menu and the save file are both made from this. */
export interface Options {
  master: number;
  music: number;
  sound: number;
  mouseSpeed: number;
  padSpeed: number;
  invertY: boolean;
  weirdness: number;
  crt: number;
  resolution: number;
}

interface SliderSpec { label: string; min: number; max: number; step: number; initial: number }
interface ToggleSpec { label: string; initial: boolean }

export const SLIDERS: { [K in keyof Options as Options[K] extends number ? K : never]: SliderSpec } = {
  master: { label: 'VOLUME', min: 0, max: 1, step: 0.05, initial: 1 },
  music: { label: 'MUSIC', min: 0, max: 1, step: 0.05, initial: 1 },
  sound: { label: 'SOUNDS', min: 0, max: 1, step: 0.05, initial: 1 },
  mouseSpeed: { label: 'MOUSE SPEED', min: 0.1, max: 3, step: 0.1, initial: 1 },
  padSpeed: { label: 'STICK CAMERA SPEED', min: 0.2, max: 3, step: 0.1, initial: 1 },
  weirdness: { label: 'CAMERA WEIRDNESS', min: 0, max: 1, step: 0.05, initial: 1 },
  crt: { label: 'CRT', min: 0, max: 1, step: 0.05, initial: 0.6 },
  resolution: { label: 'SHARPNESS', min: 0.25, max: 1, step: 0.05, initial: 0.5 },
};
export const TOGGLES: { [K in keyof Options as Options[K] extends boolean ? K : never]: ToggleSpec } = {
  invertY: { label: 'INVERT UP / DOWN', initial: false },
};
export type SliderKey = keyof typeof SLIDERS;
export type ToggleKey = keyof typeof TOGGLES;

export function defaultOptions(): Options {
  const all = { ...SLIDERS, ...TOGGLES };
  return Object.fromEntries(Object.entries(all).map(([key, spec]) => [key, spec.initial])) as unknown as Options;
}

/** The nearest allowed value. Rounded, so that thirty steps of 0.1 are 3 and not 2.9999999999999996. */
export function snapSlider(key: SliderKey, value: number): number {
  const { min, max, step } = SLIDERS[key];
  const steps = Math.round((Math.min(max, Math.max(min, value)) - min) / step);
  return Number(Math.min(max, min + steps * step).toFixed(4));
}
