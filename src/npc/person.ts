/** What the looks of one NPC must provide. One file per variant in people/, listed in people/index.ts. */
import type * as THREE from 'three';
import type { Footing } from '../character/kit/index.ts';
import type { EntityView, FrameView, SimEvent } from '../contracts.ts';

export type NpcEvent = Extract<SimEvent, { type: 'npc' }>;

/** Where an entity is this frame: interpolated between ticks, wrapped into the level, in metres, metres per second and radians. */
export interface Whereabouts extends Footing { scale: number }

export interface Person {
  /**
   * EntityCast puts this straight into the scene, under a parent that never moves (the puppet kit needs that), and sets its position and
   * scale on every frame, seen or not. Which way it faces and everything else is update()'s business: `puppet.update(frame.dt, at, far)` does it.
   */
  readonly object: THREE.Object3D;
  /** Something this one did, at the moment it did it. */
  onEvent(event: NpcEvent, frame: FrameView): void;
  /** Once per rendered frame while near enough to be seen. `far`: use the cheap mode. */
  update(npc: EntityView, frame: FrameView, far: boolean, at: Whereabouts): void;
}
export type PersonMaker = (npc: EntityView) => Person;
