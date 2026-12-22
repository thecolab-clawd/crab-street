// Turns menu choices into a MatchConfig. Body order is fixed by shared/constants: team 0, team 1, keeper 0, keeper 1.
import type { Appearance, ControllerDef, CourtId, Difficulty, LineupEntry, MatchConfig, ModeId, Stats, Team, TeamInfo } from '../../shared/types.ts';
import { OUTFIELD, TEAM_SIZE } from '../../shared/constants.ts';
import { DAVE_LOOK, ROSTER, rosterById } from '../../shared/content/roster.ts';
import { profile, type Active } from '../profile.ts';
import type { Fighter, SlotDevice } from './api.ts';
import { rng } from './art.ts';
import { DAVE_STATS, type TourMatch } from './content/tour.ts';
import { crewById, crewInfo, settleKits } from './content/teams.ts';
import { HUMAN_COLORS } from './content/names.ts';

export interface Human { deviceId: string; team: Team; fighter: Fighter; scope: 'team' | 'player'; color?: string; name: string; }
export interface MatchPlan {
  mode: ModeId; target: number; seconds: number; court: CourtId; time: 'default' | 'alt'; ball: string; difficulty: Difficulty; powerups: boolean;
  teams: [TeamInfo, TeamInfo]; squads?: [Fighter[]?, Fighter[]?]; humans: Human[];
}
const EVEN: Stats = { pace: 65, shot: 65, pass: 65, skill: 65, tackle: 65, body: 65 };
export function fighterOf(a: Active): Fighter {
  if (a.kind === 'custom') { const l = profile.data.looks[a.slot]; if (l) return { id: 'custom' + a.slot, name: l.name, look: l.look, stats: EVEN, superId: l.superId, celebration: l.celebration }; }
  return rosterFighter(a.kind === 'roster' ? a.id : ROSTER[0].id);
}
export function rosterFighter(id: string): Fighter {
  if (id.startsWith('dave')) return { id, name: id === 'dave' ? 'Dave' : 'The Other Dave', look: DAVE_LOOK, stats: DAVE_STATS, superId: 'yarn', celebration: 'teatime' };
  const r = rosterById(id) ?? ROSTER[0]; return { id: r.id, name: r.name, look: r.look, stats: r.stats, superId: r.superId, celebration: r.celebration };
}
const KEEPER: Stats = { pace: 60, shot: 50, pass: 65, skill: 50, tackle: 65, body: 70 };
const entry = (f: Fighter): LineupEntry => ({ name: f.name, stats: { ...f.stats }, look: { ...f.look } as Appearance, superId: f.superId, celebration: f.celebration });

export function buildMatch(p: MatchPlan): { config: MatchConfig; devices: SlotDevice[] } {
  const seed = (Math.random() * 2 ** 31) | 0, r = rng(seed), used = new Set(p.humans.map(h => h.fighter.id));
  const pool = ROSTER.filter(x => x.id !== 'clawd').map(x => ({ x, o: r() })).sort((a, b) => a.o - b.o).map(x => x.x.id);
  const lineup: LineupEntry[] = new Array(OUTFIELD), controllers: ControllerDef[] = [];
  for (const team of [0, 1] as const) {
    const base = team * TEAM_SIZE, mine = p.humans.map((h, slot) => ({ h, slot })).filter(x => x.h.team === team).slice(0, TEAM_SIZE); let at = 0;
    for (const { h, slot } of mine) { lineup[base + at] = entry(h.fighter); controllers.push({ slot, team, scope: h.scope, body: base + at, name: h.name, color: h.color ?? HUMAN_COLORS[slot], autoSwitch: profile.settings.autoSwitch }); at++; }
    const squad = [...(p.squads?.[team] ?? [])];
    for (; at < TEAM_SIZE; at++) { let f = squad.shift(); if (!f) { const id = pool.find(i => !used.has(i)) ?? pool[at]; f = rosterFighter(id); } used.add(f.id); lineup[base + at] = entry(f); }
  }
  for (const n of ['Dave', 'The Other Dave']) lineup.push({ name: n, stats: KEEPER, look: { ...DAVE_LOOK }, superId: 'yarn', celebration: 'teatime', keeper: 'dave' });
  controllers.sort((a, b) => a.slot - b.slot);
  const config: MatchConfig = { id: 'local-' + seed.toString(36), seed, mode: p.mode, target: p.target, seconds: p.seconds, court: p.court, ball: p.ball, difficulty: p.difficulty, powerups: p.powerups, time: p.time, teams: settleKits(p.teams[0], p.teams[1]), lineup, controllers, ...(p.mode === 'training' ? { introTicks: 0 } : {}) };
  return { config, devices: controllers.map(c => ({ slot: c.slot, deviceId: p.humans[c.slot].deviceId })) };
}
/** The device a solo player is holding. kb2 only counts when two people share the keyboard. */
export const soloDevice = (last: string) => (last === 'kb2' ? 'kb1' : last);

export function tourPlan(m: TourMatch, me: Fighter, deviceId: string): MatchPlan {
  const cap = rosterFighter(m.captain); const stats = { ...cap.stats }; for (const k of Object.keys(m.lift) as (keyof Stats)[]) stats[k] = Math.min(99, stats[k] + m.lift[k]!);
  return { mode: m.mode, target: m.target, seconds: m.seconds, court: m.court, time: m.time, ball: profile.data.ball, difficulty: m.difficulty, powerups: m.powerups, teams: [crewInfo(crewById(profile.data.quick.home)), { name: m.crew, short: m.short, kit: m.kit }], squads: [, [{ ...cap, stats }, ...m.others.map(rosterFighter)]], humans: [{ deviceId, team: 0, fighter: me, scope: 'team', name: 'You' }] };
}
