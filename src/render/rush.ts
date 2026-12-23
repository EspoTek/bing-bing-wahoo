/**
 * Speed, as the picture shows it. Somebody who crosses the island three times a second would see another part of it in every frame: that is a strobe light. So from about ten
 * times a run on, a frame is drawn out into streaks along the way everything goes past, and does not replace the one before it but is laid over it, thinly: the world becomes
 * lines of its own colours running out of the place the camera is heading for, first at the edges, then everywhere. He himself is drawn on top of that, and stays sharp.
 */
import * as THREE from 'three';
import { smoothstep } from '../math.ts';
import { GLSL_TOOLS } from './jank.ts';

/** Metres a second of the camera at which it begins and at which it is all there is. A run is 9.6; whoever leaves the universe does about 4,000. */
const BEGINS = 130, FULL = 1500;
/** Seconds that a frame stays, at full speed. */
const LASTS = 0.22;
/** How much bigger the past gets per second, at most, and how far away (metres) things are thought to be when working it out. Seconds of that in a streak. */
const DRIFT = 2.6, DEEP = 24, STREAK = 0.16;
/** Seconds over which it lets go when he stops. */
const RELEASE = 0.12;

export interface Rush {
  /** Share of the picture that is still the old one: in the middle, and at the edges. */
  middle: number; edge: number;
  /** Where the past has gone to: added to a place on the screen (-1..1) it gives the place it comes from. x and y the same everywhere, z towards the middle or away from it. */
  flow: THREE.Vector3;
  /** The same, for as long as a streak is. */
  streak: THREE.Vector3;
}

export class Speed {
  readonly now: Rush = { middle: 0, edge: 0, flow: new THREE.Vector3(), streak: new THREE.Vector3() };
  private readonly last = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private fast = 0;
  private known = false;

  /** at: the camera's true place in metres, not wrapped into the level. A cut (`forget`) is not speed. */
  update(at: THREE.Vector3, camera: THREE.PerspectiveCamera, dt: number): Rush {
    const { now, way } = this;
    way.subVectors(at, this.last); this.last.copy(at);
    if (!this.known || dt <= 0) { way.set(0, 0, 0); this.known = true; }
    const far = way.length(), speed = dt > 0 ? far / dt : 0, target = smoothstep(Math.log(BEGINS), Math.log(FULL), Math.log(Math.max(1, speed)));
    this.fast = target > this.fast ? target : Math.max(target, this.fast - dt / RELEASE);
    now.edge = this.fast > 0 ? Math.exp(-dt / (LASTS * this.fast)) : 0;
    now.middle = now.edge * smoothstep(0.35, 0.95, this.fast);
    // Seen from the camera: straight ahead is -z, and then everything comes from the point it is heading for.
    way.transformDirection(camera.matrixWorldInverse);
    const e = camera.projectionMatrix.elements, rate = Math.min(speed / DEEP, DRIFT);
    now.streak.set(way.x * e[0]!, way.y * e[5]!, way.z);
    now.flow.copy(now.streak).multiplyScalar(1 - Math.exp(-rate * dt)); now.streak.multiplyScalar(rate * STREAK);
    return now;
  }
  /** The camera has been put somewhere else. */
  forget(): void { this.known = false; }
}

/** The new frame drawn out, and what was there before it, further on. In the end one of ten looks along the way is as good as another: they begin in another place in every pixel. */
export const RUSH_FRAGMENT = /* glsl */`
uniform sampler2D uFresh, uPast; uniform vec2 uRes, uShare; uniform vec3 uFlow, uStreak;
${GLSL_TOOLS}
void main() {
  vec2 p = gl_FragCoord.xy / uRes, q = p * 2.0 - 1.0;
  float share = mix(uShare.x, uShare.y, smoothstep(0.15, 0.95, length(q))), begin = bayer4(gl_FragCoord.xy);
  // Half the way towards where it came from, half of it the other way.
  vec2 streak = 0.5 * (uStreak.xy + q * uStreak.z) * share;
  vec3 fresh = vec3(0.0);
  for (int i = 0; i < 10; i++) fresh += texture2D(uFresh, p + streak * ((float(i) + begin) * 0.1 - 0.5)).rgb;
  vec2 back = 0.5 * (uFlow.xy + q * uFlow.z), more = streak * 0.12;
  vec3 past = (texture2D(uPast, p + back - more).rgb + texture2D(uPast, p + back).rgb + texture2D(uPast, p + back + more).rgb) / 3.0;
  gl_FragColor = vec4(mix(fresh * 0.1, past, share), 1.0);
}`;
