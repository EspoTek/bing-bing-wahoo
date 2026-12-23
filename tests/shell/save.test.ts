import { describe, expect, it } from 'vitest';
import { defaultOptions, SLIDERS, snapSlider } from '../../src/shell/options.ts';
import { BrokenSave, parseSave, SAVE_KEY, SaveFile, writeSave } from '../../src/shell/save.ts';

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
}

describe('save file', () => {
  it('starts empty and reads back what it wrote', () => {
    const storage = fakeStorage();
    const first = new SaveFile(storage);
    expect(first.read()).toEqual({ stars: [], options: {} });
    first.addStar('well'); first.addStar('roof'); first.addStar('well');
    first.setOption('invertY', true); first.setOption('music', 0.35);
    expect(JSON.parse(storage.map.get(SAVE_KEY)!).version).toBe(1);
    expect(new SaveFile(storage).read()).toEqual({ stars: ['well', 'roof'], options: { invertY: true, music: 0.35 } });
  });

  it('plays without storage, and forgets', () => {
    const save = new SaveFile(null);
    save.addStar('x'); save.setOption('music', 0); save.forgetStars();
    expect(save.read()).toEqual({ stars: [], options: {} });
  });

  it('two tabs add to the same save; only starting over takes stars away', () => {
    const storage = fakeStorage(), a = new SaveFile(storage), b = new SaveFile(storage);
    a.read(); b.read();
    a.addStar('first'); a.addStar('nail'); a.setOption('invertY', true);
    b.setOption('music', 0.5); b.addStar('moon');
    expect(a.read()).toEqual({ stars: ['first', 'nail', 'moon'], options: { invertY: true, music: 0.5 } });
    b.forgetStars();
    a.addStar('duck');
    expect(b.read()).toEqual({ stars: ['duck'], options: { invertY: true, music: 0.5 } });
  });

  it('leaves out options that no longer exist and pulls old values into range', () => {
    const text = JSON.stringify({ version: 1, stars: [], options: { glitchFx: 0.4, master: 7, resolution: 0 } });
    expect(parseSave(text).options).toEqual({ master: 1, resolution: SLIDERS.resolution.min });
  });

  it('is loud about anything it did not write', () => {
    for (const text of ['{', 'null', '{"version":2,"stars":[],"options":{}}', '{"version":1,"stars":[4],"options":{}}', '{"version":1,"stars":[]}', '{"version":1,"stars":[],"options":{"music":"loud"}}']) {
      expect(() => parseSave(text), text).toThrow(BrokenSave);
      expect(() => parseSave(text), text).toThrow(SAVE_KEY);
    }
    expect(parseSave(writeSave({ stars: ['a'], options: {} })).stars).toEqual(['a']);
  });
});

describe('options', () => {
  it('has a default for everything, inside its range and on a step', () => {
    const options = defaultOptions();
    for (const [key, spec] of Object.entries(SLIDERS)) {
      const value = options[key as keyof typeof SLIDERS];
      expect(value).toBe(spec.initial);
      expect(snapSlider(key as keyof typeof SLIDERS, value)).toBe(value);
    }
  });
  it('steps cleanly from one end to the other', () => {
    let v = SLIDERS.mouseSpeed.min;
    let n = 0;
    while (v < SLIDERS.mouseSpeed.max) { v = snapSlider('mouseSpeed', v + SLIDERS.mouseSpeed.step); n++; }
    expect(n).toBe(29);
    expect(v).toBe(3);
  });
});
