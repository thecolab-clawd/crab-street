// A kind hand for people playing against bots: truer feet, longer legs in a tackle, defenders who let them look up. None of it bends the ball in flight,
// and none of it applies between people. A pure reading of the match setup, so every machine agrees on it.
import { TEAM_SIZE, teamOf } from '../constants.ts';
import type { MatchConfig, MatchState } from '../types.ts';
import { ASSIST } from './tune.ts';
import { clamp } from './math.ts';

/** How much a team's people are helped, 0..1. Two sharing a team count for more: they have one bot between them to tidy up. */
export function help(c: MatchConfig, team: number): number {
  let mine = 0, roam = 0; for (const d of c.controllers) { if (d.team !== team) return 0; mine++; if (d.scope === 'team') roam++; }
  return mine ? clamp(ASSIST.level[c.difficulty] + (roam > 1 ? ASSIST.pair[c.difficulty] : 0), 0, 1) : 0;
}
/** The same for one body: only while a person has hold of it. */
export const aided = (s: MatchState, c: MatchConfig, i: number) => (i >= 0 && i < 2 * TEAM_SIZE && s.players[i].slot >= 0 ? help(c, teamOf(i)) : 0);
/** How far a bot goes easy: most at the start, while people find their feet. */
export const ease = (s: MatchState, c: MatchConfig, team: number) => { const h = help(c, 1 - team); return h ? h * (1 + ASSIST.early * clamp(1 - s.clock / ASSIST.earlyFor, 0, 1)) : 0; };
