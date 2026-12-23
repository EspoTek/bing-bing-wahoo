/**
 * From the world to the glass. The world is drawn small (`target`); fast, the frames before are laid over it (rush.ts); then it gets 15-bit colour and ordered dithering, and
 * whatever is flat (counters, menu) is laid on top, all still small; and the tube (crt.ts) puts that on a canvas as big as the window. See README.md.
 */
import * as THREE from 'three';
import { CRT_FRAGMENT, through, tube, type Tube } from './crt.ts';
import { GLSL_TOOLS } from './jank.ts';
import { raster, type Raster } from './raster.ts';
import { RUSH_FRAGMENT, type Rush } from './rush.ts';

/** The small picture as it goes to the tube, which counts light: screen values in, squared out (a gamma of 2; the tube takes the root in the end). */
const SIGNAL_FRAGMENT = /* glsl */`
uniform sampler2D uFrame, uFlat; uniform vec2 uRes; uniform float uTime, uWet, uFlats, uSmear;
${GLSL_TOOLS}
void main() {
  vec2 px = floor(gl_FragCoord.xy), p = (px + 0.5) / uRes, q = p;
  // Under water, and only there.
  if (uWet > 0.0) q += vec2(sin(p.y * 21.0 + uTime * 3.1), cos(p.x * 17.0 + uTime * 2.3)) * vec2(0.008, 0.007);
  // The beam does not stop where a pixel does. (Letters are laid on top of that, and stay sharp.)
  vec2 side = vec2(1.0 / uRes.x, 0.0);
  vec3 c = texture2D(uFrame, q).rgb * (1.0 - 2.0 * uSmear) + (texture2D(uFrame, q - side).rgb + texture2D(uFrame, q + side).rgb) * uSmear;
  if (uWet > 0.0) c *= vec3(0.72, 1.0, 1.02);
  vec2 v = p - 0.5;
  c *= 1.0 - 0.4 * pow(dot(v, v) * 1.75, 1.6);
  c = floor(c * 31.0 + bayer4(px) * 0.94 + 0.03) / 31.0;
  if (uFlats > 0.0) { vec4 f = texture2D(uFlat, p); c = mix(c, f.rgb, f.a); }
  gl_FragColor = vec4(c * c, 1.0);
}`;

/** A quarter of the size and out of focus. Twice, to be soft enough: first four pixels to one, then nine of those. */
const GLOW_FRAGMENT = /* glsl */`
uniform sampler2D uFrom; uniform vec2 uStep; uniform float uWide;
void main() {
  vec2 p = gl_FragCoord.xy * uStep, s = uStep * uWide; vec3 c = vec3(0.0); float sum = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float k = float((2 - x * x) * (2 - y * y)); c += texture2D(uFrom, p + vec2(x, y) * s).rgb * k; sum += k; }
  gl_FragColor = vec4(c / sum, 1.0);
}`;

type Uniforms = Record<string, THREE.IUniform>;
const small = (srgb: boolean, depth = false): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(4, 4, {
  minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: depth, generateMipmaps: false,
  // sRGB: light is kept in 8 bits without steps in the dark, and the graphics card turns it back when it is read, before mixing neighbours.
  colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
});

export class Post {
  /** The small picture the world is drawn into. */
  readonly target = small(false, true);
  /** What it is all measured by. */
  raster: Raster | null = null;
  private tube: Tube | null = null;
  private asked: readonly number[] = [];
  private readonly past = [small(false), small(false)] as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly signal = small(true);
  private readonly glow = [small(true), small(true)] as const;
  private readonly gl: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.Camera();
  private readonly sheet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly rushing: THREE.ShaderMaterial;
  private readonly signalling: THREE.ShaderMaterial;
  private readonly glowing: THREE.ShaderMaterial;
  private readonly shining: THREE.ShaderMaterial;
  /** Whether `past[0]` is the frame before this one. */
  private remembers = false;
  private flat: THREE.CanvasTexture | null = null;

