/** The picture: scene, air, sky, water, dust, and the old television it is all shown on. See README.md. */
import * as THREE from 'three';
import { PU, UNIT, type FrameView, type LevelData, type RegionId, type SimEvent, type Vec3 } from '../contracts.ts';
import { Effects } from './effects.ts';
import { jank } from './jank.ts';
import { buildIsland, moveWorld, swatches } from './level.ts';
import { breatheIn, type Place } from './moods.ts';
import { Pace } from './pace.ts';
import { Particles } from './particles.ts';
import { Post } from './post.ts';
import type { Raster } from './raster.ts';
import { Speed } from './rush.ts';
import { Shadows } from './shadows.ts';
import { Sight } from './sight.ts';
import { Sky } from './sky.ts';
import { Water } from './water.ts';

export { levelMeshesToObject } from './level.ts';
export { startPainting } from './painters.ts';
export type { Raster } from './raster.ts';

interface RenderOptions { /** 0.25..1: how fine the picture is, 0.5 being about 360 lines. */ resolution: number; /** 0..1: strength of the television. 0: bare square pixels. */ crt: number }

/** The drawing context, made the way the Renderer wants it; null where there is no WebGL 2. */
export function contextOrNull(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  return canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
}
/** Milliseconds a lost graphics context gets to come back by itself. */
const PATIENCE = 4000;
/** Points of the vertex grid from the middle of the picture to its top. */
const GRID = 100;
/** Per universe further from home, and no more after so many: how much wider that grid gets, and how far apart (metres) the corners of the island then are at least. */
const WIDER = 0.12, DIGITS = 0.012, FURTHEST = 8;
/** His outline when he stands behind something, metres: half as wide, half as high, and where the middle of it is. */
const OUTLINE = { x: 0.8, y: 1.2, middle: 0.95 } as const;

