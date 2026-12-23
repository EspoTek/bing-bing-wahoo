/** Many copies of one thing in one draw call: begin(), add() what is there this frame, end(). */
import * as THREE from 'three';

export class Instances {
  readonly mesh: THREE.InstancedMesh;
  private count = 0;
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly capacity: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  begin(): void { this.count = 0; }
  add(matrix: THREE.Matrix4): void {
    if (this.count >= this.capacity) throw new Error(`Instances: more than the ${this.capacity} there is room for`);
    this.mesh.setMatrixAt(this.count++, matrix);
  }
  end(): void {
    const { mesh, count } = this;
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }
}

export interface Corner { p: readonly [number, number, number]; uv: readonly [number, number] }
/** Hard-edged low-poly geometry from polygons, each a convex fan, counter-clockwise from outside. */
export function facets(polygons: readonly (readonly Corner[])[]): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const polygon of polygons) for (let i = 1; i + 1 < polygon.length; i++) {
    const three = [polygon[0]!, polygon[i]!, polygon[i + 1]!];
    a.set(...three[0]!.p); b.set(...three[1]!.p).sub(a); c.set(...three[2]!.p).sub(a);
    b.cross(c).normalize();
    for (const { p, uv: t } of three) { position.push(...p); normal.push(b.x, b.y, b.z); uv.push(...t); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
/** Several geometries with the same attributes as one. */
export function joined(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map(p => (p.index ? p.toNonIndexed() : p)), g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
    g.setAttribute(name, new THREE.Float32BufferAttribute(flat.flatMap(p => [...p.getAttribute(name).array]), size));
  }
  return g;
}
