// The facecam relay against people who mean harm, and people who changed their minds.
import test from 'node:test'; import assert from 'node:assert/strict';
import { configureSignal, handleSignal, iceSetup, leaveSignal, readIceEnv, type SignalMember } from '../server/signal.ts';
import { SIGNAL_MAX, isSignal, readServers, readSignal, readSignalIn } from '../shared/net/signal.ts';

const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
class M implements SignalMember { got: any[] = []; peer: { send(d: string): void; buffered: number } | null; constructor(readonly id: number) { this.peer = this.plug(); } plug() { return { buffered: 0, send: (d: string) => { this.got.push(JSON.parse(d)); } }; } take() { const g = this.got; this.got = []; return g; } }
const J = JSON.stringify, state = (ok: number[], cam = false, mic = false) => J({ t: 'rtc', k: 'state', cam, mic, ok }), offer = (to: number, x: object = {}) => J({ t: 'rtc', k: 'offer', to, n: 7, sdp: SDP, ...x }), ice = (to: number) => J({ t: 'rtc', k: 'ice', to, n: 7, c: [{ c: 'candidate:1 1 udp 1 192.0.2.1 5 typ host', m: 0 }] });
let clock = 1000; const say = (room: M[], from: M, s: string) => handleSignal(room, from, s, clock += 400);

