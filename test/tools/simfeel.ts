// How it feels, in numbers. Bundle like simstats, then: node feel.mjs body | match [n] [level] | people [n] | powers [n]
import { createBrain, createMatch, step, think, cloneState } from '../../shared/sim/index.ts';
import { makeConfig, type HumanOpts } from '../../shared/setup.ts';
import { DT, OUTFIELD, PITCH, PLAYERS, TEAM_SIZE, attackDir, teamOf } from '../../shared/constants.ts';
import { POWERUPS } from '../../shared/content/powerups.ts';
import { Act, BTN, Phase, type Difficulty, type MatchConfig, type PlayerInput } from '../../shared/types.ts';
import { drive, give, pad, put, stage } from './simkit.ts'; import { person, play } from './simhuman.ts';

const LV: Difficulty[] = ['kickabout', 'street', 'legend', 'nightmare'], ang = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const pct = (a: number[], q: number) => a.length ? a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), f1 = (v: number) => v.toFixed(1), f2 = (v: number) => v.toFixed(2);

/* ------------------------------------------------ one body, one ball: the things a thumb feels */
function body() {
  const run = (btn: number, has: boolean) => {
    const r = stage(); r.c.lineup[0].stats = { pace: 50, shot: 50, pass: 50, skill: 50, tackle: 50, body: 50 }; put(r, 0, -12, 0); if (has) give(r, 0); const p = r.s.players[0]; let t90 = 0, top = 0, touches = 0, far = 0, sum = 0, near = 9, n = 0; const v: number[] = [], push: number[] = [];
    for (let t = 0; t < 170 && p.x < 11; t++) { const o = p.touch; drive(r, 1, () => ({ 0: pad(1, 0, btn) })); v.push(Math.hypot(p.vx, p.vz)); if (has && t > 40) { const d = Math.hypot(r.s.ball.x - p.x, r.s.ball.z - p.z); far = Math.max(far, d); near = Math.min(near, d); sum += d; n++; if (p.touch > o) { touches++; push.push(Math.hypot(r.s.ball.vx, r.s.ball.vz) - v[t]); } } }
    top = Math.max(...v); t90 = v.findIndex(q => q >= top * .9) + 1; const at = p.x; let stop = 0; if (!has) while (Math.hypot(p.vx, p.vz) > .05 && stop < 90) { drive(r, 1, () => ({ 0: pad() })); stop++; }
    return `top ${f1(top)} m/s, 0-90% ${f2(t90 * DT)} s` + (has ? `, ${f1(touches / (n * DT))} touches/s, ball ${f2(near)}-${f2(far)} m (mean ${f2(sum / n)}), pushed ${f1(mean(push))} m/s faster than the runner` : `, stops in ${f2(stop * DT)} s and ${f2(p.x - at)} m`);
  };
  console.log('jog       ', run(0, false)); console.log('sprint    ', run(BTN.SPRINT, false)); console.log('close ball', run(BTN.CLOSE, true)); console.log('jog ball  ', run(0, true)); console.log('sprint b. ', run(BTN.SPRINT, true));
  for (const [n, a, has] of [['90', Math.PI / 2, false], ['180', Math.PI, false], ['90 ball', Math.PI / 2, true], ['180 ball', Math.PI, true]] as const) { const r = stage(); put(r, 0, 0, 0); if (has) give(r, 0); drive(r, 50, () => ({ 0: pad(1, 0) })); const p = r.s.players[0]; let t = 0, over = p.x; const c = Math.cos(a), z = Math.sin(a); while (p.vx * c + p.vz * z < 4 && t < 90) { drive(r, 1, () => ({ 0: pad(c, z) })); over = Math.max(over, p.x); t++; } console.log(`turn ${n} at a jog: ${f2(t * DT)} s to 4 m/s the new way`); }
  for (const D of [4, 8, 12]) { const r = stage(); put(r, 0, -6, 0); put(r, 1, -6 + D, 0); give(r, 0); let t0 = -1, t1 = -1, v = 0; drive(r, 90, t => { if (r.s.ball.owner < 0 && t0 < 0) { t0 = t; v = Math.hypot(r.s.ball.vx, r.s.ball.vz); } if (r.s.ball.owner === 1 && t1 < 0) t1 = t; return { 0: pad(t < 6 ? 1 : 0, 0, t < 3 ? BTN.PASS : 0) }; }); console.log(`pass ${D} m: leaves ${f2((t0 - 3) * DT)} s after release at ${f1(v)} m/s, arrives ${f2((t1 - t0) * DT)} s later`); }
  for (const h of [2, 14, 38]) { const r = stage(); put(r, 0, 5, 0); give(r, 0); let t0 = -1, v = 0; drive(r, 90, t => { if (r.s.ball.owner < 0 && t0 < 0) { t0 = t; v = Math.hypot(r.s.ball.vx, r.s.ball.vy, r.s.ball.vz); } return { 0: pad(1, 0, t < h ? BTN.SHOOT : 0) }; }); console.log(`shot held ${f2(h * DT)} s: ${f1(v)} m/s, struck ${f2((t0 - h) * DT)} s after release`); }
}

