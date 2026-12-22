import test from 'node:test'; import assert from 'node:assert/strict';
import { POWERUPS, SUPERS } from '../shared/content/powerups.ts'; import { SKILLS } from '../shared/content/skills.ts'; import { Act, BTN, Phase } from '../shared/types.ts';
import { drive, give, loose, pad, put, sane, stage } from './tools/simkit.ts';

const flicks = { f: [1, 0], b: [-1, 0], l: [0, -1], r: [0, 1], none: [0, 0], auto: [0, 0] } as const, mods = { '': 0, sprint: BTN.SPRINT, close: BTN.CLOSE };
function perform(id: number, r: ReturnType<typeof stage>) { const d = SKILLS[id], [ax, az] = flicks[d.flick], m = mods[d.mod]; return d.flick === 'auto' ? (t: number) => pad(1, 0, t < 8 ? BTN.SHOOT : t < 11 ? BTN.SHOOT | BTN.PASS : 0) : (t: number) => (t < 6 ? pad(0, 0, m) : t < 9 ? pad(0, 0, m | BTN.SKILL, ax, az) : pad(.5, 0)); }
test('every skill can be picked, moves the ball for real and finishes with it', () => {
  SKILLS.forEach((d, id) => {
    let kept = 0; for (let n = 0; n < 12; n++) {
      const r = stage({ seed: 40 + n }); put(r, 0, 0, 0); give(r, 0); let started = -1, ended = -1, travel = 0, high = 0, px = 0, pz = 0;
      const f = perform(id, r); for (let t = 0; t < 110; t++) { drive(r, 1, () => ({ 0: f(t) })); const p = r.s.players[0], b = r.s.ball; assert.equal(sane(r.s), ''); if (p.act === Act.Skill) { if (started < 0) { started = t; assert.equal(p.skill, id, `${d.id} picked ${SKILLS[p.skill]?.id}`); px = b.x - p.x; pz = b.z - p.z; } travel += Math.hypot(b.x - p.x - px, b.z - p.z - pz); px = b.x - p.x; pz = b.z - p.z; high = Math.max(high, b.y); } else if (started >= 0 && ended < 0) ended = t; }
      assert.ok(started >= 0, `${d.id} never started`); assert.ok(ended > 0, `${d.id} never finished`); if (r.s.ball.owner === 0) kept++; if (!['stepover', 'fakeshot'].includes(d.id)) assert.ok(travel > .5, `${d.id} ball only moved ${travel}`); if (['rainbow', 'sombrero'].includes(d.id) && r.s.ball.owner === 0) assert.ok(high > 1.7, `${d.id} rose ${high}`);
    }
    assert.ok(kept >= 7, `${d.id} kept the ball ${kept}/12`);
  });
});
test('a skill beats a tackle at the right moment and loses to one at the wrong moment', () => {
  const report: string[] = []; SKILLS.forEach((d, id) => {
    if (d.id === 'panna') return; let best = 1, worst = 0;
    for (let start = 0; start < d.dur + 8; start += 3) {
      let lost = 0; const N = 24; for (let n = 0; n < N; n++) { const r = stage({ seed: 60 + n }); put(r, 0, 0, 0); put(r, 3, 1.75, .1); give(r, 0); const f = perform(id, r), ev = drive(r, 60, t => ({ 0: f(t), 3: t === start + 3 ? pad(-1, 0, BTN.TACKLE) : pad() })); if (ev.some(e => e.k === 'tackle' && e.p === 3 && e.q === 0 && e.v > .5) || r.s.ball.owner === 3) lost++; }   // winning it counts, even if he then stands there and is robbed
      best = Math.min(best, lost / N); worst = Math.max(worst, lost / N);
    }
    report.push(`${d.id} ${(worst * 100).toFixed(0)}/${(best * 100).toFixed(0)}`); assert.ok(worst > .35, `${d.id} can never be tackled (${worst})`); if (d.id !== 'atw') assert.ok(best < .2, `${d.id} never beats a tackle (${best})`);
  });
  console.log('tackled % at worst/best timing:', report.join(', '));
});
test('repeating a trick pays less', () => { const r = stage(); const pay: number[] = []; for (let n = 0; n < 3; n++) { put(r, 0, 0, 0); give(r, 0); r.s.players[0].comboT = 0; r.s.heat[0] = 0; const f = perform(1, r); drive(r, 40, t => ({ 0: f(t) })); if (r.s.ball.owner === 0) pay.push(r.s.stats[0].points); } const d = pay.map((v, i) => v - (pay[i - 1] ?? 0)); assert.ok(d.length < 2 || d[1] < d[0], d.join()); });

