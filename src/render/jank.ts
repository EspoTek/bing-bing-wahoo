/**
 * The one shader everything in the game is drawn with, and the numbers all of its users share.
 *
 * Everything here works in GAMMA space, the way a 1998 console and a 2004 PC did: textures are sampled raw, light is
 * multiplied on in raw sRGB values, and the result is written straight to an 8-bit target. That is where the harsh,
 * slightly dirty contrast comes from. three.js colours (material colours, instance colours, ordinary vertex colours)
 * arrive linear as usual and are converted in the shader, so `new THREE.Color('#e33')` still means #e33.
 */
import * as THREE from 'three';
import { MATERIALS } from '../contracts.ts';
import { scatter } from '../math.ts';

const vec3 = (hex: string): THREE.Vector3 => raw(hex, new THREE.Vector3());

/** '#rrggbb' as raw 0..1 values, without the conversion to linear that THREE.Color does. */
export function raw(hex: string, target: THREE.Vector3): THREE.Vector3 {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`raw: not a #rrggbb colour: ${hex}`);
  return target.set(parseInt(m[1]!, 16) / 255, parseInt(m[2]!, 16) / 255, parseInt(m[3]!, 16) / 255);
}

/**
 * Uniform objects shared BY REFERENCE by every jank material: change `.value` once and the whole world follows.
 * The Renderer writes them once per frame.
 */
export const jank = {
  /** Seconds, smooth; and the same in 12 fps steps, for everything that should look puppeteered. */
  uTime: { value: 0 },
  uStep: { value: 0 },
  /** Vertices land on a grid of this many points from the middle of the screen to its edge. */
  uSnap: { value: new THREE.Vector2(200, 112) },
  /** Metres between the places in the world where a corner of the island can be: 0 at home, a little more with every universe further out, where floats run out of digits. */
  uDigits: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
  uSunColor: { value: vec3('#fff0c8') },
  uSkyLight: { value: vec3('#8aa4d0') },
  uGroundLight: { value: vec3('#5a5040') },
  uFogColor: { value: vec3('#b8c8d8') },
  uFogRange: { value: new THREE.Vector2(60, 420) },
  /** Light the player carries: position in metres, and strength 0..1 (dark places only). */
  uLamp: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The player's shadow: x, y of the floor, z in metres, and radius. */
  uBlob: { value: new THREE.Vector4(0, -1e4, 0, 0.6) },
  uEnv: { value: null as THREE.Texture | null },
  /** His outline on the small picture: middle and half size, in its pixels. What is nearer than uCover.x (metres) and covers it is thinned out by uCover.y, 0..1: see sight.ts. */
  uOutline: { value: new THREE.Vector4(0, 0, 1, 1) },
  uCover: { value: new THREE.Vector2(0, 0) },
};

export const GLSL_TOOLS = /* glsl */`
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
`;

const VERTEX = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float uStep, uDigits, uJitter, uAffine;
uniform vec2 uSnap;
uniform vec3 uSunDir, uSunColor, uSkyLight, uGroundLight;
uniform vec3 uColor;
#ifdef JANK_LEVEL
  // The whole world is one material. What each of its paintings is like comes from these tables: see level.ts.
  attribute float mat;
  uniform vec4 uOdds[MATS];
  uniform vec3 uShow[MATS];
  uniform vec2 uPlace[MATS];
  flat varying vec3 vShow;
  flat varying vec3 vFacing;
#else
  uniform vec4 uOdd;
#endif
varying vec3 vUvw;
varying vec3 vLight;
varying vec3 vWorld;
varying vec3 vViewN;
varying vec3 vTint;
#ifdef JANK_MAP
  uniform mat3 uMapMatrix;
#endif
vec3 rawColor(vec3 linear) { return pow(max(linear, 0.0), vec3(1.0 / 2.2)); }

