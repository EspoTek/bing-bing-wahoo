/** What the hero is made of: shape, paint, clothes. */
import {
  basicTiles, blotches, boot, coneHat, faceSmudges, faceUV, fistBones, fists, hairFringe, hairs, hatBones, moustache, moustacheBones, note, noteBones, onHead, shorts, sock, speckle, stain, tailBones, vest,
  type BodySpec, type FigureSpec, type HeadSpec, type MoustacheShape, type Painter, type TileSet,
} from '../kit/index.ts';

const SKIN = '#e59a72', SKIN_SPOTS = ['#d9704f', '#f3bd92', '#c9785a', '#e8855f', '#f0a98a'];
const skin = blotches(SKIN, SKIN_SPOTS, { count: 50, alpha: 0.35, grain: 0.07 });

const body: BodySpec = {
  hips: 0.41, spine: 0.52, chest: 0.72, neck: 0.9, head: 0.955,
  torso: [
    { y: 0.335, rx: 0.1, rz: 0.1 }, { y: 0.36, rx: 0.165, rz: 0.145 }, { y: 0.395, rx: 0.215, rz: 0.19, z: 0.003 }, { y: 0.44, rx: 0.245, rz: 0.22, z: 0.008 }, { y: 0.51, rx: 0.285, rz: 0.265, z: 0.034 }, { y: 0.585, rx: 0.298, rz: 0.285, z: 0.044 },
    { y: 0.66, rx: 0.28, rz: 0.26, z: 0.03 }, { y: 0.735, rx: 0.252, rz: 0.212, z: 0.01 }, { y: 0.81, rx: 0.23, rz: 0.178, z: -0.006 }, { y: 0.875, rx: 0.195, rz: 0.15, z: -0.01 },
    { y: 0.92, rx: 0.13, rz: 0.12, z: 0 }, { y: 0.955, rx: 0.105, rz: 0.105, z: 0.01 }, { y: 1.02, rx: 0.1, rz: 0.1, z: 0.015 },
  ],
  bum: { y: 0.415, size: 0.16 }, belly: 0.575,
  shoulder: { x: 0.215, y: 0.84 }, arm: { upper: 0.2, fore: 0.2, r: [0.062, 0.048, 0.046] }, hand: 1.5,
  hip: 0.105, knee: 0.225, ankle: 0.09, leg: [0.078, 0.052, 0.045],
};

const head: HeadSpec = {
  centre: [0, 1.165, 0.035], radii: [0.262, 0.268, 0.242],
  lumps: [
    { az: 0.85, el: -0.62, amp: 0.2, sharp: 2.6 }, { az: -0.85, el: -0.66, amp: 0.17, sharp: 2.4 }, // jowls
    { az: 0, el: -1.05, amp: 0.12, sharp: 3 }, // chin
    { az: 0.5, el: 1.05, amp: 0.1, sharp: 2.5 }, // the bump his mother mentioned
    { az: 0, el: 0.42, amp: 0.06, sharp: 5 }, // brow ridge
    { az: 1.45, el: 0.32, amp: -0.1, sharp: 3 }, { az: -1.45, el: 0.36, amp: -0.08, sharp: 3 }, // pinched temples
    { az: Math.PI, el: -0.6, amp: 0.13, sharp: 3 }, // neck roll
  ],
  mouthEl: -0.5, jawDrop: 0.3,
  teeth: { top: 12, bottom: 10, gold: [4], missing: [8] },
  lipTint: [0.86, 0.5, 0.52],
};

// He is some fifty lines tall on the television, his head fifteen: few features, and large.
const eyes = { az: 0.62, el: 0.21, r: 0.094 };
const nose = { el: -0.04, length: 0.185, r: 0.06, droop: 0.3, nail: true };

/** The tips stick out past his cheeks: most people only ever see him from behind. */
const stacheShape: MoustacheShape = {
  path: [{ out: 0.012, down: 0, back: 0, r: 0.036 }, { out: 0.095, down: 0.022, back: 0.012, r: 0.06 }, { out: 0.235, down: 0.085, back: 0.075, r: 0.052 }, { out: 0.42, down: 0.13, back: 0.1, r: 0.012 }],
};
const NOTE = { top: 0.875, long: 0.31 };
const EARS = { az: 1.62, el: -0.03, size: 1.45, flare: 0.85 };
const HAT = { height: 0.47, lean: [-0.09, 0.12] as const, count: 3 };

// ---------------------------------------------------------------- paint

