// Draws passages of play from above, as SVG. Usage: node trace.mjs <out dir> [seed] [level] [seconds per panel] [panels] [start tick]
import fs from 'node:fs';
import { createBrain, createMatch, step, think } from '../../shared/sim/index.ts';
import { makeConfig } from '../../shared/setup.ts';
import { PITCH, PLAYERS } from '../../shared/constants.ts';
import { Phase, type Difficulty } from '../../shared/types.ts';
const [, , dir = 'shots/sim', seed = '7', level = 'street', secs = '5', panels = '6', start = '0'] = process.argv, K = 34, W = (PITCH.halfL + 1.5) * 2 * K, H = (PITCH.halfW + .6) * 2 * K;
const c = makeConfig({ seed: +seed, levels: [level as Difficulty, level as Difficulty], introTicks: 0, goalTicks: 60 }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i));
const X = (x: number) => ((x + PITCH.halfL + 1.5) * K).toFixed(1), Z = (z: number) => ((z + PITCH.halfW + .6) * K).toFixed(1); fs.mkdirSync(dir, { recursive: true });
for (let n = 0; n < +start; n++) step(s, c, [], s.players.map((_, i) => think(s, c, i, br[i])));
const col = ['#ff3b2f', '#ff8a5c', '#ffc12e', '#1177ff', '#19b5c9', '#7a5cff', '#7d1710', '#0b2f66']; const P: string[] = [];
for (let q = 0; q < +panels; q++) {
  const pts = s.players.map(() => [] as string[]), ball: string[] = [], marks: string[] = [], N = +secs * 60, y0 = q * (H + 10); let prev = s.phase;
  for (let t = 0; t < N && s.phase !== Phase.Over; t++) {
    const ev = step(s, c, [], s.players.map((_, i) => think(s, c, i, br[i]))); if (prev === Phase.Goal && s.phase === Phase.Kickoff) { pts.forEach(a => a.push('|')); ball.push('|'); } prev = s.phase;
    s.players.forEach((p, i) => { pts[i].push(`${X(p.x)},${Z(p.z)}`); if (t % 60 === 0) marks.push(`<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="${4 + t / N * 7}" fill="${col[i]}" fill-opacity=".55"/>`); }); ball.push(`${X(s.ball.x)},${Z(s.ball.z)}`);
    for (const e of ev) if (['pass', 'lob', 'shot', 'super', 'tackle', 'skill', 'save', 'goal', 'nutmeg', 'slide', 'fall', 'catch'].includes(e.k) && !(e.k === 'tackle' && !e.v)) marks.push(`<text x="${X(e.x)}" y="${Z(e.z)}" font-size="13" fill="#111">${e.k}${e.p}</text>`);
  }
  const lines = (a: string[], st: string) => a.join(' ').split('|').map(l => `<polyline points="${l}" fill="none" ${st}/>`).join('');
  P.push(`<g transform="translate(0,${y0})"><rect x="${X(-15)}" y="${Z(-8.5)}" width="${30 * K}" height="${17 * K}" fill="#dfe4dc" stroke="#444"/>${pts.map((a, i) => lines(a, `stroke="${col[i]}" stroke-width="2.5" stroke-opacity=".8"`)).join('')}${lines(ball, 'stroke="#000" stroke-width="1.3" stroke-dasharray="4 2"')}${marks.join('')}<text x="8" y="20" font-size="18">t ${s.tick} score ${s.score}</text>${s.players.map((p, i) => `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="11" fill="${col[i]}" stroke="#000"/>`).join('')}</g>`);
}
fs.writeFileSync(`${dir}/trace-${level}-${seed}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${+panels * (H + 10)}" style="background:#fff">${P.join('')}</svg>`); console.log(PLAYERS, 'bodies traced');
