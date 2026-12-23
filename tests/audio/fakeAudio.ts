/** Web Audio on paper: the nodes src/audio uses, which make no sound but remember every wire and every setting. For Node. */
type Move = readonly [what: string, value: number, at: number, tau?: number];

export class Param {
  moves: Move[] = [];
  constructor(private first: number) {}
  get value(): number { return this.first; }
  set value(v: number) { this.first = v; this.moves.push(['set', v, -1]); }
  setValueAtTime(v: number, at: number): void { this.moves.push(['set', v, at]); }
  linearRampToValueAtTime(v: number, at: number): void { this.moves.push(['ramp', v, at]); }
  setTargetAtTime(v: number, at: number, tau: number): void { this.moves.push(['aim', v, at, tau]); }
  cancelScheduledValues(at: number): void { this.moves.push(['cancel', 0, at]); }
}

export class FakeContext {
  currentTime = 0;
  readonly destination = new Node('destination', this, {});
  readonly nodes: Node[] = [];
}

export class Node {
  readonly to: (Node | Param)[] = [];
  readonly params: Record<string, Param> = {};
  started: number | null = null;
  stopped: number | null = null;
  onended: (() => void) | null = null;
  constructor(readonly kind: string, readonly ctx: FakeContext, readonly options: Record<string, unknown>) {
    for (const name of ['gain', 'frequency', 'Q', 'pan', 'detune', 'playbackRate', 'threshold', 'ratio', 'offset']) {
      const given = options[name];
      const p = this.params[name] = new Param(typeof given === 'number' ? given : name === 'playbackRate' || name === 'gain' ? 1 : 0);
      if (!(name in this)) Object.defineProperty(this, name, { value: p });
    }
    ctx.nodes?.push(this);
  }
  connect(to: Node | Param): Node | Param { this.to.push(to); return to; }
  disconnect(): void { /* paper */ }
  start(at: number): void { this.started = at; }
  stop(at: number): void { this.stopped = at; }
}

/** Puts the constructors where src/audio looks for them. */
export function install(): void {
  for (const kind of ['GainNode', 'BiquadFilterNode', 'StereoPannerNode', 'AudioBufferSourceNode', 'DynamicsCompressorNode', 'WaveShaperNode']) {
    Object.defineProperty(globalThis, kind, { configurable: true, value: class extends Node { constructor(ctx: FakeContext, options: Record<string, unknown> = {}) { super(kind, ctx, options); } } });
  }
}