const facePaint: Painter = (ctx, w, h, random) => {
  blotches(SKIN, SKIN_SPOTS, { count: 70, size: 0.09, alpha: 0.4, grain: 0.06 })(ctx, w, h, random);
  const at = (az: number, el: number): [number, number] => { const [u, v] = faceUV(head.mouthEl, az, el); return [u * w, (1 - v) * h]; };
  // Drinker's cheeks, tired sockets, a shiny forehead.
  faceSmudges(ctx, w, h, head.mouthEl, [[0.8, -0.2, 0.11, '#d9382e', 0.55], [eyes.az, 0.02, 0.07, '#7a3d5a', 0.6], [eyes.az, 0.42, 0.06, '#9a4a48', 0.4], [0.1, 0.75, 0.09, '#ffe2c0', 0.4]]);
  // Three days of stubble round the mouth, over the chin and jowls.
  for (let i = 0; i < 1700; i++) {
    const az = (random() - 0.5) * 2.9, el = -0.32 - random() * 0.75, k = 1 - Math.abs(az) / 1.5;
    if (random() > k + 0.25) continue;
    const [x, y] = at(az, el);
    ctx.globalAlpha = 0.25 + random() * 0.4; ctx.fillStyle = random() < 0.8 ? '#4a3a3c' : '#8d8580'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  // Hair stuck round the back of an otherwise bald head.
  for (let i = 0; i < 1500; i++) {
    const az = (random() < 0.5 ? 1 : -1) * (1.3 + random() * 1.85), el = 0.32 - random() * 0.75 - (Math.abs(az) < 1.55 ? random() * 0.3 : 0), [x, y] = at(az, el);
    ctx.globalAlpha = 0.7; ctx.strokeStyle = random() < 0.7 ? '#3a2418' : '#6b4a35'; ctx.lineWidth = 1.4;
    const [x2, y2] = at(az + (random() - 0.5) * 0.1, el - 0.13);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
  }
  // Three hairs combed over, a wart, a plaster-shaped tan line, veins.
  ctx.globalAlpha = 0.9; ctx.strokeStyle = '#3a2418'; ctx.lineWidth = 1;
  for (const o of [0, 0.07, 0.15]) { ctx.beginPath(); for (let t = 0; t <= 1; t += 0.1) ctx.lineTo(...at(1.3 - t * 2.4, 0.95 + o + Math.sin(t * 3) * 0.12)); ctx.stroke(); }
  const [wx, wy] = at(-0.42, -0.28);
  ctx.globalAlpha = 1; ctx.fillStyle = '#7b3b2e'; ctx.fillRect(wx - 2, wy - 2, 4, 4); ctx.fillStyle = '#c0705a'; ctx.fillRect(wx - 2, wy - 2, 2, 2);
  ctx.strokeStyle = '#b8433f'; ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) { let az = s * (0.55 + random() * 0.4), el = -0.12 - random() * 0.15; ctx.beginPath(); for (let k = 0; k < 5; k++) { ctx.lineTo(...at(az, el)); az += (random() - 0.5) * 0.12; el += (random() - 0.5) * 0.09; } ctx.stroke(); }
  ctx.globalAlpha = 1;
};


const torsoPaint: Painter = (ctx, w, h, random) => {
  skin(ctx, w, h, random);
  const y0 = 0.335, y1 = 1.02, Y = (y: number) => (1 - (y - y0) / (y1 - y0)) * h;
  // Singlet: grey-white, ribbed, scooped at the neck, too short for the belly.
  ctx.fillStyle = '#ddd8bd';
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) { const u = i / 40, front = Math.exp(-Math.pow((u - 0.5) / 0.13, 2)); ctx.lineTo(u * w, Y(0.565 - front * 0.03 + Math.sin(i * 1.7) * 0.006)); }
  for (let i = 40; i >= 0; i--) { const u = i / 40, front = Math.exp(-Math.pow((u - 0.5) / 0.1, 2)); ctx.lineTo(u * w, Y(0.885 - front * 0.085)); }
  ctx.closePath(); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.globalAlpha = 0.14; ctx.fillStyle = '#6b6450';
  for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
  ctx.globalAlpha = 1;
  // Sweat, mustard, gravy, something red.
  for (const [u, y, r, c, a] of [[0.5, 0.79, 15, '#b9a45c', 0.5], [0.28, 0.8, 13, '#b5a35f', 0.55], [0.72, 0.8, 13, '#b5a35f', 0.55], [0.44, 0.63, 8, '#7a4a1c', 0.8], [0.57, 0.7, 5, '#d8a312', 0.95], [0.6, 0.58, 6, '#a3261b', 0.75], [0.47, 0.55, 4, '#7a4a1c', 0.8], [0.02, 0.75, 16, '#b9a45c', 0.4]] as const) stain(ctx, u * w, Y(y), r, c, random, a);
  ctx.restore();
  ctx.strokeStyle = '#8f8763'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = 0; i <= 40; i++) { const u = i / 40, front = Math.exp(-Math.pow((u - 0.5) / 0.1, 2)); ctx.lineTo(u * w, Y(0.885 - front * 0.085)); }
  ctx.stroke();
  // Chest hair climbing out, belly hair under the hem, navel.
  hairs(ctx, 0.41 * w, Y(0.94), 0.18 * w, Y(0.8) - Y(0.94), 120, 5, '#3a2418', random, 0.1);
  hairs(ctx, 0.45 * w, Y(0.535), 0.1 * w, Y(0.44) - Y(0.535), 40, 4, '#3a2418', random);
  ctx.fillStyle = '#6e2f22'; ctx.beginPath(); ctx.ellipse(0.5 * w, Y(0.502), 3.5, 2.5, 0, 0, 7); ctx.fill();
};

