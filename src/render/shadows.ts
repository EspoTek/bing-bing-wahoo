/**
 * Where am I going to land? The player's own shadow is painted by the level shader itself (jank.uBlob), so it bends over
 * every step. This file keeps that up to date and adds what helps from high up: a dotted plumb line and a target ring; and cheap
 * discs under everybody else.
 */
import * as THREE from 'three';
import { UNIT, wrapPU, type EntityView, type FrameView, type Vec3 } from '../contracts.ts';
import { GLSL_TOOLS, jank } from './jank.ts';

const DISCS = 96, RANGE = 38, PROBES_PER_FRAME = 6, REACH = 2600;
interface Ground { x: number; y: number; z: number; floor: number | null }

export class Shadows {
  readonly object = new THREE.Group();
  private discs: THREE.InstancedMesh;
  private line: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ground = new Map<number, Ground>();
  private readonly matrix = new THREE.Matrix4();
  private readonly from: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly to: Vec3 = { x: 0, y: 0, z: 0 };
  private turn = 0;

  constructor() {
    const disc = new THREE.CircleGeometry(1, 8); disc.rotateX(-Math.PI / 2);
    this.discs = new THREE.InstancedMesh(disc, new THREE.ShaderMaterial({
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30,
      uniforms: { uSnap: jank.uSnap },
      vertexShader: /* glsl */`uniform vec2 uSnap; void main() { vec4 c = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); if (c.w > 0.15) c.xy = floor(c.xy / c.w * uSnap + 0.5) / uSnap * c.w; gl_Position = c; }`,
      fragmentShader: /* glsl */`${GLSL_TOOLS} void main() { if (bayer2(gl_FragCoord.xy) < 0.45) discard; gl_FragColor = vec4(0.03, 0.02, 0.05, 1.0); }`,
    }), DISCS);
    this.discs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.discs.frustumCulled = false;
    this.discs.renderOrder = 1;

    // Two crossed ribbons, unit height; scaled between the feet and the floor.
    const g = new THREE.BufferGeometry(), w = 0.045;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, w, 1, 0, -w, 1, 0, 0, 0, -w, 0, 0, w, 0, 1, w, 0, 1, -w], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    this.line = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uSeen: { value: 0 }, uSpan: { value: 1 }, uTime: jank.uTime },
      vertexShader: /* glsl */`varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`varying float vY; uniform float uSeen, uSpan, uTime; ${GLSL_TOOLS} void main() { if (fract(vY * uSpan * 0.8 + floor(uTime * 12.0) / 12.0) > 0.45 || bayer4(gl_FragCoord.xy) > uSeen) discard; gl_FragColor = vec4(1.0, 0.98, 0.9, 1.0); }`,
    }));
    this.line.frustumCulled = false;

    const r = new THREE.RingGeometry(0.91, 1, 8); r.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(r, new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, uniforms: { uSeen: { value: 0 } },
      vertexShader: /* glsl */`void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`uniform float uSeen; ${GLSL_TOOLS} void main() { if (bayer4(gl_FragCoord.xy) > uSeen) discard; gl_FragColor = vec4(1.0, 0.98, 0.9, 1.0); }`,
    }));
    this.ring.frustumCulled = false;
    this.ring.renderOrder = 20;
    this.object.add(this.discs, this.line, this.ring);
  }

  update(frame: FrameView, camera: THREE.Camera): void {
    const { player } = frame.sim, p = frame.playerPos, floor = player.floorY * UNIT, height = Math.max(0, p.y - floor), known = height < 160;
    // Grows a little with height so that it can still be found from up there.
    jank.uBlob.value.set(p.x, known ? floor : -1e4, p.z, 0.52 + Math.min(1.1, height * 0.045));
    const seen = known ? Math.min(0.8, (height - 3) * 0.1) : 0, away = Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z);
    this.line.visible = this.ring.visible = seen > 0;
    if (seen > 0) {
      this.line.position.set(p.x, floor, p.z); this.line.scale.set(Math.max(0.8, away * 0.09), height, Math.max(0.8, away * 0.09));
      this.line.material.uniforms.uSeen!.value = seen; this.line.material.uniforms.uSpan!.value = height;
      const beat = Math.floor(frame.time * 12) / 12;
      this.ring.position.set(p.x, floor + 0.06, p.z); this.ring.scale.setScalar((1.1 + height * 0.05) * (1.15 + 0.25 * ((beat * 1.4) % 1)));
      this.ring.material.uniforms.uSeen!.value = seen;
    }
    this.others(frame, camera);
  }

  private others(frame: FrameView, camera: THREE.Camera): void {
    let n = 0, probes = PROBES_PER_FRAME;
    const { entities } = frame.sim, count = entities.length;
    this.turn = (this.turn + 1) % Math.max(1, count);
    for (let i = 0; i < count && n < DISCS; i++) {
      const e = entities[(i + this.turn) % count]!;
      if (!e.active || e.kind === 'platform' || e.id === frame.sim.player.heldId) continue;
      const x = wrapPU(e.pos.x) * UNIT, z = wrapPU(e.pos.z) * UNIT;
      if (Math.abs(x - camera.position.x) > RANGE || Math.abs(z - camera.position.z) > RANGE) continue;
      let g = this.ground.get(e.id);
      if (!g || Math.abs(g.x - e.pos.x) + Math.abs(g.z - e.pos.z) > 12 || Math.abs(g.y - e.pos.y) > 60) {
        if (probes <= 0) { if (!g) continue; } else { probes--; g = this.probe(frame, e, g); }
      }
      if (g.floor === null) continue;
      const lift = (e.pos.y - g.floor) * UNIT, size = (e.variant === 'belly' ? 1.2 : e.kind === 'npc' ? 0.6 : e.kind === 'crate' ? 0.75 : e.kind === 'cannon' ? 0.9 : 0.38) * e.scale * Math.max(0.35, 1 - lift * 0.05);
      this.matrix.makeScale(size, 1, size).setPosition(x, g.floor * UNIT + 0.02, z);
      this.discs.setMatrixAt(n++, this.matrix);
    }
    this.discs.count = n;
    this.discs.visible = n > 0;
    this.discs.instanceMatrix.needsUpdate = true;
  }
  private probe(frame: FrameView, e: EntityView, old: Ground | undefined): Ground {
    const g = old ?? { x: 0, y: 0, z: 0, floor: null };
    if (!old) this.ground.set(e.id, g);
    Object.assign(this.from, e.pos); Object.assign(this.to, e.pos);
    this.from.y += 40; this.to.y -= REACH;
    const hit = frame.sim.raycast(this.from, this.to);
    g.x = e.pos.x; g.y = e.pos.y; g.z = e.pos.z; g.floor = hit === null ? null : this.from.y - hit;
    return g;
  }
}
