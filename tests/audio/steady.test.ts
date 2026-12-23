/**
 * The music plays in tune and in time, always. The whole of src/audio, on a pretend Web Audio: one player stands still, the other breaks everything there is to
 * break, and what reaches the loudspeakers from the band must be the same to the last number.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Action, FrameView, GlitchId, PlayerView, SimEvent } from '../../src/contracts.ts';
import type { Bank } from '../../src/audio/bank.ts';
import { LOOKAHEAD, Show } from '../../src/audio/show.ts';
import { FakeContext, Node, install } from './fakeAudio.ts';

type Script = (tick: number, player: { -readonly [K in keyof PlayerView]: PlayerView[K] }, frame: FrameView) => SimEvent[];
const at = { x: 0, y: 0, z: 0 };
const everywhere = (id: string): unknown => ({ id, min: { x: -1e6, y: -1e6, z: -1e6 }, max: { x: 1e6, y: 1e6, z: 1e6 } });

/** Runs the show for some seconds at 30 frames a second and returns everything about the band's side of the graph. */
function listen(seconds: number, script: Script): { notes: string[]; path: string[]; rates: Map<string, Set<number>> } {
  const ctx = new FakeContext();
  const pick = (id: string): unknown => ({ id, duration: 1.5 });
  const bank = { pick, has: () => true } as unknown as Bank;
  const show = new Show(ctx as unknown as BaseAudioContext, bank, 5);
  const player = {
    pos: at, prevPos: at, yaw: 0, prevYaw: 0, forwardVel: 0, vel: { ...at }, action: 'walk', actionTicks: 0, actionArg: 0, prevAction: 'idle', grounded: true, inWater: false, floorY: 0, floorNormal: at, floorSurface: 'default',
    wallNormal: null, heldId: null, holderId: null, storedSpeed: 0, glitches: new Set<GlitchId>(), chaos: 0, moveX: 0, moveZ: 0,
  } as Parameters<Script>[1];
  const frame = {
    sim: { tick: 0, player, entities: [{ id: 1, kind: 'npc', variant: 'gulper', pos: at, prevPos: at, scale: 1, stateTicks: 0, active: true }], starCount: 0, starTotal: 30, level: { regions: [everywhere('meadow')], waters: [] } },
    dt: 1 / 30, time: 0, alpha: 1, playerPos: { ...at }, playerYaw: 0, camYaw: 0, universe: { x: 0, z: 0 }, paused: false,
  } as unknown as FrameView;
  for (let tick = 0; tick < seconds * 30; tick++) {
    ctx.currentTime = tick / 30;
    const events = script(tick, player, frame);
    player.actionTicks++;
    if (events.length) show.onEvents(events, frame);
    show.update(frame);
  }
  const { band } = show.mixer as unknown as { band: Node };
  const describeNode = (n: Node): string => `${n.kind} ${JSON.stringify(Object.fromEntries(Object.entries(n.params).map(([k, p]) => [k, [p.value, ...p.moves]])))}`;
  const reaches = (n: Node): boolean => n === band || n.to.some(t => t instanceof Node && reaches(t));
  const mine = ctx.nodes.filter(n => n !== band && reaches(n));
  const notes = mine.map(n => `${describeNode(n)} ${n.started} ${n.stopped} ${(n.options['buffer'] as { id: string } | undefined)?.id}`);
  const path: string[] = [];
  for (let n: Node | undefined = band; n; n = n.to.find(t => t instanceof Node) as Node | undefined) path.push(describeNode(n));
  const rates = new Map<string, Set<number>>();
  for (const n of mine) if (n.kind === 'AudioBufferSourceNode') {
    const { id } = n.options['buffer'] as { id: string };
    rates.set(id, (rates.get(id) ?? new Set()).add(n.params['playbackRate']!.value));
    expect(n.params['playbackRate']!.moves, `${id} changes speed while it sounds`).toEqual([]);
  }
  return { notes, path, rates };
}

