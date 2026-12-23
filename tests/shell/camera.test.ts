import { describe, expect, it } from 'vitest';
import { indexPU, PU, TICK, UNIT, wrapPU, type Action, type EntityView, type FrameView, type PlayerView, type SimEvent, type SimView, type Vec3 } from '../../src/contracts.ts';
import { wrapAngle } from '../../src/math.ts';
import { CAMERA, ChaseCamera, type CameraPose } from '../../src/shell/camera.ts';
import { toWorld } from '../../src/shell/stick.ts';

type Ray = SimView['raycast'];

/** A player on rails: the test says how fast they go, this moves them and shows them to the camera at 60 fps. */
class Rig {
  readonly camera = new ChaseCamera();
  readonly player: PlayerView;
  readonly sim: SimView;
  pose!: CameraPose;
  time = 0;
  aspect = 16 / 9;
  constructor(ray: Ray = () => null, start: Vec3 = { x: 5000, y: 0, z: 5000 }) {
    this.player = {
      pos: { ...start }, prevPos: { ...start }, yaw: 0, prevYaw: 0, forwardVel: 0, vel: { x: 0, y: 0, z: 0 }, action: 'idle', actionTicks: 0, actionArg: 0,
      prevAction: 'idle', grounded: true, inWater: false, floorY: start.y, floorNormal: { x: 0, y: 1, z: 0 }, floorSurface: 'default', wallNormal: null,
      heldId: null, holderId: null, storedSpeed: 0, glitches: new Set(), chaos: 0, moveX: 0, moveZ: 0,
    };
    this.sim = {
      tick: 0, player: this.player, entities: [], starCount: 0, starTotal: 1, collected: new Set(), coins: 0, raycast: ray,
      level: { tris: [], meshes: [], waters: [], entities: [], regions: [], spawn: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, camYaw: 0 }, killY: -5000, halfSize: 15000 },
    };
    // The camera takes its place behind a player who stands still.
    this.tick({ x: 0, y: 0, z: 0 });
  }
  frame(alpha: number, dt: number, paused = false): FrameView {
    const { pos, prevPos } = this.player;
    const at = (k: 'x' | 'y' | 'z') => prevPos[k] + (pos[k] - prevPos[k]) * alpha;
    return {
      sim: this.sim, dt, time: this.time, alpha, paused, playerYaw: this.player.yaw, camYaw: this.camera.yaw,
      playerPos: { x: wrapPU(at('x')) * UNIT, y: at('y') * UNIT, z: wrapPU(at('z')) * UNIT }, universe: { x: indexPU(at('x')), z: indexPU(at('z')) },
    };
  }
  /** One tick at this velocity, shown as two frames. `stuck`: the velocity is there, but something is in the way. */
  tick(vel: Vec3, forwardVel = Math.hypot(vel.x, vel.z), stuck = false): void {
    const p = this.player;
    p.prevPos = { ...p.pos };
    if (!stuck) p.pos = { x: p.pos.x + vel.x, y: p.pos.y + vel.y, z: p.pos.z + vel.z };
    p.vel = vel;
    p.forwardVel = forwardVel;
    if (forwardVel > 0) p.yaw = Math.atan2(vel.x, vel.z);
    for (const alpha of [0.5, 1]) {
      this.time += TICK / 2;
      this.pose = this.camera.update(this.frame(alpha, TICK / 2), this.aspect);
      for (const v of Object.values(this.pose)) if (!Number.isFinite(v)) throw new Error(`camera pose ${JSON.stringify(this.pose)}`);
    }
  }
  /** Runs with the stick held in one direction relative to the camera, as a player does. */
  run(stick: { x: number; y: number }, ticks: number, speed = 32): void {
    for (let i = 0; i < ticks; i++) {
      const { moveX, moveZ } = toWorld(stick, this.camera.yaw);
      this.tick({ x: moveX * speed, y: 0, z: moveZ * speed });
    }
  }
  /** Where the player's middle is on the screen: -1..1 is inside the picture, depth in metres. */
  onScreen(): { x: number; y: number; depth: number } {
    const p = this.frame(1, 0).playerPos;
    const { yaw, pitch, fov } = this.pose;
    const r = { x: p.x - this.pose.x, y: p.y + 0.8 - this.pose.y, z: p.z - this.pose.z };
    const flat = r.x * Math.sin(yaw) + r.z * Math.cos(yaw);
    const depth = flat * Math.cos(pitch) - r.y * Math.sin(pitch);
    const up = flat * Math.sin(pitch) + r.y * Math.cos(pitch);
    const right = -r.x * Math.cos(yaw) + r.z * Math.sin(yaw);
    const t = Math.tan((fov * Math.PI) / 360);
    return { x: right / (depth * t * this.aspect), y: up / (depth * t), depth };
  }
  seen(): boolean { const s = this.onScreen(); return s.depth > 0.3 && Math.abs(s.x) < 1 && Math.abs(s.y) < 1; }
}

