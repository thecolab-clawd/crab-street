// Rooms: seats, hosts, quick match, votes, and that nothing is left behind.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Player, quantile, room, World, type Net } from './net-harness.ts'; import { cleanName } from '../server/names.ts'; import { readCode, readMessage, readOptions, defaultOptions } from '../server/validate.ts';
import { PROTOCOL } from '../shared/net/protocol.ts';
const NET: Net = { rtt: 40, jitter: 5, stallEvery: 0, stallMs: 0 }, options = { mode: 'first5', target: 5, seconds: 0, court: 'krd', time: 'default', ball: 'classic', difficulty: 'street', powerups: true, open: false } as const;
const phase = (p: Player) => p.api.state?.phase;
function lobby(w: World, n: number) { const ps = Array.from({ length: n }, (_, i) => new Player(w, 'P' + i, i + 1)); ps[0].api.createRoom(ps[0].me(), options); w.run(500); for (const p of ps.slice(1)) { p.api.joinRoom(ps[0].api.state!.code.toLowerCase(), p.me()); w.run(200); } w.run(500); return ps; }

test('lobby: sides fill evenly, seats move, only the host decides', () => {
  const w = new World(NET, 1), [a, b, c] = lobby(w, 3), s = () => a.api.state!; const chats: number[] = []; c.api.on(e => { if (e.t === 'chat') chats.push(e.phrase); });
  assert.match(s().code, /^[CDFGHJKLMNPQRTVWXYZ]{4}$/); assert.deepEqual([a, b, c].map(p => p.api.state!.mySeat), [0, 3, 1]); assert.equal(s().seats[0]!.host, true); assert.ok(a.api.shareUrl().endsWith('?room=' + s().code));
  b.api.setSeat(0); b.api.setOptions({ court: 'mill' }); b.api.start(); w.run(500); assert.equal(b.api.state!.mySeat, 3); assert.equal(s().options.court, 'krd'); assert.equal(phase(a), 'lobby');
  b.api.setSeat(5); a.api.setOptions({ court: 'mill', mode: 'timed', target: 1e9, ball: 'nope' } as any); a.api.chat(3); a.api.chat(999); w.run(500);
  assert.equal(b.api.state!.mySeat, 5); assert.deepEqual([s().options.court, s().options.mode, s().options.target, s().options.seconds, s().options.ball], ['mill', 'timed', 0, 180, 'classic']); assert.deepEqual(chats, [3]);
  for (const p of [a, b, c]) p.api.setReady(true); w.run(400); assert.equal(phase(b), 'starting'); assert.ok(s().countdown > 0); c.api.setReady(false); w.run(400); assert.equal(phase(b), 'lobby', 'un-readying stops the countdown');
  c.api.setReady(true); w.run(4500); assert.equal(phase(a), 'playing'); const m = [...w.rooms.all()][0].match!; assert.deepEqual(m.config.controllers.map(d => d.body).sort(), [0, 1, 5]); assert.equal(m.config.lineup[5].name, 'P1'); w.close();
});
test('the host leaves, mid-lobby and mid-match', () => {
  const w = new World(NET, 1), [a, b, c] = lobby(w, 3); a.api.leave(); w.run(500); assert.equal(a.api.state, null); assert.equal(b.api.state!.seats[3]!.host, true); assert.equal(b.api.state!.seats[0], null);
  b.api.start(); w.run(5000); assert.equal(phase(c), 'playing'); b.api.leave(); w.run(500); const m = [...w.rooms.all()][0].match!; assert.equal(c.api.state!.seats[1]!.host, true); assert.equal(m.state.players[3].slot, -1);
  const t = m.state.tick; w.run(2000); assert.ok(m.state.tick > t + 100); assert.equal(c.session!.status, 'live');
  const d = new Player(w, 'Late', 9); d.api.joinRoom(c.api.state!.code, d.me()); w.run(1500); assert.equal(phase(d), 'playing'); assert.equal(d.api.state!.mySeat, 3, 'takes over a bot on the shorter side'); assert.equal(m.state.players[3].slot, 3); assert.equal(c.session!.config.lineup[3].name, 'Late'); assert.ok(d.session!.confirmed.tick > m.state.tick - 12); w.close();
});
test('quick match: waits with people, joins games in progress, never private rooms', () => {
  const w = new World(NET, 1), priv = lobby(w, 1)[0], q = Array.from({ length: 8 }, (_, i) => new Player(w, 'Q' + i, 20 + i)); q[0].api.quickMatch(q[0].me()); assert.equal(phase(q[0]), 'searching'); w.run(500); q[1].api.quickMatch(q[1].me()); w.run(500);
  const code = q[0].api.state!.code; assert.equal(q[1].api.state!.code, code); assert.notEqual(priv.api.state!.code, code); assert.ok(q[0].api.state!.autoStart > 5);
  w.run(16_000); assert.equal(phase(q[0]), 'playing', 'starts by itself with bots'); for (const p of q.slice(2)) { p.api.quickMatch(p.me()); w.run(400); } assert.ok(q.slice(2, 6).every(p => p.api.state!.code === code && phase(p) === 'playing')); assert.notEqual(q[6].api.state!.code, code); assert.equal(q[7].api.state!.code, q[6].api.state!.code); w.close();
});
test('rematch by majority, or back to the lobby', () => {
  const w = new World(NET, 6), ps = room(w, 3, { mode: 'timed', target: 0, seconds: 1 }), r = [...w.rooms.all()][0], over = () => w.run(10 * 60_000, () => ps.every(p => phase(p) === 'results')); assert.ok(over()); const first = ps[0].session; assert.equal(first!.status, 'ended');
  ps[0].api.rematch(); ps[0].api.rematch(); w.run(500); assert.equal(phase(ps[1]), 'results'); assert.equal(ps[1].api.state!.seats[0]!.ready, true); ps[1].api.rematch(); w.run(500); assert.equal(phase(ps[2]), 'starting'); w.run(4000); assert.equal(phase(ps[2]), 'playing'); assert.notEqual(ps[0].session, first);
  assert.ok(over()); ps[1].api.toLobby(); w.run(300); assert.equal(phase(ps[0]), 'results', 'host only'); ps[0].api.toLobby(); w.run(300); assert.equal(phase(ps[1]), 'lobby'); assert.equal(ps[1].session, null); assert.equal(r.match, null); w.close();
});
test('a page reload gets the seat back; a stolen or stale token gets nothing', () => {
  const w = new World(NET, 3), ps = room(w, 2, { mode: 'timed', target: 0, seconds: 300 }), r = [...w.rooms.all()][0], m = r.match!; w.run(3000); const p = ps[1], seat = p.api.state!.mySeat, token = r.seats[seat]!.token;
  assert.ok(!JSON.stringify(ps[0].api.state).includes(token), 'tokens are only ever told to their owner'); p.dead = p.stopped = true; p.sock.gone(1006); w.run(500); assert.equal(m.state.players[seat].slot, -1);
  const tab = new Player(w, 'x', 77, w.net, 60, p.mem); assert.equal(tab.api.canResume, true); tab.api.resume(); w.run(1500); assert.equal(phase(tab), 'playing'); assert.equal(tab.api.state!.mySeat, seat); assert.equal(m.state.players[seat].slot, seat); assert.equal(tab.api.state!.seats[seat]!.name, p.name);
  tab.dead = tab.stopped = true; tab.sock.gone(1006); w.run(74_000); assert.ok(r.seats[seat], 'held'); w.run(2000); assert.ok(!r.seats[seat], 'then let go'); assert.ok(!w.rooms.resume(token, {} as any, 0)); assert.ok(!w.rooms.resume('x'.repeat(22), {} as any, 0)); w.close();
});
test('errors reach the UI', () => {
  const w = new World(NET, 1, { MAX_ROOMS: '1' }), p = new Player(w, 'A', 1); p.api.joinRoom('ZZZZ', p.me()); w.run(500); assert.deepEqual([phase(p), p.api.state!.error], ['closed', 'not-found']);
  const ps = lobby(w, 6), x = new Player(w, 'G', 9); x.api.joinRoom(ps[0].api.state!.code, x.me()); w.run(500); assert.equal(x.api.state!.error, 'full'); x.api.createRoom(x.me(), options); w.run(500); assert.equal(x.api.state!.error, 'busy', 'no new rooms is not a full room'); x.api.quickMatch(x.me(), 'duel'); w.run(500); assert.equal(x.api.state!.error, 'busy');
  x.dead = true; x.api.quickMatch(x.me()); w.run(10_000); assert.equal(x.api.state!.error, 'offline'); w.close();
});
test('names, codes and messages from strangers', () => {
  for (const [a, b] of [['  Dave   the\u202e Butler ', 'Dave the Butle'], ['\u0000\u200b', 'Player'], [42, 'Player'], ['<b>hi</b>', 'bhib'], ['Hēmi', 'Hēmi'], ['Nazir', 'Nazir'], ['therapist', 'therapist'], ['z̸̡̢̛̗̘͙̤', null], ['Горан', 'Горан'], ['李小龙', '李小龙'], ['Scunthorpe', null]] as [unknown, string | null][]) { const n = cleanName(a); if (b !== null) assert.equal(n, b); assert.ok([...n].length <= 14); }
  const rude = 'shpx'.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)); for (const v of [rude, rude.toUpperCase(), rude.split('').join(' '), `x${rude}x`, rude.replace('u', 'ü')]) assert.ok(cleanName(v).includes('*'), 'masked');
  assert.equal(readCode(' cdfg '), 'CDFG'); for (const c of ['ABCD', 'CDF', 'CDFGH', 7, null, {}]) assert.equal(readCode(c), null);
  for (const t of ['', 'null', '[]', '1', '"x"', '{', '{"t":"__proto__"}', '{"t":"seat","seat":"0"}', '{"t":"seat","seat":1.5}', '{"t":"seat","seat":6}', '{"t":"loading","on":1}', '{"t":"chat","id":-1}', '{"t":"ready"}', '{"t":"constructor"}', '{"t":"options","options":[]}', `{"t":"resume","v":${PROTOCOL},"token":"short","ev":0}`, `{"t":"join","v":${PROTOCOL}}`]) assert.equal(readMessage(t), null, t);
  assert.equal(readMessage('{"t":"quick","v":0,"me":{}}'), 'version');
  const evil = readMessage(`{"t":"create","v":${PROTOCOL},"me":{"name":"x","characterId":"__proto__","look":{"__proto__":{"polluted":1},"hair":"constructor","height":1e99},"superId":"toString","stats":{"pace":999}},"options":{"__proto__":{"open":true},"court":"__proto__"}}`) as any;
  assert.equal(({} as any).polluted, undefined); assert.equal(evil.me.look.hair, 'crop'); assert.equal(evil.me.look.height, 1.1); assert.equal(evil.me.stats, undefined); assert.equal(evil.options.open, false); assert.equal(evil.options.court, 'krd');
  assert.deepEqual(readOptions(null, defaultOptions(true)), defaultOptions(true)); assert.ok(readOptions({ mode: 'panna', target: 0, seconds: 0 }, defaultOptions(false)).target > 0, 'a match can always end');
});
test('forty rooms come and go and leave nothing', () => {
  const w = new World({ rtt: 20, jitter: 0, stallEvery: 0, stallMs: 0 }, 9, { MAX_PER_ADDRESS: '200' }), gc = (globalThis as any).gc as (() => void) | undefined; let early = 0;
  for (let i = 0; i < 40; i++) {
    const ps = room(w, 2, { mode: 'timed', target: 0, seconds: 600 }); w.run(1500); if (i % 2) ps[0].api.leave(); else { ps[0].dead = true; ps[0].sock.gone(1006); } ps[1].dead = true; ps[1].sock.gone(1006); for (const p of ps) p.stopped = true; w.run(200); w.players.length = 0;
    if (i === 9 && gc) { w.run(80_000); gc(); early = process.memoryUsage().heapUsed; }
  }
  w.run(90_000); assert.deepEqual([w.rooms.size, w.rooms.tokens, w.gate.size], [0, 0, 0]); w.run(60_000); assert.equal(w.gate.tracked, 0); assert.deepEqual(w.logs, []);
  if (gc) { gc(); assert.ok(process.memoryUsage().heapUsed < early * 1.25, 'heap is flat'); } w.close();
});
test('one address cannot fill the server with rooms, not even by hanging up on them', () => {
  const w = new World({ rtt: 10, jitter: 0, stallEvery: 0, stallMs: 0 }, 2, { MAX_ROOMS: '60' }); let made = 0;
  for (let i = 0; i < 30; i++) { const p = new Player(w, 'S' + i, i + 1); p.api.createRoom(p.me(), options); w.run(300); if (p.api.state?.code) made++; p.dead = p.stopped = true; p.sock.gone(1006); w.run(2200); }
  assert.ok(made >= 6 && w.rooms.size <= 6, `${made} made, ${w.rooms.size} standing`); const q = new Player(w, 'Q', 99); q.api.quickMatch(q.me()); w.run(300); assert.equal(q.api.state!.error, 'busy'); w.run(80_000); q.api.quickMatch(q.me()); w.run(300); assert.equal(phase(q), 'lobby', 'and it wears off'); w.close();
});
test('coming and going to annoy a room runs out', () => {
  const w = new World({ rtt: 4, jitter: 0, stallEvery: 0, stallMs: 0 }, 2), [a] = lobby(w, 1), x = new Player(w, 'X', 5); let came = 0; a.api.on(e => { if (e.t === 'joined') came++; }); const code = a.api.state!.code;
  for (let i = 0; i < 200; i++) { x.api.joinRoom(code, x.me()); w.run(100); x.api.leave(); w.run(50); } assert.ok(came >= 20 && came < 75, String(came)); w.close(); // 40 from the allowance, then one a second
});
const duel = { ...options, format: 'duel' as const, mode: 'timed' as const, target: 0, seconds: 300 };
test('duel: two seats, a whole team each, its own queue', () => {
  const w = new World(NET, 1), [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n, i) => new Player(w, n, i + 1)); c.api.quickMatch(c.me()); a.api.quickMatch(a.me(), 'duel'); w.run(20_000);
  assert.equal(phase(a), 'lobby', 'a duel waits for a person'); assert.equal(phase(c), 'playing', 'a crew does not'); assert.equal(a.api.state!.seats.length, 2); b.api.quickMatch({ ...b.me(), autoSwitch: 'passes' }, 'duel'); w.run(300); assert.equal(b.api.state!.code, a.api.state!.code); w.run(4000); assert.equal(phase(b), 'playing');
  const r = [...w.rooms.all()].find(x => x.code === a.api.state!.code)!; assert.deepEqual(r.match!.config.controllers.map(x => [x.slot, x.team, x.scope, x.body, x.autoSwitch]), [[0, 0, 'team', 0, 'full'], [1, 1, 'team', 3, 'passes']]); assert.equal(r.match!.config.lineup[3].name, 'B');
  d.api.quickMatch(d.me(), 'duel'); w.run(300); assert.notEqual(d.api.state!.code, a.api.state!.code); w.run(20_000); for (const p of [a, b]) { assert.equal(p.session!.status, 'live'); assert.ok(quantile(p.session!.stats.fixMe, .95) < .1); } w.close();
});
test('duel: opponent gone, claim the win or play on', () => {
  const w = new World(NET, 2), [a, b] = ['A', 'B'].map((n, i) => new Player(w, n, i + 1)), go = () => { a.api.createRoom(a.me(), duel); w.run(400); b.api.joinRoom(a.api.state!.code, b.me()); w.run(400); a.api.start(); w.run(8000); assert.equal(phase(b), 'playing'); };
  go(); assert.equal(a.api.state!.claim, -1); b.dead = true; b.sock.gone(1006); w.run(1000); const m = [...w.rooms.all()][0].match!; assert.ok(a.api.state!.claim > 15); a.api.claimWin(); w.run(500); assert.equal(m.over, false, 'too early'); assert.ok(m.state.players.every(p => p.slot !== 1), 'bots hold the side');
  b.dead = false; assert.ok(w.run(8000, () => phase(b) === 'playing' && a.api.state!.claim === -1), 'back in time'); w.run(500); assert.ok(m.state.controls.some(k => k.slot === 1)); b.dead = true; b.sock.gone(1006); w.run(21_000); assert.equal(a.api.state!.claim, 0); assert.equal(m.over, false, 'playing on is the default');
  a.api.claimWin(); w.run(1000); assert.equal(m.over, true); assert.equal(a.api.state!.forfeit, 0); assert.equal(a.heard.filter(e => e.k === 'over').length, 1); w.run(6000); assert.equal(phase(a), 'results'); assert.equal(a.session!.status, 'ended'); a.api.leave(); w.run(500); b.dead = false; b.api.leave(); w.run(500);
  go(); b.api.leave(); w.run(500); assert.equal(a.api.state!.claim, 0, 'walking out leaves nothing to wait for'); w.close();
});
test('duel: a rematch takes both, and the one left behind waits in the room', () => {
  const w = new World(NET, 3), [a, b] = ['A', 'B'].map((n, i) => new Player(w, n, i + 1)), over = () => w.run(12 * 60_000, () => phase(a) === 'results' && phase(b) === 'results'); a.api.createRoom(a.me(), { ...duel, seconds: 1 }); w.run(400); b.api.joinRoom(a.api.state!.code, b.me()); w.run(400); a.api.start(); assert.ok(over()); const first = a.session;
  a.api.rematch(); w.run(5000); assert.equal(phase(a), 'results', 'one vote is not enough'); b.api.setReady(true); w.run(4500); assert.equal(phase(b), 'playing'); assert.notEqual(a.session, first); assert.ok(over());
  b.dead = true; b.sock.gone(1006); w.run(300); a.api.rematch(); w.run(5000); assert.equal(phase(a), 'results', 'his seat is still held'); b.dead = false; assert.ok(w.run(8000, () => !!a.api.state!.seats[1]?.connected), 'back in time'); w.run(300); b.api.leave(); w.run(500); assert.equal(phase(a), 'lobby'); assert.equal(a.api.state!.code.length, 4); w.close();
});
test('a closed tab: the link or the button in a new one leads back to the same seat, but an open tab is left alone', () => {
  const w = new World(NET, 4), [a, b] = ['A', 'B'].map((n, i) => new Player(w, n, i + 1)), tab = (p: Player, seed: number) => new Player(w, 'new', seed, w.net, 60, new Map(), p.shelf); a.api.createRoom(a.me(), duel); w.run(400); const code = a.api.state!.code; b.api.joinRoom(code, b.me()); w.run(400); a.api.start(); w.run(8000);
  const twin = tab(b, 20); assert.equal(twin.api.canResume, false, 'two open tabs are two people'); twin.api.joinRoom(code, twin.me()); w.run(500); assert.equal(twin.api.state!.error, 'full-duel'); twin.stopped = true;
  b.shut(); w.run(1000); const c = tab(b, 21); assert.equal(c.api.canResume, true); c.api.joinRoom(code.toLowerCase(), c.me()); w.run(1500); assert.equal(phase(c), 'playing'); assert.equal(c.api.state!.mySeat, 1); assert.equal(c.api.state!.seats[1]!.name, 'B'); assert.equal(tab(b, 22).api.canResume, false, 'taken');
  c.shut(); w.run(500); const d = tab(c, 23); d.api.resume(); w.run(1500); assert.equal(phase(d), 'playing');
  d.shut(); w.run(100); const kept = new Map(d.shelf); w.run(77_000); const e = new Player(w, 'E', 24, w.net, 60, new Map(), kept); e.api.joinRoom(code, e.me()); w.run(1500); assert.equal(phase(e), 'playing', 'seat gone: joins as anyone would'); assert.equal(e.api.state!.seats[1]!.name, 'E'); assert.equal(e.api.state!.error, null); w.close();
});

