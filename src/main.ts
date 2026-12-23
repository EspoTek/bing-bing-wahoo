/**
 * Boot and the main loop: input -> fixed 30 Hz sim -> events -> everything that draws or sounds.
 *
 * URL hash flags (for development and tests, `index.html#manual&tp=0,500,0`):
 *   seed=N       sim seed                      tp=x,y,z[,yaw]  start there (sim units, radians)
 *   stars=N      start with the first N stars  nosave          neither read nor write the save
 *   tas=name     play a TAS route (dev only)   manual          no real-time loop; drive with __bbw.advance()
 *   palette=...  given by Omarchy's Game Vibes launcher, which is a page to go back to: the menu has LEAVE then
 *   desktop      given by desktop/main.mjs, a program with a full-screen window of its own: LEAVE closes it, and FULL SCREEN is not offered
 */
import { started } from './shell/failure.ts'; // before everything that might fail
import { Vector3 } from 'three';
import { indexPU, NO_INPUT, PU, TICK, UNIT, wrapPU, type FrameView, type InputFrame, type SimEvent } from './contracts.ts';
import { clamp, turnTo } from './math.ts';
import { AudioEngine } from './audio/index.ts';
import { buildLevel } from './level/index.ts';
import { EntityCast } from './npc/index.ts';
import { PlayerCharacter } from './character/index.ts';
import { contextOrNull, Renderer, startPainting } from './render/index.ts';
import { Shell } from './shell/index.ts';
import { Sim } from './sim/index.ts';
import type { Route } from './tas/index.ts';

const flags = new URLSearchParams(location.hash.slice(1));
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;

const context = contextOrNull(canvas);
if (!context) throw new Error('this browser has no WebGL 2, or it is switched off.');
// Pictures are painted by workers and shaders compiled by the driver while the level is being built here. Nothing is shown before
// all of it is ready (see the end of this file).
const painters = startPainting();
const renderer = new Renderer(canvas, context);
await painters.begun;
const level = buildLevel();
const manual = flags.has('manual');
const desktop = flags.has('desktop');
const shell = new Shell(ui, canvas, {
  persist: !flags.has('nosave') && !flags.has('tas'), pauseWhenAway: !manual, ownWindow: desktop, splash: !desktop && !manual,
  leave: desktop ? () => close() : flags.has('palette') ? () => history.back() : null,
});
const starIds = level.entities.flatMap(e => (e.kind === 'star' ? [e.id] : []));
const collected = flags.has('stars') ? starIds.slice(0, Number(flags.get('stars')))
  // An update may have removed or renamed stars that a save still names.
  : shell.savedStars.filter(id => starIds.includes(id));
const sim = new Sim(level, { collected, seed: Number(flags.get('seed') ?? 1) });
const character = new PlayerCharacter();
const cast = new EntityCast(level);
const audio = new AudioEngine(painters.dry);
renderer.stage(level, character.object, cast.object);
shell.attach({ sim, audio, renderer, character });

if (flags.has('tp')) {
  const [x, y, z, yaw] = flags.get('tp')!.split(',').map(Number);
  sim.teleport({ x: x!, y: y!, z: z! }, yaw ?? 0);
}
// Routes are walkthroughs, so the built game does not contain them.
const route: Route | null = import.meta.env.DEV && flags.has('tas') ? (await import('./tas/index.ts')).makeRoute(flags.get('tas')!) : null;
route?.start(sim);

let time = 0;
const look = new Vector3();
let accumulator = 0;

function tick(input: InputFrame): SimEvent[] {
  return sim.step(route ? route.next(sim) ?? { ...NO_INPUT } : input);
}

function view(dt: number, alpha: number): FrameView {
  const { pos, prevPos, yaw, prevYaw } = sim.player;
  const x = prevPos.x + (pos.x - prevPos.x) * alpha;
  const y = prevPos.y + (pos.y - prevPos.y) * alpha;
  const z = prevPos.z + (pos.z - prevPos.z) * alpha;
  renderer.camera.getWorldDirection(look);
  return {
    sim, dt, time, alpha,
    playerPos: { x: wrapPU(x) * UNIT, y: y * UNIT, z: wrapPU(z) * UNIT },
    playerYaw: prevYaw + turnTo(prevYaw, yaw) * alpha,
    // The picture's own direction: during close-ups the shell keeps the controls relative to another one.
    camYaw: Math.atan2(look.x, look.z),
    universe: { x: indexPU(x), z: indexPU(z) },
    paused: shell.paused,
  };
}

function present(events: SimEvent[], dt: number, alpha: number): void {
  time += dt;
  const picture = renderer.fit();
  const frame = view(dt, alpha);
  if (events.length) {
    character.onEvents(events, frame);
    cast.onEvents(events, frame);
    renderer.onEvents(events, frame);
    audio.onEvents(events, frame);
    shell.onEvents(events);
  }
  character.update(frame);
  cast.update(frame);
  shell.update(frame, renderer.camera, picture);
  audio.update(frame);
  renderer.render(frame);
}

let last = performance.now();
let work = 0;
function loop(now: number): void {
  requestAnimationFrame(loop);
  const began = performance.now();
  // The first frame may bear a time from before `last` was taken.
  const dt = clamp((now - last) / 1000, 0, 0.1);
  last = now;
  // A window without a size (minimised, or a frame that is not open yet) has no picture and no aspect: like a hidden tab, the game waits.
  if (innerWidth === 0 || innerHeight === 0) return;
  const events: SimEvent[] = [];
  renderer.keepUp(dt, work);
  shell.poll(dt);
  if (!shell.paused && !shell.waiting) {
    accumulator += dt;
    while (accumulator >= TICK) {
      accumulator -= TICK;
      events.push(...tick(shell.sample()));
    }
  }
  // No time passes behind the splash screen, not even for the camera: the drop is the same with and without it.
  present(events, shell.waiting && !shell.paused ? 0 : dt, accumulator / TICK);
  work = (performance.now() - began) / 1000;
}

/** Hooks for tools/look.mjs and for poking at the game from the console. */
const debug = {
  sim, level, renderer, character, cast, audio, shell, PU,
  /** Manual mode: run ticks with one held input, presenting a frame after each, so animation and camera advance as they would live. */
  advance(ticks: number, input: Partial<InputFrame> = {}): SimEvent[] {
    const all: SimEvent[] = [];
    for (let i = 0; i < ticks; i++) {
      const events = tick({ ...NO_INPUT, camYaw: shell.camYaw, ...input });
      all.push(...events);
      present(events, TICK, 1);
    }
    return all;
  },
};
type BbwDebug = typeof debug;

await painters.dry;
(globalThis as unknown as { __bbw: BbwDebug }).__bbw = debug;
last = performance.now();

if (manual) { present([], TICK, 1); started(); } else requestAnimationFrame(now => { loop(now); started(); });