export class Renderer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1200);
  private readonly gl: THREE.WebGLRenderer;
  private regions: LevelData['regions'] = [];
  private readonly sky = new Sky();
  private readonly water = new Water();
  private readonly shadows = new Shadows();
  private readonly particles = new Particles();
  private readonly post: Post;
  private readonly effects = new Effects(this.particles);
  private readonly sight = new Sight();
  private readonly speed = new Speed();
  private hero: THREE.Object3D | null = null;
  private pace = new Pace();
  private options: RenderOptions = { resolution: 0.5, crt: 0.6 };
  private place: Place | null = null;
  private joy = 0;
  private chaos = 0;
  private readonly where = new THREE.Vector3();
  private readonly eye: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly feet: Vec3 = { x: 0, y: 0, z: 0 };

  /** Sends every shader off to be compiled, so that the graphics driver works on them while the level is being built. Then stage(). */
  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    // Only ever by whole numbers, and only on enormous screens: raster.ts.
    canvas.style.imageRendering = 'pixelated';
    this.gl = new THREE.WebGLRenderer({ canvas, context });
    this.gl.autoClear = false;
    this.gl.info.autoReset = false;
    this.post = new Post(this.gl);
    const samples = swatches();
    this.scene.add(samples, this.sky.object, this.water.object, this.shadows.object, this.particles.object);
    this.compile();
    this.scene.remove(samples);
    this.post.compile();
    // three.js puts everything back when the context returns. If it does not, start again: the stars are saved.
    let doom = 0;
    canvas.addEventListener('webglcontextlost', () => { doom = window.setTimeout(() => location.reload(), PATIENCE); });
    canvas.addEventListener('webglcontextrestored', () => window.clearTimeout(doom));
  }

  /** The world, him, and whoever else is in it. */
  stage(level: LevelData, hero: THREE.Object3D, ...others: THREE.Object3D[]): void {
    this.regions = level.regions; this.hero = hero;
    const world = buildIsland(level.meshes);
    this.sky.survey(level); this.water.fill(level.waters); this.sight.survey(level.meshes);
    this.scene.add(world, hero, ...others);
    this.compile();
    // Draw everything once, a pixel big: whatever has to be sent to the graphics card is sent now and not when it is first seen.
    const speck = new THREE.WebGLRenderTarget(1, 1), culled: THREE.Object3D[] = [];
    this.scene.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    this.gl.setRenderTarget(speck); this.gl.render(this.scene, this.camera); this.gl.setRenderTarget(null);
    for (const o of culled) o.frustumCulled = true;
    speck.dispose();
  }
  private compile(): void {
    this.gl.setRenderTarget(this.post.target);
    this.gl.compile(this.scene, this.camera);
    this.gl.setRenderTarget(null);
  }

  /** From the real-time loop only: a machine that cannot keep up gets a smaller picture. Seconds since the last frame, and of work in it. */
  keepUp(dt: number, work: number): void { this.pace.frame(dt, work); }

  setOptions(options: RenderOptions): void {
    if (!(options.resolution >= 0.25 && options.resolution <= 1)) throw new Error(`setOptions: resolution must be 0.25..1, got ${options.resolution}`);
    if (!(options.crt >= 0 && options.crt <= 1)) throw new Error(`setOptions: crt must be 0..1, got ${options.crt}`);
    if (options.resolution !== this.options.resolution) this.pace = new Pace();
    this.options = { ...options };
  }

  // ------------------------------------------------------------ the television, for whoever draws something flat

  /** First thing in every frame: has the window another size? What comes back is the size of everything until the next frame. */
  fit(): Raster {
    const r = this.post.fit(innerWidth, innerHeight, devicePixelRatio, this.options.resolution, this.pace.slower, this.options.crt);
    this.camera.aspect = r.width / r.height;
    return r;
  }
  /** Which pixel of the small picture is seen at a place on the page: the glass is curved. */
  at(clientX: number, clientY: number): [number, number] { return this.post.at(clientX, clientY); }
  /** A canvas as big as the small picture, to be laid over it, or null; and whether it has changed. */
  lay(flat: HTMLCanvasElement | null, drawn: boolean): void { this.post.lay(flat, drawn); }

  // ------------------------------------------------------------ the world

  onEvents(events: SimEvent[], frame: FrameView): void {
    this.effects.onEvents(events, frame);
    if (events.some(e => e.type === 'respawn')) { this.place = null; this.speed.forget(); }
  }

  /** The first region that contains a point in sim units, as the contract says. */
  private regionAt(p: Vec3): RegionId | 'nowhere' {
    for (const r of this.regions) if (p.x >= r.min.x && p.x <= r.max.x && p.y >= r.min.y && p.y <= r.max.y && p.z >= r.min.z && p.z <= r.max.z) return r.id;
    return 'nowhere';
  }

  render(frame: FrameView): void {
    const { camera, gl, post, hero } = this, { sim, dt, time, universe } = frame, { player } = sim, p = frame.playerPos, live = frame.paused ? 0 : dt, { raster } = post;
    if (!raster || !hero) throw new Error('Renderer.render: before stage() and fit()');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // ---- the numbers everything shares
    this.chaos += (1 - Math.exp(-Math.max(0, player.chaos) * 0.45) - this.chaos) * (1 - Math.exp(-dt * 6));
    // Once the last star is in, it never stops. Loading a finished game starts there.
    this.joy = sim.starTotal > 0 && sim.starCount === sim.starTotal ? (time < 1 ? 1 : Math.min(1, this.joy + live * 0.8)) : 0;
    jank.uTime.value = time; jank.uStep.value = Math.floor(time * 12) / 12;
    // Another universe is home again, only that floats run out of digits with distance.
    const out = Math.min(FURTHEST, Math.abs(universe.x) + Math.abs(universe.z)), points = GRID / (1 + WIDER * out);
    jank.uSnap.value.set(Math.round(points * camera.aspect), Math.round(points)); jank.uDigits.value = DIGITS * out;
    moveWorld(time);

    // ---- the air. Under water is when the camera is, and he as well.
    const wet = this.water.contains(camera.position) && this.water.contains(this.where.set(p.x, p.y + OUTLINE.middle, p.z));
    const place: Place = wet ? 'underwater' : this.regionAt(this.where.set(p.x / UNIT, p.y / UNIT, p.z / UNIT));
    breatheIn(place, this.place === null || (this.place === 'underwater') !== wet ? 0 : dt);
    this.place = place;
    jank.uLamp.value.x = p.x; jank.uLamp.value.y = p.y + 1.3; jank.uLamp.value.z = p.z;

    // ---- is something in front of him?
    const { eye, feet } = this, c = camera.position;
    eye.x = c.x / UNIT; eye.y = c.y / UNIT; eye.z = c.z / UNIT; feet.x = p.x / UNIT; feet.y = p.y / UNIT; feet.z = p.z / UNIT;
    this.sight.update(eye, feet, dt);
    this.where.set(p.x, p.y + OUTLINE.middle, p.z);
    const away = Math.max(0.5, this.where.distanceTo(c)), tall = (camera.projectionMatrix.elements[5]! / away) * raster.height * 0.5;
    this.where.project(camera);
    jank.uOutline.value.set((this.where.x * 0.5 + 0.5) * raster.width, (this.where.y * 0.5 + 0.5) * raster.height, OUTLINE.x * tall, OUTLINE.y * tall);
    jank.uCover.value.set(away - 0.45, this.sight.hidden);

    // ---- everything that moves
    this.sky.update(frame, camera, this.chaos, this.joy);
    this.water.update(p);
    this.shadows.update(frame, camera);
    this.effects.update(frame, this.joy);
    this.particles.update(live);
    const rush = this.speed.update(this.where.set(c.x + universe.x * PU * UNIT, c.y, c.z + universe.z * PU * UNIT), camera, dt);

    // ---- draw
    gl.info.reset();
    gl.setRenderTarget(post.target);
    gl.clear(true, true, false);
    if (rush.edge > 0) {
      // The world first, with where it has just been over it, and then him.
      const { visible } = hero;
      hero.visible = false; gl.render(this.scene, camera); hero.visible = visible;
      post.blend(rush);
      gl.setRenderTarget(post.target);
      // Where all of the world is streaks, nothing of it can be in front of him: it would only take bits of him away for a frame.
      if (rush.middle > 0.4) gl.clear(false, true, false);
      gl.render(hero, camera);
    } else {
      gl.render(this.scene, camera);
      post.settle();
    }
    post.present(time, wet);
  }
}
