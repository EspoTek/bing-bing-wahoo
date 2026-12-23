/**
 * The tube. This is CRTS by Timothy Lottes, "PUBLIC DOMAIN CRT-STYLED SCALAR - 20180120b" (https://www.shadertoy.com/view/MtSfRK), from hunterk's adaptation for
 * RetroArch (crt-lottes-fast), brought over to GLSL ES 3 with only what is used here: CRTS_WARP, CRTS_2_TAP, CRTS_MASK_GRILLE_LITE and CRTS_TONE. The filter's own notes are kept
 * where the code is, in quotation marks. See CREDITS.md. The original's licence, which goes for this copy of it too:
 *
 *   This is free and unencumbered software released into the public domain. Anyone is free to copy, modify, publish, use, compile, sell, or distribute this software,
 *   either in source code form or as a compiled binary, for any purpose, commercial or non-commercial, and by any means. In jurisdictions that recognize copyright laws,
 *   the author or authors of this software dedicate any and all copyright interest in the software to the public domain. We make this dedication for the benefit of the
 *   public at large and to the detriment of our heirs and successors. We intend this dedication to be an overt act of relinquishment in perpetuity of all present and
 *   future rights to this software under copyright law. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 *   THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 *   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *   For more information, please refer to <http://unlicense.org/>
 *
 * Ours: the glow; the softness of the beam sideways, which is put into the small picture beforehand (post.ts), where it costs next to nothing; and a picture that need not end on a
 * whole pixel. Nothing in here moves by itself: no flicker, no noise, no rolling.
 */
import type { Raster } from './raster.ts';

/** What the shader is told, from the strength of the filter, the shape of the picture and SHARPNESS. */
export interface Tube {
  /** How far the glass bulges, sideways and up and down. */
  warp: [number, number];
  /** Scanline thinness: 0.50 = fused scanlines, 0.70 = recommended default, 1.00 = thinner scanlines (too thin). */
  thin: number;
  /** How much of its light every pixel gives to the one on its left, and to the one on its right. */
  smear: number;
  /** Phosphor mask: 0.25 = large amount of mask, 0.50 = recommended default, 1.00 = none. And how wide a third of it is, in canvas pixels. */
  mask: number; dot: number;
  /** Tonal curve, made by crtsTone. */
  tone: [number, number];
  /** Light that goes astray in the glass. */
  glow: number;
}

const LIFT = 1.08;
/**
 * CrtsTone, without contrast and saturation. "Exposure matching: given scan-line effect and mask always darkens image, uses generalized tonemapper to boost mid-level.
 * Note this can compress highlights and won't get back peak brightness, but best option if one doesn't want as much darkening."
 */