/* ------------------------------------------------ whole matches */
const LOUD = new Set(['goal', 'shot', 'save', 'nutmeg', 'post', 'super', 'wallpass', 'fall']);
export function matches(n: number, levels: [Difficulty, Difficulty]) {
  let play_ = 0, goalT = 0, overlap = 0, clump = 0, gOver = 0, gClump = 0, near3 = 0, near2 = 0, width = 0, atk = 0, poss: number[] = [], possPass: number[] = [], gaps: number[] = [], lead = 0, comeback = 0, one = 0, sends: number[] = [], sendG = 0, goals = 0, mins = 0, turn = 0, dv = 0, turnAct = 0, dvAct = 0, spun = 0, moved = 0, gNear: number[] = [];
  const how = [0, 0, 0, 0, 0], howG = [0, 0, 0, 0, 0], tricksBy: [number, number][] = [], shoveBy: [number, number][] = []; let lobs = 0, lobShot = 0, lobGoal = 0, keep = 0, tr = 0, beats = 0, beatShot = 0, beatKeep = 0, wallRuns = 0, tight = 0, spells = 0, shots = 0, saves = 0;
  for (let m = 0; m < n; m++) {
    const c = makeConfig({ seed: 5000 + m * 13, levels, introTicks: 0, goalTicks: 240 }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)), send = [0, 0], tk = Array(6).fill(0), sh = Array(6).fill(0); let team = -1, since = 0, pc = 0, loud = 0, ahead = 0, worst = [0, 0], lobT = -999, lobTeam = -1, shot = -1, shotLob = false, t = 0, crowd = 0;
    const watch: { t: number; i: number; beat: boolean }[] = [], old = s.players.map(p => ({ x: p.x, z: p.z, vx: p.vx, vz: p.vz, face: p.face, act: p.act }));
    while (s.phase !== Phase.Over && t++ < 72000) {
      const before = s.phase, ev = step(s, c, [], s.players.map((_, i) => think(s, c, i, br[i]))), b = s.ball, live = s.phase === Phase.Play;
      if (before === s.phase && (live || s.phase === Phase.Goal)) {
        let a = false, k3 = false; for (let i = 0; i < PLAYERS; i++) { const p = s.players[i]; let k = 0, nn = 99; for (let j = 0; j < PLAYERS; j++) if (j !== i) { const d = Math.hypot(p.x - s.players[j].x, p.z - s.players[j].z); nn = Math.min(nn, d); if (d < 1.1) k++; if (d < .55 && j > i && p.act !== Act.Fall && s.players[j].act !== Act.Fall) a = true; } if (k >= 2) k3 = true; if (!live && s.phaseT === 150 && i < OUTFIELD) gNear.push(nn);
          if (live) { const o = old[i], q = ang(o.face, p.face), w = Math.hypot(p.vx - o.vx, p.vz - o.vz); moved++; if (q > .36) spun++; if (q > turn) { turn = q; turnAct = p.act; } if (w > dv && p.act !== Act.Fall) { dv = w; dvAct = p.act; } } }
        if (live) { play_++; if (a) overlap++; if (k3) clump++; const nr = s.players.filter((p, i) => i < OUTFIELD && Math.hypot(p.x - b.x, p.z - b.z) < 3).length; near3 += nr; if (nr >= 4) near2++; if (nr >= 4) { if (++crowd === 60) spells++; if (crowd >= 60) tight++; } else crowd = 0; }
        else { goalT++; if (a) gOver++; if (k3) gClump++; }
      }
      s.players.forEach((p, i) => Object.assign(old[i], { x: p.x, z: p.z, vx: p.vx, vz: p.vz, face: p.face, act: p.act })); if (live) for (const p of s.players) if (p.act === Act.WallRun && p.actT === 1) wallRuns++;
      if (live && b.owner >= 0) { const o = teamOf(b.owner); if (o !== team) { if (team >= 0) { poss.push((s.clock - since) * DT); possPass.push(pc); } since = s.clock; pc = 0; team = o; } if (b.owner < OUTFIELD) { atk++; const z = [0, 1, 2].map(k => s.players[o * TEAM_SIZE + k].z); width += Math.max(...z) - Math.min(...z); } }
      if (s.phase === Phase.Goal && before === Phase.Play) { team = -1; }
      for (const e of ev) {
        if (LOUD.has(e.k) || (e.k === 'tackle' && e.v > .3) || (e.k === 'skill' && e.q >= 0)) { gaps.push((s.clock - loud) * DT); loud = s.clock; }
        if (e.k === 'pass' || e.k === 'lob') { pc++; if (e.k === 'lob') { lobs++; lobT = s.clock; lobTeam = teamOf(e.p); } }
        if (e.k === 'shot') { shots++; how[e.id]++; shot = e.id; shotLob = e.id >= 1 && lobTeam === teamOf(e.p) && s.clock - lobT < 130; if (shotLob) lobShot++; } if (e.k === 'save') saves++; if (e.k === 'super') { send[teamOf(e.p)]++; shot = -1; }
        if (e.k === 'shove') sh[e.p]++; if (e.k === 'skill' && e.q < 0) { tk[e.p]++; const q = s.players[e.p]; if (s.players.some((p, j) => j < OUTFIELD && teamOf(j) !== teamOf(e.p) && Math.hypot(p.x - q.x, p.z - q.z) < 2.4)) watch.push({ t: s.clock + 100, i: e.p, beat: false }); } if ((e.k === 'skill' && e.q >= 0) || e.k === 'nutmeg') { beats++; watch.push({ t: s.clock + 100, i: e.p, beat: true }); }
        if (e.k === 'shot' || e.k === 'super') for (const w of watch) if (w.beat && teamOf(w.i) === teamOf(e.p)) { beatShot++; w.beat = false; keep++; tr++; w.t = -1; }
        if (e.k === 'goal') { goals++; if (b.kind === 3) sendG++; else if (shot >= 0) { howG[shot]++; if (shotLob) lobGoal++; } shot = -1; const d = s.score[0] - s.score[1]; if (Math.sign(d) && Math.sign(d) !== ahead) { if (ahead) lead++; ahead = Math.sign(d); } worst[0] = Math.max(worst[0], -d); worst[1] = Math.max(worst[1], d); }
      }
      for (let k = watch.length - 1; k >= 0; k--) if (watch[k].t <= s.clock) { const w = watch.splice(k, 1)[0]; if (w.t < 0) continue; const o = b.owner >= 0 ? b.owner : b.target >= 0 ? b.target : b.last; if (o >= 0 && teamOf(o) === teamOf(w.i)) { keep++; if (w.beat) beatKeep++; } tr++; }
    }
    mins += s.clock / 3600; sends.push(...send); const w = s.score[0] > s.score[1] ? 0 : 1; if (worst[w] >= 2) comeback++; if (Math.abs(s.score[0] - s.score[1]) === 1) one++;
    for (let i = 0; i < OUTFIELD; i++) { tricksBy.push([c.lineup[i].stats.skill, tk[i] / (s.clock / 3600)]); shoveBy.push([c.lineup[i].stats.body, sh[i] / (s.clock / 3600)]); }
  }
  const P = (v: number, of: number) => (100 * v / Math.max(1, of)).toFixed(1) + '%', third = (a: [number, number][]) => { a.sort((x, y) => x[0] - y[0]); const k = Math.floor(a.length / 3); return `${f2(mean(a.slice(0, k).map(q => q[1])))} -> ${f2(mean(a.slice(-k).map(q => q[1])))}`; };
  console.log(`${levels.join(' v ')} x${n}: ${f2(mins / n)} min, ${f2(goals / mins)} goals/min, shots ${f1(shots / mins)}/min, saves ${f1(saves / mins)}/min
  space: overlapping ${P(overlap, play_)} of play, three in a heap ${P(clump, play_)}, bodies within 3 m of the ball ${f2(near3 / play_)}, four or more ${P(near2, play_)} (tight spells ${f2(spells / mins)}/min, ${P(tight, play_)}), attacking width ${f1(width / atk)} m
  celebrations: overlapping ${P(gOver, goalT)}, three in a heap ${P(gClump, goalT)}, nearest neighbour at 2.5 s ${f2(mean(gNear))} m (p10 ${f2(pct(gNear, .1))})
  rhythm: possession mean ${f1(mean(poss))} s median ${f1(pct(poss, .5))}, passes per possession ${f2(mean(possPass))}, something happens every ${f1(mean(gaps))} s (p90 ${f1(pct(gaps, .9))})
  drama: lead changes ${f2(lead / n)}, won from two down ${P(comeback, n)}, by one goal ${P(one, n)}, FULL SENDs a side ${f2(mean(sends))} (p10 ${pct(sends, .1)}, p90 ${pct(sends, .9)}), of all goals ${P(sendG, goals)}
  strikes: placed ${how[0]} first-time ${how[1]} volley ${how[2]} header ${how[3]} bicycle ${how[4]}; goals ${howG.join('/')}; lobs ${f1(lobs / mins)}/min, struck out of the air ${f2(lobShot / mins)}/min, goals ${f2(lobGoal / n)} a match; wall runs ${f2(wallRuns / mins)}/min
  tricks: ball kept 1.7 s later ${P(keep, tr)}, men beaten ${f2(beats / mins)}/min, then a shot within 1.7 s ${P(beatShot, beats)} or kept ${P(beatKeep, beats)}; tricks/min from low to high skill ${third(tricksBy)}, shoves/min low to high body ${third(shoveBy)}
  plausible: biggest turn in a tick ${f2(turn)} rad (act ${turnAct}), over .36 rad ${(1e4 * spun / moved).toFixed(1)} per 10k, biggest velocity jump ${f1(dv)} m/s (act ${dvAct})`);
}

