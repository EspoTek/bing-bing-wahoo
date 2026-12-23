/** Makes the sounds, away from the game loop. Starts at once and posts each one as it is ready. */
import { renderPlan, renderTake, type ClipId } from './clips.ts';

export interface Delivery { id: ClipId; samples: Float32Array<ArrayBuffer> }
/** Named "1/3" and so on: which share of the plan this one does. */
const [share, of] = self.name.split('/').map(Number) as [number, number];

renderPlan().forEach(([id, take], n) => {
  if (n % of !== share) return;
  const samples = renderTake(id, take);
  postMessage({ id, samples } satisfies Delivery, { transfer: [samples.buffer] });
});
