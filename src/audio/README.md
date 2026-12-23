# Audio

Everything is synthesised in TypeScript into `Float32Array`s, in three workers, at start-up; Web Audio only plays, pans, filters and limits. No files, no network,
no worklets. Works from `file://` (the workers are inlined blobs).

Two rules, both from the owner. **The music plays in tune and in time, always**: nothing a player does reaches it, except which place they are standing in. **Sounds
are physical and silly** (springs, corks, slide whistles, the hero), and never sound as if the machine that plays them were broken.

```
index.ts        AudioEngine: what main.ts and shell/ use. Creates the AudioContext on the first gesture.
show.ts         Show: reads events and frames, decides what is heard. All the game knowledge is here.
mixer.ts        The node graph, one-shots, held loops, volumes, ducking, limiter.
bank.ts         Starts the workers, collects AudioBuffers, picks a take (never the same twice running).
worker.ts       Renders its share of renderPlan().
clips.ts        Every sound by name, and the order they are made in.
  cast.ts         voices: the hero, the eleven NPCs, their near-by noises
  effects.ts      shoes, blows, star, wind, places (beds and spots per region)
  signatures.ts   one sound per glitch, the backwards long jump, and what is held while a glitch lasts
  instruments.ts  the band's samples
voice.ts        The formant synthesiser and its score language.
dsp.ts          Oscillators, filters, mixing, levelling. Pure.
song.ts         The tune as data. arrange.ts: eleven bands that play it. conductor.ts: time. band.ts: plays the notes.
```

`dsp, voice, cast, effects, signatures, instruments, song, arrange, conductor` have no Web Audio in them and run in Node.

## API

```ts
new AudioEngine(turn)         // starts rendering when the promise `turn` is kept: once the pictures are painted
unlock()                      // every gesture; before the first one everything is silently dropped
setVolumes({ master, music, sound })   // 0..1 each; the level goes with the square. 1,1,1 is the designed mix
onEvents(events, frame), update(frame)
ui('move' | 'ok' | 'back')    // pause menu ticks; not muted by the pause
```

Paused: the band goes behind a wall (420 Hz low-pass) and plays on, everything else fades. Hidden tab: the context is suspended.

## The music

