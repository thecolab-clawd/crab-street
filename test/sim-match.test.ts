import test from 'node:test'; import assert from 'node:assert/strict';
import { OUTFIELD, teamOf } from '../shared/constants.ts'; import { powerIndex } from '../shared/content/powerups.ts'; import { coopSameScreen, makeConfig, soloTeam, versusSameScreen } from '../shared/setup.ts';
import { createBrain, createMatch, step, think } from '../shared/sim/index.ts'; import { help } from '../shared/sim/assist.ts'; import { Act, BTN, Phase, type Difficulty } from '../shared/types.ts';
import { drive, give, loose, pad, put, sane, stage } from './tools/simkit.ts';

test('how a match breathes: possessions long enough to do something with, room round the ball, matches of a sensible length', () => {
  let poss = 0, turns = 0, heap = 0, play = 0, mins = 0, sends = 0, goals = 0; const N = 24;
  for (let m = 0; m < N; m++) {
    const c = makeConfig({ seed: 60 + m * 7, levels: ['street', 'street'], introTicks: 0, goalTicks: 30 }), s = createMatch(c), br = s.players.map((_, i) => createBrain(c, i)); let team = -1, since = 0;
    while (s.phase !== Phase.Over) {
      for (const e of step(s, c, [], s.players.map((_, i) => think(s, c, i, br[i])))) if (e.k === 'goal') { goals++; if (s.ball.kind === 3) sends++; }
      if (s.phase !== Phase.Play) { team = -1; continue; } play++; const P = s.players; let h = false; for (let i = 0; i < P.length && !h; i++) { let n = 0; for (let j = 0; j < P.length; j++) if (Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z) < 1.1) n++; h = n > 2; } if (h) heap++;
      if (s.ball.owner >= 0) { const t = teamOf(s.ball.owner); if (t !== team) { if (team >= 0) { poss += s.clock - since; turns++; } team = t; since = s.clock; } }
    } mins += s.clock / 3600;
  }
  const mean = poss / turns / 60, len = mins / N; console.log(`possession ${mean.toFixed(1)} s, three in a heap ${(100 * heap / play).toFixed(1)}%, ${len.toFixed(1)} min a match, FULL SEND ${sends}/${goals}`);
  assert.ok(mean > 4 && mean < 8, `possession ${mean}`); assert.ok(heap / play < .08, `heap ${heap / play}`); assert.ok(len > 3.4 && len < 6.5, `length ${len}`);
});
test('a lofted pass finds a man on the run: bots get there and do something with it', () => {
  let got = 0; const N = 40; for (let n = 0; n < N; n++) {
    const r = stage({ seed: 90 + n, humans: [] }), { s, c, br } = r; put(r, 0, 1, -5.5); put(r, 1, 3, 3.5); put(r, 2, -8, 0); put(r, 3, 4.5, -3); put(r, 4, -2, 6); put(r, 5, -6, -6); give(r, 0); s.players[1].vx = 5; let ok = false;
    for (let t = 0; t < 130 && !ok; t++) { const b = s.players.map((_, i) => think(s, c, i, br[i])); if (t < 8) b[0] = pad(.45, .89, t < 3 ? BTN.LOB : 0); const ev = step(s, c, [], b); if (t > 8 && (s.ball.last === 1 || ev.some(e => e.k === 'shot' && e.p === 1))) ok = true; else if (t > 8 && s.ball.last >= 0 && s.ball.last !== 0) break; } if (ok) got++;
  } assert.ok(got >= N * .7, `${got}/${N}`);
});
test('Dave is where the ball is going: sets himself, dives the right way, in good time, and says when he will have it', () => {
  let dives = 0, right = 0, saves = 0, told = 0, early = 0;
  for (let n = 0; n < 60; n++) {
    const r = stage({ seed: 200 + n, humans: [{}, { team: 1 }] }), z0 = (n % 5 - 2) * 1.2, tz = (n & 1 ? 1 : -1) * (.5 + (n % 7) * .14), v = 17 + n % 6; put(r, 4, -3, 7); drive(r, 40, () => ({})); loose(r, 6.5, .13, z0, 0, 0, 0, 0); r.s.ball.kind = 2; const T = 8.5 / v; r.s.ball.vx = v; r.s.ball.vz = (tz - z0) / T; r.s.ball.vy = 3 + n % 3; const k = r.s.players[7]; let at = -1, was = 0;
    for (let t = 0; t < 50; t++) { const ev = drive(r, 1, () => ({})); if (at < 0 && (k.act === Act.KeeperDiveL || k.act === Act.KeeperDiveR)) { at = t; dives++; const b = r.s.ball, zz = b.z + b.vz * (k.x - b.x) / b.vx; if ((zz - k.z) * k.vz > 0) right++; } if (ev.some(e => e.k === 'save')) { saves++; if (was === 1) told++; if (at >= 0 && t - at >= 4) early++; break; } was = k.meetT; }
  } console.log(`${dives} dives, ${right} the right way, ${saves} saves of 60, ${told} on the tick he promised, ${early} dives four ticks ahead or more`);
  assert.ok(dives > 15 && right >= dives * .9); assert.ok(saves > 15); assert.ok(told >= saves * .85);
});
test('sheep get in the way of the other side only, take no harm, and make nobody fall down laughing for ever', () => {
  const run = (sheep: boolean, team: number) => { const r = stage({ seed: 5 }), i = team ? 3 : 0, d = team ? -1 : 1; put(r, 4, 13, 7); put(r, i, -6 * d, 0); give(r, i); if (sheep) { r.s.players[0].held = powerIndex('sheep'); if (team) put(r, 0, 2, 5); } drive(r, 150, t => { const m: Record<number, ReturnType<typeof pad>> = { [i]: pad(d, 0) }; if (t === 2 && sheep) m[0] = pad(i === 0 ? d : 0, 0, BTN.POWERUP); return m; }); assert.equal(sane(r.s), ''); return { x: r.s.players[i].x * d, lost: r.s.ball.owner !== i, n: r.s.hazards.length }; };
  const free = run(false, 1), foe = run(true, 1), own = run(true, 0); assert.equal(foe.n, 3, 'all three still on their feet'); assert.ok(foe.lost || foe.x < free.x - 1.5, `held up: ${foe.x} against ${free.x}`); assert.ok(own.x > run(false, 0).x - 1.2 && !own.lost, 'they step aside for their own');
});
test('the crowd warms to a side that is behind, and nothing else changes', () => {
  const r = stage(); r.s.score[0] = 0; r.s.score[1] = 2; drive(r, 600, () => ({})); assert.ok(r.s.heat[0] > r.s.heat[1] + 5, `${r.s.heat}`); assert.ok(r.s.heat[0] < 40);
  const e = stage(); drive(e, 600, () => ({})); assert.equal(e.s.heat[0], e.s.heat[1]);
});
test('help is for people against bots: most on the easy settings, more for a pair, none between people', () => {
  const at = (difficulty: Difficulty, pair = false) => help(pair ? coopSameScreen({ difficulty, seed: 1 }) : soloTeam({ difficulty, seed: 1 }), 0);
  assert.ok(at('kickabout') >= at('street') && at('street') > at('legend') && at('legend') > at('nightmare')); assert.ok(at('legend', true) > at('legend')); assert.equal(help(versusSameScreen({ seed: 1 }), 0), 0); assert.equal(help(soloTeam({ seed: 1 }), 1), 0); assert.equal(help(makeConfig({ seed: 1 }), 0), 0);
});