void main() {
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>

  vec4 world = vec4(transformed, 1.0);
  vec3 n = objectNormal;
  #ifdef USE_INSTANCING
    world = instanceMatrix * world;
    n = mat3(instanceMatrix) * n;
  #endif
  world = modelMatrix * world;
  n = normalize(mat3(modelMatrix) * n);

  vTint = rawColor(uColor);
  #ifdef USE_COLOR
    #ifdef JANK_LEVEL
      vTint *= color.rgb;
    #else
      vTint *= rawColor(color.rgb);
    #endif
  #endif
  #ifdef USE_INSTANCING_COLOR
    vTint *= rawColor(instanceColor);
  #endif

  #ifdef JANK_LEVEL
    int m = int(mat + 0.5);
    vec3 show = uShow[m]; vec4 odd = uOdds[m];
    vShow = vec3(mat, show.x, show.y); vFacing = n;
    if (show.z > 0.0) world.xyz += n * show.z * sin(uStep * 2.3 + dot(world.xyz, vec3(0.31, 0.47, 0.23)));
    if (uDigits > 0.0) world.xyz = floor(world.xyz / uDigits + 0.5) * uDigits;
  #else
    vec4 odd = uOdd;
  #endif
  vWorld = world.xyz;
  vViewN = mat3(viewMatrix) * n;

  // Compiled with the wrong settings: every material thinks the sun is somewhere slightly different.
  float so = sin(odd.w), co = cos(odd.w);
  vec3 sun = vec3(uSunDir.x * co + uSunDir.z * so, uSunDir.y, uSunDir.z * co - uSunDir.x * so);
  float half_ = dot(n, sun) * 0.5 + 0.5;
  vLight = (mix(uGroundLight, uSkyLight, n.y * 0.5 + 0.5) + uSunColor * half_ * half_) * odd.rgb * 0.9;

  vec4 clip = projectionMatrix * (viewMatrix * world);
  if (uJitter > 0.0 && clip.w > 0.15) {
    vec2 grid = uSnap / uJitter;
    clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w;
  }
  gl_Position = clip;

  vec2 st = uv;
  #ifdef JANK_LEVEL
    st += uPlace[m];
  #endif
  #ifdef JANK_MAP
    st = (uMapMatrix * vec3(uv, 1.0)).xy;
  #endif
  // uv * w interpolated and divided again: affine. The clamp keeps wall-sized polygons from folding in half.
  float aw = pow(clamp(clip.w, 2.0, 32.0), uAffine);
  vUvw = vec3(st * aw, aw);
}
`;

const FRAGMENT = /* glsl */`
#include <common>
uniform sampler2D uEnv;
#ifdef JANK_LEVEL
  uniform sampler2DArray uPaints;
  uniform vec4 uOutline;
  uniform vec2 uCover;
  flat varying vec3 vShow;
  flat varying vec3 vFacing;
#else
  uniform sampler2D uMap;
#endif
uniform vec3 uFogColor, uSkyLight, uSunColor, uSunDir;
uniform vec2 uFogRange;
uniform vec4 uLamp, uBlob;
uniform float uGlow, uShine, uOpacity;
varying vec3 vUvw;
varying vec3 vLight;
varying vec3 vWorld;
varying vec3 vViewN;
varying vec3 vTint;
${GLSL_TOOLS}

