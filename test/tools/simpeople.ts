// Scripted people against the bots, for every scope and difficulty. node people.mjs [matches=40]
import { cloneState, createBrain, createMatch, step, think } from '../../shared/sim/index.ts';
import { makeConfig, type HumanOpts } from '../../shared/setup.ts'; import { OUTFIELD, TEAM_SIZE } from '../../shared/constants.ts'; import { Phase, type Difficulty, type PlayerInput } from '../../shared/types.ts';
import { person, play } from './simhuman.ts';
const n = +(process.argv[2] ?? 40), only = process.argv[3], sets: [string, HumanOpts[]][] = [['solo team', [{}]], ['locked', [{ scope: 'player' }]], ['co-op', [{}, {}]], ['1v1', [{ team: 0 }, { team: 1 }]], ['two locked', [{ scope: 'player' }, { scope: 'player' }]], ['co-op passes only', [{ autoSwitch: 'passes' }, { autoSwitch: 'passes' }]]];
for (const [name, humans] of sets) if (!only || name === only) for (const difficulty of (name === '1v1' ? ['street'] : ['kickabout', 'street', 'legend', 'nightmare']) as Difficulty[]) for (const skill of name === 'solo team' ? [.2, .9] : [.6]) {
  let w = 0, gf = 0, ga = 0, mins = 0, mine = 0, swaps = 0; for (let m = 0; m < n; m++) {
    const c = makeConfig({ seed: 300 + m * 11, difficulty, humans, introTicks: 0, goalTicks: 30 }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)), H = humans.map((_, k) => person(k, skill)); let t = 0;
    while (s.phase !== Phase.Over && t++ < 60 * 900) { const hi: PlayerInput[] = []; H.forEach(h => hi[h.slot] = play(h, s, () => cloneState(s))); for (const e of step(s, c, hi, s.players.map((p, i) => p.slot < 0 ? think(s, c, i, br[i]) : undefined))) if (e.k === 'swap') swaps++; }
    if (s.score[0] > s.score[1]) w++; gf += s.score[0]; ga += s.score[1]; mins += s.clock / 3600; for (const k of s.controls) if (k.body < TEAM_SIZE && k.body < OUTFIELD) mine += s.stats[k.body].goals;
  }
  console.log(`${name} skill ${skill} v ${difficulty}: won ${w}/${n}, goals ${(gf / n).toFixed(1)}-${(ga / n).toFixed(1)}, ${(mins / n).toFixed(1)} min, swaps/min ${(swaps / mins).toFixed(0)}`);
}
