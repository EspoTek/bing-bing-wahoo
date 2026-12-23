/**
 * The pause menu: the only words in the game. Drawn on the glass in the same pixels as the counters, works from keyboard, mouse and pad. What the mouse touches are elements
 * of the page with nothing in them, lying where the rows are seen.
 */
import type { Raster } from '../render/index.ts';
import type { MenuCommand } from './devices.ts';
import type { Layer } from './glass.ts';
import { SLIDERS, snapSlider, TOGGLES, type Options, type SliderKey, type ToggleKey } from './options.ts';
import { context, drawCone, drawEye, drawText, hash, PALETTE, plot, textWidth, type TextStyle } from './pixels.ts';

interface MenuHost {
  readonly options: Options;
  setOption<K extends keyof Options>(key: K, value: Options[K]): void;
  resume(byMouse: boolean): void;
  respawn(byMouse: boolean): void;
  startOver(): void;
  /** Null when there is nowhere to go. */
  readonly leave: (() => void) | null;
  /** Then FULL SCREEN is not a choice. */
  readonly ownWindow: boolean;
  sound(kind: 'move' | 'ok' | 'back'): void;
  /** The pixel of the picture that is seen at a place on the page. */
  at(clientX: number, clientY: number): [number, number];
}

type Row =
  | { kind: 'action'; label: () => string; run: (byMouse: boolean) => void }
  | { kind: 'slider'; key: SliderKey }
  | { kind: 'toggle'; label: string; get: () => boolean; set: (on: boolean) => void };

/** A page, painted: the slab with whatever is written on it for good, and a drawing and an element for each row, that far from its top. */
interface Built { panel: HTMLElement; slab: HTMLCanvasElement; rows: { row: Row; element: HTMLElement; ctx: CanvasRenderingContext2D; top: number }[] }
interface Page { width: number; rowHeight: number; rows: Row[]; table?: readonly (readonly string[])[] }
type PageName = 'main' | 'options' | 'controls';

const CONTROLS = [
  ['', 'KEYBOARD', 'MOUSE', 'GAMEPAD'],
  ['MOVE', 'WASD, ARROWS', '', 'LEFT STICK'],
  ['CAMERA', 'Q, E', 'MOVE', 'RIGHT STICK'],
  ['JUMP', 'SPACE', 'WHEEL', 'A, B'],
  ['CROUCH', 'SHIFT, C', 'RIGHT', 'LT, RT, LB'],
  ['PUNCH, GRAB', 'J, F', 'LEFT', 'X, Y'],
  ['PAUSE', 'ESC, P', '', 'START'],
] as const;
/** Left edges of the columns, in art pixels. */
const COLUMNS = [6, 90, 184, 232];
const TABLE_ROW = 16;

/** Space around the rows inside the slab, and how thick the slab is. */
const PAD = 12;
const THICK = 5;
/** What is behind the menu while it is open: the world, that much darker. */
const VEIL = '#1a0d2280';
const INDENT = 24;
const BAR = 84;
const BAR_END = 12;
const KNOB = 5;

const FPS = 10;
/** Beats that must lie between START OVER and yes, really. */
const SURE = 6;

export class Menu implements Layer {
  stale = false;
  private readonly host: MenuHost;
  private readonly root = document.createElement('div');
  private readonly pages: Record<PageName, Page>;
  private page: PageName = 'main';
  private selected = 0;
  /** Where the options and controls pages were opened from. */
  private mainRow = 0;
  /** Beat at which START OVER was chosen once, or null. */
  private armed: number | null = null;
  /** Pages as they have been painted. Kept, because painting a slab takes longer than a pause may. */
  private readonly built = new Map<PageName, Built>();
  /** The picture the elements have been laid out for, and which page. */
  private laid: { picture: Raster; page: PageName } | null = null;
  private jolt = 0;
  private clock = 0;
  private beat = 0;

