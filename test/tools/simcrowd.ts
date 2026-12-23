// How crowded is the football? Counts bodies round the ball and pairs standing on each other, for bot matches or a scripted person's.
// npx esbuild test/tools/simcrowd.ts --bundle --platform=node --format=esm --outfile=.tmp/sim/crowd.mjs && node .tmp/sim/crowd.mjs [matches=40] [difficulty=street] [human [skill=.6]]
import { cloneState, createBrain, createMatch, step, think } from '../../shared/sim/index.ts';
import { makeConfig } from '../../shared/setup.ts';
import { OUTFIELD, teamOf } from '../../shared/constants.ts';
import { Act, Phase, type Difficulty, type PlayerInput } from '../../shared/types.ts';
import { person, play } from './simhuman.ts';
const n = +(process.argv[2] ?? 40), level = (process.argv[3] ?? 'street') as Difficulty, human = process.argv[4] === 'human';
const r = { t: 0, near3: 0, near4: 0, knot4: 0, second: 0, third: 0, mates: 0, foes: 0, touch: 0, poss: [] as number[], goals: 0, mine: 0, mins: 0, won: 0, shots: 0, gap2: 0, held: 0 };
for (let m = 0; m < n; m++) {
  const c = makeConfig({ seed: 1000 + m * 17, difficulty: level, levels: human ? undefined : [level, level], humans: human ? [{}] : [], introTicks: 0, goalTicks: 30 }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)), H = human ? [person(0, +(process.argv[5] ?? .6))] : []; let team = -1, since = 0, t = 0;
  while (s.phase !== Phase.Over && t++ < 60 * 900) {
    const hi: PlayerInput[] = []; H.forEach(h => { hi[h.slot] = play(h, s, () => cloneState(s)); }); for (const e of step(s, c, hi, s.players.map((p, i) => (p.slot < 0 ? think(s, c, i, br[i]) : undefined)))) { if (e.k === 'goal') { r.goals++; if (e.id === 0) r.mine++; } if (e.k === 'shot') r.shots++; }
    if (s.phase !== Phase.Play) { team = -1; continue; } r.t++; const b = s.ball, P = s.players;
    if (b.owner >= 0) { const o = teamOf(b.owner); if (o !== team) { if (team >= 0) r.poss.push((s.clock - since) / 60); team = o; since = s.clock; } }
    let close = 0; for (let i = 0; i < OUTFIELD; i++) if (Math.hypot(P[i].x - b.x, P[i].z - b.z) < 2) close++; if (close >= 3) r.near3++; if (close >= 4) r.near4++;
    let knot = false, mate = false, foe = false, touch = false; for (let i = 0; i < OUTFIELD; i++) { let k = 1; for (let j = 0; j < OUTFIELD; j++) { if (i === j) continue; const d = Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z); if (d < 1.6) k++; if (j > i) { if (teamOf(i) === teamOf(j)) mate ||= d < 1.4; else { foe ||= d < 1; touch ||= d < .76; } } } knot ||= k >= 4; }
    if (knot) r.knot4++; if (mate) r.mates++; if (foe) r.foes++; if (touch) r.touch++;
    if (b.owner >= 0 && b.owner < OUTFIELD && P[b.owner].act !== Act.Fall) { r.held++; const D = P.slice(0, OUTFIELD).filter((_, i) => teamOf(i) !== teamOf(b.owner)).map(q => Math.hypot(q.x - P[b.owner].x, q.z - P[b.owner].z)).sort((a, z) => a - z); r.gap2 += D[1]; if (D[1] < 2.2) r.second++; if (D[2] < 2.8) r.third++; }
  }
  r.mins += s.clock / 3600; if (s.score[0] > s.score[1]) r.won++;
}
const pc = (v: number, of = r.t) => (100 * v / of).toFixed(1) + '%', ps = r.poss.sort((a, b) => a - b), mean = ps.reduce((a, b) => a + b, 0) / ps.length;
console.log(`${level}${human ? ' v a person' : ''}, ${n} matches: goals ${(r.goals / n).toFixed(2)} (home ${(r.mine / n).toFixed(2)}, won ${r.won}), ${(r.mins / n).toFixed(2)} min, shots/min ${(r.shots / r.mins).toFixed(1)}, possession mean ${mean.toFixed(2)} s, median ${ps[ps.length >> 1].toFixed(2)} s
   within 2 m of the ball: three or more ${pc(r.near3)}, four or more ${pc(r.near4)} | four in a knot ${pc(r.knot4)} | team-mates under 1.4 m ${pc(r.mates)} | opponents under 1 m ${pc(r.foes)}, touching ${pc(r.touch)}
   on the carrier: second defender inside 2.2 m ${pc(r.second, r.held)} (mean ${(r.gap2 / r.held).toFixed(2)} m), third inside 2.8 m ${pc(r.third, r.held)}`);
