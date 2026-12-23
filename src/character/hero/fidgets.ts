/** What he does when left alone. Each runs until it says it is finished; the longer nobody touches the pad, the further down the list he goes. */
import { clamp } from '../../math.ts';
import { between, chance, pick } from '../kit/index.ts';
import { shudder, type Act } from './act.ts';
import { M, P } from './poses.ts';

/** `t` counts from the start of the fidget. Return false when it is over. Runs on top of the idle performance. */
interface Fidget { name: string; /** Seconds of idling before it may come up. */ from: number; /** Performed for the camera: he slides round on the spot to face it. */ show?: true; run(a: Act, t: number): boolean }

const FIDGETS: readonly Fidget[] = [
  {
    name: 'glance', from: 0, run(a, t) {
      const side = t < 0.7 ? 1 : -1;
      a.s.turn('neck', 0, 26 * side, 0).turn('head', 0, 34 * side, 0);
      return t < 1.5;
    },
  },
  {
    name: 'scratch', from: 0, run(a, t) {
      a.s.layer(P.scratch); a.s.turn('foreR', 0, Math.floor(t * 9) % 2 ? 14 : -10, 0);
      a.p.puff('bum', 1.15 + (Math.floor(t * 9) % 2) * 0.12);
      a.p.face.mix('bliss', 0.8);
      return t < 1.8;
    },
  },
  {
    name: 'stare', from: 0, run(a, t) {
      // Slowly, to the camera. Nothing else.
      a.stare(); a.s.headTurn = clamp(t * 1.4, 0, 0.92); a.s.neckLimit = 165; a.s.jitter = 0;
      a.p.face.express('seriousness');
      return t < 2.6;
    },
  },
  {
    name: 'watch', from: 4, show: true, run(a, t) {
      a.s.layer(t > 1 && t < 1.6 && Math.floor(t * 8) % 2 ? P.watchTap : P.watch);
      a.p.face.express(t < 1 ? 'confusion' : t < 1.7 ? 'strain' : 'betrayal'); a.p.face.add({ googly: -0.5 });
      if (t > 1.7) { a.stare(); a.s.headTurn = 0.8; a.s.neckLimit = 120; }
      return t < 2.9;
    },
  },
  {
    name: 'hand', from: 4, show: true, run(a, t) {
      a.s.layer(P.admire);
      const k = t < 0.5 ? 1 : t < 2.4 ? 1 + Math.min(Math.floor((t - 0.5) * 4) * 0.45, 2.8) : 1;
      a.p.puff('handR', k);
      a.p.face.express(t < 0.5 ? 'neutral' : t < 2.4 ? 'ooh' : 'seriousness');
      if (t > 2.4) a.stare();
      return t < 3.2;
    },
  },
  {
    name: 'vibrate', from: 9, show: true, run(a, t) {
      const k = t < 1.7 ? Math.pow(t / 1.7, 2) : 0;
      a.s.fps = 24; a.s.jitter = 1 + k * 9;
      a.s.turn('head', shudder(k * 12), shudder(k * 18), shudder(k * 12)).turn('hips', 0, shudder(k * 6), shudder(k * 5));
      a.p.face.express(t < 1.7 ? 'strain' : 'seriousness', t < 1.7 ? 0.4 + k * 0.9 : 1);
      if (t >= 1.7) { a.s.stiffness = 1; a.s.jitter = 0; }
      return t < 2.6;
    },
  },
  {
    name: 'neck', from: 9, run(a, t) {
      const up = t < 2.2;
      a.p.puff('neckLong', up ? 1 + clamp(t * 3, 0, 1) * 6 : 1); a.p.puff('neck', up ? 0.85 : 1);
      if (up && t > 0.6) a.s.turn('head', 8, Math.floor((t - 0.6) * 1.9) % 2 ? 70 : -70, 0);
      a.p.face.express(up ? 'ooh' : 'neutral');
      return t < 2.8;
    },
  },
  {
    name: 'tpose', from: 12, run(a, t) {
      a.s.take(P.t); a.s.stiffness = 1; a.s.damping = 0; a.s.jitter = 0; a.p.face.express('seriousness');
      return t < 2.4;
    },
  },
  {
    name: 'chair', from: 12, show: true, run(a, t) {
      a.s.take(P.chair); a.s.stiffness = 0.8;
      a.s.turn('shinR', 0, Math.floor(t * 4) % 2 ? 12 : -8, 0);
      a.p.face.express('smug');
      if (t > 1.6) { a.stare(); a.s.headTurn = 0.8; }
      return t < 3.4;
    },
  },
  {
    name: 'eye', from: 16, show: true, run(a, t) {
      // One eye goes out to have a look at the other.
      const k = t < 2.4 ? clamp((t - 0.3) * 1.6, 0, 1) : 0;
      a.p.face.express('confusion', 0.7); a.p.face.add({ popL: k * 0.42, eyeL: k * 0.5, turnL: k * 125, gazeLX: -0.42 * k, gazeRX: k * 0.95, pupilL: -k * 0.2, googly: -0.6 });
      a.s.turn('head', 0, 0, -10 * k);
      if (t > 2.4) a.p.face.express('disgust');
      return t < 3.2;
    },
  },
  {
    name: 'dance', from: 16, show: true, run(a, t) {
      const i = Math.floor(t * 4.6) % 2;
      a.s.stiffness = 1; a.s.damping = 0.15; a.s.fps = 12; a.s.jitter = 0;
      a.s.take(i ? P.hipL : M.hipR); a.p.puff('belly', i ? 1.3 : 1); a.p.puff('bum', i ? 1 : 1.4);
      a.p.face.express(t > 2.4 ? 'seriousness' : i ? 'joy' : 'manic');
      return t < 3.1;
    },
  },
  {
    name: 'thumbs', from: 16, show: true, run(a, t) {
      a.s.layer(P.thumbs); a.stare(); a.s.headTurn = 0.9; a.s.neckLimit = 165;
      a.p.puff('handL', t > 0.7 ? 1.9 : 1); a.p.puff('handR', t > 0.7 ? 1.9 : 1);
      a.p.face.express(t < 1.4 ? 'joy' : 'slasher');
      return t < 2.3;
    },
  },
  {
    name: 'snooze', from: 24, show: true, run(a, t) {
      // Asleep on his feet, at an angle that would need a reason.
      const { s, p } = a, k = clamp(t * 1.2, 0, 1), awake = t > 6.4;
      if (awake) { s.stiffness = 1; p.face.express(t < 6.9 ? 'scream' : 'seriousness'); if (t < 6.9) s.layer(P.cat); return t < 7.8; }
      s.take(P.snooze); s.pivot = 0; s.jitter = 0; s.stiffness = 0.5;
      s.spinAbout(0.2, 0, 1, 42 * k * k);
      const breath = Math.sin(t * 2.4);
      p.puff('belly', 1.15 + 0.25 * breath); p.face.express('asleep'); p.face.add({ cheekL: Math.max(0, breath) * 0.35, cheekR: Math.max(0, breath) * 0.35, stache: breath * 14, jaw: Math.max(0, -breath) * 0.2 });
      return true;
    },
  },
];