  constructor(parent: HTMLElement, host: MenuHost) {
    this.host = host;
    const back: Row = { kind: 'action', label: () => 'BACK', run: () => this.goBack() };
    const main: Row[] = [
      { kind: 'action', label: () => 'RESUME', run: byMouse => host.resume(byMouse) },
      { kind: 'action', label: () => 'RESPAWN', run: byMouse => host.respawn(byMouse) },
      { kind: 'action', label: () => 'OPTIONS', run: () => this.goTo('options') },
      { kind: 'action', label: () => 'CONTROLS', run: () => this.goTo('controls') },
      { kind: 'action', label: () => (this.armed === null ? 'START OVER' : 'REALLY?'), run: () => this.startOver() },
    ];
    if (host.leave) main.push({ kind: 'action', label: () => 'LEAVE', run: host.leave });
    this.pages = {
      main: { width: 132, rowHeight: 21, rows: main },
      options: {
        width: 246, rowHeight: 17,
        rows: [
          { kind: 'slider', key: 'master' }, { kind: 'slider', key: 'music' }, { kind: 'slider', key: 'sound' },
          { kind: 'slider', key: 'mouseSpeed' }, { kind: 'slider', key: 'padSpeed' }, this.toggle('invertY'),
          { kind: 'slider', key: 'weirdness' }, { kind: 'slider', key: 'crt' }, { kind: 'slider', key: 'resolution' },
          ...(host.ownWindow ? [] : [{ kind: 'toggle', label: 'FULL SCREEN', get: () => document.fullscreenElement !== null, set: setFullscreen } as const]),
          back,
        ],
      },
      controls: { width: 308, rowHeight: 21, rows: [back], table: CONTROLS },
    };
    this.root.className = 'bbw-menu';
    this.root.hidden = true;
    // Clicking on the world is clicking on "resume".
    this.root.addEventListener('click', e => { if (e.target === this.root && this.page === 'main') this.host.resume(true); });
    parent.append(this.root);
    document.addEventListener('fullscreenchange', () => { if (this.visible) this.drawAll(); });
    // Now, and not at the first pause.
    this.build('main');
  }

  get visible(): boolean { return !this.root.hidden; }
  private get rows(): Built['rows'] { return this.build(this.page).rows; }

  private toggle(key: ToggleKey): Row {
    return { kind: 'toggle', label: TOGGLES[key].label, get: () => this.host.options[key], set: on => this.host.setOption(key, on) };
  }

  open(): void {
    this.root.hidden = false;
    this.mainRow = 0;
    this.show('main', 0);
  }

  close(): void { this.root.hidden = true; this.stale = true; }

  // ------------------------------------------------------------ getting about

  command(command: MenuCommand): void {
    const { row } = this.rows[this.selected]!;
    if (command === 'up' || command === 'down') this.select((this.selected + (command === 'up' ? -1 : 1) + this.rows.length) % this.rows.length);
    else if (command === 'left' || command === 'right') this.adjust(row, command === 'left' ? -1 : 1);
    else if (command === 'ok') this.activate(row, false);
    else if (command === 'back') this.goBack();
    else if (command === 'resume') this.host.resume(false);
    else if (this.page === 'main') this.host.leave?.();
  }

  private select(index: number): void {
    if (index === this.selected) return;
    this.selected = index;
    this.armed = null;
    this.host.sound('move');
    this.drawAll();
  }

  private activate(row: Row, byMouse: boolean): void {
    if (row.kind === 'slider') return;
    this.host.sound('ok');
    if (row.kind === 'toggle') { row.set(!row.get()); this.drawAll(); } else row.run(byMouse);
  }

  private adjust(row: Row, by: number): void {
    if (row.kind === 'action') return;
    if (row.kind === 'toggle') this.activate(row, false);
    else this.setSlider(row.key, this.host.options[row.key] + by * SLIDERS[row.key].step);
  }

  private setSlider(key: SliderKey, value: number): void {
    const to = snapSlider(key, value);
    if (to === this.host.options[key]) return;
    this.host.setOption(key, to);
    this.host.sound('move');
    this.drawAll();
  }

  private goTo(page: PageName): void { this.mainRow = this.selected; this.show(page, 0); }

  private goBack(): void {
    this.host.sound('back');
    if (this.page === 'main') this.host.resume(false);
    else this.show('main', this.mainRow);
  }

  private startOver(): void {
    // The second half of a double click is not an answer.
    if (this.armed !== null && this.beat - this.armed >= SURE) { this.host.startOver(); return; }
    this.armed ??= this.beat;
    this.drawAll();
  }

  // ------------------------------------------------------------ drawing

  private show(name: PageName, selected: number): void {
    this.page = name;
    this.selected = selected;
    this.armed = null;
    this.root.replaceChildren(this.build(name).panel);
    this.drawAll();
  }

