/** The parts of the puppet kit, and of the hero, that can be checked without a screen. */
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TICK, type EntityView, type FrameView, type GlitchId, type PlayerView, type SimEvent } from '../src/contracts.ts';
import type { PlayerCharacter } from '../src/character/index.ts';
import { jointIndex, mirror, pose, Poser, Stage, T_POSE } from '../src/character/kit/pose.ts';
import { Rig, type BoneDef } from '../src/character/kit/rig.ts';

const arm: BoneDef[] = [
  { name: 'chest', parent: null, at: [0, 1, 0] }, { name: 'arm', parent: 'chest', at: [0.2, 1, 0] }, { name: 'hand', parent: 'arm', at: [0.6, 1, 0] }, { name: 'finger', parent: 'hand', at: [0.7, 1, 0], inherit: true },
];

describe('rig', () => {
  it('does not shear or resize a child when its parent is stretched, only moves it', () => {
    const rig = new Rig(arm);
    rig.scale[rig.id('arm')]!.set(3, 0.5, 0.5);
    rig.q[rig.id('hand')]!.setFromAxisAngle(new Vector3(0, 0, 1), 0.7);
    rig.solve();
    expect(rig.wp[rig.id('hand')]!.x).toBeCloseTo(0.2 + 0.4 * 3);
    expect(rig.ws[rig.id('hand')]!.toArray()).toEqual([1, 1, 1]);
  });
  it('lets bones marked inherit take the size of their parent', () => {
    const rig = new Rig(arm);
    rig.scale[rig.id('hand')]!.setScalar(4);
    rig.solve();
    expect(rig.ws[rig.id('finger')]!.x).toBe(4);
    expect(rig.wp[rig.id('finger')]!.x).toBeCloseTo(0.6 + 0.1 * 4);
  });
  it('throws on an unknown bone', () => { expect(() => new Rig(arm).id('tail')).toThrow(/no bone called tail/); });
});

describe('pose', () => {
  it('is a perfect T without any instructions', () => {
    for (const q of T_POSE.q) expect(Math.abs(q.w)).toBeCloseTo(1);
  });
  it('mirrors to the same numbers on the other side', () => {
    const left = pose({ armL: [1, 0.4, 0.2], foreL: [0.1, 1, 0.3], handL: [10, 20, 5], legL: [0.3, -0.5, 1], shinL: [0, -1, -0.4], hips: [10, 20, 5], spine: [0, 0, 0] });
    const right = pose({ armR: [1, 0.4, 0.2], foreR: [0.1, 1, 0.3], handR: [10, 20, 5], legR: [0.3, -0.5, 1], shinR: [0, -1, -0.4], hips: [10, -20, -5], spine: [0, 0, 0] });
    mirror(left).q.forEach((q, i) => expect(q.angleTo(right.q[i]!)).toBeCloseTo(0, 4));
  });
  it('snaps most of the way in one pose frame and settles within a second', () => {
    const stage = new Stage(), poser = new Poser(), up = pose({ armL: [0.1, 1, 0], foreL: [0, 1, 0] }), target = up.q[5]!;
    const off: number[] = [];
    for (let i = 0; i < 12; i++) { stage.begin(); stage.take(up); stage.jitter = 0; const before = poser.shown.q[5]!.angleTo(target); poser.step(stage); off.push(poser.shown.q[5]!.angleTo(target) / (before || 1)); }
    expect(off[0]).toBeLessThan(0.35);
    expect(poser.shown.q[5]!.angleTo(target)).toBeLessThan(0.01);
  });
  it('can point an arm in body space, whichever way the chest has turned', () => {
    const p = pose({ arms: 'body', hips: [16, 34, 0], spine: [8, 24, 0], chest: [6, 26, 0], armR: [0.2, 0.1, 1], foreR: [0, 1, 0] }), q = new Quaternion();
    for (const j of ['hips', 'spine', 'chest', 'armR'] as const) q.multiply(p.q[jointIndex(j)]!);
    const upper = new Vector3(-1, 0, 0).applyQuaternion(q), want = new Vector3(-0.2, 0.1, 1).normalize();
    expect(upper.distanceTo(want)).toBeLessThan(1e-6);
    expect(new Vector3(-1, 0, 0).applyQuaternion(q.multiply(p.q[jointIndex('foreR')]!)).distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-6);
  });
});

