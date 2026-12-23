/**
 * Does backwards long jumps up a staircase for ever, with the numbers of the player's own: 1.5 times faster with every jump, 1.4% lost per tick in the
 * air, 30 up, gravity 2.5, and never two presses of jump within 3 ticks (between landing and the next press they slide up the steps on their feet). Then the
 * crouch is let go of on the last step, the jump grows with the speed, and that was that. Falls out of the sky at the foot of the stairs, gets up, and has
 * another go.
 */
import type { Vec3 } from '../../contracts.ts';
import { yawOf } from '../../math.ts';
import { REACH } from '../steps.ts';
import { BLJ_DRAG, GRAVITY, JUMP_UP, LONG_GAIN, LONG_GRAVITY, LONG_UP, speedToHeight, TERMINAL } from '../tuning.ts';
import type { EntityCtx } from './common.ts';
import { Npc, type NpcSpawn } from './npc.ts';

/** Ticks spent crouching before the first jump: this is the half of the lesson that people miss. */
const READY = 18;
/** Speed before the first jump. A mashing player gets there with a backflip and one more jump on the spot; nobody would watch that twice a minute. */
const FIRST = 27;
/** Fingers: ticks between two presses, at least. */
const PRESS = 3;
const WALK = 13, FLIGHT = 115, SKY = 2400, REST = 6, GET_UP = 46;
const FAST = 60;

export class Looper extends Npc {
  /** Along the ground, up the stairs. */
  private readonly up: { x: number; z: number };
  private readonly length: number;
  /** The jump being done: where it goes, tick by tick, worked out when it began. */
  private hop: Vec3[] = [];
  private hopAt = 0;
  private wait = 0;
  private vx = 0; private vy = 0; private vz = 0;
  private knocked = 0;
  /** Where the fall out of the sky ends. */
  private floor = 0;
  constructor(id: number, spawn: NpcSpawn) {
    super(id, spawn, 'walk');
    const [foot, top] = this.path(2) as [Vec3, Vec3], x = top.x - foot.x, z = top.z - foot.z;
    this.length = Math.hypot(x, z);
    this.up = { x: x / this.length, z: z / this.length };
    this.data.speed = 0; this.data.hop = 0;
  }
  /** Yaw with the back to the stairs. */
  private get away(): number { return yawOf(-this.up.x, -this.up.z); }
  protected override get home(): { pos: Vec3; yaw: number } { return { pos: this.spawn.pos, yaw: this.away + Math.PI }; }

  protected act(ctx: EntityCtx): void {
    const { data, pos, spawn } = this, to = ctx.toPlayer(pos);
    this.gaze(this.state === 'walk' && to.flat < 900 ? to : null);
    this.runOver(ctx);
    switch (this.state) {
      case 'walk': {
        const dx = spawn.pos.x - pos.x, dz = spawn.pos.z - pos.z, left = Math.hypot(dx, dz);
        data.speed = 0; data.hop = 0;
        if (left > WALK) { pos.x += (dx / left) * WALK; pos.z += (dz / left) * WALK; this.stand(ctx); this.turn(yawOf(dx, dz), 0.3); return; }
        pos.x = spawn.pos.x; pos.z = spawn.pos.z;
        this.stand(ctx);
        this.turn(this.away, 0.25);
        if (Math.abs(this.yaw - this.away) > 0.01) return;
        this.setState('blj');
        return;
      }
      case 'blj': this.blj(ctx); return;
      case 'launch': this.launch(ctx); return;
      case 'fall':
        if (pos.y === this.floor) { if (--this.wait <= 0) this.setState('getUp'); return; }
        this.vy = Math.max(-TERMINAL, this.vy - 3);
        pos.y = Math.max(this.floor, pos.y + this.vy);
        if (pos.y > this.floor) return;
        if (this.vy < -30) { this.vy = 20; pos.y += 1; this.say('hurt', ctx); } else this.wait = REST;
        return;
      case 'getUp':
        if (this.stateTicks >= GET_UP) this.setState('walk');
    }
  }

