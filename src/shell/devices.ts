/** Keyboard, mouse, wheel and gamepads. Keeps the physical state of everything, whether or not the game is paused. */
import type { Options } from './options.ts';
import { Button } from './press-queue.ts';
import { deadzone, digital, stronger, WheelCounter, type Stick } from './stick.ts';

export type MenuCommand = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'resume' | 'leave';

interface DeviceEvents {
  /** Any key, click or pad button: browsers allow sound after one. */
  gesture(): void;
  /** The pause control, while playing. */
  pause(): void;
  /** The player is looking at another window now. */
  away(): void;
  /** A menu command, while paused. */
  menu(command: MenuCommand): void;
  isPaused(): boolean;
}

type GameButton = 'jump' | 'crouch' | 'attack';

const KEYS: Record<string, GameButton> = {
  Space: 'jump', ShiftLeft: 'crouch', ShiftRight: 'crouch', KeyC: 'crouch', KeyJ: 'attack', KeyF: 'attack',
};
const MOVE = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'] };
const TURN = { left: 'KeyQ', right: 'KeyE' };
const PAUSE = ['Escape', 'KeyP'];
const MENU_KEYS: Record<string, MenuCommand> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', KeyP: 'resume', KeyQ: 'leave',
};
const OURS = new Set([...Object.keys(KEYS), ...Object.values(MOVE).flat(), ...Object.values(TURN), ...PAUSE, ...Object.keys(MENU_KEYS)]);

const MOUSE: Record<number, GameButton> = { 0: 'attack', 2: 'crouch' };

