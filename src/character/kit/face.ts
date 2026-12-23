/**
 * Face-posing. A face is ~45 numbers; an expression is a handful of them. Like everything posed it moves on the pose clock (it snaps,
 * overshoots and holds), except the pupils, which are loose beads with their own physics running every frame.
 */
import { Vector3, type BufferGeometry } from 'three';
import type { HeadSurface } from './head.ts';
import { clamp, DEG, lerp } from '../../math.ts';
import { between, chance, setEuler } from './math.ts';
import type { Rig } from './rig.ts';

export const NEUTRAL = {
  /** Half width of the mouth in radians round the head: 0.5 normal, 1.2 past the cheeks, 2.2 meets behind the ears. */
  mouthW: 0.42,
  /** Lips parted above / below the mouth line (radians), without the jaw. */
  upper: 0.0, lower: 0.0,
  /** 0..1.5: jaw drop. */
  jaw: 0.02, jawX: 0,
  /** Corners up (+) or down (-), radians. */
  bend: -0.05, skew: 0.05, mouthX: 0, mouthY: 0,
  /** Lips pushed out / 1 = rectangular mouth / lip thickness. */
  pucker: 0, square: 0, lip: 1,
  /** Tooth length shown, fangs 0..1, rows meeting 0..1. */
  teethTop: 0.6, teethBot: 0.3, sharp: 0, clench: 0,
  /** 0 inside, 1 out, 3 on the floor. */
  tongue: 0,
  /** Inflation, as a fraction of the head's radius. */
  cheekL: 0, cheekR: 0, cranium: 0, chin: 0,
  headW: 1, headH: 1,
  /** Eyeball size, pupil size, and how far the eye is out on its stalk (metres). */
  eyeL: 1, eyeR: 1.06, pupilL: 1, pupilR: 1, popL: 0, popR: 0,
  /** Lids: 1 wide open, 0 shut. */
  lidL: 0.6, lidR: 0.7, lowL: 0.85, lowR: 0.8,
  /** + angry, - sad. */
  lidTilt: 0,
  /** Each eye's own idea of where to look, radians, on top of where the character looks. */
  gazeLX: 0.12, gazeLY: 0, gazeRX: -0.08, gazeRY: 0.06,
  /** Whole eyeballs turned inwards, degrees; past 90 an eye on its stalk looks back at its owner. */
  turnL: 0, turnR: 0,
  /** 0 = eyes locked on (and he does not blink), 1 = loose beads. */
  googly: 0.45,
  /** Brows: height (metres), + angry tilt, arch, and how far they have left the head (metres). */
  browL: 0, browR: 0.012, browTilt: 0, browArch: 0.15, browFloat: 0,
  nose: 1, noseLen: 1, noseTilt: 0,
  /** Moustache lifted (+) or drooping (-), degrees. */
  stache: 0,
  red: 0, purple: 0, green: 0, pale: 0,
};
export type FaceParams = typeof NEUTRAL;
type FaceKey = keyof FaceParams;
const KEYS = Object.keys(NEUTRAL) as FaceKey[];

const face = (p: Partial<FaceParams>): Partial<FaceParams> => p;
/** Eyes that agree with each other. On this cast that alone is alarming. */
const AIMED = { gazeLX: 0, gazeLY: 0, gazeRX: 0, gazeRY: 0, googly: 0, eyeR: 1, eyeL: 1 };

