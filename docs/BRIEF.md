# BING BING WAHOO: the brief

This file is the source of truth. The owner's words come first; everything under them is our reading of them.

## The owner's request, verbatim (2026-12-23)

> Create a game called "Bing Bing Wahoo". It is a 3d platformer with incredibly janky graphics and glitchy
> controls, by design. The aim of the game is to chain together batshit insane glitchy moves to traverse
> across a 3d environment. This is not revealed to the player (they are just dumped in single latge-ish a
> world like a banjo Kazooie level and need to collect stars - as in literally dumped, no intro text at all)
>
> Graphics wise, we want the weird animation like the old rubberfruit gmod/tf2 videos, as well as eggnog.
> For the controls it should be smooth and acrobatic like Super Mario 64 but with deliberately introduced
> bugs (including BLJ). We want to turn the speed running bugs from those old games up to 11 (or higher!) -
> especially super Mario 64 inspired.
>
> [...] make the game with a team of Opus 5.6 subagents.


## The owner's feedback after playing, verbatim (2026-12-23)

> Ith the graphics, I don't want the actual glitching out in terms of things like disappearing. Weird geometry is perfect but,
> for example, the colours turning weird and the music slowing down is not what we want. It's supposed to look janky but not
> actully broken. It's an homage to broken speedrunning strategies, not bugs in general. Give us a CRT filter instead.

What that rules out and in (this outranks anything older in this file or in any README):

- **The glitches are in the MOVEMENT.** The picture and the music never malfunction. No screen damage of any kind: no tearing, no negative, no wireframe, no
  colour cycling or draining, no after-image windows, no macroblocks, no VHS noise, no missing sky, no hall of mirrors, no texture swapping, no strobing.
- **Janky stays:** low-poly weird geometry, PS1 vertex snapping and texture warp, low resolution, dithering, bad-JPEG textures, too much shine, sliding people,
  inflating body parts, stretched limbs, snapping poses, deranged faces, camera close-ups. These are the style, constant and deliberate.
- **Things do not disappear or fall apart.** The world, the sky, the hero and his parts are always all there, at any speed and in any universe.
- **Parallel universes look like home**, colours, textures, sky and sun included. That is what they are in the game this is an homage to. The only difference may be
  geometry: the further out, the coarser the vertex grid (floats running out of digits), never so coarse that it cannot be played.
- **Music plays in tune and in time, always.** No speeding up, slowing down, bending, stopping or breaking down because of glitches, speed, chaos or universes.
  Sound effects may be silly and physical (boings, squeaks, voices, the "bing" of a backwards long jump repeating faster and faster). They never imitate broken equipment
  (stuttering buffers, tape stops, bit crushing, drop-outs).
- **A CRT filter** over the whole picture, always on by default, with its strength in the options.

### About the animation, verbatim (2026-12-23)

> Ohhh, eggnog is eggdog. It was auto corrected

> Those screenshots don't look great. I wasn't wanting the ridiculous stretchyness but just the jank in the animations. Previous one was great.

The first reading of "eggdog" was a round in which bodies melted into eggs and sausages, swayed on the beat and grew to the clouds. The owner turned it down and it was
taken out again, all of it. What the reference means is the jank of the movement, and **the animation as it was before that round is the approved one**: don't add stretching,
egg shapes or growing, and don't rework the animation without being asked.

### Publishing it, verbatim (2026-12-23)

> Can you also publish it to bingbingwahoo.56bits.com.au, with a recommendation that people use gamepad?

> Can you just make it a splash screen, a couple of seconds long, before dropping him in?

So the site opens on BEST WITH A GAMEPAD (`src/shell/splash.ts`) for about two seconds, or until something is pressed, and then he falls out of the sky as always. It is the
only exception to "no intro text", it is about hardware and not about how to play, and the Steam version doesn't have it.

## What that means

1. **The secret is the game.** The player is dropped into a world and sees stars. Some can be walked to. Most
   cannot be reached by any honest move. The player finds out, by accident and then on purpose, that the
   physics is broken and that breaking it harder is the way to get anywhere.
