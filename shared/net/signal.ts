// Facecam signalling: the only things two browsers may say to each other through the game server, and only after both said yes.
// JSON text on the game socket, always starting {"t":"rtc". Readers copy known fields into fresh objects and return null for anything else.

/** Longest message in characters. The gateway closes sockets that send a frame over 4096 bytes, so clients must check before sending. */
export const SIGNAL_MAX = 3800;
export const SDP_MAX = 3500;
export const ICE_BATCH = 6;             // candidates in one message
export const PEERS_MAX = 5;             // everyone else in a full room
const CAND_MAX = 300, URL_MAX = 200, SERVERS_MAX = 6;

/** c = candidate line, m = index of the media section it belongs to */
export interface Candidate { c: string; m: number; }
/** n names one attempt at a connection, chosen by the caller. Anything carrying an old n is stale and ignored. */
type Body = { k: 'offer' | 'answer'; n: number; sdp: string } | { k: 'ice'; n: number; c: Candidate[] };
export type Relayed = Body & { t: 'rtc' };
/** ok = ids of the people I agree to connect with. The whole state every time, so a lost message cannot leave half a consent behind. */
export interface MyState { t: 'rtc'; k: 'state'; cam: boolean; mic: boolean; ok: number[]; }
/** Client to server. */
export type SignalOut = MyState | (Relayed & { to: number });
/** ok = this person agrees to connect with YOU. cam and mic stay false until you have both agreed. */
export interface TheirState { t: 'rtc'; k: 'state'; from: number; ok: boolean; cam: boolean; mic: boolean; }
export interface IceServer { urls: string[]; username?: string; credential?: string; }
/** Sent once, just before the first mutual yes. relay = only ever connect through TURN, so nobody learns an address. */
export interface IceSetup { t: 'rtc'; k: 'setup'; servers: IceServer[]; relay: boolean; }
/** Server to client. */
export type SignalIn = TheirState | IceSetup | (Relayed & { from: number });

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const own = (o: Obj, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const id = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 0xffffffff;
const text = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const LINES = /^v=0\r\n(?:[a-z]=[\x20-\x7e]*\r\n)+$/, CAND = /^candidate:[\x20-\x7e]+$/, ICE_URL = /^(?:stun|stuns|turn|turns):[\w.:[\]-]+(?:\?transport=(?:udp|tcp))?$/;

function readBody(x: Obj): Relayed | null {
  const k = own(x, 'k'), n = own(x, 'n'); if (!id(n)) return null;
  if (k === 'offer' || k === 'answer') { const sdp = own(x, 'sdp'); return text(sdp, SDP_MAX) && LINES.test(sdp) ? { t: 'rtc', k, n, sdp } : null; }
  if (k !== 'ice') return null;
  const list = own(x, 'c'), c: Candidate[] = []; if (!Array.isArray(list) || !list.length || list.length > ICE_BATCH) return null;
  for (const e of list) {
    if (!isObj(e)) return null; const line = own(e, 'c'), m = own(e, 'm');
    if (!text(line, CAND_MAX) || !CAND.test(line) || (m !== 0 && m !== 1)) return null; c.push({ c: line, m });
  }
  return { t: 'rtc', k, n, c };
}
/** Cheap test for the server's message loop: is this text ours to handle? */
export const isSignal = (s: string) => s.startsWith('{"t":"rtc"');
/** Server side: raw text from a client. */
export function readSignal(s: unknown): SignalOut | null {
  if (typeof s !== 'string' || s.length > SIGNAL_MAX) return null;
  let x: unknown; try { x = JSON.parse(s); } catch { return null; }
  if (!isObj(x) || own(x, 't') !== 'rtc') return null;
  if (own(x, 'k') === 'state') {
    const cam = own(x, 'cam'), mic = own(x, 'mic'), ok = own(x, 'ok');
    if (typeof cam !== 'boolean' || typeof mic !== 'boolean' || !Array.isArray(ok) || ok.length > PEERS_MAX || !ok.every(id)) return null;
    return { t: 'rtc', k: 'state', cam, mic, ok: [...new Set(ok)] };
  }
  const to = own(x, 'to'), b = readBody(x); return b && id(to) ? { ...b, to } : null;
}
/** Client side: a parsed message from the server. What is inside an offer still comes from another player, so it is checked again. */
export function readSignalIn(x: unknown): SignalIn | null {
  if (!isObj(x) || own(x, 't') !== 'rtc') return null; const k = own(x, 'k');
  if (k === 'setup') { const relay = own(x, 'relay'); return { t: 'rtc', k, servers: readServers(own(x, 'servers')), relay: relay === true }; }
  const from = own(x, 'from'); if (!id(from)) return null;
  if (k === 'state') return { t: 'rtc', k, from, ok: own(x, 'ok') === true, cam: own(x, 'cam') === true, mic: own(x, 'mic') === true };
  const b = readBody(x); return b && { ...b, from };
}
/** Keeps the entries a browser will accept. One bad URL would otherwise make RTCPeerConnection throw. */
export function readServers(x: unknown): IceServer[] {
  const out: IceServer[] = []; if (!Array.isArray(x)) return out;
  for (const e of x.slice(0, SERVERS_MAX)) {
    if (!isObj(e)) continue; const list = own(e, 'urls'), username = own(e, 'username'), credential = own(e, 'credential');
    const urls = (Array.isArray(list) ? list : [list]).filter((u): u is string => text(u, URL_MAX) && ICE_URL.test(u)).slice(0, 4); if (!urls.length) continue;
    const auth = text(username, 500) && text(credential, 500); if (!auth && urls.some(u => u.startsWith('turn'))) continue;
    out.push(auth ? { urls, username, credential } : { urls });
  }
  return out;
}
