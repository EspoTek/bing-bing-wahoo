/** Draws every entity: stars, coins, crates, cannons, platforms and the cast. See README.md. */
import * as THREE from 'three';
import { MAX_CLONES, UNIT, wrapPU, type EntityView, type FrameView, type LevelData, type NpcVariant, type SimEvent, type Vec3 } from '../contracts.ts';
import { prepare } from '../character/kit/index.ts';
import { LOOKS, PEOPLE } from './people/index.ts';
import type { Person, Whereabouts } from './person.ts';
import { Cannons } from './things/cannon.ts';
import { Coins } from './things/coins.ts';
import { Crates } from './things/crates.ts';
import { Ghosts } from './things/ghosts.ts';
import { Platforms } from './things/platforms.ts';
import { Stars } from './things/stars.ts';
import { groundUnder, locate } from './whereabouts.ts';

/** Metres from the camera, for somebody of ordinary size: who is worth full attention, who is there at all. */
const NEAR = 26, REACH = 170;
/** Everybody is made as soon as the game begins, nearest first, long before anybody can walk up to them. The first of a kind takes a while: a few milliseconds of it a frame. */
const BUDGET = 3;
/** Somebody out of the picture is still moved on this often, seconds, so that nobody is ever found frozen. */
const UNSEEN = 0.3;

interface Role { e: EntityView; person: Person | null; /** Drawn in the last frame. */ seen: boolean; /** Seconds not yet passed on. */ owed: number }

/** Where somebody is, with the ground below them looked up only if they ask: only the limp do, and it takes a ray through the island. */
class Spot implements Whereabouts {
  x = 0; y = 0; z = 0; yaw = 0; vx = 0; vy = 0; vz = 0; scale = 1;
  e!: EntityView; frame!: FrameView;
  get floorY(): number { return this.vy === 0 ? this.y : groundUnder(this.e, this.frame); }
}

export class EntityCast {
  readonly object = new THREE.Group();
  private readonly stars: Stars;
  private readonly ghosts = new Ghosts();
  private readonly coins: Coins;
  private readonly crates: Crates;
  private readonly cannons = new Cannons();
  private readonly platforms = new Platforms();
  private readonly roles = new Map<number, Role>();
  private readonly at = new Spot();
  /** Where the camera was when the last frame was drawn. */
  private readonly eye = new THREE.Vector3();
  /** The look that is being made, and those that are. */
  private making: { variant: NpcVariant; work: Generator<void, void> } | null = null;
  private readonly made = new Set<NpcVariant>();
  private onStage = false;
  /** What somebody gets who has missed some frames. */
  private readonly late = {} as FrameView;

  constructor(level: LevelData) {
    const count = (kind: string) => level.entities.reduce((n, e) => n + (e.kind === kind ? 1 : 0), 0);
    this.stars = new Stars(count('star')); this.coins = new Coins(count('coin')); this.crates = new Crates(count('crate'), MAX_CLONES);
    // The sim numbers its entities in the order the level lists them.
    level.entities.forEach((e, id) => { if (e.kind === 'platform') this.platforms.add(id, e); });
    this.object.add(this.stars.object, this.ghosts.object, this.coins.object, this.crates.object, this.cannons.object, this.platforms.object, this.witness());
    this.rehearse(level);
  }

  onEvents(events: SimEvent[], frame: FrameView): void {
    for (const e of events) {
      if (e.type === 'npc') this.roles.get(e.id)?.person?.onEvent(e, frame);
      else if (e.type === 'throw') this.cannons.fired(e.id);
    }
  }

  update(frame: FrameView): void {
    this.onStage = true;
    const { stars, ghosts, coins, crates, cannons, platforms, eye } = this;
    for (const t of [stars, ghosts, coins, crates, cannons]) { t.eye.copy(eye); t.begin(); }
    let nth = 0;
    for (const e of frame.sim.entities) switch (e.kind) {
      case 'star': stars.show(e, frame); ghosts.show(e, frame); break;
      case 'coin': coins.show(e, frame); break;
      case 'crate': crates.show(e, frame, nth++); break;
      case 'cannon': cannons.show(e, frame); break;
      case 'platform': platforms.show(e, frame); break;
      case 'npc': this.play(e, frame); break;
    }
    for (const t of [stars, ghosts, coins, crates, cannons]) t.end();
    this.audition(frame);
  }

