/** Everything between the player's hands and the sim, and everything flat on the screen. See README.md. */
import type * as THREE from 'three';
import type { FrameView, InputFrame, SimEvent } from '../contracts.ts';
import type { AudioEngine } from '../audio/index.ts';
import type { PlayerCharacter } from '../character/index.ts';
import type { Raster, Renderer } from '../render/index.ts';
import type { Sim } from '../sim/index.ts';
import { ChaseCamera } from './camera.ts';
import { Devices } from './devices.ts';
import { Glass } from './glass.ts';
import { Hud } from './hud.ts';
import { Menu } from './menu.ts';
import { defaultOptions, type Options } from './options.ts';
import { PauseSwitch } from './pause.ts';
import { MashDetector } from './press-queue.ts';
import { SaveFile, storageOrNull } from './save.ts';
import { Splash } from './splash.ts';
import { toWorld } from './stick.ts';
import { CSS } from './style.ts';

interface ShellDeps {
  sim: Sim; audio: AudioEngine; renderer: Renderer;
  /** For close-ups of his face. */
  character: Pick<PlayerCharacter, 'headWorld'>;
}

interface ShellSetup {
  /** Read and write the save. */
  persist: boolean;
  /** Pause when the player turns to another window. Not when a script holds the clock. */
  pauseWhenAway: boolean;
  /** The window is the game's own and fills the screen already. */
  ownWindow: boolean;
  /** Begin with the splash screen. */
  splash: boolean;
  /** How to close the game or get back to the launcher that opened it, or null in a plain browser tab. */
  leave: (() => void) | null;
}

export class Shell {
  readonly camera = new ChaseCamera();

  /** The stars that were in the save when the page was opened. */
  readonly savedStars: readonly string[];

  private readonly save: SaveFile;
  private readonly options: Options;
  private readonly devices: Devices;
  private readonly hud = new Hud();
  private readonly splash: Splash | null;
  private readonly menu: Menu;
  private readonly glass: Glass;
  private readonly mash = new MashDetector();
  private readonly pauseSwitch = new PauseSwitch();
  private deps: ShellDeps | null = null;

  constructor(ui: HTMLElement, canvas: HTMLCanvasElement, { persist, pauseWhenAway, ownWindow, splash, leave }: ShellSetup) {
    this.splash = splash ? new Splash() : null;
    this.save = new SaveFile(persist ? storageOrNull() : null);
    const saved = this.save.read();
    this.savedStars = saved.stars;
    this.options = { ...defaultOptions(), ...saved.options };

    const style = document.createElement('style');
    style.textContent = CSS;
    ui.append(style);
    this.menu = new Menu(ui, {
      options: this.options,
      setOption: (key, value) => this.setOption(key, value),
      resume: byMouse => this.resume(byMouse),
      respawn: byMouse => { this.parts.sim.respawn(); this.resume(byMouse); },
      startOver: () => this.startOver(),
      leave,
      ownWindow,
      sound: kind => this.parts.audio.ui(kind),
      at: (x, y) => this.parts.renderer.at(x, y),
    });
    this.glass = new Glass([...this.hud.layers, ...(this.splash ? [this.splash] : []), this.menu]);
    this.devices = new Devices(canvas, {
      gesture: () => { this.parts.audio.unlock(); this.splash?.skip(); },
      pause: () => this.pause(),
      away: () => { if (pauseWhenAway) this.pause(); },
      menu: command => this.menu.command(command),
      isPaused: () => this.paused,
    });
  }

  get paused(): boolean { return this.pauseSwitch.paused; }
  /** The splash screen is up: nothing in the world has happened yet. */
  get waiting(): boolean { return this.splash?.visible ?? false; }

  /** Yaw the controls are relative to. Writable, for tests and for aiming screenshots. */
  get camYaw(): number { return this.camera.yaw; }
  set camYaw(yaw: number) { this.camera.yaw = yaw; }

  private get parts(): ShellDeps {
    if (!this.deps) throw new Error('Shell.attach() has not been called yet');
    return this.deps;
  }

  attach(deps: ShellDeps): void {
    this.deps = deps;
    this.camera.yaw = deps.sim.level.spawn.camYaw;
    const { character } = deps;
    this.camera.head = () => { const { x, y, z } = character.headWorld(); return { x, y, z }; };
    this.applyOptions();
  }

  // ------------------------------------------------------------ pausing

  private pause(): void {
    if (!this.pauseSwitch.pause()) return;
    this.menu.open();
    this.devices.enterMenu();
  }

  /** At once: no fade, no countdown. Pausing in mid-air and going on is a move. */
  private resume(byMouse: boolean): void {
    this.pauseSwitch.resume();
    this.menu.close();
    this.devices.leaveMenu(byMouse);
  }

  /** A new page is a new game: the player is dropped in again with nothing. */
  private startOver(): void {
    this.save.forgetStars();
    location.reload();
  }

  private setOption<K extends keyof Options>(key: K, value: Options[K]): void {
    this.options[key] = value;
    this.save.setOption(key, value);
    this.applyOptions();
  }

  private applyOptions(): void {
    const { audio, renderer } = this.parts;
    const { master, music, sound, resolution, crt, weirdness } = this.options;
    audio.setVolumes({ master, music, sound });
    renderer.setOptions({ resolution, crt });
    this.camera.weirdness = weirdness;
  }

  // ------------------------------------------------------------ the loop

  /** Once per rendered frame, before the ticks: read devices, turn the camera. */
  poll(dt: number): void {
    const turned = this.devices.poll(dt, this.options);
    if (this.paused) return;
    if (this.splash?.visible) {
      this.splash.update(dt);
      if (!this.splash.visible) this.devices.forgetPresses();
    } else this.camera.turn(turned.yaw, turned.pitch);
  }

  /** Once per tick: the input for it, with latched presses consumed. */
  sample(): InputFrame {
    const { jump, crouch, attack } = this.devices.buttons;
    const j = jump.take(), c = crouch.take(), a = attack.take();
    this.mash.step(j.pressed);
    this.camera.mashing = this.mash.mashing;
    return {
      ...toWorld(this.devices.stick(), this.camYaw), camYaw: this.camYaw,
      jump: j.held, crouch: c.held, attack: a.held, jumpPressed: j.pressed, crouchPressed: c.pressed, attackPressed: a.pressed,
      resumed: this.pauseSwitch.takeResumed(),
    };
  }

  onEvents(events: SimEvent[]): void {
    this.camera.onEvents(events);
    this.hud.onEvents(events);
    for (const e of events) if (e.type === 'star') this.save.addStar(e.starId);
  }

  /** Once per rendered frame, after the ticks: place the camera, update the counters and the menu. picture: what Renderer.fit() said. */
  update(frame: FrameView, camera: THREE.PerspectiveCamera, picture: Raster): void {
    const pose = this.camera.update(frame, camera.aspect);
    const flat = Math.cos(pose.pitch);
    camera.position.set(pose.x, pose.y, pose.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(pose.x + Math.sin(pose.yaw) * flat, pose.y - Math.sin(pose.pitch), pose.z + Math.cos(pose.yaw) * flat);
    camera.rotateZ(pose.roll);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    this.hud.update(frame, picture);
    this.menu.update(frame.dt, picture);
    const glass = this.glass.update(picture);
    this.parts.renderer.lay(glass.flat, glass.drawn);
  }
}
