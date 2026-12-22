import test from 'node:test'; import assert from 'node:assert/strict';
import { cloneState, createLocalSession, emptyInput, lerpState, step } from '../shared/sim/index.ts'; import { soloTeam } from '../shared/setup.ts';
import { BTN, Phase, type ModeId, type SimEvent } from '../shared/types.ts'; import { person, play } from './tools/simhuman.ts';
import { botInputs, drive, give, loose, pad, put, rig, sane, stage, tick } from './tools/simkit.ts';

test('same seed and inputs give identical states', () => {
  const run = () => { const r = rig({ seed: 77, humans: [{}, { team: 1 }] }), h = [person(0, .7), person(1, .7)]; for (let t = 0; t < 5000; t++) tick(r, h.map(q => play(q, r.s, () => cloneState(r.s)))); return JSON.stringify(r.s); };
  assert.equal(run(), run());
});
test('a clone resumes identically, and rollback over a copied state matches', () => {
  const r = rig({ seed: 5 }); for (let t = 0; t < 900; t++) tick(r);
  const back = cloneState(r.s), into = cloneState(r.s), log: ReturnType<typeof botInputs>[] = []; for (let t = 0; t < 600; t++) { const b = botInputs(r).map(q => q && { ...q }); log.push(b); step(r.s, r.c, [], b); }
  const after = JSON.stringify(r.s); for (const s of [JSON.parse(JSON.stringify(back)), cloneState(back, into)]) { for (const b of log) step(s, r.c, [], b); assert.equal(JSON.stringify(s), after); }
});
test('state is plain numbers and survives JSON', () => { const r = rig(); for (let t = 0; t < 2000; t++) tick(r); assert.deepEqual(JSON.parse(JSON.stringify(r.s)), r.s); });
test('nothing leaves the court, nothing is NaN, every match ends', () => {
  const modes: ModeId[] = ['first5', 'timed', 'panna', 'golden', 'first5', 'first5'];
  for (let m = 0; m < 24; m++) { const r = rig({ seed: 900 + m, mode: modes[m % 6], difficulty: (['kickabout', 'street', 'legend', 'nightmare'] as const)[m % 4] }); let t = 0; for (; t < 60 * 1500 && r.s.phase !== Phase.Over; t++) { tick(r); const e = sane(r.s); assert.equal(e, '', `seed ${900 + m} tick ${t}: ${e}`); } assert.equal(r.s.phase, Phase.Over, `seed ${900 + m} did not end`); assert.notEqual(r.s.score[0], r.s.score[1]); }
});
test('shots at any speed and angle never tunnel', () => {
  const r = stage(); for (let k = 0; k < 400; k++) { const a = k * 2.399, v = 20 + (k % 5) * 9; for (let i = 0; i < 8; i++) put(r, i, -14, 6); r.s.phase = Phase.Play; loose(r, (k % 13) - 6, .2 + (k % 4) * .5, (k % 11) - 5, Math.cos(a) * v, (k % 7) * 2, Math.sin(a) * v); for (let t = 0; t < 150; t++) { drive(r, 1, () => ({})); assert.equal(sane(r.s), '', `shot ${k}`); } }
});
test('the frame is solid: a ball at the post comes back', () => { const r = stage(); r.s.players[7].x = 10; r.s.players[7].z = 5; loose(r, 10, .5, 1.9, 45, 0, 0, 0); const ev = drive(r, 20, () => ({})); assert.ok(ev.some(e => e.k === 'post')); assert.ok(r.s.ball.x < 15 || r.s.phase === Phase.Goal); });
test('timed matches go to golden goal when level', () => { const r = rig({ mode: 'timed', seconds: 4, seed: 3 }); for (let t = 0; t < 400; t++) tick(r); assert.ok(r.s.golden || r.s.phase === Phase.Over || r.s.score[0] !== r.s.score[1]); });
test('training never ends and resets quickly', () => { const r = rig({ mode: 'training', humans: [{}] }), h = person(0, .9); let goals = 0; for (let t = 0; t < 60 * 180; t++) for (const e of tick(r, [play(h, r.s, () => cloneState(r.s))])) if (e.k === 'goal') goals++; assert.ok(goals > 3, `${goals} goals`); assert.notEqual(r.s.phase, Phase.Over); });
test('a dead ball out of everyone\'s interest is brought back', () => { const r = stage(); loose(r, 0, .13, 8.3, 0, 0, 0); drive(r, 300, () => ({})); assert.ok(Math.abs(r.s.ball.z) < 8.2 || r.s.ball.owner >= 0); });
test('step is cheap enough to roll back', () => { const r = rig({ seed: 8 }); for (let t = 0; t < 1500; t++) tick(r); const back = cloneState(r.s), work = cloneState(r.s), idle = r.s.players.map(() => undefined); const go = () => { const t0 = performance.now(); for (let k = 0; k < 300; k++) { cloneState(back, work); for (let t = 0; t < 12; t++) step(work, r.c, [], idle); } return (performance.now() - t0) / 3600; }; go(); const ms = Math.min(go(), go(), go()); console.log(`step ${ms.toFixed(4)} ms`); assert.ok(ms < .15); });

test('local session: fixed ticks, events once, pause, handing a slot over', () => {
  const c = soloTeam({ seed: 21, introTicks: 0 }), s = createLocalSession(c, [0]); let n = 0; const seen: SimEvent[] = [];
  const input = () => { n++; return pad(1, 0, BTN.SPRINT); };
  for (let f = 0; f < 144 * 5; f++) { s.update(1 / 144, input); seen.push(...s.drain()); } assert.ok(Math.abs(n - 300) <= 1, `${n} samples`); assert.equal(s.drain().length, 0);
  assert.ok(seen.every((e, i) => !i || e.tick >= seen[i - 1].tick)); assert.equal(seen.filter(e => e.k === 'kickoff').length, 1);
  s.setPaused(true); const at = s.state.tick; s.update(1, input); assert.equal(s.state.tick, at); s.setPaused(false);
  s.setSlotActive(0, false); assert.ok(s.state.players.every(p => p.slot < 0)); for (let f = 0; f < 120; f++) s.update(1 / 60, input); s.setSlotActive(0, true); assert.equal(s.state.players.filter(p => p.slot === 0).length, 1);
  const a = cloneState(s.state); s.view(); assert.deepEqual(a, s.state);
});
test('interpolation blends motion but not teleports', () => { const r = stage(), a = cloneState(r.s), b = cloneState(r.s), o = cloneState(r.s); b.players[0].x += .1; b.players[1].x += 9; b.ball.x = a.ball.x + .2; lerpState(a, b, .5, o); assert.ok(Math.abs(o.players[0].x - a.players[0].x - .05) < 1e-9); assert.equal(o.players[1].x, b.players[1].x); void emptyInput; void give; });
