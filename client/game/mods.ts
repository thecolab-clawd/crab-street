// The single door to other people's modules used by the 3D side.
export { createStage, createBall, type Stage } from '../render/index.ts';
export { createCourt } from '../courts/index.ts';
export { loadCharacters, createCharacter, PLAYS } from '../chars/index.ts';
export { cloneState, emptyInput } from '../../shared/net/sim.ts';
export { createLocalSession } from './dev/session.ts';
