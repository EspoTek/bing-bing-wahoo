# The island

What is where, why, and how each star is meant to be got. Owned by `src/level/`; how the code works is in `src/level/README.md`.
Player-facing text: none. How each star is got is written down HERE and nowhere else: the level data goes out to the players with the game, and says nothing (a test sees to that, and that every star has a line in the tables below).

Units are cm. +X is east, +Z is SOUTH, so the mountain (north) is at negative z. Sea level 0, sea bed -1600, barrier walls at +-15000.

## Map

One letter is 400 x 800 units; north is up. `~` water, `.` beach, blank under 800, `-` under 1600, `=` under 2700, `#` higher. `@` the spawn.

```
~~~~~~~~~~~~~~~~~~~~~  ~~~~~~~~~~~~~~~.~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~   ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~~~~~~~~~..  --=-=-= .......~~~~~~~~~~~~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~~~......   -======-----   .....~~~~~~~~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~....    ---===#=#=====----     .....~~~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~...       --====########====--       ...~~~~~~~~~~~~~~~
~~~~~~~~~~========     ---===###########==--     ---=-.  ~~~~~~~~~~~~~
~~~~~~~.==========e===-=====#########a#==##    -=======##g##~~~~~~~~~~
~~~~~~~==d=============#c#--###########=###  #-===##########~~~~~~~~~~
~~~~~~======= ============--===#####=####--##h====##f##==== ~~~~~~~~~~
~~~~~~~=============== -==--=============--## -=i=========-.~~~~~~~~~~
~~~~~~.===============  --- --==-----------==   ===-=====-..~~~~~~~~~~
~~~~~~.-============ -       --           ==     -----     ..~~~~~~~~~
~~~~~~-========                     -   =-      --          .. ~~~~~~~
~~~~~ -==#=#===-                      -b                     ..~~~~~~~
~~~~~===========-------         =     -     -            -   ..~~~~~~~
~~~~=============- -        -    B                    j=   -  ..~~~~~~
~~~~==-=========- =z    ===-----   C                 -   k -   .~~~~~~
~~~~==~==========             -        #xA -- -        lm   -  ~~~~~~~
~~~~~~~~=====~~==        ---        y     -- --       --   -   ~~~~~~~
~~~---~~.   ~~~~~~ -     #               ####         ---     ~~~~~~~~
~~~~--~~~.  ~~~~~~~~w#~      ##     @-   -#     --          == ~~~~~~n
~~~ - ~~~~   ~~~~~~~~  ~             #            D       ..  ~~~~~~~~
~~~~~~~~~~    ~~~-~~~~~~~                                 ..~~~~~~~~~~
~~- ~~~~~~   ~~~~~~~p~~~~                 -      =q== =    .~~~~~~~~~~
~ - ~~~~~~  - ~~~~~~~~~~~                        ==#####    ~~~~~~~~~~
~~ ~~~~~~~    -  ~~~~~--~                -       =######=   ~~~~~~~~~~
~~~ -.~~~~           -~~~     ==                  =####==   ~~~~~~~~~~
~~~~  ~~~~~~~~~~~..  -~~~--  -====        v                ~~~~~~~~~~~
~~~~  ~~~~~~~~~~~~~~.   -    -===s            ....      ~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~~~~~~.~~~.  ====   -    t#  ~~~~~~~~~~~~~~~~~~-~~~~~
~~~~~~~~~~~~~~~~~~~~~~~~~~~~         - ...~~~~~~~~~~~~~~~~~~~~~-r~~~~~
~~~~~~ o-~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
~~~~~    ~~~~~~~~ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~u=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
```
a nightcap, b slide, c upslide, d geode, e cleft, f terrace, g shaft, h belfry, i castle-north, j clocktower, k paper, l plaza-east, m plaza, n stack, o duck, p plughole, q nostril, r spat, s sack, t tower, u runway, v plinth, w toilet, x moon, y first, z nail, A mushrooms, B bait, C far-far, D grater