function crtsTone(thin: number, mask: number): [number, number] {
  // LITE R mask is {mask,1.0,1.0}. (Ours: his estimate comes out a little dark here, by as much as LIFT.)
  const lite = 0.5 + mask * 0.5, midOut = (0.18 / ((1.5 - thin) * (0.5 * lite + 0.5))) * LIFT, midIn = 0.18;
  return [(midOut - midIn) / ((1 - midIn) * midOut), (midIn - midIn * midOut) / (midOut - midIn * midOut)];
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** strength: the CRT option, 0..1. At 0 there is none of it, and no sideways softness either: the shader then shows bare pixels. */
export function tube(strength: number, resolution: number, { pixel, canvasWidth, canvasHeight }: Raster): Tube {
  // With two real pixels to a line there is no room for the dark between them.
  const thin = pixel < 3 ? 0.5 : mix(0.5, 0.85, strength), mask = 1 - 0.5 * strength, bulge = 0.03 * strength;
  return {
    warp: [bulge, bulge * (canvasHeight / canvasWidth) * 1.3], thin, mask, dot: Math.max(1, Math.floor(pixel / 3)), tone: crtsTone(thin, mask),
    smear: mix(0.2, 0, (resolution - 0.25) / 0.75) * Math.min(1, strength * 4), glow: 0.1 * strength,
  };
}

/** Where on the picture a place on the glass is, both 0..1 from the top left. The same sum as in the shader, for the mouse. */
export function through({ warp }: Tube, x: number, y: number): [number, number] {
  const u = x * 2 - 1, v = y * 2 - 1;
  return [(u * (1 + v * v * warp[0])) * 0.5 + 0.5, (v * (1 + u * u * warp[1])) * 0.5 + 0.5];
}

/** uPicture must be light when it is read ("input must be linear"), mix neighbours, and hold still at its edges. uTriad: how many threes of phosphors to a canvas pixel. */
export const CRT_FRAGMENT = /* glsl */`
uniform sampler2D uPicture, uGlow;
/** Size of the picture that can be seen, in its own pixels; what one pixel is of the texture; the canvas. */
uniform vec2 uInput, uTexel, uOutput, uWarp, uTone;
uniform float uThin, uMask, uTriad, uGlowing, uOn;

vec3 CrtsFetch(vec2 p) { return texture2D(uPicture, p * uTexel).rgb; }

// "Letting LCD/OLED pixel elements function like CRT phosphors, so 'phosphor' resolution scales with display resolution. Not applying any warp to the mask (want high frequency)."
// "The LITE version of the Aperture Grille is brighter. Uses {dark,1.0,1.0} for R channel."
vec3 CrtsMask(float x, float dark) {
  x = fract(x);
  return x < (1.0 / 3.0) ? vec3(dark, 1.0, 1.0) : x < (2.0 / 3.0) ? vec3(1.0, dark, 1.0) : vec3(1.0, 1.0, dark);
}

// "Input must be linear. Output color is linear."
// "Each output line has contribution from at most 2 scanlines. Scanlines are shaped by a windowed cosine function. This shape blends together well with only 2 lines of overlap."
vec3 CrtsFilter(vec2 ipos) {
  // "Convert to {-1 to 1} range. Distort pushes image outside {-1 to 1} range."
  vec2 pos = ipos * (2.0 / uOutput) - 1.0;
  pos *= vec2(1.0 + (pos.y * pos.y) * uWarp.x, 1.0 + (pos.x * pos.x) * uWarp.y);
  vec2 inside = 1.0 - clamp(pos * pos, 0.0, 1.0);
  float vin = clamp(inside.x * inside.y * uInput.y, 0.0, 1.0);
  // "Leave in {0 to inputSize}"
  pos = pos * uInput * 0.5 + uInput * 0.5;

  // "Snap to center of first scanline"
  float y0 = floor(pos.y - 0.5) + 0.5, off = pos.y - y0;
  // "Using Inigo's 'Improved Texture Interpolation' http://iquilezles.org/www/articles/texture/texture.htm"
  float xi = floor(pos.x + 0.5), xf = pos.x + 0.5 - xi;
  xf = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0);
  // "Coordinate adjusted bilinear fetch from 2 nearest scanlines"
  vec3 colA = CrtsFetch(vec2(xi + xf - 0.5, y0)), colB = CrtsFetch(vec2(xi + xf - 0.5, y0 + 1.0));

  // "Vertical filter. Scanline intensity is using sine wave. Easy filter window and integral used later in exposure."
  const float pi2 = 6.28318530717958;
  float scanA = cos(min(0.5, off * uThin) * pi2) * 0.5 + 0.5;
  float scanB = cos(min(0.5, (-off) * uThin + uThin) * pi2) * 0.5 + 0.5;
  vec3 color = (colA * scanA + colB * scanB + texture2D(uGlow, pos / uInput).rgb * uGlowing) * vin;
  color *= CrtsMask(ipos.x * uTriad, uMask);

  // "Tonal control": the curve goes by the brightest of the three, and the other two keep their ratio to it.
  return color / (max(color.r, max(color.g, color.b)) * uTone.x + uTone.y);
}

void main() {
  // Off: every pixel of the picture is a square.
  vec3 c = uOn > 0.0 ? CrtsFilter(gl_FragCoord.xy) : CrtsFetch(floor(gl_FragCoord.xy / uOutput * uInput) + 0.5);
  // Light to screen values with a gamma of 2 instead of sRGB's 2.2 or so: a square root for a power, on every pixel there is. post.ts makes light out of the picture by the same rule.
  gl_FragColor = vec4(sqrt(c), 1.0);
}`;
