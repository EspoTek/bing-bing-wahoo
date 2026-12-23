/** Who behaves how. The looks are in src/npc/; docs/CAST.md is what the two agree on. */
import type { NpcVariant } from '../../contracts.ts';
import type { Npc, NpcSpawn } from './npc.ts';
import { Belly } from './npcBelly.ts';
import { Dancer } from './npcDancer.ts';
import { Gulper } from './npcGulper.ts';
import { Looper } from './npcLooper.ts';
import { Orbiter } from './npcOrbiter.ts';
import { Screamer } from './npcScreamer.ts';
import { Slider } from './npcSlider.ts';
import { Swimmer } from './npcSwimmer.ts';
import { Thief } from './npcThief.ts';
import { Vibrator } from './npcVibrator.ts';
import { Watcher } from './npcWatcher.ts';

export const CAST: Record<NpcVariant, new (id: number, spawn: NpcSpawn) => Npc> = {
  gulper: Gulper, thief: Thief, slider: Slider, screamer: Screamer, belly: Belly, looper: Looper,
  dancer: Dancer, watcher: Watcher, swimmer: Swimmer, vibrator: Vibrator, orbiter: Orbiter,
};
