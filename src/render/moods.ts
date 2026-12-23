/** What the air is like in each part of the map, and the slide from one to the next. */
import * as THREE from 'three';
import type { RegionId } from '../contracts.ts';
import { jank, raw } from './jank.ts';

interface Mood {
  fog: string; near: number; far: number;
  /** Light from above, from below, from the sun. */
  sky: string; ground: string; sun: string;
  /** The painted sky is multiplied by this; open = how much of it can be seen at all (0 indoors: only fog out there). */
  tint: string; open: number;
  /** Strength of the light the player carries. */
  lamp: number;
  water: string;
}
export type Place = RegionId | 'nowhere' | 'underwater';

const MOODS: Record<Place, Mood> = {
  nowhere:    { fog: '#b4ccd4', near: 90, far: 620, sky: '#8098c8', ground: '#5c5440', sun: '#ffecb8', tint: '#ffffff', open: 1, lamp: 0, water: '#3c9cac' },
  meadow:     { fog: '#c0d8c8', near: 90, far: 600, sky: '#7894c4', ground: '#505838', sun: '#f0dca4', tint: '#ffffff', open: 1, lamp: 0, water: '#3c9cac' },
  village:    { fog: '#e4c890', near: 70, far: 480, sky: '#9c94b0', ground: '#6c5034', sun: '#ffd890', tint: '#ffe8c0', open: 1, lamp: 0, water: '#4c9c94' },
  castle:     { fog: '#a894b4', near: 60, far: 430, sky: '#8480b8', ground: '#4c4050', sun: '#ffd0b4', tint: '#dcc0e8', open: 1, lamp: 0, water: '#4c7ca4' },
  lake:       { fog: '#94d4cc', near: 60, far: 440, sky: '#78b4c8', ground: '#3c645c', sun: '#f4f8c8', tint: '#c8fff0', open: 1, lamp: 0, water: '#30acac' },
  construct:  { fog: '#a4b0b8', near: 60, far: 460, sky: '#8c98a8', ground: '#5c5c64', sun: '#b8b4ac', tint: '#d0d8e0', open: 1, lamp: 0, water: '#5c8c9c' },
  mountain:   { fog: '#c8dcf4', near: 45, far: 420, sky: '#84a4e0', ground: '#5c6c94', sun: '#e8d8c0', tint: '#dcecff', open: 1, lamp: 0, water: '#4c94c8' },
  guts:       { fog: '#480810', near: 6, far: 85, sky: '#a4343c', ground: '#6c1420', sun: '#8c4434', tint: '#c02c30', open: 0, lamp: 0.5, water: '#a4b428' },
  cave:       { fog: '#04060c', near: 5, far: 60, sky: '#283450', ground: '#141820', sun: '#141824', tint: '#101828', open: 0, lamp: 0.95, water: '#1c5c7c' },
  surf:       { fog: '#e078b0', near: 60, far: 430, sky: '#a878d8', ground: '#404c8c', sun: '#ffc89c', tint: '#ff9cd4', open: 1, lamp: 0, water: '#3cb4d8' },
  sky:        { fog: '#fce0cc', near: 120, far: 700, sky: '#a8b4e4', ground: '#a88c98', sun: '#fff0cc', tint: '#fff0e8', open: 1, lamp: 0, water: '#5cbcd8' },
  underwater: { fog: '#0c4c5c', near: 1, far: 40, sky: '#4c9ca4', ground: '#1c4450', sun: '#5cb4a4', tint: '#2c8c94', open: 0, lamp: 0.25, water: '#58c4c4' },
};

const parsed = Object.fromEntries(Object.entries(MOODS).map(([id, m]) => [id, {
  fog: raw(m.fog, new THREE.Vector3()), sky: raw(m.sky, new THREE.Vector3()), ground: raw(m.ground, new THREE.Vector3()), sun: raw(m.sun, new THREE.Vector3()),
  tint: raw(m.tint, new THREE.Vector3()), water: raw(m.water, new THREE.Vector3()), near: m.near, far: m.far, open: m.open, lamp: m.lamp,
}])) as Record<Place, { fog: THREE.Vector3; sky: THREE.Vector3; ground: THREE.Vector3; sun: THREE.Vector3; tint: THREE.Vector3; water: THREE.Vector3; near: number; far: number; open: number; lamp: number }>;

/** Uniforms only the sky and the water use. */
export const air = { uSkyTint: { value: new THREE.Vector3(1, 1, 1) }, uOpen: { value: 1 }, uWater: { value: raw('#3c9cac', new THREE.Vector3()) } };
let lamp = 0;

/** Moves every shared light and fog value towards the given place. dt <= 0 jumps there. */
export function breatheIn(place: Place, dt: number): void {
  const to = parsed[place];
  // Walking into the dark is quick; the rest slides over in a second or so.
  const k = dt <= 0 ? 1 : 1 - Math.exp(-dt * (place === 'underwater' ? 14 : to.open < 0.5 ? 4.5 : 2.6));
  jank.uFogColor.value.lerp(to.fog, k); jank.uSkyLight.value.lerp(to.sky, k); jank.uGroundLight.value.lerp(to.ground, k); jank.uSunColor.value.lerp(to.sun, k);
  air.uSkyTint.value.lerp(to.tint, k); air.uWater.value.lerp(to.water, k);
  jank.uFogRange.value.x += (to.near - jank.uFogRange.value.x) * k;
  jank.uFogRange.value.y += (to.far - jank.uFogRange.value.y) * k;
  air.uOpen.value += (to.open - air.uOpen.value) * k;
  lamp += (to.lamp - lamp) * k;
  jank.uLamp.value.w = lamp < 0.01 ? 0 : lamp;
}