  private build(name: PageName): Built {
    const done = this.built.get(name);
    if (done) return done;
    const page = this.pages[name], { height, table } = measure(page);
    const slab = art(page.width + THICK + 4, height + THICK + 4);
    drawSlab(context(slab), page.width, height);
    if (page.table) drawTable(context(slab), page.table);
    const panel = document.createElement('div');
    const rows = page.rows.map((row, i) => {
      const element = document.createElement('div');
      element.className = 'bbw-row';
      const x = (e: PointerEvent) => (this.host.at(e.clientX, e.clientY)[0] - this.corner(this.laid!.picture).x) / this.laid!.picture.art;
      const drag = (e: PointerEvent) => {
        if (row.kind !== 'slider') return;
        const { min, max } = SLIDERS[row.key];
        const { from, to } = bar(page.width);
        this.setSlider(row.key, min + ((x(e) - from) / (to - from)) * (max - min));
      };
      // Moving, not entering: a menu that opens under a resting mouse stays where the keys put it.
      element.addEventListener('pointermove', e => { this.select(i); if (element.hasPointerCapture(e.pointerId)) drag(e); });
      element.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        this.select(i);
        if (row.kind === 'slider' && x(e) > bar(page.width).from - KNOB * 2) { element.setPointerCapture(e.pointerId); drag(e); }
      });
      element.addEventListener('click', () => this.activate(row, true));
      panel.append(element);
      return { row, element, ctx: context(art(page.width, page.rowHeight)), top: PAD + table + i * page.rowHeight };
    });
    const built = { panel, slab, rows };
    this.built.set(name, built);
    return built;
  }

  /** The panel's top left corner on the picture. */
  private corner({ width, height, art }: Raster): { x: number; y: number } {
    const page = this.pages[this.page];
    return { x: Math.floor((width - (page.width + THICK) * art) / 2), y: Math.floor((height - (measure(page).height + THICK) * art) / 2) };
  }

  /** Puts the elements of the page where its rows are seen. The bulge of the glass moves them by less than a tenth of a row, and `host.at` knows about it. */
  private lay(picture: Raster): void {
    const { rowHeight, width } = this.pages[this.page], { x, y } = this.corner(picture), k = (picture.cssWidth * picture.pixel) / picture.canvasWidth, px = (v: number): string => `${v * k}px`;
    const hidden = picture.height - picture.canvasHeight / picture.pixel;
    for (const { element, top } of this.rows) Object.assign(element.style, { left: px(x), top: px(y + top * picture.art - hidden), width: px(width * picture.art), height: px(rowHeight * picture.art) });
    this.laid = { picture, page: this.page };
  }

  paint(ctx: CanvasRenderingContext2D, picture: Raster): void {
    const { slab, rows } = this.build(this.page), { x, y } = this.corner(picture), k = picture.art;
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, picture.width, picture.height);
    ctx.drawImage(slab, x + this.jolt, y, slab.width * k, slab.height * k);
    for (const { ctx: { canvas }, top } of rows) ctx.drawImage(canvas, x, y + top * k, canvas.width * k, canvas.height * k);
  }

  private drawAll(): void { this.rows.forEach((_, i) => this.drawRow(i)); }

  private drawRow(index: number): void {
    this.stale = true;
    const { row, element, ctx } = this.rows[index]!;
    const { width, height } = ctx.canvas;
    const chosen = index === this.selected;
    const label = row.kind === 'action' ? row.label() : row.kind === 'slider' ? SLIDERS[row.key].label : row.label;
    element.setAttribute('role', row.kind === 'slider' ? 'slider' : row.kind === 'toggle' ? 'menuitemcheckbox' : 'menuitem');
    element.setAttribute('aria-label', label);
    ctx.clearRect(0, 0, width, height);
    const y = Math.floor((height - 7) / 2) - 1;
    // Nobody put the rows in straight. Letters of the chosen one keep being nudged.
    const x = INDENT + Math.round((hash(index + this.page.length) - 0.5) * 5) + (chosen ? 2 : 0);
    const style: TextStyle = chosen
      ? { fill: PALETTE.yellow, side: PALETTE.rust, line: PALETTE.line, depth: 1, shift: i => ({ x: 0, y: Math.round((hash(this.beat * 3 + i * 7) - 0.5) * 1.7) }) }
      : { fill: PALETTE.cream, side: PALETTE.deeper, line: PALETTE.line, depth: 1, shift: i => ({ x: 0, y: hash(index * 13 + i) > 0.8 ? 1 : 0 }) };
    if (chosen) drawCone(ctx, 6, y - 2, [0, 1, 3, 1][this.beat % 4]!);
    drawText(ctx, label, x, y, style);
    if (row.kind === 'slider') {
      const { min, max } = SLIDERS[row.key];
      const value = this.host.options[row.key];
      element.setAttribute('aria-valuenow', String(value));
      element.setAttribute('aria-valuemin', String(min));
      element.setAttribute('aria-valuemax', String(max));
      this.drawBar(ctx, width, height, (value - min) / (max - min), chosen);
    } else if (row.kind === 'toggle') {
      const on = row.get();
      element.setAttribute('aria-checked', String(on));
      const { from } = bar(width);
      drawText(ctx, on ? 'ON' : 'OFF', from, y, { ...style, fill: on ? PALETTE.yellow : PALETTE.pink });
    }
  }

  private drawBar(ctx: CanvasRenderingContext2D, width: number, height: number, share: number, chosen: boolean): void {
    const { from, to } = bar(width);
    const cy = Math.floor(height / 2) - 1;
    const at = from + share * (to - from);
    plot(ctx, from - 4, cy - 4, to + 6, cy + 6, (x, y) => {
      // A trough that sags in the middle.
      const sag = Math.sin(((x - from) / (to - from)) * Math.PI) * 1.4;
      const d = Math.abs(y - cy - sag);
      const inside = x > from - 2 && x < to + 2;
      if (inside && d < 1.6) return x < at ? (chosen ? PALETTE.yellow : PALETTE.orange) : PALETTE.deeper;
      return x > from - 3.5 && x < to + 3.5 && d < 3 ? PALETTE.line : null;
    });
    const sag = Math.sin(share * Math.PI) * 1.4;
    drawEye(ctx, at, cy + sag, KNOB, chosen ? this.beat * 0.9 : 0.8);
  }

  /** Once per frame. */
  update(dt: number, picture: Raster): void {
    if (!this.visible) return;
    if (this.laid?.picture !== picture || this.laid.page !== this.page) this.lay(picture);
    this.clock += dt;
    if (this.clock < 1 / FPS) return;
    this.clock %= 1 / FPS;
    this.beat++;
    this.drawRow(this.selected);
    if (this.beat % 5 === 0) this.jolt = Math.round(hash(this.beat) * 2 - 1);
  }
}

