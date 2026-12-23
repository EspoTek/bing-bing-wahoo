/**
 * The shared contracts. Every module talks to the others only through what is in here.
 *
 * SPACE    Sim units: 1 unit = 1 cm. The player is 160 tall and runs at 32 units per tick.
 *          three.js world = sim units * UNIT (metres). Y is up.
 * YAW      Radians. 0 faces +Z, and yaw grows towards +X:  dir = (sin yaw, 0, cos yaw).
 * TIME     The sim steps at a fixed 30 Hz (TICK). Speeds are units per TICK, not per second.
 *          Rendering interpolates between prevPos and pos with FrameView.alpha.
 * UNIVERSE Collision looks coordinates up modulo PU, so the whole level repeats every PU units.
 *          `pos` is the true, unwrapped position. Use wrapPU() to get the position in the level.
 */

export const TICK = 1 / 30;
export const UNIT = 0.01;
/** Period of the parallel universes, in sim units. */
export const PU = 32768;

export interface Vec3 { x: number; y: number; z: number }

/** Coordinate as collision sees it: the true coordinate wrapped into [-PU/2, PU/2). */
export function wrapPU(v: number): number {
  return v >= -PU / 2 && v < PU / 2 ? v : v - PU * Math.floor((v + PU / 2) / PU);
}
/** Which parallel universe a true coordinate lies in. 0 is the real one. */
export function indexPU(v: number): number {
  return Math.floor((v + PU / 2) / PU);
}

// ---------------------------------------------------------------- input

/** What the player asked for during one tick. Built by shell/, by a TAS route, or by a test. */
export interface InputFrame {
  /** Stick, already rotated into WORLD space by the camera yaw. Magnitude 0..1. */
  moveX: number;
  moveZ: number;
  /** Held right now. */
  jump: boolean;
  crouch: boolean;
  attack: boolean;
  /** Went down since the last tick (latched, so a tap shorter than a tick still counts). */
  jumpPressed: boolean;
  crouchPressed: boolean;
  attackPressed: boolean;
  /** Camera yaw this tick (direction the camera looks), for tricks that care about it. */
  camYaw: number;
  /** True on the first tick after the game was unpaused. The sim has opinions about this. */
  resumed: boolean;
}

export const NO_INPUT: Readonly<InputFrame> = Object.freeze({
  moveX: 0, moveZ: 0, jump: false, crouch: false, attack: false,
  jumpPressed: false, crouchPressed: false, attackPressed: false, camYaw: 0, resumed: false,
});

// ---------------------------------------------------------------- player

export type Action =
  // ground
  | 'idle' | 'walk' | 'brake' | 'turnaround' | 'crouch' | 'crawl' | 'crouchSlide' | 'slide' | 'bellySlide'
  | 'land' | 'poundLand' | 'punch' | 'slideKick' | 'getUp'
  // air
  | 'jump' | 'doubleJump' | 'tripleJump' | 'backflip' | 'sideflip' | 'longJump' | 'wallKick' | 'wallSlide'
  | 'dive' | 'rollout' | 'jumpKick' | 'groundPound' | 'freefall' | 'steepJump' | 'surf'
  // other
  | 'ledgeHang' | 'ledgeClimb' | 'swimIdle' | 'swim' | 'swimDash' | 'bonk' | 'ragdoll' | 'tpose'
  | 'swallowed' | 'grabbed' | 'respawn' | 'starDance';

/** Every glitch the engine knows. Never shown to the player as text: they drive sound, faces, his body, and dust and sparks. The picture itself never breaks. */
export type GlitchId =
  | 'blj'            // backwards long jump: negative speed has no cap
  | 'tunnel'         // passed through a wall because the quarter step skipped over it
  | 'parallel'       // entered another parallel universe
  | 'upwarp'         // snapped up a ledge that should have been a wall
  | 'ledgeMagnet'    // grabbed a ledge from absurdly far away because speed was high
  | 'firstie'        // frame-perfect wall kick kept (and grew) all speed
  | 'signFlip'       // huge backwards speed became huge forwards speed
  | 'poundStorage'   // fall speed stored by a cancelled ground pound and paid back by the next jump
  | 'airSwim'        // still "swimming" after leaving the water
  | 'propFly'        // riding the crate that is being carried
  | 'cloneCrate'     // one crate became two
  | 'pauseBuffer'    // jumped again in mid-air because unpausing says you are on the ground
  | 'cornerPop'      // squeezed out of a corner at silly speed
  | 'slopeInvert'    // slid uphill, gaining speed
  | 'ragdollCancel'  // jumped out of a ragdoll with all of its speed
  | 'tposeGlide'     // the animation state broke and gravity forgot about you
  | 'airStrafe'      // Source-style air strafing gained speed
  | 'bhop'           // jumped on the landing tick, skipping friction
  | 'surfBoost'      // surfed a ramp and left it faster
  | 'npcStorage'     // an NPC held you still while your speed kept counting
  | 'overflow';      // a number got too big and came back wrong

