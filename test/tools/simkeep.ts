// Watches the keepers at work. Usage: node keep.mjs [matches] [level] [n: print this many saves and goals one by one]
import { createBrain, createMatch, step, think } from '../../shared/sim/index.ts';
import { makeConfig } from '../../shared/setup.ts';
import { OUTFIELD, PITCH, attackDir } from '../../shared/constants.ts';
import { Act, Phase, type Difficulty } from '../../shared/types.ts';
const [, , count = '20', level = 'street', show = '0'] = process.argv, dives = (a: Act) => a === Act.KeeperDiveL || a === Act.KeeperDiveR;
const NAME: Partial<Record<Act, string>> = { [Act.KeeperReady]: 'standing', [Act.KeeperDiveL]: 'dived', [Act.KeeperDiveR]: 'dived', [Act.KeeperJump]: 'jumped', [Act.KeeperThrow]: 'throwing', [Act.KeeperCatch]: 'had it', [Act.GetUp]: 'getting up', [Act.Fall]: 'on the floor', [Act.Stumble]: 'off balance' };
interface Shot { by: number; how: number; t: number; from: number; super: boolean; k: number; z0: number; dive: number; first: number; act0: Act; near: number; nearY: number; nearDz: number; nearAct: Act; up: number; v: number; end: boolean }
const S: Record<string, number> = {}, lead: number[] = [], gap: number[] = [], off: number[] = [], rows: string[] = []; const add = (k: string) => { S[k] = (S[k] ?? 0) + 1; }; let saves = 0, goals = 0, promised = 0, kept = 0, wrong = 0;
for (let m = 0; m < +count; m++) {
  const c = makeConfig({ seed: 9100 + m * 17, levels: [level as Difficulty, level as Difficulty], introTicks: 0, goalTicks: 30, powerups: false }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)); let q = null as Shot | null, was = 0;
  while (s.phase !== Phase.Over) {
    const pre = q ? { ...s.ball } : null, ev = step(s, c, [], s.players.map((_, i) => think(s, c, i, br[i]))), b = s.ball;
    if (q && pre) {
      const p = s.players[q.k], d = Math.sign(p.x); if (dives(p.act) && q.dive < 0) { q.dive = s.tick; q.first = s.tick - q.t; }
      for (let i = 1; i <= 4; i++) { const t = i / 4, bx = pre.x + (b.x - pre.x) * t, by = pre.y + (b.y - pre.y) * t, bz = pre.z + (b.z - pre.z) * t, dz = bz - p.z, e = Math.hypot(bx - p.x, dz); if (e < q.near && !q.end) { q.near = e; q.nearY = by; q.nearDz = dz; q.nearAct = p.act; q.up = p.y; } }
      if (dives(p.act) && Math.abs(b.x) < PITCH.halfL && q.dive === s.tick && p.vz * (b.z + (p.x - b.x) / (b.vx || 1) * b.vz - p.z) < 0 && b.vx * d > 0) wrong++;
    }
    for (const e of ev) {
      if ((e.k === 'shot' || e.k === 'super') && e.p < OUTFIELD) { const k = OUTFIELD + 1 - (e.p < 3 ? 0 : 1), p = s.players[k]; q = { by: e.p, how: e.id, t: s.tick, from: Math.hypot(attackDir(e.p < 3 ? 0 : 1) * PITCH.halfL - b.x, b.z), super: e.k === 'super', k, z0: p.z, dive: -1, first: -1, act0: p.act, near: 99, nearY: 0, nearDz: 0, nearAct: p.act, up: 0, v: Math.hypot(b.vx, b.vy, b.vz), end: false }; }
      if (e.k === 'save' && e.p >= OUTFIELD && q && e.p === q.k) {
        saves++; const p = s.players[e.p]; if (was === 1) kept++; if (was > 0) promised++; const how = q.dive >= 0 ? 'dive' : q.nearAct === Act.KeeperJump ? 'jump' : 'standing'; add(`save ${how}`); if (q.dive >= 0) lead.push(s.tick - q.dive); gap.push(q.near); off.push(Math.abs(q.nearDz));
        if (rows.length < +show * 2) rows.push(`SAVE how ${q.how} from ${q.from.toFixed(1)} m at ${q.v.toFixed(0)} m/s, after ${s.tick - q.t} t; ${how}, went after ${q.first} t, ball ${q.nearDz.toFixed(2)} across and ${q.nearY.toFixed(2)} up from him, ${b.owner === e.p ? 'held' : 'parried'}; body moved ${(p.z - q.z0).toFixed(2)}`); q = null;
      } else if (e.k === 'goal' && q) {
        goals++; const stood = q.nearAct === Act.KeeperReady, far = Math.abs(q.nearDz); add(q.super ? 'goal FULL SEND' : dives(q.nearAct) ? (far < .45 ? 'goal dived, through him' : far < 1.2 ? 'goal dived, just beyond' : 'goal dived, well beaten') : stood ? (far < .45 ? 'goal stood, through him' : far < .9 ? 'goal stood, within a step' : 'goal stood, far away') : `goal ${NAME[q.nearAct] ?? 'busy'}`);
        if (!q.super && rows.length < +show * 2) rows.push(`GOAL how ${q.how} from ${q.from.toFixed(1)} m at ${q.v.toFixed(0)} m/s, after ${s.tick - q.t} t; ${NAME[q.nearAct] ?? 'busy'}, went after ${q.first} t, ball ${q.nearDz.toFixed(2)} across and ${q.nearY.toFixed(2)} up from him, his feet ${q.up.toFixed(2)} up`); q = null;
      } else if (q && (e.k === 'pass' || e.k === 'lob')) q = null;
    }
    if (q && s.tick - q.t > 120) q = null; was = q ? s.players[q.k].meetT : 0;
  }
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0;
rows.forEach(r => console.log(r)); console.log(`${level} x${count}: ${saves} saves, ${goals} goals. Dive to contact ${mid(lead)} ticks (mean ${mean(lead).toFixed(0)}), ball off his body line at a save ${mean(off).toFixed(2)} m, started diving the wrong way ${wrong}, saves announced ${promised}/${saves}, on the promised tick ${kept}/${saves}\n  ` + Object.entries(S).sort().map(([k, v]) => `${k} ${v}`).join(', '));
