/** All painted textures. They exist from the start, blank; painters.ts has them filled in. */
import * as THREE from 'three';
import type { Order } from './painter.worker.ts';
import { MATERIALS, type MaterialId } from '../contracts.ts';
import { SCENERY, TILE, type SceneryId } from './pictures.ts';

const LAYER_BYTES = TILE * TILE * 4;
const layers = new Uint8Array(LAYER_BYTES * MATERIALS.length);

function dress(texture: THREE.Texture): void {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  // Hard texels up close, hard mip steps far away: no shimmer, and you can see where the next mip begins.
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  texture.generateMipmaps = true;
  // Raw values: the whole pipeline is in gamma space (see jank.ts).
  texture.colorSpace = THREE.NoColorSpace;
}

/** All the materials in one texture, a layer each: this is what lets the world be drawn in a handful of calls. */
export const worldPaint = new THREE.DataArrayTexture(layers, TILE, TILE, MATERIALS.length);
dress(worldPaint);
worldPaint.name = 'world';

const scenery = new Map<SceneryId, THREE.DataTexture>();
/** One of the pictures that are not a material of the world, as a texture of its own. */
export function painted(id: SceneryId): THREE.DataTexture {
  let t = scenery.get(id);
  if (!t) {
    const { w, h } = SCENERY[id];
    t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h);
    if (id === 'water') dress(t);
    t.colorSpace = THREE.NoColorSpace;
    t.name = id;
    scenery.set(id, t);
  }
  return t;
}

/** For a canvas-drawn texture: the same filters as everything else. */
export function dressed<T extends THREE.Texture>(texture: T): T { dress(texture); texture.needsUpdate = true; return texture; }

/** A picture is finished: put it where it belongs. */
export function hang(id: Order, bytes: Uint8Array): void {
  if (!(id in SCENERY)) {
    const layer = MATERIALS.indexOf(id as MaterialId);
    if (layer < 0) throw new Error(`hang: '${id}' is neither scenery nor a material`);
    layers.set(bytes, layer * LAYER_BYTES);
    return;
  }
  const texture = painted(id as SceneryId);
  (texture.image.data as Uint8Array).set(bytes);
  texture.needsUpdate = true;
}
/** They are all there. */
export function varnish(): void { worldPaint.needsUpdate = true; }
