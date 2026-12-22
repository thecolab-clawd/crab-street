// The public edge: WebSocket connections and every limit on them. Assumes the other end is hostile.
// Client addresses are only ever held as a keyed hash that dies with the process; they are never logged or sent anywhere.
import { createHmac, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http'; import type { Duplex } from 'node:stream';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { CLOSE, C_INPUT, C_PING, S_PONG, decodeInputs, type ServerMsg } from '../shared/net/protocol.ts';
import { Reader, Writer } from '../shared/net/bytes.ts';
import type { ServerConfig } from './config.ts';
import type { Peer } from './room.ts';
import type { Rooms, Seat } from './rooms.ts';
import { readMessage } from './validate.ts';
import { handleSignal } from './signal.ts'; import { isSignal } from '../shared/net/signal.ts';

const MAX_FRAME = 4096;               // the largest honest message (a full look) is about 1 KB
const HELLO_MS = 10_000, IDLE_OUT = 5 * 60_000; // time to say something; time allowed outside any room
const BEAT = 2000, DEAD_AFTER = 12_000;
const FLOOD = 1_000_000;              // unsent bytes at which a socket is beyond saving
const LINGER = 1000;                  // an abuser gets this long to read why, then the line is cut: a closing socket still costs us whatever it sends
const MAX_PIECES = 32;                // browsers send messages this small whole

/** Token bucket: `rate` a second, up to `burst` saved up. */
export class Bucket {
  private level: number; private at: number;
  constructor(private rate: number, private burst: number, now: number) { this.level = burst; this.at = now; }
  take(n: number, now: number) { this.level = Math.min(this.burst, this.level + (now - this.at) / 1000 * this.rate); this.at = now; if (this.level < n) return false; this.level -= n; return true; }
  full(now: number) { this.take(0, now); return this.level >= this.burst; }
  give(n: number) { this.level = Math.min(this.burst, this.level + n); }
}
/** Everyone behind one address. `wide`: the /48 around an IPv6 one, because whoever has a /48 has 65,536 addresses that all look like different homes. */
interface Origin { key: string; conns: number; tries: Bucket; wide: Origin | null; }
const WIDE = 8;                       // how many homes' worth of allowance a /48 shares
const JOIN_COST = .5, RESUME_COST = .25; // coming and going disturbs everyone in the room, so it is cheap but not free

class Conn implements Peer {
  seat: Seat | null = null; ping = -1; pongAt: number; outAt: number; spoke = false; private beatAt = 0;
  // Bursts are generous: after a stalled connection recovers, seconds of input land at once and that is not abuse.
  private frames: Bucket; private bytes: Bucket; private control: Bucket; private beats: Bucket; private asked = false;
  constructor(readonly ws: WebSocket, readonly from: Origin, now: number) {
    this.pongAt = this.outAt = now; this.frames = new Bucket(150, 900, now); this.bytes = new Bucket(24_000, 160_000, now); this.control = new Bucket(8, 40, now); this.beats = new Bucket(5, 40, now);
  }
  get buffered() { return this.ws.bufferedAmount; }
  send(d: Uint8Array | string) {
    if (this.ws.readyState !== 1) return; if (this.ws.bufferedAmount > FLOOD) return void this.ws.terminate();
    this.ws.send(d, () => {});
  }
  close(code: number, reason: string) { this.ws.close(code, reason); }
  allowed(size: number, text: boolean, now: number) { return this.frames.take(1, now) && this.bytes.take(size, now) && (!text || this.control.take(1, now)); }
  /** Ping and pong frames. An honest client sends one pong for each of our pings and at most a few pings of its own. */
  allowedBeat(size: number, now: number) { return this.beats.take(1, now) && this.allowed(size, false, now); }
  /** Too much, too often. */
  abuse() { if (this.ws.readyState !== 1) return; this.close(CLOSE.ABUSE, 'rate'); setTimeout(() => this.ws.terminate(), LINGER).unref(); }
  beat(now: number) { this.beatAt = now; this.asked = true; if (this.ws.readyState === 1) this.ws.ping(); }
  pong(now: number) { if (!this.asked) return; this.asked = false; this.pongAt = now; const rtt = Math.min(999, now - this.beatAt); this.ping = Math.round(this.ping < 0 ? rtt : this.ping * .6 + rtt * .4); }
}

export class Gateway {
  private wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: false, clientTracking: false, autoPong: false, maxFragments: MAX_PIECES });
  private conns = new Set<Conn>(); private origins = new Map<string, Origin>(); private salt = randomBytes(32); private w = new Writer();
  private timer: NodeJS.Timeout; private warned = false;
  constructor(private rooms: Rooms, private cfg: ServerConfig, private now: () => number, private log: (m: string) => void = () => {}) { this.timer = setInterval(() => this.sweep(), BEAT); this.timer.unref(); }
  get size() { return this.conns.size; }
  get tracked() { return this.origins.size; }

  private from(req: IncomingMessage): Origin {
    let a = req.socket.remoteAddress ?? '';
    if (this.cfg.proxyHeader) { // the last entry is the one our own proxy appended; anything before it is the client's word
      const h = req.headers[this.cfg.proxyHeader], last = (Array.isArray(h) ? h[h.length - 1] : h)?.split(',').pop()?.trim(); if (last && last.length < 64) a = last;
    }
    else if (!this.warned && req.headers['x-forwarded-for']) { this.warned = true; this.log('requests carry X-Forwarded-For but TRUST_PROXY_HEADER is not set: if this is your proxy, everyone is sharing one address and its limits (see docs/hosting.md)'); }
    a = a.replace(/^::ffff:/i, ''); if (!a.includes(':')) return this.origin(this.hash(a));
    const home = prefix64(a); return this.origin(this.hash(home), this.origin(this.hash(home.split(':').slice(0, 3).join(':') + '/48'), null, WIDE)); // one home usually owns a whole /64
  }
  private hash(a: string) { return createHmac('sha256', this.salt).update(a).digest('base64url').slice(0, 16); }
  private originOk(req: IncomingMessage): boolean {
    const o = req.headers.origin?.toLowerCase(), want = this.cfg.origins; if (want === 'any') return true;
    if (want !== 'same') return !!o && want.includes(o);
    if (!o) return true; // not a browser, so there is no page to have been tricked
    try { return new URL(o).host === (req.headers.host ?? '').toLowerCase().replace(/:(80|443)$/, ''); } catch { return false; }
  }
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    socket.on('error', () => {});
    const no = (s: string) => { socket.end(`HTTP/1.1 ${s}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
    if ((req.url ?? '').split('?', 1)[0] !== '/ws') return no('404 Not Found');
    if (!this.originOk(req)) return no('403 Forbidden');
    if (this.conns.size >= this.cfg.maxConns) return no('503 Service Unavailable');
    const from = this.from(req), wide = from.wide; if (from.conns >= this.cfg.maxPerAddress || (wide && wide.conns >= this.cfg.maxPerAddress * WIDE)) return no('429 Too Many Requests');
    from.conns++; if (wide) wide.conns++; socket.once('close', () => { from.conns--; if (wide) wide.conns--; }); // on the raw socket, so a handshake that never finishes is counted too
    this.wss.handleUpgrade(req, socket, head, ws => this.open(ws, from));
  }
  private get burst() { return Math.max(20, this.cfg.maxPerAddress); }
  private origin(key: string, wide: Origin | null = null, n = 1): Origin {
    let o = this.origins.get(key); if (!o) this.origins.set(key, o = { key, conns: 0, tries: new Bucket(.5 * n, this.burst * n, this.now()), wide }); return o; // room codes cannot be guessed at speed
  }
  /** One address may not fill the server with rooms, not even by making them and hanging up. */
  private get roomsEach() { return Math.max(Math.ceil(this.cfg.maxRooms / 10), this.cfg.maxPerAddress >> 2); }
  /** Takes over an accepted socket. Public so tests can hand in simulated ones. */
  open(ws: WebSocket, from: Origin = this.origin('test')) {
    const c = new Conn(ws, from, this.now()); this.conns.add(c); c.beat(this.now());
    ws.on('error', () => {}); // ws closes the socket itself after a protocol error
    ws.on('pong', (d?: Buffer) => { if (ws.readyState !== 1) return; const now = this.now(); if (c.allowedBeat(d?.length ?? 0, now)) c.pong(now); else c.abuse(); });
    ws.on('ping', (d: Buffer) => { if (ws.readyState !== 1) return; if (!c.allowedBeat(d.length, this.now())) c.abuse(); else if (c.buffered < FLOOD) ws.pong(d, false, () => {}); });
    ws.on('close', () => { this.conns.delete(c); if (c.seat) { c.seat.room.drop(c.seat.member, c); c.seat = null; } });
    ws.on('message', (d: RawData, bin: boolean) => {
      const b = d as Buffer, now = this.now(); if (ws.readyState !== 1) return;
      if (!c.allowed(b.length, !bin, now)) return c.abuse();
      try { if (bin) this.binary(c, b, now); else this.text(c, b.toString('utf8'), now); }
      catch { c.close(1011, 'error'); } // should be unreachable; if not, it costs one connection and not the server
    });
  }
  private binary(c: Conn, b: Uint8Array, now: number) {
    if (b[0] === C_INPUT) { const p = decodeInputs(b), s = c.seat; if (p && s?.room.match && s.member.peer === c) s.room.match.input(s.member.seat, p.newest, p.list); }
    else if (b[0] === C_PING && b.length === 9) { const w = this.w.reset(); w.u8(S_PONG); w.f64(new Reader(b.subarray(1)).f64()); w.f64(c.seat?.room.match?.clock(now) ?? -1); c.send(w.done()); }
  }
  private text(c: Conn, s: string, now: number) {
    if (isSignal(s)) { const q = c.seat; if (q && q.member.peer === c) handleSignal(q.room.members, q.member, s, now); return; } // facecam: consent and limits live there
    const m = readMessage(s); if (!m) return; const fail = (error: (ServerMsg & { t: 'error' })['error']) => c.send(JSON.stringify({ t: 'error', error } satisfies ServerMsg));
    if (m === 'version') { fail('version'); return c.close(CLOSE.VERSION, 'version'); }
    c.spoke = true;
    if (c.seat && c.seat.member.peer !== c) c.seat = null; // left or was replaced since
    if (m.t !== 'create' && m.t !== 'join' && m.t !== 'quick' && m.t !== 'resume') {
      if (c.seat) { c.seat.room.handle(c.seat.member, m); if (m.t === 'leave') { c.seat = null; c.outAt = now; } } return;
    }
    if (c.seat) { c.seat.room.leave(c.seat.member); c.seat = null; c.outAt = now; }
    const { from } = c; if (!from.tries.take(1, now) || (from.wide && !from.wide.tries.take(1, now))) return fail(m.t === 'resume' ? 'lost' : m.t === 'join' ? 'not-found' : 'busy');
    const back = (cost: number) => { from.tries.give(1 - cost); from.wide?.tries.give(1 - cost); }; // wrong guesses and new rooms cost the full price
    if (m.t === 'resume') { c.seat = this.rooms.resume(m.token, c, m.ev); if (c.seat) back(RESUME_COST); else fail('lost'); return; }
    const fresh = () => { let n = 0; for (const r of this.rooms.all()) if (r.owner === from.key) n++; return n < this.roomsEach ? from.key : null; };
    const r = m.t === 'join' ? this.rooms.join(m.code, m.me, c) : m.t === 'quick' ? this.rooms.quick(m.me, c, m.format, fresh) : this.rooms.create(m.me, m.options, c, fresh);
    if (!r) return fail('busy'); if (typeof r === 'string') return fail(r); c.seat = r; if (m.t !== 'create') back(JOIN_COST);
  }
  sweep() {
    const now = this.now();
    for (const c of this.conns) {
      if (now - c.pongAt > DEAD_AFTER) { c.ws.terminate(); continue; }
      if (!c.seat || c.seat.member.peer !== c) { if (c.seat) { c.seat = null; c.outAt = now; } if (now - c.outAt > (c.spoke ? IDLE_OUT : HELLO_MS)) { c.close(CLOSE.IDLE, 'idle'); continue; } }
      if (now - c.pongAt < BEAT * 2.5) c.beat(now); // one ping in flight at a time, so the round trip is the real one
    }
    for (const [k, o] of this.origins) if (!o.conns && o.tries.full(now)) this.origins.delete(k); // forgotten once its allowance has refilled
  }
  close() { clearInterval(this.timer); for (const c of this.conns) c.close(1001, 'restart'); this.wss.close(); }
}
/** First four groups of an IPv6 address, '::' expanded. */
export function prefix64(a: string): string {
  const [l, r = ''] = a.split('%')[0].split('::'), left = l ? l.split(':') : [], right = r ? r.split(':') : [];
  const all = a.includes('::') ? [...left, ...new Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return all.slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16)).join(':');
}
