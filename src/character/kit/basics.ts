/** Sensible starting points: a body from a few measurements, a plain head and face, and paint for every tile a figure must have. Override what you like. */
import { blotches, hairs, type Painter, type TileSet } from './atlas.ts';
import type { BodySpec, FigureSpec } from './figure.ts';
import { faceUV, type HeadSpec } from './head.ts';
import { lerp } from '../../math.ts';

interface Measurements {
  /** Metres: ground to hip, hip to neck. The head comes on top. */
  leg: number; trunk: number;
  /** Half widths. */
  hips: number; belly: number; chest: number; neck: number;
  /** Depth of the trunk relative to its width: 1 = as the hero, 0.6 = a plank. */
  depth?: number;
  bum?: number;
  /** Length of upper arm and of forearm, and girth of all limbs relative to the hero's. */
  arm: number; girth?: number;
  hand?: number;
}
export function bodyFrom(m: Measurements): BodySpec {
  const { leg, trunk: t, hips, belly, chest, neck, depth = 1, bum = 0.16, arm, girth = 1, hand = 1.3 } = m;
  const rings: [y: number, rx: number, rz: number][] = [
    [-0.153, hips * 0.41, 1], [-0.102, hips * 0.67, 0.88], [-0.03, hips * 0.88, 0.88], [0.061, hips, 0.9], [0.204, lerp(hips, belly, 0.75), 0.93], [0.357, belly, 0.955], [0.51, belly * 0.94, 0.93],
    [0.663, lerp(belly, chest, 0.65), 0.84], [0.816, chest, 0.77], [0.949, lerp(chest, neck, 0.25), 0.77], [1.04, neck * 1.3, 0.92], [1.11, neck * 1.05, 1], [1.245, neck, 1],
  ];
  const ankle = Math.min(0.09, leg * 0.25);
  return {
    hips: leg, spine: leg + t * 0.224, chest: leg + t * 0.633, neck: leg + t, head: leg + t * 1.11,
    torso: rings.map(([y, rx, rz]) => ({ y: leg + y * t, rx, rz: rx * rz * depth, z: y > 0 && y < 0.7 ? 0.15 * belly * depth * Math.sin((y / 0.7) * Math.PI) : 0 })),
    bum: { y: leg + 0.01 * t, size: bum }, belly: leg + t * 0.337,
    shoulder: { x: chest * 0.935, y: leg + t * 0.878 }, arm: { upper: arm, fore: arm, r: [0.062 * girth, 0.048 * girth, 0.046 * girth] }, hand,
    hip: hips * 0.43, knee: lerp(ankle, leg, 0.45), ankle, leg: [0.078 * girth, 0.052 * girth, 0.045 * girth],
  };
}

/** A head sitting on a body. Half width, half height, half depth. Add lumps: that is where the character is. */
export function headFrom(body: BodySpec, w: number, h: number, d: number, more: Partial<HeadSpec> = {}): HeadSpec {
  return {
    centre: [0, body.head + h * 0.78, 0.03], radii: [w, h, d], lumps: [{ az: 0, el: -1.05, amp: 0.1, sharp: 3 }], mouthEl: -0.5, jawDrop: h * 1.1,
    teeth: { top: 12, bottom: 10 }, lipTint: [0.86, 0.5, 0.52], ...more,
  };
}

/** Eyes, nose, brows and ears in proportion to a head. */
export function faceFrom(head: HeadSpec, more: { eye?: number; eyesApart?: number; nose?: Partial<FigureSpec['face']['nose']>; brow?: number; ears?: number } = {}): FigureSpec['face'] {
  const w = head.radii[0], az = more.eyesApart ?? 0.55;
  return {
    eyes: { az, el: 0.2, r: more.eye ?? w * 0.3 },
    nose: { el: -0.04, length: w * 0.5, r: w * 0.16, droop: 0.25, nail: false, ...more.nose },
    brows: { inner: Math.max(az - 0.35, 0.14), outer: az + 0.38, el: 0.52, r: more.brow ?? w * 0.085 },
    ears: { az: 1.5, el: -0.02, size: more.ears ?? w * 4 },
  };
}

interface Palette {
  skin: string; /** Blotches in it. */ spots: readonly string[];
  hair: string; /** Strands in it. */ strands: readonly string[];
  iris: string;
  /** Body hair: how many, and what colour. */ furry?: number; fur?: string;
  /** What the trunk wears: any painter; bare skin if left out. v runs from the crotch to the neck, the front is at u = 0.5. */
  torso?: Painter;
}