- **The tune**: eight sections of eight bars in `SECTIONS` (A tune, R tune with a cloud, V tune in sixteenths, T tune with a turnaround, B bridge, C the tuba's minor break, D and E a trio in C major), each with its own
  dynamics (`loud`). `FORM` is the order: 28 sections, four minutes in the meadow, then round again. T, B, C and E end on D7, so every join is a cadence (a test holds that).
- **The bands**: `BANDS`. A part plays in the sections named in `in`: `'B'` every bridge, `'B2'` the second one. In the meadow no two of the 28 are scored alike, the tune or its player changes every section, and nobody leads three in a row (tests).
- **Tempo**: `bar`, one constant per band. Notes are at most 6 ms late and 7% softer than written, from the conductor's own dice; pitch is exact. A recording is played at `2^(semitones / 12)`, nothing else.
- **Changing bands**: at the start of a two-bar phrase, at the same bar of the tune. Old and new overlap for one bar, each in its own tempo, unless one is in major and the other in minor: then the old one stops where the new one starts.
- **Whose band**: that of the place where the player last *stood* (or swam, or surfed). Being thrown over the island changes nothing until the landing. After the last star it is `manic`, from the end of the fanfare on, a semitone higher every section and back after six.
- **What may touch it**: `duck()` under the star jingle (-8 dB) and the fanfare (-9 dB); a low-pass with the ears under water (`EARS` over the feet), inside somebody, or paused. The limiter is on the sounds' side of the graph only, so loud sounds do not push the band down.
- Notes are handed out 1.5 s ahead (`LOOKAHEAD`), so a frame would have to be longer than that for a gap.

## What it reads

- All of `SimEvent`. `glitch` events play `glitch.<id>`, with a minimum time between repeats (`EVERY`). Exceptions, because the sim reports a lasting glitch only when it grows: **blj** is made live from `jump` events with negative
  `forwardVel`; **bhop** and **firstie** sound at each `jump` while the glitch is in `player.glitches`, a step higher each time in a row; **parallel** is the `universe` event; **npcStorage** sounds on being let go (`holderId` back to null), if more than
  `PENT_UP` was saved up. A `wallKick` with an `actionArg` (off the same wall again) is `fx.slip`, without spring and without a word.
- `player`: `action` (idle, brake, turnaround, swim, swimDash, surf, slides, `tpose`, `swallowed`, `respawn`), `actionTicks`, `grounded`, `vel`, `forwardVel`, `inWater`, `storedSpeed`, `holderId`, `glitches`. Not `chaos`, and not the universe.
- `throw` with a cannon's id is the cannon going off.
- `level.regions`: the first that contains the player picks the ambience, and the band once they stand there; between regions the last one lingers. `level.waters`: whether the ears are under.
- NPC entities: `pos`, `prevPos` (looper: how fast), `scale` (bigger is lower), `stateTicks` (vibrator: rises), `active`.
- `camYaw`: left and right are the camera's.

## The backwards long jump

One "bing" per jump at first; from speed 98 as many as `bljRate` says, higher and quicker (`blj.bing.0` to `.4`, five recordings so that he does not turn into a chipmunk). The ceiling is **14 a second**: at 24 the gaps between the words are gone (flutter 3%, against 74% at 14)
and it is a buzz. From 600 one long "iiiing" fades in (`bljShriek`), and from 2,400 there is only that, rising ever more slowly to about 800 Hz (`bljPitch`).

## Levels

Every clip is brought to the same loudness (-18 LUFS in its loudest 200 ms, `finish()`), so `db` in a clip or a part is simply "against the band". Inside a signature, `mix()` puts the layers together in dB of loudness, the hero at 0.
Bus levels are `BALANCE` in mixer.ts. Bands are trimmed (`db` in `BANDS`) to come out equal. Then, for the sounds, a limiter at -10 dBFS; for everything, a ceiling that cannot be passed (-1.2 dBFS).

## Adding things

- A sound: an entry in one of the `*_CLIPS` tables with `once(takes, db, r => samples)` or `loop(db, r => samples, loopFrom?)`; its key is then a valid `ClipId`. Unknown names do not compile, and throw. Loops must be seamless: use `seamless()` or `heldVoice()`.
- Something that sings along: `conductor.chordAt(time)` gives the three notes of the chord that is sounding (see `Show.choir`).
- Something for an NPC to say: `SAYS` in cast.ts. It lists exactly what `src/sim/entities/npc*.ts` lets them say (a test compares the two): every recording costs time at the start and stays in memory. What is not in it throws when it is asked for.
- A line for the hero: a score, e.g. `'@1.2 b28 I95 @1.6 N85 @1.4 !0.3'`. The language is explained at the top of voice.ts.
- A region's band: `BANDS` in arrange.ts. `Part.play` says what a player does with the tune. Run the song tests: they check that the parts fit the chords.

## Knobs

`JUMP_LINES` (what he shouts and how often), `bljRate`, `bljPitch`, `bljShriek`, `EVERY`, `NEAR`, `BALANCE`, `FORM`, `CAP` (voices per bus).

## Checking without ears

```
npx vitest run tests/audio                          # harmony, form, every clip's level / DC / ends / loop seam, vowels of "bing" and "wahoo", and steady.test.ts:
                                                    # the whole engine on a pretend Web Audio, somebody breaking everything against somebody standing still: same notes, same times, same speeds, same levels
node tests/audio/render.ts clips [prefix]           # table; with a prefix also shots/audio/<clip>.wav and .png (spectrogram)
node tests/audio/render.ts music [band,band]        # once through the form per band, with the loudness of every part
node tools/look.mjs tests/audio/listen.mjs --live   # the real graph: events, leaks, and scenes to shots/audio/scene-*.wav with EBU R128 figures; `steady` finds the band inside the full mix, second by second
```
`LISTEN=blj,steady` in front of the last one picks scenes.