  private blj(ctx: EntityCtx): void {
    const { data, pos } = this;
    if (this.stateTicks < READY) return;
    if (this.hopAt >= this.hop.length) {
      const speed = data.speed = Math.max(FIRST, data.speed!) * LONG_GAIN * (ctx.unhinged ? 1.4 : 1);
      this.hop = this.plan(speed, ctx);
      this.hopAt = 0;
      const end = this.hop[this.hop.length - 1]!, foot = this.path(2)[0]!;
      if ((end.x - foot.x) * this.up.x + (end.z - foot.z) * this.up.z > this.length + 40) {
        // The stairs are over. Let go of crouch: jumps grow with speed.
        this.vx = this.up.x * speed; this.vz = this.up.z * speed; this.vy = JUMP_UP + speedToHeight(speed);
        data.hop = 0;
        this.hop = []; this.hopAt = 0;
        this.say('launch', ctx);
        this.setState('launch');
        this.launch(ctx);
        return;
      }
      this.say('talk', ctx);
    }
    Object.assign(pos, this.hop[this.hopAt++]!);
    data.speed! *= BLJ_DRAG;
    data.hop = this.hopAt / this.hop.length;
  }

  /**
   * One backwards long jump from here, as the player's body would do it: four quarter steps a tick, down on the first floor within reach, and then along
   * the steps until jump can be pressed again.
   */
  private plan(speed: number, ctx: EntityCtx): Vec3[] {
    const { up } = this, out: Vec3[] = [], until = PRESS + ctx.rng.int(0, 1);
    let { x, y, z } = this.pos, vy = LONG_UP, landed = false;
    while (out.length < 60 && !(landed && out.length >= until)) {
      speed *= BLJ_DRAG;
      for (let q = 0; q < 4; q++) {
        const y0 = y;
        x += (up.x * speed) / 4; z += (up.z * speed) / 4;
        if (!landed) y += vy / 4;
        const floor = ctx.world.floorBelow(x, Math.max(y0, y) + REACH, z);
        if (!floor || (!landed && y > floor.y)) continue;
        if (y > floor.y + REACH) { out.push({ x, y, z }); return out; } // out of stairs
        y = floor.y;
        landed = true;
      }
      out.push({ x, y, z });
      vy -= LONG_GRAVITY;
    }
    return out;
  }

  private launch(ctx: EntityCtx): void {
    const { pos, data } = this, { world } = ctx;
    data.speed = Math.hypot(this.vx, this.vz);
    const wall = world.ray(pos.x, pos.y + 80, pos.z, pos.x + this.vx, pos.y + 80 + this.vy, pos.z + this.vz, { walls: true, frontOnly: true });
    if (wall && data.speed > 1) {
      const l = Math.hypot(wall.nx, wall.nz);
      pos.x = wall.x + (wall.nx / l) * 30; pos.z = wall.z + (wall.nz / l) * 30; pos.y = wall.y - 80;
      this.vx *= -0.2; this.vz *= -0.2; this.vy = Math.min(this.vy, 10);
      this.say('hurt', ctx);
    } else {
      const y0 = pos.y;
      pos.x += this.vx; pos.y += this.vy; pos.z += this.vz;
      this.vy = Math.max(-TERMINAL, this.vy - GRAVITY);
      const floor = world.floorBelow(pos.x, Math.max(y0, pos.y) + 60, pos.z);
      if (floor && pos.y <= floor.y) {
        pos.y = floor.y;
        if (this.vy <= 0) { this.vy *= -0.5; this.vx *= 0.8; this.vz *= 0.8; }
      }
    }
    if (this.stateTicks < FLIGHT) return;
    // And back, out of the sky, like everybody.
    const x = this.spawn.pos.x - this.up.x * 170, z = this.spawn.pos.z - this.up.z * 170;
    const foot = world.floorBelow(x, this.spawn.pos.y + 200, z);
    if (!foot) throw new Error(`looper ${this.id}: no floor at the foot of the stairs (${x}, ${z})`);
    this.floor = foot.y;
    this.jumpTo({ x, y: this.floor + SKY, z });
    this.vy = -40;
    data.speed = 0;
    this.setState('fall');
  }

  /** Do not stand on the stairs. Off to the side they go: what lies beyond the top may be a moat. */
  private runOver(ctx: EntityCtx): void {
    const { player } = ctx, to = ctx.toPlayer(this.pos), speed = this.data.speed!;
    if (this.knocked > 0) this.knocked--;
    if ((this.state !== 'blj' && this.state !== 'launch') || speed < FAST || this.knocked > 0 || to.flat > 90 * this.scale + speed * 0.5 || Math.abs(to.dy) > 150 || player.speed > FAST || player.holderId !== null) return;
    this.knocked = 60;
    const side = to.dx * this.up.z - to.dz * this.up.x >= 0 ? 1 : -1, v = Math.min(speed, 110);
    this.knock({ x: (this.up.z * side * 0.9 + this.up.x * 0.4) * v, y: 45, z: (-this.up.x * side * 0.9 + this.up.z * 0.4) * v }, ctx);
    this.say('shove', ctx);
  }
}