/** The back of the shorts: they have slipped. */
const cheekPaint: Painter = (ctx, w, h, random) => {
  tiles.shorts!.paint(ctx, w, h, random);
  skin(ctx, w, h * 0.36, random);
  const shade = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.4); shade.addColorStop(0, 'transparent'); shade.addColorStop(1, '#9a3c2c'); ctx.fillStyle = shade; ctx.fillRect(0, h * 0.2, w, h * 0.16);
  hairs(ctx, 0, h * 0.05, w, h * 0.25, 16, 3, '#5a3524', random);
  ctx.fillStyle = '#e9e4cf'; ctx.fillRect(0, h * 0.36, w, 4); ctx.fillStyle = '#05595c'; ctx.fillRect(0, h * 0.36 + 4, w, 1);
};

/** Stuck to his back by persons unknown. He has not been told. */
const notePaint: Painter = (ctx, w, h) => {
  ctx.fillStyle = '#f6f4e6'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c4a45c'; ctx.fillRect(w * 0.25, 0, w * 0.5, h * 0.14);
  ctx.strokeStyle = ctx.fillStyle = '#1c1c3c'; ctx.lineWidth = w * 0.075; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.56, w * 0.38, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(w * 0.36, h * 0.47, w * 0.07, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(w * 0.66, h * 0.45, w * 0.07, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w * 0.26, h * 0.6); ctx.quadraticCurveTo(w * 0.5, h * 0.78, w * 0.76, h * 0.58); ctx.stroke();
  ctx.fillStyle = '#e8304c'; ctx.beginPath(); ctx.ellipse(w * 0.58, h * 0.76, w * 0.11, h * 0.12, 0, 0, 7); ctx.fill();
};

const vestPaint: Painter = (ctx, w, h, random) => {
  blotches('#ff5e00', ['#ff8a1e', '#f04c00', '#ff7a10'], { count: 30, alpha: 0.35, grain: 0.05 })(ctx, w, h, random);
  const band = (x: number, y: number, bw: number, bh: number) => {
    ctx.fillStyle = '#e8ff3c'; ctx.fillRect(x - 2, y - 2, bw + 4, bh + 4);
    ctx.fillStyle = '#d9dee0'; ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = '#aab4b8'; for (let i = 0; i < (bw * bh) / 8; i++) ctx.fillRect(x + random() * bw, y + random() * bh, 1, 1);
  };
  band(0, h * 0.6, w, 7);
  for (const u of [0.1, 0.35, 0.6, 0.85]) band(u * w, 0, 5, h * 0.6);
  ctx.strokeStyle = '#7a2a00'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, w, h);
  stain(ctx, w * 0.45, h * 0.25, 9, '#3d1c08', random, 0.5); stain(ctx, w * 0.2, h * 0.88, 8, '#2d2a18', random, 0.5);
  speckle(ctx, w, h, random, 0.06);
};

