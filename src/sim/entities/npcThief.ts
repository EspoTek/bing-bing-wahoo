/**
 * Points at the star, points at the player, shouts, has the star, and is off round the path with it. Faster than an honest run on the straights,
 * slower round the corners, and so pleased that they stop to laugh whenever they are ahead, for slightly too long. Anybody who gets hold of them has the
 * star back: touching will do, diving reaches further.
 */
import type { Vec3 } from '../../contracts.ts';
import { approach, yawOf } from '../../math.ts';
import { playerPassed, type EntityCtx, type ToPlayer } from './common.ts';
import { Npc, type Blow, type NpcSpawn } from './npc.ts';
import type { Star } from './star.ts';

/** Takes it after so many ticks of pointing, or at once when the player is this close to it or to them. */
const NOTICE = 1700, POINT = 60, GREED = 700, STEAL = 10;
const FAST = 42, BURST = 38, CORNER = 20, SPEED_UP = 1.7, SLOW_DOWN = 4;
/** Caught by anybody whose middle comes this close. */
const TOUCH = 85;
/**
 * Ahead by this much, and it has been a while: laugh. Until the player is TOO_CLOSE and it has been long enough; and it gets longer every time, so that
 * in the end everybody catches them.
 */
const AHEAD = 370, TOO_CLOSE = 430, LAUGH = 4, LAUGH_MORE = 1.1, LAUGH_AGAIN = 120;
/** Somebody in the way, this close: turn round, and lose a moment doing it. */
const BLOCKED = 330, TURN_AGAIN = 45;
const CAUGHT = 80;

export class Thief extends Npc {
  protected override readonly grasp = 95;
  private next = 0;
  private way: 1 | -1 = 1;
  private sinceLaugh = 0;
  private laughs = 0;
  private sinceTurn = 0;
  private hands: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(id: number, spawn: NpcSpawn) {
    super(id, spawn, 'idle');
    this.data.run = 0;
    this.path(3);
    if (spawn.starId === undefined) throw new Error(`The thief at (${spawn.pos.x}, ${spawn.pos.z}) has no star to steal`);
  }
  private star(ctx: EntityCtx): Star { return ctx.star(this.spawn.starId!); }
  private carries(ctx: EntityCtx): boolean { return this.star(ctx).data.by === this.id; }

  protected override struck(_blow: Blow, ctx: EntityCtx): boolean {
    // Falling over takes a moment, whoever is still running through it.
    if (!this.carries(ctx)) return this.state !== 'caught' || this.stateTicks > 25;
    this.caught(ctx);
    return false;
  }

  protected act(ctx: EntityCtx): void {
    const { data, pos } = this, to = ctx.toPlayer(pos), star = this.star(ctx), t = this.stateTicks;
    if (this.state !== 'flee') data.run = 0;
    if (this.carries(ctx)) {
      this.carry(ctx, star);
      if (this.state !== 'steal' && playerPassed(ctx.player, { x: pos.x, y: pos.y + 80, z: pos.z }, TOUCH * this.scale) && ctx.player.holderId === null) { this.caught(ctx); return; }
    }
    switch (this.state) {
      case 'idle':
        this.gaze(to.flat < 1800 ? to : null);
        if (ctx.unhinged) { this.run(ctx); return; }
        if (star.state === 'collected') { this.setState('sulk'); return; }
        if (star.state !== 'idle' || to.flat > NOTICE || Math.abs(to.dy) > 450 || ctx.player.holderId !== null || ctx.player.action === 'respawn') return;
        this.setState('notice');
        this.say('notice', ctx);
        return;
      case 'notice': {
        // The star. You. The star. You.
        const at = star.pos, yaw = t < 16 || (t >= 30 && t < 38) ? yawOf(at.x - pos.x, at.z - pos.z) : yawOf(to.dx, to.dz);
        this.turn(yaw, 0.5);
        this.gaze(to, 0.4);
        if (star.state !== 'idle') { this.setState('idle'); return; } // quicker than a thief
        if (to.flat > NOTICE * 1.3) { this.setState('idle'); return; }
        if (t < POINT && Math.min(to.flat, ctx.toPlayer(star.pos).flat) > GREED) return;
        star.steal(this.id);
        Object.assign(this.hands, star.pos);
        this.say('steal', ctx);
        this.setState('steal');
        return;
      }
      case 'steal':
        this.turn(yawOf(to.dx, to.dz), 0.3);
        this.gaze(to, 0.4);
        if (t >= STEAL) this.run(ctx);
        return;
      case 'flee': this.flee(ctx, to); return;
      case 'laugh':
        this.turn(yawOf(to.dx, to.dz), 0.4);
        this.gaze(to, 0.4);
        if (t % 48 === 0 && to.flat < 4000) this.say('laugh', ctx);
        if (t >= LAUGH + LAUGH_MORE * this.laughs && to.flat < TOO_CLOSE) { this.laughs++; this.run(ctx); }
        return;
      case 'caught':
        if (t >= CAUGHT) this.setState('sulk');
        return;
      case 'sulk': {
        // Will not meet your eye.
        this.gaze(null, 0.05);
        if (to.flat < 500) this.turn(yawOf(-to.dx, -to.dz), 0.04);
        if (ctx.unhinged) this.run(ctx);
      }
    }
  }