describe('auto-follow', () => {
  it('swings behind a player who runs off at an angle, without overshooting', () => {
    const rig = new Rig();
    rig.tick({ x: 0, y: 0, z: 0 });
    let before = Math.PI / 3;
    for (let i = 0; i < 150; i++) {
      rig.tick({ x: Math.sin(Math.PI / 3) * 32, y: 0, z: Math.cos(Math.PI / 3) * 32 });
      const off = wrapAngle(Math.PI / 3 - rig.camera.yaw);
      expect(off).toBeGreaterThanOrEqual(-1e-9);
      expect(off).toBeLessThanOrEqual(before + 1e-9);
      before = off;
    }
    expect(before).toBeLessThan(0.05);
  });

  it('does not turn at all for running straight ahead or at the camera', () => {
    for (const y of [1, -1]) {
      const rig = new Rig();
      rig.run({ x: 0, y }, 300);
      expect(Math.abs(rig.camera.yaw)).toBeLessThan(1e-6);
    }
  });

  it('turns slowly for running sideways, and never faster than its limit for anything', () => {
    for (let a = 0; a < 16; a++) {
      const rig = new Rig();
      const stick = { x: Math.sin((a / 8) * Math.PI), y: Math.cos((a / 8) * Math.PI) };
      let last = rig.camera.yaw, total = 0;
      for (let i = 0; i < 300; i++) {
        rig.run(stick, 1);
        const step = Math.abs(wrapAngle(rig.camera.yaw - last));
        expect(step).toBeLessThanOrEqual(CAMERA.autoRate * TICK + 1e-9);
        total += step;
        last = rig.camera.yaw;
      }
      if (Math.abs(stick.x) > 0.99) expect(total / (300 * TICK), 'radians a second').toBeLessThan(0.35);
      if (stick.y < -0.9) expect(total).toBeLessThan(0.1);
    }
  });

  it('keeps off while the player has just steered the camera', () => {
    const rig = new Rig();
    rig.run({ x: 0.7, y: 0.7 }, 5);
    rig.camera.turn(0.3, 0);
    const { yaw } = rig.camera;
    rig.run({ x: 0.7, y: 0.7 }, 44); // under 1.5 s
    expect(rig.camera.yaw).toBeCloseTo(yaw, 9);
    rig.run({ x: 0.7, y: 0.7 }, 60);
    expect(rig.camera.yaw).not.toBeCloseTo(yaw, 2);
  });

  it('holds still during a BLJ and while jump is being mashed', () => {
    const rig = new Rig();
    rig.tick({ x: 0, y: 0, z: 0 });
    let v = -20.5;
    for (let i = 0; i < 90; i++) { rig.tick({ x: -v * 0.7, y: 4, z: -v * 0.7 }, v); v *= 1.05; }
    expect(rig.camera.yaw).toBe(0);
    const masher = new Rig();
    masher.camera.mashing = true;
    masher.run({ x: 0.7, y: 0.7 }, 90);
    expect(masher.camera.yaw).toBe(0);
  });
});

