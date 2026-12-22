// Plays bot matches and prints how the game is behaving.
// npx esbuild test/tools/simstats.ts --bundle --platform=node --format=esm --outfile=.tmp/sim/stats.mjs && node .tmp/sim/stats.mjs [matches=100] [difficulty|versus|all] [mode]
import { createBrain, createMatch, step, think } from '../../shared/sim/index.ts';
import { makeConfig } from '../../shared/setup.ts';
import { OUTFIELD, teamOf } from '../../shared/constants.ts';
import { SKILLS } from '../../shared/content/skills.ts';
import { Phase, type Difficulty, type ModeId } from '../../shared/types.ts';

export function run(n: number, levels: [Difficulty, Difficulty], mode: ModeId = 'first5', powerups = true) {
  const r = { mins: 0, goals: 0, w0: 0, w1: 0, shots: 0, onT: 0, saves: 0, swings: 0, tries: 0, tackles: 0, slides: 0, skills: 0, beats: 0, megs: 0, passes: 0, passOk: 0, lobs: 0, wallp: 0, sends: 0, sendGoals: 0, volleys: 0, steals: 0, falls: 0, unstick: 0, catches: 0, len: [] as number[], diff: 0, best: new Map<string, number>(), carry: 0, own: 0, first: 0, headers: 0, bikes: 0 };
  for (let m = 0; m < n; m++) {
    const c = makeConfig({ seed: Number(process.env.SEED ?? 1000) + m * 17, mode, levels, powerups, introTicks: 0, goalTicks: 30 }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)); let team = -1, shotLive = false, t = 0;
    while (s.phase !== Phase.Over && t++ < 60 * 60 * 20) {
      const ev = step(s, c, [], s.players.map((_, i) => think(s, c, i, br[i])));
      for (const e of ev) switch (e.k) {
        case 'goal': r.goals++; if (s.ball.kind === 3) r.sendGoals++; else if (shotLive) r.onT++; else r.own++; shotLive = false; break;
        case 'shot': r.shots++; shotLive = true; if (e.id === 1) r.first++; if (e.id === 2) r.volleys++; if (e.id === 3) r.headers++; if (e.id === 4) r.bikes++; break; case 'save': r.saves++; if (shotLive) { r.onT++; shotLive = false; } break; case 'super': r.sends++; break;
        case 'tackle': if (e.v === 0) r.tries++; else if (e.v < .5) r.steals++; else r.tackles++; break; case 'slide': r.slides++; break;
        case 'skill': if (e.q < 0) { r.skills++; r.best.set(SKILLS[e.id].name, (r.best.get(SKILLS[e.id].name) ?? 0) + 1); } else r.beats++; break;
        case 'nutmeg': r.megs++; break; case 'pass': r.passes++; break; case 'lob': r.lobs++; break; case 'wallpass': r.wallp++; break; case 'fall': r.falls++; break; case 'catch': r.catches++; break; case 'bounce': if (e.p < 0) r.unstick++; break;
      }
      if (s.ball.owner >= 0) { shotLive = false; const o = teamOf(s.ball.owner); if (o !== team) { if (team >= 0) r.swings++; team = o; } if (s.ball.owner < OUTFIELD) r.carry++; }
    }
    r.mins += s.clock / 3600; r.len.push(s.clock / 3600); r.diff += Math.abs(s.score[0] - s.score[1]); if (s.score[0] > s.score[1]) r.w0++; else if (s.score[1] > s.score[0]) r.w1++; for (const q of s.stats) r.passOk += q.passes;
  }
  return r;
}
export function line(name: string, n: number, r: ReturnType<typeof run>): string {
  const per = (v: number) => (v / r.mins).toFixed(1), len = r.len.sort((a, b) => a - b);
  return `${name}: wins ${r.w0}-${r.w1} | length ${(r.mins / n).toFixed(2)} min (p10 ${len[Math.floor(n * .1)].toFixed(1)}, p90 ${len[Math.floor(n * .9)].toFixed(1)}, max ${len[n - 1].toFixed(1)}) | goals/min ${(r.goals / r.mins).toFixed(2)} margin ${(r.diff / n).toFixed(1)}\n   per minute: shots ${per(r.shots)} (on target ${(100 * r.onT / r.shots).toFixed(0)}%) saves ${per(r.saves)} catches ${per(r.catches)} swings ${per(r.swings)} passes ${per(r.passes + r.lobs)} (${(100 * r.passOk / (r.passes + r.lobs)).toFixed(0)}% found, ${per(r.lobs)} lobs) tackles ${per(r.tackles)}/${per(r.tries)} tried, steals ${per(r.steals)}, slides ${per(r.slides)}, skills ${per(r.skills)}, beats ${per(r.beats)}, megs ${per(r.megs)}, wall ${per(r.wallp)}, falls ${per(r.falls)}\n   sends ${r.sends} scored ${(100 * r.sendGoals / Math.max(1, r.sends)).toFixed(0)}% | first-time ${r.first} volleys ${r.volleys} headers ${r.headers} bicycles ${r.bikes} | other goals ${r.own} | unstuck ${r.unstick} | carried ${(100 * r.carry / (r.mins * 3600)).toFixed(0)}% of play\n   ${[...r.best].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`;
}
const D: Difficulty[] = ['kickabout', 'street', 'legend', 'nightmare'], n = Number(process.argv[2] ?? 100), what = process.argv[3] ?? 'all', mode = (process.argv[4] ?? 'first5') as ModeId;
if (process.argv[1]?.includes('stats')) {
  for (const d of D) if (what === 'all' || what === d) console.log(line(d, n, run(n, [d, d], mode)));
  if (what === 'all' || what === 'versus') for (let i = 0; i < 3; i++) console.log(line(`${D[i]} v ${D[i + 1]}`, n, run(n, [D[i], D[i + 1]], mode)));
}
