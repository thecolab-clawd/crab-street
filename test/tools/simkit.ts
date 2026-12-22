// Shared scaffolding for the simulation tests: matches, scripted buttons and staged situations.
import { OUTFIELD, PITCH, PLAYERS, TEAM_SIZE, teamOf } from '../../shared/constants.ts';
import { makeConfig, type SetupOpts } from '../../shared/setup.ts';
import { cloneState, createBrain, createMatch, emptyInput, step, think, type Brain } from '../../shared/sim/index.ts';
import { Act, Phase, type MatchConfig, type MatchState, type PlayerInput, type SimEvent } from '../../shared/types.ts';
export interface Rig { c: MatchConfig; s: MatchState; br: Brain[]; }
export const rig = (o: SetupOpts = {}): Rig => { const c = makeConfig({ seed: 11, introTicks: 0, goalTicks: 30, ...o }), s = createMatch(c); return { c, s, br: s.players.map((_, i) => createBrain(c, i)) }; };
export const botInputs = ({ s, c, br }: Rig) => s.players.map((p, i) => (p.slot < 0 ? think(s, c, i, br[i]) : undefined));
export const tick = (r: Rig, human: (PlayerInput | undefined)[] = []) => step(r.s, r.c, human, botInputs(r));
export const pad = (mx = 0, mz = 0, buttons = 0, ax = 0, az = 0): PlayerInput => ({ mx, mz, ax, az, buttons });
/** An empty stage in open play: everyone parked far away and idle unless told otherwise. */
export function stage(o: SetupOpts = {}): Rig {
  const r = rig({ powerups: false, humans: [{}], ...o }), { s } = r; s.phase = Phase.Play; s.phaseT = 0;
  for (let i = 0; i < OUTFIELD; i++) put(r, i, teamOf(i) ? 13 : -13, (i % TEAM_SIZE - 1) * 5); return r;
}
export function put(r: Rig, i: number, x: number, z: number, face = teamOf(i) ? Math.PI : 0) { const p = r.s.players[i]; Object.assign(p, { x, z, y: 0, vx: 0, vy: 0, vz: 0, face, act: i < OUTFIELD ? Act.Run : Act.KeeperReady, actT: 0, actDur: 0, noBall: 0, cool: 0, skill: -1 }); }
export function give(r: Rig, i: number) { const p = r.s.players[i], b = r.s.ball; Object.assign(b, { owner: i, last: i, prev: -1, target: -1, x: p.x + Math.cos(p.face) * .45, z: p.z + Math.sin(p.face) * .45, y: .13, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, kind: 0, superT: 0, superBy: -1 }); }
export function loose(r: Rig, x: number, y: number, z: number, vx: number, vy: number, vz: number, by = -1) { Object.assign(r.s.ball, { owner: -1, last: by, prev: -1, target: -1, x, y, z, vx, vy, vz, sx: 0, sy: 0, sz: 0, kind: by >= 0 ? 2 : 0, superT: 0, superBy: -1, legs: -1, wall: 600 }); }
/** Bodies move only as told; the rest stand still. */
export function drive(r: Rig, n: number, f: (t: number) => Record<number, PlayerInput>): SimEvent[] {
  const all: SimEvent[] = []; for (let t = 0; t < n; t++) { const by = f(t), human: PlayerInput[] = [], bots = r.s.players.map((_, i) => by[i] ?? emptyInput()); for (const k of r.s.controls) human[k.slot] = by[k.body] ?? emptyInput(); all.push(...step(r.s, r.c, human, bots)); } return all;
}
export function sane(s: MatchState): string {
  const bad: string[] = [], num = (o: object, n: string) => { for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`${n}.${k}=${v}`); };
  num(s, 's'); num(s.ball, 'ball'); s.players.forEach((p, i) => num(p, 'p' + i)); const b = s.ball, ax = Math.abs(b.x), az = Math.abs(b.z);
  if (b.y < 0 || b.y > PITCH.cageH || az > PITCH.halfW || ax > PITCH.halfL + PITCH.goalD || (ax > PITCH.halfL + .01 && (az > PITCH.goalHalfW + .02 || b.y > PITCH.goalH + .02))) bad.push(`ball out ${b.x},${b.y},${b.z}`);
  for (let i = 0; i < PLAYERS; i++) { const p = s.players[i]; if (Math.abs(p.x) > PITCH.halfL || Math.abs(p.z) > PITCH.halfW || p.y < 0 || p.y > 4) bad.push(`p${i} out ${p.x},${p.y},${p.z}`); if (Math.hypot(p.vx, p.vz) > 16) bad.push(`p${i} fast`); }
  for (let t = 0; t < 2; t++) if (s.heat[t] < 0 || s.heat[t] > 100) bad.push('heat'); return bad.join('; ');
}
export { cloneState };