2. **Never tell them.** No title screen, no intro, no tutorial, no hints, no tooltips, no glitch names on
   screen, no achievements, no signs with advice. The world may *show*: an NPC in the background who does
   backwards long jumps up a staircase for ever says everything without a word.
   The only words anywhere are in the pause menu (plain settings and a plain list of buttons), and the site's splash screen.
3. **The base controls are genuinely good.** Tight, smooth, acrobatic, SM64's full move set. The jank is on top
   of excellent movement, never instead of it. Input is never dropped or delayed; the glitches are things the
   player *does*, not things that happen to them at random. The same input gives the same result every time.
4. **The bugs are turned up to 11.** SM64's glitches are the starting point, not the ceiling. Every glitch
   feeds the others: speed made by one is spendable by all. The best moments are chains
   (stairs BLJ -> sign flip -> wall kick -> surf -> through a wall -> into a parallel universe).
5. **It looks incredibly janky, on purpose, with craft.** Think a cursed 2008 Garry's Mod machinima running on a
   PlayStation 1. It must look like a specific bad thing made by someone with taste, not like an unfinished
   three.js demo. The world stays readable: the player can always see where they are and where the ledges are.

## Style reference: RubberFruit-era GMod/TF2 animation

From the wikis about RubberFruit's videos (Painis Cupcake, Heavy's Pizza Song):
- "Deranged animation" made with GMod's **Inflate tool** and the high-res TF2 face models: single body parts
  blown up like balloons or shrunk to sticks, changing in mid-motion.
- Stop-motion **puppeteering**: poses are held rigid and then *snap*; characters **slide along the ground**
  without walking; they rotate about odd axes; limbs lag, overshoot and jitter; low, uneven pose frame-rates.
- **Extreme face-posing**: eyes pointing different ways, eyes growing, mouths far too wide, slasher smiles,
  brows leaving the head, cheeks inflating; then an instant switch to **drop-dead serious**.
- **Random events**: people get swallowed whole, punched across the map, inflate, vibrate, dance for no reason,
  shout one word in your face and slide away, "cackling like a lunatic".
- One continuous take, no cuts. Comedy from timing: a hold that is slightly too long, then violence.
- Ragdolls: limp bodies that fold wrongly, spaz against geometry, and stretch.
- Music with the feel of N64/SNES platformers.

"Eggnog" was autocorrect for Eggdog, zamsire's Source Filmmaker shorts. Only the jank of the movement is meant; see "About the animation" above.

**Original characters only.** No Nintendo, Valve or Rare characters, names, logos, sounds or textures. Evoke the genre;
copy nobody. The hero is ours: see "The hero" below.

## The hero

A squat, lumpy, middle-aged bootleg-mascot of a man. Big potato head, a nose like a thumb, a moustache like a wet
broom that has its own physics, wide-set googly eyes that rarely agree with each other, tiny legs, huge hands (four
fingers), a high-vis orange vest over a stained singlet, too-short teal shorts, one sock, a traffic-cone hat. Nothing
like a red-capped plumber. He makes noises like "bing", "bing", "wahoo", all of them slightly wrong.
Readable at a distance: orange vest + cone silhouette, the most vivid thing on screen.

## Controls

| | Keyboard / mouse | Gamepad |
|---|---|---|
| Move | WASD / arrows | left stick (analogue) |
| Camera | mouse (pointer lock after a click), Q / E | right stick |
| Jump | Space, **mouse wheel** (each notch is a press: the old bhop bind, which is also what makes silly BLJs possible) | A / B |
| Crouch / pound | Shift, C, right mouse | LT / RT / LB |
| Punch / dive / grab | J, F, left mouse | X / Y |
| Pause | Esc, P | Start |

Not Ctrl for anything: Ctrl+W closes the tab.

## Architecture