  private play(e: EntityView, frame: FrameView): void {
    let role = this.roles.get(e.id);
    if (!role) this.roles.set(e.id, role = { e, person: null, seen: false, owed: 0 });
    const { person } = role;
    if (!person) return;
    const { at } = this, { object } = person;
    locate(e, frame.alpha, at);
    const away = Math.hypot(at.x - this.eye.x, at.y - this.eye.y, at.z - this.eye.z) / at.scale;
    object.visible = e.active && away < REACH;
    object.position.set(at.x, at.y, at.z);
    object.scale.setScalar(at.scale);
    if (!object.visible) return;
    role.owed += frame.dt;
    // Behind the camera, or a few pixels tall: now and then will do.
    const seen = role.seen || away < 12;
    if (role.owed < (!seen ? UNSEEN : away > 80 ? 0.1 : 0)) return;
    at.e = e; at.frame = frame;
    const now = role.owed === frame.dt ? frame : Object.assign(this.late, frame, { dt: Math.min(role.owed, 0.5) });
    role.owed = 0; role.seen = false;
    person.update(e, now, away > NEAR || !seen, at);
  }

  /** Bring one more of them to life, the nearest of those not there yet. */
  private audition(frame: FrameView): void {
    if (this.making) { this.work(BUDGET); return; }
    let best: Role | null = null, nearest = Infinity;
    for (const role of this.roles.values()) {
      // Before their behaviour has begun (the first tick), nobody has been told where to look.
      if (role.person || role.e.data.look === undefined) continue;
      const { pos } = role.e, d = Math.hypot(wrapPU(pos.x) * UNIT - frame.playerPos.x, pos.y * UNIT - frame.playerPos.y, wrapPU(pos.z) * UNIT - frame.playerPos.z);
      if (d < nearest) { nearest = d; best = role; }
    }
    if (!best) return;
    const role = best, variant = role.e.variant as NpcVariant;
    if (!this.made.has(variant)) { this.making = { variant, work: prepare(LOOKS[variant]) }; return; }
    const person = role.person = PEOPLE[variant](role.e);
    person.object.traverse(o => {
      const before = o.onBeforeRender;
      o.onBeforeRender = (...args) => { role.seen = true; before.apply(o, args); };
    });
    this.object.add(person.object);
  }
  /** Go on with the look that is being made, for so many milliseconds. */
  private work(budget: number): void {
    const { variant, work } = this.making!, until = performance.now() + budget;
    do if (work.next().done) { this.made.add(variant); this.making = null; return; } while (performance.now() < until);
  }
  /** Until the curtain goes up the page only waits for its painters. Time enough for most of the looks, those nearest to the start first. */
  private rehearse(level: LevelData): void {
    const { x, z } = level.spawn.pos, away = (p: Vec3) => Math.hypot(p.x - x, p.z - z);
    const queue = [...new Set(level.entities.flatMap(e => (e.kind === 'npc' ? [e] : [])).sort((a, b) => away(a.pos) - away(b.pos)).map(e => e.variant))];
    const next = (): void => {
      if (this.onStage) return;
      if (!this.making) { const variant = queue.shift(); if (!variant) return; this.making = { variant, work: prepare(LOOKS[variant]) }; }
      this.work(12);
      setTimeout(next);
    };
    setTimeout(next);
  }

  /** An empty thing that is always drawn, to know where the camera is. */
  private witness(): THREE.Object3D {
    const o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    o.geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    o.frustumCulled = false;
    o.onBeforeRender = (_renderer, _scene, camera) => { this.eye.setFromMatrixPosition(camera.matrixWorld); };
    return o;
  }
}
