// Facecam relay. Passes connection offers between two people in the same room once BOTH have said yes to each other; until then the only
// thing it will tell anybody is "this person would like to". No media comes through here, nothing is stored or logged, and it never closes a
// socket: whatever is wrong, too big or too often is dropped, so facecam trouble cannot cost anyone their match.
//
// GLUE, for the owner of server/ (a room Member already has the shape of SignalMember):
//   gateway.ts   import { handleSignal } from './signal.ts'; import { isSignal } from '../shared/net/signal.ts';
//                first line of Gateway.text(c, s, now):
//                  if (isSignal(s)) { const q = c.seat; if (q && q.member.peer === c) handleSignal(q.room.members, q.member, s, now); return; }
//   room.ts      import { leaveSignal } from './signal.ts';
//                in drop(), after `m.peer = null`:                          leaveSignal(this.members, m);
//                in leave(), after `this.seats[m.seat] = null; m.peer = null`: leaveSignal(this.members, m);
//   static.ts    in SECURITY: 'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()'
//                Nothing else: CSP does not govern WebRTC or MediaStreams, and the client adds no <style> elements.
// Joining and resuming need no call: state belongs to one connection, and a member seen on a new one starts again with no consent given.
// Environment (docs/facecam.md): RTC_STUN, RTC_TURN, RTC_TURN_SECRET or RTC_TURN_USER + RTC_TURN_PASS, RTC_RELAY_ONLY.
import { createHmac, randomBytes } from 'node:crypto';
import { readServers, readSignal, type IceServer, type IceSetup, type SignalIn } from '../shared/net/signal.ts';

export interface SignalPeer { send(d: string): void; readonly buffered: number; }
export interface SignalMember { readonly id: number; readonly peer: SignalPeer | null; }

const DATA_RATE = 5, DATA_BURST = 50;             // offers, answers and candidate batches a second: five new connections at once fit in the burst
const BYTE_RATE = 8_000, BYTE_BURST = 80_000;
const STATE_RATE = 3, STATE_BURST = 20;
const CLOGGED = 64_000;                           // unsent bytes at which game traffic gets what is left of a bad line
const TURN_TTL = 6 * 3600;                        // seconds a generated TURN password lasts

class Bucket {
  private level: number; constructor(private rate: number, private burst: number, private at: number) { this.level = burst; }
  take(n: number, now: number) { this.level = Math.min(this.burst, this.level + Math.max(0, now - this.at) / 1000 * this.rate); this.at = now; if (this.level < n) return false; this.level -= n; return true; }
}
class Side {
  ok = new Set<number>(); cam = false; mic = false; setup = false;
  told = new Map<number, string>();               // what this person last heard about each other one, so repeats cost nothing
  data: Bucket; bytes: Bucket; states: Bucket;
  constructor(readonly peer: SignalPeer, now: number) { this.data = new Bucket(DATA_RATE, DATA_BURST, now); this.bytes = new Bucket(BYTE_RATE, BYTE_BURST, now); this.states = new Bucket(STATE_RATE, STATE_BURST, now); }
}
const sides = new WeakMap<SignalMember, Side>();
let ice = readIceEnv(process.env);
/** Tests and unusual hosts only; normally the environment decides. */
export function configureSignal(env: Record<string, string | undefined>) { ice = readIceEnv(env); }

/** The member's state, provided it belongs to the connection they are on now. */
const live = (m: SignalMember) => { const s = sides.get(m); return s && s.peer === m.peer ? s : undefined; };
const send = (m: SignalMember, x: SignalIn, must = false) => { if (m.peer && (must || m.peer.buffered < CLOGGED)) { m.peer.send(JSON.stringify(x)); return true; } return false; };
const mutual = (a: SignalMember, b: SignalMember) => !!live(a)?.ok.has(b.id) && !!live(b)?.ok.has(a.id);