const tiles: TileSet = {
  ...basicTiles({
    skin: SKIN, spots: SKIN_SPOTS, hair: '#3a2115', strands: ['#1d0f08', '#6b4229', '#8a5a38', '#2a160c'], iris: '#5f8f3a', furry: 60, fur: '#5a3524',
  }),
  face: { w: 224, h: 224, paint: facePaint },
  torso: { w: 144, h: 128, paint: torsoPaint },
  vest: { w: 144, h: 96, paint: vestPaint },
  nose: { w: 48, h: 48, paint: (ctx, w, h, random) => { blotches('#e0604a', ['#d23c34', '#ee8a6c', '#c8443a'], { count: 30, alpha: 0.4 })(ctx, w, h, random); ctx.strokeStyle = '#a8463a'; ctx.globalAlpha = 0.5; for (const y of [0.42, 0.47, 0.52]) { ctx.beginPath(); ctx.moveTo(0, y * h); ctx.lineTo(w, y * h + 1); ctx.stroke(); } ctx.globalAlpha = 1; } },
  cone: { w: 64, h: 64, paint: (ctx, w, h, random) => { blotches('#ff5410', ['#ff7a2a', '#e03c00'], { count: 24, alpha: 0.4 })(ctx, w, h, random); for (const [y, t] of [[0.24, 0.17], [0.55, 0.17]] as const) { ctx.fillStyle = '#f4f2ea'; ctx.fillRect(0, y * h, w, t * h); ctx.fillStyle = '#c9c4b4'; for (let i = 0; i < 40; i++) ctx.fillRect(random() * w, (y + random() * t) * h, 2, 1); } hairs(ctx, 0, 0, w, h, 14, 10, '#3a1a08', random, 1.2); } },
  coneFoot: { w: 32, h: 32, paint: blotches('#e84a0c', ['#5a2408', '#ff7a2a', '#3a1a08'], { count: 20, alpha: 0.35 }) },
  shorts: { w: 96, h: 48, paint: (ctx, w, h, random) => { blotches('#0b9f9c', ['#0fbdb4', '#067a80', '#22c8b8'], { count: 26, alpha: 0.35, grain: 0.06 })(ctx, w, h, random); ctx.fillStyle = '#f2efe0'; for (const u of [0.23, 0.74]) { ctx.fillRect(u * w, 0, 3, h); ctx.fillRect(u * w + 5, 0, 1.5, h); } ctx.fillStyle = '#e9e4cf'; ctx.fillRect(0, 0, w, 5); ctx.fillStyle = '#05595c'; ctx.fillRect(0, 5, w, 1); ctx.fillStyle = '#efe9d0'; ctx.fillRect(0.49 * w, 4, 1.5, 12); ctx.fillRect(0.51 * w, 4, 1.5, 15); } },
  sock: { w: 32, h: 32, paint: (ctx, w, h, random) => { blotches('#e9e6da', ['#ffffff', '#b8b09a', '#a99a72'], { count: 18, alpha: 0.4 })(ctx, w, h, random); ctx.fillStyle = '#d02525'; ctx.fillRect(0, 3, w, 3); ctx.fillStyle = '#2340b0'; ctx.fillRect(0, 9, w, 3); } },
  boot: { w: 48, h: 48, paint: (ctx, w, h, random) => { blotches('#b9803f', ['#8a5524', '#d9a260', '#6e4018'], { count: 30, alpha: 0.4 })(ctx, w, h, random); ctx.strokeStyle = '#4a2a10'; ctx.lineWidth = 1; for (let y = 16; y < 30; y += 4) { ctx.beginPath(); ctx.moveTo(w * 0.18, y); ctx.lineTo(w * 0.32, y + 3); ctx.stroke(); } } },
  cheek: { w: 48, h: 48, paint: cheekPaint },
  note: { w: 32, h: 40, paint: notePaint },
  sole: { w: 16, h: 16, paint: blotches('#3a2a1e', ['#1d140d', '#55402e'], { count: 10, alpha: 0.5 }) },
};

const stache = moustacheBones(head, nose.el, stacheShape), hat = hatBones(head, HAT), tails = tailBones(body, { top: 0.69, bottom: 0.57 }), hams = fistBones(body), paper = noteBones(body, NOTE);

export const heroLook: FigureSpec = {
  tiles, body, head,
  face: { eyes, nose, brows: { inner: 0.2, outer: 1.02, el: 0.54, r: 0.034 }, ears: EARS },
  bones: [...stache.bones, ...hat.bones, ...tails.bones, ...hams.bones, ...paper.bones],
  chains: [...stache.chains, ...hat.chains, ...tails.chains, ...paper.chains,
    ...([1, -1] as const).map(s => ({ bones: [s === 1 ? 'earL' : 'earR'], tip: onHead(head, s * EARS.az, EARS.el, 0.12), stiffness: [0.2, 0.2] as const, gravity: 0.1, drag: 0.05, wind: 0.9 })), { bones: ['noseB'], tip: [0, 1.1, 0.42], stiffness: [0.22, 0.22], gravity: 0.1, drag: 0.05, wind: 0.3 }],
  // A little light of his own: he is the most vivid thing on the island.
  material: { glow: 0.27, shine: 0.3 },
  dress(f) {
    shorts(f, { waist: 0.455, leg: 0.265, tile: 'shorts', cheekTile: 'cheek' });
    vest(f, { top: 0.905, bottom: 0.585, hem: 0.7, open: 0.62, tile: 'vest' });
    note(f, { wide: 0.29, tile: 'note' });
    fists(f, { tile: 'skin', hairTile: 'hair', nailTile: 'nail' });
    sock(f, 'L', 0.205, 'sock');
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.27, wide: 0.135, high: 0.115, shaft: 0.13, tile: 'boot', soleTile: 'sole' });
    moustache(f, stacheShape);
    hairFringe(f, { el: -0.05, count: 9, long: 0.05 });
    coneHat(f, { ...HAT, r: 0.128, foot: 0.2, tile: 'cone', footTile: 'coneFoot' });
  },
};