/** Where a row's slider begins and ends. */
function bar(width: number): { from: number; to: number } { return { from: width - BAR - BAR_END, to: width - BAR_END }; }

/** How high a page is, and how much of that its table takes, in pixels of the drawing. */
function measure(page: Page): { height: number; table: number } {
  const table = page.table ? page.table.length * TABLE_ROW + 6 : 0;
  return { height: page.rows.length * page.rowHeight + table + PAD * 2, table };
}

function art(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  return canvas;
}

/** A badly cut slab of something. */
function drawSlab(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const wave = (t: number, seed: number) => 2.2 + Math.sin(t * 0.045 + seed) * 1.6 + Math.sin(t * 0.13 + seed * 2.3) * 0.7;
  const inside = (x: number, y: number) => x > wave(y, 1) && x < w - wave(y, 4) && y > wave(x, 2) && y < h - wave(x, 7);
  plot(ctx, 0, 0, w + THICK + 4, h + THICK + 4, (x, y) => {
    if (inside(x, y)) {
      if (!inside(x - 2, y - 2)) return PALETTE.teal;
      if (!inside(x + 1, y + 1)) return PALETTE.deeper;
      const shade = y / h + (hash(Math.floor(x / 7) + Math.floor(y / 5) * 40) - 0.5) * 0.12;
      return shade + ((Math.floor(x) + Math.floor(y)) % 2 ? 0.18 : -0.18) > 0.62 ? PALETTE.deeper : PALETTE.deep;
    }
    for (let d = 1; d <= THICK; d++) if (inside(x - d, y - d)) return PALETTE.rust;
    for (let d = 0; d <= THICK; d++) for (const [a, b] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]] as const) if (inside(x - d + a, y - d + b)) return PALETTE.line;
    return null;
  });
}

function drawTable(ctx: CanvasRenderingContext2D, table: readonly (readonly string[])[]): void {
  table.forEach((cells, r) => cells.forEach((text, c) => {
    if (!text) return;
    const heading = r === 0 || c === 0;
    drawText(ctx, text, PAD + COLUMNS[c]! - 6 + (heading ? 0 : 1), PAD + 2 + r * TABLE_ROW, {
      fill: r === 0 ? PALETTE.pink : heading ? PALETTE.yellow : PALETTE.cream, side: heading ? PALETTE.rust : PALETTE.deeper, line: PALETTE.line, depth: 1,
      shift: i => ({ x: 0, y: hash(r * 31 + c * 17 + i) > 0.82 ? 1 : 0 }),
    });
    const end = PAD + COLUMNS[c]! - 6 + textWidth(text);
    const limit = COLUMNS[c + 1] ?? 308 - 6;
    if (end - PAD + 6 > limit) throw new Error(`"${text}" does not fit its column in the controls table`);
  }));
}

function setFullscreen(on: boolean): void {
  if (!on) { void document.exitFullscreen(); return; }
  // Chromium can hand us Esc in full screen, so that pausing does not leave it.
  const keyboard = (navigator as Navigator & { keyboard?: { lock?(codes: string[]): Promise<void> } }).keyboard;
  document.documentElement.requestFullscreen().then(() => keyboard?.lock?.(['Escape']), (e: unknown) => {
    // Refused when no key or click asked for it: some browsers don't count gamepad buttons. The option then stays off.
    if (!(e instanceof TypeError)) throw e;
  });
}
