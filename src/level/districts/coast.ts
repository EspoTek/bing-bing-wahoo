/** The outline of the island, its base height, the default paint of the ground, the sea, and the walls round the world. */
import { lerp, smoothstep, TAU } from '../../math.ts';
import { noise2, v } from '../geo.ts';
import { HALF, SEA_BED } from '../terrain.ts';
import type { World } from '../world.ts';

/** Coast radius by compass bearing: degrees clockwise from east as seen on the map (south is +Z). */
const COAST: readonly (readonly [number, number])[] = [
  [0, 11300], [22, 10700], [45, 12500], [68, 10700], [90, 11700], [112, 10600], [135, 11600], [155, 10500],
  [180, 11300], [205, 11900], [225, 12600], [250, 12200], [270, 12500], [295, 12300], [315, 12700], [338, 11100], [360, 11300],
];
export function coastRadius(x: number, z: number): number {
  const deg = ((Math.atan2(z, x) / TAU) * 360 + 360) % 360;
  const i = COAST.findIndex((c, k) => deg >= c[0] && deg <= COAST[k + 1]![0]), a = COAST[i]!, b = COAST[i + 1]!, t = (deg - a[0]) / (b[0] - a[0]);
  return lerp(a[1], b[1], t * t * (3 - 2 * t)) + 420 * noise2(x / 1500, z / 1500, 3) + 160 * noise2(x / 500, z / 500, 4);
}

export function land(w: World): void {
  const { land } = w;
  land.shape((x, z) => {
    const inland = coastRadius(x, z) - Math.hypot(x, z);
    if (inland < 0) return lerp(0, SEA_BED, smoothstep(0, 1700, -inland));
    const rolling = 120 * noise2(x / 1900, z / 1900, 1) + 45 * noise2(x / 800, z / 800, 2);
    return smoothstep(0, 700, inland) * 130 + smoothstep(500, 2300, inland) * (270 + rolling);
  });
  // The bottom layer of paint: everything later goes over it.
  land.paint((x, z, y, flat) => {
    if (y < 135) return { mat: 'sand' };
    if (flat < 0.66) return { mat: 'cliff' };
    if (flat < 0.8) return { mat: 'rock' };
    const n = noise2(x / 1300, z / 1300, 6) + 0.4 * noise2(x / 420, z / 420, 7);
    return n > 0.38 ? { mat: 'grassDark' } : n < -0.62 ? { mat: 'dirt', tint: [1, 0.96, 0.85] } : { mat: 'grass' };
  });
}

export function build(w: World): void {
  // The end of the world: no thickness, facing in, nothing behind it.
  const b = w.brush.with({ draw: false, invisible: true }), top = 60000, low = SEA_BED - 200;
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const at = (s: number, y: number) => v(x * HALF + z * s * HALF, y, z * HALF + x * s * HALF);
    b.face([at(-1, low), at(1, low), at(1, top), at(-1, top)], v(-x, 0, -z));
  }
}
