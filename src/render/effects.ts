/** Which event throws what into the air. All sizes in metres; positions arrive in sim units, anywhere in any universe. */
import { UNIT, wrapPU, type FrameView, type GlitchId, type SimEvent, type SurfaceId, type Vec3 } from '../contracts.ts';
import { seeded } from '../math.ts';
import { air } from './moods.ts';
import { FPS, type Particles } from './particles.ts';

const DUST: Record<SurfaceId, string> = {
  default: '#c8b890', notSlippery: '#b8a888', slippery: '#d8d0b8', verySlippery: '#e0e4e8', ice: '#dcf4ff', surf: '#ffd8f0', bounce: '#ff9cc4',
  sticky: '#b4d848', conveyor: '#a8a8a0', lava: '#ff7c1c', void: '#6c6c7c',
};

const SPARKS = ['#ffffff', '#ffe060', '#ff9c2c'], RUBBLE = ['#c8b494', '#94846c', '#6c5c4c', '#a8583c'], FESTIVE = ['#ff5c8c', '#40d8d0', '#ffd838', '#8cdc58', '#fff4e0', '#ff8c30'];

export class Effects {
  private readonly particles: Particles;
  private readonly random = seeded(77);
  private trail = 0;
  /** Puppet frames until the next rocket, once there is something to celebrate. */
  private fuse = 0;
  /** Seconds until something may burst again that has only just burst: whoever leaves a universe every tick would otherwise sit in his own dust for ever. */
  private readonly rests = new Map<GlitchId | 'universe', number>();
  /** Where his hands were a puppet frame ago, while they leave lines in the air. */
  private tips: [Vec3, Vec3] | null = null;
  private readonly at: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(particles: Particles) { this.particles = particles; }

  private spread(k: number): number { return (this.random() - 0.5) * 2 * k; }
  /** An event's position, brought into the copy of the world that is being drawn. */
  private here(p: Vec3): Vec3 { this.at.x = wrapPU(p.x) * UNIT; this.at.y = p.y * UNIT; this.at.z = wrapPU(p.z) * UNIT; return this.at; }

