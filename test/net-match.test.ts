// Playing over a network: the wire is exact, prediction holds up on bad links, events arrive once, bodies survive disconnects.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cloneState, createBrain, createMatch, emptyInput, makeConfig, step, think } from '../shared/net/sim.ts';
import { flatten, newFlat, quantise, quantiseInput, unflatten } from '../shared/net/snapshot.ts';
import { decodeInputs, decodeSnapshot, encodeInputs, encodeSnapshot } from '../shared/net/protocol.ts';
import { Writer } from '../shared/net/bytes.ts'; import { copyState } from '../shared/net/copy.ts'; import { Match } from '../server/match.ts'; import { NetSession } from '../client/net/session.ts';
import { BTN, Phase, type ControllerDef, type PlayerInput, type SimEvent } from '../shared/types.ts'; import { PLAYERS } from '../shared/constants.ts';
import { quantile, rng, room, script, World, type Net } from './net-harness.ts';

const def = (slot: number, body: number, scope: 'player' | 'team' = 'player'): ControllerDef => ({ slot, team: body < 3 ? 0 : 1, scope, body, name: 'P' + slot, color: '#ffffff', autoSwitch: scope === 'team' ? 'full' : 'off' });

test('snapshots carry the whole state exactly, full or delta, at any gap', () => {
  for (const [seed, controllers] of [[11, []], [12, [def(0, 0, 'team'), def(1, 4, 'team')]], [13, [def(3, 3), def(0, 1), def(5, 5)]]] as [number, ControllerDef[]][]) {
    const c = makeConfig({ seed, mode: 'first5', target: 3, difficulty: 'legend', controllers }), s = createMatch(c), brains = Array.from({ length: PLAYERS }, (_, i) => createBrain(c, i)), r = rng(seed), play = [0, 1, 2, 3, 4, 5].map(() => script(r));
    let base = newFlat(), cur = newFlat(), hb = newFlat(), ho = newFlat(), first = true; const got = cloneState(s); quantise(s);
    for (let i = 0; i < 6000; i++) {
      const human: (PlayerInput | undefined)[] = []; for (const k of s.controls) human[k.slot] = quantiseInput(play[k.slot](s, k.body));
      const ev = step(s, c, human, brains.map((b, j) => quantiseInput(think(s, c, j, b)))); quantise(s); if (r() < .5) continue;
      flatten(s, cur); const m = decodeSnapshot(encodeSnapshot(cur, first ? null : base, ev, i + 1), first ? null : hb, ho); unflatten(ho, got);
      assert.deepStrictEqual(got, s); assert.deepEqual(m.events.map(e => [e.k, e.tick, e.p, e.q, e.id]), ev.map(e => [e.k, e.tick, e.p, e.q, e.id]));
      [base, cur] = [cur, base]; [hb, ho] = [ho, hb]; first = false;
    }
  }
});
test('quantise covers every field the codec sends as a float', () => {
  const s = createMatch(makeConfig({ seed: 1 })), f = newFlat(); s.hazards.push({ kind: 0, x: 0, z: 0, vx: 0, vz: 0, t: 0, by: 0 });
  flatten(s, f); const messy = cloneState(s); const v = f.v.map(() => 0.1); // 0.1 is not a float32
  unflatten({ ...f, v }, messy); quantise(messy); const a = flatten(messy, newFlat()), g = newFlat(), back = cloneState(messy);
  unflatten((decodeSnapshot(encodeSnapshot(a, null), null, g), g), back);
  // whole-number fields are allowed to come back rounded; positions and the like must be identical
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'face', 'actA', 'charge', 'bufC', 'stamina'] as const) assert.equal(back.players[2][k], messy.players[2][k], k);
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'sx', 'sy', 'sz', 'tx', 'ty', 'tz'] as const) assert.equal(back.ball[k], messy.ball[k], k);
  for (const k of ['x', 'z', 'vx', 'vz'] as const) assert.equal(back.hazards[0][k], messy.hazards[0][k], k); assert.equal(back.pickups[0].x, messy.pickups[0].x); assert.deepEqual(back.heat, messy.heat);
});
test('the hand-written copy forgets no field', () => {
  const s = createMatch(makeConfig({ seed: 1, controllers: [def(0, 0, 'team')] })); s.hazards.push({ kind: 0, x: 0, z: 0, vx: 0, vz: 0, t: 0, by: 0 }, { kind: 1, x: 0, z: 0, vx: 0, vz: 0, t: 0, by: 0 }); let n = 1000; const f = flatten(s, newFlat()), a = unflatten({ ...f, tick: 77, v: f.v.map(() => n++) }, cloneState(s));
  for (const into of [createMatch(makeConfig({ seed: 2 })), unflatten({ ...f, counts: f.counts.map(c => c + 3) }, cloneState(s))]) assert.deepStrictEqual(copyState(a, into), a); assert.notEqual(copyState(a, cloneState(s)).players[0], a.players[0]);
});
test('input packets: exact, compact, and nothing malformed gets through', () => {
  const r = rng(4), w = new Writer(), list = Array.from({ length: 12 }, (_, i) => (i % 3 ? null : quantiseInput({ mx: r() * 2 - 1, mz: r() * 2 - 1, ax: 0, az: -1, buttons: (r() * 4096) | 0 }))); for (let i = 1; i < list.length; i++) list[i] ??= list[i - 1];
  const b = encodeInputs(w, 777, list as PlayerInput[]); assert.deepEqual(decodeInputs(b), { newest: 777, list }); assert.equal(b.length, 6 + 4 * 7 + 8);
  for (let n = 0; n < b.length; n++) assert.equal(decodeInputs(b.subarray(0, n)), null);
  assert.equal(decodeInputs(new Uint8Array([...b, 0])), null); assert.equal(decodeInputs(new Uint8Array([1, 9, 0, 0, 0, 1, 0])), null); assert.equal(decodeInputs(new Uint8Array([1, 9, 0, 0, 0, 255, 0])), null);
  assert.deepEqual(quantiseInput({ mx: NaN, mz: 9, ax: -9, az: Infinity, buttons: -1 }), { mx: 0, mz: 1, ax: -1, az: 1, buttons: 4095 });
});