describe('keeping the player in the picture', () => {
  it('loses them for less than half a second at any speed, in any direction', () => {
    for (const speed of [100, 500, 2000, 12000, 400000]) {
      for (let a = 0; a < 8; a++) {
        const rig = new Rig();
        rig.run({ x: 0, y: 1 }, 30);
        const dir = { x: Math.sin((a * Math.PI) / 4), z: Math.cos((a * Math.PI) / 4) };
        let gone = 0, worst = 0;
        for (let i = 0; i < 90; i++) {
          rig.tick({ x: dir.x * speed, y: i < 45 ? speed / 8 : -75, z: dir.z * speed }, a % 2 ? speed : -speed);
          gone = rig.seen() ? 0 : gone + 1;
          worst = Math.max(worst, gone);
        }
        expect(worst * TICK, `speed ${speed}, direction ${a}`).toBeLessThanOrEqual(0.5);
        expect(rig.seen()).toBe(true);
      }
    }
  });

  it('moves with the world when the player crosses into another universe', () => {
    // The same run twice: once across the seam, once in open country. The camera must do the same thing relative to the player.
    const offsets = [PU / 2 - 3000, 0].map(x => {
      const rig = new Rig(() => null, { x, y: 0, z: 4000 });
      const out: number[] = [];
      for (let i = 0; i < 60; i++) {
        rig.tick({ x: 300, y: 0, z: 40 });
        const p = rig.frame(1, 0).playerPos;
        out.push(rig.pose.x - p.x, rig.pose.y - p.y, rig.pose.z - p.z);
      }
      return out;
    });
    offsets[0]!.forEach((v, i) => expect(v).toBeCloseTo(offsets[1]![i]!, 6));
    expect(Math.max(...offsets[0]!.map(Math.abs))).toBeLessThan(40);
  });

  it('ignores a small hop and follows a big jump', () => {
    const hop = (v0: number) => {
      const rig = new Rig();
      for (let i = 0; i < 20; i++) rig.tick({ x: 0, y: 0, z: 32 });
      const y0 = rig.pose.y;
      let most = 0;
      rig.player.grounded = false;
      for (let v = v0; v > -v0; v -= 4) { rig.tick({ x: 0, y: v, z: 32 }); most = Math.max(most, rig.pose.y - y0); expect(rig.seen()).toBe(true); }
      return most;
    };
    expect(hop(40)).toBeLessThan(0.75); // 2.2 m up
    expect(hop(69)).toBeGreaterThan(1.8); // 6.3 m up
  });

  it('jumps after a teleport instead of flying across the map', () => {
    const rig = new Rig();
    rig.run({ x: 0, y: 1 }, 20);
    rig.player.pos = { x: -9000, y: 4000, z: -9000 };
    rig.player.prevPos = { ...rig.player.pos };
    rig.tick({ x: 0, y: 0, z: 0 });
    expect(rig.onScreen().depth).toBeLessThan(8);
    expect(rig.seen()).toBe(true);
  });

  it('keeps the picture while paused', () => {
    const rig = new Rig();
    rig.run({ x: 0.5, y: 0.8 }, 40);
    const before = { ...rig.pose };
    for (let i = 0; i < 60; i++) expect(rig.camera.update(rig.frame(1, 1 / 60, true), rig.aspect)).toEqual(before);
  });
});

