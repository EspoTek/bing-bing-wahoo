# src/level: the island

`buildLevel()` returns `LevelData`. Pure, seeded, no DOM, no three.js, runs in Node as it is. Map, stars, routes, set-ups: `docs/LEVEL.md`.

## What the data means (for sim/, render/, npc/)

- **Axes.** +X east, +Z south, so north (the mountain) is -Z. Sea level y = 0, sea bed -1600, summit about 8,800, moon 9,700.
- **Placement.** Crates, cannons, NPCs: `pos` is their FEET, on the floor. Stars: `pos` is the middle, 130 above the floor. Coins: the
  middle, 75 above.
- **Platforms.** `tris` and `meshes` are LOCAL to the platform: add `pos` (and turn by `yaw`, which also applies to `spin`). `path`
  points are absolute world positions of that origin and the first one equals `pos`; there and back again. `bob` is around `pos`.
- **NPC paths** (world positions): looper: foot and top of their stairs. Slider, swimmer: a loop. Thief: corners of the flat ground they run
  about on; `starId` floats next to them. Orbiter: one point, the middle of the orbit; `pos` is on the orbit. A gulper's `yaw` is the way
  they should spit. A vibrator's `yaw` points into their corner.
- **Stars in a parallel universe**: `pos` is where they stand in that copy's own level coordinates; add `universe * PU` for the true position.
- **Leaning walls.** Houses and towers lean, up to about 12 degrees off vertical (|normal.y| up to 0.2). They are walls, not very steep floors.
- **Cliffs** steeper than that are walls too, and a wall is not a floor, so every terrain cell with a cliff in it also has an invisible floor at its
  foot. Without it nobody could step off the edge.
- **Stairs** collide as treads only, rise 78 or less, no risers: a foot snaps up each tread. Steps higher than 78 do have risers. A flight that is open underneath (`slab`) is solid as far as nobody could stand under it.
- **Low fronts are walls for ankles.** Anything with a front 31 to 78 high stops a walk, although stairs of that height do not. Let slabs lie level with the ground (`pad`), and let banisters and kerbs rise out of it.
- **Ice, slippery and verySlippery walls** cannot be kicked off (sim rule): that is how the chimney of the cleft and the plinth stay out of honest reach.
- **Glass** is a drawn pane only; the wall behind it is solid in the collision data.
- **Walls round the world**: at x, z = +-15000, facing inwards, from -1800 up to 60000, invisible. There is nothing at all outside.
- **Water** is boxes; first match wins. A box taller than it is wide is a waterfall: it can be swum up.
- **Regions**: first match wins; the last one is `meadow` and covers everything.
- **Colours** are baked shade times tint: ground dirt, hollows, depth of the sea, dark rooms. The tint also recolours a material (`plaster` is every paint).

## How it is made

| file | |
|---|---|
| `index.ts` | the list of districts, in order: later land goes on top of earlier land, earlier regions win over later ones |
| `terrain.ts` | `Land`: one jittered 300-unit heightfield. Districts shape it (`plateau`, `pad`, `mound`, `road`, `shape`, `hole`), paint it, then it is baked; after that `w.ground(x, z)` is the exact height of the triangles. Level ground is stood on in triangles of twice the size it is drawn in |
| `kit.ts` | `Brush`: where (`at`, `tilt`, `scale`, `deform`), how it looks (`with`), and primitives that make drawing and collision from the same points: box, prism, cyl, lathe, ball, ramp, stairs, spiral, wall (with doors and windows), sheet (paper), arch, sweep, tube, billboard, cavern |
| `props.ts`, `houses.ts` | trees, mushrooms, toilets, sofas, ducks, bathtubs, pedestals...; a house with four real walls and a roof |
| `world.ts` | what districts build into: brushes, stars, coins, crates, NPCs, platforms, water, regions |
| `districts/*.ts` | one per part of the map, each with `land(w)` and `build(w)`; its positions are constants at the top |
| `geo.ts` | vectors, seeded random numbers, noise, splines |

To move or add a thing, edit its district. Things standing on the ground use `w.here(x, z, yaw)`, everything else `w.brush.at(x, y, z, yaw)`.
Holes in the terrain lie on multiples of 300 and whatever fills them brings its own floor. `jitter` by more than a part is thick turns it inside out
(a test notices). Slides must get flatter on the way down, never steeper: steeper throws people off.

## Checking a change

- `npx vitest run tests/tas`: every star collected from the spawn by scripted hands. `npx vitest run tests/level`: geometry, floors everywhere, nothing outside, everybody in the open, glitch stars out of
  honest reach, the pieces of the chains, first-timers on the diving board and on the stairs. `tests/tas/crowd.sh name`: sixty beginners for twenty minutes, and how many stars they have after 5, 10 and 20; do this after moving anything in the hub, and look at "stuck" after moving anything large.
- `node tests/level/eyes.ts x,z,yaw|x:z`: which stars, lights and coins are in the picture of somebody who stands there. `node tests/level/corners.ts`: how often the camera has no room. `node tests/level/map.ts`: the map in docs/LEVEL.md.
- `node tools/level-picture.ts map`, `... all village plaza`, `... view name x,y,z tx,ty,tz`, `... stats` (totals): a small software renderer, seconds, no
  browser. `VIEWS="spawn castle" node tools/look.mjs tools/level-shots.mjs`: views by name in the real renderer. Pictures land in `shots/`.
- `node tools/level-probe.ts at x,y,z`: floor, ceiling and walls round a point. `... line x0,z0 x1,z1`: heights and headroom along a line. `... column x,z`: what a vertical line meets. `... list`: everything placed.
  `... heavy [drawn]`: which lines cost the most triangles.
