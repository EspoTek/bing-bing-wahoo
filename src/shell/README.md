# src/shell: input, camera, counters, pause menu, saving

`index.ts` (`Shell`) is what `main.ts` talks to. Everything else is behind it.

| File | What |
|---|---|
| `devices.ts` | Keyboard, mouse, wheel, pads, pointer lock. All DOM input is here. Key tables are at the top. |
| `press-queue.ts` | `Button`: latched presses, one per tick. `MashDetector`. |
| `stick.ts` | Deadzone, stick to world space, wheel to presses. |
| `pause.ts` | `PauseSwitch`: paused or not, and `resumed` for exactly one tick. |
| `camera.ts` | `ChaseCamera`: where it would like to be. No DOM, no three.js, no clock: all of the camera runs in Node (see `tests/shell/camera.test.ts`). |
| `camera-walls.ts` | `Walls`: where it can be. Everything that asks `sim.raycast` about what is behind the player. |
| `camera-shots.ts` | `Shots`: scenes from another place than behind his back. `Shakes`: close-ups, tilt, shakes. |
| `camera-math.ts` | Vectors, view axes. |
| `glass.ts` | `Glass`: puts everything flat together on one canvas as big as the small picture, which the renderer lays over the world, so that it goes through the same tube. A `Layer` says when it is `stale`. |
| `hud.ts`, `party.ts` | Counters; what happens when the last star is taken. |
| `splash.ts` | BEST WITH A GAMEPAD, two seconds before he is dropped in. No time passes in the world meanwhile. Any press ends it, and does nothing else. Not in the program (`#desktop`) or with `#manual`. |
| `menu.ts` | The pause menu. Pages and rows are data in the constructor. |
| `options.ts` | Every setting: label, range, step, default. The menu and the save are made from it. |
| `save.ts` | localStorage `bing-bing-wahoo`. |
| `failure.ts` | The game could not start: one line that says why. `main.ts` imports it before anything else. |
| `pixels.ts` | The pixel font and all drawing. A character missing from `FONT` throws. |

## Input

- A press is delivered to exactly one tick, however short it was. Presses that come together are handed out one per tick, at most
  6 waiting. `jumpPressed` can therefore be true on consecutive ticks with `jump` held true between: each is a press of its own.
- A wheel notch is one jump press that holds the button for 4 ticks (`TAP_TICKS`). With Shift held browsers scroll sideways, so
  the bigger of deltaX and deltaY counts: crouch + wheel is how people will BLJ.
- `moveX/moveZ` are turned by the camera's yaw at the moment of `sample()`.
- Every left click is an attack, including the one that catches the pointer. Any refusal of the lock is normal: the game goes on
  without it and the next click asks again.
- After Esc a browser refuses the lock for about a second. The next key press after that asks again (`keyDown`), so nobody has to click, and punch, to get the mouse back.
- Esc while the pointer is locked never reaches the page. Losing the lock is the pause. When *we* drop the lock (`dropping`), it isn't.
- Pads: only those the browser maps as `standard`. Crouch triggers have hysteresis. Fewer than four axes: no right stick. No `getGamepads`, or not allowed to call it (plain http, embedded pages): no pads, said once in the console.

- Another window: everything is let go of and the game pauses, pointer lock or not. Not with `#manual`: whoever holds the clock may look away.
- LEAVE and Q in the menu are there only when a launcher opened the page (`#palette=`), or in the program (`#desktop`), where they close the window.

## Pausing is a move

Resuming is synchronous. The first tick after it has `resumed: true`. Keys held through the menu still work. The jump that picks
RESUME (Space, A, B) is also a jump on that tick, so Esc then Space in mid-air is already a pause buffer. No second pause is
accepted until that tick has run.
Pages of the menu are painted once and kept (`Menu.build`), the first one at boot: painting takes 60 ms, opening a kept one 1 ms.
What the mouse touches are empty elements of the page (`.bbw-row`, with roles and labels for screen readers) lying where the rows are seen; `Menu.lay` puts them there. The glass is curved, so
sliders ask `renderer.at(x, y)` which pixel of the picture is under the mouse.

## Camera

An orbit (yaw, pitch, distance) around a focus point that trails the player. `yaw` is what the controls are relative to, and only
`turn()`, `autoFollow()` and `regrip()` change it. Shots turn the *view* away from `yaw` and back (`Shot.turn`), and the stick goes on meaning what it
meant: whoever holds S against a wall at 13,000 may go on holding S while the camera looks him in the face.

`swing` does the same for good: when the camera moves round by itself while somebody holds the stick (side on to wall kicks, out of a corner), only the picture (`look = yaw + swing`)
turns, and the held key keeps its meaning. As soon as the stick is let go or points somewhere else (by more than `regrip`), `yaw` becomes what the picture shows. With idle hands `yaw` turns at once.

It goes by how far he really got in the tick (`prevPos` to `pos`), never by `vel`: a blj against a wall is fast and stands still. Per frame, in order:

