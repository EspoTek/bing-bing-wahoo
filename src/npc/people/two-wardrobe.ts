/** Hair and clothes of the gulper, thief, screamer, belly and watcher, on top of character/kit's wardrobe and three-wardrobe.ts. */
import { lerp } from '../../math.ts';
import { onHead, type Figure, type V3, type Weights } from '../../character/kit/index.ts';

/** A cap of hair (or a bandage, or a tea towel) that fits the skull, down to `line(azimuth)`, elevation in radians. Azimuth: 0 = face, + = own left. */
export function hairCap(f: Figure, options: { line: (az: number) => number; off: number; tile: string; segs?: number; rows?: number; shape?: (az: number, t: number) => number }): void {
  const { line, off, tile, segs = 18, rows = 5, shape = () => 1 } = options, { builder: b, spec: { head } } = f, w: Weights = [['head', 1]];
  b.newGroup();
  const grid: number[][] = [];
  for (let i = 0; i <= rows; i++) grid.push(Array.from({ length: segs + 1 }, (_, j) => {
    const az = Math.PI + (j / segs) * Math.PI * 2, t = i / rows, el = lerp(line(az), Math.PI / 2, t), p = onHead(head, az, el, (i === 0 ? off * 0.2 : off) * shape(az, t));
    return b.vertex(...p, tile, j / segs, t, w, i === 0 ? 0.6 : lerp(0.85, 1, t));
  }));
  for (let i = 0; i < rows; i++) for (let j = 0; j < segs; j++) {
    const p = grid[i]![j]!, q = grid[i]![j + 1]!, r = grid[i + 1]![j + 1]!, s = grid[i + 1]![j]!;
    b.triangle(p, q, r); if (i < rows - 1) b.triangle(p, r, s);
  }
}

/** Sleeves over the upper part of the arms: `to` = how far down, 1 the elbow, 2 the wrist. Radii relative to the arm's own. */
export function sleeves(f: Figure, options: { to: number; top: number; cuff: number; tile: string }): void {
  const { to, top, cuff, tile } = options, b = f.body, y = b.shoulder.y, [r0, r1, r2] = b.arm.r;
  for (const [s, side] of [[1, 'L'], [-1, 'R']] as const) {
    const x0 = b.shoulder.x, x1 = x0 + b.arm.upper, x2 = x1 + b.arm.fore, xAt = (t: number) => (t < 1 ? lerp(x0, x1, t) : lerp(x1, x2, t - 1)), rAt = (t: number) => (t < 1 ? lerp(r0, r1, t) : lerp(r1, r2, t - 1));
    const at = (t: number, k: number) => ({ at: [s * xAt(t), y, 0] as V3, r: rAt(Math.max(t, 0)) * k });
    const ts = [-0.1, 0.12, 0.45, 0.8, 1, 1.2, 1.6, 2].filter(t => t < to - 0.08);
    f.builder.tube([...ts.map(t => at(t, lerp(top, cuff, Math.max(t, 0) / to))), at(to, cuff), at(to - 0.01, cuff * 0.72)], [0, 1, 0],
      x => { const d = Math.abs(x), k0 = Math.min(1, Math.max(0, (d - x0 + 0.05) / 0.11)), k1 = Math.min(1, Math.max(0, (d - x1) / 0.11 + 0.5)); return [['chest', 1 - k0], [`arm${side}`, k0 * (1 - k1)], [`fore${side}`, k0 * k1]]; }, { tile, segs: 8 });
  }
}
