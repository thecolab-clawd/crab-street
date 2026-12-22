// Training: one lesson at a time. The HUD counts match events; no drill needs anything the sim does not already report.
import type { GlyphName } from '../../input/types.ts';
import type { EvKind } from '../../../shared/types.ts';
export interface Drill {
  id: string; name: string; tell: string; keys: [GlyphName, string][];
  /** 'run' counts metres covered; otherwise the event kind that counts. */
  count: 'run' | EvKind; need: number; unit: string; done: string; heat?: boolean;
  /** Only events a player did to themselves: the sim reports a wall run as a wall pass with one name on it. */ alone?: boolean;
}
export const DRILLS: Drill[] = [
  { id: 'move', name: 'Move', tell: 'Run about. Hold sprint for more of it.', keys: [['move', 'Move'], ['sprint', 'Sprint']], count: 'run', need: 45, unit: 'metres', done: 'Legs work. Good start.' },
  { id: 'pass', name: 'Pass', tell: 'Face a mate and pass. Hold it for longer ones.', keys: [['pass', 'Pass'], ['lob', 'Lob']], count: 'pass', need: 4, unit: 'passes', done: 'They looked surprised. Keep at it.' },
  { id: 'switch', name: 'Switch', tell: 'Off the ball, jump to another of your players.', keys: [['switch', 'Switch player'], ['aim', 'Pick by direction']], count: 'swap', need: 4, unit: 'switches', done: 'Three bodies, one brain.' },
  { id: 'shoot', name: 'Shoot', tell: 'Hold to load it up, let go to hit it.', keys: [['shoot', 'Hold, then let go']], count: 'goal', need: 2, unit: 'goals', done: 'Dave says sorry.' },
  { id: 'tackle', name: 'Tackle', tell: 'Get side on, wait for the touch, then nick it.', keys: [['close', 'Jockey'], ['shoot', 'Tackle'], ['lob', 'Slide'], ['pass', 'Shove']], count: 'tackle', need: 3, unit: 'tackles', done: 'Ball first. Mostly.' },
  { id: 'skill', name: 'Skills', tell: 'Flick towards or away from where you face. Add sprint or close control for the good ones.', keys: [['aim', 'Flick'], ['stepover', 'Step-over'], ['close', 'Close control']], count: 'skill', need: 6, unit: 'skills', done: 'Show-off.' },
  { id: 'chain', name: 'Chain them', tell: 'Start another trick before the bar runs out. Each link pays more. The same trick twice pays half.', keys: [['aim', 'One trick'], ['stepover', 'Then a different one']], count: 'combo', need: 4, unit: 'links', done: 'That is a sentence, not a word.' },
  { id: 'wall', name: 'Wall run', tell: 'Sprint into the boards with the ball and hit step-over. Up, along, and gone.', keys: [['sprint', 'Run at the wall'], ['stepover', 'As you get there']], count: 'wallpass', need: 2, unit: 'wall runs', done: 'The wall is on your side.', alone: true },
  { id: 'send', name: 'Full Send', tell: 'Meter is full. Get on the ball, find some room, let it go.', keys: [['super', 'Full Send']], count: 'super', need: 1, unit: 'sent', done: 'That was not a request.', heat: true },
];