test('nutmegs: the panna, and a pass that goes through', () => {
  let panna = 0, jock = 0, kept = 0, pass = 0, wide = 0; const N = 60;
  for (let n = 0; n < N; n++) {
    for (const j of [0, 1]) { const r = stage({ seed: 100 + n }); put(r, 0, 0, 0); put(r, 3, 1.9, 0); give(r, 0); const f = perform(4, r), ev = drive(r, 70, t => ({ 0: t > 12 ? pad(1, 0, BTN.SPRINT) : f(t), 3: pad(0, 0, j ? BTN.CLOSE : 0) })); if (ev.some(e => e.k === 'nutmeg' && e.p === 0 && e.q === 3)) { if (j) jock++; else { panna++; if (r.s.ball.owner === 0) kept++; } } }
    const r = stage({ seed: 300 + n }); put(r, 0, -4, 0); put(r, 1, 4, 0); put(r, 3, 0, 0); give(r, 0); if (drive(r, 60, t => ({ 0: pad(t < 8 ? 1 : 0, 0, t < 4 ? BTN.PASS : 0) })).some(e => e.k === 'nutmeg')) pass++;
    const w = stage({ seed: 300 + n }); put(w, 0, -4, 0); put(w, 1, 4, 0); put(w, 3, 0, 1); give(w, 0); if (drive(w, 60, t => ({ 0: pad(t < 8 ? 1 : 0, 0, t < 4 ? BTN.PASS : 0) })).some(e => e.k === 'nutmeg')) wide++;
  }
  console.log(`panna ${panna}/${N} (kept ${kept}), v jockey ${jock}/${N}, pass through ${pass}/${N}, wide ${wide}/${N}`); assert.ok(panna > N * .5); assert.ok(kept > panna * .6); assert.ok(jock < panna * .7); assert.ok(pass > 3 && pass < N * .7); assert.equal(wide, 0);
});
test('panna rules: a nutmeg is a point', () => { for (let n = 0; n < 20; n++) { const r = stage({ seed: 100 + n, mode: 'panna' }); put(r, 0, 0, 0); put(r, 3, 1.9, 0); give(r, 0); const f = perform(4, r); if (drive(r, 40, t => ({ 0: f(t) })).some(e => e.k === 'nutmeg')) { assert.deepEqual(r.s.score, [1, 0]); return; } } assert.fail('no nutmeg'); });