  /** A flat ring of puffs along the ground. */
  puffs(p: Vec3, count: number, speed: number, size: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + this.spread(0.3), v = speed * (0.7 + this.random() * 0.6);
      this.particles.card('puff', { x: p.x + Math.sin(a) * 0.25, y: p.y + 0.12, z: p.z + Math.cos(a) * 0.25, vx: Math.sin(a) * v, vy: 0.5 + this.random() * 0.8, vz: Math.cos(a) * v, life: 0.4 + this.random() * 0.25, size: size * (0.7 + this.random() * 0.5), grow: size * 1.4, spin: this.spread(3), color });
    }
  }
  burst(p: Vec3, count: number, speed: number, size: number, colors: readonly string[], kind: 'star' | 'spark' | 'drop' | 'bit', fall: number, life = 0.8): void {
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2, up = this.random(), v = speed * (0.5 + this.random() * 0.7);
      const s = { x: p.x + this.spread(0.15), y: p.y + this.spread(0.15), z: p.z + this.spread(0.15), vx: Math.sin(a) * v * (1 - up * 0.5), vy: v * (0.35 + up * 0.9), vz: Math.cos(a) * v * (1 - up * 0.5), life: life * (0.6 + this.random() * 0.6), size: size * (0.6 + this.random() * 0.8), spin: this.spread(9), angle: this.random() * 6, fall, color: colors[Math.floor(this.random() * colors.length)]! };
      if (kind === 'bit') this.particles.bit(s); else this.particles.card(kind, s);
    }
  }
  /** Lines in the air round him, along the way he is going: length and how far out in metres. */
  private streaks(p: Vec3, v: Vec3, count: number, long: number, out: number, life: number, color: string): void {
    const speed = Math.hypot(v.x, v.y, v.z) || 1, d = { x: v.x / speed, y: v.y / speed, z: v.z / speed };
    for (let i = 0; i < count; i++) {
      const along = this.spread(0.5) * long, l = long * (0.5 + this.random() * 0.5);
      // Round him, not through him.
      let x = this.spread(1), y = this.spread(1), z = this.spread(1);
      const forth = x * d.x + y * d.y + z * d.z; x -= forth * d.x; y -= forth * d.y; z -= forth * d.z;
      const k = (0.7 + this.random() * out) / (Math.hypot(x, y, z) || 1), a = { x: p.x + x * k + d.x * along, y: p.y + 0.9 + y * k + d.y * along, z: p.z + z * k + d.z * along };
      this.particles.line(a, { x: a.x - d.x * l, y: a.y - d.y * l, z: a.z - d.z * l }, 0.8 + this.random() * 0.7, life, color);
    }
  }
  private ring(p: Vec3, size: number, grow: number, color: string, life = 0.4): void { this.particles.card('ring', { x: p.x, y: p.y, z: p.z, life, size, grow, color }); }

  onEvents(events: SimEvent[], frame: FrameView): void {
    const { player } = frame.sim, feet = frame.playerPos, dust = DUST[player.floorSurface];
    for (const e of events) switch (e.type) {
      case 'jump': if (player.grounded || player.actionTicks < 2) this.puffs(feet, 4 + Math.min(6, Math.abs(e.speed) / 60), 1.4, 0.2, dust); break;
      case 'land': this.puffs(feet, Math.min(14, 4 + e.impact / 9), 1.2 + e.impact * 0.035, 0.16 + Math.min(0.3, e.impact * 0.004), DUST[e.surface]); if (e.impact > 60) this.burst(feet, 6, 4, 0.12, [DUST[e.surface], '#6c5c44'], 'bit', 14); break;
      case 'step': if (Math.abs(e.speed) > 24) this.puffs(feet, 1, 0.5, 0.13, DUST[e.surface]); break;
      case 'bonk': {
        const p = this.here(e.pos); p.y += 0.8;
        this.burst(p, 7 + Math.min(12, e.speed / 40), 4.5, 0.22, ['#ffffff', '#ffe060'], 'star', 3, 0.9);
        this.ring(p, 0.3, 2 + Math.min(3, e.speed * 0.006), '#ffffff', 0.3);
        break;
      }
      case 'punch': {
        // Where the ham at the end of his arm gets to (character/hero): the first two at chest height, the kick lower; the sweep goes all round.
        const out = e.combo === 3 ? 0 : 1.75, side = e.combo === 0 ? -0.3 : e.combo === 1 ? 0.3 : 0, s = Math.sin(frame.playerYaw), c = Math.cos(frame.playerYaw);
        const p = { x: feet.x + s * out + c * side, y: feet.y + (e.combo === 3 ? 0.25 : e.combo === 2 ? 0.8 : 1.05), z: feet.z + c * out - s * side };
        if (e.combo === 3) { this.ring(p, 0.5, 5, '#ffffff', 0.3); this.puffs(p, 9, 3.5, 0.2, dust); break; }
        this.particles.card('pow', { ...p, life: 0.34, size: e.combo === 2 ? 0.95 : 0.7, grow: 1.5, angle: this.random() * 6, color: '#ffffff' });
        this.burst(p, e.combo === 2 ? 9 : 5, 6, 0.15, ['#ffffff', '#ffe060'], 'spark', 3, 0.4);
        break;
      }
      case 'pound': this.puffs(feet, 16, 7, 0.2, dust); this.burst(feet, 10, 6, 0.16, [dust, '#54483c'], 'bit', 16); this.ring({ x: feet.x, y: feet.y + 0.2, z: feet.z }, 0.3, 4, '#ffffff', 0.3); break;
      case 'dive': this.puffs({ x: feet.x, y: feet.y + 0.4, z: feet.z }, 9, 4.2, 0.13, '#f4f0e8'); this.burst({ x: feet.x, y: feet.y + 0.8, z: feet.z }, 6, 5, 0.13, ['#ffffff', '#ffe060'], 'spark', 2, 0.35); break;
      case 'ledge': this.burst({ x: feet.x, y: feet.y + 1.6, z: feet.z }, 3, 1.5, 0.08, ['#ffffff'], 'spark', 2, 0.35); break;
      case 'splash': {
        const p = this.here(e.pos), big = Math.min(3, 0.5 + Math.abs(e.speed) / 40);
        this.burst(p, 10 + big * 8, 3 + big * 3, 0.14 + big * 0.06, ['#ffffff', '#c4f0f4'], 'drop', 13, 0.9);
        this.ring({ x: p.x, y: p.y + 0.15, z: p.z }, 0.3, 1 + big * 0.8, '#e8ffff', 0.5);
        if (e.entering) this.puffs(p, 8, 2 + big, 0.3, '#f0ffff');
        break;
      }
      case 'bounce': for (let i = 0; i < 3; i++) this.ring({ x: feet.x, y: feet.y + 0.15 + i * 0.25, z: feet.z }, 0.3 + i * 0.12, 2 + Math.min(3, e.speed * 0.02), i % 2 ? '#ffffff' : '#ff8cc0', 0.35 + i * 0.08); break;
      case 'grab': this.burst({ x: feet.x, y: feet.y + 1.2, z: feet.z }, 3, 1.4, 0.1, ['#ffffff'], 'spark', 0, 0.3); break;
      case 'throw': this.puffs({ x: feet.x, y: feet.y + 1.1, z: feet.z }, 4, 1.6, 0.15, '#ffffff'); break;
      case 'crateBreak': { const p = this.here(e.pos); p.y += 0.4; this.burst(p, 16, 5.5, 0.26, ['#c89858', '#94683c', '#e0c080'], 'bit', 15, 1.1); this.puffs(p, 7, 2, 0.3, '#d8c8a0'); break; }
      case 'coin': this.burst(this.here(e.pos), 7, 2.4, 0.16, ['#ffffff', '#ffe060'], 'spark', 4, 0.5); break;
      case 'star': {
        const p = this.here(e.pos);
        this.burst(p, 34, 9, 0.34, ['#ffffff', '#ffd840', '#ff9cd8', '#8cf4ff'], 'star', 7, 1.5);
        for (let i = 0; i < 2; i++) this.ring(p, 0.2 + i * 0.5, 3.4 + i * 3, i ? '#ffe060' : '#ffffff', 0.35 + i * 0.12);
        break;
      }
      case 'allStars': for (let i = 0; i < 5; i++) this.burst({ x: feet.x + this.spread(3), y: feet.y + 1 + i, z: feet.z + this.spread(3) }, 26, 13, 0.3, ['#ff3c8c', '#28e4d8', '#ffd024', '#7cff3c', '#ffffff'], i % 2 ? 'bit' : 'star', 9, 2.4); break;
      case 'npc': {
        const who = frame.sim.entities.find(n => n.id === e.id);
        if (!who) throw new Error(`Effects: npc event from entity ${e.id}, which does not exist`);
        const p = this.here(who.pos);
        if (e.what === 'swallow') this.ring({ x: p.x, y: p.y + 1.2, z: p.z }, 3.2, -8, '#ff9cb4', 0.35);
        else if (e.what === 'spit' || e.what === 'launch') { p.y += 1; this.puffs(p, 12, 5, 0.35, '#f4e8e0'); this.burst(p, 10, 8, 0.14, ['#d8f4a0', '#ffffff'], 'drop', 14); }
        else if (e.what === 'scream') { p.y += 1.6; for (let i = 0; i < 3; i++) this.ring(p, 0.3 + i * 0.4, 4, i % 2 ? '#ff4c4c' : '#ffffff', 0.4 + i * 0.1); }
        else if (e.what === 'hurt' || e.what === 'shove') { p.y += 1; this.burst(p, 6, 4, 0.2, ['#ffffff', '#ffe060'], 'star', 4, 0.6); }
        else if (e.what === 'steal') { p.y += 1; this.burst(p, 9, 3, 0.16, ['#ffe060'], 'spark', 0, 0.6); }
        break;
      }
      case 'glitch': if (this.rested(e.id, e.id === 'blj' || e.id === 'bhop' ? 0 : 0.4)) this.trick(e.id, this.here(e.pos), player.vel, dust); break;
      case 'universe': {
        if (!this.rested('universe', 1.6)) break;
        // Out of the end of the world and in at the other: the air closes behind him.
        const p = { x: feet.x, y: feet.y + 0.9, z: feet.z };
        for (let i = 0; i < 3; i++) this.ring(p, 0.4 + i * 0.9, 9 + i * 5, i % 2 ? '#c4f0f4' : '#ffffff', 0.4 + i * 0.1);
        this.puffs(p, 18, 10, 0.3, '#f4f8f8');
        break;
      }
      case 'respawn':
        if (e.reason === 'burnt') { this.puffs(feet, 14, 3, 0.4, '#3c3438'); this.burst(feet, 14, 8, 0.2, ['#ff7c1c', '#ffd040'], 'spark', 9, 0.8); }
        else { this.puffs({ x: feet.x, y: feet.y + 1, z: feet.z }, 14, 4, 0.45, '#ffffff'); this.ring({ x: feet.x, y: feet.y + 1, z: feet.z }, 0.3, 5, '#ffffff', 0.35); }
        break;
      default: { const never: never = e; throw new Error(`Effects: unknown event ${JSON.stringify(never)}`); }
    }
  }

  private rested(id: GlitchId | 'universe', seconds: number): boolean {
    if ((this.rests.get(id) ?? 0) > 0) return false;
    this.rests.set(id, seconds);
    return true;
  }

  /** What a trick does to the things around him. Everything here is dust, stones, sparks, water or air: nothing is ever wrong with the picture. */
  private trick(id: GlitchId, p: Vec3, vel: Vec3, dust: string): void {
    const speed = Math.hypot(vel.x, vel.y, vel.z), hard = Math.min(1, speed / 600), chest = { x: p.x, y: p.y + 0.9, z: p.z };
    switch (id) {
      // His bum on the edge of the step, faster every time.
      case 'blj': this.burst({ x: p.x, y: p.y + 0.2, z: p.z }, 5 + hard * 16, 4 + hard * 7, 0.13 + hard * 0.07, SPARKS, 'spark', 14, 0.55); this.puffs(p, 5 + hard * 5, 3 + hard * 6, 0.15 + hard * 0.09, dust); if (speed > 150) this.burst(p, 2 + hard * 5, 5, 0.12, [dust, ...RUBBLE], 'bit', 15); break;
      case 'tunnel': this.burst(chest, 16, 7, 0.2, RUBBLE, 'bit', 15, 1); this.puffs(chest, 14, 5.5, 0.3, '#d8ccb4'); this.streaks(p, vel, 6, 4, 0.6, 0.35, '#ffffff'); break;
      case 'upwarp': this.puffs(p, 8, 2.4, 0.26, dust); this.burst(p, 7, 5, 0.12, [dust, ...RUBBLE], 'bit', 15, 0.6); break;
      case 'ledgeMagnet': this.burst({ x: p.x, y: p.y + 1.6, z: p.z }, 7, 4, 0.13, SPARKS, 'spark', 6, 0.4); this.streaks(p, vel, 5, 3, 0.5, 0.3, '#ffffff'); break;
      case 'firstie': this.ring(chest, 0.3, 6 + hard * 5, '#ffffff', 0.3); this.burst(chest, 8, 6, 0.2, ['#ffffff', '#ffe060'], 'star', 6, 0.6); this.puffs({ x: p.x, y: p.y + 0.5, z: p.z }, 9, 3.5, 0.28, '#e0dcd0'); break;
      case 'signFlip': for (let i = 0; i < 2; i++) this.ring(chest, 0.4 + i * 0.6, 8 + hard * 8 + i * 4, i ? '#ffe060' : '#ffffff', 0.3 + i * 0.08); this.puffs(chest, 14, 7 + hard * 5, 0.22, '#f4f0e8'); this.burst(chest, 10 + hard * 10, 9, 0.17, SPARKS, 'spark', 6, 0.5); break;
      case 'poundStorage': case 'npcStorage': this.burst(chest, 9, 2.5, 0.14, ['#ffffff', '#ffd0a0'], 'spark', -5, 0.6); this.ring(chest, 1.6, -4, '#ffe8c0', 0.3); break;
      case 'airSwim': this.burst(chest, 12, 4, 0.16, ['#ffffff', '#c4f0f4'], 'drop', 13, 0.9); break;
      case 'propFly': this.puffs(p, 8, 2.4, 0.24, '#d8c8a0'); this.burst(p, 5, 3, 0.12, ['#c89858', '#94683c'], 'bit', 15, 0.7); break;
      case 'cloneCrate': this.puffs(p, 10, 3, 0.34, '#d8c8a0'); this.ring(chest, 0.4, 5, '#ffe8b0', 0.3); break;
      // There was a floor there. One could see it for a moment.
      case 'pauseBuffer': this.puffs(p, 14, 4, 0.3, '#f4f8ff'); this.ring({ x: p.x, y: p.y + 0.1, z: p.z }, 0.3, 5, '#ffffff', 0.28); break;
      case 'cornerPop': this.puffs(p, 18, 7, 0.32, '#d8ccb4'); this.burst(p, 18, 9, 0.2, RUBBLE, 'bit', 15, 1.1); this.ring(chest, 0.3, 9, '#ffffff', 0.3); break;
      case 'slopeInvert': this.puffs(p, 5, 2.6, 0.24, dust); this.burst(p, 5, 5, 0.12, SPARKS, 'spark', 12, 0.45); break;
      case 'ragdollCancel': this.burst(chest, 12, 6, 0.22, ['#ffffff', '#ffe060'], 'star', 6, 0.8); this.ring(chest, 0.3, 6, '#ffffff', 0.3); break;
      case 'tposeGlide': this.ring(chest, 0.6, 8, '#ffffff', 0.35); this.puffs(p, 10, 5, 0.16, '#f4f8ff'); break;
      case 'airStrafe': this.streaks(p, vel, 1, 2, 0.8, 0.25, '#ffffff'); break;
      case 'bhop': this.puffs(p, 3 + hard * 6, 1.8 + hard * 2, 0.18 + hard * 0.14, dust); break;
      case 'surfBoost': this.burst(p, 14, 7, 0.17, ['#ffffff', '#ffb4e4', '#c4f0f4'], 'spark', 8, 0.6); this.ring(chest, 0.3, 7, '#ffd8f0', 0.3); break;
      case 'parallel': break; // comes with a 'universe', which see
      case 'overflow': for (let i = 0; i < 4; i++) this.ring(chest, 0.3 + i * 0.7, 10 + i * 5, i % 2 ? '#ffe060' : '#ffffff', 0.35 + i * 0.1); this.burst(chest, 30, 14, 0.28, ['#ffffff', '#ffe060'], 'star', 8, 1.2); break;
      default: { const never: never = id; throw new Error(`Effects: unknown glitch '${String(never)}'`); }
    }
  }

  /** Over the island for as long as the last star is in: a rocket every few seconds, somewhere he can see it. */
  private fireworks(frame: FrameView): void {
    if (--this.fuse > 0) return;
    this.fuse = 6 + this.random() * 16;
    // Ahead of the camera and low enough to be in the picture.
    const a = frame.camYaw + this.spread(0.6), far = 26 + this.random() * 30, p = { x: frame.playerPos.x + Math.sin(a) * far, y: frame.playerPos.y + 3 + far * (0.1 + this.random() * 0.16), z: frame.playerPos.z + Math.cos(a) * far };
    const color = FESTIVE[Math.floor(this.random() * FESTIVE.length)]!, n = 26;
    this.particles.line({ x: p.x + this.spread(2), y: p.y - 9, z: p.z + this.spread(2) }, p, 1.6, 0.5, '#ffe8b0');
    for (let i = 0; i < n; i++) {
      // Evenly over a ball: a spiral from top to bottom.
      const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y), t = i * 2.39996, v = 13 + this.random() * 4;
      this.particles.card(i % 4 ? 'spark' : 'star', { ...p, vx: Math.cos(t) * q * v, vy: y * v + 2, vz: Math.sin(t) * q * v, life: 1.4 + this.random() * 0.8, size: 1.7 + this.random() * 0.9, grow: -0.5, spin: this.spread(4), fall: 5, color: i % 5 ? color : '#ffffff' });
    }
  }

  /** Things that go on for as long as a state lasts: skid dust, speed lines, bubbles, steam. joy: 0..1, no stars left to find. */
  update(frame: FrameView, joy: number): void {
    if (frame.paused) return;
    for (const [id, left] of this.rests) this.rests.set(id, left - frame.dt);
    this.trail += frame.dt * FPS;
    if (this.trail < 1) return;
    this.trail %= 1;
    const { player } = frame.sim, p = frame.playerPos, v = player.vel, speed = Math.hypot(v.x, v.y, v.z), flat = Math.hypot(v.x, v.z);
    if (player.grounded && (player.action === 'brake' || player.action === 'turnaround' || player.action === 'crouchSlide' || player.action === 'slide' || player.action === 'bellySlide') && flat > 8) this.puffs(p, 2, 0.6, 0.17, DUST[player.floorSurface]);
    if (player.action === 'surf') this.burst(p, 2, 3, 0.1, ['#ffffff', '#ffb4e4'], 'spark', 8, 0.35);
    if (player.action === 'wallSlide') this.puffs({ x: p.x, y: p.y + 0.4, z: p.z }, 1, 0.4, 0.15, '#e0dcd0');
    // Bubbles, beside him and not in front of his face. In the air he has not many left.
    if (player.inWater && this.random() < (player.glitches.has('airSwim') ? 0.25 : 0.5)) {
      const a = this.random() * Math.PI * 2, out = 0.5 + this.random() * 0.4;
      this.particles.card('ring', { x: p.x + Math.sin(a) * out, y: p.y + 0.3 + this.random() * 0.8, z: p.z + Math.cos(a) * out, vy: 1.4, life: 0.8, size: 0.03 + this.random() * 0.04, grow: 0.04, color: '#d8ffff' });
    }
    if (player.heldId !== null) {
      // A crate that is being stood on by the man who carries it, and cannot any more. It sweats.
      const crate = frame.sim.entities.find(n => n.id === player.heldId);
      if (!crate) throw new Error(`Effects: the player holds entity ${player.heldId}, which does not exist`);
      if (crate.state === 'ridden' && crate.data.tired! > 0 && v.y > 0) this.burst({ x: p.x + this.spread(0.4), y: p.y - 0.2, z: p.z + this.spread(0.4) }, 1 + 2 * crate.data.tired!, 3, 0.13, ['#c4f0f4', '#ffffff'], 'drop', 13, 0.6);
    }
    if (player.storedSpeed > 20) this.burst({ x: p.x, y: p.y + 1.2, z: p.z }, 1, 1.2, 0.12, ['#ffffff', '#ffd0a0'], 'spark', -4, 0.5);
    if (joy > 0 && air.uOpen.value > 0.5) this.fireworks(frame);
    // Faster than legs can go, the ground gets out of the way: a tail of it behind him, and sparks from what drags.
    if (player.grounded && flat > 60) {
      const k = Math.min(1, flat / 500), stuck = Math.hypot(player.pos.x - player.prevPos.x, player.pos.z - player.prevPos.z) < flat * 0.2;
      // Fast and yet going nowhere, there is a wall behind him: it squirts out low to the sides, or he would soon sit in a cloud.
      if (stuck) this.puffs(p, 2 + 2 * k, 5 + 4 * k, 0.13, DUST[player.floorSurface]);
      else for (let i = 0; i < Math.min(5, 1 + flat / 110); i++) this.particles.card('puff', { x: p.x + this.spread(0.4), y: p.y + 0.15, z: p.z + this.spread(0.4), vx: -v.x * 0.02 + this.spread(1.2), vy: 1.5 + this.random() * (2 + 4 * k), vz: -v.z * 0.02 + this.spread(1.2), life: 0.4 + this.random() * 0.35, size: 0.2 + 0.3 * k, grow: 0.7 + k, spin: this.spread(4), color: DUST[player.floorSurface] });
      if (player.forwardVel < -60) this.burst({ x: p.x, y: p.y + 0.12, z: p.z }, 1 + 5 * k, 3 + 5 * k, 0.12, SPARKS, 'spark', 14, 0.45);
    }
    // Lines that the air leaves, longer and further out the faster he goes.
    if (speed > 62) this.streaks(p, v, Math.min(9, 1 + speed / 130), Math.min(14, 0.8 + speed * 0.012), 1.1 + Math.min(2.6, speed * 0.002), 0.3, speed > 300 ? '#fff4c0' : '#ffffff');
    // Arms out: one from the tip of each hand, for as long as he hangs there.
    if (player.action === 'tpose') {
      const c = Math.cos(frame.playerYaw) * 1.15, s = Math.sin(frame.playerYaw) * 1.15, now: [Vec3, Vec3] = [{ x: p.x + c, y: p.y + 1.15, z: p.z - s }, { x: p.x - c, y: p.y + 1.15, z: p.z + s }];
      if (this.tips) for (const i of [0, 1] as const) if (Math.hypot(now[i].x - this.tips[i].x, now[i].z - this.tips[i].z) < 40) this.particles.line(this.tips[i], now[i], 1.7, 1.2, '#ffffff');
      this.tips = now;
    } else this.tips = null;
  }
}
