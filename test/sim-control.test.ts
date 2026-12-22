import test from 'node:test'; import assert from 'node:assert/strict';
import { TEAM_SIZE, teamOf } from '../shared/constants.ts'; import { makeControllers } from '../shared/setup.ts'; import { cloneState, setControllers, step } from '../shared/sim/index.ts'; import { Act, BTN, Phase, type PlayerInput } from '../shared/types.ts';
import { person, play } from './tools/simhuman.ts'; import { botInputs, drive, give, pad, put, rig, sane, stage } from './tools/simkit.ts';

/** Whole matches with scripted people; every tick checks who is moving whom. */
function watch(name: string, humans: Parameters<typeof makeControllers>[0], matches: number, noisy = false) {
  const coasting: boolean[] = [];
  let swaps = 0, attack = 0, defence = 0, manual = 0, ticks = 0; for (let m = 0; m < matches; m++) {
    const r = rig({ seed: 1200 + m * 7, humans }), { s, c } = r, H = humans.map((h, k) => person(h.slot ?? k, .3 + .2 * k)); let t = 0;
    for (; t < 60 * 900 && s.phase !== Phase.Over; t++) {
      const hi: PlayerInput[] = []; for (const h of H) { const q = play(h, s, () => cloneState(s)); if (noisy) { if ((s.tick * 7 + h.slot * 31) % 97 < 4) q.buttons |= 1 << ((s.tick >> 3) % 12); q.mz = Math.max(-1, Math.min(1, Math.round((q.mz + h.slot * .01) * 127) / 127)); } hi[h.slot] = q; }
      const bots = botInputs(r).map(b => b && { ...b }), before = s.controls.map(k => k.body), owner = s.ball.owner, held = s.controls.map(k => k.body);
      const ev = step(s, c, hi, bots); ticks++; assert.equal(sane(s), '');
      const bodies = s.controls.map(k => k.body); assert.equal(new Set(bodies).size, bodies.length, `${name}: two people in one body`);
      s.players.forEach((p, i) => { const k = s.controls.find(q => q.body === i); assert.equal(p.slot, k ? k.slot : -1); });
      for (const [n, k] of s.controls.entries()) {
        const d = c.controllers.find(q => q.slot === k.slot)!, p = s.players[k.body]; assert.equal(teamOf(k.body), d.team); if (d.scope === 'player') assert.equal(k.body, d.body);
        if (k.coast === 0 && k.body === before[n]) { const c = coasting[n]; if (!c) { assert.equal(p.input.mx, hi[k.slot].mx, `${name}: slot ${k.slot} is not driving its own body`); assert.equal(p.input.mz, hi[k.slot].mz); } } coasting[n] = k.coast > 0; assert.equal(p.input.buttons & ~hi[k.slot].buttons, 0, 'a button nobody pressed');
        if (k.next >= 0) { assert.equal(teamOf(k.next), d.team); assert.ok(!bodies.includes(k.next)); assert.ok(k.next < TEAM_SIZE * 2); } else assert.ok(d.scope === 'player' || s.ball.owner === k.body || bodies.filter(b => teamOf(b) === d.team).length === TEAM_SIZE);
        if (k.body !== before[n]) { swaps++; const left = s.players[held[n]].act; assert.ok(!(left === Act.Tackle || left === Act.Slide) || hi[k.slot].buttons & BTN.SWITCH, 'yanked out of a tackle'); if (hi[k.slot].buttons & BTN.SWITCH) manual++; else if (owner >= 0 && teamOf(owner) !== d.team) defence++; else attack++; assert.equal(p.chargeBtn, 0); }
      }
      s.players.forEach((p, i) => { if (p.slot < 0 && bots[i] && !before.includes(i)) { assert.equal(p.input.mx, bots[i]!.mx, 'a person moved a bot'); assert.equal(p.input.buttons, bots[i]!.buttons); } }); void ev;
    }
    assert.equal(s.phase, Phase.Over, `${name} did not end`);
  }
  console.log(`${name}: ${matches} matches, per minute ${(swaps / ticks * 3600).toFixed(1)} switches (${manual} asked for, ${attack} following the ball, ${defence} defending)`); return { swaps, attack, defence };
}
test('1v1 on one screen over full matches', () => { const w = watch('1v1', [{ team: 0 }, { team: 1 }], 6, true); assert.ok(w.attack > 20 && w.defence > 5); });
test('co-op on one team over full matches', () => { const w = watch('co-op', [{}, {}], 6, true); assert.ok(w.attack > 20 && w.defence > 0); });
test('any mix: three on a team, locked next to roaming, six locked', () => { watch('three', [{}, {}, {}], 2, true); watch('mixed', [{ scope: 'player', body: 1 }, {}, { team: 1, scope: 'player', body: 4 }, { team: 1 }], 3, true); watch('six', [0, 1, 2, 3, 4, 5].map(b => ({ team: teamOf(b), scope: 'player' as const, body: b })), 2); watch('manual only', [{ autoSwitch: 'off' }], 2); });

