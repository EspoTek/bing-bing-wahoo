/** A painter: is given a list and hands back one picture after the other. Several work side by side while the level is being built. */
import type { MaterialId } from '../contracts.ts';
import { paintLayer, paintScenery, SCENERY, type SceneryId } from './pictures.ts';

export type Order = MaterialId | SceneryId;
export interface Painted { id: Order; bytes: Uint8Array<ArrayBuffer> }

self.onmessage = ({ data: ids }: MessageEvent<Order[]>) => {
  // Said only with the list in hand: until then the browser still needs the main thread to pass it on.
  postMessage('here');
  for (const id of ids) {
    const bytes = id in SCENERY ? paintScenery(id as SceneryId) : paintLayer(id as MaterialId);
    postMessage({ id, bytes } satisfies Painted, { transfer: [bytes.buffer] });
  }
  self.close();
};
