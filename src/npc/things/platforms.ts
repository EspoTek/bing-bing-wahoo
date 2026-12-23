/** Platforms: pieces of the level that the sim moves about. */
import * as THREE from 'three';
import type { EntitySpawn, EntityView, FrameView } from '../../contracts.ts';
import { levelMeshesToObject } from '../../render/index.ts';
import { locate, nowhere } from '../whereabouts.ts';

type PlatformSpawn = Extract<EntitySpawn, { kind: 'platform' }>;

export class Platforms {
  readonly object = new THREE.Group();
  private readonly pieces = new Map<number, THREE.Object3D>();
  private readonly at = nowhere();
  add(id: number, spawn: PlatformSpawn): void {
    const piece = levelMeshesToObject(spawn.meshes, spawn.variant);
    this.pieces.set(id, piece);
    this.object.add(piece);
  }
  show(e: EntityView, frame: FrameView): void {
    const piece = this.pieces.get(e.id);
    if (!piece) throw new Error(`Platforms: entity ${e.id} (${e.variant}) was not in the level`);
    const at = locate(e, frame.alpha, this.at);
    piece.position.set(at.x, at.y, at.z);
    piece.rotation.y = at.yaw;
  }
}