export interface PlayerView {
  /** True position of the feet, unwrapped. prevPos is last tick's. */
  pos: Vec3;
  prevPos: Vec3;
  /** Direction of the body. */
  yaw: number;
  prevYaw: number;
  /** Signed speed along yaw, units per tick. Negative while going backwards. */
  forwardVel: number;
  /** Actual velocity used this tick. */
  vel: Vec3;
  action: Action;
  /** Ticks since this action began. */
  actionTicks: number;
  /** Variant inside an action: punch combo step, which idle fidget, landing type... */
  actionArg: number;
  prevAction: Action;
  grounded: boolean;
  inWater: boolean;
  /** Height of the floor under the player and its normal. */
  floorY: number;
  floorNormal: Vec3;
  floorSurface: SurfaceId;
  /** Set while touching a wall this tick. */
  wallNormal: Vec3 | null;
  /** Entity being carried, or null. */
  heldId: number | null;
  /** Entity swallowing / holding the player, or null. */
  holderId: number | null;
  /** Speed stored by poundStorage / npcStorage, for the character to look full of. */
  storedSpeed: number;
  /** Glitches in effect this tick. */
  glitches: ReadonlySet<GlitchId>;
  /** 0 = calm, grows without limit as the player breaks more of the game at once; decays over a few seconds. */
  chaos: number;
  /** Stick as given this tick, world space. */
  moveX: number;
  moveZ: number;
}

// ---------------------------------------------------------------- entities

export type EntityKind = 'star' | 'crate' | 'npc' | 'platform' | 'cannon' | 'coin';

/** The cast. Behaviour lives in sim/, looks live in npc/. */
export type NpcVariant =
  | 'gulper'     // enormous mouth; swallows the player whole, then spits them out very fast
  | 'thief'      // points, shouts, takes a star and runs away cackling; catch them
  | 'slider'     // slides over the ground in a rigid pose, never walking; shoves the player
  | 'screamer'   // zooms in on the player's face and screams; holds them still meanwhile
  | 'belly'      // lies on their back, inflated; a trampoline
  | 'looper'     // does backwards long jumps up a staircase for ever, in the background
  | 'dancer'     // dances; never explains
  | 'watcher'    // stands perfectly still, turns only their head, drop-dead serious
  | 'swimmer'    // swims through the air
  | 'vibrator'   // stuck in a wall corner, shaking harder and harder, then is launched
  | 'orbiter';   // orbits something while T-posing

export interface EntityView {
  id: number;
  kind: EntityKind;
  /** npc: an NpcVariant. star/crate/platform: a style name from the level. */
  variant: string;
  pos: Vec3;
  prevPos: Vec3;
  yaw: number;
  prevYaw: number;
  /** Uniform scale. */
  scale: number;
  /** Free-form behaviour state name, e.g. 'idle', 'chase', 'chew', 'spit'. Documented in sim/README.md. */
  state: string;
  stateTicks: number;
  /** False when collected, stolen or hidden. */
  active: boolean;
  /** Extra numbers a look may need (phase, mood, target...). Documented in sim/README.md. */
  data: Record<string, number>;
}

// Measures of theirs that the sim plays by and their looks are made to.
/** Copies of crates there can be at once. They are appended to the level's own. */
export const MAX_CLONES = 24;
/** Ticks that going down a gulper's throat takes. */
export const SWALLOW_TICKS = 6;
/** A belly of scale 1: how high the top of it is, and how far from the middle it can be landed on. */
export const BELLY = { top: 135, reach: 125 } as const;

// ---------------------------------------------------------------- events

export type SimEvent =
  | { type: 'jump'; action: Action; speed: number }
  | { type: 'land'; impact: number; surface: SurfaceId }
  | { type: 'step'; surface: SurfaceId; speed: number }
  | { type: 'bonk'; speed: number; pos: Vec3 }
  | { type: 'punch'; combo: number }
  | { type: 'pound'; impact: number }
  | { type: 'dive' }
  | { type: 'ledge' }
  | { type: 'splash'; speed: number; pos: Vec3; entering: boolean }
  | { type: 'bounce'; speed: number }
  | { type: 'grab'; id: number }
  | { type: 'throw'; id: number; speed: number }
  | { type: 'crateBreak'; pos: Vec3 }
  | { type: 'coin'; pos: Vec3; total: number }
  | { type: 'star'; starId: string; index: number; count: number; total: number; pos: Vec3 }
  | { type: 'allStars' }
  | { type: 'npc'; id: number; variant: NpcVariant; what: 'notice' | 'talk' | 'scream' | 'swallow' | 'chew' | 'spit' | 'steal' | 'laugh' | 'hurt' | 'shove' | 'launch' }
  | { type: 'glitch'; id: GlitchId; power: number; pos: Vec3 }
  | { type: 'universe'; x: number; z: number }
  | { type: 'respawn'; reason: 'fell' | 'burnt' | 'asked' };

// ---------------------------------------------------------------- level

