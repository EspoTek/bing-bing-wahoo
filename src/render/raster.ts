/**
 * How many lines the television has. The picture is drawn small, and every pixel of it becomes a square of `pixel` x `pixel` real ones: always a whole number, because
 * scanlines that do not fall on the screen's own pixels in the same way all over beat with them. Pure arithmetic; both the renderer and whatever is drawn flat go by it.
 */
export interface Raster {
  /** The canvas, in its own pixels, and how big it is on the page (CSS pixels): exactly as many as the screen has there, or a whole fraction of them. */
  canvasWidth: number; canvasHeight: number; cssWidth: number; cssHeight: number;
  /** The small picture. The last column and row may hang over the edge a little. */
  width: number; height: number;
  /** Canvas pixels per pixel of the picture. */
  pixel: number;
  /** Pixels of the picture per pixel of what is drawn flat on it (counters, menu). */
  art: number;
}

/** What it looks best with, where there is a choice; what a scanline needs to be one; and the least that the largest page of the menu needs. */
const LINES = 360, LINE = 3, LEAST = { width: 334, height: 236 };
const fits = (width: number, height: number): number => Math.max(1, Math.floor(Math.min(width / LEAST.width, height / LEAST.height)));
/** A canvas higher than this is no better to look at, only slower. One at least as high as HALVED still makes a good television at half the size. */
const TALLEST = 2160, HALVED = 1400;

/**
 * resolution: SHARPNESS, 0.25..1, 0.5 being LINES. slower: steps down that this machine needs (pace.ts). The first is a canvas of half the size, if it is a big one, because most of
 * the work is in the tube; every other one is thicker lines, until the menu no longer fits.
 */
export function raster(windowWidth: number, windowHeight: number, density: number, resolution: number, slower: number): Raster {
  const screenWidth = Math.round(windowWidth * density), screenHeight = Math.round(windowHeight * density), most = Math.ceil(screenHeight / TALLEST);
  const halve = slower > 0 && screenHeight / most >= HALVED, shrink = most * (halve ? 2 : 1), thicker = slower - (halve ? 1 : 0);
  const canvasWidth = Math.max(1, Math.floor(screenWidth / shrink)), canvasHeight = Math.max(1, Math.floor(screenHeight / shrink));
  const best = Math.max(LINE, Math.round(canvasHeight / LINES)), pixel = Math.min(fits(canvasWidth, canvasHeight), Math.max(2, Math.round((best * 0.5) / resolution)) + thicker);
  const width = Math.ceil(canvasWidth / pixel), height = Math.ceil(canvasHeight / pixel);
  return { canvasWidth, canvasHeight, cssWidth: (canvasWidth * shrink) / density, cssHeight: (canvasHeight * shrink) / density, width, height, pixel, art: fits(width, height) };
}
