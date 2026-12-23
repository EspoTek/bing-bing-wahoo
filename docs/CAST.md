# The cast

The contract between `src/sim/entities/npc*.ts` (what they do) and `src/npc/` (what they look like). State names and data fields below are
fixed: both sides are written against this page at the same time. Additions are fine (append them here), renames are not.
`stateTicks` counts from 0 in every state. All angles are radians, all lengths sim units.

## Everybody

(Except the orbiter and the vibrator: blows go straight through those two.)

| state | |
|---|---|
| `flung` | Punched, dived into or slide-kicked by the player: goes limp and flies across the map, absurdly far (this is a feature: "punched across the room"). data `spin` = how fast they tumble, rad per tick |
| `returning` | Comes home by sliding along the ground (or straight through the air) in one rigid pose, perfectly calm, as if nothing happened |

`data.look` (yaw, relative to the body, -pi..pi) and `data.lookPitch` where the head points, for every variant, at any time.
Everybody reacts to an `unhinged` world by overdoing it.

## One by one

| variant | states, in the order they happen | data |
|---|---|---|
| gulper | `idle` breathing with the mouth ajar -> `notice` (player within about 1000: turns to them) -> `inhale` (within about 400: mouth opens enormous, pulls the player in) -> `swallow` (6 ticks) -> `chew` (holds the player; cheeks bulge) -> `spit` (12 ticks, the player leaves on its first) -> `sated` (60, pleased) | `open` 0..1 mouth; `fill` 0..1 how much energy has been stored; `aim` yaw it will spit towards |
| thief | `idle` -> `notice` (points at the star, then at the player) -> `steal` (shouts, the star jumps into the hands) -> `flee` (legs a blur) <-> `laugh` (far enough away: stops to cackle, too long) -> `caught` (falls over, star flies out) -> `sulk` | `run` speed |
| slider | `slide` in one rigid pose along the path -> `shove` (10 ticks, hit the player) -> `snap` (6 ticks: turns 90 or 180 degrees at once) | `pose` 0..5, a new one after each snap |
| screamer | `idle` facing a wall -> `notice` (head turns alone, all the way round) -> `rush` (slides at the player at great speed) -> `scream` (face fills everything; holds the player) -> `leave` (slides away backwards, still looking) -> `idle` | `mouth` 0..1 |
| belly | `idle` breathing -> `squash` (15, somebody landed) -> `wobble` (40) | `force` of the landing, 0..1 |
| looper | `walk` to the foot of the stairs -> `blj` (backwards up the stairs, over and over, faster) -> `launch` (leaves the top at silly speed, backwards) -> `fall` (from the sky, limp, back at the foot) -> `getUp` | `speed`; `hop` 0..1 through the current hop |
| dancer | `dance` -> `freeze` (player close: stops dead, stares, deadly serious) -> `dance` | `move` 0..7 which dance; `beat` 0..1 |
| watcher | `watch`. Never moves while on screen. When the camera (InputFrame.camYaw) looks away for a while it is suddenly nearer; after three times it is back home | `near` 0..3 |
| swimmer | `swim` along the path in the air -> `look` (stops, looks down at the player) -> `swim` | `stroke` 0..1 |
| vibrator | `shake` (harder and harder) -> `pop` (6) -> `fly` (up, gone) -> `fall` -> `shake` | `strain` 0..1 |
| orbiter | `orbit`, T-posing, always serious | `angle`; `roll` |

## Things that are not people

star, coin, crate, cannon, platform: states and data as in `src/sim/README.md`.

## How they behave (added by the sim, `src/sim/entities/npc*.ts`)

What each does to the player, and what a player can do with it. Distances in units, times in ticks (30 a second), speeds per tick. `npc` events: what they say, and when.