describe('the hero', () => {
  /** A canvas that swallows everything drawn on it. */
  beforeAll(() => {
    const ctx = () => new Proxy({} as Record<string | symbol, unknown>, {
      get: (held, key) => (key in held ? held[key] : key === 'createRadialGradient' || key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}),
      set: (held, key, value) => { held[key] = value; return true; },
    });
    vi.stubGlobal('ImageData', class { data: Uint8ClampedArray; constructor(readonly width: number, readonly height: number) { this.data = new Uint8ClampedArray(width * height * 4); } });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: ctx }) });
  });
  const crate = { id: 7, state: 'held', data: { size: 110 } as Record<string, number>, pos: { x: 0, y: 62, z: 62 } };
  const play = (hero: PlayerCharacter, more: Partial<PlayerView>, ticks: number, universe = 0, events: SimEvent[] = []): void => {
    for (let t = 0; t < ticks; t++) {
      const player = {
        pos: { x: 0, y: 0, z: 0 }, prevPos: { x: 0, y: 0, z: 0 }, yaw: 0, prevYaw: 0, forwardVel: 0, vel: { x: 0, y: 0, z: 0 }, action: 'idle', actionTicks: t, actionArg: 0, prevAction: 'idle', grounded: true, inWater: false, floorY: 0,
        floorNormal: { x: 0, y: 1, z: 0 }, floorSurface: 'default', wallNormal: null, heldId: null, holderId: null, storedSpeed: 0, glitches: new Set(), chaos: 0, moveX: 0, moveZ: 0, ...more,
      } as PlayerView;
      const frame = { sim: { player, entities: [crate as unknown as EntityView] }, dt: TICK, time: t * TICK, alpha: 1, playerPos: { x: 0, y: 0, z: 0 }, playerYaw: 0, camYaw: 0, universe: { x: universe, z: 0 }, paused: false } as unknown as FrameView;
      if (t === 0 && events.length) hero.onEvents(events, frame);
      hero.update(frame);
    }
  };
  const hands = (hero: PlayerCharacter) => (['handL', 'handR'] as const).map(h => hero.puppet.partWorld(h, new Vector3()));

  it('has both arms round the crate he carries, as far as its other side', async () => {
    const { PlayerCharacter } = await import('../src/character/index.ts');
    for (const more of [{ action: 'idle' }, { action: 'walk', forwardVel: 26 }, { action: 'jump', vel: { x: 0, y: 20, z: 26 }, grounded: false }] as Partial<PlayerView>[]) {
      const hero = new PlayerCharacter();
      crate.state = 'held'; crate.pos = { x: 0, y: 62, z: 62 };
      play(hero, { ...more, heldId: 7 }, 40);
      for (const [i, h] of hands(hero).entries()) {
        expect(h.x * (i ? -1 : 1), more.action).toBeGreaterThan(0.5); expect(h.x * (i ? -1 : 1), more.action).toBeLessThan(0.8);
        expect(h.z, more.action).toBeGreaterThan(1.05); expect(h.y, more.action).toBeGreaterThan(0.65); expect(h.y, more.action).toBeLessThan(1.7);
      }
    }
  });
  it('holds what he stands on by its bottom edges, and lets go with one hand to salute when it sinks', async () => {
    const { PlayerCharacter } = await import('../src/character/index.ts'), hero = new PlayerCharacter();
    crate.state = 'ridden'; crate.pos = { x: 0, y: -110, z: 0 }; crate.data.tired = 0;
    play(hero, { action: 'crouch', grounded: false, vel: { x: 0, y: 15, z: 0 }, heldId: 7 }, 40);
    for (const h of hands(hero)) { expect(h.y).toBeLessThan(-0.85); expect(Math.abs(h.x)).toBeGreaterThan(0.5); }
    crate.data.tired = 1;
    play(hero, { action: 'crouch', grounded: false, vel: { x: 0, y: -6, z: 0 }, heldId: 7 }, 40);
    const [left, right] = hands(hero);
    expect(left!.y).toBeLessThan(-0.85); expect(right!.y).toBeGreaterThan(1);
  });
  it('is in one piece in every universe, at any speed, whatever has just happened to him', async () => {
    const { PlayerCharacter } = await import('../src/character/index.ts');
    const ids: GlitchId[] = ['blj', 'tunnel', 'parallel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'poundStorage', 'airSwim', 'propFly', 'cloneCrate', 'pauseBuffer', 'cornerPop', 'slopeInvert', 'ragdollCancel', 'tposeGlide', 'airStrafe', 'bhop', 'surfBoost', 'npcStorage', 'overflow'];
    // How far apart two neighbours can be: as far as rubber goes, and no part of him smaller than a stump.
    const LINKS = [['neck', 'head', 0.9], ['chest', 'neck', 1], ['foreL', 'handL', 1.9], ['foreR', 'handR', 1.9], ['shinL', 'footL', 1.4], ['shinR', 'footR', 1.4], ['head', 'noseA', 0.9]] as const;
    for (const id of ids) for (const [speed, action] of [[0, 'idle'], [60, 'freefall'], [-300, 'longJump'], [1500, 'walk'], [30000, 'jump'], [-30000, 'longJump']] as const) for (const universe of [0, 5]) {
      const hero = new PlayerCharacter(), { puppet } = hero, grounded = action === 'idle' || action === 'walk';
      const more = { forwardVel: speed, vel: { x: 0, y: grounded ? 0 : 20, z: speed }, action, grounded, glitches: new Set([id]) } as Partial<PlayerView>;
      play(hero, more, 3, universe, [{ type: 'glitch', id, power: 3, pos: { x: 0, y: 0, z: 0 } }]);
      for (let i = 0; i < 24; i++) {
        play(hero, more, 2, universe);
        expect(hero.object.visible).toBe(true);
        for (const [a, b, most] of LINKS) expect(puppet.rig.wp[puppet.rig.id(a)]!.distanceTo(puppet.rig.wp[puppet.rig.id(b)]!), `${id} at ${speed}: ${a} to ${b}`).toBeLessThan(most);
        for (const part of ['head', 'chest', 'hips', 'handL', 'handR', 'footL', 'footR', 'eyeL', 'eyeR', 'noseA']) expect(Math.min(...puppet.rig.ws[puppet.rig.id(part)]!.toArray()), `${id} at ${speed}: ${part}`).toBeGreaterThan(0.25);
        const { elements } = puppet.mesh.matrix;
        expect(elements.every(Number.isFinite)).toBe(true);
        for (const at of [0, 4, 8]) { const long = Math.hypot(elements[at]!, elements[at + 1]!, elements[at + 2]!); expect(long).toBeLessThan(2.6); expect(long).toBeGreaterThan(0.15); }
      }
    }
  }, 120_000);
  it('makes fists to punch with, in front of him, and has fingers again afterwards', async () => {
    const { PlayerCharacter } = await import('../src/character/index.ts'), hero = new PlayerCharacter(), { rig } = hero.puppet, size = (bone: string) => rig.ws[rig.id(bone)]!.x;
    play(hero, { action: 'punch' }, 5);
    expect(size('fistR')).toBeGreaterThan(2.5); expect(size('index1R')).toBeLessThan(0.2);
    const [, fist] = hands(hero);
    expect(fist!.z).toBeGreaterThan(0.9); expect(Math.abs(fist!.x)).toBeLessThan(0.5);
    play(hero, { action: 'idle' }, 20);
    expect(size('fistR')).toBeLessThan(0.05); expect(size('index1R')).toBeGreaterThan(0.8);
  });
});