const LAN: Net = { rtt: 0, jitter: 0, stallEvery: 0, stallMs: 0 };
// limits are metres at the 95th percentile, set well above what was measured: match seeds are random and results vary by a factor of two or so
for (const [name, net, lim] of [
  ['0 ms', LAN, { me: .02, ball: .03, other: .06 }],
  ['0 ms, jitter 30, stalls', { rtt: 0, jitter: 30, stallEvery: 5000, stallMs: 200 }, { me: .05, ball: .2, other: .2 }],
  ['80 ms, jitter 30, stalls', { rtt: 80, jitter: 30, stallEvery: 5000, stallMs: 200 }, { me: .1, ball: .6, other: .5 }],
  ['200 ms, jitter 30, stalls', { rtt: 200, jitter: 30, stallEvery: 5000, stallMs: 200 }, { me: .25, ball: 1.4, other: 1.1 }],
] as [string, Net, { me: number; ball: number; other: number }][]) test(`a full match for six at ${name}`, () => {
  const w = new World(net, 3), ps = room(w, 6, { mode: 'timed', target: 0, seconds: 60 }), r = [...w.rooms.all()][0], m = r.match!, srv: SimEvent[] = []; m.onEvents = e => { srv.push(...e); };
  ps.forEach(p => { p.count(); p.bytesDown = p.bytesUp = 0; }); const t0 = w.t;
  assert.ok(w.run(20 * 60_000, () => r.phase === 'results'), 'match ends by itself'); const secs = (w.t - t0) / 1000; w.run(1000); assert.deepEqual(w.logs, []);
  const all = (f: (p: (typeof ps)[0]) => number[]) => ps.flatMap(f);
  const me = quantile(all(p => p.session!.stats.fixMe), .95), ball = quantile(all(p => p.session!.stats.fixBall), .95), other = quantile(all(p => p.session!.stats.fixOther), .95);
  assert.ok(me < lim.me && ball < lim.ball && other < lim.other, `corrections p95: me ${me} ball ${ball} other ${other}`);
  for (const p of ps) {
    p.count(); assert.ok(p.bytesDown / secs < 25_000, `down ${p.bytesDown / secs} B/s`); assert.ok(p.bytesUp / secs < 3000, `up ${p.bytesUp / secs} B/s`);
    const s = p.session!; assert.equal(s.status, 'ended'); assert.equal(s.confirmed.phase, Phase.Over); assert.deepEqual(s.confirmed.score, m.state.score);
    // Exactly once: every server event heard, none twice; the only extras are predictions that did not come true.
    assert.equal(s.events.confirmed, srv.length); const n = (l: SimEvent[], k: string) => l.filter(e => e.k === k).length, kinds = new Set([...srv, ...p.heard].map(e => e.k)); let extra = 0;
    for (const k of kinds) { const d = n(p.heard, k) - n(srv, k); assert.ok(d >= 0, `lost ${k}`); if (['goal', 'over', 'whistle', 'kickoff', 'save', 'nutmeg', 'pickup'].includes(k)) assert.equal(d, 0, `${k} heard twice`); extra += d; }
    assert.ok(extra <= s.events.ghosts + 2, `${extra} extra, ${s.events.ghosts} mispredicted`); assert.ok(s.events.ghosts < srv.length * .06, `${s.events.ghosts} ghosts of ${srv.length}`);
  }
  w.close();
});
test('with known inputs, prediction is not approximately right but exactly right', () => {
  const w = new World({ rtt: 120, jitter: 0, stallEvery: 0, stallMs: 0 }, 8), [p] = room(w, 1, { mode: 'timed', seconds: 60 }), m = [...w.rooms.all()][0].match!;
  w.run(4000); const s = p.session!; p.brain = null; w.run(3000); s.stats.fixMe.length = 0; w.run(3000); // nobody steering: every correction to our own body must come from contact with bots
  assert.equal(quantile(s.stats.fixMe, .5), 0); assert.ok(m.state.tick > 500); w.close();
});
test('a dropped player is replaced at once and gets the same body back', () => {
  const w = new World({ rtt: 60, jitter: 10, stallEvery: 0, stallMs: 0 }, 5), ps = room(w, 6, { mode: 'timed', target: 0, seconds: 300 }), r = [...w.rooms.all()][0], m = r.match!; w.run(8000);
  const p = ps[3], seat = p.api.state!.mySeat, sess = p.session, heard = p.heard; p.dead = true; p.sock.gone(1006); w.run(50);
  assert.equal(m.state.players[seat].slot, -1); assert.ok(!m.state.controls.some(c => c.slot === seat)); const x = m.state.players[seat].x; w.run(3000); assert.notEqual(m.state.players[seat].x, x, 'the bot is playing');
  assert.equal(sess!.status, 'reconnecting'); assert.equal(ps[0].api.state!.seats[seat]!.connected, false);
  const before = heard.length; w.run(27_000); p.dead = false; assert.ok(w.run(6000, () => m.state.players[seat].slot === seat), 'back in'); w.run(2000);
  assert.equal(p.api.state!.mySeat, seat); assert.equal(p.session, sess, 'the same session carries on'); assert.equal(sess!.status, 'live'); assert.ok(sess!.confirmed.tick > m.state.tick - 10); assert.ok(heard.length > before);
  assert.ok(heard.slice(before).every(e => e.tick > m.state.tick - 60 * 9), 'half a minute of old sounds is not replayed'); const late = heard.filter(e => e.k === 'goal'); assert.equal(new Set(late.map(e => e.tick)).size, late.length);
  w.close();
});
test('a short drop loses no events', () => {
  const w = new World({ rtt: 40, jitter: 0, stallEvery: 0, stallMs: 0 }, 21), ps = room(w, 6, { mode: 'timed', target: 0, seconds: 300 }), m = [...w.rooms.all()][0].match!, srv: SimEvent[] = []; m.onEvents = e => { srv.push(...e); };
  for (let i = 0; i < 6; i++) { w.run(5000); ps[2].sock.gone(1006); } w.run(3000); const n = srv.length; w.run(300); // whatever happened in the last instant is still on the wire
  const got = ps[2].session!.events.confirmed; assert.ok(got >= n && got <= srv.length, `${got} of ${n} to ${srv.length}`); w.close();
});
test('a client that starts behind the server catches up by itself', () => {
  const w = new World(LAN, 5), [p] = room(w, 1), s = p.session!, frame = s.frame.bind(s); let first = true; // the first snapshot sits in a busy page for 300 ms; later ones do not
  s.frame = b => { if (first) { first = false; (s as any).clock.start(0, 0, w.t); (s as any).clock.lead -= 18; (s as any).clock.need -= 18; } frame(b); };
  w.run(3000); assert.ok(s.stats.ahead >= 1 && s.stats.ahead < 8, `ahead ${s.stats.ahead}`); const m = [...w.rooms.all()][0].match!, b = m.buffer(0)!, missed = b.missed; w.run(2000); assert.ok(b.missed - missed < 3); w.close();
});
test('late button presses survive a stall, and no button sticks', () => {
  for (const [held, want] of [[0, [16, 0, 0]], [BTN.TACKLE, [0, 16, 0]]] as [number, number[]][]) {
    const w = new World(LAN, 2), [p] = room(w, 1), m = [...w.rooms.all()][0].match!, i = (buttons: number) => ({ ...emptyInput(), buttons }); p.brain = () => i(held); w.run(3000); p.stopped = true; w.run(100);
    const b = m.buffer(p.session!.localSlots[0])!, n = m.state.tick; b.push(n - 1, [i(0), i(BTN.TACKLE), i(0)], n, n); // let go, tapped, let go: all of it late
    assert.deepEqual([1, 2, 3].map(k => b.take(n + k).buttons & BTN.TACKLE), want); w.close();
  }
});
test('any ControllerDef: a client running a whole team predicts its own switching', () => {
  let t = 0; const c = makeConfig({ seed: 77, mode: 'timed', seconds: 120, target: 0, controllers: [def(0, 0, 'team'), def(1, 3, 'team')] }), m = new Match(c, () => t);
  const wire: Uint8Array[] = [], s = new NetSession(structuredClone(c), 1, { send: b => { const p = decodeInputs(b)!; m.input(1, p.newest, p.list); }, buffered: 0, ping: 0, now: () => t });
  m.attach(1, { send: d => { if (typeof d !== 'string') wire.push(d); }, buffered: 0 }); s.measure = true; const r = rng(3), play = script(r), bodies = new Set<number>();
  for (let i = 0; i < 3600; i++) { t += 1000 / 60; m.step(); for (const b of wire.splice(0)) s.frame(b); s.update(1 / 60, () => { const v = s.confirmed, k = v.controls.find(q => q.slot === 1)!, x = play(v, k.body); if (r() < .01) x.buttons |= BTN.SWITCH; return x; }); s.view(); bodies.add(m.state.controls.find(q => q.slot === 1)!.body); }
  assert.ok(bodies.size === 3 && [...bodies].every(b => b >= 3 && b < 6), 'moved between all three'); assert.deepEqual(s.confirmed.controls, m.state.controls); assert.ok(quantile(s.stats.fixMe, .95) < .05);
});
test('idle: a bot covers first, the stick takes the body back, and only then is anyone removed', () => {
  const w = new World(LAN, 4), ps = room(w, 2, { mode: 'timed', target: 0, seconds: 900 }), r = [...w.rooms.all()][0], m = r.match!, p = ps[1], brain = p.brain, seat = p.api.state!.mySeat; w.run(5000); p.brain = null; w.run(10_000);
  const still = (ms: number) => { let d = 0, x = m.state.players[seat].x; for (let i = 0; i < ms / 100; i++) { w.run(100); d += Math.abs(m.state.players[seat].x - x); x = m.state.players[seat].x; } return d; };
  w.run(40_000); assert.ok(still(5000) > 1, 'covered'); assert.equal(m.state.players[seat].slot, seat, 'still their marker'); p.brain = brain; w.run(1000); assert.ok(m.idleFor(seat) < 60); p.brain = null;
  assert.ok(w.run(6 * 60_000, () => p.api.state?.phase === 'closed')); assert.equal(p.api.state!.error, 'kicked'); assert.equal(m.state.players[seat].slot, -1); assert.equal(ps[0].api.state!.phase, 'playing'); w.close();
});
test('a slow device: the walk-on waits for whoever says they are loading, but never past the cap', () => {
  const w = new World(LAN, 6), ps = room(w, 2), m = [...w.rooms.all()][0].match!, tick = m.state.tick; ps[0].api.loading(true); ps[1].api.loading(true); w.run(1000); ps[0].api.loading(false); w.run(6000);
  assert.equal(m.state.phase, Phase.Intro); assert.ok(m.state.phaseT <= 1); assert.ok(m.state.tick - tick > 380, 'ticks and snapshots keep flowing'); assert.ok(ps[0].session!.view().phaseT < 50, 'the quick one sees the wait');
  ps[1].api.loading(false); w.run(2000); assert.ok(m.state.phaseT > 90); assert.ok(w.run(4000, () => m.state.phase === Phase.Kickoff)); ps[1].api.loading(true); w.run(3000); assert.equal(m.state.phase, Phase.Play, 'nobody can stop a match that has begun'); w.close();
  const v = new World(LAN, 7), qs = room(v, 2), n = [...v.rooms.all()][0].match!; qs[1].api.loading(true); v.run(13_000); assert.equal(n.state.phase, Phase.Intro); v.run(8000); assert.notEqual(n.state.phase, Phase.Intro, 'fifteen seconds is the limit'); v.close();
});
test('a slow device that drops out, or never says anything, holds nobody up', () => {
  const w = new World(LAN, 8), ps = room(w, 2), m = [...w.rooms.all()][0].match!; ps[1].api.loading(true); w.run(1500); assert.ok(m.state.phaseT <= 1); ps[1].shut(); w.run(5000); assert.notEqual(m.state.phase, Phase.Intro); w.close();
  const v = new World(LAN, 9); room(v, 1); v.run(5000); assert.notEqual([...v.rooms.all()][0].match!.state.phase, Phase.Intro); v.close();
});