const glitches: GlitchId[] = [
  'tunnel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'poundStorage', 'airSwim', 'propFly', 'cloneCrate', 'pauseBuffer', 'cornerPop', 'slopeInvert', 'ragdollCancel', 'tposeGlide', 'airStrafe', 'bhop', 'surfBoost',
  'npcStorage', 'overflow', 'blj', 'parallel',
];
const actions: Action[] = ['longJump', 'tpose', 'freefall', 'ragdoll', 'surf', 'bonk', 'groundPound', 'wallKick', 'slide', 'swimDash', 'grabbed', 'dive', 'respawn', 'idle'];
/** Everything at once: chaos without limit, speeds up to 2^15, another universe every second, every glitch, every action, every event. */
const mayhem: Script = (t, p, frame) => {
  p.chaos = t / 5;
  p.forwardVel = -30 * 1.04 ** (t % 180);
  p.vel = { x: p.forwardVel, y: 60 * Math.sin(t / 9), z: 0 };
  p.action = actions[Math.floor(t / 17) % actions.length]!;
  p.grounded = t % 40 < 5;
  p.inWater = p.action === 'swimDash';
  p.holderId = t % 200 > 150 ? 1 : null;
  p.storedSpeed = t % 200 > 150 ? t * 3 : 0;
  p.glitches = new Set(glitches.filter((_, i) => (t >> 4) % (i + 1) === 0));
  frame.universe.x = Math.floor(t / 30);
  const events: SimEvent[] = [{ type: 'glitch', id: glitches[t % glitches.length]!, power: t, pos: at }];
  if (t % 5 === 0) events.push({ type: 'jump', action: 'longJump', speed: -p.forwardVel });
  if (t % 30 === 0) events.push({ type: 'universe', x: t / 30, z: 0 });
  if (t % 23 === 0) events.push({ type: 'bonk', speed: 300, pos: at }, { type: 'pound', impact: 200 }, { type: 'land', impact: 90, surface: 'default' }, { type: 'jump', action: 'tripleJump', speed: 400 });
  if (t % 50 === 0) events.push({ type: 'respawn', reason: 'burnt' }, { type: 'splash', speed: 99, pos: at, entering: true }, { type: 'npc', id: 1, variant: 'gulper', what: 'spit' });
  return events;
};

describe('the music, whatever happens', () => {
  beforeAll(install);

  it('is the same notes at the same times, speeds and levels, through the same settings, as if nobody had moved', () => {
    const calm = listen(40, () => []);
    const mad = listen(40, mayhem);
    expect(calm.notes.length).toBeGreaterThan(1500);
    expect(mad.notes).toEqual(calm.notes);
    // From the band to the loudspeakers: no filter, fader or limiter has moved.
    expect(mad.path).toEqual(calm.path);
    expect(calm.path.length).toBeGreaterThan(4);
    expect(calm.path.join()).not.toMatch(/Dynamics/);
  });

  it('has a fixed set of speeds for every recording: those of the notes of the scale', () => {
    for (const [id, rates] of listen(40, mayhem).rates) for (const rate of rates) {
      const semitones = 12 * Math.log2(rate);
      expect(Math.abs(semitones - Math.round(semitones)), `${id} at ${rate}`).toBeLessThan(1e-9);
      expect(Math.abs(semitones), id).toBeLessThanOrEqual(7);
    }
  });

  it('steps back for a star and nothing else', () => {
    const { notes, path } = listen(12, t => (t === 60 ? [{ type: 'star', starId: 's', index: 0, count: 1, total: 30, pos: at }] : []));
    const calm = listen(12, () => []);
    expect(notes).toEqual(calm.notes);
    expect(path.filter((p, i) => p !== calm.path[i])).toHaveLength(1);
  });

  it('plays on under the fanfare, and only then gives way to the victory band', () => {
    const won = (event: boolean): Script => (t, _, frame) => {
      if (t < 60) return [];
      Object.assign(frame.sim, { starCount: 30 });
      return event && t === 60 ? [{ type: 'star', starId: 's', index: 29, count: 30, total: 30, pos: at }, { type: 'allStars' }] : [];
    };
    // "bing" as an instrument is the victory band's alone.
    const entry = (event: boolean): number => Math.min(...listen(16, won(event)).notes.filter(n => n.includes('band.bing')).map(n => Number(n.split(' ').at(-3))));
    expect(entry(true)).toBeGreaterThan(2 + 5.6);
    expect(entry(true)).toBeLessThan(2 + 5.6 + LOOKAHEAD + 2 * 1.06 + 0.1);
    // Somebody who comes back to a finished game does not wait.
    expect(entry(false)).toBeLessThan(2 + LOOKAHEAD + 2 * 1.06 + 0.1);
  });

  it('is muffled, and only that, with the ears under water', () => {
    const wet = listen(12, (t, p, frame) => {
      Object.assign(frame.sim.level, { waters: [{ minX: -1e4, maxX: 1e4, minZ: -1e4, maxZ: 1e4, surfaceY: t < 90 || t > 200 ? 100 : 900, floorY: -500 }] });
      p.grounded = false; p.inWater = true; p.action = 'swim';
      return [];
    });
    const dry = listen(12, () => []);
    expect(wet.notes).toEqual(dry.notes);
    const changed = wet.path.filter((p, i) => p !== dry.path[i]);
    expect(changed).toHaveLength(1);
    expect(changed[0]).toMatch(/^BiquadFilterNode/);
  });

  it('does not change bands for a flight over the island, only for standing somewhere else', () => {
    const over = (land: boolean): Script => (t, p, frame) => {
      p.grounded = t < 60 || (land && t > 150);
      if (t === 60) Object.assign(frame.sim.level, { regions: [everywhere('sky')] });
      return [];
    };
    expect(listen(12, over(false)).notes).toEqual(listen(12, () => []).notes);
    expect(listen(12, over(true)).notes.some(n => n.includes('band.choir'))).toBe(true);
  });
});
