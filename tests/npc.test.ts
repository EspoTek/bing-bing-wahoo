/** The cast without a screen: everybody can play every state of docs/CAST.md, and the real behaviours never ask for one they cannot. */
import { readFileSync } from 'node:fs';
import type { SkinnedMesh } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { NO_INPUT, PU, TICK, UNIT, wrapPU, type EntityView, type FrameView, type NpcVariant } from '../src/contracts.ts';
import { buildLevel } from '../src/level/index.ts';
import { locate, nowhere } from '../src/npc/whereabouts.ts';
import { Sim } from '../src/sim/index.ts';

/** A canvas that swallows everything drawn on it. */
beforeAll(() => {
  const ctx = () => new Proxy({} as Record<string | symbol, unknown>, {
    get: (held, key) => (key in held ? held[key] : key === 'createRadialGradient' || key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}),
    set: (held, key, value) => { held[key] = value; return true; },
  });
  vi.stubGlobal('ImageData', class { data: Uint8ClampedArray; constructor(readonly width: number, readonly height: number) { this.data = new Uint8ClampedArray(width * height * 4); } });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: ctx }) });
});

const entity = (more: Partial<EntityView>): EntityView => ({
  id: 1, kind: 'npc', variant: 'watcher', pos: { x: 0, y: 0, z: 0 }, prevPos: { x: 0, y: 0, z: 0 }, yaw: 0, prevYaw: 0, scale: 1, state: 'idle', stateTicks: 0, active: true, data: {}, ...more,
});

describe('locate', () => {
  it('goes the short way across the edge of the universe and stays in the level', () => {
    const at = locate(entity({ prevPos: { x: PU / 2 - 10, y: 0, z: 0 }, pos: { x: -PU / 2 + 10, y: 0, z: 0 } }), 0.25, nowhere());
    expect(at.x).toBeCloseTo((PU / 2 - 5) * UNIT);
    expect(at.vx).toBeCloseTo((20 * UNIT) / TICK);
  });
  it('turns the short way round', () => { expect(locate(entity({ prevYaw: 3, yaw: -3 }), 0.5, nowhere()).yaw).toBeCloseTo(Math.PI, 1); });
});

describe('the ghosts on the empty pedestals', () => {
  it('hop once for every universe, east or west first, then north or south', async () => {
    const { wayThere } = await import('../src/npc/things/ghosts.ts');
    expect(wayThere(1, 0)).toEqual({ steps: [[0, 0], [1, 0]], arrives: true });
    expect(wayThere(0, -1)).toEqual({ steps: [[0, 0], [0, -1]], arrives: true });
    expect(wayThere(3, 2).steps).toEqual([[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2]]);
    // From too far away only the direction is right, and it does not pretend to arrive.
    const far = wayThere(-4000, 3);
    expect(far.arrives).toBe(false); expect(far.steps.length).toBeLessThan(14); expect(far.steps.at(-1)![0]).toBeLessThan(-5); expect(far.steps.at(-1)![1]).toBeGreaterThan(0);
  });
  it('sigh, look, go, are there, and fade: landing on every step in turn, and nothing about it ever jumps', async () => {
    const { momentOf } = await import('../src/npc/things/ghosts.ts');
    for (const hops of [1, 5, 9]) {
      const acts: string[] = [], landed = new Set<number>();
      let before = momentOf(0, hops);
      for (let t = 0; t < 20; t += 1 / 60) {
        const m = momentOf(t, hops);
        if (m.act !== acts.at(-1)) acts.push(m.act);
        if (m.act === 'go' && m.on === 1) landed.add(m.from + 1);
        expect(m.from).toBeLessThanOrEqual(hops);
        // It moves only where it can be seen moving: from one place to another only a little at a time, or while there is nothing of it to see.
        const step = Math.abs(m.from + m.on - before.from - before.on);
        if (step > 0.2) expect(Math.min(m.there, before.there)).toBeLessThan(0.02);
        expect(Math.abs(m.there - before.there)).toBeLessThan(0.05);
        before = m;
      }
      expect(acts.slice(0, 6)).toEqual(['home', 'look', 'go', 'there', 'fade', 'home']);
      expect([...landed].sort((a, b) => a - b)).toEqual(Array.from({ length: hops }, (_, i) => i + 1));
    }
  });
  it('are there only while the star is not, and only until it is collected', async () => {
    const { Ghosts } = await import('../src/npc/things/ghosts.ts'), ghosts = new Ghosts();
    const star = entity({ id: 3, kind: 'star', variant: '', state: 'idle', active: false, data: { index: 0, elsewhere: 1, ux: 3, uz: 2 } });
    const shown = (e: EntityView, x: number, z: number): number[] => {
      const count = new Set<number>();
      for (let t = 0; t < 10; t += 0.05) { ghosts.begin(); ghosts.show(e, { time: t, dt: 0.05, alpha: 1, playerPos: { x: 1, y: 0, z: 5 }, universe: { x, z } } as unknown as FrameView); ghosts.end(); count.add(ghosts.object.count); expect([...ghosts.object.instanceMatrix.array].every(Number.isFinite)).toBe(true); }
      return [...count];
    };
    // One of it, all the time. No copies, no gaps.
    expect(shown(star, 0, 0)).toEqual([1]); expect(shown(star, 900, -900)).toEqual([1]);
    expect(shown(star, 3, 2)).toEqual([0]); expect(shown({ ...star, active: true }, 3, 2)).toEqual([0]); expect(shown({ ...star, state: 'collected' }, 0, 0)).toEqual([0]);
    expect(shown({ ...star, data: { index: 0 } }, 0, 0)).toEqual([0]);
  });
});

