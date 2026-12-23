/** Everything flat, put together on one canvas as big as the small picture. The renderer lays it over the world, and both go through the same tube. */
import type { Raster } from '../render/index.ts';
import { context } from './pixels.ts';

/** One thing on the glass. */
export interface Layer {
  readonly visible: boolean;
  /** It looks different from when it was last painted. */
  stale: boolean;
  /** With whole pixels only, please: `picture.art` of them to one of the drawing. */
  paint(ctx: CanvasRenderingContext2D, picture: Raster): void;
}

export class Glass {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = context(this.canvas);
  private readonly layers: readonly Layer[];
  /** From the bottom up. */
  constructor(layers: readonly Layer[]) { this.layers = layers; }

  /** What there is to lay over the picture (null: nothing), and whether it has changed. */
  update(picture: Raster): { flat: HTMLCanvasElement | null; drawn: boolean } {
    const { canvas, ctx, layers } = this, sized = canvas.width !== picture.width || canvas.height !== picture.height;
    if (sized) { canvas.width = picture.width; canvas.height = picture.height; ctx.imageSmoothingEnabled = false; }
    const drawn = sized || layers.some(l => l.stale);
    if (drawn) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const l of layers) { l.stale = false; if (l.visible) l.paint(ctx, picture); }
    }
    return { flat: layers.some(l => l.visible) ? canvas : null, drawn };
  }
}