/** Indices of the "standard" gamepad mapping. */
const PAD: { button: number; game: GameButton }[] = [
  { button: 0, game: 'jump' }, { button: 1, game: 'jump' }, { button: 2, game: 'attack' }, { button: 3, game: 'attack' },
  { button: 4, game: 'crouch' }, { button: 6, game: 'crouch' }, { button: 7, game: 'crouch' },
];
const PAD_START = 9;
const PAD_MENU: Record<number, MenuCommand> = { 0: 'ok', 1: 'back', [PAD_START]: 'resume', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

/** Radians per pixel, and per second. */
const MOUSE_RATE = 0.0024;
const KEY_RATE = 2.4;
const PAD_RATE = 3.4;
const PAD_REPEAT_FIRST = 0.38;
const PAD_REPEAT = 0.09;

export class Devices {
  readonly buttons: Record<GameButton, Button> = { jump: new Button(), crouch: new Button(), attack: new Button() };

  private readonly canvas: HTMLCanvasElement;
  private readonly on: DeviceEvents;
  private readonly keys = new Set<string>();
  private readonly wheel = new WheelCounter();
  private mouseX = 0;
  private mouseY = 0;
  private focused = true;
  private keyTurn = 0;
  private menuKey: string | null = null;

  /** The player has clicked on the game: they want the mouse to steer the camera. */
  private wantsLock = false;
  /** We have asked for the lock to be dropped, so its loss is not the player pressing Esc. */
  private dropping = false;

  private padStick: Stick = { x: 0, y: 0 };
  private padCamera: Stick = { x: 0, y: 0 };
  private readonly padDown = new Set<string>();
  private padMenu: { command: MenuCommand; wait: number } | null = null;
  /** False from the moment of pausing until the stick has been let go. */
  private padMenuReady = false;
  /** The browser does not let us see any. */
  private padsForbidden = false;
  private seen = false;

  constructor(canvas: HTMLCanvasElement, on: DeviceEvents) {
    this.canvas = canvas;
    this.on = on;
    addEventListener('keydown', e => this.keyDown(e));
    addEventListener('keyup', e => this.keyUp(e));
    addEventListener('mousedown', e => this.mouseDown(e));
    addEventListener('mouseup', e => this.release(`mouse${e.button}`));
    addEventListener('mousemove', e => { if (this.locked) { this.mouseX += e.movementX; this.mouseY += e.movementY; } });
    addEventListener('wheel', e => this.wheelTurned(e), { passive: false });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => { this.focused = false; this.releaseAll(); this.on.away(); });
    addEventListener('focus', () => { this.focused = true; });
    document.addEventListener('pointerlockchange', () => this.lockChanged());
  }

  // ------------------------------------------------------------ keyboard and mouse

  private keyDown(e: KeyboardEvent): void {
    // Leave the browser its own shortcuts.
    if (e.ctrlKey || e.metaKey || e.altKey || !OURS.has(e.code)) return;
    e.preventDefault();
    this.on.gesture();
    const wasPaused = this.on.isPaused();
    if (wasPaused) {
      const command = MENU_KEYS[e.code];
      const steps = command === 'up' || command === 'down' || command === 'left' || command === 'right';
      // A direction still held from playing must not wander off "resume": only keys pressed in the menu repeat.
      if (!e.repeat) this.menuKey = e.code;
      if (command && (!e.repeat || (steps && this.menuKey === e.code))) this.on.menu(command);
    } else if (PAUSE.includes(e.code) && !e.repeat) {
      this.on.pause();
    }
    if (e.repeat) return;
    // After Esc a browser keeps the pointer to itself for a second. The first key after that gets it back, so nobody has to click (and punch) for it.
    if (!wasPaused && !this.on.isPaused()) this.lockAgain();
    this.keys.add(e.code);
    const game = KEYS[e.code];
    // The jump that chose "resume" is also a jump. The menu keeps every other press.
    if (game) this.buttons[game].down(e.code, !this.on.isPaused());
  }

  private keyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    const game = KEYS[e.code];
    if (game) this.buttons[game].up(e.code);
  }

  private mouseDown(e: MouseEvent): void {
    this.on.gesture();
    // The middle button would start the browser's autoscroll.
    if (e.button === 1) e.preventDefault();
    const paused = this.on.isPaused();
    if (!paused && !this.locked) { this.wantsLock = true; this.requestLock(); }
    const game = MOUSE[e.button];
    if (game) this.buttons[game].down(`mouse${e.button}`, !paused);
  }

  private release(source: string): void { for (const b of Object.values(this.buttons)) b.up(source); }

  private wheelTurned(e: WheelEvent): void {
    e.preventDefault();
    if (this.on.isPaused()) return;
    const n = this.wheel.presses(e);
    for (let i = 0; i < n; i++) this.buttons.jump.tap();
  }

  private releaseAll(): void {
    this.keys.clear();
    this.padDown.clear();
    this.padMenu = null;
    this.mouseX = this.mouseY = 0;
    this.padStick = this.padCamera = { x: 0, y: 0 };
    for (const b of Object.values(this.buttons)) b.release();
  }

  // ------------------------------------------------------------ pointer lock

  private get locked(): boolean { return document.pointerLockElement === this.canvas; }

  /**
   * Browsers may say no: Chromium does for about a second after Esc, and always without a recent click. That is expected.
   * The game plays on without the lock, and the next click asks again.
   */
  private requestLock(): void {
    // Older browsers return nothing here and say no with an event instead.
    const asked: Promise<void> | undefined = this.canvas.requestPointerLock();
    asked?.catch((e: unknown) => { if (!(e instanceof DOMException)) throw e; });
  }

  private lockChanged(): void {
    if (this.locked) {
      // It arrived after the game was paused again.
      if (this.on.isPaused()) this.freeMouse();
      return;
    }
    this.mouseX = this.mouseY = 0;
    if (this.dropping) {
      this.dropping = false;
      // Unpaused before the browser had let go: take it back.
      if (!this.on.isPaused()) this.lockAgain();
    } else if (!this.on.isPaused()) {
      // Esc. The browser keeps that key press to itself, so this is the only sign of it.
      this.on.pause();
    }
  }

  /** The menu opens. Whatever is held down now belongs to the game, not to the menu. */
  enterMenu(): void {
    this.menuKey = null;
    this.padMenuReady = false;
    this.freeMouse();
  }

  private freeMouse(): void {
    if (!this.locked) return;
    this.dropping = true;
    document.exitPointerLock();
  }

  /** The game goes on. Takes the mouse back if the player uses it: they clicked "resume", or had clicked on the game before. */
  leaveMenu(byMouse: boolean): void {
    if (byMouse) this.wantsLock = true;
    this.lockAgain();
  }

  private lockAgain(): void { if (this.wantsLock && !this.locked) this.requestLock(); }

  // ------------------------------------------------------------ gamepads

  /** There is a gamepad we can use. Browsers say nothing about one before a button on it is pressed. */
  get padSeen(): boolean { return this.seen; }

  /**
   * What is plugged in. A page that came over plain http has no such function in some browsers, and one inside another page may not be allowed to call it. Neither is an
   * error: the game is played without pads then, and says so once.
   */
  private pads(): readonly (Gamepad | null)[] {
    if (this.padsForbidden) return [];
    try {
      if ('getGamepads' in navigator) return navigator.getGamepads();
      console.info('No gamepads: this browser only shows them to pages that came over https.');
    } catch (e) {
      if (!(e instanceof DOMException)) throw e;
      console.info(`No gamepads: ${e.message}`);
    }
    this.padsForbidden = true;
    return [];
  }

  private readPads(dt: number): void {
    let stick: Stick = { x: 0, y: 0 };
    let camera: Stick = { x: 0, y: 0 };
    let menu: MenuCommand | null = null;
    const down = new Set<string>();
    for (const pad of this.pads()) {
      if (!pad || pad.mapping !== 'standard') continue;
      this.seen = true;
      // Two axes to a stick. The pads of 1991 have one stick, which is a cross, and are "standard" as well.
      const [lx, ly, rx, ry] = pad.axes;
      if (pad.axes.length >= 2) stick = stronger(stick, deadzone(lx!, -ly!));
      if (pad.axes.length >= 4) camera = stronger(camera, deadzone(rx!, -ry!));
      pad.buttons.forEach((b, i) => {
        const name = `pad${pad.index}.${i}`;
        // Triggers travel: press at a third of the way, let go at a fifth.
        if (b.value > (this.padDown.has(name) ? 0.2 : 0.33)) down.add(name);
      });
      for (const [i, command] of Object.entries(PAD_MENU)) {
        const name = `pad${pad.index}.${i}`;
        if (down.has(name) && !this.padDown.has(name)) this.padPressed(Number(i), command);
        if (Number(i) >= 12 && down.has(name)) menu = command;
      }
      for (const { button, game } of PAD) {
        const name = `pad${pad.index}.${button}`;
        if (down.has(name)) this.buttons[game].down(name, !this.on.isPaused());
        else this.buttons[game].up(name);
      }
    }
    // A pad that was unplugged takes its buttons with it.
    for (const name of this.padDown) if (!down.has(name)) this.release(name);
    this.padDown.clear();
    for (const name of down) this.padDown.add(name);
    this.padStick = stick;
    this.padCamera = camera;
    if (Math.hypot(stick.x, stick.y) > 0.6) menu = Math.abs(stick.x) > Math.abs(stick.y) ? (stick.x > 0 ? 'right' : 'left') : (stick.y > 0 ? 'up' : 'down');
    this.repeatPadMenu(menu, dt);
  }

  private padPressed(button: number, command: MenuCommand): void {
    this.on.gesture();
    if (this.on.isPaused()) { if (button < 12) this.on.menu(command); } else if (button === PAD_START) this.on.pause();
  }

  /** The stick and the d-pad walk through the menu, faster when held. */
  private repeatPadMenu(command: MenuCommand | null, dt: number): void {
    if (!command) this.padMenuReady = true;
    if (!command || !this.padMenuReady || !this.on.isPaused()) { this.padMenu = null; return; }
    if (this.padMenu?.command !== command) this.padMenu = { command, wait: PAD_REPEAT_FIRST };
    else if ((this.padMenu.wait -= dt) <= 0) this.padMenu.wait = PAD_REPEAT;
    else return;
    this.on.menu(command);
  }

  // ------------------------------------------------------------ what the game reads

  /** Once per frame. Returns how far the player turned the camera since the last one, in radians. */
  poll(dt: number, options: Options): { yaw: number; pitch: number } {
    if (this.focused) this.readPads(dt);
    const mouse = MOUSE_RATE * options.mouseSpeed;
    // Q and E take a moment to get up to speed, so that a tap is a small correction.
    const want = Number(this.keys.has(TURN.left)) - Number(this.keys.has(TURN.right));
    this.keyTurn = want === 0 ? 0 : this.keyTurn + (want - this.keyTurn) * (1 - Math.exp(-9 * dt));
    const pad = PAD_RATE * options.padSpeed * dt;
    const curve = Math.hypot(this.padCamera.x, this.padCamera.y);
    const yaw = -this.mouseX * mouse - this.padCamera.x * curve * pad + this.keyTurn * KEY_RATE * dt;
    const pitch = (this.mouseY * mouse - this.padCamera.y * curve * pad * 0.7) * (options.invertY ? -1 : 1);
    this.mouseX = this.mouseY = 0;
    return { yaw, pitch };
  }

  /** Where the player is steering, relative to the camera. */
  stick(): Stick {
    const held = (codes: string[]) => codes.some(c => this.keys.has(c));
    return stronger(digital(held(MOVE.left), held(MOVE.right), held(MOVE.up), held(MOVE.down)), this.padStick);
  }
}