const EXPRESSIONS = {
  neutral: face({}),
  /** Drop-dead serious. */
  seriousness: face({ ...AIMED, mouthW: 0.36, jaw: 0, bend: -0.1, skew: 0, lidL: 0.56, lidR: 0.56, lowL: 0.7, lowR: 0.7, lidTilt: 0.12, browL: -0.02, browR: -0.02, browTilt: 0.3, browArch: 0, stache: -6 }),
  joy: face({ mouthW: 0.95, jaw: 0.42, upper: 0.12, bend: 0.5, teethTop: 1.1, teethBot: 0.4, cheekL: 0.22, cheekR: 0.22, lidL: 0.9, lidR: 0.95, lowL: 0.45, lowR: 0.45, browL: 0.05, browR: 0.06, browArch: 0.6, tongue: 0.12, stache: 24, red: 0.12 }),
  /** The grin that goes too far. */
  manic: face({ mouthW: 1.75, jaw: 0.3, upper: 0.2, lower: 0.14, bend: 0.62, square: 0.5, teethTop: 1.6, teethBot: 1.2, clench: 0.85, cheekL: 0.3, cheekR: 0.3, eyeL: 1.35, eyeR: 1.15, pupilL: 0.45, pupilR: 0.6, lidL: 1, lidR: 1, lowL: 1, lowR: 1, browL: 0.09, browR: 0.11, browArch: 0.8, browTilt: -0.2, stache: 48, googly: 0.8 }),
  terror: face({ mouthW: 0.7, jaw: 0.55, upper: 0.1, bend: -0.45, square: 0.4, teethTop: 0.9, teethBot: 0.9, eyeL: 1.5, eyeR: 1.6, pupilL: 0.32, pupilR: 0.38, popL: 0.03, popR: 0.045, lidL: 1, lidR: 1, lowL: 1, lowR: 1, browL: 0.1, browR: 0.12, browTilt: -0.8, browFloat: 0.03, cheekL: -0.08, cheekR: -0.08, pale: 0.8, googly: 0.9, stache: -16 }),
  smug: face({ mouthW: 0.62, jaw: 0, bend: 0.3, skew: 0.55, mouthX: 0.12, lidL: 0.38, lidR: 0.5, lowL: 0.6, lowR: 0.55, browL: 0.06, browR: -0.015, browArch: 0.7, cheekL: 0.16, cheekR: 0.04, gazeLX: 0, gazeRX: 0, googly: 0.1, stache: 10 }),
  strain: face({ mouthW: 0.85, jaw: 0.1, upper: 0.15, lower: 0.14, bend: -0.15, square: 0.8, teethTop: 1.2, teethBot: 1, clench: 1, cheekL: 0.14, cheekR: 0.14, eyeL: 1.15, eyeR: 1.3, pupilL: 0.6, pupilR: 0.6, lidL: 0.42, lidR: 0.36, lowL: 0.45, lowR: 0.4, lidTilt: 0.35, browL: -0.03, browR: -0.03, browTilt: 0.9, cranium: 0.12, red: 0.7, googly: 0.5, stache: 12 }),
  scream: face({ mouthW: 0.8, jaw: 1.25, upper: 0.3, square: 0.35, bend: -0.1, teethTop: 1.3, teethBot: 1.3, tongue: 0.55, eyeL: 1.5, eyeR: 1.3, pupilL: 0.4, pupilR: 0.5, popL: 0.05, popR: 0.03, lidL: 1, lidR: 1, lowL: 1, lowR: 1, browL: 0.12, browR: 0.1, browTilt: 0.2, browFloat: 0.05, red: 0.35, googly: 1, stache: 38, nose: 1.15 }),
  dead: face({ mouthW: 0.4, jaw: 0.22, bend: -0.2, skew: 0.3, tongue: 1.15, lidL: 0.32, lidR: 0.85, lowL: 0.9, lowR: 0.9, gazeLX: 0.5, gazeLY: 0.5, gazeRX: -0.45, gazeRY: -0.4, googly: 0.9, browL: 0, browR: 0.02, browTilt: -0.3, purple: 0.35, green: 0.2, stache: -22 }),
  hunger: face({ mouthW: 1.0, jaw: 0.35, upper: 0.1, bend: 0.35, teethTop: 1.1, teethBot: 0.8, sharp: 0.7, tongue: 0.95, eyeL: 1.3, eyeR: 1.3, pupilL: 1.6, pupilR: 1.6, lidL: 0.75, lidR: 0.75, lowL: 0.9, lowR: 0.9, gazeLX: -0.1, gazeRX: 0.1, googly: 0.05, browL: 0.03, browR: 0.03, browTilt: 0.45, cheekL: 0.12, cheekR: 0.12, stache: 20 }),
  betrayal: face({ mouthW: 0.4, jaw: 0.16, bend: -0.5, pucker: 0.12, lip: 1.4, eyeL: 1.25, eyeR: 1.25, pupilL: 1.4, pupilR: 1.4, lidL: 0.72, lidR: 0.72, lowL: 0.65, lowR: 0.65, lidTilt: -0.45, browL: 0.05, browR: 0.05, browTilt: -1, gazeLX: 0, gazeRX: 0, googly: 0.1, chin: 0.18, teethTop: 0, teethBot: 0, stache: -20, red: 0.15 }),
  /** Too fast for thought. Calm, symmetrical, elsewhere. */
  enlightenment: face({ ...AIMED, mouthW: 0.55, jaw: 0, bend: 0.28, skew: 0, lidL: 0.46, lidR: 0.46, lowL: 0.7, lowR: 0.7, gazeLY: 0.3, gazeRY: 0.3, browL: 0.05, browR: 0.05, browArch: 1, cranium: 0.3, pale: 0.35, stache: 14 }),
  disgust: face({ mouthW: 0.6, jaw: 0.08, upper: 0.12, bend: -0.35, skew: -0.5, teethTop: 1, tongue: 0.6, lidL: 0.4, lidR: 0.55, lowL: 0.45, lowR: 0.6, browL: -0.02, browR: 0.03, browTilt: 0.5, noseTilt: 18, cheekL: 0.12, green: 0.6, googly: 0.3 }),
  confusion: face({ mouthW: 0.26, jaw: 0.1, skew: -0.4, mouthX: -0.2, eyeL: 0.8, eyeR: 1.4, pupilL: 0.8, pupilR: 0.7, lidL: 0.45, lidR: 1, browL: -0.03, browR: 0.1, browArch: 0.6, gazeLX: 0.3, gazeRX: -0.35, googly: 0.7, stache: 4 }),
  /** Closed-lip-less slasher smile. */
  slasher: face({ ...AIMED, mouthW: 2.0, jaw: 0.06, upper: 0.17, lower: 0.17, bend: 0.7, teethTop: 1.8, teethBot: 1.8, clench: 1, sharp: 1, eyeL: 1.2, eyeR: 1.2, pupilL: 0.28, pupilR: 0.28, lidL: 0.8, lidR: 0.8, lowL: 0.75, lowR: 0.75, lidTilt: 0.5, browL: 0, browR: 0, browTilt: 1, stache: 52 }),
  /** A very small o. */
  ooh: face({ mouthW: 0.12, jaw: 0.1, upper: 0.09, lower: 0.07, pucker: 0.4, lip: 1.3, bend: 0, skew: 0, eyeL: 1.3, eyeR: 1.35, pupilL: 0.7, pupilR: 0.7, lidL: 1, lidR: 1, lowL: 1, lowR: 1, browL: 0.08, browR: 0.09, browArch: 0.8, teethTop: 0, teethBot: 0, stache: 6, googly: 0.6 }),
  pain: face({ mouthW: 0.9, jaw: 0.35, upper: 0.16, square: 0.9, bend: -0.3, teethTop: 1.3, teethBot: 1.2, clench: 0.4, eyeL: 1.2, eyeR: 0.8, lidL: 0.1, lidR: 0.15, lowL: 0.2, lowR: 0.15, lidTilt: -0.3, browL: -0.02, browR: -0.02, browTilt: -0.6, red: 0.5, nose: 1.5, stache: 18, cheekR: 0.35 }),
  asleep: face({ mouthW: 0.3, jaw: 0.16, bend: -0.1, tongue: 0.35, lidL: 0, lidR: 0.05, lowL: 0.04, lowR: 0.14, browL: 0.01, browR: 0.02, stache: -14, googly: 1 }),
  bliss: face({ mouthW: 1.1, jaw: 0.12, bend: 0.75, upper: 0.05, teethTop: 0.9, lidL: 0, lidR: 0, lowL: 0.02, lowR: 0.02, browL: 0.08, browR: 0.08, browArch: 1, cheekL: 0.3, cheekR: 0.3, red: 0.35, stache: 28 }),
  rage: face({ mouthW: 1.0, jaw: 0.6, upper: 0.2, square: 0.7, teethTop: 1.4, teethBot: 1.4, sharp: 0.35, eyeL: 1.35, eyeR: 1.35, pupilL: 0.4, pupilR: 0.4, lidL: 0.6, lidR: 0.6, lidTilt: 0.8, browL: -0.04, browR: -0.04, browTilt: 1.4, cranium: 0.25, red: 1, googly: 0.2, stache: 30 }),
  /** Cheeks full of something. */
  stuffed: face({ mouthW: 0.14, jaw: 0, upper: 0.02, pucker: 0.25, lip: 1.4, cheekL: 0.75, cheekR: 0.75, eyeL: 1.4, eyeR: 1.45, pupilL: 0.7, pupilR: 0.65, lidL: 1, lidR: 1, lowL: 0.8, lowR: 0.8, browL: 0.08, browR: 0.08, browTilt: -0.4, red: 0.5, purple: 0.06, stache: 26 }),
  /** A lot of air, very fast: lips off the teeth, cheeks full of it. */
  gale: face({ mouthW: 1.45, jaw: 0.3, upper: 0.3, lower: 0.26, bend: 0.12, square: 0.55, lip: 1.5, teethTop: 1.5, teethBot: 1.4, clench: 0.6, cheekL: 0.5, cheekR: 0.5, eyeL: 1.25, eyeR: 1.35, pupilL: 0.8, pupilR: 0.7, lidL: 0.85, lidR: 0.7, lowL: 0.9, lowR: 0.8, browL: 0.05, browR: 0.06, browTilt: -0.35, browArch: -0.3, noseTilt: 26, stache: 40, headW: 1.08, googly: 0.7, red: 0.15 }),
  vacant: face({ mouthW: 0.36, jaw: 0.14, bend: 0, lidL: 0.75, lidR: 0.62, gazeLX: 0.45, gazeRX: -0.45, googly: 0.35, browL: 0.03, browR: 0.03, stache: -8 }),
} as const satisfies Record<string, Partial<FaceParams>>;
export type Expression = keyof typeof EXPRESSIONS;

