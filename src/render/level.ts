/**
 * The world's own geometry. All of it is one material: the paintings are layers of one texture array, every vertex knows which one it
 * is wearing (`mat`), and what each painting is like (shine, glow, where it has scrolled to) is in three small tables of uniforms. So a chunk of the map is
 * one draw call however many materials are in it.
 */
import * as THREE from 'three';
import { MATERIALS, UNIT, type LevelMesh, type MaterialId } from '../contracts.ts';
import { scatter } from '../math.ts';
import { makeWorldMaterial, oddLight } from './jank.ts';
import { worldPaint } from './studio.ts';

const COUNT = MATERIALS.length;
/** How a painting behaves, beyond its picture. */
interface Look { shine?: number; glow?: number; /** Texture repeats per second. */ scroll?: readonly [number, number]; /** Jumps to a random place this many times a second. */ static?: number; /** Swells in and out by this many metres. */ breathe?: number }
const LOOKS: Partial<Record<MaterialId, Look>> = {
  ice: { shine: 0.8 }, snow: { shine: 0.12 }, lava: { glow: 0.85, scroll: [0.03, 0.07], breathe: 0.05 },
  devOrange: { shine: 0.1 },
  metal: { shine: 0.55 }, tiles: { shine: 0.35 }, tilesDark: { shine: 0.4 }, marble: { shine: 0.5 }, gold: { shine: 1, glow: 0.12 },
  glass: { shine: 1 }, flesh: { shine: 0.55, breathe: 0.05 }, gum: { shine: 0.9, breathe: 0.035 },
  teeth: { shine: 0.75 }, cheese: { shine: 0.3 }, rubber: { shine: 0.4 }, pizza: { shine: 0.4 },
  conveyor: { scroll: [0, 0.6] }, screen: { glow: 1, static: 14 }, leaves: { shine: 0.1 },
};
const GLASS_OPACITY = 0.42;
const tables = { uShow: { value: new Float32Array(COUNT * 3) }, uOdds: { value: new Float32Array(COUNT * 4) }, uPlace: { value: new Float32Array(COUNT * 2) } };
MATERIALS.forEach((id, i) => {
  const { shine = 0, glow = 0, breathe = 0 } = LOOKS[id] ?? {};
  tables.uShow.value.set([shine, glow, breathe], i * 3);
  tables.uOdds.value.set(oddLight(i), i * 4);
});

const solid = makeWorldMaterial(worldPaint, tables, 'solid'), glass = makeWorldMaterial(worldPaint, tables, 'glass', GLASS_OPACITY);
/** One of each, for compiling their shaders before there is a world. */
export function swatches(): THREE.Group { return new THREE.Group().add(...[solid, glass].map(m => new THREE.Mesh(new THREE.BufferGeometry(), m))); }

const nameSeed = (name: string): number => { let h = 7; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 65521; return h; };
/** Every chunk came back from the light compiler a slightly different colour. You can see the joins. */
function chunkTint(name: string, k: number): number { return 1 + (scatter(nameSeed(name) + k * 0.37) - 0.5) * 0.07; }

const flat = (m: LevelMesh): boolean => m.material === 'flag';

/** Any number of level meshes as one thing to draw, in metres, with its origin where the data's origin is: to move it (platforms), move the object. Glass is drawn apart from the rest. */
export function levelMeshesToObject(meshes: readonly LevelMesh[], name: string): THREE.Mesh {
  const clear = meshes.filter(m => m.material === 'glass'), rest = meshes.filter(m => m.material !== 'glass');
  const object = rest.length ? merged(rest, solid, name) : merged(clear, glass, name);
  if (rest.length && clear.length) object.add(merged(clear, glass, `${name}:glass`));
  return object;
}

function merged(meshes: readonly LevelMesh[], material: THREE.ShaderMaterial, name: string): THREE.Mesh {
  const size = meshes.reduce((n, m) => n + m.positions.length / 3, 0), position = new Float32Array(size * 3), normal = new Float32Array(size * 3), color = new Float32Array(size * 3), uv = new Float32Array(size * 2), mat = new Float32Array(size);
  // Flags are cloth: seen from both sides, so their triangles are there twice.
  const index = new (size > 65535 ? Uint32Array : Uint16Array)(meshes.reduce((n, m) => n + m.indices.length * (flat(m) ? 2 : 1), 0));
  let v = 0, t = 0;
  for (const m of meshes) {
    const n = m.positions.length;
    for (let i = 0; i < n; i++) position[v * 3 + i] = m.positions[i]! * UNIT;
    normal.set(m.normals, v * 3); uv.set(m.uvs, v * 2);
    mat.fill(MATERIALS.indexOf(m.material), v, v + n / 3);
    const r = chunkTint(m.name, 0), g = chunkTint(m.name, 1), b = chunkTint(m.name, 2);
    for (let i = 0; i < n; i += 3) { color[v * 3 + i] = m.colors[i]! * r; color[v * 3 + i + 1] = m.colors[i + 1]! * g; color[v * 3 + i + 2] = m.colors[i + 2]! * b; }
    for (let i = 0; i < m.indices.length; i++) index[t++] = m.indices[i]! + v;
    if (flat(m)) for (let i = m.indices.length - 1; i >= 0; i--) index[t++] = m.indices[i]! + v;
    v += n / 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.setAttribute('mat', new THREE.BufferAttribute(mat, 1)); g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  const object = new THREE.Mesh(g, material);
  object.name = name;
  return object;
}

/** The level arrives in many small meshes, one per material per 30 metres; they are drawn in squares of this many metres. */
const CELL = 60;
/** All the pieces that lie in the same square of the map, square by square. */
export function squares(meshes: readonly LevelMesh[]): Map<string, LevelMesh[]> {
  const groups = new Map<string, LevelMesh[]>();
  for (const m of meshes) {
    let x = 0, z = 0;
    for (let i = 0; i < m.positions.length; i += 3) { x += m.positions[i]!; z += m.positions[i + 2]!; }
    const k = (UNIT * 3) / (m.positions.length * CELL), key = `${Math.floor(x * k)},${Math.floor(z * k)}`, group = groups.get(key);
    if (group) group.push(m); else groups.set(key, [m]);
  }
  return groups;
}

/** The island. Nothing in it moves, so nothing in it is asked for its matrix again. */
export function buildIsland(meshes: readonly LevelMesh[]): THREE.Group {
  const world = new THREE.Group();
  world.name = 'world';
  // Glass is a few panes, in one piece for the whole map.
  const panes = meshes.filter(m => m.material === 'glass');
  for (const [name, group] of squares(meshes.filter(m => m.material !== 'glass'))) world.add(levelMeshesToObject(group, name));
  if (panes.length) world.add(levelMeshesToObject(panes, 'glass'));
  world.traverse(o => { o.matrixAutoUpdate = false; });
  return world;
}

/** The textures that scroll and flicker. */
export function moveWorld(time: number): void {
  MATERIALS.forEach((id, i) => {
    const { scroll, static: hops } = LOOKS[id] ?? {}, put = (x: number, y: number): void => { tables.uPlace.value[i * 2] = x; tables.uPlace.value[i * 2 + 1] = y; };
    if (scroll) put((scroll[0] * time) % 1, (-scroll[1] * time) % 1);
    if (hops) { const k = Math.floor(time * hops); put(((k * 97) % 64) / 64, ((k * 41) % 64) / 64); }
  });
}
