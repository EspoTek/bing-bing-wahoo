# Glitch design

What the engine really does. Owned by `src/sim/`: when a number changes there, it changes here. Level, audio, art and route agents rely on it.
"Window" = how many ticks early or late an input may be. A tick is 33 ms. Speeds are units per tick.
Everything here was measured in the headless sim with sloppy hands (8 presses a second, a quarter of a beat early or late); there is a
test for each in `tests/sim/glitches.test.ts`.

What one sees of a glitch is what it does to him and to the things around him: his face and limbs (`src/character`), the camera, dust, sparks, rubble and lines in the air (`src/render/effects.ts`, a
burst for each). The picture itself never breaks. Faster than about 430 the world is drawn out into streaks, first at the edges, from about 5,000 all of it, with him sharp in front (`src/render/rush.ts`). Another universe looks like home.

## The honest moves, for scale

| | height | distance | |
|---|---|---|---|
| jump | 242 standing, 338 running; a tap about 100 | 800 at a run | press again within 8 ticks of landing: |
| double jump | 364 standing, 480 running | 960 | and again, at 20 or faster: |
| triple jump | 630 | 1,120 | |
| backflip, sideflip | 512 | sideflip 880 | |
| long jump | 195 | 1,100 (1,200 at best) | crouch and jump in either order, within 3 ticks |
| wall kick | 62 up; 52 for later ones | 24 to 32 away | climbs a shaft up to about 900 wide. Kicks have to alternate: off the same wall again 26, 13, 6, with skidding feet and a squeak instead of the spring. None off ice or anything slippery |
| dive | | +15 speed, up to 48 | 700 from the top of a running jump, then a long belly slide |
| ledge grab | ledges 65 to 172 above the feet | | so the highest honest ledge is about 800 (triple jump and grab) |

Taking off from anything too steep to stand on, slower than 60, is a **steep jump** (or a dive): the uphill part of the speed is gone, 12 downhill is
added, the body faces downhill and the stick has a quarter of its pull. So nobody climbs ice by mashing. Faster than 60, on `surf`, or in a backwards long jump: no such check.

Runs at 32 after 15 ticks, stops in 12 (145 units), turns 90 degrees in 7, reverses in 20.

Fingers may be a tenth of a second early or late, and it still comes out as it was meant (`node tests/sim/fingers.ts` prints the table, `fingers.test.ts` holds it):
- jump up to 4 ticks before landing or touching a wall, and up to 3 after running off an edge; the next jump of a chain up to 8 after landing.
- Crouch up to 3 ticks AFTER jump is a long jump on the run and a backflip on the spot, as high as if it had come first (a late long jump a little higher). From 4 on it is a ground pound. Attack and crouch in either order,
  or at once, is a slide kick, not a dive and a pound.
- On the run (10 to 48), a press of crouch within 3 ticks of landing, or lower than 110, is for the landing: so jump, crouch, jump is a jump and a long jump. Standing still it is a pound, and faster than 48 it is the brake, always.
- Stick back and jump on the same tick, or up to 10 later: a sideflip.

## Emergent (they come from how the engine works; nobody scripted them)

**blj**. Long jump, hold back, keep pressing jump with crouch held. Each long jump multiplies speed by 1.5, and only POSITIVE speed is capped
(at 48). The air takes 1.4% per tick from backwards long jumps, so what matters is how soon the next landing comes. A press up to 4
ticks before landing counts.
- *Stairs, up-slopes, low ceilings, lifts going up, glue:* a landing every 3 to 5 ticks, about x1.4 per jump, x1.5 per wheel notch. From a
  walk to 250 in one flight of 40 steps (about 2.5 s). The flight is over sooner than the growth, so length of stairs is what limits it.
- *Something solid behind as well:* negative speed ignores walls. It neither stops nor bonks, nor slides along the wall if that is within 28
  degrees of straight behind: it just stays there and grows. Low ceiling + wall:
  5,000 in 8 s. Glue: 10,000 in 3 s.
