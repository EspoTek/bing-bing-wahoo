# src/npc: everybody and everything that is not the hero

They overact; they never malfunction. Nobody flickers, comes to pieces, turns a wrong colour, or appears out of nowhere in front of anybody. (The watcher, who is nearer whenever you have not looked, is behaviour, and stays.)

`EntityCast` (index.ts) draws every entity of the sim. It only reads: `frame.sim.entities`, the events, and where the camera was in the last frame.

```
index.ts          EntityCast: who is there, who is near enough to be made, who gets how much attention
whereabouts.ts    locate(): between two ticks, wrapped into the level, in metres. groundUnder()
person.ts         Person / PersonMaker: what a member of the cast is to EntityCast
actor.ts          castAs({ look, states }): the plumbing under a person. Act: what a performance gets to know
people/index.ts   variant -> PersonMaker
people/*.ts       one file each: look (a FigureSpec), poses, one performance per state of docs/CAST.md
people/two-wardrobe.ts, three-wardrobe.ts   hair, sleeves, skirts, ties, caps... for all of them
things/           stars, their ghosts, coins, crates (instanced), cannon, platforms
instances.ts      Instances (begin, add, end: one draw call), facets() and joined() for low-poly shapes
contraption.ts    bones + lofts + one painted sheet for a thing that is not a person (the cannon)
```

Read `src/character/README.md` first: everybody is a puppet from that kit. `tests/npc.test.ts` plays every state of docs/CAST.md for all eleven and then
walks past each of them in the real sim, without a screen.

## The rules EntityCast lives by

- Entity positions are level coordinates, the camera is in the level's own copy: drawn once, at the wrapped place. A star with a universe of its own is `active` only there (the sim's doing).
- All thirty are made in the first seconds of the game, nearest first, one a frame, so that nobody ever comes into being in the picture; not before their behaviour has set `data.look`, which is on the first tick. The first of a kind needs its look prepared (sheet and mesh, some 50 ms): `BUDGET` ms of it a frame, and as much as possible while the page still waits for its painters (`rehearse`). The next of that kind takes 2 ms.
- `update()` is called every frame while seen; every 0.1 s from 80 m on; every 0.3 s while out of the picture (with the time that was missed in `frame.dt`); never beyond `REACH` (170 m, times scale). Beyond
  `NEAR` (26 m) `far` is true: the puppet's cheap mode. Position and scale are set on every frame, by EntityCast; facing is the person's own.
- Clones (crates appended to `sim.entities`) need nothing special: room is made for `MAX_CLONES` (contracts.ts).

## Writing or changing a person

`castAs({ look, states, always?, frame?, onEvent? })`. A state's function runs on the pose clock; `frame` on every rendered frame (for `puppet.nudge`, `wring`, `smear`, and springs of one's own).
`a.t` seconds in the state, `a.data('open')` (throws if the behaviour does not provide it), `a.gaze()` head to `data.look`/`lookPitch`, `a.stare()` head to the hero, `a.reach('R', point, { most })`
arm out to a point however far, `overdo` (for `always`: too much of everything once every star is in), `a.first`, `a.dice`, `a.now`, `a.phase`, `a.heroAway`, `a.unhinged`, `a.tumbling()` (what `flung` does unless you bring your own). A state nobody wrote throws; the orbiter and the vibrator cannot be hit, so they have no `flung` and no `returning`.
Someone who remembers things (a spring, a star) is made by a function: `npc => castAs(show())(npc)`, with `look` outside of it so that two of a kind share a texture.
Bones that are not JOINTS of the kit are yours to set in either clock: `rig.scale / offset / q / rest [rig.id(name)]` (gut, prey, gown, ball, wheel).

| | who | what to keep |
|---|---|---|
| gulper | a pink cook, mostly mouth | the hero himself is hidden from the sixth tick of `swallowed` (character/index.ts); the legs between the lips are the gulper's own (`prey`). `IN`, `DOWN`: when the legs are gone and when the lump has arrived. A mouth shut (`open` 0) for 0.1 s after that means the sim is about to spit: he goes serious |
| thief | two metres of burger-bar uniform | looks for the star with `data.by` = his id, and holds on to it wherever the sim puts it; `wheel`: eight legs that are there only in `flee` |
| screamer | a grandmother in a quilted dressing gown and curlers | `faceSize`: 6 times at once, 10 at the end; she is drawn further back by as much as the face comes forward |
| belly | night security, inflated | `R` and `HIGH` are the sim's REACH and TOP (npcBelly.ts), change them together; pressed out of the middle, the air goes into head, hands and feet (`air`) |
| watcher | a man in a beige anorak with a carrier bag | nothing may ever be funny about him. His arms are longer with every `near` |

## Things

