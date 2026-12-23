/** The rubber puppet kit: see ../README.md for how to build a character with it. */
export { Atlas, blotches, hairs, speckle, stain, type Painter, type TileSet } from './atlas.ts';
export { basicTiles, bodyFrom, faceFrom, faceSmudges, headFrom } from './basics.ts';
export { alongChain, MeshBuilder, type Ring, type Weights } from './build.ts';
export { Face, type Expression, type FaceParams } from './face.ts';
export { buildPuppet, prepare, Figure, onHead, type BodySpec, type FigureSpec } from './figure.ts';
export { faceUV, type HeadSpec } from './head.ts';
export type { ChainDef } from './loose.ts';
export * from './math.ts';
export { jointIndex, JOINTS, mirror, Pose, pose, Stage, T_POSE, type PoseData } from './pose.ts';
export { Puppet, type Director, type Footing, type PuffPart } from './puppet.ts';
export { Rig, type BoneDef } from './rig.ts';
export * from './wardrobe.ts';