- *Flat ground:* +5% per jump, forever. In the open the ground runs out first; against a wall, 200 after 25 s, 1,000 after 50 s, 11,100
  after 87 s. Patience works anywhere.
- *A lift going up* catches up with whoever jumps backwards on it: a backwards long jump does not take the lift's own speed along.
- *How it stops:* press crouch again in the air (more than 110 up and 3 ticks from landing, 4 ticks after the jump): a ground pound, and that is that.
- *How it starts:* hold back while long jumping; positive speed is not multiplied then, it drains until it is negative. Or simply hold crouch and mash
  jump: the backflip already goes backwards (-16) and the next jump is a long one.
- Glitch event from speed 48 backwards, power = speed / 100. No limit. See `overflow`.

**tunnel**. Quarter steps are not swept. A quarter step that is longer than the wall is thick plus 50 (the player's radius) goes through, always, wherever
it started from: speed > 4 x (thickness + 50). Paper (one sheet) 210, 20 thick 290, 50 thick 410, 100 thick 610, 200 thick 1,020. Slower than that, a wall is a wall. Ceilings the
same way, at vertical speed 200: a jump at speed 700 or more. Ending up inside something solid is refused: the engine counts
the fronts and backs of triangles crossed on the way, so solids need complete sides, and overlapping is fine.

**upwarp**. A quarter step whose destination has a floor up to 100 above the feet snaps up to it: up to 400 of height per tick. Rises over
100 are tried again with half the step, and half of that, so steep things are climbed slowly instead of not at all, however fast somebody comes: 15,000 into the mountain is up the mountain in three ticks, and then up into the sky. Event from a 40 rise at speed 60.

**parallel**. Collision wraps every PU = 32768. The level ends at +-15000 with an invisible inward-facing wall, then 2768 of nothing until the next
copy. A quarter step on to nothing is refused, so crossing takes more than 2,768 per quarter step: speed above about 11,300 from the very edge.
Diagonals work too, and so does going back. Entities are in every universe, except stars that belong to one.

**ledgeMagnet**. Above speed 60 hands close on ledges as far ahead as three ticks of movement, and as far UP as six: at 100 a roof 370 away and 770 over the feet, at 300 one 970 away and 1,970 up, at 1,000 three thousand away and six
thousand up. Whoever flies at a building is stuck to the edge of its roof.
- *It takes* the stick pointing at it, no crouch, and falling or nearly (vertical speed below 12). It has to be on a wall that the player would otherwise hit: over it, or low enough on to it to land there (within 100), and nothing happens.
  A ground pound never does it: that is the brake.
- *Hit a wall too fast* (head on, above 60): five ticks flat against it for a `firstie`, and then, with the stick still at the wall, the edge of its roof, if it is within that reach. Otherwise limp.
- *The speed is not lost:* jump within 20 ticks and all of it is back, from the top of the ledge, wherever the stick points except back. Meanwhile leaning on the stick does not climb up; after that it does. (An honest grab: 12 ticks, and
  only what was faster than 40.)

**Jump height**. Every jump adds 0.25 x |speed| up to speed 400, and grows with the square root after that. No cap. Letting go of
jump early cuts it, at any speed, so a tap is always a low hop.

| speed | 100 | 200 | 300 | 500 | 1,000 | 2,000 | 11,000 |
|---|---|---|---|---|---|---|---|
| height | 595 | 1,100 | 1,770 | 3,500 | 8,500 | 19,000 | 43,000 |

Running or sliding up something and off the end of it is a ramp: up at 0.8 of the climb, at most 0.4 of the speed.
(Backflip, sideflip, triple jump and wall kick count only the speed above 32; long jumps are always 195 high.) Falling from above 3,000 is
faster than 75 the higher it is, and above 10,000 gravity itself grows, so nobody waits. The same goes for coming down in any other way (sinking while air-swimming, on a crate, along a wall): from 10,000 over the floor
upwards all of them get faster with height. Above 30,000 the sky is thick and takes 5% of the way up per tick, and nobody falls faster than 32,768, the largest number there is (see `overflow`): so whatever somebody did to
get up there, a cannon included, they are down again in about half a minute.

## Scripted, but honest (small deliberate mistakes in the state machine)

**signFlip**. Anything that re-aims the player while speed is negative takes |speed|: a dive, a wall kick, a slide kick, a rollout, falling into deep water.
With the stick held, it goes where the stick points, any direction at all. (With positive speed a dive turns by 50 degrees at most.) Turning
around on the ground keeps the sign. A dive or a slide kick up to 8 ticks after landing has all the speed that landed, if that was more than 48: letting go, looking and pressing something else takes that long.

**firstie**. Wall kick within 5 ticks of touching the wall: keep all speed and add 20%, 62 up. Later: an ordinary wall kick at 24 to 32. Wall kicks need crouch
released. Hitting a tall wall head on above speed 60 leaves the player flat against it for those 5 ticks; no kick, and it is a ragdoll. A shaft 1,100
across is out of reach of ordinary kicks and gains height with firsties: 3,000 up in about 5 s.

**poundStorage**. Ground pound (crouch in the air), then attack: it becomes a dive, and half the fall speed (22 at least, more the longer it has been falling)
is stored. Next jump of any kind, rollout included, gets twice what is stored. Stacks: crouch, attack, crouch, attack. Each round costs about 65 of height. Stored
before a standing jump: once 970 high, twice 2,200, three times 3,900, five times 8,700. Grabbing a ledge in the first ticks of a pound stores too. A ground pound that
lands throws it all away, all speed included, whatever it lands on: floor, slope, ramp or water. (Not a trampoline: that pays it back, and throws 0.9 of the impact upwards, 110 at least.) It is the only brake there is.
Diving into a crate at speed takes it along: hands close on whatever is in the way this tick.

**airSwim**. "Swimming" is cleared by touching ground, not by leaving water. At the surface, jump is an ordinary jump. But dash (attack) up through
it with jump held, or swim out of the side or top of a waterfall, and it goes on in the air: jump up (8 a tick, 14 with dashes), crouch down,
otherwise sinking at 1.8. Walls do not end it. Floors do.

**propFly**. A crate in the hands is still a floor. Crouch in the air while carrying one, or press attack while standing on one, and hold attack: both
go up at 15 a tick, steering at 32, keeping any speed there was. Jump is a jump off the crate, which stays in the hands: crouch again, higher. Letting go of
attack sinks. Landing sets it down. Crouch again drops it. A crate gets tired: 300 ticks of lifting (4,500 up), the last 60 of them trembling, then it sinks at 6 a tick until it has stood on something. Jumping off and on again does not
rest it.

**cloneCrate**. Throw within 7 ticks of grabbing (mash attack) and the crate leaves and also stays. A bonk while carrying does it too. Up to 24
copies, then the oldest pops.

**pauseBuffer**. For 15 ticks after unpausing in mid-air the game believes in a floor, and the fall has stopped. Jump: a fresh jump, with all the momentum, next of
the chain (so double and triple). With crouch held it is a long jump, and a blj does not need the ground either. Four times in one flight; every further jump is half as high as the one before, until ground, water, a ledge or a trampoline.

**cornerPop**. Lean into a corner where two walls meet at less than about 100 degrees. The body shakes harder and harder for 40 ticks (sooner with
speed), then it all comes out upwards; under a low roof, sideways. 1,700 high just leaning, 3,000 to 5,000 when hammering any button meanwhile.

**slopeInvert**. Crouch-slide uphill (any slope of 3 degrees or more, up to 78 degrees off straight up it) while holding the stick back (anything more than sideways): friction has its sign the wrong way round, +2% per tick and no gravity.
30 becomes 100 in 2 s and 200 in 3 s.

**ragdollCancel**. A head-on hit above speed 60, or a ceiling at more than 80 upwards, goes limp: a ragdoll that keeps bouncing. Jump within 5 ticks of a bounce (off
floor or wall), or press up to 5 before it, and stand up out of it with the speed from before the bonk, in the direction of the stick. Hitting a ceiling turns
upward speed into that speed.

**tposeGlide**. Crouch, attack and jump pressed within 5 ticks of each other in the air, in any order. Gravity divided by eight, fall limited to 22, speed never decays (18 at
least), turning 1.6 degrees per tick. Jump, crouch, attack or touching anything ends it. From 2,400 up it lasts 3 s, from 6,000 5 s.

**airStrafe**. In the air above speed 48, holding the stick 44 to 100 degrees off the direction of travel, and turning to keep it there: about +1.3 a tick at first, more with
speed. Sideways it turns, straight ahead does nothing, back brakes. A long jump is fast enough to begin.

**bhop**. Jump pressed up to 4 ticks before or 3 after landing: no friction, no soft cap. (Running above 32 loses 1 to 1.5% per tick.) With `airStrafe`, from one long
jump: 90 after 2 s, 190 after 5, 450 after 10, 1,500 after 20.

**surf / surfBoost**. `surf` surfaces always, and anything steeper than 50 degrees at speed above 45, are never landed on: slide along with no friction, gravity
feeding speed. Arriving at more than 60 (sideways) costs nothing either: a slope turns the speed along itself, all of it, so head on into a
steep hill means straight up it. The stick turns the velocity within the ramp: hold into the slope to stay up. Leaving it with the stick away from the slope adds 10%.

**npcStorage**. While something holds the player (gulper, screamer, cannon) their old speed is remembered and grows by 3% per tick for up to 110 ticks (x25). Every press of a button adds 5%, and 3 for each press before it.
Release pays all of it on top of the holder's own push, up to 32,768 altogether: that is what a cannon gives after some 50 presses, and more do not help. Gulper and screamer count nothing for somebody who only walked in.
- *Gulpers are ticklish.* In there every kick (any button, or wrenching the stick about) is worth 15 times the number of kicks so far, and 3 ticks more of being chewed. More than 14,000 does not fit into anybody: out it comes at once.
  From a walk that takes about 20 kicks, three seconds of panic, and 14,000 is what it takes to leave the universe (`parallel`). Nobody is spat out faster than 110 upwards: the more there is in them, the flatter they fly.
- So whoever walks into the one at the south edge of the concrete and hammers anything at all, 6 to 8 times a second, is in another universe 19 times out of 20 (`node tests/tas/gulped.ts`), a third of them in the next one. Whoever waits
  falls into the sea 3,600 further south, always in the same place. For 4 ticks after being spat out (10 after a `cornerPop`) buttons do nothing, because whoever was hammering still is.

**overflow**. A component of velocity beyond +-2^15 (32,768) wraps like a bad integer: comes back as something large the other way. Forward again, by the way. It is where a blj ends that goes on after the hill behind it has given way (at
about 18,600): 21,000, 31,500, 47,000, and 18,000 the other way.

**After every star**: `sim.unhinged`. Jumping works in mid-air as often as you like, and every window above is three times as wide.

**Never stuck**: four seconds of trying without moving, with every direction blocked, and the game throws the player out through the wall as a ragdoll. Eight, if there is room to jump but the jumps lead nowhere.

## Chains the world should make possible

1. Stairs `blj` -> dive (`signFlip`) -> long glide over the whole island (`tposeGlide`).
2. Flat `blj` -> `tunnel` into a sealed house -> out through the roof (jump height).
3. `airStrafe` + `bhop` down the hill -> `ledgeMagnet` on the castle -> `firstie` chain up the shaft.
4. Lake -> `airSwim` up to the floating islands -> `poundStorage` -> sky.
5. Crate `cloneCrate` staircase, or `propFly`, to the top of the concrete tower.
6. Surf ramp -> `surfBoost` -> gulper (`npcStorage`) -> spat across the edge of the world (`parallel`). Or just the gulper, and panic.
7. `cornerPop` -> bonk on the ceiling -> `ragdollCancel` -> sideways through the wall.

1, 2, 4 and 7 are tests (`tests/sim/chains.test.ts`).
