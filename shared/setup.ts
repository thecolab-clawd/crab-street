// Turning choices into a MatchConfig. Every mode is the same config with a different list of controllers.
import { DAVE_LOOK, ROSTER, rosterById } from './content/roster.ts';
import { OUTFIELD, TEAM_SIZE, teamOf } from './constants.ts';
import { levelOf } from './sim/state.ts';
import type { ControllerDef, LineupEntry, MatchConfig, ModeId, RosterEntry, Team, TeamInfo } from './types.ts';

/** Marker colours in slot order: far apart in hue and lightness, and clear of both spot inks. */
export const SLOT_COLORS = ['#ffd23f', '#3fd0ff', '#ff5fa8', '#8cf05a', '#ff9a3c', '#c9a3ff'];
export type HumanOpts = Partial<ControllerDef> & { team?: Team };
export type SetupOpts = Partial<MatchConfig> & {
  /** The people playing, in slot order. Ignored when `controllers` is given. */
  humans?: HumanOpts[];
  /** Roster ids for each side, up to three each. Gaps are filled with characters nobody else is using. */
  picks?: [string[], string[]];
};
const RULES: Record<ModeId, { target: number; seconds: number }> = { first5: { target: 5, seconds: 0 }, timed: { target: 0, seconds: 180 }, panna: { target: 7, seconds: 0 }, golden: { target: 1, seconds: 0 }, training: { target: 0, seconds: 0 } };
const TEAMS: [TeamInfo, TeamInfo] = [
  { name: 'K Road Nightshift', short: 'KRD', kit: { primary: '#e8412a', secondary: '#1d1f24', accent: '#f3efe4', pattern: 'sash', crest: 0 } },
  { name: 'Bluff Deckhands', short: 'BLF', kit: { primary: '#14807c', secondary: '#f3efe4', accent: '#ffb02e', pattern: 'hoops', crest: 1 } },
];
export const lineupEntry = (r: RosterEntry): LineupEntry => ({ name: r.name, stats: { ...r.stats }, look: { ...r.look }, superId: r.superId, celebration: r.celebration });
export const keeperEntry = (): LineupEntry => ({ name: 'Dave', stats: { pace: 50, shot: 50, pass: 65, skill: 40, tackle: 60, body: 85 }, look: { ...DAVE_LOOK }, superId: 'comet', celebration: 'bow', keeper: 'dave' });

/** Six outfielders, no two alike where the roster allows it, then the two Daves. */
export function makeLineup(seed: number, picks: [string[], string[]] = [[], []]): LineupEntry[] {
  const used = new Set([...picks[0], ...picks[1]]), pool = ROSTER.filter(r => !used.has(r.id)); let h = (seed >>> 0) || 1;
  const draw = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return pool.length ? pool.splice((h >>> 8) % pool.length, 1)[0] : ROSTER[h % ROSTER.length]; };
  const out: LineupEntry[] = []; for (let i = 0; i < OUTFIELD; i++) out.push(lineupEntry(rosterById(picks[teamOf(i)][i % TEAM_SIZE]) ?? draw()));
  return [...out, keeperEntry(), keeperEntry()];
}
export function makeControllers(humans: HumanOpts[]): ControllerDef[] {
  const locked = [0, 0];
  return humans.map((h, n) => {
    const team = h.team ?? 0, scope = h.scope ?? 'team';
    return { slot: h.slot ?? n, team, scope, body: h.body ?? team * TEAM_SIZE + Math.min(TEAM_SIZE - 1, locked[team]++), name: h.name ?? `Player ${n + 1}`, color: h.color ?? SLOT_COLORS[(h.slot ?? n) % SLOT_COLORS.length], autoSwitch: h.autoSwitch ?? 'full' };
  });
}
export function makeConfig(o: SetupOpts = {}): MatchConfig {
  const { humans, picks, ...rest } = o, mode = o.mode ?? 'first5', given = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as Partial<MatchConfig>;
  const seed = o.seed ?? 1 + Math.floor(Math.random() * 0x7ffffffe); // outside the simulation, so chance is allowed here
  const c: MatchConfig = {
    id: `local-${seed}`, mode, ...RULES[mode], court: 'krd', ball: 'classic', difficulty: 'street', powerups: true, time: 'default', teams: structuredClone(TEAMS), ...(mode === 'training' ? { introTicks: 0 } : {}),
    ...given, seed, lineup: o.lineup ?? makeLineup(seed, picks), controllers: o.controllers ?? makeControllers(humans ?? []),
  };
  c.levels ??= [levelOf(c, 0), levelOf(c, 1)]; // settled now, so someone dropping out never changes how good a team is
  return c;
}

/* ------------------------------------------------ one helper per mode */
/** One person runs the whole of team 0. */
export const soloTeam = (o: SetupOpts = {}, me: HumanOpts = {}) => makeConfig({ ...o, humans: [{ team: 0, scope: 'team', ...me }] });
/** One person is one footballer for the whole match. */
export const lockedPlayer = (o: SetupOpts = {}, me: HumanOpts = {}) => makeConfig({ ...o, humans: [{ team: 0, scope: 'player', ...me }] });
/** Two people on one screen, a team each. */
export const versusSameScreen = (o: SetupOpts = {}, a: HumanOpts = {}, b: HumanOpts = {}) => makeConfig({ ...o, humans: [{ team: 0, scope: 'team', ...a }, { team: 1, scope: 'team', ...b }] });
/** Online duel: the same two seats, on two machines. */
export const duel = versusSameScreen;
/** Two (or three) people sharing team 0 against bots. */
export const coopSameScreen = (o: SetupOpts = {}, people: HumanOpts[] = [{}, {}]) => makeConfig({ ...o, humans: people.map(p => ({ team: 0 as Team, scope: 'team' as const, ...p })) });
/** Up to six people, one body each. Pass team and body for each seat. */
export const onlineMatch = (o: SetupOpts, seats: HumanOpts[]) => makeConfig({ ...o, humans: seats.map(p => ({ ...p, scope: 'player' as const })) });
export const training = (o: SetupOpts = {}, me: HumanOpts = {}) => makeConfig({ powerups: false, ...o, mode: 'training', humans: [{ team: 0, scope: 'team', ...me }] });