test('a kick waits for the foot: a ball two strides off is fetched first, then struck', () => {
  const r = stage(); put(r, 0, 0, 0); give(r, 0); r.s.ball.x = 1.7; let at = -1, gap = 9; for (let t = 0; t < 60 && at < 0; t++) { const p = r.s.players[0], b = r.s.ball, d = Math.hypot(b.x - p.x, b.z - p.z); if (drive(r, 1, () => ({ 0: pad(0, 1, t < 2 ? BTN.PASS : 0) })).some(e => e.k === 'pass')) { at = t; gap = d; } }
  assert.ok(at > 4 && at < 40, `struck after ${at}`); assert.ok(gap < 1.15, `from ${gap} m`);
});
test('walking it over the line is a goal, and nobody hovers over a ball he owns', () => {
  const r = stage(); put(r, 4, 0, 7); put(r, 7, 12, 4); r.s.players[7].act = Act.Fall; r.s.players[7].actDur = 200; put(r, 0, 12.6, 0); give(r, 0); drive(r, 90, () => ({ 0: pad(1, 0) })); assert.equal(r.s.score[0], 1);
  for (const z of [-1.4, 1.4]) { const h = stage(); put(h, 0, 0, 0); give(h, 0); h.s.ball.x = .4; h.s.ball.z = z; drive(h, 60, () => ({ 0: pad(.2, -Math.sign(z)) })); assert.ok(Math.hypot(h.s.ball.x - h.s.players[0].x, h.s.ball.z - h.s.players[0].z) < 1.3 || h.s.ball.owner !== 0); }
});
