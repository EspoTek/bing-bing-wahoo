/**
 * Crates. One in ten has a face on one side, and an opinion about being picked up. A copy is a crate like any other; it comes out of the first one like
 * something out of a mould, and wobbles until it has set. When the man who carries one has been standing on it for too long, it turns out that all of them have a face.
 */
import * as THREE from 'three';
import type { EntityView, FrameView } from '../../contracts.ts';
import { seeded } from '../../math.ts';
import type { JankMaterial } from '../../render/jank.ts';
import { makeJankMaterial, paintTexture, type JankOptions } from '../../render/materials.ts';
import { facets, Instances, type Corner } from '../instances.ts';
import { locate, nowhere } from '../whereabouts.ts';

/** Edge in metres; the entity's position is the middle of the bottom. */
const EDGE = 1.1;
const REACH = 130;

/** Knocked together after lunch: no two edges are parallel. From -1..1, 0..1, -1..1 to metres. */
const h = EDGE / 2;
const knocked = (x: number, y: number, z: number): [number, number, number] => [x * h * (1 + 0.025 * z - 0.02 * y), y * EDGE + 0.012 * x * z * y, z * h * (1 - 0.02 * x)];

/** Sides from the left half of the picture; beside it the lid, and below that the front of those with a face. */
function box(face: boolean): THREE.BufferGeometry {
  const quad = (c: readonly [number, number, number][], [u, v, w, l]: readonly [number, number, number, number]): Corner[] =>
    c.map((p, i) => ({ p: knocked(...p), uv: [u + ([0, 1, 1, 0][i]!) * w, v + ([0, 0, 1, 1][i]!) * l] as const }));
  const side = [0.01, 0.01, 0.48, 0.98] as const, lid = [0.505, 0.51, 0.24, 0.48] as const, front = face ? [0.505, 0.01, 0.24, 0.48] as const : side;
  return facets([
    quad([[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], front), quad([[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], side),
    quad([[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], side), quad([[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], side),
    quad([[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], lid), quad([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], lid),
  ]);
}

/** The one that is being ridden and has had enough: every board on its own, so that they can bend. */
class Strained {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, JankMaterial>;
  /** Corner by corner: where it is while nothing is the matter (-1..1, 0..1, -1..1), which way its side faces, and which board it is on. */
  private readonly rest: { x: number; y: number; z: number; nx: number; nz: number; board: number }[] = [];
  private readonly looks: Record<'alarmed' | 'dignified', THREE.Texture>;

  constructor(alarmed: THREE.Texture, look: JankOptions) {
    this.looks = { alarmed, dignified: wood('dignified') };
    const BOARDS = 5, ACROSS = 4, polygons: Corner[][] = [];
    const quad = (at: (u: number, v: number) => [number, number, number], [u0, v0, w, l]: readonly [number, number, number, number], nx: number, nz: number): void => {
      for (let j = 0; j < BOARDS; j++) for (let i = 0; i < ACROSS; i++) {
        const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a! / ACROSS, b! / BOARDS] as const);
        polygons.push(corners.map(([u, v]) => ({ p: at(u, v), uv: [u0 + u * w, v0 + v * l] as const })));
        for (const c of [0, 1, 2, 0, 2, 3]) { const [x, y, z] = at(...corners[c]!); this.rest.push({ x, y, z, nx, nz, board: j }); }
      }
    };
    const face = [0.505, 0.01, 0.24, 0.48] as const, lid = [0.505, 0.51, 0.24, 0.48] as const;
    quad((u, v) => [u * 2 - 1, v, 1], face, 0, 1); quad((u, v) => [1 - u * 2, v, -1], face, 0, -1); quad((u, v) => [1, v, 1 - u * 2], face, 1, 0); quad((u, v) => [-1, v, u * 2 - 1], face, -1, 0);
    quad((u, v) => [u * 2 - 1, 1, 1 - v * 2], lid, 0, 0); quad((u, v) => [u * 2 - 1, 0, v * 2 - 1], lid, 0, 0);
    this.mesh = new THREE.Mesh(facets(polygons), makeJankMaterial({ ...look, map: alarmed }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** `tired` 0..1 up to where it gives in; then `sinking`. */
  show(matrix: THREE.Matrix4, tired: number, sinking: boolean, beat: number): void {
    const { mesh } = this, k = sinking ? 0 : tired, position = mesh.geometry.getAttribute('position');
    mesh.visible = true; mesh.material.texture = this.looks[sinking ? 'dignified' : 'alarmed'];
    mesh.position.setFromMatrixPosition(matrix); mesh.quaternion.setFromRotationMatrix(matrix);
    this.rest.forEach(({ x, y, z, nx, nz, board }, i) => {
      const [a, b, c] = knocked(x, y, z), belly = Math.sin(y * Math.PI), sag = (1 - x * x) * (1 - z * z);
      // The sides belly out, the lid gives under him, and the boards take turns at coming off.
      const loose = nx || nz ? 0.07 * Math.sin(board * 2.4 + beat * 1.9) * (nx ? z : x) : 0, out = k * (0.13 * belly + loose);
      position.setXYZ(i, a * (1 + 0.12 * k * belly) + nx * out, b - k * 0.2 * sag * y - k * 0.03 * y, c * (1 + 0.12 * k * belly) + nz * out);
    });
    position.needsUpdate = true;
  }
}

type Mood = 'calm' | 'alarmed' | 'dignified';
const wood = (mood: Mood): THREE.CanvasTexture => paintTexture(256, 128, ctx => {
  const random = seeded(31);
  const planks = (x: number, y: number, w: number, h: number, across: boolean, rows: number) => {
    ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    if (across) { ctx.translate(w, 0); ctx.rotate(Math.PI / 2); [w, h] = [h, w]; }
    for (let i = 0; i < rows; i++) {
      const y0 = (i / rows) * h, l = h / rows, shade = 0.85 + random() * 0.3;
      ctx.fillStyle = `rgb(${200 * shade},${142 * shade},${76 * shade})`; ctx.fillRect(0, y0, w, l);
      for (let g = 0; g < 9; g++) { ctx.globalAlpha = 0.25; ctx.fillStyle = random() < 0.6 ? '#6a3c14' : '#f0c080'; ctx.fillRect(random() * w * 0.6, y0 + random() * l, w * (0.2 + random() * 0.7), 1); }
      ctx.globalAlpha = 1; ctx.fillStyle = '#3c1e0a'; ctx.fillRect(0, y0, w, 1.5);
    }
    ctx.restore();
  };
  const frame = (x: number, y: number, s: number, brace: boolean) => {
    const t = s * 0.13;
    ctx.save(); ctx.translate(x, y);
    const bar = (bx: number, by: number, w: number, h: number) => { ctx.fillStyle = '#8a5424'; ctx.fillRect(bx, by, w, h); ctx.fillStyle = '#c08a48'; ctx.fillRect(bx, by, w, 1.5); ctx.fillRect(bx, by, 1.5, h); ctx.fillStyle = '#4a260c'; ctx.fillRect(bx, by + h - 1.5, w, 1.5); ctx.fillRect(bx + w - 1.5, by, 1.5, h); };
    if (brace) { ctx.save(); ctx.translate(s / 2, s / 2); ctx.rotate(-Math.PI / 4); bar(-s * 0.68, -t * 0.45, s * 1.36, t * 0.9); ctx.restore(); }
    bar(0, 0, s, t); bar(0, s - t, s, t); bar(0, 0, t, s); bar(s - t, 0, t, s);
    ctx.fillStyle = '#e8e4d8'; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) ctx.fillRect(i * (s - t) + t * 0.35, j * (s - t) + t * 0.35, 2, 2);
    ctx.restore();
  };
  planks(0, 0, 128, 128, false, 5); frame(0, 0, 128, true);
  planks(128, 0, 64, 64, true, 4); frame(128, 0, 64, false); // the lid
  planks(128, 64, 64, 64, false, 4); frame(128, 64, 64, false);
  // The one who lives in it. Knots for eyes, nails for teeth.
  ctx.save(); ctx.translate(128, 64);
  const wide = mood === 'alarmed';
  if (mood === 'dignified') {
    // Eyes shut, chin up.
    ctx.strokeStyle = ctx.fillStyle = '#2a0c06'; ctx.lineWidth = 2.5;
    for (const x of [20, 44]) { ctx.beginPath(); ctx.arc(x, 21, 7.5, 0.25, Math.PI - 0.25); ctx.stroke(); ctx.fillRect(x - 9, 11, 18, 2.5); }
    ctx.fillRect(23, 46, 18, 2.5);
    ctx.restore();
    return;
  }
  for (const [x, r] of [[20, wide ? 11 : 8], [44, wide ? 9 : 7]] as const) {
    ctx.fillStyle = '#3a1c0a'; ctx.beginPath(); ctx.ellipse(x, 25, r + 2, r + 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff4d8'; ctx.beginPath(); ctx.ellipse(x, 25, r, r, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#1a0a04'; ctx.beginPath(); ctx.ellipse(x + (wide ? 0 : x < 30 ? 3 : -2), 25 + (wide ? 0 : 2), wide ? 2.5 : 4, wide ? 2.5 : 4, 0, 0, 7); ctx.fill();
    if (!wide) { ctx.fillStyle = '#a86c34'; ctx.fillRect(x - r - 1, 25 - r - 2, r * 2 + 2, r + 1); ctx.fillStyle = '#3a1c0a'; ctx.fillRect(x - r - 1, 23, r * 2 + 2, 1.5); }
  }
  ctx.fillStyle = '#2a0c06';
  if (wide) { ctx.beginPath(); ctx.ellipse(32, 47, 14, 11, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#e8e4d8'; for (let x = 21; x < 44; x += 5) { ctx.fillRect(x, 38, 3, 6); ctx.fillRect(x + 1, 51, 3, 6); } }
  else { ctx.fillRect(18, 45, 28, 4); ctx.fillStyle = '#e8e4d8'; for (let x = 20; x < 46; x += 6) ctx.fillRect(x, 44, 3, 5); }
  ctx.restore();
});

export class Crates {
  readonly object = new THREE.Group();
  private readonly plain: Instances;
  private readonly faces: Record<'calm' | 'alarmed', Instances>;
  private readonly strained: Strained;
  private readonly at = nowhere();
  /** When each copy was first there. */
  private readonly born = new Map<number, number>();
  readonly eye = new THREE.Vector3();

  constructor(count: number, clones: number) {
    const look = { shine: 0.12, jitter: 0.6, affine: 0.5 }, calm = wood('calm'), alarmed = wood('alarmed');
    this.plain = new Instances(box(false), makeJankMaterial({ ...look, map: calm }), count + clones);
    this.faces = { calm: new Instances(box(true), makeJankMaterial({ ...look, map: calm }), count + clones), alarmed: new Instances(box(true), makeJankMaterial({ ...look, map: alarmed }), count + clones) };
    this.strained = new Strained(alarmed, look);
    this.object.add(this.strained.mesh);
    for (const i of this.all()) this.object.add(i.mesh);
  }
  private *all(): Generator<Instances> { yield this.plain; yield* Object.values(this.faces); }
  begin(): void { this.strained.mesh.visible = false; for (const i of this.all()) i.begin(); }
  end(): void { for (const i of this.all()) i.end(); }

  /** `n`: the how-manieth crate this is. */
  show(e: EntityView, frame: FrameView, n: number): void {
    if (!e.active) { this.born.delete(e.id); return; }
    const at = locate(e, frame.alpha, this.at);
    if (Math.abs(at.x - this.eye.x) > REACH || Math.abs(at.z - this.eye.z) > REACH) return;
    const busy = e.state !== 'idle', beat = Math.floor(frame.time * 12), size = e.data.size! / (EDGE * 100);
    P.set(at.x, at.y, at.z); E.set(0, at.yaw, 0); S.setScalar(size);
    // A fresh copy: plop. Still warm, and rubber for a second.
    let age = Infinity;
    if (e.data.clone === 1) { if (!this.born.has(e.id)) this.born.set(e.id, frame.time); age = frame.time - this.born.get(e.id)!; }
    if (age < 1.2) { const k = 1 + 0.55 * Math.exp(-age * 4.5) * Math.cos(age * 24), w = 1 / Math.sqrt(k); S.set(size * w, size * k, size * w); }
    if (e.state === 'ridden' && e.data.tired! > 0) {
      const tired = e.data.tired!, sinking = tired >= 1 && e.pos.y <= e.prevPos.y, shake = sinking ? 0 : tired, fast = Math.floor(frame.time * 24);
      P.x += Math.sin(fast * 9.7) * 0.035 * shake; P.z += Math.cos(fast * 8.3) * 0.035 * shake; E.x = Math.sin(fast * 5.1) * 0.05 * shake; E.z = Math.cos(fast * 6.7) * 0.05 * shake;
      this.strained.show(M.compose(P, Q.setFromEuler(E), S), tired, sinking, fast);
      return;
    }
    if (e.state === 'thrown') { E.x = Math.sin(frame.time * 13) * 0.16; E.z = Math.cos(frame.time * 10) * 0.16; }
    if (n % 10 === 3) {
      if (busy) { P.x += Math.sin(beat * 9.7) * 0.012; P.z += Math.cos(beat * 8.3) * 0.012; }
      this.faces[busy ? 'alarmed' : 'calm'].add(M.compose(P, Q.setFromEuler(E), S));
    } else this.plain.add(M.compose(P, Q.setFromEuler(E), S));
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
