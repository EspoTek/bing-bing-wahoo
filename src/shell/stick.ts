/** Stick and wheel arithmetic, free of the DOM. */

/** x: right, y: forward (up on the stick). */
export interface Stick { x: number; y: number }

const INNER = 0.16;
const OUTER = 0.94;

/** Radial deadzone: the direction is kept, and the magnitude is stretched to 0..1 between the two rims. */
export function deadzone(x: number, y: number): Stick {
  const m = Math.hypot(x, y);
  if (m <= INNER) return { x: 0, y: 0 };
  const scaled = Math.min(1, (m - INNER) / (OUTER - INNER));
  return { x: (x / m) * scaled, y: (y / m) * scaled };
}

/** Four direction keys as a stick. Diagonals are no faster than straight lines. */
export function digital(left: boolean, right: boolean, up: boolean, down: boolean): Stick {
  const x = Number(right) - Number(left);
  const y = Number(up) - Number(down);
  const m = Math.hypot(x, y);
  return m > 0 ? { x: x / m, y: y / m } : { x, y };
}

/** Whichever stick is pushed further. */
export function stronger(a: Stick, b: Stick): Stick {
  return Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a;
}

/** Stick to world space, for a camera that looks along yaw: forward is (sin, cos), right is (-cos, sin). */
export function toWorld(stick: Stick, camYaw: number): { moveX: number; moveZ: number } {
  const s = Math.sin(camYaw);
  const c = Math.cos(camYaw);
  return { moveX: stick.y * s - stick.x * c, moveZ: stick.y * c + stick.x * s };
}

const NOTCH_PX = 120;
const FINE_PX = 40;
const FINE_PAUSE_MS = 200;

/**
 * Wheel movement to jump presses. A mouse notch arrives as one event of 100 to 120 px (or 3 lines) and is one press; notches
 * that the browser merged into one event are counted. Trackpads send a stream of small events: one press per 40 px.
 */
export class WheelCounter {
  private rest = 0;
  private lastAt = -Infinity;

  presses(e: { deltaX: number; deltaY: number; deltaMode: number; timeStamp: number }): number {
    // Shift is crouch, and browsers turn shift + wheel into sideways scrolling.
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const px = e.deltaMode === 0 ? delta : e.deltaMode === 1 ? delta * (NOTCH_PX / 3) : delta * NOTCH_PX;
    const fresh = Math.sign(px) !== Math.sign(this.rest) || e.timeStamp - this.lastAt > FINE_PAUSE_MS;
    this.lastAt = e.timeStamp;
    if (fresh) this.rest = 0;
    if (Math.abs(px) >= FINE_PX) {
      this.rest = 0;
      return Math.max(1, Math.round(Math.abs(px) / NOTCH_PX));
    }
    this.rest += px;
    if (Math.abs(this.rest) < FINE_PX) return 0;
    this.rest -= Math.sign(this.rest) * FINE_PX;
    return 1;
  }
}