describe('walls', () => {
  /** A wall across the way, `back` units behind the player (at smaller z), as tall as it needs to be. */
  const wallBehind = (z: number, height: number): Ray => (from, to) => {
    if (to.z >= z || from.z <= z) return null;
    const t = (from.z - z) / (from.z - to.z);
    if (from.y + (to.y - from.y) * t > height) return null;
    return t * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  };

  /** Walls all round, this far away. */
  const pit = (x: number, z: number, r: number): Ray => (from, to) => {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, fx = from.x - x, fz = from.z - z, a = dx * dx + dz * dz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r;
    if (a === 0 || c > 0) return null;
    const t = (-b + Math.sqrt(b * b - a * c)) / a;
    return t > 1 ? null : t * Math.hypot(dx, dy, dz);
  };

  it('comes closer in a pit, smoothly, and stays put', () => {
    const start = { x: 5000, y: 0, z: 5000 };
    const rig = new Rig(pit(5000, 5000, 200), start);
    const depths: number[] = [];
    for (let i = 0; i < 90; i++) { rig.tick({ x: 0, y: 0, z: 0 }); depths.push(rig.pose.z); }
    for (let i = 1; i < depths.length; i++) expect(depths[i]! - depths[i - 1]!, 'only ever inwards').toBeGreaterThan(-0.05);
    expect(rig.pose.z).toBeGreaterThan(48);
    const settled = depths.slice(-30);
    expect(Math.max(...settled) - Math.min(...settled)).toBeLessThan(0.02);
  });

  it('steps aside for somebody who stands with his back to a high one, and the controls go with the picture', () => {
    const rig = new Rig(wallBehind(4900, 1e9)), pitches: number[] = [];
    for (let i = 0; i < 90; i++) { rig.tick({ x: 0, y: 0, z: 0 }); pitches.push(rig.pose.pitch); }
    expect(rig.pose.pitch, 'not on to his hat').toBeLessThan(0.6);
    expect(rig.onScreen().depth).toBeGreaterThan(3.2);
    expect(rig.camera.yaw).toBeCloseTo(rig.pose.yaw, 6);
    expect(Math.abs(wrapAngle(rig.pose.yaw))).toBeGreaterThan(0.6);
    const { yaw } = rig.pose;
    for (let i = 0; i < 60; i++) rig.tick({ x: 0, y: 0, z: 0 });
    expect(rig.pose.yaw, 'and is content').toBeCloseTo(yaw, 6);
  });

  it('while a key is held that key keeps its meaning; the next one goes by the picture', () => {
    // Pushing at something in front of him, with the wall behind the camera: he gets nowhere.
    const rig = new Rig(wallBehind(4900, 1e9)), push = (x: number, z: number, n: number) => { for (let i = 0; i < n; i++) { Object.assign(rig.player, { moveX: x, moveZ: z }); rig.tick({ x: 0, y: 0, z: 0 }); } };
    push(0, 1, 90);
    expect(rig.camera.yaw).toBe(0);
    expect(Math.abs(wrapAngle(rig.pose.yaw)), 'the picture has turned').toBeGreaterThan(0.6);
    push(1, 0, 1);
    expect(rig.camera.yaw).toBeCloseTo(rig.pose.yaw, 6);
  });

  it('does not argue with a hand that is on the mouse', () => {
    const rig = new Rig(wallBehind(4900, 1e9));
    for (let i = 0; i < 90; i++) { rig.camera.turn(1e-6, 0); rig.tick({ x: 0, y: 0, z: 0 }); }
    expect(rig.camera.yaw).toBeLessThan(0.001);
  });

  it('looks over a low one', () => {
    const rig = new Rig(wallBehind(4700, 260), { x: 5000, y: 0, z: 5000 });
    for (let i = 0; i < 120; i++) rig.tick({ x: 0, y: 0, z: 0 });
    expect(rig.onScreen().depth).toBeGreaterThan(5);
    expect(rig.pose.y).toBeGreaterThan(2.6);
  });
});

/** A wall without an end at this z. Only from its front: from larger z. */
const wallAt = (wall: number): Ray => (from, to) => (from.z > wall && to.z < wall ? ((from.z - wall) / (from.z - to.z)) * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) : null);