1. shift everything remembered by the wrap when `frame.universe` changed; jump after a teleport (> 25 m unexplained by speed);
2. `autoFollow`: strongest for a diagonal run, 28 % for sideways, none for running at the camera; off for 1.5 s after the player
   touches the camera, when `forwardVel < -20`, and while jump is mashed (and 0.5 s after either). Per action: `AUTO`.
   **Wall kicks between two walls** (`climbOrNull`): it goes side on, looking along the gap, on the side with more room, and `focus` stays halfway to the middle of the gap,
   so that alleys, shafts and clefts are seen like a stage. It turns there once and then stands still until he is down again. Only when nobody has touched the camera for 1.5 s.
   **No room behind somebody who stands still** (`squeeze`; `Walls.squeezed` says so): round to the smallest angle that gives it `roomy` metres, or the roomiest there is. Not within `handsOff` seconds of the player's own hand;
3. `moveFocus`: loose follow with a lead; vertically it ignores hops under `hop`, and gets ahead of him in a long climb (`above`);
4. `aim`: distance, fov, tilt towards the landing spot (not while going up) and with the ground (`steepness`: measured over 4 m, because treads are flat), closer indoors
   (a ceiling ray), in a gap between a wall ahead and one behind (`gap`), and under water;
5. `Shots`: *pinned* (backwards faster than 130 and going nowhere): round to his front, low, closer, wider and shaking harder up to 11,000. *scream*: a screamer holds him: past him
   at her face. A shot starts where there is most room; its angle stays as it was at the start, and the mouse turns it;
6. `keepInPicture`: whoever leaves the picture is back in it within `lostTime`, at any speed;
7. `Walls.place`: something in the way for a moment only (a pole, a corner, whatever will be past in 0.2 s) is ignored for `poleTime`, unless the camera would be inside it: that is
   what the renderer's dithered hole is for. Else tilt over (or under) it; else come closer; with less than `close` metres left, climb the wall and look over his head into the room.
   It looks up to 0.6 s ahead: in before the wall arrives, and out again only when it will stay clear. Fades out between 75 and 180 m/s, when walls come and go every frame;
8. `Shakes`: the bad camera work, scaled by the "camera weirdness" option.

Tuning: `CAMERA`, `WALLS`, `SHOTS` at the top of the three files. What to turn:

| Feels | Turn |
|---|---|
| too far / near | `CAMERA.distance`, `pitch`, `fov` |
| follows too eagerly / lazily by itself | `autoRate`, `autoStrafe`, `autoAir`, `autoPause`; between two walls `kickRate` |
| loose / stiff | `followRate`, `leadTime` |
| bobs with jumps | `hop`, `airRate`, `groundRate` |
| too calm / wild when fast | `speedDistance`, `speedFov`, `speedScale`, `lostTime` |
| nervous near walls | `WALLS.pullIn`, `letOut`, `letOutWait`, `ahead`, `poleTime` |
| looks at his hat in corners; or wanders off by itself | `WALLS.steep`, `tight`; `CAMERA.squeezeWait`, `swingRate`, `roomy`, `handsOff` |
| in his neck in small rooms / too steep | `WALLS.close`, `overhead`, `gazeAhead` |
| pinned: too early, too close, too calm | `SHOTS.pinned`, `distance`, `fov`, `shake` |

Mouse, key and stick turning speeds are at the top of `devices.ts`.

The camera sees the level only through `sim.raycast`: visible collision triangles, from the front. Drawn things without collision
(leaves) can hide the player, and triangles marked `invisible` let the camera through.

## Counters

Nothing is shown until there is a reason: a star or coin, 3 s of standing still (once the player has moved at all), or the menu.
They run at 10 puppet frames a second on `frame.dt`. The canvas on the glass is painted and uploaded only when one of them has changed.

## Saving

`{ version: 1, stars: string[], options: {...} }`, written on every star and option change, and never from memory: `SaveFile` reads what is there, changes that one thing and writes it back, so that two tabs add to the same
save. Stars are only ever added, except by START OVER. `options` holds only what the player has
changed, so new defaults reach everybody else. Options that no longer exist are dropped; a save that is broken in any other way
throws a `BrokenSave`, and at the start `failure.ts` offers to delete it. No storage (some browsers on file://): the game runs and forgets. If the meaning of anything changes, raise `VERSION` and convert.
START OVER empties the stars and reloads the page. It asks once more, and an answer within 0.6 s (the other half of a double click) does not count.

## Checking it

`npx vitest run tests/shell`. Numbers over every TAS route, headless, in 20 s: `HANDS=none|mouse node tools/camera-metrics.ts [routes]`: share of frames in which he is behind something, longest time of
it, camera inside geometry, way ahead not in sight, in-and-out movements, jumps. Run it before and after touching the camera (`CAM=` old camera file, `SET="walls.close=3"` tries a number, `TRACE=1 FROM= TO=` prints ticks).
Of all frames he is behind something in 1.1 % with the camera left alone, 0.5 % with a hand on the mouse, hardly ever for longer than 0.3 s.
Places instead of routes: `node tests/level/corners.ts` stands people with their backs to things all over the island and counts useless pictures (looking at a hat, in his neck, hidden): 2.5 % after four seconds of standing (12.9 % before the camera learned to step aside).
Pictures of routes: `ROUTES="shaft:900-960/10" HANDS=mouse node tools/look.mjs tools/route-shots.mjs`. Starting, saving, pausing, pads and leaving in the built game: `node tools/look.mjs tools/shell-check.mjs --live --file`.
In your own look scripts drive relative to `__bbw.shell.camYaw`, which is writable; real keys need `--live`.
