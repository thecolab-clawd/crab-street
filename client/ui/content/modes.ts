import type { Difficulty, ModeId } from '../../../shared/types.ts';
export interface ModeDef { id: ModeId; name: string; blurb: string; target: number; seconds: number; }
export const MODES: ModeDef[] = [
  { id: 'first5', name: 'First to Five', blurb: 'Five goals. Home by dark.', target: 5, seconds: 0 },
  { id: 'timed', name: 'Three Minutes', blurb: 'Most goals when the whistle goes. Level means next goal wins.', target: 0, seconds: 180 },
  { id: 'panna', name: 'Panna Rules', blurb: 'Through the legs counts as a goal. So does a goal.', target: 7, seconds: 0 },
  { id: 'golden', name: 'Next Goal Wins', blurb: 'One goal. No second opinion.', target: 1, seconds: 0 },
];
export const modeById = (id: ModeId) => MODES.find(m => m.id === id) ?? MODES[0];
export const DIFFS: { id: Difficulty; name: string; blurb: string; pay: number }[] = [
  { id: 'kickabout', name: 'Kickabout', blurb: 'They let you have the first one.', pay: .6 },
  { id: 'street', name: 'Street', blurb: 'They want the ball back.', pay: 1 },
  { id: 'legend', name: 'Legend', blurb: 'They have done this before.', pay: 1.4 },
  { id: 'nightmare', name: 'Nightmare', blurb: 'They know what you had for lunch.', pay: 1.9 },
];
