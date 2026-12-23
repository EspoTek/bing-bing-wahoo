/** The material factory. The shader itself is in jank.ts, the world's own material in level.ts. */
import * as THREE from 'three';
import { jank, JankMaterial } from './jank.ts';
import { dressed, painted } from './studio.ts';

export interface JankOptions {
  /** Use paintTexture for canvas-drawn ones. Its offset and repeat count, and unless the material is transparent it is cut out where alpha is below 0.5. */
  map?: THREE.Texture;
  color?: THREE.ColorRepresentation;
  /** 0..1 self-illumination, for things that must read in the dark. */
  glow?: number;
  /** Vertex jitter strength; 1 is the level's own. Characters usually want less so that faces stay readable. */
  jitter?: number;
  /** Perspective-incorrect PS1 texture warping, 0..1. */
  affine?: number;
  transparent?: boolean;
  opacity?: number;
  doubleSided?: boolean;
  vertexColors?: boolean;
  /** Fake shiny highlight like an over-phonged Source model, 0..1. */
  shine?: number;
}

/**
 * The one material factory for everything in the game but the world itself. Works on Mesh, SkinnedMesh (with morph targets) and InstancedMesh.
 * Lights in the scene are ignored: the world's light is in jank.ts.
 */
export function makeJankMaterial({ map, color = '#ffffff', glow = 0, shine = 0, jitter = 1, affine = 0.3, opacity = 1, transparent = opacity < 1, doubleSided = false, vertexColors = false }: JankOptions = {}): JankMaterial {
  if (map) map.colorSpace = THREE.NoColorSpace;
  return new JankMaterial({ map, color: new THREE.Color(color), glow, shine, jitter, affine, opacity }, {
    transparent, opacity, depthWrite: !transparent, vertexColors, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
}

/** A canvas that stays in ordinary memory. Left to itself the browser puts it on the graphics card, and every one of them then stops the game for some milliseconds. */
export function inMemory(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('inMemory: no 2d context');
  return ctx;
}

/** Paint a small texture on a canvas; comes back nearest-filtered, repeating and in the right colour space. */
export function paintTexture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D, width: number, height: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  paint(inMemory(canvas), width, height);
  return dressed(new THREE.CanvasTexture(canvas));
}

jank.uEnv.value = painted('reflection');