| district | middle | height | seen from afar as |
|---|---|---|---|
| meadow (hub) | 0, 600 | 400 | viaduct staircase with a gate, red mushrooms, fishing rod, record player |
| mountain | -300, -8300 | 400 to 8,800 | striped nightcap that droops, with a pompom; blue slide; ice chute |
| cave, under the highland | -7600, -6300 | 300 to 2,300 | brown cliffs to the north-west, fridge henge on top |
| castle | 7000, -6700 | 1,700 to 6,900 | grey castle, one very big hollow tower, one thin pink one |
| village | 8400, 700 | 650 | clock tower, pizza that turns, lighthouse behind |
| surf | -12500, 4000 | 800 to 2,500 | orange gutter under a diving board, pink, white and orange ramps in the air, giant duck at the end |
| lake | -6200, 5200 | 430, bed -720, drain -1,350 | waterfall, drowned spire, bathtub with taps |
| guts | 7300, 7100 | 430 to 3,300 | a sleeping head with trees for hair |
| construct | 700, 9000 | 330 | concrete tower, orange ramp, purple checks |
| sky | -5700, 3250 up to 2300, 700 | 2,980 to 9,700 | rainbow, floating lawns, cheese moon |

## The first ten minutes

Nobody is told anything, so the way from star to star has to be seen. What was done for it, and should be kept when things move:

- **From the mattress** (camera at the spawn) three stars are in the picture: `first` in the middle with five coins to it, `mushrooms` on the right over the top cap, `slide` far off on the hay. On the left the staircase, with `bait` between.
- **`first` stands on the way to the mushrooms.** Whoever has just taken it has the whole grove in the picture, two coins to the first cap (84 high: a step), a coin on every cap and one in the air where the next jump goes. Caps rise by 120 to 155, the last is 615 over the
  grass, low enough for its star to be in the picture from down here.
- **From the top cap** one looks along the road to the village: coins over the trampoline, along the road, to the plaza, with the light over the thief's star at the end of it.
- **From the plaza** two coins lead to the window boxes on the pink house, and up them to the roofs, the tower ledge and the clock tower's star. The alley next to it is the same way for people who kick walls.
- **From the pedestal in the hub** a trail goes north: up the mountain path, over the log, to the pond, where a gate with flags stands at the top of the slide. Another one goes from the stairs south-west to the jetty, over the water, and down to the plughole.
- **Trails lead to honest stars only.** The others have a coin or two where the trick begins, or on the line of flight.
- `node tests/level/eyes.ts x,z,yaw` lists the stars, lights and coins in the picture from a place.

## Stars

Floors, not star centres (a star floats 130 over its floor). **Every star has a route**: a scripted pair of human hands (`src/tas/`) that starts with the drop at the spawn, is given nothing, and ends with the star. "5/5" is how
many of five different pairs of hands got it, the time is the middle one of the five in seconds, retries included. `node tests/tas/sweep.ts` prints these numbers again, `tests/tas/routes.test.ts` runs each route once.
*closed*: none of run, jump, double, triple, sideflip, backflip, long jump or wall kicks gets there from the best nearby spots (`tests/level/routes.test.ts`). What honest feet can do at most, next to a wall that can be kicked: about 1,370 up
(triple jump 630, one kick 480, a weak second one, fingertips 172). Away from walls, or on ice, 800.

### Honest (9)

| id | at | route | got | s |
|---|---|---|---|---|
| first | 700, 549, 1700 | from the spawn, up the knoll | 5/5 | 4 |
| mushrooms | 2540, 1015, 715 | five caps, rises of 120 to 155, a jump each. The rims hold, so a jump that is made is made | 5/5 | 12 |
| plaza | 8680, 650, 640 | a thief takes it when somebody comes near; run them down, cut corners, dive | 5/5 | 18 |
| plughole | -5900, -1101, 5750 | dive to the bottom of the lake, down the drain. The bars over it are only to look at: straight up again | 5/5 | 18 |
| clocktower | 7980, 2531, -1120 | wall-kick up the alley between the two tall houses (or up the three window boxes on the plaza side of the pink one, a jump each, and over the alley), yellow roof, ledge, two loose beams on the plaza side, up between the corner posts | 5/5 | 24 |
| geode | -10040, 1420, -7360 | cave, round the lava, three crystals; or down the sinkhole | 5/5 | 24 |
| nostril | 6220, 1380, 5750 | up the tongue, off the pink pad (or up the tonsils, three double jumps) with jump held, lean out of the hole in the roof of the mouth, forward down the nose | 5/5 | 26 |
| slide | 1830, 1280, -2385 | mountain path, log over the gorge, frozen pond, through the gate with the flags, ride the ice gutter, fly off its end over the haystack. The gutter gets narrower towards the end, so that nobody comes off it crooked, and the star is on the near side of the hay. The hay is 885 high, upright and slippery. **Accident, kept:** in the crack between the hay and the loudspeaker (1330, 407, -1905) mashing jump comes out as sharp wall kicks (firstie): 16 of 40 mashers are on top of one or the other within 40 s, and from there it is a walk | 5/5 | 26 |
| terrace | 7060, 2980, -6350 | great staircase, bridge, two flights round the keep, then catch the thief on the roof: cut corners, dive. Half of all chasers fall off it once | 5/5 | 33 |