/** Rare lapses, any time. They pass quickly and he never refers to them. */
export interface Lapse { name: string; seconds: number; run(a: Act, t: number): void }
export const LAPSES: readonly Lapse[] = [
  { name: 'headSpin', seconds: 0.5, run(a, t) { a.s.fps = 24; a.s.stiffness = 1; a.s.turn('head', 0, t * 720, 0); } },
  { name: 'longLeg', seconds: 0.55, run(a) { a.p.puff('legLongL', 2.6); a.p.puff('legL', 0.75); } },
  { name: 'aside', seconds: 0.8, run() { /* the sideways slide itself runs on the frame clock, see PlayerCharacter */ } },
  { name: 'toCamera', seconds: 1.1, run(a) { a.stare(); a.s.headTurn = 0.95; a.s.neckLimit = 178; a.p.face.express('seriousness'); } },
  { name: 'browUp', seconds: 1.2, run(a, t) { a.p.face.add({ browL: Math.min(t * 0.6, 0.14), browArch: 0.9 }); } },
  { name: 'bigHead', seconds: 0.35, run(a) { a.p.puff('head', 1.55); } },
  { name: 'oneWord', seconds: 0.6, run(a) { a.p.face.express('scream', 0.9); a.stare(); a.s.headTurn = 0.7; } },
];

export class Fidgeter {
  private current: Fidget | null = null;
  private since = 0;
  private wait = 3;
  private last = '';

  /** Whether what he is doing right now is meant for the camera. */
  get showing(): boolean { return this.current?.show === true; }

  /** Call on every idle pose tick. */
  run(a: Act): void {
    if (this.current) {
      this.since += a.dt;
      if (this.current.run(a, this.since)) return;
      this.last = this.current.name; this.current = null;
      this.wait = a.idleFor > 20 ? between(1, 2.5) : between(2.2, 4.5);
      return;
    }
    this.wait -= a.dt;
    if (this.wait > 0) return;
    // Newly unlocked ones come first: it should get worse, not merely vary.
    const open = FIDGETS.filter(f => f.from <= a.idleFor && f.name !== this.last), top = Math.max(...open.map(f => f.from));
    this.begin(chance(0.6) ? pick(open.filter(f => f.from === top)).name : pick(open).name);
  }
  begin(name: string): void {
    const f = FIDGETS.find(x => x.name === name);
    if (!f) throw new Error(`Fidgeter: no fidget "${name}"`);
    this.current = f; this.since = 0;
  }
  stop(): void { this.current = null; this.wait = between(2.5, 4); }
}