test('nothing is relayed until both have said yes, and it stops when either takes it back', () => {
  configureSignal({ RTC_STUN: 'none' }); const a = new M(1), b = new M(2), room = [a, b];
  say(room, a, offer(2)); say(room, a, ice(2)); assert.deepEqual([a.take(), b.take()], [[], []]);
  say(room, a, state([2], true, true)); assert.deepEqual(b.take(), [{ t: 'rtc', k: 'state', from: 1, ok: true, cam: false, mic: false }], 'b learns only that a would like to'); assert.deepEqual(a.take(), []);
  say(room, a, offer(2)); say(room, a, ice(2)); say(room, b, offer(1)); assert.deepEqual([a.take(), b.take()], [[], []], 'one yes is not enough');
  say(room, b, state([1])); assert.deepEqual(a.take().map(x => x.k), ['setup', 'state']); assert.deepEqual(b.take(), [{ t: 'rtc', k: 'setup', servers: [], relay: false }, { t: 'rtc', k: 'state', from: 1, ok: true, cam: true, mic: true }]);
  say(room, a, offer(2)); say(room, a, ice(2)); assert.deepEqual(b.take().map(x => [x.k, x.from, x.to]), [['offer', 1, undefined], ['ice', 1, undefined]]);
  say(room, b, state([])); assert.deepEqual(a.take(), [{ t: 'rtc', k: 'state', from: 2, ok: false, cam: false, mic: false }]);
  say(room, a, offer(2)); say(room, b, offer(1)); assert.deepEqual([a.take(), b.take().filter(x => x.k !== 'state')], [[], []]);
});
test('only people in the same room can be reached', () => {
  const a = new M(1), b = new M(2), far = new M(2), room = [a, b]; say(room, a, state([2])); say([far], far, state([1])); a.take(); b.take(); far.take();
  say(room, a, offer(2)); say(room, a, offer(9)); say(room, a, offer(1)); assert.deepEqual([a.got, b.got, far.got], [[], [], []]);
  handleSignal([a], b, state([1]), clock); assert.deepEqual(a.got, [], 'a sender who is not a member is ignored');
});
test('a dropped connection loses consent; coming back needs a new yes from the one who dropped', () => {
  const a = new M(1), b = new M(2), room = [a, b]; say(room, a, state([2])); say(room, b, state([1])); a.take(); b.take();
  b.peer = null; leaveSignal(room, b, clock); assert.deepEqual(a.take(), [{ t: 'rtc', k: 'state', from: 2, ok: false, cam: false, mic: false }]);
  b.peer = b.plug(); say(room, a, offer(2)); assert.deepEqual(b.take(), []); say(room, b, state([1])); assert.equal(a.take().at(-1).ok, true); assert.deepEqual(b.take().map(x => x.k), ['setup', 'state']);
  b.peer = b.plug(); say(room, a, offer(2)); assert.deepEqual(b.take(), [], 'a new socket starts clean even if nobody called leaveSignal');
});
test('hostile messages are dropped without a sound', () => {
  const a = new M(1), b = new M(2), room = [a, b]; say(room, a, state([2])); say(room, b, state([1])); a.take(); b.take(); const deep = '['.repeat(1500) + ']'.repeat(1500);
  const bad = ['', '{', 'null', '[]', '"rtc"', deep, `{"t":"rtc","k":"offer","to":2,"n":7,"sdp":${deep}}`, J({ t: 'chat', k: 'offer' }), '{"__proto__":{"t":"rtc","k":"offer","to":2,"n":7}}', J({ t: 'rtc', k: 'setup', servers: [{ urls: ['stun:evil.example'] }] }), J({ t: 'rtc', k: '__proto__', to: 2, n: 1 }),
    offer(2, { sdp: 'hello' }), offer(2, { sdp: SDP + 'a=\u0000\r\n' }), offer(2, { sdp: SDP + '<script>' }), offer(2, { sdp: SDP + 'a=é\r\n' }), offer(2, { sdp: SDP + 'a=' + 'x'.repeat(3600) + '\r\n' }), offer(2, { sdp: [SDP] }), offer(2, { sdp: {} }), offer(2, { n: 0 }), offer(2, { n: 1.5 }), offer(2, { n: '7' }), offer(2, { n: 1e99 }), offer(2, { to: '2' }), offer(2, { to: -2 }), offer(2, { to: null }), offer(2, { to: [2] }),
    J({ t: 'rtc', k: 'ice', to: 2, n: 7, c: [] }), J({ t: 'rtc', k: 'ice', to: 2, n: 7, c: {} }), J({ t: 'rtc', k: 'ice', to: 2, n: 7, c: Array(7).fill({ c: 'candidate:1', m: 0 }) }), J({ t: 'rtc', k: 'ice', to: 2, n: 7, c: [{ c: 'candidate:1\r\na=evil', m: 0 }] }), J({ t: 'rtc', k: 'ice', to: 2, n: 7, c: [{ c: 'candidate:' + '1'.repeat(400), m: 0 }] }), J({ t: 'rtc', k: 'ice', to: 2, n: 7, c: [{ c: 'candidate:1', m: 99 }] }), J({ t: 'rtc', k: 'ice', to: 2, n: 7, c: [null] }),
    J({ t: 'rtc', k: 'state', cam: 1, mic: false, ok: [2] }), J({ t: 'rtc', k: 'state', cam: false, mic: false, ok: '2' }), J({ t: 'rtc', k: 'state', cam: false, mic: false, ok: [1, 2, 3, 4, 5, 6] }), J({ t: 'rtc', k: 'state', cam: false, mic: false, ok: [NaN] }), J({ t: 'rtc', k: 'state', cam: false, mic: false, ok: [{}] })];
  for (const s of bad) { clock += 2000; assert.doesNotThrow(() => handleSignal(room, a, s, clock), s.slice(0, 80)); assert.deepEqual([a.got, b.got], [[], []], s.slice(0, 120)); }
  for (const s of [undefined, null, 5, {}, []]) assert.equal(readSignal(s), null);
  clock += 5000; say(room, a, offer(2, { from: 99, admin: true, __proto__: { x: 1 } })); assert.deepEqual(Object.keys(b.take()[0]).sort(), ['from', 'k', 'n', 'sdp', 't'], 'only known fields are passed on, and the sender cannot be forged');
});
test('floods are cut off, but taking consent back always gets through', () => {
  const a = new M(1), b = new M(2), room = [a, b]; say(room, a, state([2], true, true)); say(room, b, state([1])); a.take(); b.take(); const t = clock += 60_000;
  for (let i = 0; i < 5000; i++) handleSignal(room, a, ice(2), t); assert.ok(b.take().length <= 50);
  for (let i = 0; i < 500; i++) handleSignal(room, a, 'x'.repeat(3000), t); // empties the byte allowance as well
  const t2 = t + 10_000; for (let i = 0; i < 100; i++) handleSignal(room, a, state(i & 1 ? [2] : [], true, true), t2); const n = b.take(); assert.ok(n.length <= 21, String(n.length)); assert.equal(n.at(-1).ok, false, 'over the limit, yes no longer counts and no does');
  b.peer!.buffered = 1e6; handleSignal(room, a, state([2]), t + 90_000); assert.deepEqual(b.got, [], 'a clogged socket is left to the game');
});
test('STUN and TURN come from the environment, and rubbish in it is ignored', () => {
  assert.deepEqual(readIceEnv({}).fixed, [{ urls: ['stun:stun.l.google.com:19302'] }], 'one public STUN server unless told otherwise'); for (const v of ['', 'none']) assert.deepEqual(readIceEnv({ RTC_STUN: v }), { fixed: [], turn: [], secret: '', relay: false });
  assert.deepEqual(readIceEnv({ RTC_RELAY_ONLY: '1' }).fixed, [], 'relay only: nobody outside is asked anything');
  configureSignal({ RTC_STUN: 'stun:stun.example.org:3478, javascript:alert(1), http://x', RTC_TURN: 'turn:turn.example.org:3478?transport=udp,turns:turn.example.org:5349?transport=tcp', RTC_TURN_SECRET: 'hush', RTC_RELAY_ONLY: '1' });
  const s = iceSetup(0); assert.equal(s.relay, true); assert.deepEqual(s.servers[0], { urls: ['stun:stun.example.org:3478'] }); assert.match(s.servers[1].username!, /^21600:[\da-f]{12}$/); assert.equal(s.servers[1].urls.length, 2); assert.ok(!J(s).includes('hush')); assert.deepEqual(readSignalIn(JSON.parse(J(s))), s);
  configureSignal({ RTC_STUN: 'none', RTC_TURN: 'turn:t.example:1', RTC_TURN_USER: 'u', RTC_TURN_PASS: 'p' }); assert.deepEqual(iceSetup().servers, [{ urls: ['turn:t.example:1'], username: 'u', credential: 'p' }]);
  assert.deepEqual(readServers([{ urls: 'turn:t.example:1' }]), [], 'TURN without a password would make the browser throw'); configureSignal({});
});
test('clients check what the server hands them too', () => {
  for (const x of [null, 5, 'x', [], {}, { t: 'rtc' }, { t: 'rtc', k: 'offer', n: 1, sdp: SDP }, { t: 'rtc', k: 'offer', from: 1, n: 1, sdp: 'x' }]) assert.equal(readSignalIn(x), null);
  assert.ok(isSignal(offer(1)) && isSignal(state([])) && !isSignal('{"t":"ready"}') && SIGNAL_MAX < 4096);
});