describe('pressed against a wall, backwards, at silly speed', () => {
  // His back to a wall at smaller z, facing away from it. The camera starts out behind him.
  const press = (speed: number, ticks: number) => {
    const rig = new Rig(wallAt(4940));
    for (let i = 0; i < ticks; i++) rig.tick({ x: 0, y: 0, z: -speed }, -speed, true);
    return rig;
  };

  it('looks him in the face from close by, and closer the faster he is', () => {
    const depths = [200, 1500, 13000].map(speed => {
      const rig = press(speed, 45);
      const { x, z } = rig.frame(1, 0).playerPos;
      expect(rig.pose.z, 'in front of him').toBeGreaterThan(z + 0.5);
      expect(Math.cos(rig.pose.yaw), 'looking back at him').toBeLessThan(-0.5);
      expect(Math.abs(rig.pose.x - x)).toBeLessThan(2.5);
      expect(rig.seen()).toBe(true);
      return rig.onScreen().depth;
    });
    expect(depths[0]).toBeLessThan(3.2);
    expect(depths[1]).toBeLessThan(depths[0]!);
    expect(depths[2]).toBeLessThan(1.8);
  });

  it('does not turn what the controls are relative to, and lets the player turn it', () => {
    const rig = press(5000, 45);
    expect(rig.camera.yaw).toBe(0);
    const { yaw } = rig.pose;
    rig.camera.turn(0.5, 0);
    rig.tick({ x: 0, y: 0, z: -5000 }, -5000, true);
    expect(rig.camera.yaw).toBeCloseTo(0.5, 9);
    expect(wrapAngle(rig.pose.yaw - yaw)).toBeCloseTo(0.5, 1);
  });

  it('gets there and back without a jump, and is behind him again soon after he is off', () => {
    const rig = new Rig(wallAt(4940)), yaws: number[] = [];
    for (let i = 0; i < 45; i++) { rig.tick({ x: 0, y: 0, z: -5000 }, -5000, true); yaws.push(rig.pose.yaw); }
    for (let i = 0; i < 20; i++) { rig.tick({ x: 0, y: 0, z: 300 }, 300); yaws.push(rig.pose.yaw); }
    for (let i = 1; i < yaws.length; i++) expect(Math.abs(wrapAngle(yaws[i]! - yaws[i - 1]!)), `tick ${i}`).toBeLessThan(0.55);
    expect(Math.abs(rig.pose.yaw)).toBeLessThan(1e-6);
    expect(rig.camera.yaw).toBe(0);
  });

  it('shakes harder the faster he is, and not at all with weirdness at zero', () => {
    const wobble = (speed: number, weirdness: number) => {
      const rig = press(speed, 45);
      let sum = 0;
      rig.camera.weirdness = weirdness;
      rig.tick({ x: 0, y: 0, z: -speed }, -speed, true);
      for (let i = 0; i < 30; i++) { const last = rig.pose; rig.tick({ x: 0, y: 0, z: -speed }, -speed, true); sum += Math.abs(rig.pose.y - last.y) + Math.abs(rig.pose.roll - last.roll); }
      return sum;
    };
    expect(wobble(1000, 1)).toBeGreaterThan(wobble(200, 1));
    expect(wobble(13000, 1)).toBeGreaterThan(2 * wobble(1000, 1));
    expect(wobble(13000, 0)).toBeLessThan(0.02);
  });
});

it('goes by how far he gets, not by how fast he believes he is', () => {
  const rig = new Rig();
  for (let i = 0; i < 60; i++) rig.tick({ x: 0, y: 0, z: 9000 }, 9000, true);
  expect(rig.pose.fov).toBeCloseTo(CAMERA.fov, 1);
  expect(rig.onScreen().depth).toBeLessThan(CAMERA.distance + 0.5);
});

it('looks past him at whoever screams in his face', () => {
  const rig = new Rig();
  Object.assign(rig.player, { action: 'grabbed', holderId: 7 });
  const at = { x: rig.player.pos.x + 90, y: 0, z: rig.player.pos.z };
  (rig.sim.entities as EntityView[]).push({ id: 7, kind: 'npc', variant: 'screamer', pos: at, prevPos: at, yaw: 0, prevYaw: 0, scale: 1, state: 'scream', stateTicks: 0, active: true, data: {} });
  for (let i = 0; i < 25; i++) rig.tick({ x: 0, y: 0, z: 0 });
  // She is at +x of him, so the camera is at -x and looks along +x.
  expect(Math.sin(rig.pose.yaw)).toBeGreaterThan(0.6);
  expect(rig.pose.x).toBeLessThan(rig.frame(1, 0).playerPos.x - 3);
  expect(rig.camera.yaw).toBe(0);
  Object.assign(rig.player, { action: 'freefall', holderId: null });
  for (let i = 0; i < 12; i++) rig.tick({ x: 0, y: 0, z: 0 });
  expect(Math.abs(rig.pose.yaw)).toBeLessThan(1e-6);
});

