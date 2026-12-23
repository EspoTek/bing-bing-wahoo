# src/tas/chains: seven stars and one run

Routes for the stars that take a chain of glitches, from the spawn, with the hands of `../pilot.ts` (its limits are the rules: 10 presses a second, late reactions, a stick that wanders, misjudged distances).
Same seed, same hands. `node tools/routes.ts duck 5` plays one with five pairs of hands, `node tests/tas/sweep.ts 5 duck,moon` makes the table, `tests/tas/chains.test.ts` plays each once.

| file | |
|---|---|
| `index.ts` | `CHAINS`: star id -> route. `RUNS`: more than one star, by name. Both can be played with `#tas=` |
| `duck.ts` | board, gutter, three surf ramps, jump off the last one through the star. `land`, `surf`, `fly` are the pieces |
| `moon.ts` | out of the lake swimming (airSwim), up beside the lawn, three pounds stored, walk to where nothing hangs overhead, jump |
| `nightcap.ts` | mountain path, blj under the eaves of the cabin until the front wall gives way, hold jump, dive at the deckchair, pound |
| `sack.ts` | fire stairs, plank, indoor slide, wall, jump out of the heap to the east |
| `parallel.ts` | `plaza-east`, `castle-north`, `far-far`: one trick (`cross`), done until in the right copy (`travel`); `home` when it went too far |
| `any5.ts` | first, bait, nail, duck, runway in 20 s: the proof that speed made by one glitch feeds the next |
| `nav.ts` | `roam`: finding one's way on foot and swimming, from anywhere, in any universe. A* over the sim's own collision, then legs |

## What one has to know to change them

- **The brake is the ground pound**, and it holds on everything (floor, slope, water) except a trampoline. `calm` waits until nothing moves.
- **Crouch, attack and jump within 5 ticks are a T-pose.** That is why `cross` has a beat between the last jump, the dive and the pound. At 13,000 a tick it is an expensive mistake, and a funny one; `brake` presses again.
- **Crossing:** blj on the glue until 13,500 to 14,500, never under 11,300 at the edge, never over about 18,600 (then the hill gives way as well). One universe is 2.3 ticks at that speed, so aim for the middle of it and count ticks: about one in three
  misses, and then one walks to the glue of wherever one is and corrects. Far out (more than 12 copies) it is quicker to jump down a hole: that leads home.
- **`roam` plans, it does not see**: it needs `y` when the target is not the topmost floor (pedestals: top is 96 above the ground). It keeps 130 away from bottomless pits. When there is no way (inside a cliff, a hedge, a house) it pushes about and looks again.
  A search that finds nothing costs several seconds of computing, so give it waypoints for staircases and logs (`castle-north`, `nightcap`).
- **Browser and Node are not the same to the last digit** (Math.sin and friends), so a long route can go another way in the browser than headless. The short ones match.
- Looking at one: `ROUTES="duck:690-750/10" node tools/look.mjs tools/route-shots.mjs --size 640x360`.
