/**
 * A small software renderer for the level: look at it in seconds, without a browser.
 *
 *   node tools/level-picture.ts map [x0,z0,x1 [highest y]]     shots/map.png: from above, stars (yellow, pink in other universes), people (red), crates, platforms, coins
 *   node tools/level-picture.ts view name x,y,z tx,ty,tz       shots/view-name.png: from there to there
 *   node tools/level-picture.ts all [name name...]             the map and the standard views (VIEWS in level-shots.mjs)
 *   node tools/level-picture.ts stats                          triangles by district and material
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import type { LevelData, LevelMesh, Vec3 } from '../src/contracts.ts';
import { VIEWS } from './level-shots.mjs';

const COLOURS: Record<string, number> = { // averages of render/textures.ts
  grass: 0x66862a, grassDark: 0x29532e, dirt: 0x67482c, sand: 0xd1b377, rock: 0x7f7973, cliff: 0x986c41, snow: 0xecf1f6, ice: 0x8fcde2, lava: 0xde6324, brick: 0xb19b7e, brickRed: 0x7b4a3d, plaster: 0xddd9c4, plasterPink: 0xd6978c, planks: 0x8e6133, log: 0x764e27, roof: 0x97492c, thatch: 0x94793a, concrete: 0x9b9c94, concreteDark: 0x4b4b4b, devOrange: 0xe37a24, devGrey: 0x7b7b7f, metal: 0xa2abaf, rust: 0x7a543d, hazard: 0x7e6718, tiles: 0xc6cabc, tilesDark: 0x2b3f39, carpet: 0x31204c, marble: 0xe0dcda, gold: 0xd7ac40, glass: 0x99c5ca, bark: 0x5c4024, leaves: 0x346526, cardboard: 0xae8859, flesh: 0xd78d7b, gum: 0xeb93a8, teeth: 0xcd8e78, cheese: 0xe2b533, rubber: 0x3c3a46, conveyor: 0x625e51, screen: 0x48535b, wallpaper: 0xa98133, pizza: 0xd18f49, flag: 0x998164,
};
const t0 = performance.now();
const { buildLevel } = await import('../src/level/index.ts');
const t1 = performance.now();
const perDistrict: string[] = []; let lastTris = 0, lastDrawn = 0, lastTime = performance.now();
const level: LevelData = buildLevel((name, w) => { const now = performance.now(), t = w.tris.length, d = w.meshes().reduce((s, m) => s + m.indices.length / 3, 0); perDistrict.push(`${name} ${t - lastTris}/${d - lastDrawn} ${(now - lastTime).toFixed(0)}ms`); lastTris = t; lastDrawn = d; lastTime = performance.now(); });
console.log(`import ${(t1 - t0).toFixed(0)} ms, build ${(performance.now() - t1).toFixed(0)} ms`);
const platforms: { m: LevelMesh; at: Vec3; yaw: number }[] = level.entities.flatMap(e => (e.kind === 'platform' ? e.meshes.map(m => ({ m, at: e.pos, yaw: e.yaw ?? 0 })) : []));

function png(path: string, w: number, h: number, rgb: Uint8Array): void {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const chunk = (type: string, data: Buffer): Buffer => {
    const b = Buffer.concat([Buffer.from(type), data]); let c = 0xffffffff;
    for (const x of b) c = crcT[(c ^ x) & 255]! ^ (c >>> 8);
    const l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(data.length); e.writeUInt32BE((c ^ 0xffffffff) >>> 0); return Buffer.concat([l, b, e]);
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 5 })), chunk('IEND', Buffer.alloc(0))]));
  console.log(path);
}

type Tri = { p: [number, number, number][]; c: [number, number, number] };
const L = (() => { const l = [0.45, 0.8, 0.4], k = Math.hypot(...l); return l.map(x => x / k); })();
function* triangles(): Generator<Tri> {
  const all = [...level.meshes.map(m => ({ m, at: { x: 0, y: 0, z: 0 }, yaw: 0 })), ...platforms];
  for (const { m, at, yaw } of all) {
    const base = COLOURS[m.material]!, r = base >> 16, g = (base >> 8) & 255, b = base & 255, cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (let i = 0; i < m.indices.length; i += 3) {
      const p: [number, number, number][] = []; let cr = 0, cg = 0, cb = 0, lit = 0, u = 0, v = 0;
      for (let k = 0; k < 3; k++) {
        const j = m.indices[i + k]!, x = m.positions[j * 3]!, y = m.positions[j * 3 + 1]!, z = m.positions[j * 3 + 2]!;
        p.push([at.x + x * cs + z * sn, at.y + y, at.z - x * sn + z * cs]);
        cr += m.colors[j * 3]! / 3; cg += m.colors[j * 3 + 1]! / 3; cb += m.colors[j * 3 + 2]! / 3;
        lit += Math.max(0, m.normals[j * 3]! * L[0]! + m.normals[j * 3 + 1]! * L[1]! + m.normals[j * 3 + 2]! * L[2]!) / 3; u += m.uvs[j * 2]!; v += m.uvs[j * 2 + 1]!;
      }
      const s = 0.5 + 0.55 * lit;
      yield { p, c: [r * cr * s, g * cg * s, b * cb * s] };
    }
  }
}

function view(name: string, from: number[], to: number[], w = 960, h = 540, fov = 60): void {
  const rgb = new Uint8Array(w * h * 3), zb = new Float32Array(w * h).fill(Infinity);
  const n3 = (a: number[]) => { const l = Math.hypot(...a); return a.map(x => x / l); };
  const f = n3([to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!]), r = n3([-f[2]!, 0, f[0]!]);
  const u = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!], k = h / 2 / Math.tan(fov * Math.PI / 360);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const up = ((h / 2 - y) / k * u[1]! + f[1]!), t = Math.max(0, Math.min(1, up * 1.6)), i = (y * w + x) * 3;
    rgb[i] = 190 - 90 * t; rgb[i + 1] = 215 - 60 * t; rgb[i + 2] = 240 - 10 * t;
  }
  const near = 12;
  for (const { p, c } of triangles()) {
    let cam = p.map(q => { const d = [q[0] - from[0]!, q[1] - from[1]!, q[2] - from[2]!]; return [d[0]! * r[0]! + d[1]! * r[1]! + d[2]! * r[2]!, d[0]! * u[0]! + d[1]! * u[1]! + d[2]! * u[2]!, d[0]! * f[0]! + d[1]! * f[1]! + d[2]! * f[2]!]; });
    if (cam.every(q => q[2]! < near)) continue;
    if (cam.some(q => q[2]! < near)) {
      const out: number[][] = [];
      cam.forEach((a, i) => { const b = cam[(i + 1) % cam.length]!; if (a[2]! >= near) out.push(a); if ((a[2]! >= near) !== (b[2]! >= near)) { const t = (near - a[2]!) / (b[2]! - a[2]!); out.push(a.map((x, j) => x + (b[j]! - x) * t)); } });
      cam = out;
    }
    const s = cam.map(q => [w / 2 + q[0]! / q[2]! * k, h / 2 - q[1]! / q[2]! * k, 1 / q[2]!]);
    for (let i = 1; i + 1 < s.length; i++) raster(s[0]!, s[i]!, s[i + 1]!, c);
  }
  function raster(a: number[], b: number[], c: number[], col: number[]): void {
    const area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!);
    if (area >= 0) return; // back face (screen y is down)
    const x0 = Math.max(0, Math.floor(Math.min(a[0]!, b[0]!, c[0]!))), x1 = Math.min(w - 1, Math.ceil(Math.max(a[0]!, b[0]!, c[0]!)));
    const y0 = Math.max(0, Math.floor(Math.min(a[1]!, b[1]!, c[1]!))), y1 = Math.min(h - 1, Math.ceil(Math.max(a[1]!, b[1]!, c[1]!)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const e0 = ((b[0]! - px) * (c[1]! - py) - (b[1]! - py) * (c[0]! - px)) / area, e1 = ((c[0]! - px) * (a[1]! - py) - (c[1]! - py) * (a[0]! - px)) / area, e2 = 1 - e0 - e1;
      if (e0 < 0 || e1 < 0 || e2 < 0) continue;
      const d = 1 / (e0 * a[2]! + e1 * b[2]! + e2 * c[2]!), i = y * w + x;
      if (d >= zb[i]!) continue;
      zb[i] = d;
      const g = Math.min(0.62, d / 42000);
      rgb[i * 3] = Math.min(255, col[0]!) * (1 - g) + 185 * g; rgb[i * 3 + 1] = Math.min(255, col[1]!) * (1 - g) + 210 * g; rgb[i * 3 + 2] = Math.min(255, col[2]!) * (1 - g) + 238 * g;
    }
  }
  // Water: one see-through sheet per box.
  for (const q of level.waters) {
    const y0 = q.surfaceY; if (from[1]! < y0) continue;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = (x + 0.5 - w / 2) / k, sy = (h / 2 - y - 0.5) / k, dy = sx * r[1]! + sy * u[1]! + f[1]!;
      if (dy >= 0) continue;
      const d = (from[1]! - y0) / -dy, X = from[0]! + (sx * r[0]! + sy * u[0]! + f[0]!) * d, Z = from[2]! + (sx * r[2]! + sy * u[2]! + f[2]!) * d, i = y * w + x;
      if (X < q.minX || X > q.maxX || Z < q.minZ || Z > q.maxZ || d > zb[i]!) continue;
      rgb[i * 3] = rgb[i * 3]! * 0.35 + 45 * 0.65; rgb[i * 3 + 1] = rgb[i * 3 + 1]! * 0.35 + 140 * 0.65; rgb[i * 3 + 2] = rgb[i * 3 + 2]! * 0.35 + 180 * 0.65;
    }
  }
  // Stars and people, as markers with depth.
  for (const e of level.entities) {
    if (e.kind === 'platform') continue;
    const d = [e.pos.x - from[0]!, e.pos.y - from[1]!, e.pos.z - from[2]!], z = d[0]! * f[0]! + d[1]! * f[1]! + d[2]! * f[2]!;
    if (z < near) continue;
    const X = w / 2 + (d[0]! * r[0]! + d[1]! * r[1]! + d[2]! * r[2]!) / z * k, Y = h / 2 - (d[0]! * u[0]! + d[1]! * u[1]! + d[2]! * u[2]!) / z * k;
    const size = { star: 75, coin: 22, crate: 50, npc: 60, cannon: 70 }[e.kind], col = { star: [255, 240, 0], coin: [255, 180, 0], crate: [170, 110, 40], npc: [255, 0, 90], cannon: [20, 20, 20] }[e.kind];
    const R = Math.max(e.kind === 'coin' ? 0.6 : 1.6, size / z * k), lift = e.kind === 'npc' || e.kind === 'crate' || e.kind === 'cannon' ? R : 0;
    for (let y = Math.max(0, Math.round(Y - lift - R)); y <= Math.min(h - 1, Y - lift + R); y++) for (let x = Math.max(0, Math.round(X - R)); x <= Math.min(w - 1, X + R); x++) {
      if (e.kind === 'star' ? Math.abs(x - X) + Math.abs(y - Y) > R : Math.hypot(x - X, y - Y + lift) > R) continue;
      const i = y * w + x; if (zb[i]! < z - size) continue;
      const u2 = e.kind === 'star' && e.universe ? [255, 60, 255] : col; rgb[i * 3] = u2[0]!; rgb[i * 3 + 1] = u2[1]!; rgb[i * 3 + 2] = u2[2]!;
    }
  }
  png(`shots/view-${name}.png`, w, h, rgb);
}

function map(size = 1300, box = [-15000, -15000, 15000], maxY = Infinity, name = 'map'): void {
  const [bx, bz, bx1] = box as [number, number, number], k = size / (bx1 - bx), rgb = new Uint8Array(size * size * 3), zb = new Float32Array(size * size).fill(-1e9);
  for (const { p, c } of triangles()) {
    if (p.some(q => q[1] > maxY)) continue;
    const s = p.map(q => [(q[0] - bx) * k, (q[2] - bz) * k, q[1]]), [a, b, d] = s as [number[], number[], number[]];
    const area = (b[0]! - a[0]!) * (d[1]! - a[1]!) - (b[1]! - a[1]!) * (d[0]! - a[0]!);
    if (area >= 0) continue; // faces down or edge on
    const x0 = Math.max(0, Math.floor(Math.min(a[0]!, b[0]!, d[0]!))), x1 = Math.min(size - 1, Math.ceil(Math.max(a[0]!, b[0]!, d[0]!))), y0 = Math.max(0, Math.floor(Math.min(a[1]!, b[1]!, d[1]!))), y1 = Math.min(size - 1, Math.ceil(Math.max(a[1]!, b[1]!, d[1]!)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const e0 = ((b[0]! - x - 0.5) * (d[1]! - y - 0.5) - (b[1]! - y - 0.5) * (d[0]! - x - 0.5)) / area, e1 = ((d[0]! - x - 0.5) * (a[1]! - y - 0.5) - (d[1]! - y - 0.5) * (a[0]! - x - 0.5)) / area, e2 = 1 - e0 - e1;
      if (e0 < 0 || e1 < 0 || e2 < 0) continue;
      const Y = e0 * a[2]! + e1 * b[2]! + e2 * d[2]!, i = y * size + x; if (Y <= zb[i]!) continue; zb[i] = Y;
      const h = 0.85 + Math.min(0.35, Y / 14000), wet = Y < 0 ? 0.6 : 0;
      rgb[i * 3] = Math.min(255, c[0] * h) * (1 - wet) + 30 * wet; rgb[i * 3 + 1] = Math.min(255, c[1] * h) * (1 - wet) + 90 * wet; rgb[i * 3 + 2] = Math.min(255, c[2] * h) * (1 - wet) + 160 * wet;
    }
  }
  const dot = (x: number, z: number, R: number, col: number[]) => { const X = (x - bx) * k, Y = (z - bz) * k; for (let j = Math.floor(Y - R); j <= Y + R; j++) for (let i = Math.floor(X - R); i <= X + R; i++) if (i >= 0 && j >= 0 && i < size && j < size && Math.hypot(i - X, j - Y) <= R) { const q = (j * size + i) * 3; rgb[q] = col[0]!; rgb[q + 1] = col[1]!; rgb[q + 2] = col[2]!; } };
  for (const q of level.waters.slice(0, -1)) for (let t = 0; t <= 200; t++) { const a = t / 200; for (const [x, z] of [[q.minX + (q.maxX - q.minX) * a, q.minZ], [q.minX + (q.maxX - q.minX) * a, q.maxZ], [q.minX, q.minZ + (q.maxZ - q.minZ) * a], [q.maxX, q.minZ + (q.maxZ - q.minZ) * a]] as const) dot(x, z, 0.8, [0, 60, 255]); }
  for (const e of level.entities) if (e.kind === 'coin') dot(e.pos.x, e.pos.z, 1.4, [255, 190, 0]);
  for (const e of level.entities) if (e.kind === 'crate') dot(e.pos.x, e.pos.z, 2.2, [90, 50, 10]); else if (e.kind === 'npc') dot(e.pos.x, e.pos.z, 3.2, [255, 0, 90]); else if (e.kind === 'platform') dot(e.pos.x, e.pos.z, 3.2, [0, 0, 0]); else if (e.kind === 'cannon') dot(e.pos.x, e.pos.z, 3.6, [40, 40, 40]);
  for (const e of level.entities) if (e.kind === 'star') { dot(e.pos.x, e.pos.z, 6, [0, 0, 0]); dot(e.pos.x, e.pos.z, 4.6, e.universe ? [255, 80, 255] : [255, 245, 0]); }
  dot(level.spawn.pos.x, level.spawn.pos.z, 5, [255, 0, 0]);
  png(`shots/${name}.png`, size, size, rgb);
}

function stats(): void {
  const drawn = level.meshes.reduce((s, m) => s + m.indices.length / 3, 0), moving = platforms.reduce((s, p) => s + p.m.indices.length / 3, 0);
  console.log(`drawn ${drawn} + ${moving} moving, collision ${level.tris.length} + ${level.entities.reduce((s, e) => s + (e.kind === 'platform' ? e.tris.length : 0), 0)}, meshes ${level.meshes.length}`);
  console.log('collision/drawn: ' + perDistrict.join(', '));
  const by = new Map<string, number>(); for (const m of level.meshes) by.set(m.material, (by.get(m.material) ?? 0) + m.indices.length / 3);
  console.log([...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
  const kinds = new Map<string, number>(); for (const e of level.entities) kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1);
  console.log([...kinds].map(([k, n]) => `${k} ${n}`).join(', '));
}

const [cmd = 'map', ...args] = process.argv.slice(2);
if (cmd === 'map') { const b = args[0]?.split(',').map(Number); map(1300, b, args[1] ? Number(args[1]) : Infinity, b ? 'map-part' : 'map'); }
else if (cmd === 'view') view(args[0]!, args[1]!.split(',').map(Number), args[2]!.split(',').map(Number));
else if (cmd === 'all') { map(); for (const [name, [from, to]] of Object.entries(VIEWS)) if (args.length === 0 || args.includes(name)) view(name, from, to); }
stats();