describe('kicking himself up between two walls', () => {
  // Walls at z = 4700 and 5300, open to both sides.
  const gap: Ray = (from, to) => {
    let best: number | null = null;
    for (const [z, way] of [[4700, -1], [5300, 1]] as const) {
      const t = (z - from.z) / (to.z - from.z);
      if ((to.z - from.z) * way > 0 && t > 0 && t < 1) best = Math.min(best ?? Infinity, t * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z));
    }
    return best;
  };
  const start = { x: 5000, y: 0, z: 4760 };
  const kick = (rig: Rig, times: number, touch = false) => {
    for (let k = 0; k < times; k++) {
      if (touch) rig.camera.turn(0.001, 0);
      const way = rig.player.pos.z < 5000 ? 1 : -1;
      Object.assign(rig.player, { action: 'wallKick', grounded: false });
      for (let i = 0; i < 15; i++) rig.tick({ x: 0, y: 14, z: 32 * way });
      Object.assign(rig.player, { action: 'wallSlide' });
      for (let i = 0; i < 3; i++) rig.tick({ x: 0, y: -4, z: 0 });
    }
  };

  it('goes to where it sees both walls from the side, and has room there', () => {
    const rig = new Rig(gap, start);
    kick(rig, 5);
    expect(Math.abs(Math.cos(rig.camera.yaw)), 'along the gap').toBeLessThan(0.1);
    expect(rig.onScreen().depth).toBeGreaterThan(4);
    expect(rig.seen()).toBe(true);
  });

  it('leaves it alone when the player has just turned it, and when there is only one wall', () => {
    const rig = new Rig(gap, start);
    kick(rig, 6, true);
    expect(Math.abs(rig.camera.yaw)).toBeLessThan(0.05);
    const alone = new Rig(() => null, start);
    kick(alone, 5);
    expect(alone.camera.yaw).toBe(0);
  });
});

it('comes round behind him when he hangs from an edge with idle hands, and only then', () => {
  for (const [moveX, moveZ, turns] of [[0, 0, true], [0, -1, false]] as const) {
    const rig = new Rig();
    Object.assign(rig.player, { action: 'ledgeHang', grounded: false, yaw: 2.5, moveX, moveZ });
    for (let i = 0; i < 60; i++) rig.tick({ x: 0, y: 0, z: 0 }, 0);
    expect(rig.camera.yaw).toBeCloseTo(turns ? 2.5 : 0, 3);
  }
});

it('climbs a high wall at his back instead of crawling into his neck, and looks into the room from there', () => {
  const rig = new Rig(wallAt(4940));
  for (let i = 0; i < 90; i++) rig.tick({ x: 0, y: 0, z: 0 });
  expect(rig.pose.z * 100).toBeGreaterThan(4940);
  expect(rig.pose.y).toBeGreaterThan(2.8);
  expect(rig.pose.pitch, 'not straight down').toBeLessThan(1.15);
  expect(rig.seen()).toBe(true);
});

it('stays in while he runs past one thing after another', () => {
  // Boards 1.2 m wide and 1.2 m apart, a metre behind his path.
  const fence: Ray = (from, to) => {
    if (from.z < 4900 || to.z > 4900) return null;
    const t = (from.z - 4900) / (from.z - to.z), x = from.x + (to.x - from.x) * t;
    return x % 240 < 120 ? t * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) : null;
  };
  const rig = new Rig(fence), depths: number[] = [];
  for (let i = 0; i < 90; i++) {
    // A hand on the mouse, so that the camera does not come round.
    rig.camera.turn(i % 2 ? 1e-9 : -1e-9, 0);
    rig.tick({ x: 32, y: 0, z: 0 });
    if (i > 45) depths.push(rig.onScreen().depth);
  }
  expect(Math.max(...depths) - Math.min(...depths)).toBeLessThan(1.6);
});