export interface FaceSpec {
  eyes: { az: number; el: number; r: number };
  brows: { inner: number; outer: number; el: number };
  nose: { el: number };
  ears: { az: number; el: number };
}

class Bead { x = 0; y = 0; vx = 0; vy = 0; }

export class Face {
  /** What is on the face right now. */
  readonly now: FaceParams = { ...NEUTRAL };
  /** Where it is heading. Rebuilt by the director on every pose tick: express() first, then add(). */
  readonly target: FaceParams = { ...NEUTRAL };
  private readonly velocity: FaceParams = Object.fromEntries(KEYS.map(k => [k, 0])) as FaceParams;
  /** Where the head wants to look, head space, radians; eyes only. */
  lookX = 0; lookY = 0;
  /** Spring per pose tick. */
  stiffness = 0.75; damping = 0.28;

  private readonly beads = [new Bead(), new Bead()] as const;
  private flashName: Expression | null = null;
  private flashFor = 0;
  private flashSnap = false;
  private talkFor = 0;
  private blinkIn = 2;
  private blinking = 0;
  /** Things on the head that must follow the skin when it swells, if this character has them. */
  private readonly stache: readonly [number, number] | null;
  private readonly hat: number | null;
  private readonly ids: Record<'eyeL' | 'eyeR' | 'pupilL' | 'pupilR' | 'lidTopL' | 'lidTopR' | 'lidBotL' | 'lidBotR' | 'browInL' | 'browOutL' | 'browInR' | 'browOutR' | 'noseA' | 'noseB' | 'earL' | 'earR' | 'tongueA' | 'tongueB' | 'tongueC' | 'head', number>;

