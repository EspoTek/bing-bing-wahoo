/**
 * Can he be seen? The camera keeps clear of everything it can bump into, but leaves have no collision, and sometimes there is simply no room. Only then does the picture
 * help (`uHidden` in jank.ts: what covers him is thinned out, just where he is). Worked out from the drawn triangles and not from the picture, because in the picture the help
 * would hide the need for it, and it would go on and off.
 */
import type { LevelMesh, Vec3 } from '../contracts.ts';
import { approach, smoothstep } from '../math.ts';

/** Side of a square of the map, in sim units. */
const CELL = 400;
/** Where on him it looks: up from his feet, and to the side as the camera sees him. */
const POINTS = [[150, 0], [95, -38], [95, 38], [40, 0]] as const;
/** Seconds for the help to come, and to go. */
const COMES = 0.16, GOES = 0.3;

export class Sight {
  /** 0..1: how much help he needs. */
  hidden = 0;
  /** Nine numbers a triangle, and which triangles are in which square. */
  private corners = new Float32Array(0);
  private readonly squares = new Map<number, number[]>();
  private readonly from: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly step: Vec3 = { x: 0, y: 0, z: 0 };

  /** Everything that is drawn and cannot be seen through. */
  survey(meshes: readonly LevelMesh[]): void {
    const solid = meshes.filter(m => m.material !== 'glass');
    this.corners = new Float32Array(solid.reduce((n, m) => n + m.indices.length * 3, 0)); this.squares.clear();
    let t = 0;
    for (const { positions: p, indices } of solid) for (let i = 0; i < indices.length; i += 3, t++) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let k = 0; k < 3; k++) {
        const v = indices[i + k]! * 3, x = p[v]!, z = p[v + 2]!;
        this.corners[t * 9 + k * 3] = x; this.corners[t * 9 + k * 3 + 1] = p[v + 1]!; this.corners[t * 9 + k * 3 + 2] = z;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) for (let c = Math.floor(x0 / CELL); c <= Math.floor(x1 / CELL); c++) {
        const list = this.squares.get(j * 1024 + c);
        if (list) list.push(t); else this.squares.set(j * 1024 + c, [t]);
      }
    }
  }

  /** Is anything between two points, sim units inside the level? Triangles count from the front only, as they are drawn. */
  blocked(a: Vec3, b: Vec3): boolean {
    const { from, step } = this;
    from.x = a.x; from.y = a.y; from.z = a.z; step.x = b.x - a.x; step.y = b.y - a.y; step.z = b.z - a.z;
    // From square to square along the line.
    let c = Math.floor(a.x / CELL), j = Math.floor(a.z / CELL);
    const lastC = Math.floor(b.x / CELL), lastJ = Math.floor(b.z / CELL), sc = Math.sign(step.x), sj = Math.sign(step.z);
    const dc = step.x === 0 ? Infinity : CELL / Math.abs(step.x), dj = step.z === 0 ? Infinity : CELL / Math.abs(step.z);
    let nextC = step.x === 0 ? Infinity : ((c + (sc > 0 ? 1 : 0)) * CELL - a.x) / step.x, nextJ = step.z === 0 ? Infinity : ((j + (sj > 0 ? 1 : 0)) * CELL - a.z) / step.z;
    for (;;) {
      const list = this.squares.get(j * 1024 + c);
      if (list) for (const t of list) if (this.hits(t * 9)) return true;
      if (c === lastC && j === lastJ) return false;
      if (Math.min(nextC, nextJ) > 1) return false;
      if (nextC < nextJ) { c += sc; nextC += dc; } else { j += sj; nextJ += dj; }
    }
  }
  /** Moeller and Trumbore, fronts only. */
  private hits(o: number): boolean {
    const { corners: v, from: a, step: d } = this;
    const ax = v[o]!, ay = v[o + 1]!, az = v[o + 2]!, ux = v[o + 3]! - ax, uy = v[o + 4]! - ay, uz = v[o + 5]! - az, wx = v[o + 6]! - ax, wy = v[o + 7]! - ay, wz = v[o + 8]! - az;
    const px = d.y * wz - d.z * wy, py = d.z * wx - d.x * wz, pz = d.x * wy - d.y * wx, det = ux * px + uy * py + uz * pz;
    if (det < 1e-6) return false;
    const sx = a.x - ax, sy = a.y - ay, sz = a.z - az, s = sx * px + sy * py + sz * pz;
    if (s < 0 || s > det) return false;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, t = d.x * qx + d.y * qy + d.z * qz;
    if (t < 0 || s + t > det) return false;
    const far = wx * qx + wy * qy + wz * qz;
    return far > 0 && far < det;
  }

  /** camera and feet in sim units, inside the level. */
  update(camera: Vec3, feet: Vec3, dt: number): void {
    const dx = feet.x - camera.x, dz = feet.z - camera.z, flat = Math.hypot(dx, dz) || 1;
    let covered = 0;
    for (const [up, side] of POINTS) if (this.blocked(camera, { x: feet.x - (dz / flat) * side, y: feet.y + up, z: feet.z + (dx / flat) * side })) covered++;
    // An arm behind a post is no reason: more than half of him.
    const need = smoothstep(0.5, 1, covered / POINTS.length);
    this.hidden = approach(this.hidden, need, need > this.hidden ? dt / COMES : dt / GOES);
  }
}