- **Stars**: three tempers by `id % 3` (sleeps, smug, grins). Eyes follow within 8.5 m. The halo and the beam ignore fog and never get thinner than a few pixels; `glow()` in stars.ts. `leave()` is the 1.5 s after being collected: horror, up, once round, finds that it likes it, and down into his hat.
  A stolen star is drawn `HELD_HIGHER` than the sim has it (it would sit on the thief's face), screaming at the hero.
- **Ghosts** (`ghosts.ts`): of the three stars with `data.elsewhere`, over their empty pedestals, for as long as the player is in a universe without them and has not got them. A star under a sheet: pale gold, see-through (real alpha), apologetic eyes, a tail that waves. A round:
  4.4 s at home (it sighs once, and looks at its feet), 1 s of looking the way it is about to go, one hop a universe (`wayThere`: `ux`, `uz` less the universe the player is in; +x is east, +z south; first x, then z), 1.5 s of being there, looking back and nearly smiling; then it fades, and fades in again
  over the pedestal. `momentOf` is the timetable; both are pure and tested, and so is that it never jumps while it can be seen. Over 9 universes away it shows the direction and does not arrive. One of it at any time, one draw call for all. Grows with distance, its eyes most of all; no halo, no beam, no shadow, for it
  cannot be collected; thins out in front of the lens and where the hero walks through.
- **Coins**: one draw call, those within 95 m.
- **Crates**: every tenth has a face, alarmed while anything but `idle`. A copy looks like any other crate; for its first second it is rubber (plop). A held one is where the sim puts it (62 in front of the hero, 62 up), which is where the hero's arms are.
  Ridden with `data.tired` > 0 it is drawn by `Strained` instead: every board on its own, bending and trembling, with a face on all four sides, sweating (render/effects.ts). Once it gives in and sinks (`tired` 1, going down) it is perfectly still, eyes shut.
- **Cannon**: a toilet. The cistern leans back by `data.pitch`, so its face looks along the shot; while `loaded`, a squirt shows the first 24 ticks of the flight (`power` + stored speed, gravity 4).
- **Platforms**: `levelMeshesToObject`, one draw call each (two with glass in it).

## Looking at it

In the real game with the real behaviour, moment by moment on one sheet: `ONLY=thief,belly node tools/look.mjs tools/people-reel.mjs` (gulper, thief, screamer0, screamer1, belly, watcher) and
`REELS="looper looperLife slider dancer swimmer vibrator orbiter flung unhinged cost" node tools/look.mjs tools/people-reel-six.mjs`. For anything else, `tools/sheet.mjs`: camera round somebody (`look`), put the hero somewhere, force a state, many pictures on a sheet.

## The other six: looper, slider, dancer, swimmer, vibrator, orbiter

Same plumbing (`castAs`), clothes in `people/three-wardrobe.ts`: `strandBones` + `strand` (anything that dangles: tie, whip, feelers, price tag), `hoops` (level rings on one bone: caps, collars, hats), `torus`, `headBand`, `skirt`,
`trouserLegs`, `flipper`, `epaulettes`, `pipeHat` (with the kit's `hatBones`), `frontOf`.

| | who | what to keep |
|---|---|---|
| looper | a believer in magenta lycra: helmet with a reversing light, bicycle flag, lemon seat with chevrons | **The game's only tutorial.** Uses the hero's own `P.crouch` and `P.bumFirst`, so change those and he changes too. The first 18 ticks of `blj` are the crouch. One `talk` event = one hop: it counts `hops` (bigger seat, happier face: `delight`), re-poses and squashes. Flat colours and few of them: at 60 m he is 12 pixels tall. The level gives him `scale: 1.5` for the same reason. `launch` ends as a ragdoll when he meets a wall (`hurt`) or the floor |
| slider | a shop-window model on a chrome stand, price still on | six pages of a catalogue in `POSES` (3 lies on his side, 5 stands on his head: `pivot` and `over` turn the whole pose). Joints never move between snaps. The blow of `shove` comes with the `shove` event (tick 5); before it he only leans back and is looked at. The head turns alone (`headAlone`), up to 175 degrees |
| dancer | an undertaker | eight functions in `DANCES`, driven by `beat`; `n` counts beats since the dance began, most work in fours. Nothing in between: held, then snapped. `freeze`: 0.34 s in the exact pose he was caught in, only the head moves; then hands folded. Every 4.2 s one leg forgets itself for four beats |
| swimmer | a matron; her cap is a fried egg from in front | `crawl()` turns `stroke` into arms; breathes on the right between 0.12 and 0.42. `look` is written for its 85 ticks: caught, leans on the edge of a pool that is not there, shakes the head from 0.9 s, sighs at 2.1 s |
| vibrator | a man in a bee costume | stands nose to the rock, so his face is on the back when somebody is there (`faceAbout`). `strain` under 0.7: fits and rests (`fit`); above: no rests; from 0.9 the face is at peace and only the face. The pressure looks for a way out: `PARTS` swell in turn, the belly all the time. From 0.3 s into `fly` he is happy |
| orbiter | an airline captain | the tie runs over the shoulder and flaps by itself (bones `tie1`..`tie5` in `frame`), because wind alone would press it flat. Lights: red on his left, green on his right |

`unhinged` is more of the same, in the same colours: looper head, hands and pace; slider turns the page five times in two seconds; dancer a quarter turn on every beat; the bee needs a fifth of the time (sim); the captain is a propeller; the watcher watches from a neck six times as long.
