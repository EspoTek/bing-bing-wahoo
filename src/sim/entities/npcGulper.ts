/**
 * A cannon with a digestion. Whoever comes near is inhaled, swallowed, chewed for slightly too long and spat out along the way the gulper
 * was put in the level, 34 degrees up. Walked in and waited: always the same arc. Fast in (dive, blj, surf): npcStorage has the speed meanwhile, and all of it
 * is paid out on top. Struggling makes it more, much more, and makes it last longer: twenty kicks are enough to leave the universe by, out of a gulper
 * that looks at the edge of it. This is how people find out that there are others.
 */
import { SWALLOW_TICKS } from '../../contracts.ts';
import { approach, clamp, DEG, turnTo, yawOf } from '../../math.ts';
import { RUN } from '../tuning.ts';
import { playerPassed, type EntityCtx, type ToPlayer } from './common.ts';
import { Npc, type Blow, type NpcSpawn } from './npc.ts';

const NOTICE = 1000, INHALE = 420, GIVE_UP = 560;
/** The longest breath, and the ticks before the next one. */
const BREATH = 170, PANT = 80;
const CHEW = 46, CHEW_MOST = 104, STILL = 13, SPIT = 12, SATED = 60;
const SPIT_POWER = 131, SPIT_PITCH = 34.5 * DEG;
/** With more than this the gulper goes the other way. */
const RECOIL = 420;

/** What a kick from inside is worth: this times the number of kicks so far. */
const KICK = 15;
/** More than this does not fit into anybody. Out it comes at once, which is just enough to get over the edge of the world. */
const STOMACH = 14000;
/** Out of the mouth nothing goes up faster than this, or it would be gone for minutes: the more there is in somebody, the flatter they fly. */
const RISE = 110;

export class Gulper extends Npc {
  private chews = 0;
  private kicks = 0;
  /** Where the stick was held a tick ago, as seen on the screen. */
  private stick: number | null = null;
  private bite = 0;
  private pant = 0;
  private from = { x: 0, y: 0, z: 0 };
  constructor(id: number, spawn: NpcSpawn) {
    super(id, spawn, 'idle');
    this.data.open = 0.15; this.data.fill = 0; this.data.aim = spawn.yaw;
  }

  /** What comes from the front goes in at the front. */
  protected override struck({ kind }: Blow, ctx: EntityCtx): boolean {
    return kind === 'punch' || !this.hungry || !this.faces(ctx);
  }
  private get hungry(): boolean { return this.state === 'idle' || this.state === 'notice' || this.state === 'inhale'; }
  /** Did the player come from the front? Where they were a tick ago says so; they may be out at the back by now. */
  private faces(ctx: EntityCtx): boolean {
    const { dx, dz, flat } = ctx.toPlayer(this.pos), { pos, prevPos } = ctx.player, x = dx - pos.x + prevPos.x, z = dz - pos.z + prevPos.z;
    return flat < 60 || Math.abs(turnTo(this.yaw, yawOf(x, z))) < 110 * DEG;
  }
  protected override arrive(ctx: EntityCtx): void { this.data.fill = 0; this.data.open = 0.15; super.arrive(ctx); }

  protected act(ctx: EntityCtx): void {
    const to = ctx.toPlayer(this.pos), wild = ctx.unhinged ? 2 : 1, { data, scale } = this;
    if (this.hungry && this.mouthful(ctx, to)) return;
    const near = to.flat < NOTICE * wild && Math.abs(to.dy) < 500 && ctx.player.holderId === null;
    this.gaze(near || this.state === 'chew' ? to : null);
    switch (this.state) {
      case 'idle':
        data.open = 0.15 + 0.06 * Math.sin(ctx.tick * 0.09);
        this.turn(this.spawn.yaw, 0.03);
        if (near) { this.setState('notice'); this.say('notice', ctx); }
        return;
      case 'notice':
        this.turn(yawOf(to.dx, to.dz), 0.09);
        data.open = approach(data.open!, near ? 0.2 + 0.3 * (1 - to.flat / (NOTICE * wild)) : 0.15, 0.03);
        if (!near) this.setState('idle');
        else if (this.pant > 0) this.pant--;
        else if (this.stateTicks > 14 && to.flat < INHALE * scale * wild && Math.abs(to.dy) < 260 * scale && this.reaches(to, ctx)) this.setState('inhale');
        return;
      case 'inhale': {
        this.turn(yawOf(to.dx, to.dz), 0.16);
        data.open = approach(data.open!, 1, 0.09);
        if (!near || to.flat > GIVE_UP * scale * wild || Math.abs(to.dy) > 320 * scale) { this.setState('notice'); return; }
        if (this.stateTicks > BREATH || (this.stateTicks % 12 === 0 && !this.reaches(to, ctx))) { this.pant = PANT; this.setState('notice'); return; }
        // Stronger and stronger, but somebody who runs gets away.
        const pull = Math.min(to.flat, (4 + 18 * clamp((this.stateTicks - 6) / 40, 0, 1)) * wild);
        if (to.flat > 1) ctx.shovePlayer((-to.dx / to.flat) * pull, (-to.dz / to.flat) * pull);
        return;
      }
      case 'sated':
        data.open = approach(data.open!, 0.3, 0.02);
        this.settle();
        if (this.stateTicks >= SATED) this.setState('idle');
        return;
      case 'spit':
        data.open = this.stateTicks < 5 ? 1 : approach(data.open!, 0.25, 0.12);
        data.fill = approach(data.fill!, 0, 0.2);
        if (this.stateTicks >= SPIT) this.setState('sated');
        return;
    }
    // Everything below has somebody in it.
    if (ctx.player.holderId !== this.id) { data.fill = 0; this.setState('idle'); return; } // they respawned out of it
    if (this.state === 'swallow') this.swallow(ctx); else this.chew(ctx);
  }

