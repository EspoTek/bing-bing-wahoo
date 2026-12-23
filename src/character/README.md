# character/: the hero, and the rubber puppet kit

The line to draw (the owner's words are in `docs/BRIEF.md`): rubber, inflation, stretching, snapping, sliding, awful faces, limbs three times too long: yes, more of it. Anything that looks like a rendering or data error: no. He is one whole
man with a face, an orange vest and a cone, in every frame, at any speed, in any universe; `tests/character.test.ts` holds him to that. Colours on him are acting (red with strain, pale with terror, green with nausea) and nothing else.
Other universes are nothing to him: he behaves there as at home. With no effects on the screen, HIS body has to tell the player what has just happened.

`PlayerCharacter` (index.ts) is the hero. `kit/` builds and moves any character; the hero is just its first customer.

```
index.ts            PlayerCharacter: reads the FrameView, picks the performance, feeds the puppet
hero/look.ts        his shape, paint and clothes (a FigureSpec)
hero/poses.ts       key poses, as data
hero/act.ts         Act: what a performance gets to know (t, speed, vy, phase, again, ...)
hero/actions.ts     ACTIONS: one performance per Action (a Record, so none can be forgotten), backwards(), and gale(): what the wind does to him
hero/fidgets.ts     FIDGETS (when idle, worse with time) and LAPSES (rare, any time)
hero/reactions.ts   events, GLITCHES (one trick per GlitchId), stored speed, carrying, the corner squeeze, a foothold after a pause
kit/                see below
```

## What others may use

- `character.headWorld(out?)`: middle of his head in three.js space, as drawn. For cameras and for NPCs that stare.
- `character.puppet.partWorld('handR', out?)`: any bone. Useful ones: `handL/R`, `footL/R`, `hips`, `chest`, `noseB`, `hat2`.
- `character.puppet.object.position` is exactly `frame.playerPos`; only the shape on top of it is janky.
- `character.fidgeter.begin('snooze')`, `character.reactions.slip('headSpin')`: start one by name (for tests and screenshots).
- He finds the camera by himself: `puppet.seenFrom` is where the camera was when he was last drawn.

Reads from the sim: `action`, `actionTicks`, `actionArg` (punch 0-3, freefall 1-4, getUp 0-2, wallSlide 1, wallKick from 1 up: `slipping`), `forwardVel`, `vel`, `yaw`, `floorY`,
`floorNormal`, `wallNormal`, `heldId`, `holderId`, `storedSpeed`, `glitches`, `chaos`, `inWater`, `grounded`; and `FrameView.paused`.

Facts the poses assume (change them together): a ledge is 155 above the feet and 50 in front; a held crate is 110 wide, its bottom at 62, its middle 62
in front; a crate being ridden is under the feet, and its `data.tired` (0..1) is how much longer it can.

## Seen from behind

That is where the player is, nearly always, 6 m away: he is about 110 pixels tall at 720p, 55 real ones. So:

- the back of him has a face of its own: a note stuck to the vest (`note` in wardrobe.ts), loose, so it flaps and turns over with every move. Ears like open doors and moustache tips wider than the head stick out on
  both sides. The vest is too short and the shorts have slipped (`cheekTile`); `cheeks()` in actions.ts pumps one side at a time while he runs.
- `a.lookBack()` turns the head, and only the head, round to the camera over the shoulder he picked for this action. Used where a move holds still for a moment: top of a jump (half of them), end of a triple, long jump, third punch, backflip on the
  way down, the captain on his sinking crate, all the time while going backwards. `Reactions.glance` does it for 0.85 s every 3 to 8 s of running. The body always goes on pointing where he goes.
- the double jump turns the head round once, slowly enough to see the face go by.

What happens at a hit: no hit-stop (it would take control away). One picture of winding up, then the pose is there at once and the part that hits is blown up on the puff spring (fist 3.4, boot 4, both fists of a dive 2.6), held slightly too long, and let go;
`Effects` draws the `pow` where the fist gets to. Hands that close become `fists()`: a hand of its own that the puppet swaps in when all four fingers are above 0.8.

## How it moves

Two clocks.

- **Pose clock**: 6 to 24 fps, chosen by the performance on every tick (`stage.fps`). Joints and face take one spring step per pose frame and hold in
  between: snap, overshoot, hold. A change of action re-poses at once (`puppet.cue()`), so nothing lags behind the buttons.
- **Frame clock**: position and yaw (straight from the physics), squash and stretch, inflation, pupils, moustache, hat, vest tails, ragdoll, smear, wring, shivers.

Speed tiers of `walk` (units/tick): up to 14 he sneaks, in four still pictures a stride; from standing, 0.14 s in which only the legs have left; to 46 waddle with hand flaps; to 100 sprint; to 220 legs are a wheel; above that he picks a rigid
pose (or keeps the wheel, `slideStyle`) and slides; from 900 only his heels are still on the ground, and the rest of him is being pulled out behind them, looking at you.
In the air, from about 240 in any direction, `gale()` takes over from the action (`WINDY` in index.ts: after how many seconds): he hangs in front of his own arms and legs, which stream away behind him, up to three times as long. `windAt` is 0..1 from 180 to 1,600.
`windFace` is the expression `gale` (lips off the teeth, cheeks flapping) over whatever is on the face; from 1,000 to 10,000 the eyes make their peace with it and the cheeks do not. From 300 the body stretches along the velocity (`smear`, up to about twice as long); the kit keeps the head out of that.
When idle or celebrating he may slide round to face the camera (`show` fidgets, `starDance`); any input puts him back on the physics yaw in the same frame.
Backwards faster than 26: `backwards()` takes over in most actions: seat first, legs beating like wings on either side of it, hands up as on a roller coaster. Every backwards long jump squashes him, pumps the seat up further (out of the belly) and makes the face happier; he looks at the camera wherever that is. `a.pinned` (all that speed and a wall behind him): he swells and hums, and is not smeared.

Tuning: snappiness is `stage.stiffness` / `stage.damping` (0.85 / 0.3 snaps, 1 / 0 is exact, 0.5 / 0.35 is lazy); hand-made wobble is `stage.jitter`; how
often lapses happen is `nextLapse` in reactions.ts; how often fidgets, `wait` in fidgets.ts.

## What the tricks do to him

`GLITCHES` in reactions.ts, one entry per GlitchId (a Record): `hit`, at the moment it happens, and `act`, some seconds of performance over whatever the action does. Some have a place of their own because they last; it says where.

| | |
|---|---|
| blj | `backwards()`, above |
| tunnel | toothpaste: thin and long, then a bulge runs down him from the end that is out first to the other, plop; then he looks back at the wall |
| parallel | the wind of it (`gale`); once he is slow again he looks left and right: everything is where it was |
| upwarp | the top of him is up there already; the legs are three times as long for a moment, and are sent for |
| ledgeMagnet | the hands got there first: arms like rubber bands, two metres of them; the body follows, goes flat on the wall, and swings (`ledgeHang`, `a.yankedAt`) |
| firstie | both soles flat on the wall behind him, knees round the ears, a grin; then a dart with legs twice as long |
| signFlip | the hips turn at once, everything flies outwards, and the head goes on looking the old way for 0.17 s before it comes round, too far (`turnRound`, `puppet.wring`) |
| poundStorage | `fill()`: a paunch, then a ball with a man round it, arms and legs getting shorter, the head sinking in, eyes out, swaying. When it is spent he goes up on legs like springs |
| airSwim | `swimAir()`: on his back, smug, watching you between his boots; with nothing to do he lies in a deckchair that is not there |
| propFly | `carry()`: he hauls at what he stands on; tired, trembling, and at last at attention, saluting |
| cloneCrate | looks from one to the other, and counts |
| pauseBuffer | `footing()`, for half a second after a pause in mid-air (`FOOTING`): stands there, looks down, looks at you, shrugs. The jump pushes itself off with legs like springs |
| cornerPop | `pressed()`, while the physics shakes him in a corner: out of the hips and into the head, like a spot. Then it bursts (freefall 3) |
| slopeInvert | uphill on his seat, feet first, fingers dragging, at a loss |
| ragdollCancel | from spaghetti to the parade ground in one frame: heels together, chest out, salute (`puppet.stiffen`) |
| tposeGlide | a perfect T. Nothing may be added to it, wind included |
| airStrafe | an aeroplane; banks by how fast he turns |
| bhop | paws, big feet together, and the ears |
| surfBoost | low on a board that is not there, both hands telling everybody to hang loose |
| npcStorage | full like poundStorage while held; let go, once round, and then every limb trailing (freefall 2) |
| overflow | one part after another blows up (`TOO_MUCH`: feet, seat, belly, hands, ears, nose, head) and none gives it back; then all of it, plop, and he is serious |

## The kit

- **Rig**: scale is per bone and never shears children. A hand can be 4x on an arm like a stick; the child only moves. `inherit` bones (fingers, face) take their parent's size.
  Bind pose = T-pose, every bone axis-aligned, metres, facing +Z, own left = +X.
- **One mesh, one texture, one draw call** per character. `MeshBuilder` makes lofts, tubes, blobs and boxes with bone weights; `Atlas` packs painted tiles (sizes in multiples of 8).
- **Head**: one skin whose pole is the mouth, so lips can go anywhere, even round to the ears, and the face stretches after them. Rebuilt on the CPU when the face changes.
- **Face**: ~50 numbers (`NEUTRAL` documents each). `EXPRESSIONS`: neutral, seriousness, joy, manic, terror, smug, strain, scream, dead, hunger, betrayal, enlightenment, disgust, confusion,
  slasher, ooh, pain, asleep, bliss, rage, stuffed, gale, vacant.
- **Loose parts**: verlet chains, and a ragdoll that blends in and out (`stage.limp`).

### Directing: called once per pose tick

```ts
(stage, puppet, dt) => {
  stage.take(WAVE);                       // a compiled pose; starts from REST every tick
  stage.turn('head', 0, 30, 0);           // more, in degrees: pitch, yaw, roll
  stage.arm('L', [1, 0.4, 0], [0, 1, 0]); // aim a limb: upper arm, forearm as [out, up, forward], in the axes of the CHEST
  stage.spinAbout(1, 0, 0, t * 360);      // whole body, any axis, about height stage.pivot
  stage.fps = 8; stage.stiffness = 1; stage.damping = 0; stage.jitter = 0; stage.limp = 0; stage.flat = 0;
  puppet.puff('handL', 3);                // this big for as long as you keep asking
  puppet.lookAt = somewhere;              // Vector3 in three.js space, or null; stage.headTurn / neckLimit / overShoulder say how
  puppet.face.express('smug').add({ jaw: 0.2 }).mix('terror', 0.3);
}
```
At any time, from events: `puppet.inflate('head', 2, 0.3)`, `puppet.bump(-6)` (squash; + stretches), `puppet.face.flash('scream', 1)`, `puppet.face.talk(0.8)`, `puppet.shake(1)`,
`puppet.stiffen()` (a ragdoll no longer), `puppet.cue()`. Per frame: `puppet.nudge`, `puppet.twist`, `puppet.wring` (the head that much further round than the hips), `puppet.smear` (longer that way; `FACE_FIRST` keeps the head out of most of it).
A pose with `arms: 'body'` gives its arms in body space instead: for anything that has to point forward while the chest is turned (a punch). The hero's `a.grip(side, elbow, hand, turn)` puts a hand at a point in body space, metres, by way of an elbow; call it last.
Parts for puff/inflate: head belly bum bumL bumR chest torso neck neckLong handL/R armL/R armLongL/R legL/R legLongL/R footL/R nose ears.

## How to build an NPC

```ts
import { basicTiles, blotches, bodyFrom, boot, buildPuppet, faceFrom, hairFringe, headFrom, pose, shorts, type FigureSpec } from '../character/kit/index.ts';

const body = bodyFrom({ leg: 0.95, trunk: 0.75, hips: 0.13, belly: 0.14, chest: 0.19, neck: 0.055, depth: 0.8, bum: 0.05, arm: 0.42, girth: 0.75 });
const head = headFrom(body, 0.15, 0.24, 0.17, { lumps: [{ az: 0, el: -1.1, amp: 0.35, sharp: 4 }] });   // lumps are where the character is
const look: FigureSpec = {
  body, head, face: faceFrom(head, { eye: 0.05, nose: { length: 0.16, r: 0.022, droop: 0.7 } }),
  tiles: {
    ...basicTiles({ skin: '#cdbfae', spots: ['#9aa38c', '#e2d3c4'], hair: '#8d8d92', strands: ['#c8c8d0', '#5a5a60'], iris: '#7aa7c7', torso: blotches('#e8e6df', ['#fff']) }),
    cloth: { w: 32, h: 32, paint: blotches('#23262e', ['#343947']) },
  },
  dress(f) {
    shorts(f, { waist: body.hips + 0.08, leg: 0.12, tile: 'cloth', flare: 1.2 });
    for (const side of ['L', 'R'] as const) boot(f, side, { long: 0.32, wide: 0.1, high: 0.08, shaft: 0.1, tile: 'cloth', soleTile: 'cloth' });
    hairFringe(f, { el: 0.1, count: 7, long: 0.1 });
    // anything else: f.shell(...), f.builder.tube / loft / blob / box(..., [['head', 1]], ...)
  },
};
const STAND = pose({ armL: [0.1, -1, 0], foreL: [0, -1, 0], armR: [0.1, -1, 0], foreR: [0, -1, 0] });
const watcher = buildPuppet(look, (stage, puppet) => {
  stage.take(STAND); stage.jitter = 0; stage.headTurn = 1; stage.neckLimit = 170;
  puppet.lookAt = heroHead;                       // never blinks: seriousness has googly = 0
  puppet.face.express('seriousness');
});
scene.add(watcher.object);
// every frame; far = small on screen, say over 40 m from the camera: slow pose clock, nothing loose, about a quarter of the cost
watcher.update(dt, { x, y, z, yaw, vx, vy, vz, floorY }, far);
```
Characters built from the same `look` object share texture and material. For an entity's scale set `watcher.object.scale`; do not put it under a scaled or moving parent (partWorld and lookAt assume none).
Things with bones of their own come in pairs: `moustacheBones` + `moustache`, `hatBones` + `coneHat`, `tailBones` + `vest`, `noteBones` + `note`, `fistBones` + `fists`; put the bones and chains in the spec.
A chain may `flutter` in the wind, and with `out` it lies on something and never goes into it. `ears: { flare: 1 }` turns ears to the front.
Needed tiles: whatever `basicTiles` returns; missing tiles, bones and names throw.

## Looking at it

In the real game, as film strips, one row a move: `ROWS="run punch dive carry ride" VIEW=chase|side|front|back OUT=name node tools/look.mjs tools/hero-reel.mjs --size 1280x720` (chase is what the player sees, pixel for pixel; the moves are listed in the file, one row `g...` per trick and `v...`, `air...`, `back...`, `up...` for speeds; `CRT=0.6` puts the television in front),
and along a route: `ROUTES="nail:248,312" node tools/look.mjs tools/route-shots.mjs --size 1280x720`.
