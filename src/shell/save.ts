import { SLIDERS, snapSlider, TOGGLES, type Options, type SliderKey, type ToggleKey } from './options.ts';

export const SAVE_KEY = 'bing-bing-wahoo';
const VERSION = 1;

interface SaveData {
  stars: string[];
  /** Only what the player has changed. An option that is not here has never been touched, and has whatever its default now is. */
  options: Partial<Options>;
}

function emptySave(): SaveData { return { stars: [], options: {} }; }

/** What is in the storage is not something this game wrote. */
export class BrokenSave extends Error {}

export function writeSave(data: SaveData): string { return JSON.stringify({ version: VERSION, ...data }); }

/**
 * Reads what writeSave wrote. Options that no longer exist are left out, on purpose: every save from before the evening of 2026-12-23 in which somebody touched SCREEN DAMAGE
 * names `glitchFx`, which is gone and has no successor. Anything else that is wrong throws.
 */
export function parseSave(text: string): SaveData {
  const fail = (what: string): never => { throw new BrokenSave(`The save in localStorage["${SAVE_KEY}"] is broken (${what}): ${text.slice(0, 200)}`); };
  let raw: unknown;
  try { raw = JSON.parse(text); } catch (e) { return fail((e as SyntaxError).message); }
  if (typeof raw !== 'object' || raw === null) return fail('not an object');
  const { version, stars, options } = raw as Record<string, unknown>;
  if (version !== VERSION) return fail(`version ${String(version)}, expected ${VERSION}`);
  if (!Array.isArray(stars) || !stars.every(s => typeof s === 'string')) return fail('stars');
  if (typeof options !== 'object' || options === null) return fail('options');
  const kept: Partial<Options> = {};
  for (const [key, value] of Object.entries(options)) {
    if (key in SLIDERS) {
      if (typeof value !== 'number') return fail(`option ${key}`);
      kept[key as SliderKey] = snapSlider(key as SliderKey, value);
    } else if (key in TOGGLES) {
      if (typeof value !== 'boolean') return fail(`option ${key}`);
      kept[key as ToggleKey] = value;
    }
  }
  return { stars, options: kept };
}

/** localStorage, or null where the browser forbids it (some browsers on file://, private windows). The game then runs without saving. */
export function storageOrNull(): Storage | null {
  try {
    const storage = window.localStorage;
    storage.setItem(`${SAVE_KEY}?`, '1');
    storage.removeItem(`${SAVE_KEY}?`);
    return storage;
  } catch (e) {
    if (e instanceof DOMException) return null;
    throw e;
  }
}

/**
 * The save file. The same game may be open in another tab, so nothing is ever written from memory: every change reads what is there now, changes that one thing, and
 * writes it back. With no storage there is nothing to read and nothing to write, and the page forgets.
 */
export class SaveFile {
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  constructor(storage: Pick<Storage, 'getItem' | 'setItem'> | null) { this.storage = storage; }

  read(): SaveData {
    const text = this.storage ? this.storage.getItem(SAVE_KEY) : null;
    return text === null ? emptySave() : parseSave(text);
  }
  private change(edit: (data: SaveData) => void): void {
    if (!this.storage) return;
    const data = this.read();
    edit(data);
    this.storage.setItem(SAVE_KEY, writeSave(data));
  }

  addStar(id: string): void { this.change(data => { if (!data.stars.includes(id)) data.stars.push(id); }); }
  /** The only way to lose any. */
  forgetStars(): void { this.change(data => { data.stars = []; }); }
  setOption<K extends keyof Options>(key: K, value: Options[K]): void { this.change(data => { data.options[key] = value; }); }
}
