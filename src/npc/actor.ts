/**
 * The stage management every person needs, so that a person's file holds only their look and their performance:
 *
 *   export const watcher = castAs({ look, states: { watch(a) { a.s.take(STAND); a.gaze(); a.f.express('seriousness'); }, returning(a) {...} } });
 *
 * A performance is one function per state of docs/CAST.md, called on every pose tick (as the kit's Director). `flung` is taken care of unless you
 * bring your own; an unknown state throws. Written on top of character/kit; read src/character/README.md first.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { between, buildPuppet, chance, pick, type Face, type FigureSpec, type Puppet, type Stage, type V3 } from '../character/kit/index.ts';
import { TICK, type EntityView, type FrameView } from '../contracts.ts';
import { clamp } from '../math.ts';
import type { NpcEvent, Person, PersonMaker, Whereabouts } from './person.ts';

/** What a performance gets to know. The same object all their life. */
export class Act {
  npc!: EntityView; frame!: FrameView; at!: Whereabouts;
  readonly p: Puppet; readonly s: Stage; readonly f: Face;
  /** Seconds in this state, smooth. */
  t = 0;
  /** Seconds since the last pose tick. */
  dt = 0;
  /** Seconds of their life, and a random phase so that two of a kind are never in step. */
  now = 0; readonly phase = Math.random() * 100;
  /** True on the first pose tick of a state. */
  first = true;
  /** The state before this one, and a die (0..1) thrown when this one began. */
  before = ''; dice = Math.random();
  /** The hero's face, three.js space, and how far that is from ours, metres. */
  readonly hero = new Vector3(); heroAway = 0;
  /** Own speed over the ground, m/s. */
  speed = 0;
  /** Every star is in: overdo it. */
  unhinged = false;
  /** How far the tumbling of `flung` has got, degrees. */
  private tumble = 0;
  private readonly target = new Vector3();

  constructor(puppet: Puppet, private readonly arm: FigureSpec['body']['arm']) { this.p = puppet; this.s = puppet.stage; this.f = puppet.face; }

  /** A number from the entity. Throws if the behaviour does not provide it. */
  data(name: string): number {
    const v = this.npc.data[name];
    if (v === undefined) throw new Error(`${this.npc.variant} in state "${this.npc.state}" has no data.${name}`);
    return v;
  }
  /** 0..1 through a state (or part of it) that lasts `seconds`, starting at `from`. */
  part(from: number, seconds: number): number { return clamp((this.t - from) / seconds, 0, 1); }

  /** Head and eyes to where the behaviour points them (data.look, data.lookPitch). */
  gaze(headTurn = 1, limit = 170): void {
    const yaw = this.at.yaw + this.data('look'), pitch = this.data('lookPitch'), flat = Math.cos(pitch);
    this.p.headWorld(this.target);
    this.target.x += Math.sin(yaw) * flat * 5; this.target.y += Math.sin(pitch) * 5; this.target.z += Math.cos(yaw) * flat * 5;
    this.p.lookAt = this.target; this.s.headTurn = headTurn; this.s.neckLimit = limit;
  }
  /** Head and eyes on the hero's face, wherever that is. */
  stare(headTurn = 1, limit = 170): void { this.p.lookAt = this.hero; this.s.headTurn = headTurn; this.s.neckLimit = limit; }

  /** Stretch an arm out to a point in three.js space, however far that is, or at it, `most` metres. The hand is [twist, bend, side] as in a pose; `crook` bends the elbow. */
  reach(side: 'L' | 'R', point: Vector3, { hand = [0, 0, 0], crook = 0, most = Infinity }: { hand?: V3; crook?: number; most?: number } = {}): void {
    const { p, s } = this, { rig } = p, { upper, fore } = this.arm;
    p.partWorld(`arm${side}`, D).sub(point).negate().divide(p.object.scale);
    Q1.setFromRotationMatrix(M.extractRotation(p.mesh.matrix)).multiply(rig.wq[rig.id('chest')]!).invert();
    const long = D.length();
    D.applyQuaternion(Q1);
    const out = side === 'L' ? D.x : -D.x;
    // A crook in it, elbow down, so that it is still an arm.
    s.arm(side, [out + crook * long, D.y - crook * long, D.z], [out - crook * long, D.y + crook * long, D.z], hand);
    const k = Math.max(0.2, Math.min(long, most) / (upper + fore));
    s.stretch(`arm${side}`, k); s.stretch(`fore${side}`, k);
  }