  constructor(gl: THREE.WebGLRenderer) {
    this.gl = gl;
    const make = (fragmentShader: string, uniforms: Uniforms): THREE.ShaderMaterial => new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader,
    });
    const v2 = (): THREE.IUniform => ({ value: new THREE.Vector2() });
    this.rushing = make(RUSH_FRAGMENT, { uFresh: { value: this.target.texture }, uPast: { value: null }, uRes: v2(), uShare: v2(), uFlow: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3() } });
    this.signalling = make(SIGNAL_FRAGMENT, { uFrame: { value: this.target.texture }, uFlat: { value: null }, uFlats: { value: 0 }, uRes: v2(), uTime: { value: 0 }, uWet: { value: 0 }, uSmear: { value: 0 } });
    this.glowing = make(GLOW_FRAGMENT, { uFrom: { value: null }, uStep: v2(), uWide: { value: 1 } });
    this.shining = make(CRT_FRAGMENT, {
      uPicture: { value: this.signal.texture }, uGlow: { value: this.glow[1].texture }, uInput: v2(), uTexel: v2(), uOutput: v2(), uWarp: v2(), uTone: v2(),
      uThin: { value: 0 }, uMask: { value: 0 }, uTriad: { value: 1 }, uGlowing: { value: 0 }, uOn: { value: 0 },
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sheet = new THREE.Mesh(g, this.signalling);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
  }

  /**
   * Follow the window. crt: 0..1, the strength of the tube; see raster.ts for the rest. For as long as nothing changes it is the same object that comes back: others go by that.
   */
  fit(...asked: [width: number, height: number, density: number, resolution: number, slower: number, crt: number]): Raster {
    if (this.raster && asked.every((v, i) => v === this.asked[i])) return this.raster;
    this.asked = asked;
    const [width, height, density, resolution, slower, crt] = asked, old = this.raster, r = this.raster = raster(width, height, density, resolution, slower), t = this.tube = tube(crt, resolution, r);
    if (!old || old.width !== r.width || old.height !== r.height) {
      for (const small of [this.target, ...this.past, this.signal]) small.setSize(r.width, r.height);
      for (const small of this.glow) small.setSize(Math.ceil(r.width / 4), Math.ceil(r.height / 4));
      this.remembers = false;
    }
    if (!old || old.canvasWidth !== r.canvasWidth || old.canvasHeight !== r.canvasHeight) this.gl.setSize(r.canvasWidth, r.canvasHeight, false);
    Object.assign(this.gl.domElement.style, { width: `${r.cssWidth}px`, height: `${r.cssHeight}px` });
    this.set(this.rushing, 'uRes', r.width, r.height); this.set(this.signalling, 'uRes', r.width, r.height);
    const u = this.shining.uniforms;
    this.set(this.shining, 'uInput', r.canvasWidth / r.pixel, r.canvasHeight / r.pixel); this.set(this.shining, 'uTexel', 1 / r.width, 1 / r.height); this.set(this.shining, 'uOutput', r.canvasWidth, r.canvasHeight);
    this.set(this.shining, 'uWarp', ...t.warp); this.set(this.shining, 'uTone', ...t.tone);
    this.signalling.uniforms.uSmear!.value = t.smear;
    u.uThin!.value = t.thin; u.uMask!.value = t.mask; u.uTriad!.value = 1 / (3 * t.dot); u.uGlowing!.value = t.glow; u.uOn!.value = crt;
    return r;
  }
  private set(m: THREE.ShaderMaterial, name: string, x: number, y: number): void { (m.uniforms[name]!.value as THREE.Vector2).set(x, y); }

  /** The place in the small picture, counted from its top left, that is seen at a place on the page. */
  at(x: number, y: number): [number, number] {
    const { raster: r, tube: t } = this;
    if (!r || !t) throw new Error('Post.at: there is no picture yet');
    const share: [number, number] = [x / r.cssWidth, y / r.cssHeight], [u, v] = this.shining.uniforms.uOn!.value > 0 ? through(t, ...share) : share;
    // The picture's first row hangs over the edge of the canvas if anything does.
    return [(u * r.canvasWidth) / r.pixel, (v * r.canvasHeight) / r.pixel + r.height - r.canvasHeight / r.pixel];
  }

  /** What is flat goes over the picture, pixel on pixel; null: nothing. drawn: it has changed since last time. */
  lay(canvas: HTMLCanvasElement | null, drawn: boolean): void {
    this.signalling.uniforms.uFlats!.value = canvas ? 1 : 0;
    if (!canvas) return;
    const old = this.flat;
    if (!old || old.image !== canvas || old.userData.width !== canvas.width || old.userData.height !== canvas.height) {
      old?.dispose();
      this.flat = new THREE.CanvasTexture(canvas);
      this.flat.minFilter = this.flat.magFilter = THREE.NearestFilter; this.flat.generateMipmaps = false;
      Object.assign(this.flat.userData, { width: canvas.width, height: canvas.height });
      this.signalling.uniforms.uFlat!.value = this.flat;
    } else if (drawn) old.needsUpdate = true;
  }

  private draw(material: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null): void {
    this.sheet.material = material;
    this.gl.setRenderTarget(into);
    this.gl.render(this.scene, this.eye);
  }

  /** The world that has just been drawn, as somebody sees it who is that fast. Its depth stays, for whoever is drawn after it. */
  blend({ middle, edge, flow, streak }: Rush): void {
    const [past, next] = this.past, u = this.rushing.uniforms;
    // The first of them has nothing behind it but itself.
    u.uPast!.value = this.remembers ? past.texture : this.target.texture; this.set(this.rushing, 'uShare', middle, edge);
    (u.uFlow!.value as THREE.Vector3).copy(flow); (u.uStreak!.value as THREE.Vector3).copy(streak);
    this.draw(this.rushing, next);
    this.gl.copyTextureToTexture(next.texture, this.target.texture);
    this.past.reverse(); this.remembers = true;
  }
  /** Slow again: the next time begins afresh. */
  settle(): void { this.remembers = false; }

  /** Everything else, on to the canvas. */
  present(time: number, wet: boolean): void {
    this.signalling.uniforms.uTime!.value = time; this.signalling.uniforms.uWet!.value = wet ? 1 : 0;
    this.draw(this.signalling, this.signal);
    if (this.shining.uniforms.uGlowing!.value > 0) {
      const [first, second] = this.glow, u = this.glowing.uniforms;
      this.set(this.glowing, 'uStep', 1 / first.width, 1 / first.height);
      u.uFrom!.value = this.signal.texture; u.uWide!.value = 0.5; this.draw(this.glowing, first);
      u.uFrom!.value = first.texture; u.uWide!.value = 1.5; this.draw(this.glowing, second);
    }
    this.draw(this.shining, null);
  }

  /** All of it, before anybody needs it in a hurry. */
  compile(): void {
    for (const m of [this.rushing, this.signalling, this.glowing, this.shining]) { this.sheet.material = m; this.gl.compile(this.scene, this.eye); }
  }
}
