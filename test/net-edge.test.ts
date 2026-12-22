// The public edge, over real sockets: files, headers, limits, and a lot of rubbish thrown at it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import zlib from 'node:zlib'; import net from 'node:net';
import WebSocket from 'ws';
import { startServer } from '../server/app.ts'; import { readConfig } from '../server/config.ts'; import { prefix64 } from '../server/gateway.ts'; import { defaultLook } from '../shared/content/cosmetics.ts'; import { PROTOCOL } from '../shared/net/protocol.ts'; import { rng } from './net-harness.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crab-')), pub = path.join(dir, 'public'); fs.mkdirSync(path.join(pub, 'chunks'), { recursive: true });
fs.writeFileSync(path.join(dir, 'secret.txt'), 'secret'); fs.writeFileSync(path.join(pub, 'index.html'), '<!doctype html>' + '<p>crab</p>'.repeat(200)); fs.writeFileSync(path.join(pub, 'game.js'), 'let a=1;'.repeat(500)); fs.writeFileSync(path.join(pub, 'chunks/x-ABCD2345.js'), 'export{};'); fs.writeFileSync(path.join(pub, '.hidden'), 'no'); fs.symlinkSync(path.join(dir, 'secret.txt'), path.join(pub, 'link.txt'));
const serve = async (env: Record<string, string> = {}) => { const logs: string[] = [], app = await startServer(readConfig({ PORT: '0', PUBLIC_DIR: pub, ...env } as any), m => logs.push(m)); await app.packed; return { app, logs, port: app.port }; };
const get = (port: number, url: string, headers: Record<string, string> = {}, method = 'GET') => new Promise<{ code: number; h: http.IncomingHttpHeaders; body: Buffer }>((ok, no) => { const q = http.request({ host: '127.0.0.1', port, path: url, headers, method }, r => { const b: Buffer[] = []; r.on('data', d => b.push(d)); r.on('end', () => ok({ code: r.statusCode!, h: r.headers, body: Buffer.concat(b) })); }); q.on('error', no); q.end(); });
const dial = (port: number, headers: Record<string, string> = {}, url = '/ws') => new Promise<WebSocket | number>(ok => { const s = new WebSocket(`ws://127.0.0.1:${port}${url}`, { headers }); s.on('open', () => ok(s)); s.on('unexpected-response', (_q, r) => { ok(r.statusCode!); s.terminate(); }); s.on('error', () => {}); });
const closed = (s: WebSocket, ms = 5000) => new Promise<number>(ok => { const t = setTimeout(() => ok(0), ms); s.on('close', c => { clearTimeout(t); ok(c); }); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const me = { name: 'Bot', characterId: 'mele', look: defaultLook(), superId: 'comet', celebration: 'bow' }, quick = JSON.stringify({ t: 'quick', v: PROTOCOL, me });

test('files: types, compression, caching, headers, and no way out of the folder', async () => {
  const { app, port } = await serve(); try {
    const a = await get(port, '/?room=CDFG', { 'accept-encoding': 'gzip, br' }); assert.equal(a.code, 200); assert.equal(a.h['content-encoding'], 'br'); assert.match(a.h['content-type']!, /text\/html/); assert.match(zlib.brotliDecompressSync(a.body).toString(), /^<!doctype/); assert.equal(a.h['cache-control'], 'no-cache');
    for (const k of ['content-security-policy', 'x-content-type-options', 'referrer-policy']) assert.ok(a.h[k], k); assert.match(a.h['permissions-policy'] as string, /camera=\(self\), microphone=\(self\)/); assert.ok(!/unsafe-inline'?;? *script|https?:/.test(a.h['content-security-policy'] as string));
    assert.equal((await get(port, '/', { 'accept-encoding': 'br', 'if-none-match': a.h.etag! })).code, 304); const z = await get(port, '/game.js', { 'accept-encoding': 'gzip' }); assert.equal(z.h['content-encoding'], 'gzip'); assert.equal(zlib.gunzipSync(z.body).length, 4000); assert.equal((await get(port, '/game.js')).body.length, 4000);
    assert.match((await get(port, '/chunks/x-ABCD2345.js')).h['cache-control']!, /immutable/); const r = await get(port, '/game.js', { range: 'bytes=0-9' }); assert.deepEqual([r.code, r.body.length, r.h['content-range']], [206, 10, 'bytes 0-9/4000']); assert.equal((await get(port, '/game.js', { range: 'bytes=9999-' })).code, 416);
    for (const u of ['/../secret.txt', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/chunks/../../secret.txt', '//etc/passwd', '/.hidden', '/link.txt', '/chunks', '/__proto__', '/constructor', '/%00']) assert.equal((await get(port, u)).code, 404, u); assert.equal((await get(port, '/%zz')).code, 400);
    assert.equal((await get(port, '/', {}, 'POST')).code, 405); assert.equal((await get(port, '/', {}, 'HEAD')).body.length, 0); const h = JSON.parse((await get(port, '/healthz')).body.toString()); assert.deepEqual(h, { ok: true, rooms: 0, players: 0 });
  } finally { await app.close(); }
});
test('the door: origin, path, caps per address, trusted header off by default', async () => {
  const { app, port } = await serve({ MAX_PER_ADDRESS: '3' }); try {
    assert.equal(await dial(port, { origin: 'https://evil.example' }), 403); assert.equal(await dial(port, {}, '/other'), 404); assert.equal(await dial(port, { origin: 'null' }), 403);
    const ok = [await dial(port, { origin: `http://127.0.0.1:${port}` }), await dial(port, { 'x-forwarded-for': '1.1.1.1' }), await dial(port, { 'x-forwarded-for': '2.2.2.2' })] as WebSocket[]; assert.ok(ok.every(s => typeof s === 'object'));
    assert.equal(await dial(port, { 'x-forwarded-for': '3.3.3.3' }), 429, 'a header nobody asked for changes nothing'); ok[0].close(); await closed(ok[0]); await wait(50); const again = await dial(port); assert.equal(typeof again, 'object'); for (const s of [...ok, again as WebSocket]) s.terminate();
  } finally { await app.close(); }
  const b = await serve({ MAX_PER_ADDRESS: '1', TRUST_PROXY_HEADER: 'X-Forwarded-For', ORIGINS: 'https://game.example' }); try {
    const h = (ip: string) => ({ 'x-forwarded-for': ip, origin: 'https://game.example' }), s = [await dial(b.port, h('9.9.9.9, 1.1.1.1')), await dial(b.port, h('9.9.9.9, 1.1.1.2'))]; assert.ok(s.every(x => typeof x === 'object')); assert.equal(await dial(b.port, h('8.8.8.8, 1.1.1.1')), 429, 'the client cannot choose its own address'); assert.equal(await dial(b.port), 403); s.forEach(x => (x as WebSocket).terminate());
  } finally { await b.app.close(); }
  const v = await serve({ MAX_PER_ADDRESS: '1', TRUST_PROXY_HEADER: 'x-forwarded-for' }); try { // a /48 is one customer with 65,536 'homes'
    const s = []; for (let i = 0; i < 9; i++) s.push(await dial(v.port, { 'x-forwarded-for': `2001:db8:7:${i + 1}::1` })); assert.deepEqual(s.map(x => typeof x === 'object'), [...Array(8).fill(true), false]); assert.equal(s[8], 429); assert.equal(typeof await dial(v.port, { 'x-forwarded-for': '2001:db8:8:1::1' }), 'object'); s.forEach(x => typeof x === 'object' && x.terminate());
  } finally { await v.app.close(); }
  assert.equal(prefix64('2001:db8:1:2:3:4:5:6'), prefix64('2001:db8:1:2::9')); assert.notEqual(prefix64('2001:db8:1:2::1'), prefix64('2001:db8:1:3::1')); assert.equal(prefix64('::1'), '0:0:0:0');
});
test('fuzz: random, truncated and mutated frames never hurt the server or the match', async () => {
  const { app, logs, port } = await serve({ MAX_PER_ADDRESS: '1000' }), r = rng(99), pick = <T>(a: T[]) => a[Math.floor(r() * a.length)]; try {
    const good = await dial(port) as WebSocket; let snaps = 0; good.on('message', (_d, bin) => { if (bin) snaps++; }); good.send(JSON.stringify({ t: 'create', v: PROTOCOL, me, options: { mode: 'timed', seconds: 900, target: 0, open: true } })); await wait(100); good.send('{"t":"start"}'); await wait(3400); assert.ok(snaps > 5);
    const texts = [quick, '{"t":"start"}', '{"t":"seat","seat":4}', '{"t":"ready","on":true}', '{"t":"leave"}', '{"t":"options","options":{"mode":"golden"}}', '{"t":"rematch"}', '{"t":"lobby"}', `{"t":"resume","v":${PROTOCOL},"token":"${'A'.repeat(22)}","ev":0}`];
    const junk = () => { const k = r(); if (k < .35) return Buffer.from(Array.from({ length: Math.floor(r() * 60) }, () => r() * 256)); if (k < .6) { const b = Buffer.alloc(6 + Math.floor(r() * 80)); for (let i = 0; i < b.length; i++) b[i] = r() * 256; b[0] = 1; b.writeUInt32LE(r() < .5 ? 300 + Math.floor(r() * 200) : 0xffffffff, 1); return b; } const t = pick(texts); if (k < .8) return t; if (k < .9) return t.slice(0, r() * t.length); const c = [...t]; for (let i = 0; i < 4; i++) c[Math.floor(r() * c.length)] = pick(['"', '{', '}', '\\', '\u0000', '9', 'e', '\ud800', '[']); return c.join(''); };
    let sent = 0; for (let round = 0; round < 12; round++) { const s = (await Promise.all(Array.from({ length: 12 }, () => dial(port)))).filter(x => typeof x === 'object') as WebSocket[]; for (let i = 0; i < 60; i++) for (const x of s) if (x.readyState === 1) { x.send(junk()); sent++; } await wait(60); s.forEach(x => x.terminate()); }
    assert.ok(sent > 5000, String(sent)); const before = snaps; await wait(500); assert.ok(snaps > before + 10, 'the match never stopped'); assert.equal(good.readyState, 1); assert.deepEqual(logs, []); good.terminate();
    // raw rubbish on the HTTP and WebSocket layers
    for (const raw of ['\x00\xff\x13garbage\r\n\r\n', 'GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n', 'GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: bad\r\n\r\n']) await new Promise<void>(ok => { const c = net.connect(port, '127.0.0.1', () => c.write(raw, 'latin1')); c.on('data', () => {}); c.on('close', () => ok()); c.on('error', () => ok()); setTimeout(() => c.destroy(), 300); });
    const p = await dial(port) as WebSocket; (p as any)._socket.write(Buffer.from([0xff, 0xff, 1, 2, 3, 4, 5])); assert.notEqual(await closed(p), 0); assert.equal((await get(port, '/healthz')).code, 200); assert.deepEqual(logs, []);
  } finally { await app.close(); }
});
test('abuse: too fast, too big, or silent, and the socket is closed', async () => {
  const { app, port } = await serve(); try {
    const a = await dial(port) as WebSocket, ca = closed(a); for (let i = 0; i < 5000 && a.readyState === 1; i++) a.send(Buffer.from([1, 0, 0, 0, 0, 1])); assert.equal(await ca, 4003, 'frames');
    const b = await dial(port) as WebSocket, cb = closed(b); for (let i = 0; i < 100; i++) b.send('{"t":"ready","on":true}'); assert.equal(await cb, 4003, 'control'); const c = await dial(port) as WebSocket, cc = closed(c); c.send(Buffer.alloc(5000)); assert.equal(await cc, 1009, 'size');
    const d = await dial(port) as WebSocket, cd = closed(d); for (let i = 0; i < 60; i++) d.send(Buffer.alloc(4000)); assert.equal(await cd, 4003, 'bytes'); const e = await dial(port) as WebSocket; assert.equal(await closed(e, 14_000), 4002, 'said nothing');
    const f = await dial(port) as WebSocket; let found = 0, tries = 0; f.on('message', () => { found++; }); for (; tries < 35; tries++) f.send(JSON.stringify({ t: 'join', v: PROTOCOL, me, code: 'CDFG' })); await wait(300); assert.equal(found, 35); f.terminate();
  } finally { await app.close(); }
});
test('ping and pong frames are metered like everything else', async () => {
  const { app, port } = await serve(); try {
    const kind = async (name: string, spam: (s: WebSocket) => void) => { const s = await dial(port) as WebSocket, c = closed(s); let n = 0; for (; n < 20_000 && s.readyState === 1; n++) { spam(s); if (n % 200 === 0) await wait(1); } assert.equal(await c, 4003, name); };
    await kind('pings', s => s.ping()); await kind('full pings', s => s.ping(Buffer.alloc(125))); await kind('pongs', s => s.pong());
    const s = await dial(port) as WebSocket; let back = 0; s.on('pong', () => { back++; }); for (let i = 0; i < 10; i++) { s.ping('x'); await wait(50); } assert.equal(back, 10, 'a polite one is answered'); assert.equal(s.readyState, 1); s.terminate();
    const f = await dial(port) as WebSocket, cf = closed(f); (f as any)._socket.write(Buffer.concat([Buffer.from([0x02, 0x80, 0, 0, 0, 0]), ...Array.from({ length: 2000 }, () => Buffer.from([0x00, 0x80, 0, 0, 0, 0]))])); assert.notEqual(await cf, 0, 'a message in endless empty pieces');
  } finally { await app.close(); }
});
test('slow loris: a request that never finishes is cut off, the game carries on', async () => {
  const { app, port } = await serve(); try {
    const t0 = Date.now(), c = net.connect(port, '127.0.0.1', () => c.write('GET / HTTP/1.1\r\nHost: x\r\n')), drip = setInterval(() => c.write('X-a: b\r\n'), 500); c.on('error', () => {}); c.on('data', () => {}); await new Promise<void>(ok => c.on('close', () => ok())); clearInterval(drip); assert.ok(Date.now() - t0 < 25_000, `${Date.now() - t0} ms`);
    const s = await dial(port); assert.equal(typeof s, 'object'); (s as WebSocket).terminate();
  } finally { await app.close(); }
});
test('facecam through the front door: a seat is needed, both must say yes, and floods cost nobody their match', async () => {
  const { app, port } = await serve(); try {
    const got: any[][] = [[], [], []], s = [await dial(port), await dial(port), await dial(port)] as WebSocket[]; s.forEach((x, i) => x.on('message', (d, bin) => { if (!bin) got[i].push(JSON.parse(d.toString())); })); const last = (i: number, t: string) => got[i].filter(m => m.t === t).at(-1), rtc = (i: number) => got[i].filter(m => m.t === 'rtc');
    s[0].send(JSON.stringify({ t: 'create', v: PROTOCOL, me, options: {} })); await wait(150); s[1].send(JSON.stringify({ t: 'join', v: PROTOCOL, me, code: last(0, 'room').code })); s[2].send(JSON.stringify({ t: 'create', v: PROTOCOL, me, options: {} })); await wait(200); const a = last(0, 'joined').id, b = last(1, 'joined').id;
    const yes = (to: number) => JSON.stringify({ t: 'rtc', k: 'state', cam: true, mic: true, ok: [to] }), offer = (to: number) => JSON.stringify({ t: 'rtc', k: 'offer', to, n: 1, sdp: 'v=0\r\ns=-\r\n' }); s[0].send(yes(b)); s[0].send(offer(b)); s[2].send(yes(a)); s[2].send(offer(a)); await wait(150);
    assert.deepEqual(rtc(1).map(m => [m.k, m.ok, m.cam]), [['state', true, false]], 'one yes gives away nothing but itself'); assert.equal(rtc(0).length, 0, 'the next room cannot reach in'); s[1].send(yes(a)); await wait(100); s[0].send(offer(b)); await wait(100); assert.equal(rtc(1).at(-1).k, 'offer');
    s[0].send('{"t":"leave"}'); await wait(150); assert.equal(rtc(1).at(-1).ok, false, 'leaving takes the yes along'); s[0].send(offer(b)); await wait(100); assert.equal(rtc(1).at(-1).k, 'state'); assert.ok(s.every(x => x.readyState === 1)); s.forEach(x => x.terminate());
  } finally { await app.close(); }
});
test('a client that stops reading loses snapshots, not the server its memory', async () => {
  const { app, port } = await serve(); try {
    const s = await dial(port) as WebSocket; s.send(JSON.stringify({ t: 'create', v: PROTOCOL, me, options: { mode: 'timed', seconds: 900, target: 0 } })); await wait(100); s.send('{"t":"start"}'); await wait(3500); const room = [...app.rooms.all()][0], m = room.match!; (s as any)._socket.pause();
    const conn = room.members[0].peer!; const t0 = Date.now(); while (!m.skipped && Date.now() - t0 < 5) await wait(1); // the kernel buffers more than a match produces in a test, so push some extra through
    const pad = 'x'.repeat(100_000); let pushed = 0; while (!m.skipped && pushed < 300) { if (conn.buffered < 200_000) conn.send(pad); pushed++; await wait(20); } assert.ok(m.skipped > 0, 'snapshots are skipped'); const b = conn.buffered; await wait(500); assert.ok(conn.buffered <= b + 2000, 'and the backlog stops growing'); s.terminate();
  } finally { await app.close(); }
});