  constructor(private readonly rig: Rig, readonly surface: HeadSurface, private readonly geometry: BufferGeometry, readonly spec: FaceSpec) {
    const id = (n: string) => rig.id(n);
    this.ids = {
      eyeL: id('eyeL'), eyeR: id('eyeR'), pupilL: id('pupilL'), pupilR: id('pupilR'), lidTopL: id('lidTopL'), lidTopR: id('lidTopR'), lidBotL: id('lidBotL'), lidBotR: id('lidBotR'),
      browInL: id('browInL'), browOutL: id('browOutL'), browInR: id('browInR'), browOutR: id('browOutR'), noseA: id('noseA'), noseB: id('noseB'), earL: id('earL'), earR: id('earR'),
      tongueA: id('tongueA'), tongueB: id('tongueB'), tongueC: id('tongueC'), head: id('head'),
    };
    this.stache = rig.has('stache0L') ? [id('stache0L'), id('stache0R')] : null;
    this.hat = rig.has('hat0') ? id('hat0') : null;
    this.apply();
  }

  // ---- for directors

  /** Aim for an expression (from neutral). amount above 1 exaggerates. */
  express(name: Expression, amount = 1): this {
    const e: Partial<FaceParams> = EXPRESSIONS[name];
    for (const k of KEYS) this.target[k] = NEUTRAL[k] + ((e[k] ?? NEUTRAL[k]) - NEUTRAL[k]) * amount;
    return this;
  }
  /** Mix another expression into the target. */
  mix(name: Expression, amount: number): this {
    const e: Partial<FaceParams> = EXPRESSIONS[name];
    for (const k of KEYS) this.target[k] = lerp(this.target[k], e[k] ?? NEUTRAL[k], amount);
    return this;
  }
  add(extra: Partial<FaceParams>): this {
    for (const k in extra) this.target[k as FaceKey] += extra[k as FaceKey]!;
    return this;
  }
  /** Override whatever the director wants for a while. For events: a bonk, a scream in the face. */
  flash(name: Expression, seconds: number, snap = true): void { this.flashName = name; this.flashFor = seconds; this.flashSnap = snap; }
  /** Flap the mouth as if speaking. */
  talk(seconds: number): void { this.talkFor = Math.max(this.talkFor, seconds); }
  /** Be there at once. */
  snap(): void { Object.assign(this.now, this.target); for (const k of KEYS) this.velocity[k] = 0; }

