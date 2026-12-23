# src/tas: scripted players

Proof that every star can be had by a person, from the spawn, with nothing given. The built game does not contain any of this.

| file | |
|---|---|
| `pilot.ts` | `Pilot`: a pretend person. Generators that yield one input frame per tick: `go`, `path`, `jump` (every kind), `fly`, `spring`, `kicks`, `blj`, `hops` (bhop + air strafe), `tpose`, `store`, `pause`, `swim`, `hover`, `pickUp`, `ride`, `multiply`, `chase`, `tries` |
| `routes/honest.ts`, `routes/glitch.ts` | the 9 honest stars and the 14 that take one glitch |
| `chains/` | the 7 that take several, `any5` (five stars in one run), and `nav.ts`: `roam`, finding a way on foot from anywhere |
| `play.ts` | runs a route headless, and checks frame by frame that a hand could have done it |
| `index.ts` | `ROUTES`: star id -> factory. `makeRoute(name, seed)`: one of those, or a run for several stars (`any5`). The seed is the pair of hands |

What a hand can do here: 10 presses a second per button, or the mouse wheel (a press on every tick for 6 ticks, then 8 off); a stick that wanders by a few degrees; surprises answered after 4 to 7 ticks, things seen coming a tick or so
early or late; distances misjudged by up to 8%. A step that goes wrong throws a `Fumble`, `tries` starts again; `route.fumbles` says what happened, which is where real people will fall.

- `npx vitest run tests/tas`: every route once. `node tests/tas/sweep.ts [seeds] [names]`: several pairs of hands, as a table. `node tools/routes.ts name [seeds] [every n ticks]`: a trace.
- `#tas=name` plays one in the game, `#tas=any5` the run. `ROUTES="slide:64,560;duck:690-750/10" HANDS=mouse node tools/look.mjs tools/route-shots.mjs --size 640x360` photographs those ticks, with the camera turned as a hand on the mouse would.
- `node tests/tas/naive.ts [players] [minutes] [first seed]`: beginners who know nothing, for finding out what goes wrong by accident, where they get stuck, and how many stars they have after 5, 10 and 20 minutes. They see what is in the picture (stars, the light over them, coins),
  follow coins, and jump at what is higher than they are. `tests/tas/crowd.sh name [root]`: sixty of them in six processes, summed; `root` may be a copy of the project with another island.
- `node tests/tas/gulped.ts [people] [south | shore | kitchen]`: people who walk into a gulper, and which universe they end up in.