  /** Limp and turning over and over, as told by data.spin. */
  tumbling(): void {
    this.tumble = (this.first ? 0 : this.tumble) + (this.data('spin') * this.dt * 180) / (TICK * Math.PI);
    this.s.fps = 24; this.s.limp = 0.85; this.s.pivot = this.p.rig.bind[this.p.rig.id('chest')]!.y;
    this.s.spinAbout(1, 0.25, 0.1, this.tumble);
    this.f.express(this.dice < 0.5 ? 'terror' : 'scream');
    if (chance(0.08)) this.p.shake(0.6);
  }
}

const D = new Vector3(), Q1 = new Quaternion(), M = new Matrix4();

type Performance = (a: Act) => void;
export interface Show {
  look: FigureSpec;
  /** By state name. */
  states: Record<string, Performance>;
  /** After every state's performance, on the pose clock: what is laid over all of them. */
  always?: Performance;
  /** Every rendered frame, before the puppet moves: puppet.nudge, twist, smear. */
  frame?: (a: Act, dt: number) => void;
  onEvent?: (a: Act, event: NpcEvent) => void;
}

/** For `always`: once every star is in, whatever they do is done with too much of some part of them. */
export const overdo: Performance = a => {
  if (!a.unhinged) return;
  a.s.jitter = a.s.jitter * 2 + 2;
  if (chance(0.12)) a.p.inflate(pick(['head', 'handL', 'handR', 'footL', 'footR', 'neckLong', 'chest', 'bum'] as const), between(1.5, 2.8), 0.3);
};

const LIMP: Performance = a => a.tumbling();

class Actor implements Person {
  readonly object;
  readonly act: Act;
  private state = '';
  private fresh = false;
  constructor(private readonly show: Show) {
    const puppet = buildPuppet(show.look, (_stage, _puppet, dt) => this.direct(dt));
    this.object = puppet.object;
    this.act = new Act(puppet, show.look.body.arm);
  }
  onEvent(event: NpcEvent, frame: FrameView): void { this.act.frame = frame; this.show.onEvent?.(this.act, event); }

  update(npc: EntityView, frame: FrameView, far: boolean, at: Whereabouts): void {
    const a = this.act, dt = frame.paused ? 0 : frame.dt, { playerPos: hero } = frame;
    a.npc = npc; a.frame = frame; a.at = at;
    a.now += dt;
    if (npc.state !== this.state) { a.before = this.state; this.state = npc.state; this.fresh = true; a.dice = Math.random(); a.p.cue(); }
    a.t = (npc.stateTicks + frame.alpha) * TICK;
    a.hero.set(hero.x, hero.y + 1.2, hero.z);
    a.heroAway = Math.hypot(hero.x - at.x, hero.y - at.y, hero.z - at.z);
    a.speed = Math.hypot(at.vx, at.vz);
    a.unhinged = frame.sim.starTotal > 0 && frame.sim.starCount === frame.sim.starTotal;
    this.show.frame?.(a, dt);
    a.p.update(dt, at, far);
  }

  private direct(dt: number): void {
    const a = this.act, play = this.show.states[this.state] ?? (this.state === 'flung' ? LIMP : undefined);
    if (!play) throw new Error(`${a.npc.variant} has no performance for state "${this.state}"`);
    a.dt = dt; a.first = this.fresh; this.fresh = false;
    a.p.lookAt = null;
    play(a);
    this.show.always?.(a);
  }
}

/** Turn a look and a set of performances into a member of the cast. */
export const castAs = (show: Show): PersonMaker => () => new Actor(show);