  // ---- clockwork

  /** One pose tick of `dt` seconds. Reads target, moves now, rebuilds the skin. */
  tick(dt: number): void {
    if (this.flashFor > 0 && this.flashName) {
      this.express(this.flashName);
      if (this.flashSnap) { this.snap(); this.flashSnap = false; }
      this.flashFor -= dt;
    }
    if (this.talkFor > 0) { this.talkFor -= dt; this.target.jaw += chance(0.6) ? between(0.15, 0.6) : 0; this.target.mouthW *= between(0.7, 1.2); }
    let moved = 0;
    for (const k of KEYS) {
      const v = (this.velocity[k] = this.velocity[k] * this.damping + (this.target[k] - this.now[k]) * this.stiffness);
      this.now[k] += v;
      moved += Math.abs(v);
    }
    this.blinkIn -= dt;
    if (this.now.googly < 0.03 && this.blinking === 0) this.blinkIn = Math.max(this.blinkIn, 0.5);
    if (this.blinkIn < 0) { this.blinking = chance(0.15) ? 3 : 1; this.blinkIn = chance(0.2) ? 0.25 : between(1.5, 5); }
    else if (this.blinking > 0) this.blinking--;
    if (moved > 0.0015) this.surface.update(this.geometry, this.now);
    this.apply();
  }