test('a pass takes you to the receiver, and nothing held misfires there', () => {
  const r = stage(); put(r, 0, 0, 0); put(r, 1, 6, 0); give(r, 0); const k = r.s.controls[0]; assert.equal(k.body, 0);
  const all = BTN.SPRINT | BTN.SHOOT; let at = -1; for (let t = 0; t < 70; t++) { const b = t < 4 ? BTN.PASS : all; drive(r, 1, () => ({ [k.body]: pad(1, 0, b) })); if ((k.body as number) === 1 && at < 0) at = t; if (at >= 0) { assert.equal(r.s.players[1].chargeBtn, 0); assert.notEqual(r.s.players[1].act, Act.Shoot); } }
  assert.ok(at >= 0 && at < 10, `switched at ${at}`); assert.ok(r.s.players[1].input.buttons & BTN.SPRINT, 'held sprint carries over');
  drive(r, 3, () => ({ [k.body]: pad(1, 0, 0) })); drive(r, 3, () => ({ [k.body]: pad(1, 0, BTN.SHOOT) })); assert.equal(r.s.players[1].chargeBtn, BTN.SHOOT, 'a fresh press works');
});
test('SWITCH: the stick aims, repeats cycle, the hint tells the truth, and it sticks', () => {
  const setup = () => { const r = stage(); put(r, 0, 0, 0); put(r, 1, 0, -5); put(r, 2, 0, 5); put(r, 3, 3, -1); give(r, 3); return r; }; const go = (r: ReturnType<typeof stage>, b: number, az = 0) => drive(r, 1, () => ({ [r.s.controls[0].body]: pad(0, 0, b, 0, az) }));
  for (const [az, want] of [[-1, 1], [1, 2]]) { const r = setup(); go(r, 0, az); assert.equal(r.s.controls[0].next, want); go(r, BTN.SWITCH, az); assert.equal(r.s.controls[0].body, want); }
  const r = setup(); go(r, 0); const seen = [r.s.controls[0].body]; for (let n = 0; n < 3; n++) { const hint = r.s.controls[0].next; go(r, BTN.SWITCH); assert.equal(r.s.controls[0].body, hint); seen.push(hint); for (let q = 0; q < 8; q++) go(r, 0); } assert.equal(new Set(seen.slice(0, 3)).size, 3, seen.join()); const b = r.s.controls[0].body; for (let q = 0; q < 25; q++) go(r, 0); assert.equal(r.s.controls[0].body, b, 'manual choice respected');
});
test('winning the ball gives you the winner; keepers are never yours', () => { const r = stage(); put(r, 0, -8, 3); put(r, 2, 1, 0); give(r, 2); drive(r, 2, () => ({})); assert.equal(r.s.controls[0].body, 2); give(r, 6); for (let t = 0; t < 200; t++) { drive(r, 1, () => ({})); assert.ok(r.s.controls[0].body < 6); } assert.notEqual(r.s.ball.owner, 6, 'keeper let go of it'); });
test('defensive auto-switch picks the man between them and goal, not one already beaten', () => { const r = stage(); put(r, 0, 9, 4); put(r, 1, -5, .5); put(r, 2, 6, -6); put(r, 3, -2, 0); give(r, 3); drive(r, 3, () => ({})); assert.equal(r.s.controls[0].body, 0, 'not on a whim'); drive(r, 20, () => ({})); assert.equal(r.s.controls[0].body, 1); const o = stage({ humans: [{ autoSwitch: 'passes' }] }); put(o, 0, 9, 4); put(o, 1, -5, .5); put(o, 3, -2, 0); give(o, 3); drive(o, 60, () => ({})); assert.equal(o.s.controls[0].body, 0); });
test('joining and leaving mid-match', () => { const r = rig({ humans: [{ scope: 'player', body: 1 }] }); for (let t = 0; t < 300; t++) step(r.s, r.c, [pad(1, 0)], botInputs(r)); setControllers(r.s, r.c, makeControllers([{ scope: 'player', body: 1 }, { scope: 'player', team: 1, body: 4 }])); assert.equal(r.s.players[4].slot, 1); assert.equal(r.s.players[1].slot, 0); setControllers(r.s, r.c, []); assert.ok(r.s.players.every(p => p.slot < 0)); for (let t = 0; t < 300; t++) step(r.s, r.c, [], botInputs(r)); });
test('a shout for the ball is answered', () => { const got = (call: boolean) => { let n = 0; for (let m = 0; m < 40; m++) { const r = stage({ seed: m + 1, humans: [{ scope: 'player', body: 0 }] }); put(r, 1, -4, 0); put(r, 0, -5, 5.5); put(r, 2, 3, -4.5); put(r, 3, -1.5, 0); put(r, 4, 7, 1); put(r, 5, 9, -2); give(r, 1); r.br[1].next = 14; for (let t = 0; t < 120; t++) if (step(r.s, r.c, [pad(0, 0, call && t > 1 && t < 60 ? BTN.CALL : 0)], botInputs(r)).some(e => (e.k === 'pass' || e.k === 'lob') && e.p === 1 && e.q === 0)) { n++; break; } } return n; }; const yes = got(true), no = got(false); console.log(`passed to a caller ${yes}/40, to a quiet one ${no}/40`); assert.ok(yes > no && yes >= 24, `${yes} v ${no}`); });
