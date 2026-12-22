import test from 'node:test'; import assert from 'node:assert/strict';
import { OUTFIELD, teamOf } from '../shared/constants.ts'; import { SKILLS } from '../shared/content/skills.ts'; import { cloneState, step } from '../shared/sim/index.ts'; import { atan2, cos, exp, sin } from '../shared/sim/math.ts'; import { Act, BTN, Phase } from '../shared/types.ts';
import { drive, give, loose, pad, put, rig, stage, tick } from './tools/simkit.ts';
import fs from 'node:fs';
const id = (s: string) => SKILLS.findIndex(d => d.id === s), press = (t: number, ax: number, az: number, mod = 0) => (t < 6 ? pad(1, 0, mod) : t < 9 ? pad(1, 0, mod | BTN.SKILL, ax, az) : pad(1, 0));

test('our own trigonometry agrees with the engine, and the simulation uses nothing else', () => {
  let worst = 0; for (let k = -4000; k <= 4000; k++) { const a = k * .00713; worst = Math.max(worst, Math.abs(sin(a) - Math.sin(a)), Math.abs(cos(a) - Math.cos(a)), Math.abs(exp(a / 6) / Math.exp(a / 6) - 1)); const y = Math.sin(k) * 7, x = Math.cos(k * 1.7) * 5; worst = Math.max(worst, Math.abs(atan2(y, x) - Math.atan2(y, x))); }
  assert.ok(worst < 1e-8, `off by ${worst}`); assert.equal(atan2(0, -1), Math.PI); assert.equal(atan2(-0, -1), Math.PI); assert.equal(atan2(1, 0), Math.PI / 2); assert.equal(atan2(0, 0), 0);
  for (const f of fs.readdirSync('shared/sim')) assert.ok(!/Math\.(sin|cos|tan|a?tan2?|asin|acos|exp|pow|log\w*|hypot|cbrt|sinh|cosh|tanh)\(|[\w)] \*\*|Math\.random|Date\./.test(fs.readFileSync('shared/sim/' + f, 'utf8')), `${f} asks the engine`);
});
test('a FULL SEND flies the same whatever was sent before it', () => {
  const fly = (first: string | null) => { const go = (path: string) => { const r = stage({ seed: 9 }); r.c.lineup[0].superId = path; put(r, 0, -4, 2); give(r, 0); r.s.heat[0] = 100; const at: number[] = []; for (let t = 0; t < 70; t++) { drive(r, 1, () => ({ 0: pad(0, 0, t < 3 ? BTN.SUPER : 0) })); at.push(r.s.ball.x, r.s.ball.y, r.s.ball.z); } return at; }; if (first) { const r = stage({ seed: 3 }); r.c.lineup[0].superId = first; put(r, 0, -4, 0); give(r, 0); r.s.heat[0] = 100; drive(r, 50, t => ({ 0: pad(0, 0, t < 3 ? BTN.SUPER : 0) })); } return go('comet'); };
  assert.deepEqual(fly('neon'), fly(null));
});
test('no two bodies ever stand inside each other, and nobody turns or changes speed like a ghost', () => {
  let near = 9, turn = 0; for (let m = 0; m < 6; m++) { const r = rig({ seed: 70 + m, difficulty: (['street', 'legend', 'nightmare'] as const)[m % 3], goalTicks: 200 }); let faces = r.s.players.map(p => p.face), was = r.s.phase; for (let t = 0; t < 6000 && r.s.phase !== Phase.Over; t++) { tick(r); const P = r.s.players; if (r.s.phase === was && r.s.phase !== Phase.Kickoff) for (let i = 0; i < 8; i++) { turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(P[i].face - faces[i]), Math.cos(P[i].face - faces[i])))); for (let j = i + 1; j < 8; j++) near = Math.min(near, Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z)); } was = r.s.phase; faces = P.map(p => p.face); } }
  console.log(`closest two bodies ${near.toFixed(2)} m, quickest turn ${turn.toFixed(2)} rad a tick`); assert.ok(near > .5, `${near}`); assert.ok(turn < .37, `${turn}`);
});
test('after a goal the scorer runs for the corner, friends join him with room to breathe', () => {
  const r = stage({ goalTicks: 300 }); put(r, 0, 9, 1); put(r, 1, 8, 1.5); put(r, 2, 9.4, .4); put(r, 3, 10, 0); put(r, 4, 9.6, 1.4); put(r, 5, 8.4, .4); r.s.players[7].x = 14; r.s.players[7].z = -4; loose(r, 13, .3, 0, 20, 0, 0, 0); r.s.ball.kind = 2; for (let t = 0; t < 180; t++) step(r.s, r.c, [pad()], []);
  assert.equal(r.s.phase, Phase.Goal); const P = r.s.players, d = (a: number, b: number) => Math.hypot(P[a].x - P[b].x, P[a].z - P[b].z); assert.equal(r.s.scorer, 0); assert.ok(P[0].x > 10.5 && P[0].z > 4.5, `scorer at ${P[0].x.toFixed(1)}, ${P[0].z.toFixed(1)}`); assert.ok(d(0, 1) < 2.6 && d(0, 2) < 2.6, 'friends arrive');
  for (let i = 0; i < OUTFIELD; i++) for (let j = i + 1; j < OUTFIELD; j++) assert.ok(d(i, j) > 1, `${i} and ${j} are ${d(i, j).toFixed(2)} m apart`); assert.ok(P[0].actT < 150, 'the routine starts on arrival');
});
test('panna and rainbow are won by reading the defender, never by dice', () => {
  const beaten = (skill: number, mod: number, foe: (t: number) => ReturnType<typeof pad>, at = 1.9) => { let n = 0; for (let k = 0; k < 20; k++) { const r = stage({ seed: 500 + k }); put(r, 0, 0, 0); put(r, 3, at, .05); give(r, 0); const ev = drive(r, 60, t => ({ 0: press(t, 1, 0, mod), 3: foe(t) })); if (ev.some(e => (e.k === 'nutmeg' || (e.k === 'skill' && e.id === skill)) && e.p === 0 && e.q === 3)) n++; } return n; };
  const still = () => pad(), jockey = () => pad(0, 0, BTN.CLOSE), charge = (t: number) => pad(t > 14 ? -1 : 0, 0);
  assert.equal(beaten(id('panna'), 0, still), 20, 'square: always'); assert.equal(beaten(id('panna'), 0, jockey), 0, 'set in a jockey: never');
  assert.equal(beaten(id('rainbow'), BTN.SPRINT, charge, 3.4), 20, 'charging in: always'); assert.equal(beaten(id('rainbow'), BTN.SPRINT, jockey, 3.4), 0, 'standing off: never');
});
test('tricks chain, kicks cancel them, and the way out is quicker', () => {
  const r = stage(); put(r, 0, -6, 0); put(r, 3, -3.4, 2.6); give(r, 0); const seen: number[] = []; drive(r, 70, t => { const p = r.s.players[0]; if (p.act === Act.Skill && seen.at(-1) !== p.skill) seen.push(p.skill); return { 0: t < 4 ? pad(1, 0) : t < 7 ? pad(1, 0, BTN.SKILL, 0, 1) : t >= 16 && t < 19 ? pad(1, 0, BTN.SKILL | BTN.CLOSE, 0, -1) : pad(1, 0) }; });
  assert.deepEqual(seen, [id('rollR'), id('croquetaL')]); const k = stage(); put(k, 0, -6, 0); give(k, 0); const ev = drive(k, 50, t => ({ 0: t < 4 ? pad(1, 0) : t < 7 ? pad(1, 0, BTN.SKILL, 0, 1) : pad(1, 0, t > 10 && t < 14 ? BTN.PASS : 0) })), a = ev.find(e => e.k === 'skill')!, b = ev.find(e => e.k === 'pass')!; assert.ok(b.tick - a.tick < SKILLS[id('rollR')].dur, `the pass left ${b.tick - a.tick} ticks after the trick began`);
  const top = (burst: number) => { const q = stage(); put(q, 0, -6, 0); give(q, 0); q.s.players[0].burst = burst; let v = 0; drive(q, 30, () => { v = Math.max(v, q.s.players[0].vx); return { 0: pad(1, 0) }; }); return v; }; assert.ok(top(40) > top(0) * 1.1);
});
test('off the boards: SKILL into the wall runs along it and keeps the ball', () => {
  let ok = 0; for (let n = 0; n < 20; n++) for (const side of [-1, 1]) { const r = stage({ seed: 40 + n }); put(r, 0, -4, 7 * side); give(r, 0); let up = 0, ran = false; const ev = drive(r, 70, t => { const p = r.s.players[0]; if (p.act === Act.WallRun) { ran = true; up = Math.max(up, p.y); } return { 0: t < 8 ? pad(1, 0) : t < 12 ? pad(.7, .7 * side, BTN.SKILL) : pad(1, 0) }; }); assert.ok(ran, 'never went up'); if (r.s.ball.owner === 0 && up > .25 && ev.some(e => e.k === 'wallpass') && r.s.players[0].x > 2) ok++; } assert.ok(ok >= 38, `${ok}/40`);
  const r = stage(); put(r, 0, 0, 0); give(r, 0); drive(r, 20, t => { assert.notEqual(r.s.players[0].act, Act.WallRun); return { 0: t < 8 ? pad(1, 0) : pad(.7, .7, BTN.SKILL) }; });
});
test('the contact plan tells the truth: kicks, first-time strikes and touches land on the tick it promised', () => {
  const r = stage(); put(r, 0, 0, 0); give(r, 0); let due = -1; for (let t = 0; t < 20; t++) { drive(r, 1, () => ({ 0: pad(1, 0, t > 2 && t < 6 ? BTN.SHOOT : 0) })); const p = r.s.players[0]; if (p.act === Act.Shoot && !p.hit) { assert.ok(p.meetT > 0); due = r.s.tick + p.meetT; } if (p.hit && due > 0) { assert.equal(r.s.tick, due); due = 0; break; } } assert.equal(due, 0);
  const g = stage(); put(g, 0, 0, 0); give(g, 0); let want = -1, hits = 0; for (let t = 0; t < 120; t++) { drive(g, 1, () => ({ 0: pad(1, 0) })); const p = g.s.players[0]; if (want === g.s.tick) { hits++; assert.ok(p.touch > 10, 'a touch was promised'); } if (p.meetT > 0 && t > 20) want = g.s.tick + p.meetT; } assert.ok(hits >= 4, `${hits}`);
});
test('a strike out of the air is wound up for, keeps its promise and meets the ball where the foot is', () => {
  // [name, act, ball: x z height and speeds, facing, shortest wind-up]
  const cases = [['volley', Act.Volley, 7, -5, 1.2, 0, 5.6, 6, 0, 10], ['header', Act.Header, 7, -5, 1.9, 0, 6.4, 7, 0, 10], ['bicycle', Act.Bicycle, 3, .3, 1.4, 6, 4.6, 0, Math.PI, 18]] as const;
  for (const [name, act, bx, bz, by, vx, vy, vz, face, least] of cases) for (let n = 0; n < 12; n++) {
    const v = stage({ seed: n + 1 }); put(v, 0, 6.6 + n * .06, (n % 5) * .1 - .2, face); loose(v, bx, by, bz, vx, vy, vz, 1); let from = -1, promise = -1, struck = -1, gap = 9;
    for (let t = 0; t < 80 && struck < 0; t++) {
      const p = v.s.players[0], b = v.s.ball, near = Math.hypot(b.x - p.x, b.z - p.z), ev = drive(v, 1, () => ({ 0: pad(0, 0, BTN.SHOOT) }));
      if (ev.some(e => e.k === 'shot')) { struck = v.s.tick; gap = near; assert.ok(p.act === act || (act === Act.Volley && p.act === Act.Bicycle), `${name} ${n} became act ${p.act}`); }   // he watches it all the way: with his back turned by then, overhead is right
      else if (p.react === 1) { if (from < 0) { from = v.s.tick; promise = v.s.tick + p.meetT; } assert.equal(v.s.tick + p.meetT, promise, `${name}: the promise moved`); assert.ok(p.meetFoot === (act === Act.Header ? 2 : p.foot)); }
    }
    assert.ok(struck > 0, `${name} ${n} never struck`); assert.equal(struck, promise); assert.ok(struck - from >= least - 1, `${name}: ${struck - from} ticks of wind-up`); assert.ok(gap > .2 && gap < .85, `${name}: ball ${gap.toFixed(2)} m from the body`);
  }
});
test('the ball does not turn on the tick the stick does: a foot gets there first, and soon', () => {
  for (const mod of [0, BTN.CLOSE, BTN.SPRINT]) { let quick = 0; for (let at = 30; at < 50; at++) {
    const r = stage(); put(r, 0, -8, 0); give(r, 0); drive(r, at, () => ({ 0: pad(1, 0, mod) })); let due = 0; const b = r.s.ball; for (let t = 1; t < 30 && !due; t++) { const vz = b.vz, meet = r.s.players[0].meetT; drive(r, 1, () => ({ 0: pad(0, 1, mod) })); if (b.vz > vz + 1) { due = t; assert.equal(meet, 1, 'the touch was announced'); } }
    if (due < 2) quick++; assert.ok(due >= 1 && due <= 8, `touched after ${due} ticks`);
  } assert.ok(quick <= 3, `${quick}/20 at once`); }   // only when a touch was due there and then
});
test('4-4 in first to five is next goal wins, and says so', () => { const r = stage(); r.s.score = [4, 3]; for (let i = 0; i < 6; i++) put(r, i, 0, 6 - i * 2); put(r, 6, -14, 4); loose(r, -13, .3, 0, -20, 0, 0, 3); drive(r, 20, () => ({})); assert.deepEqual(r.s.score, [4, 4]); assert.equal(r.s.golden, true); });
void cloneState; void teamOf;