/** Paint for every tile that Figure itself uses. Spread it and add or replace: `{ ...basicTiles(p), torso: {...}, hatTile: {...} }`. */
export function basicTiles(p: Palette, mouthEl = -0.5): TileSet {
  const skin = blotches(p.skin, p.spots, { count: 50, alpha: 0.35, grain: 0.07 });
  const limb: Painter = (ctx, w, h, random) => { skin(ctx, w, h, random); if (p.furry) hairs(ctx, 0, 0, w, h, p.furry, 5, p.fur ?? p.hair, random, 0.3); };
  const lid = blotches(p.spots[0]!, [p.skin, '#8a4a5a', ...p.spots], { count: 20, alpha: 0.4 });
  return {
    face: {
      w: 128, h: 128, paint: (ctx, w, h, random) => {
        blotches(p.skin, p.spots, { count: 60, size: 0.09, alpha: 0.4, grain: 0.06 })(ctx, w, h, random);
        faceSmudges(ctx, w, h, mouthEl, [[0.8, -0.2, 0.11, '#d9382e', 0.4], [0.6, 0.02, 0.07, '#7a3d5a', 0.5], [0.6, 0.42, 0.06, '#9a4a48', 0.35]]);
      },
    },
    torso: { w: 128, h: 128, paint: p.torso ?? skin },
    skin: { w: 48, h: 48, paint: skin },
    armL: { w: 48, h: 48, paint: limb }, armR: { w: 48, h: 48, paint: limb }, legL: { w: 48, h: 48, paint: limb }, legR: { w: 48, h: 48, paint: limb },
    nose: { w: 48, h: 48, paint: blotches(p.spots[0]!, [p.skin, '#d24a3c', '#c9503f'], { count: 30, alpha: 0.35 }) },
    nail: { w: 16, h: 16, paint: blotches('#f4d3bd', ['#ffffff', '#e8b0a0'], { count: 8, alpha: 0.5, grain: 0.03 }) },
    lid: { w: 32, h: 32, paint: lid },
    mouth: { w: 48, h: 48, paint: blotches('#8a1f28', ['#5c0f1a', '#c23a48', '#a82c38'], { count: 30, alpha: 0.5 }) },
    tooth: { w: 16, h: 24, paint: (ctx, w, h, random) => { blotches('#efe3b4', ['#fff6d8', '#c9ad62'], { count: 10, alpha: 0.5, grain: 0.05 })(ctx, w, h, random); ctx.fillStyle = '#a97f3a'; ctx.globalAlpha = 0.5; ctx.fillRect(0, 0, w, 4); ctx.globalAlpha = 1; } },
    gold: { w: 16, h: 16, paint: blotches('#f2b61d', ['#fff2a0', '#a86a00'], { count: 12, alpha: 0.7 }) },
    tongue: { w: 32, h: 32, paint: blotches('#d9506a', ['#f08a98', '#a82c48'], { count: 24, alpha: 0.5, grain: 0.12 }) },
    eye: {
      w: 64, h: 48, paint: (ctx, w, h, random) => {
        blotches('#f7f3e2', ['#fffdf5', '#ead9b0', '#f2c9b4'], { count: 16, alpha: 0.4, grain: 0.02 })(ctx, w, h, random);
        ctx.strokeStyle = '#d2302c'; ctx.lineWidth = 1;
        for (let i = 0; i < 26; i++) { let x = (i % 2 ? 0.04 + random() * 0.3 : 0.66 + random() * 0.3) * w, y = random() * h; ctx.globalAlpha = 0.6; ctx.beginPath(); for (let k = 0; k < 5; k++) { ctx.lineTo(x, y); x += (i % 2 ? 1 : -1) * random() * 4; y += (random() - 0.5) * 6; } ctx.stroke(); }
        ctx.globalAlpha = 1;
      },
    },
    // Rows are rings: the bottom row is the middle of the pupil.
    iris: { w: 32, h: 32, paint: (ctx, w, h) => { ctx.fillStyle = '#241a10'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = p.iris; ctx.fillRect(0, 3, w, 8); ctx.fillStyle = '#ffffff66'; for (let x = 0; x < w; x += 3) ctx.fillRect(x, 4, 1, 5); ctx.fillStyle = '#000'; ctx.fillRect(0, 11, w, h); ctx.fillStyle = '#fff'; ctx.fillRect(3, 9, 6, 9); ctx.fillRect(19, 13, 3, 4); } },
    hair: { w: 64, h: 32, paint: (ctx, w, h, random) => { ctx.fillStyle = p.hair; ctx.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.5; ctx.fillStyle = p.strands[Math.floor(random() * p.strands.length)]!; ctx.fillRect(random() * w, random() * h - 8, 1 + random(), 8 + random() * 16); } ctx.globalAlpha = 1; } },
  };
}

/** Soft spots on a face tile, on both sides: [azimuth, elevation, radius (of the tile's width), colour, strength]. */
export function faceSmudges(ctx: CanvasRenderingContext2D, w: number, h: number, mouthEl: number, spots: readonly (readonly [number, number, number, string, number])[]): void {
  for (const [az, el, r, colour, alpha] of spots) for (const s of [1, -1]) {
    const [u, v] = faceUV(mouthEl, s * az, el), x = u * w, y = (1 - v) * h, g = ctx.createRadialGradient(x, y, 0, x, y, r * w);
    g.addColorStop(0, colour); g.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(x - r * w, y - r * w, r * w * 2, r * w * 2);
  }
  ctx.globalAlpha = 1;
}