test('FULL SEND: every shape scores nearly always, and the wind-up can be tackled', () => {
  const out: string[] = []; for (const sup of SUPERS) { let goals = 0, top = 0; const N = 50; for (let n = 0; n < N; n++) { const r = stage({ seed: 500 + n }); r.c.lineup[0].superId = sup.id; put(r, 4, -14, 7); put(r, 0, n < 5 ? 14.3 : (n % 5) * 4 - 8, n < 5 ? n * 3 - 6 : (n % 7) * 2 - 6); give(r, 0); r.s.heat[0] = 100; for (let t = 0; t < 160; t++) { drive(r, 1, () => ({ 0: pad(0, 0, t < 3 ? BTN.SUPER : 0) })); assert.equal(sane(r.s), '', sup.id); const b = r.s.ball; if (b.superT > 0) top = Math.max(top, Math.hypot(b.vx, b.vy, b.vz)); } if (r.s.score[0] === 1) goals++; } out.push(`${sup.path} ${goals}/${N} (${top.toFixed(0)} m/s)`); assert.ok(top < 75, `${sup.id} jumped at ${top}`); assert.ok(goals >= N * .88, `${sup.id} ${goals}/${N}`); }
  console.log(out.join(', ')); let stopped = 0; for (let n = 0; n < 40; n++) { const r = stage({ seed: 700 + n }); put(r, 0, 0, 0); put(r, 3, 1.5, 0); give(r, 0); r.s.heat[0] = 100; drive(r, 60, t => ({ 0: pad(0, 0, t < 3 ? BTN.SUPER : 0), 3: pad(-1, 0, t === 12 ? BTN.TACKLE : 0) })); if (r.s.ball.superBy < 0) stopped++; } assert.ok(stopped > 20, `${stopped}/40 stopped`);
});
test('all eight power-ups do their thing and finish', () => {
  const kinds = Object.fromEntries(POWERUPS.map((p, i) => [p.id, i])), use = (id: string, act: (t: number) => Record<number, ReturnType<typeof pad>>, n: number, before = (_: ReturnType<typeof stage>) => {}) => { const r = stage(); put(r, 0, 0, 0); r.s.players[0].held = kinds[id]; before(r); const ev = drive(r, n, t => { const m = act(t); m[0] ??= pad(); if (t === 1) m[0].buttons |= BTN.POWERUP; return m; }); assert.equal(r.s.players[0].held, -1, id); assert.ok(ev.some(e => e.k === 'power' && e.id === kinds[id]), id); return { r, ev }; };
  const run = (id: string) => use(id, () => ({ 0: pad(1, 0, BTN.SPRINT) }), 60).r.s.players[0].x; assert.ok(run('flatwhite') > run('hightops') + .5, 'coffee is quicker');
  const boot = (id: string) => { let v = 0; const r = stage(); put(r, 0, 5, 0); give(r, 0); r.s.players[0].held = kinds[id]; drive(r, 40, t => { const m = { 0: pad(1, 0, (t === 1 ? BTN.POWERUP : 0) | (t > 4 && t < 20 ? BTN.SHOOT : 0)) }; v = Math.max(v, Math.hypot(r.s.ball.vx, r.s.ball.vz)); return m; }); return v; }; assert.ok(boot('gumboot') > boot('hightops') * 1.2, 'gumboot is harder');
  assert.equal(use('magnet', () => ({}), 90, r => loose(r, 2.4, .13, 0, 0, 0, 0)).r.s.ball.owner, 0, 'the wire reels it in');
  assert.ok(use('jandal', () => ({}), 60, r => put(r, 3, 5, 0)).ev.some(e => e.k === 'fall' && e.p === 3), 'jandal trips');
  assert.ok(use('pavlova', t => ({ 3: pad(t < 90 ? 1 : 0, 0) }), 120, r => put(r, 3, -5, 0, 0)).ev.some(e => e.k === 'fall' && e.p === 3), 'pavlova slips');
  const tea = use('teabreak', () => ({}), 20, r => put(r, 4, 12, 7)); assert.equal(tea.r.s.players[7].act, Act.KeeperTea); loose(tea.r, 11, .3, .3, 16, 0, 0, 0); drive(tea.r, 40, () => ({})); assert.equal(tea.r.s.score[0], 1, 'nobody home'); 
  const tea2 = use('teabreak', () => ({}), 330); assert.equal(tea2.r.s.players[7].act, Act.KeeperReady, 'back to work');
  const sh = use('sheep', () => ({}), 100); assert.equal(sh.r.s.hazards.length, 3); drive(sh.r, 420, () => ({})); assert.equal(sh.r.s.hazards.length, 0);
  const high = (id: string) => { const r = stage(); put(r, 0, 5, 0); r.s.players[0].held = kinds[id]; drive(r, 4, t => ({ 0: pad(0, 0, t === 1 ? BTN.POWERUP : 0) })); loose(r, 4, 3.1, 0, 3.4, 2, 0, 1); return drive(r, 40, t => ({ 0: pad(0, 0, t < 2 ? 0 : BTN.SHOOT) })).some(e => e.k === 'shot' && e.y > 2.5); }; assert.ok(high('hightops')); assert.ok(!high('flatwhite'));
});
test('ball height and facing choose the strike', () => {
  const hit = (y: number, vy: number, face: number) => { const r = stage(), back = face > 1; put(r, 0, 6, 0, face); loose(r, back ? 3 : 6, y, back ? 0 : -3, back ? 6 : 0, vy, back ? 0 : 6, 1); const e = drive(r, 40, t => ({ 0: pad(0, 0, t > 1 ? BTN.SHOOT : 0) })).find(q => q.k === 'shot'); return e?.id; };
  assert.equal(hit(1, 3.2, 0), 2); assert.equal(hit(1.6, 4, 0), 3); assert.equal(hit(1.4, 3.9, Math.PI), 4);
  const r = stage(); put(r, 0, 4, 0); loose(r, 0, .13, 0, 11, 0, 0, 1); r.s.ball.target = 0; r.s.ball.kind = 1; assert.equal(drive(r, 60, t => ({ 0: pad(1, .4, t > 4 && t < 9 ? BTN.SHOOT : 0) })).find(q => q.k === 'shot')?.id, 1, 'pressed early, struck first time');
});
test('shots go where the stick says and keepers earn their tea', () => {
  let left = 0, right = 0; for (let n = 0; n < 30; n++) for (const z of [-1, 1]) { const r = stage({ seed: 800 + n }); r.s.players[7].fx = 5; r.s.players[7].fxT = 300; put(r, 4, 12, 7); put(r, 0, 6, 0); give(r, 0); drive(r, 60, t => ({ 0: pad(.5, z * .87, t < 14 ? BTN.SHOOT : 0) })); if (r.s.phase === Phase.Goal || r.s.score[0]) { if (z < 0) left++; else right++; } } console.log(`placed shots in an open goal: ${left}, ${right} of 30`); assert.ok(left > 22 && right > 22);
});
test('lofted passes clear a defender and arrive', () => { let ok = 0; for (let n = 0; n < 30; n++) { const r = stage({ seed: 40 + n }); put(r, 0, -5, 0); put(r, 3, 0, 0); put(r, 1, 5, 0); give(r, 0); drive(r, 110, t => ({ 0: pad(1, 0, t < 3 ? BTN.LOB : 0) })); if (r.s.ball.owner === 1) ok++; } assert.ok(ok > 24, `${ok}/30`); });
test('wall pass: aim at the boards and it comes back to a friend', () => { let ok = 0; for (let n = 0; n < 20; n++) { const r = stage({ seed: 40 + n }); put(r, 0, -4, 4); put(r, 3, 0, 4); put(r, 1, 4, 4); give(r, 0); const a = Math.atan2(8.74, 8); if (drive(r, 120, t => ({ 0: pad(t < 6 ? Math.cos(a) : 0, t < 6 ? Math.sin(a) : 0, t < 4 ? BTN.PASS : 0) })).some(e => e.k === 'wallpass')) ok++; } assert.ok(ok > 14, `${ok}/20`); });
