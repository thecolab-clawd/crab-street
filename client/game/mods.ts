// The single door to other people's modules used by the 3D side.
export { createStage, createBall, type Stage } from '../render/index.ts';
export { createCourt } from '../courts/index.ts';
export { loadCharacters, createCharacter, PLAYS } from '../chars/index.ts';
export { cloneState, emptyInput } from '../../shared/sim/index.ts';
export { createLocalSession } from '../../shared/sim/session.ts';
