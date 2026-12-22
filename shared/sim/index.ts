// Public face of the simulation.
export { createMatch, cloneState, lerpState, emptyInput, setControllers, levelOf } from './state.ts';
export { step } from './step.ts';
export { createBrain, think } from './ai.ts';
export type { Brain } from './ai.ts';
export { createLocalSession } from './session.ts';
export type { LocalSession } from './session.ts';