TypeScript, three.js 0.188, Vite, Vitest; builds to one self-contained `dist/index.html` that works from `file://` and
offline. No assets on disk: geometry, textures, sound and music are all made in code.

- `src/contracts.ts`: the types everything shares. **Read all of it before you write anything.**
- `src/main.ts`: boot and loop.
- `src/sim/`: physics, player, glitches, entity behaviour. Deterministic; no DOM, no three.js, no `Math.random`, no clock.
- `src/level/`: the world as data (collision + drawable geometry from the same definitions). Pure; runs in Node.
- `src/render/`: scene, materials, textures, sky, water, particles, and the television: small picture, streaks at speed, CRT.
- `src/character/`: the hero: mesh, face, animation, floppiness.
- `src/npc/`: looks of every other entity.
- `src/audio/`: Web Audio synthesis: effects, voices, music.
- `src/shell/`: input devices, camera, HUD, pause menu, saving.
- `src/tas/`: scripted routes that prove stars can be collected.
- `tests/`: Vitest. `tools/look.mjs`: headless browser with a manual clock (read its header). The rest of `tools/`: pictures and probes of the level, contact sheets, camera and
  frame-time numbers, hashes for refactors; each says at its top what it does.

Each module's `index.ts` is its front door: `main.ts` and the other modules use what is exported there. What the sim and the looks must agree on in numbers (sizes, how long
something takes, how many there can be) is in `contracts.ts`, once. Arithmetic that more than one module needs is in `src/math.ts`.

### The numbers (SM64's, in units per 30 Hz tick, as a starting point)

Player 160 tall, radius 50. Run 32/tick (soft cap, walking accelerates towards it). Gravity 4/tick², terminal fall -75;
jump 42 + 0.25·v, double 52 + 0.25·v, triple 69; backflip 62; sideflip 62; long jump 30 up, forward speed ×1.5 (cap 48
FORWARD ONLY), gravity 2; wall kick 62 up (52 in later tricks), min 24 forward; dive +15 forward; ground pound -50. A
held jump goes higher, a released one is cut. A single jump clears about 220 units at a run, double ~340, triple ~600,
backflip ~480, long jump about 1100 far. Ledge grab at up to about 160 above the feet. Fall damage doesn't exist; there
is no health and no death. Falling out of the world drops you back in from the sky.

## Glitch catalogue

`GlitchId` in contracts.ts names them. The heart of it is that the engine reproduces SM64's *reasons* for glitches:

- Four **quarter steps** per tick, each a discrete position test with no sweep. Fast things skip thin walls (`tunnel`).
- **One-sided triangles**, floors chosen as "highest below feet + 78", so clips and up-warps exist (`upwarp`).
- **No cap on negative speed**: `blj`. Stairs, slopes, low ceilings and platforms going up all work; mash jump.
- Collision coordinates **wrap every 32768 units**: `parallel`. The same world repeats for ever, and looks the same; only
  its corners get a little coarser with distance. Between the level's edge and the next universe is nothing at all, and a quarter step that
  would land on nothing is refused, so you can only cross by moving more than the gap in ONE quarter step.
- Jump height grows with speed and has no cap, so horizontal speed is height.
- Speed changes sign without changing size (`signFlip`).

Then the additions from other cursed engines: Source air-strafing, bhopping and surfing, HL2 prop-flying, OoT-style
storage, MMO air-swimming, pause buffering, ragdoll launches, a T-pose state with no gravity, animation-cancel storage.

Design rules for glitches:
- **Discoverable by accident.** Each one must be something a person mashing or panicking will hit within the first
  half hour, somewhere in the world, and then think "wait, what?".
- **Learnable.** Deterministic, with a generous window (3 to 5 ticks where SM64 has 1).
- **Chainable.** Output of any glitch is a valid input to the others. Nothing resets speed unless the player asks
  (ground pound landing is the emergency brake).
- **Loud.** Each emits a `glitch` event; sound, face, body, camera and dust react, never the picture as a whole. Never text.

## The world

