# src/sim: the simulation

30 ticks a second, deterministic, no DOM, no three.js, no `Math.random`, no clock. Same level + seed + inputs = same everything, in the same JavaScript engine: `Math.sin`, `exp`, `hypot` and friends may differ in the last digit
between engines (and versions of one), and a long run grows that into another run. So a recording of inputs is only good for the browser it was made in.
What the glitches do, in numbers: `docs/GLITCHES.md`. Tuning: `tuning.ts` (nearly all of it).

```ts
const sim = new Sim(level, { collected: ['first'], seed: 1 });
const events = sim.step(inputFrame);   // one tick
sim.player, sim.entities, sim.collected, sim.coins, sim.starCount, sim.starTotal, sim.unhinged
sim.teleport(pos, yaw)                 // standing if there is floor right there, falling if not; drops every state
sim.respawn()                          // out of the sky above the spawn; the 'respawn' event comes with the next step
sim.raycast(from, to)                  // for the camera: visible fronts only, platforms included, crates not
```

One tick: platforms move -> the player moves -> everything else reacts (crates, stars, coins, cannons, NPCs).

| file | |
|---|---|
| `collision.ts` | triangles in a wrapping grid, moving bodies, queries: `floorBelow`, `ceilingAbove`, `resolveWalls`, `ray`, `entered`, `inside`, `waterAt`. True coordinates in, wrapped inside |
| `steps.ts` | four quarter steps, each a test of the destination. All of `tunnel`, `upwarp` and `parallel` is here |
| `player.ts` | state, buffers, landing, hitting walls, being held, corners, stuck detection |
| `actions/` | what each `Action` does: `ground`, `air`, `water`, `ledge`, `odd`. `decide` reads buttons and may switch action (up to 4 times in a tick, so no input waits), `move` moves |
| `glitches.ts` | which glitches are active, their events, chaos |
| `entities/` | one file per kind; `common.ts` is the interface; `npc.ts` what the cast have in common, `cast.ts` who they are, `npc*.ts` one each |
| `testkit.ts` | `TestWorld` (floors, boxes, paper, stairs, ramps, water), `Hands` (say what is held, presses follow; `mash: { jump: 8 }`), for tests and routes |

## Player: what the numbers mean

- `vel` is the velocity; `forwardVel` the part of it along `yaw`, signed. On the ground velocity always lies along the body. In the air it need not.
- `forwardVel < 0`: moving against the way the body faces. No cap, and walls do not stop it.
- `inWater` is also true while air-swimming, and while wading (`grounded` with it). `storedSpeed`: what the next jump or release will add.
- `chaos`: 0 calm; about 0.5 to 1 after one small glitch; 2 to 4 with one going on hard; 8 and up when everything is. Halves in 1.5 s.
- `glitches`: active ids, each for 15 ticks after it was last true.
- `actionTicks` is 0 on the first tick of an action, except that `idle` and `punch` start again when their `actionArg` changes.
- `wallNormal` points away from the wall. In `wallSlide` and `ledgeHang` the body faces the wall.

`actionArg`:

| action | |
|---|---|
| idle | 0 standing; 1 to 6: a fidget, for 110 ticks |
| land | 1: hard |
| punch | 0, 1 fists; 2 the kick; 3 a sweep from crouching |
| getUp | 0 from the belly; 1 from the back; 2 after falling from the sky (long) |
| crouchSlide | 1: from a long jump |
| slideKick | 0 in the hop; 1 sliding |
| wallKick | how many kicks running were off the same wall, or one that does not face the one before. 0: a real one. 1, 2, 3...: worth half, a quarter, an eighth, and looks and sounds like it |
| wallSlide | 0 sliding; 1 flat against it after hitting it too fast (5 ticks, then `ledgeHang` on the edge of its roof, however far up, or ragdoll) |
| surf | 1: backwards |
| ledgeClimb | 1: hurried (6 ticks instead of 11) |
| swim | 1: a stroke |
| respawn | 0 falling limp; 1 after the first bounce |
| steepJump | 1: off a slope at less than 60: downhill, barely steerable |
| freefall | 0 fell; 1 bum on fire (lava); 2 fired or spat out (buttons do nothing for 4 ticks); 3 popped out of a corner (10 ticks); 4 off a trampoline |

`crouch` with `glitches.has('propFly')` / a held crate in state `ridden`: standing on the crate in one's own hands, in mid-air.
Carrying (`heldId`) is not an action: idle, walk, jump, freefall and so on, with the hands full.

## Entities

Positions are level coordinates (universe 0). Unknown things throw. Clones are appended to `sim.entities`; nothing is ever removed, only `active = false`.

| kind | states | data |
|---|---|---|
| star | idle, stolen, dropped, collected | index; `elsewhere` = 1, `ux`, `uz`: exists only in that universe, and is `active` only while the player is there; `by`: thief's id |
| coin | idle, collected | |
| crate | idle, held, ridden, thrown, broken | size (edge, 110; `pos` is the middle of the bottom); clone = 1; `tired`: how near a ridden one is to giving up lifting. 0 for 240 ticks, then up to 1 within 60, and 1 while it sinks. 0 again once it is let go of |
| cannon | idle, loaded, fired | pitch (radians above level), power |
| platform | move, wait | phase, 0..1 along the motion |
| npc | `docs/CAST.md` | `docs/CAST.md`; `look` and `lookPitch` always, `spin` when flung |

## Events, beyond the types in contracts.ts

