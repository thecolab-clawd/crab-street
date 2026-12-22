// Facecam's client side without a browser: consent rules, pacing, degrading, and SDP trimming.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Consent, type FacecamRoom } from '../client/rtc/consent.ts';
import { Outbox, Throttle } from '../client/rtc/pace.ts';
import { slimSdp } from '../client/rtc/sdp.ts';
import { readSignal } from '../shared/net/signal.ts';

const room = (ids: number[], open = false, key = 'GRKT:1', up = true): FacecamRoom => ({ key, me: 1, open, up, people: ids.map(id => ({ id, slot: id - 1, name: 'P' + id, color: '#fff', team: 0 as const })) });
const yes = { ok: true, cam: true, mic: true };
test('private room: one yes covers who is there, never who turns up later', () => {
  const c = new Consent(); assert.equal(c.setRoom(room([1, 2])), true); assert.deepEqual(c.ok, []); c.accept(2); assert.deepEqual(c.ok, [], 'no yes before the notice');
  c.agree(); assert.deepEqual(c.ok, [2]); assert.equal(c.mutual(2), false); c.heard(2, yes); assert.equal(c.mutual(2), true);
  assert.equal(c.setRoom(room([1, 2, 3])), false); assert.deepEqual(c.ok, [2], 'a guessed code is not a yes'); c.heard(3, yes); assert.equal(c.asking(3), true); assert.equal(c.mutual(3), false); c.accept(3); assert.deepEqual(c.ok, [2, 3]);
  c.block(3); assert.deepEqual(c.ok, [2]); c.heard(3, yes); assert.equal(c.asking(3), false); c.accept(3); assert.deepEqual(c.ok, [2]);
  c.setRoom(room([1, 2])); c.setRoom(room([1, 2, 4])); assert.deepEqual(c.ok, [2], 'whoever was blocked may be back as number 4'); c.heard(4, yes); assert.equal(c.asking(4), true); c.accept(4); assert.equal(c.mutual(4), true);
});
test('strangers: every yes is given one by one, and opening a private room ends the blanket yes', () => {
  const c = new Consent(); c.setRoom(room([1, 2, 3], true)); c.agree(); assert.deepEqual(c.ok, []); c.accept(2); assert.deepEqual(c.ok, [2]);
  const d = new Consent(); d.setRoom(room([1, 2])); d.agree(); d.setRoom(room([1, 2, 3], true)); assert.deepEqual(d.ok, [2]); d.setRoom(room([1, 2, 3, 4])); assert.deepEqual(d.ok, [2]);
});
test('everything off, reconnects and new rooms', () => {
  const c = new Consent(); c.setRoom(room([1, 2])); c.agree(); c.heard(2, yes); c.resting = true; assert.deepEqual(c.ok, []); assert.equal(c.mutual(2), false); c.resting = false; assert.equal(c.mutual(2), true);
  c.setRoom(room([1, 2], false, 'GRKT:1', false)); assert.equal(c.mutual(2), false); c.setRoom(room([1, 2])); assert.equal(c.mutual(2), false, 'they must be heard from again'); assert.deepEqual(c.ok, [2]);
  assert.equal(c.setRoom(room([1, 2], false, 'ZZZZ:1')), true); assert.equal(c.agreed, false); assert.deepEqual(c.ok, []); assert.equal(c.setRoom(null), true); assert.equal(c.setRoom(null), false);
});
test('signalling is slow enough never to trip the game server, whatever piles up', () => {
  const sent: any[] = []; const box = new Outbox(s => sent.push(JSON.parse(s))); let t = 1e6; box.pump(t); const SDP = 'v=0\r\n' + 'a=x\r\n'.repeat(100);
  for (let p = 2; p < 7; p++) { box.push({ t: 'rtc', k: 'offer', to: p, n: 1, sdp: SDP }); for (let i = 0; i < 12; i++) box.candidate(p, 1, { c: 'candidate:' + i, m: 0 }); } for (let i = 0; i < 50; i++) box.setState({ t: 'rtc', k: 'state', cam: !!(i & 1), mic: false, ok: [] });
  box.pump(t); assert.equal(sent.length, 8); assert.deepEqual([sent[0].k, sent[0].cam], ['state', true], 'only the newest state, and first'); while (!box.idle) box.pump(t += 125); assert.equal(sent.length, 1 + 5 * 3); assert.ok(sent.every(m => readSignal(JSON.stringify(m))));
  assert.equal(box.push({ t: 'rtc', k: 'offer', to: 2, n: 1, sdp: 'v=0\r\n' + 'a=x\r\n'.repeat(900) }), false, 'a frame over 4096 bytes would cost the player their game connection');
});
test('video steps down after two bad verdicts and is slow to come back', () => {
  const t = new Throttle(); assert.equal(t.feed(false), false); assert.equal(t.feed(true), false); assert.equal(t.feed(false), false); assert.equal(t.feed(false), true); assert.equal(t.level, 1); t.feed(false); t.feed(false); assert.equal(t.level, 2);
  let n = 0; while (t.level === 2) { t.feed(true); n++; } assert.ok(n >= 8, String(n)); assert.equal(t.feed(undefined), false);
});
test('SDP is cut to opus and VP8', () => {
  const s = slimSdp(['v=0', 'o=- 1 2 IN IP4 0.0.0.0', 's=-', 't=0 0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111 63 9', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=rtpmap:63 red/48000/2', 'a=fmtp:63 111/111', 'a=rtpmap:9 G722/8000', 'a=candidate:1 1 udp 1 10.0.0.1 5 typ host', 'm=video 9 UDP/TLS/RTP/SAVPF 96 97 98 99', 'a=rtpmap:96 VP8/90000', 'a=rtcp-fb:96 nack pli', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', 'a=rtpmap:98 VP9/90000', 'a=rtpmap:99 rtx/90000', 'a=fmtp:99 apt=98', ''].join('\r\n'));
  assert.ok(s.includes('m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n') && s.includes('m=video 9 UDP/TLS/RTP/SAVPF 96 97\r\n') && s.includes('useinbandfec=1;usedtx=1') && s.endsWith('\r\n')); assert.ok(!/VP9|G722|red\/|apt=98|candidate/.test(s));
});
