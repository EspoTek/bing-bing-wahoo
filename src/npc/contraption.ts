/** A thing with moving parts that is not a person: bones, lofts and one painted sheet from the puppet kit, without the puppet. One draw call. */
import { Matrix4, SkinnedMesh, Sphere, Vector3 } from 'three';
import { Atlas, MeshBuilder, Rig, type BoneDef, type TileSet } from '../character/kit/index.ts';
import { makeJankMaterial, type JankOptions } from '../render/materials.ts';

export class Contraption {
  readonly mesh: SkinnedMesh;
  readonly rig: Rig;
  constructor(parts: { bones: readonly BoneDef[]; tiles: TileSet; sheet: number; radius: number; material?: Omit<JankOptions, 'map' | 'vertexColors'>; build(b: MeshBuilder): void }) {
    const atlas = new Atlas(parts.tiles, parts.sheet), rig = this.rig = new Rig(parts.bones), builder = new MeshBuilder(rig, atlas);
    for (const _ of atlas.paint()) { /* all at once */ }
    parts.build(builder);
    this.mesh = new SkinnedMesh(builder.finish(), makeJankMaterial({ jitter: 0.5, affine: 0.2, ...parts.material, map: atlas.texture, vertexColors: true }));
    this.mesh.bindMode = 'detached';
    this.mesh.bind(rig.skeleton, new Matrix4());
    this.mesh.boundingSphere = new Sphere(new Vector3(0, parts.radius * 0.5, 0), parts.radius);
  }
  /** After moving bones: `rig.q`, `rig.offset`, `rig.scale`. */
  settle(): void { this.rig.solve(); this.rig.write(); }
}
