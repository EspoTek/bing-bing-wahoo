# src/render: the picture

A cursed 2008 machinima on a console from 1996, on a good television: small picture, snapping vertices, warping textures, photographs saved as bad JPEGs, a sun with
opinions, scanlines. Everything is made in code. The style is constant and deliberate; **the picture never malfunctions**, whatever the player does (docs/BRIEF.md, the owner's words).

## Rules of the pipeline

- **Gamma space, up to the tube.** Textures are sampled raw, light multiplies raw sRGB values, the result goes straight into an 8-bit
  target. three.js colours (material `color`, instance colours, ordinary vertex colours) are converted in the shader, so
  `'#e33'` still means #e33. A stock three.js material (MeshBasicMaterial...) will come out too dark: use `makeJankMaterial`.
- **No three.js lights.** The world's light is a sun and two ambients in `jank.ts`, moved by `moods.ts`. Lights added to the scene do nothing.
- **Shared numbers** live in the `jank` object (`jank.ts`): every material holds the same uniform objects, the Renderer writes them once a
  frame. That is why `material.clone()` throws: call the factory again.
- **The island is one material** (`level.ts`): a texture array with a layer per painting, a `mat` attribute that says which one a vertex wears, and three uniform
  tables with what each painting is like. One draw call per 60 m square, whatever is in it.

## From the world to the glass (`post.ts`)

1. The world is drawn into `target`, about 360 lines high (`raster.ts`).
2. Only when the camera moves faster than 130 m/s: `rush.ts` (below), and then he, on top.
3. `signal`, the same size: vignette, 15-bit colour, ordered dithering, the beam's softness sideways (`smear`), and whatever is flat (counters, menu: `renderer.lay`) over it. Written as
   light (gamma 2) into an sRGB texture.
4. `glow`: a quarter of the size, out of focus.
5. The tube (`crt.ts`) on to the canvas, which has a pixel for every one of the screen. The only pass that is that big.

**The tube** is Timothy Lottes' public-domain CRTS (CREDITS.md): bulging glass with round corners, two taps, cosine scanlines, the bright aperture grille, and a tone curve that gives back the
light which lines and mask take. A mid grey comes out exactly as bright as it went in at the default strength, 8 % brighter at full. Nothing in it moves.

**Lines** (`raster.ts`): a line is a whole number of canvas pixels high, or lines and pixels would beat; at least three, or there is no room for the dark between them; about 360 of them
where there is a choice; and never so few that the options page of the menu does not fit (236).

| window | 800x500 | 1280x720 | 1920x1080 | 1920x1200 | 2560x1440 | 3840x2160 |
|---|---|---|---|---|---|---|
| pixels a line | 2 (scanlines fused) | 3 | 3 | 3 | 4 | 6 |
| picture | 400x250 | 427x240 | 640x360 | 640x400 | 640x360 | 640x360 |

`SHARPNESS` (`resolution`, 0.25 to 1, 0.5 is the table): every notch is a harder beam, and at some of them the lines get finer (1080p: 270, 360, 540; 4K: 240 up to 720). `CRT` (`crt`, 0 to 1): how much
of the tube; 0 is bare square pixels. Measured on a grey picture: no spot is more than 1.1 % brighter or darker than the rest at the default strength, 2.4 % at full: no moire.
On an Intel UHD 630 that never left 350 of its 1,100 MHz, not even when overloaded, everything after the world takes 2.8 to 3.6 ms at 1920x1080 (more when the rest of the machine is busy with memory), three quarters of it
in the last pass, and 13 ms at 3840x2160. The whole frame: 7 to 8 ms.

## Speed (`rush.ts`)

At 14,000 units a tick every frame shows another part of the island: a strobe light. So from 130 m/s (430 units a tick) of the camera on, a frame is drawn out into streaks along the way
everything passes, and laid thinly over the one before, which drifts outwards from where the camera is heading. First at the edges; from 1,500 m/s (5,000) everywhere. The world's own colours. He is
drawn after it, sharp, and where all is streaks, without the world's depth, so nothing takes bits of him away. It goes by the camera's true movement: backwards against a wall at 13,000
is a still picture. Lets go within 0.12 s. `tools/flash-meter.mjs` counts flashes: 1.9 to 2.5 a second in the wildest crossing, 5.9 to 6.6 without this. Keep it under 3.

## What others use

| | |
|---|---|
| `makeJankMaterial(options)` (`materials.ts`) | the one material for everything but the world. Mesh, SkinnedMesh with morphs, InstancedMesh. Returns a `JankMaterial`: `color`, `opacity`, `glow`, `texture` can be changed live. `map` is a texture of your own; its `offset`/`repeat` count, and it is cut out below alpha 0.5 unless `transparent`. |
| `paintTexture(w, h, paint)` | a canvas-drawn texture, set up right |
| `levelMeshesToObject(meshes, name)` (`index.ts`) | any number of `LevelMesh`es as ONE `THREE.Mesh` in metres, in their own coordinates. For platforms: move the mesh. Takes the player's shadow like the rest of the world. |
| `renderer.scene`, `renderer.camera` | the camera is the shell's to place; far plane 1200 m |
| `renderer.stage(level, hero, ...others)` | hero apart, because he is drawn after the streaks |
| `renderer.fit()` | first thing in a frame: follows the window, returns the `Raster` (sizes of everything). The same object for as long as nothing changes. |
| `renderer.lay(canvas or null, drawn)`, `renderer.at(clientX, clientY)` | something flat over the small picture, pixel on pixel; and which pixel of it is seen at a place on the page (the glass is curved) |
| `renderer.setOptions({ resolution, crt })` | see above |

`JankOptions.jitter`: 1 is the level's; about 0.3 keeps a face readable. Characters are drawn on the same grid as the world, divided by this.

## Starting up

`main.ts` calls, in this order: `startPainting()` (workers paint all pictures, `painters.ts`), `new Renderer(canvas, context)` (sends the shaders to the driver), waits a moment
for the workers to have begun (they cannot while the main thread is busy), builds the level while all of these work, then `renderer.stage(...)` (geometry; draws everything once, a pixel big, so that nothing has to be uploaded when
it is first seen), and shows nothing before the painters are done. All textures exist from the start (`studio.ts`) and are blank until then.
A lost graphics context is put back by three.js; if it does not return within 4 s the page reloads. No WebGL 2: one line of text (`main.ts`).

## Too slow

`pace.ts`: if frames come slower than 48 a second and it is not our own code that takes the time, the picture goes down a step, up to three; if a step does
not help it goes back. What a step is, is in `raster.ts`: a canvas of half the size (blown up by whole pixels, and still a good television) if it is higher than 1,400, otherwise thicker lines. Choosing SHARPNESS in the menu
starts it again. Only the real-time loop calls it (`renderer.keepUp`), never `#manual`.

## Seeing him (`sight.ts`)

The camera sees collision only; leaves have none. Four lines from the camera to him are tested against the drawn triangles. Only when at least three of them are blocked, what covers him
is thinned out (`uCover`, `uOutline` in `jank.ts`), inside his own outline, softly, a pixel at a time, coming in 0.16 s and going in 0.3. Nothing else ever dissolves.

## Files

- `jank.ts` the shader and the shared uniforms. `materials.ts` the factory. `studio.ts` the textures themselves, `painters.ts` +
  `painter.worker.ts` who fill them, `pictures.ts` the list of what there is to paint.
- `paint.ts` a pure pixel buffer with tiling noise, strokes, and a real 8x8 DCT "JPEG" (`crush`). `textures.ts` the paintings, `scenery.ts` the rest (sky, sun, clouds, water, sprites).
  All run in Node, so textures can be looked at without a browser (write `Picture.bytes()` to a PNG).
- `level.ts` the island and how each painting behaves (`LOOKS`: shine, glow, scrolling). `moods.ts` fog and light per region.
- `sky.ts` painted box (the lid is glued on a quarter turn round; below the horizon more sea with weather on it), the sun, clouds on strings, and in the haze all round the same island again, eight times, where it
  also is. The sun's face goes by `PlayerView.chaos`: that is character. `water.ts` all pools in one draw call; a box taller than it is wide pours; the sea goes on into the haze (its box ends at 150 m, the drawing does not).
- `shadows.ts` landing helpers and discs under entities. The player's own shadow is part of the level shader (`uBlob`), so it bends over steps.
- `particles.ts` two pools (sprites, lumps), 12 fps. Rings are not on the sheet but drawn by the shader, a line of the same width at any size; everything shrinks right in front of the lens. `line(a, b)`: a line in the air, a pixel and a
  bit wide at any distance. `effects.ts` which event throws what.
- `raster.ts`, `rush.ts`, `crt.ts`, `post.ts` the television. `index.ts` the Renderer that ties it up.

## What a trick looks like (`effects.ts`, `trick`)

Every glitch has a burst of real things, bigger with speed: sparks off his bum for a blj, plaster and stones for going through a wall, a ring of air for a sign flip, a floor of dust for a pause jump... Faster than 60 on the ground a tail
of dust follows him, with sparks if he goes backwards; from 62 on the air leaves lines, longer the faster; a T-pose glide draws one from each hand. Another universe: rings and a cloud, then 1.6 s of rest,
because somebody may leave one every tick. `tools/fx-sheet.mjs` shows them all.

After the last star: the sun beams (bigger, delighted), the clouds hop, and there are fireworks ahead of the camera for ever. Colours stay as they are.

## Universes

Home, with everything on it. Only the vertex grid gets wider (`WIDER`, 12 % a universe) and the corners of the island snap to a grid in space (`DIGITS`, 1.2 cm a universe), both no further than the eighth.
More than about 10 cm and thin things (the seat of the bench) fold up and vanish.

## Landing

Under about 3 m: only the shadow. Higher: a dashed plumb line and a white octagon on the floor, both read from `PlayerView.floorY`. The shadow
also lies on water. It is painted on anything made with `levelMeshesToObject`, never on characters.

## Looking at it

`node tools/look.mjs <script>`; set `__bbw.shell.update = (frame, camera) => {...}` for a free camera and call `renderer.onEvents([...], frame)` for
an effect. A screenshot at native size is the truth; anything that shrinks the canvas should switch the tube off first (`setOptions({ resolution: 0.5, crt: 0 })`), or its lines beat with the smaller pixels.
Everything that is not the GPU runs in Vitest (`tests/render`).

`tools/fx-sheet.mjs`: every trick's burst. `tools/flash-meter.mjs`: consecutive frames of a route and whether they flash. `tools/frame-times.mjs`: starting up and frame times, real loop, real keys, and what the graphics card spends
on the world and on the television; `--build <dir>` measures another build.

## Cracks

Here and there a line of single bright pixels where two walls meet. Not the snapping: corners in the same place snap to the same place. It is corners in the middle of somebody else's edge (208 of 4,552 round the hub), which only the level's geometry could mend. Consoles of 1996 had them too.

## Tuning

Moods: `MOODS`. Material behaviour: `LOOKS`. The tube: `tube()` in `crt.ts`. Lines: `raster.ts`. Streaks: the constants in `rush.ts`. Snap grid: `GRID` in `index.ts`. Shadow size: `shadows.ts`.
