/** Has everything painted by workers while the level is being built. Nothing should be shown before `dry` is kept: the textures are blank until then. */
import type { Order, Painted } from './painter.worker.ts';
import Painter from './painter.worker.ts?worker&inline';
import { MATERIALS } from '../contracts.ts';
import { SCENERY, type SceneryId } from './pictures.ts';
import { hang, varnish } from './studio.ts';

/** Milliseconds the slow ones take, about; the rest are near USUAL. Only for sharing the work out evenly. */
const TAKES: Partial<Record<Order, number>> = { sky: 180, clouds: 100, teeth: 80, flesh: 70, gum: 65, tilesDark: 60, tiles: 50, lava: 45, pizza: 45, brick: 40, sun: 40, cliff: 40, sheet: 40, glass: 10, gold: 10, rubber: 10, flag: 10, hazard: 10, conveyor: 5, screen: 5, reflection: 5 };
const USUAL = 28;

/**
 * Puts painters to work on everything. A worker only starts when this thread lets go for a moment, so wait for `begun` before doing anything long;
 * from then on they need nobody, because each has its whole list.
 */
export function startPainting(): { begun: Promise<unknown>; dry: Promise<void> } {
  const orders: Order[] = [...MATERIALS, ...(Object.keys(SCENERY) as SceneryId[])], cost = (id: Order): number => TAKES[id] ?? USUAL;
  const hands = Math.min(6, Math.max(1, navigator.hardwareConcurrency - 2)), lists = Array.from({ length: hands }, () => ({ load: 0, ids: [] as Order[] }));
  // The longest first, each to whoever has least to do.
  for (const id of orders.toSorted((a, b) => cost(b) - cost(a))) { const l = lists.reduce((a, b) => (b.load < a.load ? b : a)); l.ids.push(id); l.load += cost(id); }
  let left = orders.length;
  const begun: Promise<void>[] = [];
  const dry = new Promise<void>((resolve, reject) => {
    for (const { ids } of lists) {
      const worker = new Painter();
      begun.push(new Promise(started => {
        worker.onmessage = ({ data }: MessageEvent<Painted | 'here'>) => {
          if (data === 'here') { started(); return; }
          hang(data.id, data.bytes);
          if (--left === 0) { varnish(); resolve(); }
        };
      }));
      worker.onerror = event => reject(new Error(`Painter: ${event.message}`));
      worker.postMessage(ids);
    }
  });
  // If they never begin, it is because something is wrong with them: that comes out here too.
  return { begun: Promise.race([Promise.all(begun), dry]), dry };
}