One continuous large-ish island, Banjo-Kazooie in shape: a hub with distinct districts you can see from each other,
vertical, full of landmarks, short walks between curiosities. About ±12000 units across, up to ~9000 high. 30 stars:
about 8 honest ones that teach the ordinary moves, about 14 that need one glitch, about 8 that need chains, three
of those in parallel universes. The level is quietly built so that glitches happen by accident: a long staircase under
a low arch next to the start, paper-thin walls with a star visible behind them, suspicious corners, surf ramps.

## Working rules for every agent

- Each folder has one owner at a time. Need something changed elsewhere? Say so in the report. `src/contracts.ts` may be added to; what is in it is not renamed or removed in passing.
- One browser at a time, through `node tools/look.mjs` (it queues on a lock). Batch many shots into one script. Prefer headless Node checks
  (`npx vitest run tests/yourfile.test.ts`, or `node yourscript.ts`: Node 26 runs TypeScript directly).
- Put look scripts and scratch probes in `shots/` (ignored), not in the source tree. One that others will want goes to `tools/`, with a header, and replaces something there.
- **Look at your screenshots** with the Read tool. A path is not a look.
- **Errors propagate.** No swallowing, no silent defaults, no `?? 0` to keep things quiet. Unknown ids throw.
- One way of doing each thing. No dead code, no unused options, no fallback paths.
- `npx tsc --noEmit` is clean.
- Write a short `README.md` in your folder: how it works, the state names and data fields others need, tuning knobs. Keep it
  current as you go, so a fresh agent could take over from it.
- Finish the job: everything your brief lists exists and works before you report. Report plainly what you verified and how,
  what you did not verify, and anything another module must know.

## Decisions

- `pauseBuffer` and `propFly` alone reached most stars, which made every other glitch pointless. They now get tired: four full pause jumps per flight, then
  each half as high as the last; a carried crate lifts for 300 ticks, then sinks until it has stood on something. (`unhinged` lifts both limits.)
- `overflow` is at 2^15 (32,768), not 2^20, which nobody could ever have reached.
- The pause menu lists plain buttons only. Nothing in the game names or hints at a technique in words.
- TAS routes are walkthroughs, so they exist in development only; the built game does not contain them.
- LEAVE and Q in the pause menu exist only when there is somewhere to go: in the program that Steam starts (`desktop/`, `#desktop`), where it closes the window, and when the
  game was opened from Omarchy's Game Vibes launcher, which passes `#palette=` in the address. A browser tab with
  some history is not a launcher, and Q is also the turn-the-camera key.
- Star hints (the routes) live in `docs/LEVEL.md`, not in the level data: the built game must not contain a walkthrough.
- The only plain words outside the menu: if the game cannot start, one line says why (`src/shell/failure.ts`), and a damaged save can be deleted with one button.
- A wall kick that is worth less looks and sounds like it (soles skidding, a squeak): people thought they were being ignored.
- Steps up to 78 high are walked up everywhere: a kerb that stops people is an ordinary bug, not one of ours. All 30 routes work with it, 5 of 5 hands.
- Early pacing matters: a beginner who only plays honestly should have about three stars within the first ten minutes.
- The CRT is Timothy Lottes' public-domain filter, on at 0.6. The number of lines follows the window (about 360; 240 at 1280x720), whole pixels per line, so that nothing beats. Counters and menu go through the tube as well.
- At absurd speeds the world is drawn out into streaks of its own colours with him sharp in front, because the bare frames would flash six times a second (`tools/flash-meter.mjs`).
- The sea goes on for ever and the other islands stand in its haze, always: the edge of the world used to look like a missing piece.
- An option that is gone (SCREEN DAMAGE, `glitchFx`) is ignored in old saves.
- Nothing in the level wears a missing-texture checker any more, for the same reason: it says "broken".
- The camera keeps him on a short leash at speed and comes closer when the island is only streaks, so that he never leaves the picture.
- The band follows where the player last stood, not where they fly: a big launch used to switch to a slower band, which sounded like the music slowing down.