  /** No use sucking at a wall. */
  private reaches(to: ToPlayer, ctx: EntityCtx): boolean {
    const { x, y, z } = this.pos;
    return !ctx.world.ray(x, y + 90, z, x + to.dx, y + to.dy + 90, z + to.dz, { walls: true });
  }
  /** Is the player in the mouth, however fast they came? */
  private mouthful(ctx: EntityCtx, to: ToPlayer): boolean {
    const { scale, pos } = this, reach = (this.state === 'inhale' ? 105 : 80) * scale;
    if (!playerPassed(ctx.player, { x: pos.x, y: pos.y + 80 * scale, z: pos.z }, reach) || !this.faces(ctx)) return false;
    // Somebody who only walked in has nothing to store: they get the arc and no more.
    if (!ctx.holdPlayer(this.id, 'swallowed', ctx.player.speed > RUN * 1.1 ? ctx.player.speed : 0)) return false;
    this.from = { x: pos.x + to.dx, y: pos.y + to.dy, z: pos.z + to.dz };
    this.chews = CHEW;
    this.kicks = 0;
    this.stick = this.held(ctx);
    this.bite = 0;
    this.setState('swallow');
    this.say('swallow', ctx);
    this.swallow(ctx);
    return true;
  }
  private held({ player }: EntityCtx): number | null { return player.stick > 0.5 ? player.stickYaw - player.input.camYaw : null; }
  /** Any button will do, and so does wrenching the stick about: how many of those there were this tick. */
  private struggle(ctx: EntityCtx): number {
    const { jumpPressed, crouchPressed, attackPressed } = ctx.player.input, was = this.stick, stick = this.stick = this.held(ctx);
    return Number(jumpPressed) + Number(crouchPressed) + Number(attackPressed) + Number(stick !== null && (was === null || Math.abs(turnTo(was, stick)) > 1));
  }
  private swallow(ctx: EntityCtx): void {
    const { pos, from, scale } = this, k = Math.min(1, this.stateTicks / (SWALLOW_TICKS - 2));
    this.data.open = this.stateTicks < 3 ? 1 : 0;
    ctx.moveHeldPlayer(this.id, { x: from.x + (pos.x - from.x) * k, y: from.y + (pos.y + 30 * scale - from.y) * k, z: from.z + (pos.z - from.z) * k });
    if (this.stateTicks >= SWALLOW_TICKS) this.setState('chew');
  }

  private chew(ctx: EntityCtx): void {
    const { data, pos, scale } = this, { player } = ctx;
    for (let n = this.struggle(ctx); n > 0; n--) { player.hold!.speed += KICK * ++this.kicks; this.chews = Math.min(CHEW_MOST, this.chews + 3); }
    data.fill = 1 - Math.exp(-player.hold!.speed / 300);
    this.turn(data.aim!, 0.14);
    ctx.moveHeldPlayer(this.id, { x: pos.x, y: pos.y + 30 * scale, z: pos.z });
    const left = player.hold!.speed > STOMACH ? 0 : this.chews - this.stateTicks;
    // Chewing gets faster. Then it stops. Then nothing happens for a moment.
    if (left > STILL) {
      this.bite += 0.09 + 0.05 * (this.stateTicks / CHEW) + 0.08 * data.fill;
      if (this.bite >= 1 || this.stateTicks === 1) { this.bite = 0; this.say('chew', ctx); }
      data.open = Math.max(0, Math.sin(this.bite * Math.PI)) * 0.25;
    } else data.open = 0;
    if (left <= 0) this.spit(ctx);
  }

  private spit(ctx: EntityCtx): void {
    const { data, pos, scale } = this, { world } = ctx, x = Math.sin(data.aim!), z = Math.cos(data.aim!);
    this.yaw = data.aim!;
    // Out of the lips, or as far as the nearest wall allows.
    const wall = world.ray(pos.x, pos.y + 90, pos.z, pos.x + x * 190, pos.y + 90, pos.z + z * 190, { walls: true, frontOnly: true });
    const out = Math.min(110 * scale, wall ? Math.max(0, wall.distance - 55) : Infinity);
    ctx.moveHeldPlayer(this.id, { x: pos.x + x * out, y: pos.y + 45 * scale, z: pos.z + z * out });
    const power = SPIT_POWER * (ctx.unhinged ? 2 : 1), total = power + ctx.player.hold!.speed, up = Math.min(Math.sin(SPIT_PITCH), RISE / total), flat = Math.sqrt(1 - up * up);
    this.release({ x: x * flat, y: up, z: z * flat }, power, ctx);
    this.say('spit', ctx);
    this.setState('spit');
    data.open = 1;
    if (total > RECOIL) this.fling(total * 0.25, data.aim! + Math.PI, ctx); // for every action...
    else { pos.x -= x * total * 0.3; pos.z -= z * total * 0.3; }
  }
  /** Slides back to where they belong. */
  private settle(): void {
    const { pos, spawn } = this;
    pos.x += (spawn.pos.x - pos.x) * 0.1; pos.z += (spawn.pos.z - pos.z) * 0.1; pos.y = spawn.pos.y;
  }
}