/* ------------------------------------------------ scripted people: who wins, and how often control is taken from them */
const SETS: [string, HumanOpts[], number, Difficulty][] = [];
for (const d of LV) for (const k of [.1, .5, .95]) SETS.push(['solo', [{}], k, d]); for (const d of LV) for (const k of [.6, .9]) SETS.push(['co-op', [{}, {}], k, d]); for (const d of LV) SETS.push(['locked', [{ scope: 'player' }], .6, d]); SETS.push(['1v1', [{ team: 0 }, { team: 1 }], .6, 'street']);
export function people(n: number, only = '') {
  for (const [name, humans, skill, difficulty] of SETS) if (!only || only === name) {
    let w = 0, gf = 0, ga = 0, mins = 0, auto = 0, atk = 0, man = 0, yank = 0, close = 0; for (let m = 0; m < n; m++) {
      const c: MatchConfig = makeConfig({ seed: 300 + m * 11, difficulty, humans, introTicks: 0, goalTicks: 30 }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)), H = humans.map((_, k) => person(k, skill)), was = humans.map(() => ({ at: -99, a: 0 })); let t = 0;
      while (s.phase !== Phase.Over && t++ < 54000) {
        const hi: PlayerInput[] = []; for (const h of H) hi[h.slot] = play(h, s, () => cloneState(s)); const owner = s.ball.owner;
        for (const e of step(s, c, hi, s.players.map((p, i) => p.slot < 0 ? think(s, c, i, br[i]) : undefined))) if (e.k === 'swap') { const q = hi[e.id]; if (q.buttons & BTN.SWITCH) man++; else { if (owner >= 0 && teamOf(owner) === teamOf(e.p) || s.ball.target >= 0 && teamOf(s.ball.target) === teamOf(e.p) || s.ball.owner === e.p) atk++; else auto++; was[e.id] = { at: t, a: 9 }; } }
        // a yank: the body you were just given sets off one way and has to turn round, because the stick was meant for the last one
        for (const [k, q] of was.entries()) if (t > q.at && t - q.at < 24) { const p = s.players[s.controls[k].body].input; if (Math.hypot(p.mx, p.mz) > .3) { const a = Math.atan2(p.mz, p.mx); if (q.a === 9) q.a = a; else if (ang(q.a, a) > 2) { yank++; q.at = -99; } } }
      }
      if (s.score[0] > s.score[1]) w++; if (Math.abs(s.score[0] - s.score[1]) === 1) close++; gf += s.score[0]; ga += s.score[1]; mins += s.clock / 3600 * humans.length;
    }
    console.log(`${name} skill ${skill} v ${difficulty}: won ${(100 * w / n).toFixed(0)}% (${f1(gf / n)}-${f1(ga / n)}, ${f1(mins / humans.length / n)} min, by one ${(100 * close / n).toFixed(0)}%), switches per person-minute: ball ${f1(atk / mins)}, defending ${f1(auto / mins)}, asked ${f1(man / mins)}, yanks ${f1(yank / mins)}`);
  }
}

