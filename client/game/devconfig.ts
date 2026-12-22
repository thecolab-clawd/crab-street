// A playable MatchConfig from as little JSON as possible. Only used by the dev hook.
import type { ControllerDef, MatchConfig } from '../../shared/types.ts';
import { PLAYERS } from '../../shared/constants.ts';
import { ROSTER, DAVE_LOOK } from '../../shared/content/roster.ts';
const COLORS = ['#ffd21f', '#37e0ff', '#ff5fc4', '#8dff4a', '#ff8a3c', '#b79bff'];
export function makeConfig(o: Partial<MatchConfig> & { humans?: Partial<ControllerDef>[] } = {}): MatchConfig {
  const { humans, ...rest } = o, E = { pace: 60, shot: 60, pass: 65, skill: 50, tackle: 65, body: 70 };
  const controllers = (humans ?? [{}]).map((h, i): ControllerDef => ({ slot: i, team: 0, scope: 'team', body: (h.team ?? 0) * 3 + (h.slot ?? i) % 3, name: `P${i + 1}`, color: COLORS[i], autoSwitch: 'full', ...h }));
  return { id: 'dev', seed: 7, mode: 'first5', target: 5, seconds: 0, court: 'krd', ball: 'classic', difficulty: 'street', powerups: true, time: 'default',
    teams: [{ name: 'Ponsonby Pigeons', short: 'PON', kit: { primary: '#ff4b1f', secondary: '#f3ead6', accent: '#171412', pattern: 'hoops', crest: 1 } }, { name: 'Bluff Oysters', short: 'BLF', kit: { primary: '#15a89f', secondary: '#13263a', accent: '#f4c22b', pattern: 'sash', crest: 2 } }],
    lineup: Array.from({ length: PLAYERS }, (_, i) => { if (i >= 6) return { name: i === 6 ? 'Dave' : 'The Other Dave', stats: E, look: DAVE_LOOK, superId: 'yarn', celebration: 'teatime', keeper: 'dave' as const }; const r = ROSTER[i]; return { name: r.name, stats: r.stats, look: r.look, superId: r.superId, celebration: r.celebration }; }), controllers, ...rest };
}