  /** Hang the features where the skin is now. */
  private apply(): void {
    const { rig, ids, surface, spec, now: p } = this;
    const headBind = rig.bind[ids.head]!;
    const hang = (bone: number, v: Vector3) => rig.rest[bone]!.copy(v).sub(headBind);
    const { eyes, brows, nose, ears } = spec;
    for (const left of [true, false]) {
      const side = left ? 1 : -1, size = left ? p.eyeL : p.eyeR, pop = left ? p.popL : p.popR;
      const eye = left ? ids.eyeL : ids.eyeR, top = left ? ids.lidTopL : ids.lidTopR, bottom = left ? ids.lidBotL : ids.lidBotR;
      hang(eye, surface.at(eyes.az * side, eyes.el, eyes.r * (0.28 + 0.4 * (size - 1)) + pop, V));
      rig.scale[eye]!.setScalar(Math.max(size, 0.05));
      setEuler(rig.q[eye]!, -eyes.el * 0.5 / DEG, side * (eyes.az * 0.55 * clamp(p.googly * 2.5, 0, 1) / DEG - (left ? p.turnL : p.turnR)), 0); // eyeballs point apart, until he means it
      const open = clamp(left ? p.lidL : p.lidR, 0, 1) * (this.blinking > 0 ? 0 : 1), low = clamp(left ? p.lowL : p.lowR, 0, 1) * (this.blinking > 0 ? 0.3 : 1);
      const tilt = p.lidTilt * 26 * side;
      setEuler(rig.q[top]!, 4 - open * 88, 0, tilt);
      setEuler(rig.q[bottom]!, -4 + low * 80, 0, tilt * 0.4);
      // An eye that has left the head leaves its lids behind.
      const bare = clamp(1 - (pop - 0.1) / 0.08, 0.01, 1);
      rig.scale[top]!.setScalar(bare); rig.scale[bottom]!.setScalar(bare);
      const pupil = left ? ids.pupilL : ids.pupilR;
      // A shut lid covers the bead completely.
      const ps = Math.max(left ? p.pupilL : p.pupilR, 0.05) * clamp((open * 88 + low * 80 - 12) / 22, 0.02, 1);
      rig.scale[pupil]!.set(ps, ps, 1);

      const h = left ? p.browL : p.browR, el = brows.el + (size - 1) * 0.16;
      const inner = left ? ids.browInL : ids.browInR, outer = left ? ids.browOutL : ids.browOutR;
      const lift = eyes.r * 0.75 + (size - 1) * eyes.r * 0.7 + p.browFloat;
      hang(inner, surface.at(brows.inner * side, el - p.browTilt * 0.13, lift, V)); rig.rest[inner]!.y += h;
      hang(outer, surface.at(brows.outer * side, el + p.browTilt * 0.1 - p.browArch * 0.1, lift, W)); rig.rest[outer]!.y += h;
      const slope = Math.atan2(rig.rest[outer]!.y - rig.rest[inner]!.y, Math.abs(rig.rest[outer]!.x - rig.rest[inner]!.x)) / DEG;
      setEuler(rig.q[inner]!, 0, side * brows.inner * 0.8 / DEG, side * (slope + p.browArch * 22));
      setEuler(rig.q[outer]!, 0, side * brows.outer * 0.8 / DEG, side * (slope - p.browArch * 22));
      const ear = left ? ids.earL : ids.earR;
      hang(ear, surface.at(ears.az * side, ears.el, -0.01, V));
    }
    hang(ids.noseA, surface.at(p.mouthX * 0.3, nose.el, -0.02, V));
    const ns = Math.max(p.nose, 0.05), nl = ns * p.noseLen;
    rig.scale[ids.noseA]!.set(ns, ns, nl);
    setEuler(rig.q[ids.noseA]!, -p.noseTilt, 0, 0);
    if (this.stache) for (const [i, side] of [[0, 1], [1, -1]] as const) {
      const bone = this.stache[i]!, cheek = side === 1 ? p.cheekL : p.cheekR;
      hang(bone, V.copy(surface.upperLip).setY(surface.upperLip.y + 0.03));
      rig.rest[bone]!.x += side * 0.012; rig.rest[bone]!.z += 0.018 + Math.max(cheek, 0) * 0.05;
      setEuler(rig.q[bone]!, 0, -side * Math.max(cheek, 0) * 45, side * p.stache);
    }
    if (this.hat !== null) hang(this.hat, surface.at(0, Math.PI / 2, -0.035, V));
    // Tongue: root on the floor of the mouth, middle on the lower lip, tip wherever it has got to.
    const out = Math.max(p.tongue, 0), root = V.copy(surface.throat).lerp(surface.lowerLip, 0.35);
    hang(ids.tongueA, root);
    const show = clamp(out * 2.5, 0, 1), mid = W.copy(surface.lowerLip); mid.y += lerp(-0.012, 0.02, show); mid.z += lerp(-0.12, 0.0, show);
    U.copy(mid).sub(root);
    rig.rest[ids.tongueB]!.copy(U);
    const wide = lerp(0.7, 1.15, show);
    rig.scale[ids.tongueB]!.set(wide, 1, lerp(0.4, 1, show)); rig.scale[ids.tongueC]!.set(1, 1, lerp(0.35, 1, show));
    rig.rest[ids.tongueC]!.set(0, -0.02 - 0.14 * Math.max(out - 0.3, 0), 0.02 + 0.07 * Math.min(out, 1));
    setEuler(rig.q[ids.tongueB]!, clamp(out - 0.2, 0, 1) * 35, 0, 0);
    setEuler(rig.q[ids.tongueC]!, clamp(out - 0.3, 0, 1) * 40, 0, 0);
  }