it('gets under a low roof instead of into it', () => {
  const roof = 185;
  const rig = new Rig((from, to) => (from.y < roof && to.y > roof ? ((roof - from.y) / (to.y - from.y)) * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) : null));
  rig.run({ x: 0, y: 1 }, 90);
  expect(rig.pose.y * 100).toBeLessThan(roof);
  expect(rig.onScreen().depth).toBeGreaterThan(2.5);
  expect(rig.seen()).toBe(true);
});

describe('bad camera work', () => {
  const bonk: SimEvent = { type: 'bonk', speed: 400, pos: { x: 0, y: 0, z: 0 } };
  const run = (weirdness: number) => {
    const rig = new Rig();
    rig.camera.weirdness = weirdness;
    rig.run({ x: 0, y: 1 }, 10);
    const yaw = rig.camera.yaw;
    rig.camera.onEvents([bonk, { type: 'pound', impact: 200 }]);
    const depths: number[] = [];
    for (let i = 0; i < 40; i++) { rig.tick({ x: 0, y: 0, z: 0 }); depths.push(rig.onScreen().depth); expect(rig.camera.yaw).toBe(yaw); }
    return { rig, depths };
  };

  it('zooms into his face for less than half a second, without turning the controls', () => {
    const { rig, depths } = run(1);
    const close = depths.filter(d => d < 1.6).length * TICK;
    expect(close).toBeGreaterThan(0.2);
    expect(close).toBeLessThan(0.45);
    // Not again straight away.
    rig.camera.onEvents([bonk]);
    rig.tick({ x: 0, y: 0, z: 0 });
    expect(rig.onScreen().depth).toBeGreaterThan(4);
  });

  it('waits until he has bounced off the wall he is staring at', () => {
    // A wall 40 cm in front of his nose, facing him.
    const start = { x: 5000, y: 0, z: 5000 }, wall = 5040;
    const rig = new Rig((from, to) => (from.z < wall && to.z > wall ? ((wall - from.z) / (to.z - from.z)) * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) : null), start);
    rig.camera.onEvents([bonk]);
    const depths: number[] = [];
    for (let i = 0; i < 24; i++) { rig.tick({ x: 0, y: 0, z: -16 }, -16); depths.push(rig.onScreen().depth); if (rig.onScreen().depth < 1.6) expect(rig.pose.z * 100).toBeLessThan(wall); }
    expect(depths[1]).toBeGreaterThan(4);
    expect(depths.filter(d => d < 1.6).length).toBeGreaterThan(5);
  });

  it('is a sober camera with weirdness at zero', () => {
    const { depths, rig } = run(0);
    expect(Math.min(...depths)).toBeGreaterThan(5);
    rig.player.chaos = 50;
    rig.run({ x: 0, y: 1 }, 100);
    expect(Math.abs(rig.pose.roll)).toBeLessThan(1e-9);
  });
});

it('never gives a number that is not one, whatever the player does', () => {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const actions: Action[] = ['walk', 'longJump', 'swim', 'surf', 'wallKick', 'ragdoll', 'tpose', 'freefall'];
  const rig = new Rig((from, to) => (random() < 0.3 ? random() * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) : null));
  let speed = 10;
  for (let i = 0; i < 4000; i++) {
    speed = Math.min(1 << 20, Math.max(1, speed * (0.7 + random() * 0.7)));
    const a = random() * 7;
    Object.assign(rig.player, { action: actions[Math.floor(random() * actions.length)], grounded: random() < 0.5, inWater: random() < 0.2, chaos: random() * 40, floorY: random() < 0.1 ? -Infinity : rig.player.pos.y - 100 });
    if (random() < 0.2) rig.camera.turn((random() - 0.5) * 9, (random() - 0.5) * 9);
    if (random() < 0.05) rig.camera.onEvents([{ type: 'npc', id: 1, variant: 'screamer', what: 'scream' }, { type: 'pound', impact: 9999 }]);
    rig.tick({ x: Math.sin(a) * speed, y: (random() - 0.5) * 200, z: Math.cos(a) * speed }, random() < 0.5 ? speed : -speed);
    expect(rig.camera.pitch).toBeLessThanOrEqual(CAMERA.maxPitch);
  }
});