test('quick duel: an opponent who goes in the countdown leaves you waiting for the next one, not playing a bot', () => {
  for (const how of ['leaves', 'drops'] as const) {
    const w = new World(NET, 7), [a, b, c] = ['A', 'B', 'C'].map((n, i) => new Player(w, n, i + 1)); a.api.quickMatch(a.me(), 'duel'); w.run(400); b.api.quickMatch(b.me(), 'duel'); w.run(1000); assert.equal(phase(a), 'starting'); const code = a.api.state!.code;
    if (how === 'leaves') b.api.leave(); else { b.dead = true; b.sock.gone(1006); } w.run(300); assert.equal(phase(a), 'lobby', how); w.run(8000); assert.equal(phase(a), 'lobby', 'and stays there'); assert.equal(a.session, null);
    c.api.quickMatch(c.me(), 'duel'); w.run(400); assert.equal(c.api.state!.code, code, 'the next arrival gets the seat, held or not'); w.run(4500); assert.deepEqual([phase(a), phase(c)], ['playing', 'playing']); assert.equal(w.rooms.people, 2); w.close();
  }
  const w = new World(NET, 8), [a, b] = ['A', 'B'].map((n, i) => new Player(w, n, i + 1)); a.api.quickMatch(a.me(), 'duel'); w.run(400); b.api.quickMatch(b.me(), 'duel'); w.run(1000); b.sock.gone(1006); w.run(40); assert.ok(w.run(6000, () => phase(a) === 'starting' && !!a.api.state!.seats[1]?.connected), 'a blink is forgiven'); w.run(5000); assert.deepEqual([phase(a), phase(b)], ['playing', 'playing']); w.close();
});
test('quick duel: two people left waiting in different rooms are put together', () => {
  const w = new World(NET, 9), [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n, i) => new Player(w, n, i + 1)); for (const p of [a, b, c, d]) { p.api.quickMatch(p.me(), 'duel'); w.run(400); } assert.equal(w.rooms.size, 2); b.api.leave(); d.api.leave(); w.run(1500);
  assert.equal(c.api.state!.code, a.api.state!.code); assert.equal(w.rooms.size, 1); assert.deepEqual(a.api.state!.seats.map(s => s?.name).sort(), ['A', 'C']); assert.ok(c.api.state!.seats[c.api.state!.mySeat]!.you); w.run(5000); assert.deepEqual([phase(a), phase(c)], ['playing', 'playing']); c.sock.gone(1006); assert.ok(w.run(6000, () => a.api.state!.seats.every(s => s?.connected)), 'and the new seat can be come back to'); w.run(500); assert.equal(phase(c), 'playing'); w.close();
});
test('private duel: leaving in the countdown goes back to the room; a crew just takes a bot', () => {
  const w = new World(NET, 10), [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n, i) => new Player(w, n, i + 1)); a.api.createRoom(a.me(), duel); w.run(400); b.api.joinRoom(a.api.state!.code, b.me()); w.run(400); a.api.start(); w.run(1000); assert.equal(phase(a), 'starting'); b.api.leave(); w.run(5000); assert.equal(phase(a), 'lobby');
  c.api.createRoom(c.me(), options); w.run(400); d.api.joinRoom(c.api.state!.code, d.me()); w.run(400); c.api.start(); w.run(1000); d.api.leave(); w.run(5000); assert.equal(phase(c), 'playing'); w.close();
});
test('the host can send somebody home and lock the door', () => {
  const w = new World(NET, 11), [a, b, c] = lobby(w, 3), code = a.api.state!.code, late = new Player(w, 'L', 9), at = (p: Player) => p.api.state!.mySeat;
  b.api.kick!(at(c)); b.api.setLocked!(true); a.api.kick!(at(a)); w.run(400); assert.equal(a.api.state!.seats.filter(Boolean).length, 3, 'host only, and never yourself'); assert.equal(a.api.state!.locked, false);
  a.api.setLocked!(true); w.run(300); assert.equal(b.api.state!.locked, true); late.api.joinRoom(code, late.me()); w.run(400); assert.equal(late.api.state!.error, 'locked'); b.sock.gone(1006); assert.ok(w.run(6000, () => a.api.state!.seats[at(b)]?.connected === true), 'a dropped player still gets back in'); w.run(300); assert.equal(phase(b), 'lobby');
  const token = [...w.rooms.all()][0].seats[at(c)]!.token; a.api.kick!(at(c)); w.run(400); assert.deepEqual([phase(c), c.api.state!.error], ['closed', 'kicked']); assert.equal(c.api.canResume, false); assert.equal(w.rooms.resume(token, {} as any, 0), null); assert.equal(a.api.state!.seats.filter(Boolean).length, 2); c.api.joinRoom(code, c.me()); w.run(400); assert.equal(c.api.state!.error, 'locked');
  a.api.setOptions({ open: true }); w.run(300); late.api.quickMatch(late.me()); w.run(400); assert.notEqual(late.api.state!.code, code, 'quick match respects the lock'); late.api.kick!(1); late.api.setLocked!(true); w.run(300); assert.equal(late.api.state!.locked, false, 'nobody owns a quick match');
  a.api.setLocked!(false); w.run(300); c.api.joinRoom(code, c.me()); w.run(400); assert.equal(phase(c), 'lobby'); a.api.start(); w.run(5000); a.api.kick!(at(c)); w.run(300); assert.equal(phase(c), 'playing', 'not in the middle of a match'); w.close();
});
test('too many tries says so, instead of blaming the code', () => {
  const w = new World({ rtt: 4, jitter: 0, stallEvery: 0, stallMs: 0 }, 2), x = new Player(w, 'X', 5); for (let i = 0; i < 30; i++) { x.api.joinRoom('CDFG', x.me()); w.run(20); } x.api.quickMatch(x.me()); w.run(50); assert.equal(x.api.state!.error, 'busy'); w.close();
});