### One glitch (14)

| id | at | glitch | set-up | got | s | |
|---|---|---|---|---|---|---|
| nail | -6330, 1799, -300 | blj | hub stairs; the nail is on the line of flight, 2,100 past the landing at the same height. 90 to 350 fly through it, unaimed | 5/5 | 10 | *closed* |
| bait | -700, star at 1600, -1080 | pauseBuffer (or poundStorage twice, or a stack of crates) | hook 1,180 over the grass: jump, pause, jump, pause, jump | 5/5 | 9 | *closed* by numbers |
| runway | 1130, 1750, 13980 | bhop | long jump at the concrete, hop on every landing with the stick held off to one side and the other: 113 at the lip of the ramp after 2 s; 65 is enough | 5/5 | 12 | *closed* |
| upslide | -4240, 2420, -7150 | slopeInvert | ice chute, 30 degrees, 3,300 long; run in, crouch, hold back | 5/5 | 14 | *closed* |
| grater | 6140, 1996, 3660 | upwarp | sixteen ribs, 100 of rise to 80 of run. Every rib leans outwards and sheds whoever walks. Stand at the foot with your back to it and blj: from 100 up it is a lift | 5/5 | 11 | *closed* |
| cleft | -6475, 1620, -7960 | cornerPop | walls meet at 38 degrees, chimney of ice over the tip: lean into the corner, lean back on to the shelf | 5/5 | 23 | *closed* by the ice |
| paper | 8890, 656, -380 | tunnel | sealed house, walls 4 thick. Up the roofed steps behind it, backwards: the wall holds, and at 210 it does not. The porch in front (172 high) does the same. Much faster than that, and one is out at the front again | 5/5 | 37 | *closed* |
| tower | 3160, 3929, 10310 | propFly | 3,600 of smooth concrete, crates all round: grab, jump, crouch, hold attack | 5/5 | 24 | *closed* |
| shaft | 9080, 4620, -7880 | firstie | hollow tower, 1,200 across, half a floor 2,900 up: six or seven sharp kicks (each within five ticks of touching, each a fifth faster), the last one at the star. The walls to kick are the two striped ones, east and west; a bar is 200 high; the light is at the top, and the camera stands side on and stays there | 5/5 | 28 | *closed* |
| toilet | -5700, 2984, 3250 | airSwim | up the waterfall and out of the top, or dash up through the surface of the lake | 5/5 | 24 | *closed*: nothing below |
| stack | 13650, 1000, 3560 | tposeGlide | lighthouse top, gap in the railing, 2,900 of sea: long jump, everything at once, pound when it is underneath. (airSwim up the cliff works too) | 5/5 | 28 | *closed* |
| spat | 11750, 1080, 10900 | being eaten | gulper on the south-east shore (y 724) faces it. Walking in gives the arc that lands on it; with speed (npcStorage) or mashing it goes further | 5/5 | 28 | *closed* |
| belfry | 4150, 3580, -6790 | ledgeMagnet (at 90 to 130, by blj) | castle terrace: backwards under the awning, which is on the line, half a jump at the edge, 1,900 out and 600 up, and nothing but the stick on the tower: 500 before it, and as far below, the hands have the roof. Lean on the stick until it climbs | 5/5 | 30 | *closed*: 60 at least |
| plinth | 2945, 1190, 8990 | cloneCrate (or propFly) | column of ice, 860 high, one crate. Tap attack twice at it, eight times; backflip off anything that lies two high. A backflip off one crate ends 60 short | 5/5 | 26 | *closed* |

### Chains (7): `src/tas/chains/`

