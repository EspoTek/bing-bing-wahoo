/** Every sound there is, by name. An id that is not in here does not compile. */
import { BAND_CLIPS, INSTRUMENTS } from './instruments.ts';
import { DEED_CLIPS, HERO_CLIPS, LOOPER_CLIPS, NEAR_CLIPS, NPC_CLIPS } from './cast.ts';
import type { Clip } from './clip.ts';
import { seeded } from '../math.ts';
import { hash } from './dsp.ts';
import { EFFECT_CLIPS, PLACE_CLIPS, STEP_CLIPS } from './effects.ts';
import { BLJ_CLIPS, HOLD_CLIPS, SIGNATURE_CLIPS } from './signatures.ts';
import { BANDS, type BandId } from './arrange.ts';

const PILES = [HERO_CLIPS, STEP_CLIPS, EFFECT_CLIPS, BAND_CLIPS, SIGNATURE_CLIPS, BLJ_CLIPS, HOLD_CLIPS, PLACE_CLIPS, DEED_CLIPS, NEAR_CLIPS, LOOPER_CLIPS, NPC_CLIPS] as const;
type KeyOf<T> = T extends unknown ? keyof T : never;
export type ClipId = KeyOf<(typeof PILES)[number]>;

const CLIPS = new Map<string, Clip>(PILES.flatMap(pile => Object.entries(pile)));
export const CLIP_IDS = [...CLIPS.keys()] as ClipId[];

export function clipFor(id: ClipId): Clip {
  const clip = CLIPS.get(id);
  if (!clip) throw new Error(`No such sound: ${id}`);
  return clip;
}

export function renderTake(id: ClipId, take: number): Float32Array<ArrayBuffer> {
  return clipFor(id).render(seeded(hash(`${id}/${take}`)), take);
}

/** What the first second of running about needs. */
const FIRST: ReadonlySet<string> = new Set<ClipId>(['hero.bing', 'hero.bing2', 'hero.wahoo', 'hero.yahoo', 'hero.hup', 'hero.yah', 'step.default', 'fx.spring', 'fx.land.soft', 'fx.land.hard', 'fx.swoop', 'fx.ui.move', 'fx.ui.ok']);
/** Every sample a band needs before it can play. */
export const samplesOf = (band: BandId): ClipId[] => [...new Set(BANDS[band].parts.map(p => p.instrument))].flatMap(id => INSTRUMENTS[id].roots.map((root): ClipId => `band.${id}.${root}`));

/** All the work there is to do, [clip, take], most urgent first: one take of the first moves, the band that is playing there, one take of everything else, then the variety. */
export function renderPlan(): [ClipId, number][] {
  const band = new Set<string>(samplesOf('meadow'));
  const urgency = (id: ClipId, take: number): number => {
    if (FIRST.has(id) && take === 0) return 0;
    if (band.has(id)) return 1;
    const early = /^(hero|step|fx|glitch|blj|hold|bed)\./.test(id);
    return take === 0 ? (early ? 2 : 3) : early ? 4 : 5;
  };
  return CLIP_IDS
    .flatMap(id => Array.from({ length: clipFor(id).takes }, (_, take): [ClipId, number] => [id, take]))
    .map(job => ({ job, u: urgency(...job) }))
    .sort((a, b) => a.u - b.u)
    .map(x => x.job);
}