**Everybody** (not the vibrator, not the orbiter). A punch, dive, slide kick, or simply anybody who runs into them at more than 60: `flung` at 95 + 0.9 x that speed, about 65 up. They bounce, take along whoever they fly through, stick to walls for 14
ticks, lie there for 42, and slide home in 30 to 210, over the ground if it is on the way and through it if it is not. Says `hurt` when hit and at every wall. Whoever has just hit or spat out the player is not hit by them for 25 (10) ticks.
In an unhinged world everything is 2 to 6 times as fast, as far and as hard.

| variant | does | is good for | says |
|---|---|---|---|
| gulper | Notices at 1,000, inhales within 420 x scale if there is no wall between (a pull of 4 to 22 a tick: whoever runs gets away), swallows at a touch from the front. Chews 46 ticks, 3 more for every kick (a button, or the stick wrenched about), at most 104; the last 13 of them nothing moves at all. Each kick also adds 15 times the number of kicks so far to what npcStorage has, and with more than 14,000 in there it all comes out at once. Spits along the `yaw` it has in the level, 34.5 degrees up but never faster than 110 upwards, at 131 plus what npcStorage has. Above 420 altogether the shot throws the gulper backwards (`flung` right after `spit`) | A cannon. Standing or walking in: always the same arc, 3,400 far and level with the start again after 3,300. In at 100: 550. Walk in and hammer for three seconds: 14,000, which is another universe | notice, swallow, chew (each bite), spit |
| thief | Notices at 1,700 (`notice`: the star, you, the star, you). Takes it after 60 ticks, or at once when the player is within 700. Runs at 42, 20 round corners, turns round when somebody is in the way, laughs every 120 ticks if ahead by 370 (less and less as time goes by), a little longer every time | Honest runners have them in 5 to 25 s by cutting corners; a dive reaches further. `caught`: the star goes up and a little towards the middle of the path. Hit without a star: `flung`; comes home and, if the star is still free, does it again | notice, steal, laugh (every 48 while laughing), hurt |
| slider | 15 a tick along the path (closed). On contact: nose to nose for 5, then a limp knock, 66 away and 30 up; towards the middle of the path and gently (22) if there is an edge or water that way. Not again for 100 | A jump on the bounce is a ragdollCancel at 66 | shove |
| screamer | Within 950 and in sight: head round in 34, stares for 26, comes at up to 150 a tick, stops 92 in front of the face, screams for 36, leaves in 45. Then nothing for 450 | npcStorage: whoever was faster than a run goes on in the same direction, three times as fast. Others are blown 46 away | notice, scream |
| belly | Throws up whoever comes down on it: 65 (650 high), 92 with jump held (1,200), 130 for a ground pound (2,300, and no higher the next time). Pushes people out from the side | The way up | talk, or hurt for a pound |
| looper | Crouches 18 ticks with the back to the stairs, then backwards long jumps by the player's own rules, one press every 3 or 4 ticks at most. Off the last step with a real jump: about 100 to 150 from the small stairs (over the village, as far as the lighthouse), about 290 from the castle's (into the keep, limp, into the moat). 115 ticks of that, then out of the sky, `getUp` 46. Once round is 290 | Copying. Whoever stands on the stairs is run over and thrown off to the side | talk (every jump), launch, hurt, shove |
| dancer | A beat is 16, another dance every 8 beats. Freezes when somebody within 620 moves; goes on once they have stood still for 75 | | notice (at every freeze) |
| watcher | Out of the picture for 48: nearer (at most 1,700, 1,250, 920 from the player, behind the camera, on the floor, in the open), then home | | notice, when first seen somewhere new |
| swimmer | 20 a tick along a smooth closed loop through the path. Stops for 85 over anybody within 1,100, at most every 400 | | notice |
| vibrator | 210 ticks of `shake`, 6 of peace, 62 up at 88 a tick through roof and hill, `fall` straight back into the corner | Showing what a corner does | talk, hurt, launch |
| orbiter | 15 a tick at the distance the level put him from the middle, 160 up and down. `roll` is negative: he leans in | | nothing. Ever |