| id | at | chain | got | s |
|---|---|---|---|---|
| sack | -490, 950, 9760 | blank building: fire stairs, roof, indoor slide (holding forward gives 70), far wall, ragdoll; ragdollCancel on the tray with the stick to the east, across the pit, grab the shelf | 5/5 | 23 |
| duck | -10900, 1591, 12100 | diving board, down the gutter, three surf ramps (stick in to the slope, and away from it at the end: surfBoost), and through the star on the head at about 170 | 5/5 | 26 |
| moon | 2360, 9602, 700 | airSwim to the big lawn, then poundStorage x3 and jump | 5/5 | 41 |
| nightcap | 860, 8715, -7780 | in the cabin (tposeGlide if there is still a way to go at the end), back against the front wall next to the door: the eaves keep the jumps short, the wall holds until about 300. Out through it, hold jump: speed is height and the cone is a ramp; dive (signFlip) over the top with the stick at the deckchair | 5/5 | 92 |
| plaza-east | plaza, universe (1, 0) | glue under the castle hill: blj to 11,300, dive east (signFlip + parallel), pound to stop, walk to the plaza | 5/5 | 59 |
| castle-north | castle pedestal, universe (0, -1) | same glue, jump instead of diving: you leave backwards, north. Or surf -> gulper -> spat across the edge | 5/5 | 77 |
| far-far | hub pedestal, universe (3, 2) | parallel twice over, east and south, one universe at a time (more than 32,768 comes back the other way: overflow) | 5/5 | 142 |

The three parallel stars stand on pedestals that are empty at home: hub 0, 0; plaza 8350, 700; castle gate 5560, -5760.

## Where glitches start by accident

| glitch | places |
|---|---|
| blj | hub stairs (40 steps, gate with 200 to 440 of headroom), awning on the castle terrace, castle staircase (40 steps, points at the front door of the keep; the moat eats the careless; the man who does it all day keeps to the banister, so there is a lane beside him), village steps under their roof, cave passage (235 of headroom, uphill), lift at the castle |
| blj to silly speeds | glue: under the castle hill (8650, -3970), hill behind it, 11,300 in 4 s; against the blank building (-60, 8950), whose wall gives way at 440 |
| tunnel | paper house (steps behind it, low porch in front of it); three house fronts without houses at the west edge of the village; and three walls of paper at the end of a line where people are fast, each with something behind it (of those who go on mashing at the top of the stairs 33 of 40 go through, on both staircases; of those who let go, 4: `tests/level/routes.test.ts`): |
| | **the front door of the castle** (7000, 1700, -6000). It is painted on, it is thin, and the great staircase points straight at it. Behind it a parlour with a golden toilet for a throne and somebody next to it. Out again by cannon (270, through the door, towards the hub); most who come in fast are caught by it at once |
| | **a road tunnel painted on a wall** on the highland (-8890, 2335, -585), where the line of flight from the hub stairs over the nail comes down at 200 to 300. Behind it is a bathroom, and he is in the bath. It has a way out on one side |
| | **another one** under the high end of the runway ramp (1000, 330, 10700), for whoever hops along the concrete and misses the ramp. A large man (belly) lies behind it |
| ledgeMagnet | anything with a roof, for whoever flies at it above 60 with the stick held: the village alley most of all (its walls are 750 to 900 high, enough at 100). The belfry from the terrace; the loudspeaker beside the record player: whoever flies off the end of the ice slide over the hay with the stick held forward lands on top of it at 107, or has the hands on its edge |
| firstie | village alley (honest kicks turn into these by accident), castle shaft, cleft, the crack between the hay and the loudspeaker |
| cornerPop | cleft and its twin in the cave (somebody is stuck in that one) |
| slopeInvert | ice chute, ice slide |
| surf | the gutter under the diving board, which takes everybody (40 of 40 who just hold forward, jumping early, late or not at all; 37 of them go on to the first ramp: the same test); the ramps; every cliff, at speed |
| airSwim | waterfall, lake surface, bathtub |
| propFly, cloneCrate | construct (8 crates), 27 in all |
| npcStorage | gulpers in the restaurant, on the south-east shore, at the south edge of the concrete; cannons in the well and on the highland; the screamers, for whoever struggles |
| parallel | the gulper at the south edge of the concrete (-1150, 10620) looks at the end of the world. Walk in and wait: a splash, 3,600 further south. Walk in and hammer anything, 6 to 8 times a second: another universe, 19 times out of 20 |
| bonks for ragdollCancel | end wall of the indoor slide, keep wall behind the castle staircase |
| tposeGlide, poundStorage | anything tall: lighthouse, terrace, highland edge, the sky |

## Things that move

| platform | from | motion |
|---|---|---|
| record | 1500, 528, -900 | spins, 0.02 a tick |
| pizza | 7995, 1600, 1990 | spins the other way, 0.028 |
| gondola | -2450, 707, -3950 | up to the cabin at 4,010 and back, 230 ticks |
| lift | 8230, 1706, -6810 | up to the terrace at 2,976, into a low arch, 130 ticks |
| stone x2 | -6750, 360, -6350 and -7300, 470, -5750 | across the lava |
| lily x4 | the lake, jetty to island | bob |
| duck | in the bathtub | bobs |
| tooth | 6270, 910, 5790 | bobs through the bite |
| sofa | -1200, 4710, 3520 | between two floating lawns |