  // ------------------------------------------------------------ running
  /** Where along the path is best to begin, seen from where they are and where the player is. */
  private run(ctx: EntityCtx): void {
    const path = this.path(3), { pos } = this, near = path.map((p, i) => ({ i, d: Math.hypot(p.x - pos.x, p.z - pos.z) })).sort((a, b) => a.d - b.d).slice(0, 2);
    const away = near.map(({ i, d }) => ({ i, worth: this.fromPlayer(path[i]!, ctx) - d * 0.5 }));
    this.next = (away[0]!.worth >= away[1]!.worth ? away[0]! : away[1]!).i;
    const n = path.length;
    this.way = this.fromPlayer(path[(this.next + 1) % n]!, ctx) >= this.fromPlayer(path[(this.next + n - 1) % n]!, ctx) ? 1 : -1;
    this.sinceLaugh = LAUGH_AGAIN / 2;
    this.sinceTurn = 0;
    this.data.run = BURST;
    this.setState('flee');
  }
  private fromPlayer(p: Vec3, ctx: EntityCtx): number { return ctx.toPlayer(p).flat; }

  private flee(ctx: EntityCtx, to: ToPlayer): void {
    const { data, pos } = this, path = this.path(3), n = path.length, wild = ctx.unhinged ? 2.5 : 1;
    this.sinceLaugh++; this.sinceTurn++;
    // Pride grows: the longer nobody has been laughed at, the smaller the lead that will do.
    if (!ctx.unhinged && this.sinceLaugh > LAUGH_AGAIN && to.flat > AHEAD - 0.6 * (this.sinceLaugh - LAUGH_AGAIN)) {
      this.sinceLaugh = 0;
      this.setState('laugh');
      this.say('laugh', ctx);
      return;
    }
    if (ctx.unhinged && this.stateTicks % 60 === 1 && to.flat < 3000) this.say('laugh', ctx);
    let goal = path[this.next]!, dx = goal.x - pos.x, dz = goal.z - pos.z, left = Math.hypot(dx, dz);
    // Straight at the player? The other way, with squeaking shoes.
    if (to.flat < BLOCKED && this.sinceTurn > TURN_AGAIN && dx * to.dx + dz * to.dz > 0.6 * left * to.flat) {
      this.way = this.way === 1 ? -1 : 1;
      this.next = (this.next + this.way + n) % n;
      this.sinceTurn = 0;
      data.run = 6;
      goal = path[this.next]!; dx = goal.x - pos.x; dz = goal.z - pos.z; left = Math.hypot(dx, dz);
    }
    const speed = data.run = left < 130 * wild ? Math.max(CORNER * wild, data.run! - SLOW_DOWN) : approach(data.run!, FAST * wild, SPEED_UP * wild);
    if (left <= speed) {
      pos.x = goal.x; pos.z = goal.z;
      // Round the corner, unless that is where the player is waiting.
      const on = (this.next + this.way + n) % n, back = (this.next - this.way + n) % n;
      if (this.sinceTurn > TURN_AGAIN && this.fromPlayer(path[on]!, ctx) + 250 < this.fromPlayer(path[back]!, ctx)) { this.way = this.way === 1 ? -1 : 1; this.next = back; this.sinceTurn = 0; } else this.next = on;
    } else { pos.x += (dx / left) * speed; pos.z += (dz / left) * speed; }
    this.stand(ctx);
    this.turn(yawOf(dx, dz), 0.6);
    this.gaze(to, 0.3); // over the shoulder
  }

  // ------------------------------------------------------------ the star
  private carry(ctx: EntityCtx, star: Star): void {
    const { pos, yaw, hands } = this, up = 215 * this.scale;
    // It leaps into the hands, and lags behind them a little ever after.
    const k = this.state === 'steal' ? 0.25 + 0.03 * this.stateTicks : 0.6, x = pos.x + Math.sin(yaw) * 25, z = pos.z + Math.cos(yaw) * 25, y = pos.y + up + Math.sin(ctx.tick * 0.7) * 6;
    hands.x += (x - hands.x) * k; hands.y += (y - hands.y) * k; hands.z += (z - hands.z) * k;
    star.carry(hands);
  }
  private caught(ctx: EntityCtx): void {
    const { pos } = this, path = this.path(3), star = this.star(ctx);
    // Up, and a little towards the middle of where they run, which is where there is floor.
    const mx = path.reduce((s, p) => s + p.x, 0) / path.length - pos.x, mz = path.reduce((s, p) => s + p.z, 0) / path.length - pos.z, l = Math.max(1, Math.hypot(mx, mz));
    star.drop({ x: (mx / l) * 5, y: 34, z: (mz / l) * 5 });
    this.say('hurt', ctx);
    this.data.run = 0;
    this.setState('caught');
  }
}