  /**
   * Every frame: roll the pupils. `kick` is the head's change of velocity in head space, m/s; `gravity` is which way is down for the
   * head, so eyes roll down his face when he is upside down.
   */
  roll(dt: number, kick: Vector3, gravity: Vector3): void {
    const p = this.now, loose = clamp(p.googly, 0, 1);
    const k = lerp(900, 60, loose), d = lerp(50, 5, loose), limit = 0.72;
    const steps = dt > 0.02 ? 2 : 1, h = dt / steps;
    for (let i = 0; i < 2; i++) {
      const bead = this.beads[i]!;
      const tx = clamp((i === 0 ? p.gazeLX : p.gazeRX) + this.lookX, -limit, limit), ty = clamp((i === 0 ? p.gazeLY : p.gazeRY) + this.lookY, -limit, limit);
      bead.vx -= clamp(kick.x, -6, 6) * loose * 1.1; bead.vy -= clamp(kick.y, -6, 6) * loose * 1.1;
      for (let s = 0; s < steps; s++) {
        bead.vx += ((tx - bead.x) * k - bead.vx * d + gravity.x * loose * loose * 22) * h;
        bead.vy += ((ty - bead.y) * k - bead.vy * d + (gravity.y + 1) * loose * loose * 22 - loose * loose * 5) * h;
        bead.x += bead.vx * h; bead.y += bead.vy * h;
        const r = Math.hypot(bead.x, bead.y);
        if (r > limit) {
          const nx = bead.x / r, ny = bead.y / r, vn = bead.vx * nx + bead.vy * ny;
          bead.x = nx * limit; bead.y = ny * limit;
          if (vn > 0) { bead.vx -= nx * vn * 1.6; bead.vy -= ny * vn * 1.6; }
        }
      }
      setEuler(this.rig.q[i === 0 ? this.ids.pupilL : this.ids.pupilR]!, -bead.y / DEG, bead.x / DEG, 0);
    }
  }
}

const V = new Vector3(), W = new Vector3(), U = new Vector3();