Cannons: at the bottom of the well (9150, 80, 1350), pointing back out of it and at the plaza; on the highland by the diving board (-10920, 2520, -1670), out over the sea; in the parlour behind the front door of the castle (7150, 1704, -6415), at the door.
Bottomless pits (surface `void`): the castle moat, and the hole in the hall of the blank building.

## People (30)

| who | where |
|---|---|
| looper x2 | small brick stairs at 3000, -2150; the castle staircase. Both in view of the hub, both half as large again as anybody else, so that it reads from the spawn what they do |
| thief x2 | plaza (star `plaza`), castle terrace (star `terrace`) |
| gulper x3 | restaurant kitchen; south-east shore, facing the star `spat`; south edge of the concrete, facing the end of the world |
| belly x5 | meadow west of the hub stairs (a pound on them throws over 2,000 up, so 2,500 away from the fishing rod); by the bath; in the mouth; on the lawn under the moon; behind the painted tunnel under the ramp |
| screamer x2 | village alley; the end of the cave passage |
| slider x3 | hub (between the spawn and the stairs, off every trail), frozen pond, concrete |
| watcher x7 | at a restaurant table; in the sinus; in the dark room; inside fridge henge; at a bus stop 3,850 up; next to the throne behind the front door of the castle; in the bath behind the painted tunnel |
| dancer x2 | in the cabin; at the piano |
| swimmer x2 | over the lake; among the lawns |
| vibrator | the twin of the cleft |
| orbiter | round the castle's big tower, 2,700 out, 3,500 up |

## Numbers

Drawn 68,300 triangles in 944 meshes (plus 1,700 on platforms); collision 41,500 (plus 1,000). Small round things are stood on as simpler ones than they are drawn.
Builds in about 0.45 s once warm, 1 s from cold (Node). 30 stars, 198 coins, 27 crates, 30 people, 13 platforms, 3 cannons.

## Beginners

`tests/tas/crowd.sh`: 60 simulated people who know nothing (walk to what is in their picture, follow coins, jump at what is higher than they are, and mash buttons when they cannot get at a star), 20 minutes each. Stars they had, the one in the middle of the sixty and the average:

| | after 5 min | after 10 min | after 20 min |
|---|---|---|---|
| now | 3 (2.5), honest ones 2 (2.4) | 3 (3.5), honest ones 3 (3.2) | 5 (4.7), honest ones 4 (4.1) |
| the same people on the island before the trails, 23 Dec 08:40 | 2 (1.9), 2 (1.7) | 3 (2.8), 3 (2.5) | 4 (4.1), 3 (3.4) |

50 of 60 have three honest stars or more after ten minutes (it was 31). These people never look for long and are good at catching thieves; a real first-timer was about half as quick (one star after 4 minutes, two after 18, on the old island). Which ones: `first` 60, `mushrooms` 56 (it was 9),
`plaza` 54, `plughole` 28, `slide` 24, `nostril` 18, and by accident `plinth` 7, `stack` 7 (airSwim), `spat` 5, `nail` 5, `runway` 4, `grater` 4.

This went off for so many of them:

| | |
|---|---|
| nearly everybody, most within seven minutes | firstie 60, tposeGlide 60, blj 59, airStrafe 57, bhop 53, airSwim 52, cloneCrate 52, signFlip 47, ragdollCancel 46, poundStorage 45, pauseBuffer 44 |
| about half | surfBoost 35, cornerPop 32 |
| a third | upwarp 23, npcStorage 21, propFly 21, ledgeMagnet 20, slopeInvert 17 (these people never pull the stick back to stop, which is how a person finds it) |
| few | tunnel 2 to 11 (it takes 210 and something thin, and these people never keep a blj up to the top of the stairs: those who do go through a wall, see above), parallel 0 to 2 (every one of them in a gulper), overflow 0 |

- They come and go by a few from one run to the next.
- They found, and the level or the sim has fixed since: a brim they got wedged under (first mushroom), a house without a way out (the upside-down one: eight minutes), a ragdoll that never got up, every tower climbable by mashing jump at one wall,
  the wedges under the low ends of stairs, jetty and ramp (solid now, or open from below),
  `bait` from a pound on the belly that lay under it, and people who, once hit, never came home.