/** The table in docs/CAST.md: variant -> state names. */
const script = Object.fromEntries(readFileSync(new URL('../docs/CAST.md', import.meta.url), 'utf8').split('\n').flatMap(line => {
  const row = /^\| (\w+) \| (`.*) \| .* \|$/.exec(line);
  // The plot only: what is in brackets is about what they do.
  return row ? [[row[1]!, [...new Set([...row[2]!.replace(/\([^)]*\)/g, '').matchAll(/`(\w+)`/g)].map(m => m[1]!))]]] : [];
})) as Record<NpcVariant, string[]>;

const sound = (mesh: SkinnedMesh) => (mesh.skeleton.boneMatrices as Float32Array).every(Number.isFinite) && mesh.matrix.elements.every(Number.isFinite);
const DATA = { look: 0.5, lookPitch: 0.1, open: 0.6, fill: 0.7, aim: 0, run: 40, pose: 2, mouth: 0.8, force: 1, speed: 120, hop: 0.4, move: 3, beat: 0.3, near: 2, stroke: 0.6, strain: 0.8, angle: 1, roll: 0.3, spin: 0.4 };

describe('everybody', () => {
  it('plays every state in docs/CAST.md, near and far', { timeout: 60_000 }, async () => {
    const { PEOPLE } = await import('../src/npc/people/index.ts');
    expect(Object.keys(script).sort()).toEqual(Object.keys(PEOPLE).sort());
    for (const variant of Object.keys(PEOPLE) as NpcVariant[]) {
      const npc = entity({ variant, data: { ...DATA } }), person = PEOPLE[variant](npc), at = nowhere();
      const meshes: SkinnedMesh[] = [];
      person.object.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh); });
      for (const state of variant === 'orbiter' || variant === 'vibrator' ? script[variant] : [...script[variant], 'flung', 'returning']) for (const far of [false, true]) {
        npc.state = state;
        for (npc.stateTicks = 0; npc.stateTicks < 24; npc.stateTicks++) {
          const frame = { sim: { tick: npc.stateTicks, entities: [npc], starCount: 0, starTotal: 1 }, dt: TICK, time: npc.stateTicks * TICK, alpha: 1, playerPos: { x: 1, y: 0, z: 3 }, playerYaw: 0, camYaw: 0, universe: { x: 0, z: 0 }, paused: false } as unknown as FrameView;
          person.update(npc, frame, far, locate(npc, 1, at));
        }
        for (const m of meshes) expect(sound(m), `${variant} in ${state} fell apart`).toBe(true);
      }
    }
  });

  it('keeps up with the real behaviours when somebody comes by', { timeout: 120_000 }, async () => {
    const { EntityCast } = await import('../src/npc/index.ts');
    const level = buildLevel(), sim = new Sim(level), cast = new EntityCast(level), { eye } = cast as unknown as { eye: { set(x: number, y: number, z: number): void } };
    const step = (moveX: number, moveZ: number, attack: boolean) => {
      const events = sim.step({ ...NO_INPUT, moveX, moveZ, attack, attackPressed: attack }), { pos, yaw } = sim.player;
      const frame: FrameView = { sim, dt: TICK, time: sim.tick * TICK, alpha: 1, playerPos: { x: wrapPU(pos.x) * UNIT, y: pos.y * UNIT, z: wrapPU(pos.z) * UNIT }, playerYaw: yaw, camYaw: 0, universe: { x: 0, z: 0 }, paused: false };
      eye.set(frame.playerPos.x, frame.playerPos.y + 2, frame.playerPos.z - 6);
      cast.onEvents(events, frame);
      cast.update(frame);
    };
    // Nobody comes into being in front of anybody: they are all there before one could have walked anywhere.
    for (let i = 0; i < 400; i++) step(0, 0, false);
    const { roles } = cast as unknown as { roles: Map<number, { person: unknown }> };
    expect([...roles.values()].every(r => r.person)).toBe(true);
    const played = new Set<string>();
    for (const npc of sim.entities.filter(e => e.kind === 'npc')) {
      sim.teleport({ x: npc.pos.x + 330, y: npc.pos.y + 40, z: npc.pos.z + 120 }, -Math.PI / 2);
      for (let i = 0; i < 150; i++) {
        const dx = npc.pos.x - sim.player.pos.x, dz = npc.pos.z - sim.player.pos.z, l = Math.hypot(dx, dz) || 1;
        step(i > 90 ? dx / l : 0, i > 90 ? dz / l : 0, i > 120 && i % 12 === 0);
        played.add(`${npc.variant} ${npc.state}`);
      }
    }
    // How many of them get hit is up to the behaviours; some must, or this proves nothing about flying people.
    expect([...played].filter(p => p.endsWith(' flung')).length).toBeGreaterThan(2);
  });
});