function tell(to: SignalMember, about: SignalMember, now: number) {
  if (!to.peer) return; let s = live(to); if (!s) sides.set(to, s = new Side(to.peer, now));
  const a = live(about), ok = !!a?.ok.has(to.id), both = ok && s.ok.has(about.id), x = { t: 'rtc', k: 'state', from: about.id, ok, cam: both && a!.cam, mic: both && a!.mic } as const;
  const key = `${+ok}${+x.cam}${+x.mic}`; if ((s.told.get(about.id) ?? '000') === key) return;
  if (both && !s.setup) s.setup = send(to, iceSetup());
  if (send(to, x, !ok)) s.told.set(about.id, key);
}
/** Call for every rtc message. `members` is everyone in the sender's room; anyone else is unreachable. Never throws on bad input. */
export function handleSignal(members: readonly SignalMember[], from: SignalMember, raw: string, now = performance.now()): void {
  if (!from.peer || !members.includes(from)) return; let s = live(from); if (!s) sides.set(from, s = new Side(from.peer, now));
  if (!s.bytes.take(raw.length, now)) return;
  const m = readSignal(raw); if (!m) return;
  if (m.k === 'state') {
    // Over the limit a state can still take permission away, never give it: "off" must always work.
    const free = s.states.take(1, now), had = s.ok; s.ok = new Set(free ? m.ok : m.ok.filter(i => had.has(i))); s.ok.delete(from.id);
    s.cam = m.cam && (free || s.cam); s.mic = m.mic && (free || s.mic);
    const here = new Set(members.map(o => o.id)); for (const i of s.told.keys()) if (!here.has(i)) s.told.delete(i);
    for (const o of members) if (o !== from) { tell(o, from, now); tell(from, o, now); }
    return;
  }
  const to = members.find(o => o.id === m.to); if (!to || to === from || !mutual(from, to) || !s.data.take(1, now)) return;
  send(to, m.k === 'ice' ? { t: 'rtc', k: 'ice', from: from.id, n: m.n, c: m.c } : { t: 'rtc', k: m.k, from: from.id, n: m.n, sdp: m.sdp });
}
/** Connection lost or room left. `members` is whoever remains (including the one going is fine). */
export function leaveSignal(members: readonly SignalMember[], gone: SignalMember, now = performance.now()): void {
  sides.delete(gone); for (const o of members) if (o !== gone && live(o)) tell(o, gone, now); // their yes to this person stands, in case it was only a dropped connection
}

/* ------------------------------------------------ STUN and TURN */
interface IceEnv { fixed: IceServer[]; turn: string[]; secret: string; relay: boolean; }
function list(v: string | undefined) { return (v ?? '').split(',').map(s => s.trim()).filter(Boolean); }
export function readIceEnv(env: Record<string, string | undefined>): IceEnv {
  const stun = list(env.RTC_STUN), turn = list(env.RTC_TURN), secret = env.RTC_TURN_SECRET ?? '', username = env.RTC_TURN_USER ?? '', credential = env.RTC_TURN_PASS ?? '';
  const fixed = readServers([{ urls: stun }, ...(secret ? [] : [{ urls: turn, username, credential }])]);
  return { fixed, turn: secret ? turn : [], secret, relay: /^(1|true|yes|on)$/i.test(env.RTC_RELAY_ONLY ?? '') };
}
/** With a shared secret every person gets their own password that expires (coturn's use-auth-secret), so nothing worth stealing is sent out. */
export function iceSetup(at = Date.now()): IceSetup {
  const servers = [...ice.fixed];
  if (ice.turn.length) { const username = `${Math.floor(at / 1000) + TURN_TTL}:${randomBytes(6).toString('hex')}`; servers.push(...readServers([{ urls: ice.turn, username, credential: createHmac('sha1', ice.secret).update(username).digest('base64') }])); }
  return { t: 'rtc', k: 'setup', servers, relay: ice.relay };
}