- `jump.action` says which; a `crouch` just after a jump turns it into a long jump and gives a second event.
- `land.impact`, `pound.impact`: downward speed, 0 to 75 normally, more from great heights. `bounce.speed`: upward speed. `bonk.speed`: speed on impact.
- `throw` also comes from a cannon firing (its id, and the speed). `respawn` follows `void` floors, `killY`, five lava bounces in a row, and `sim.respawn()`.
- `glitch`: when it starts, then at most every 15 ticks and only while it grows. Power 1 is a small one; speed-driven ones are roughly speed / 100.
- `universe` whenever the player's universe changes, coming home (0, 0) included.

## The cast

`docs/CAST.md` is the contract with `src/npc/` (states, data) and says how each one plays. One class per variant in `entities/npc<Name>.ts`, listed in `entities/cast.ts`. They extend `Npc` (`entities/npc.ts`), which does
what everybody does: `gaze` (data.look, lookPitch), being hit (`struck` may refuse), `flung`, bowling others over on the way, `returning`.

```ts
export class Gulper extends Npc {
  constructor(id: number, spawn: NpcSpawn) { super(id, spawn, 'idle'); this.data.open = 0; }   // 'idle': where they begin, and what they come home to
  protected act(ctx: EntityCtx): void {                          // every tick, after the player moved; not while flung or returning
    const to = ctx.toPlayer(this.pos);                           // shortest way round, in any universe
    if (this.state === 'idle' && to.flat < 160 && ctx.holdPlayer(this.id, 'swallowed')) {      // false: somebody else has them
      this.setState('chew');
      this.say('swallow', ctx);                                  // the npc event
    }
    if (this.state !== 'chew') return;
    if (ctx.player.holderId !== this.id) { this.setState('idle'); return; }                    // they respawned out of it
    ctx.moveHeldPlayer(this.id, this.pos);                       // every tick while holding
    if (this.stateTicks > 60) { this.release({ x: 0, y: 0.5, z: 1 }, 90, ctx); this.setState('idle'); }
  }
}
```

- `this.spawn` is the level's entry; `this.path(n)` its path, or an error. Move by writing `pos` and `yaw`; `prev*` and `stateTicks` keep themselves. `jumpTo(pos)` moves without a streak. `stand(ctx)` puts them on the floor.
- `this.knock(velocity, ctx)` and `this.release(dir, power, ctx)` instead of the ctx calls: whoever has just been hit does not count as hitting back. A limp player can `ragdollCancel` at the speed they were hit with.
- `ctx.holdPlayer(id, how, credit)`: `credit` is the speed that npcStorage starts from; gulper and screamer give 0 to people who only walked in. Holders must let go by themselves: the player cannot. What is owed so far is
  `player.hold.speed`, and a holder may add to it (the gulper does, for every kick).
- `ctx.star(id)`: `steal(this.id)`, `carry(pos)` each tick, `drop(velocity)`. A stolen star cannot be collected.
- `ctx.world.floorBelow(x, y + 50, z)?.y`, `resolveWalls`, `ray`. Randomness only from `ctx.rng`. Nobody is solid: an NPC to stand on would need a `Body` in `world.bodies`, as crates have. (The belly pushes people out softly.)
- `ctx.unhinged`: every star is in. Everybody has a `wild` factor for it.

## Things to know before changing anything

- Triangles are classed by normal: |ny| < 0.24 is a wall. `floorBelow` falls back to walls that lean back, so that a cliff is not a hole in the world.
- `entered()` counts fronts minus backs along a quarter step. More than 0 = would end inside a solid = refused. It needs solids to have all their sides.
- A place with no floor below it at all is not a place: steps there are refused. Holes in the level are invisible walls.
- Bodies never transform their triangles; queries go into the body's space.
- A place is refused for lack of headroom only if it would put the body deeper into something than it is already (`steps.ts`). That is what lets people walk out from under a crate that came down on them.
- Steep floors: `loseUphill` in `actions/ground.ts` (jumps and dives slower than 60 go off downhill). Wall kicks have to alternate: `kickedOff`. Backwards into a wall is `pinned`.
- Rules that hold everywhere are one method of `Player` each: `flipSign` (re-aiming somebody who goes backwards), `undoFriction` (off again just after landing), `brake` (a ground pound that comes down: the only one there is), `forgetKicks`
  (solid ground: walls, pauses and crates are as good as new). Do not write a second one.
- Late and early fingers: `crouchInAir` in `actions/air.ts` decides what a press of crouch meant. `node tests/sim/fingers.ts` shows what comes out for every offset; look at it before and after touching any window.
- `ledgeMagnet` is `findGrip` in `actions/ledge.ts`. Slower than 60 it is an ordinary arm. The level's solids do not all have all their sides, so a place over a ledge is tested with `inside` (straight up to the sky), not along the way there.
- Nobody may be too high to come down. Velocities end at `OVERFLOW`: `settle()` wraps what is beyond at the end of the player's tick, so whatever sets a velocity after that (`release`) has to keep within it, and `fall()` never falls faster, or falling
  would wrap into rising. Whoever goes down slowly by choice (swimming in the air, riding, sliding down a wall) adds `Player.haste`.
- Rays throw when asked about NaN or infinity: walking the grid along such a line never ends.
- To prove that a refactor changes nothing: `node tools/hash.ts` before and after (92 long runs and the built level, bit by bit).
- Cost on the real level: about 0.25 ms a tick on a busy machine, whatever the player does and however fast; most of it is the 224 entities. Bodies are filtered by distance before anything else is asked of them; coins do not remember where they were.
- `npx vitest run tests/sim` (half a minute, most of it on the real level). `tests/sim/worlds.ts` has a messy world and random hands. `cast.test.ts`: one act after the other. `wishes.test.ts`: bugs that route runners found.
  `fingers.test.ts`: moves come out as meant. `tests/tas/gulped.test.ts`: the way out of the universe.
