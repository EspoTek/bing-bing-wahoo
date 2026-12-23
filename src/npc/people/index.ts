/** Who plays whom. */
import type { FigureSpec } from '../../character/kit/index.ts';
import type { NpcVariant } from '../../contracts.ts';
import type { PersonMaker } from '../person.ts';
import { belly, look as bellyLook } from './belly.ts';
import { dancer, look as dancerLook } from './dancer.ts';
import { gulper, look as gulperLook } from './gulper.ts';
import { looper, look as looperLook } from './looper.ts';
import { orbiter, look as orbiterLook } from './orbiter.ts';
import { screamer, look as screamerLook } from './screamer.ts';
import { slider, look as sliderLook } from './slider.ts';
import { swimmer, look as swimmerLook } from './swimmer.ts';
import { thief, look as thiefLook } from './thief.ts';
import { vibrator, look as vibratorLook } from './vibrator.ts';
import { watcher, look as watcherLook } from './watcher.ts';

export const PEOPLE: Record<NpcVariant, PersonMaker> = { belly, dancer, gulper, looper, orbiter, screamer, slider, swimmer, thief, vibrator, watcher };

/** What each is made of. Shared by all of a kind, and slow to make the first time: see prepare() in character/kit/figure.ts. */
export const LOOKS: Record<NpcVariant, FigureSpec> = {
  belly: bellyLook,
  dancer: dancerLook,
  gulper: gulperLook,
  looper: looperLook,
  orbiter: orbiterLook,
  screamer: screamerLook,
  slider: sliderLook,
  swimmer: swimmerLook,
  thief: thiefLook,
  vibrator: vibratorLook,
  watcher: watcherLook,
};