export type SurfaceId =
  | 'default' | 'notSlippery' | 'slippery' | 'verySlippery' | 'ice'
  | 'surf'        // steep ramps that are never landed on: slide along them and keep all speed
  | 'bounce'      // trampoline
  | 'sticky'      // glue; BLJs love it
  | 'conveyor'    // pushes along CollisionTri.push
  | 'lava'        // burns the player's bum: launches them up
  | 'void';       // respawns the player

/** A one-sided collision triangle, counter-clockwise seen from its front. */
export interface CollisionTri {
  a: Vec3; b: Vec3; c: Vec3;
  surface: SurfaceId;
  /** Conveyor push, units per tick. */
  push?: Vec3;
  /** Invisible: the renderer never draws it and the camera passes through it. */
  invisible?: boolean;
}

/** Every texture in the game. level/ picks them, render/ paints them. An unknown id throws. */
export const MATERIALS = [
  'grass', 'grassDark', 'dirt', 'sand', 'rock', 'cliff', 'snow', 'ice', 'lava',
  'brick', 'brickRed', 'plaster', 'plasterPink', 'planks', 'log', 'roof', 'thatch',
  'concrete', 'concreteDark', 'devOrange', 'devGrey', 'metal', 'rust', 'hazard',
  'tiles', 'tilesDark', 'carpet', 'marble', 'gold', 'glass', 'bark', 'leaves', 'cardboard',
  'flesh', 'gum', 'teeth', 'cheese', 'rubber', 'conveyor', 'screen', 'wallpaper', 'pizza', 'flag',
] as const;
export type MaterialId = (typeof MATERIALS)[number];

/** Drawable geometry, in sim units. One entry per material per chunk of the level, ready for frustum culling. */
export interface LevelMesh {
  name: string;
  material: MaterialId;
  positions: Float32Array;
  normals: Float32Array;
  /** One texture repeat per uv unit. */
  uvs: Float32Array;
  /** Baked shade per vertex, rgb 0..1. */
  colors: Float32Array;
  indices: Uint32Array;
}

export interface WaterBox { minX: number; maxX: number; minZ: number; maxZ: number; surfaceY: number; floorY: number }

export type PlatformMotion =
  | { type: 'path'; points: Vec3[]; ticksPerLeg: number; pauseTicks: number }
  | { type: 'spin'; radPerTick: number }
  | { type: 'bob'; amplitude: Vec3; periodTicks: number };

export type EntitySpawn =
  | { kind: 'star'; id: string; pos: Vec3; /** PU this star exists in; omitted = the real universe. */ universe?: { x: number; z: number } }
  | { kind: 'coin'; pos: Vec3 }
  | { kind: 'crate'; pos: Vec3; yaw?: number; variant?: string }
  | { kind: 'cannon'; pos: Vec3; yaw: number; pitch: number; power: number }
  | { kind: 'platform'; pos: Vec3; yaw?: number; variant: string; tris: CollisionTri[]; meshes: LevelMesh[]; motion: PlatformMotion }
  | {
      kind: 'npc'; variant: NpcVariant; pos: Vec3; yaw: number; scale?: number;
      /** Waypoints for those that move. */
      path?: Vec3[];
      /** For a thief: the star they run off with. */
      starId?: string;
    };

/** A named part of the map. The first region that contains the player wins; music and fog follow it. */
export interface Region { id: RegionId; min: Vec3; max: Vec3 }
export type RegionId = 'meadow' | 'village' | 'castle' | 'lake' | 'construct' | 'mountain' | 'guts' | 'cave' | 'surf' | 'sky';

export interface LevelData {
  tris: CollisionTri[];
  meshes: LevelMesh[];
  waters: WaterBox[];
  entities: EntitySpawn[];
  regions: Region[];
  spawn: { pos: Vec3; yaw: number; camYaw: number };
  /** Below this the player respawns. */
  killY: number;
  /** Half-size of the square that normal play happens in. */
  halfSize: number;
}

// ---------------------------------------------------------------- the sim as everyone else sees it

export interface SimView {
  tick: number;
  player: PlayerView;
  entities: readonly EntityView[];
  starCount: number;
  starTotal: number;
  collected: ReadonlySet<string>;
  coins: number;
  level: LevelData;
  /** Straight-line check against level collision for the camera. Positions in true coordinates. Returns the hit distance or null for a clear line. */
  raycast(from: Vec3, to: Vec3): number | null;
}

// ---------------------------------------------------------------- per-frame view

/** Handed to everything that draws or sounds, once per rendered frame. */
export interface FrameView {
  sim: SimView;
  /** Seconds since the last frame, and since start. */
  dt: number;
  time: number;
  /** 0..1 between the previous tick and this one. */
  alpha: number;
  /** Interpolated player position WRAPPED into the level, in metres (three.js space). Draw the player here. */
  playerPos: Vec3;
  playerYaw: number;
  /** Direction the camera looks. */
  camYaw: number;
  /** The parallel universe the interpolated player is in. {0,0} is home. */
  universe: { x: number; z: number };
  paused: boolean;
}