void main() {
  vec3 away = vWorld - cameraPosition;
  float far = length(away), grid = bayer4(gl_FragCoord.xy);
  float fog = clamp((far - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0);
  fog = min(floor(fog * 9.0 + grid * 0.9) / 9.0, 1.0);
  float glows = uGlow, shines = uShine;
  vec4 texel = vec4(1.0);
  #ifdef JANK_LEVEL
    // He is behind this and cannot be seen: thinned out, pixel by pixel, no further than his own outline and softly towards its edge.
    if (uCover.y > 0.0 && far < uCover.x) {
      vec2 beside = (gl_FragCoord.xy - uOutline.xy) / uOutline.zw;
      if (bayer8(gl_FragCoord.xy) < uCover.y * 0.86 * smoothstep(1.0, 0.3, dot(beside, beside))) discard;
    }
    texel = texture(uPaints, vec3(vUvw.xy / vUvw.z, vShow.x));
    shines = vShow.y; glows = vShow.z;
  #endif
  #ifdef JANK_MAP
    texel = texture2D(uMap, vUvw.xy / vUvw.z);
  #endif
  #ifdef JANK_CUTOUT
    if (texel.a < 0.5) discard;
  #endif
  vec3 paint = texel.rgb * vTint;
  vec3 light = floor(vLight * 20.0 + 0.5) / 20.0;

  #ifdef JANK_LEVEL
    // Lightmap texels, each a slightly different opinion.
    light *= 0.93 + 0.14 * hash13(floor((vWorld - vFacing * 0.21) * 0.55 + 0.37));
    // The player's shadow is painted into the ground itself, so it bends over every step and never sinks in.
    vec2 off = vWorld.xz - uBlob.xz;
    float edge = max(max(abs(off.x), abs(off.y)), (abs(off.x) + abs(off.y)) * 0.7071);
    if (edge < uBlob.w && abs(vFacing.y) > 0.25 && abs(vWorld.y - uBlob.y) < max(0.75, uBlob.w * 1.2)) {
      float core = edge < uBlob.w * 0.78 ? 1.0 : step(0.5, bayer2(gl_FragCoord.xy));
      light *= 1.0 - 0.68 * core;
    }
  #endif

  if (uLamp.w > 0.0) {
    float d = distance(vWorld, uLamp.xyz);
    float glow = clamp(1.0 - d / 11.0, 0.0, 1.0);
    light += vec3(1.0, 0.86, 0.62) * uLamp.w * floor(glow * glow * 7.0 + grid) / 7.0;
  }
  vec3 lit = paint * mix(light, vec3(1.0), glows);

  #ifdef JANK_SHINE
  if (shines > 0.0) {
    // One photograph of a window, stuck on everything that should look wet.
    vec3 vn = normalize(vViewN);
    vec3 env = textureLod(uEnv, vn.xy * 0.49 + 0.5, 0.0).rgb;
    float rim = pow(1.0 - clamp(vn.z, 0.0, 1.0), 3.0);
    vec3 gleam = env * env * (0.35 + 0.65 * (uSkyLight + uSunColor) * 0.6) + rim * uSkyLight * 0.55;
    // Nothing to reflect in a room with the lights off.
    lit += gleam * shines * (0.45 + 0.55 * paint) * clamp(dot(vTint, vec3(0.4)), 0.0, 1.0);
  }
  #endif

  gl_FragColor = vec4(mix(lit, uFogColor, fog), texel.a * uOpacity);
}
`;

/** Tables of the world's material, a row per painting: see level.ts. */
interface WorldTables { uShow: { value: Float32Array }; uOdds: { value: Float32Array }; uPlace: { value: Float32Array } }

/** The material of the world: every painting at once. */
export function makeWorldMaterial(paints: THREE.DataArrayTexture, tables: WorldTables, kind: 'solid' | 'glass', opacity = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, vertexColors: true, side: kind === 'glass' ? THREE.DoubleSide : THREE.FrontSide,
    transparent: kind === 'glass', depthWrite: kind !== 'glass',
    defines: { JANK_LEVEL: '', JANK_SHINE: '', MATS: MATERIALS.length },
    uniforms: { ...jank, ...tables, uPaints: { value: paints }, uColor: { value: new THREE.Color('#ffffff') }, uJitter: { value: 1 }, uAffine: { value: 0.55 }, uGlow: { value: 0 }, uShine: { value: 0 }, uOpacity: { value: opacity } },
  });
}

interface JankUniforms { map: THREE.Texture | undefined; color: THREE.Color; glow: number; jitter: number; affine: number; shine: number; opacity: number }

let made = 0;
/** Compiled with the wrong settings: a tint, and how far round the sun is, for the n-th material. */
export function oddLight(n: number): [number, number, number, number] { return [1 + (scatter(n + 0.3) - 0.5) * 0.12, 1 + (scatter(n + 0.6) - 0.5) * 0.08, 1 + (scatter(n + 0.9) - 0.5) * 0.14, (scatter(n + 0.5) - 0.5) * 1.1]; }

/** What makeJankMaterial returns. `color`, `opacity`, `glow` and `texture` may be changed at any time without a recompile. */
export class JankMaterial extends THREE.ShaderMaterial {
  constructor(u: JankUniforms, params: THREE.ShaderMaterialParameters) {
    const { map } = u, defines: Record<string, string> = {};
    if (map) defines.JANK_MAP = '';
    if (u.shine > 0) defines.JANK_SHINE = '';
    if (map && !params.transparent) defines.JANK_CUTOUT = '';
    super({
      ...params, defines, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        ...jank,
        ...(map ? { uMap: { value: map }, uMapMatrix: { value: map.matrix } } : {}),
        uColor: { value: u.color }, uGlow: { value: u.glow }, uShine: { value: u.shine }, uOpacity: { value: u.opacity },
        uJitter: { value: u.jitter }, uAffine: { value: u.affine },
        uOdd: { value: new THREE.Vector4(...oddLight(made++)) },
      },
    });
    this.onBeforeRender = () => {
      this.uniforms.uOpacity!.value = this.opacity;
      if (map?.matrixAutoUpdate) map.updateMatrix();
    };
  }
  get color(): THREE.Color { return this.uniforms.uColor!.value; }
  get glow(): number { return this.uniforms.uGlow!.value; }
  set glow(v: number) { this.uniforms.uGlow!.value = v; }
  get texture(): THREE.Texture { return this.uniforms.uMap!.value; }
  set texture(v: THREE.Texture) { this.uniforms.uMap!.value = v; }
  /** ShaderMaterial.clone() would copy the shared uniforms and the clone would stop following the world. */
  override clone(): this { throw new Error('JankMaterial: call makeJankMaterial again instead of clone()'); }
}
