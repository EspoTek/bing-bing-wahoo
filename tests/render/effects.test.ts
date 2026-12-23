import { describe, expect, it } from 'vitest';
import type { FrameView, GlitchId, SimEvent } from '../../src/contracts.ts';
import { Effects } from '../../src/render/effects.ts';
import { Particles } from '../../src/render/particles.ts';
import type * as THREE from 'three';

const at = { x: 32768 + 100, y: 50, z: -200 };
const frame = {
  dt: 1 / 60, time: 3, alpha: 1, playerPos: { x: 1, y: 0.5, z: -2 }, playerYaw: 0, camYaw: 0, universe: { x: 1, z: 0 }, paused: false,
  sim: { entities: [{ id: 4, pos: at }], player: { floorSurface: 'default', grounded: true, actionTicks: 0, action: 'slide', pos: { x: 100, y: 50, z: -200 }, prevPos: { x: 100, y: 50, z: -600 }, vel: { x: 0, y: 0, z: 400 }, forwardVel: -400, inWater: true, storedSpeed: 90, heldId: null, glitches: new Set() } },
} as unknown as FrameView;

const EVENTS: SimEvent[] = [
  { type: 'jump', action: 'jump', speed: -900 }, { type: 'land', impact: 75, surface: 'ice' }, { type: 'step', surface: 'default', speed: 32 }, { type: 'bonk', speed: 5000, pos: at },
  { type: 'punch', combo: 2 }, { type: 'pound', impact: 50 }, { type: 'dive' }, { type: 'ledge' }, { type: 'splash', speed: 40, pos: at, entering: true }, { type: 'bounce', speed: 90 },
  { type: 'grab', id: 4 }, { type: 'throw', id: 4, speed: 10 }, { type: 'crateBreak', pos: at }, { type: 'coin', pos: at, total: 1 }, { type: 'star', starId: 'a', index: 0, count: 1, total: 30, pos: at }, { type: 'allStars' },
  ...(['notice', 'talk', 'scream', 'swallow', 'chew', 'spit', 'steal', 'laugh', 'hurt', 'shove', 'launch'] as const).map(what => ({ type: 'npc', id: 4, variant: 'gulper', what }) as const),
  { type: 'universe', x: 1, z: 0 }, { type: 'respawn', reason: 'burnt' }, { type: 'respawn', reason: 'fell' },
];
const TRICKS: GlitchId[] = ['blj', 'tunnel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'poundStorage', 'airSwim', 'propFly', 'cloneCrate', 'pauseBuffer', 'cornerPop', 'slopeInvert', 'ragdollCancel', 'tposeGlide', 'airStrafe', 'bhop', 'surfBoost', 'npcStorage', 'overflow'];
const alive = (p: Particles): number => { p.update(0); return (p.object.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry.instanceCount + (p.object.children[1] as THREE.InstancedMesh).count; };

describe('event effects', () => {
  it('has something for every event, and everything it throws comes down again', () => {
    const particles = new Particles(), effects = new Effects(particles);
    effects.onEvents(EVENTS, frame);
    effects.update({ ...frame, dt: 0.2 }, 0);
    expect(alive(particles)).toBeGreaterThan(100);
    // Irregular frames, some of them terrible.
    for (let i = 0; i < 80; i++) particles.update(i % 7 === 0 ? 0.25 : 0.013);
    expect(alive(particles)).toBe(0);
  });
  it('every trick throws something, and more of it the faster he is', () => {
    const thrown = (id: GlitchId, z: number): number => {
      const particles = new Particles();
      new Effects(particles).onEvents([{ type: 'glitch', id, power: 1, pos: at }], { ...frame, sim: { ...frame.sim, player: { ...frame.sim.player, vel: { x: 0, y: 0, z } } } } as unknown as FrameView);
      return alive(particles);
    };
    for (const id of TRICKS) expect(thrown(id, 900), id).toBeGreaterThan(0);
    expect(thrown('blj', 900)).toBeGreaterThan(2 * thrown('blj', 50));
  });
  it('leaves two lines in the air behind outstretched arms, and rockets once there is nothing left to find', () => {
    const lines = (action: string, joy: number): number => {
      const particles = new Particles(), effects = new Effects(particles);
      for (let i = 0; i < 12; i++) effects.update({ ...frame, dt: 0.09, playerPos: { x: 1, y: 9, z: i * 0.4 }, sim: { ...frame.sim, player: { ...frame.sim.player, action, grounded: false, inWater: false, storedSpeed: 0, vel: { x: 0, y: 0, z: 30 } } } } as unknown as FrameView, joy);
      return alive(particles);
    };
    expect(lines('freefall', 0)).toBe(0); expect(lines('tpose', 0)).toBeGreaterThanOrEqual(20); expect(lines('freefall', 1)).toBeGreaterThan(20);
  });
  it('draws in the copy of the world the player is in', () => {
    const particles = new Particles();
    new Effects(particles).onEvents([{ type: 'coin', pos: at, total: 1 }], frame);
    alive(particles);
    const place = (particles.object.children[0] as THREE.Mesh).geometry.getAttribute('place');
    expect(Math.abs(place.getX(0) - 1)).toBeLessThan(0.3);
  });
  it('lets a crate sweat only once it is tired and still going up', () => {
    const sweat = (tired: number, vy: number): number => {
      const particles = new Particles(), crate = { id: 9, state: 'ridden', data: { tired } };
      new Effects(particles).update({ ...frame, dt: 0.2, sim: { ...frame.sim, entities: [crate], player: { ...frame.sim.player, action: 'crouch', inWater: false, storedSpeed: 0, vel: { x: 0, y: vy, z: 0 }, heldId: 9 } } } as unknown as FrameView, 0);
      return alive(particles);
    };
    expect(sweat(0, 15)).toBe(0); expect(sweat(0.5, 15)).toBeGreaterThan(0); expect(sweat(1, -6)).toBe(0);
  });
  it('refuses an npc event from nobody', () => {
    expect(() => new Effects(new Particles()).onEvents([{ type: 'npc', id: 99, variant: 'belly', what: 'hurt' }], frame)).toThrow(/99/);
  });
});