/* ------------------------------------------------ is each pickup worth it? One team only may collect, and always the same kind */
export function powers(n: number, only = '') {
  for (let kind = -1; kind < POWERUPS.length; kind++) {
    if (only && only !== (POWERUPS[kind]?.id ?? 'nothing')) continue;
    let gf = 0, ga = 0, w = 0, used = 0, mins = 0; for (let m = 0; m < n; m++) {
      const c = makeConfig({ seed: 9000 + m * 7, levels: ['street', 'street'], introTicks: 0, goalTicks: 30, powerups: false }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)); let t = 0;
      while (s.phase !== Phase.Over && t++ < 72000) { if (kind >= 0 && s.phase === Phase.Play && s.clock % 900 === 300) s.players[(s.clock / 900 | 0) % 3].held = kind; for (const e of step(s, c, [], s.players.map((_, i) => think(s, c, i, br[i])))) if (e.k === 'power' && e.p < 3 && e.id === kind) used++; }
      gf += s.score[0]; ga += s.score[1]; if (s.score[0] > s.score[1]) w++; mins += s.clock / 3600;
    }
    console.log(`${kind < 0 ? 'nothing' : POWERUPS[kind].name}: won ${(100 * w / n).toFixed(0)}%, ${f2(gf / n)}-${f2(ga / n)}, used ${f1(used / n)} a match, goal difference per use ${f2((gf - ga) / Math.max(1, used))}`);
  }
}
void PITCH; void attackDir;
if (process.argv[1]?.includes('feel')) { const [, , what = 'body', a, b, d] = process.argv; if (what === 'body') body(); if (what === 'match') for (const l of LV) if (!b || b === 'all' || b === l) matches(+(a ?? 20), [l, (d ?? l) as Difficulty]); if (what === 'people') people(+(a ?? 20), b); if (what === 'powers') powers(+(a ?? 60), b); }
