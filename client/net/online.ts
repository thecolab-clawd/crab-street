// Lobby and connection. Implements the UI's OnlineApi and hands the runtime a NetSession for every match.
import type { LobbyPhase, LobbyState, OnlineApi, OnlineError, OnlineEvent, OnlineOptions, OnlinePlayer } from '../ui/api.ts';
import type { MatchSession, Team } from '../../shared/types.ts';
import { CLOSE, C_PING, FORMATS, PROTOCOL, REJOIN_MS, S_PONG, S_SNAP, type ClientMsg, type Format, type ServerMsg, type WireOptions, type WirePlayer, type WireRoom } from '../../shared/net/protocol.ts';
import { Reader, Writer } from '../../shared/net/bytes.ts';
import { SIGNAL_MAX } from '../../shared/net/signal.ts';
import { NetSession } from './session.ts';

/** What the lobby carries beyond the UI contract. All additive. In 'results', a seat's `ready` means it voted for a rematch. */
export interface NetLobbyState extends LobbyState {
  autoStart: number;           // seconds until a quick match kicks off by itself, 0 when it will not
  format: Format;              // 'crew': six seats, seat = body. 'duel': two seats, seat = team, each playing the whole side
  claim: number;               // duel, opponent gone: seconds until claimWin() works, 0 = now, -1 = nothing to claim
  forfeit: Team | null;        // winner because the other side left; overrides the score
  locked: boolean; quick: boolean;
}
export type NetPlayer = OnlinePlayer & Pick<WirePlayer, 'autoSwitch'>;
export type NetOptions = OnlineOptions & { format?: Format }; // 'crew' when left out; fixed once the room exists
export interface OnlineClient extends OnlineApi {
  createRoom(me: NetPlayer, options: NetOptions): void;
  quickMatch(me: NetPlayer, format?: Format): void;            // each format has its own queue
  setLook(me: NetPlayer): void;
  /** Duel: the opponent has been gone long enough. Not calling it is how you play on. */
  claimWin(): void;
  /** Around building a match: the server holds the walk-on while anybody is still at it. */
  loading(on: boolean): void;
  readonly state: NetLobbyState | null;
  /** The match being played or just finished; null in the lobby. */
  readonly session: MatchSession | null;
  /** A match begins, or one already running was joined. Not called when a dropped connection comes back: that session simply carries on. */
  onMatch(cb: (s: MatchSession) => void): () => void;
  /** Host, from the results screen: everyone back to the lobby now. */
  toLobby(): void;
  /** Host of a private room, between matches: this person goes, and may only come back while the room is unlocked. */
  kick(seat: number): void;
  setLocked(on: boolean): void;
  /** After a page reload: is there a seat we may still get back? */
  readonly canResume: boolean;
  resume(): void;
  /** Player's choice, off by default: on a slow line, draw the match a few ticks less far ahead. Steadier picture, slightly later response. */
  inputDelay: boolean;
  /** Facecam's line to the room: who is here, whether the socket is up (null = no room), and its messages. The match never looks at any of it. */
  facecam: { room(r: WireRoom | null, me: number, up: boolean): void; heard(m: unknown): void } | null;
  /** Sends facecam's own text as it is; dropped when the socket is not open. */
  signal(text: string): void;
  dispose(): void;
}
export interface SocketLike {
  binaryType: string; readonly readyState: number; readonly bufferedAmount: number; send(d: any): void; close(code?: number, reason?: string): void;
  onopen: ((e: any) => void) | null; onmessage: ((e: any) => void) | null; onclose: ((e: any) => void) | null; onerror: ((e: any) => void) | null;
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Replaceable for tests, which run whole matches in virtual time. */
export interface NetEnv { open(url: string): SocketLike; now(): number; after(ms: number, f: () => void): () => void; store: Store | null; page: string;
  /** Shared by all tabs. Holds a seat only between a tab closing and somebody claiming it, so two open tabs stay two players. */
  spare?: Store | null; onHide?(f: () => void): void; }
const browser = (): NetEnv => ({
  open: u => new WebSocket(u), now: () => performance.now(), after: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t); },
  // per tab, so two tabs are two players. Reading the property itself can throw when storage is blocked.
  store: (() => { try { return globalThis.sessionStorage ?? null; } catch { return null; } })(), page: globalThis.location ? location.origin + location.pathname : '',
  spare: (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })(), onHide: f => globalThis.addEventListener?.('pagehide', f),
});
const KEY = 'crab-street-seat', RETRY = [250, 500, 1000, 2000, 3000], DEAF = 6000;

export function createOnline(url: string, env: NetEnv = browser()): OnlineClient {
  let ws: SocketLike | null = null, open = false, tries = 0, lostAt = 0, heardAt = 0, stopRetry: (() => void) | null = null, stopBeat: (() => void) | null = null;
  let hello: ClientMsg | null = null, token = '', myId = -1, room: WireRoom | null = null, roomAt = 0, phase: LobbyPhase = 'closed', error: OnlineError | null = null;
  let state: NetLobbyState | null = null, session: NetSession | null = null, ping = -1, pings: number[] = [];
  let seated = false, inputDelay = false, facecam: OnlineClient['facecam'] = null; const tellCam = (gone = false) => { try { facecam?.room(gone ? null : room, myId, seated); } catch {} };
  const subs = new Set<(e: OnlineEvent) => void>(), matchSubs = new Set<(s: MatchSession) => void>(), w = new Writer();
  const emit = (e: OnlineEvent) => { for (const f of [...subs]) f(e); };
  let second: ClientMsg | null = null; // what to say if the seat we tried to take back is gone
  const put = (k: Store | null | undefined, v: string) => { try { if (v) k?.setItem(KEY, v); else k?.removeItem(KEY); } catch {} };
  const save = (t: string, gone = 0) => { token = t; const v = t && JSON.stringify({ t, at: Date.now(), code: room?.code ?? '', gone }); put(env.store, v); if (gone) put(env.spare, v); };
  /** A seat this tab had before a reload, or that a closed tab left behind. Once the page has gone the server holds it for REJOIN_MS. */
  const peek = (k: Store | null | undefined): { t: string; code: string } | null => { try { const s = JSON.parse(k?.getItem(KEY) ?? 'null'); return s && typeof s.t === 'string' && s.t && Date.now() - (s.gone || s.at) < (s.gone ? REJOIN_MS : 60 * 60_000) ? { t: s.t, code: String(s.code ?? '') } : null; } catch { return null; } };
  const saved = () => peek(env.store) ?? peek(env.spare), take = (t: string) => { if (peek(env.spare)?.t === t) put(env.spare, ''); save(t); };
  const mine = peek(env.store); if (mine && peek(env.spare)?.t === mine.t) put(env.spare, ''); // only a reload: no other tab may have it
  env.onHide?.(() => { if (token) save(token, Date.now()); });

  /* ---------------------------------------------- state for the UI */
  const noTeam = { name: '', short: '', kit: { primary: '#f3efe4', secondary: '#1d1f24', accent: '#e2472e', pattern: 'plain' as const, crest: 0 } };
  const noOptions: WireOptions = { mode: 'first5', target: 5, seconds: 0, court: 'krd', time: 'default', ball: 'classic', difficulty: 'street', powerups: true, open: false, format: 'crew' };
  let shown = 0, shownClaim = -1, wanted: Format = 'crew';
  /** Seconds left of something the server counted when it last wrote. */
  const since = (s: number) => Math.max(0, s - (env.now() - roomAt) / 1000), claimLeft = () => (room && room.claim >= 0 ? Math.ceil(since(room.claim)) : -1);
  function left() { return room?.countdown ? since(room.countdown) : 0; }
  function publish() {
    shown = Math.ceil(left()); shownClaim = claimLeft();
    const seats = room ? room.seats.map((s, i) => s && { name: s.name, characterId: s.characterId, look: s.look, superId: s.superId, celebration: s.celebration, seat: i, slot: i, ready: s.ready, host: s.host, you: s.id === myId, connected: s.connected, ping: s.ping, color: s.color }) : new Array(FORMATS[wanted].seats).fill(null);
    state = { phase, code: room?.code ?? '', seats, mySeat: seats.findIndex(s => s?.you), teams: room?.teams ?? [noTeam, noTeam], options: room?.options ?? noOptions, countdown: phase === 'starting' ? shown : 0, autoStart: phase === 'lobby' ? shown : 0, ping, error, format: room?.options.format ?? wanted, claim: shownClaim, forfeit: room?.forfeit ?? null, locked: !!room?.locked, quick: !!room?.quick };
    emit({ t: 'state', state });
  }
  const setPhase = (p: LobbyPhase) => { phase = p; publish(); };
  /** The end of the road: nothing more will be tried. */
  function fail(e: OnlineError) {
    if (second && e === 'lost') { const m = second; second = null; return enter(m, 'connecting'); }
    second = null; error = e; save(''); hang(); tellCam(true); if (session && session.status !== 'ended') session.status = 'lost'; setPhase('closed');
  }

  /* ---------------------------------------------- the socket */
  const say = (m: ClientMsg) => { if (ws && open) ws.send(JSON.stringify(m)); };
  function hang(code = 1000) { stopRetry?.(); stopRetry = null; stopBeat?.(); stopBeat = null; const s = ws; ws = null; open = seated = false; if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(code); } catch {} } }
  function connect() {
    hang(); let s: SocketLike; try { s = env.open(url); } catch { return dropped(0); }
    ws = s; s.binaryType = 'arraybuffer'; heardAt = env.now();
    s.onopen = () => {
      if (ws !== s) return; open = true; heardAt = env.now(); pings = []; sendPing(); sendPing();
      if (token) say({ t: 'resume', v: PROTOCOL, token, ev: session?.seen ?? 0 }); else if (hello) say(hello);
    };
    s.onmessage = (e: { data: unknown }) => {
      if (ws !== s) return; heardAt = env.now();
      try { if (typeof e.data === 'string') text(JSON.parse(e.data)); else binary(new Uint8Array(e.data as ArrayBuffer)); }
      catch { if (ws === s) dropped(0); } // a frame we cannot follow: resuming gets us a full snapshot
    };
    s.onclose = (e: { code: number }) => { if (ws === s) dropped(e.code); }; s.onerror = () => {};
    beat();
  }
  function dropped(code: number) {
    const live = open; hang(); tellCam();
    if (code === CLOSE.VERSION) return fail('version'); if (code === CLOSE.IDLE || code === CLOSE.ABUSE || code === CLOSE.KICKED) return fail('kicked'); if (code === CLOSE.REPLACED) return fail('lost');
    if (live || !lostAt) { lostAt = env.now(); tries = 0; }
    if (token ? env.now() - lostAt > REJOIN_MS : tries >= 3) return fail(token ? 'lost' : 'offline');
    if (session?.status === 'live') session.status = 'reconnecting';
    stopRetry = env.after(RETRY[Math.min(tries++, RETRY.length - 1)] * (.8 + Math.random() * .4), connect);
  }
  function sendPing() { if (!ws || !open || ws.bufferedAmount > 4000) return; w.reset(); w.u8(C_PING); w.f64(env.now()); ws.send(w.done()); }
  function beat() {
    let n = 0; const go = () => {
      stopBeat = env.after(250, go); if (env.now() - heardAt > DEAF) return dropped(0); // TCP can take minutes to admit a dead link
      if (n++ % (session ? 2 : 4) === 0) sendPing(); if (room && (Math.ceil(left()) !== shown || claimLeft() !== shownClaim)) publish();
    }; go();
  }
  /** Honest: a real round trip through the game's own message queue, median of the last seven. */
  function gotPong(sentAt: number) { pings.push(env.now() - sentAt); if (pings.length > 7) pings.shift(); ping = Math.round([...pings].sort((a, b) => a - b)[pings.length >> 1]); }

  /* ---------------------------------------------- from the server */
  function binary(b: Uint8Array) {
    if (b[0] === S_SNAP) session?.frame(b); else if (b[0] === S_PONG) gotPong(new Reader(b.subarray(1)).f64());
  }
  const link = { send: (b: Uint8Array) => { if (ws && open) ws.send(b); }, get buffered() { return ws && open ? ws.bufferedAmount : 1e9; }, get ping() { return ping; }, now: env.now };
  function text(m: ServerMsg) {
    switch (m.t) {
      case 'joined': myId = m.id; second = null; save(m.token); lostAt = 0; tries = 0; error = null; break;
      case 'room':
        if (room?.code !== m.code) { room = m; save(token); } room = m; roomAt = env.now(); seated = true; tellCam(); if (session && m.phase !== 'playing') session.status = 'ended'; if (m.phase === 'lobby') session = null;
        setPhase(m.phase); break;
      case 'pings': if (room) { m.p.forEach((p, i) => { const s = room!.seats[i]; if (s) s.ping = p; }); publish(); } break;
      case 'begin':
        if (session && session.config.id === m.config.id && session.status !== 'ended') session.rejoin(m.config, m.slot);
        else { session = new NetSession(m.config, m.slot, link); session.delay = inputDelay; for (const f of [...matchSubs]) f(session); }
        break;
      case 'crew': session?.crew(m); break;
      case 'chat': emit({ t: 'chat', seat: m.seat, phrase: m.id }); break;
      case 'came': case 'went': emit({ t: m.t === 'came' ? 'joined' : 'left', name: m.name, team: m.team }); break;
      case 'error': fail(m.error); break;
      default: if ((m as { t: string }).t === 'rtc') facecam?.heard(m);
    }
  }

  /* ---------------------------------------------- from the UI */
  function enter(m: ClientMsg | null, p: LobbyPhase) { second = null; if (m) save(''); hello = m; room = null; seated = false; tellCam(); session = null; error = null; lostAt = 0; tries = 0; myId = -1; setPhase(p); if (ws && open && m) say(m); else connect(); }
  function leave() { say({ t: 'leave' }); second = null; save(''); hello = null; hang(); room = null; tellCam(); session = null; phase = 'closed'; state = null; }
  return {
    get state() { return state; }, get session() { return session; },
    on(cb) { subs.add(cb); return () => { subs.delete(cb); }; }, onMatch(cb) { matchSubs.add(cb); return () => { matchSubs.delete(cb); }; },
    createRoom(me, options) { wanted = options.format ?? 'crew'; enter({ t: 'create', v: PROTOCOL, me, options: { ...options, format: wanted } }, 'connecting'); },
    joinRoom(code, me) { // the link to a room we just dropped out of leads back to our own seat, which would otherwise count as taken
      wanted = 'crew'; code = code.trim().toUpperCase(); const m: ClientMsg = { t: 'join', v: PROTOCOL, me, code }, s = token ? null : saved(); if (s?.code !== code) return enter(m, 'connecting');
      enter(null, 'connecting'); second = m; take(s.t);
    },
    quickMatch(me, format = 'crew') { wanted = format; enter({ t: 'quick', v: PROTOCOL, me, format }, 'searching'); },
    leave, setSeat: seat => say({ t: 'seat', seat }), setLook: me => say({ t: 'me', me }), setReady: on => say({ t: 'ready', on }), setOptions: options => say({ t: 'options', options }),
    start: () => say({ t: 'start' }), rematch: () => say({ t: 'rematch' }), toLobby: () => say({ t: 'lobby' }), claimWin: () => say({ t: 'claim' }), loading: on => say({ t: 'loading', on }), kick: seat => { const s = room?.seats[seat]; if (s) say({ t: 'kick', id: s.id }); }, setLocked: on => say({ t: 'lock', on }), chat: id => say({ t: 'chat', id }),
    shareUrl: () => (room ? `${env.page}?room=${room.code}` : env.page),
    get canResume() { return !token && !!saved(); }, resume() { const s = saved(); if (!s) return; enter(null, 'connecting'); take(s.t); },
    get inputDelay() { return inputDelay; }, set inputDelay(on) { inputDelay = on; if (session) session.delay = on; },
    get facecam() { return facecam; }, set facecam(f) { facecam = f; tellCam(); }, signal: text => { if (ws && open && text.length <= SIGNAL_MAX) ws.send(text); },
    dispose() { hang(); subs.clear(); matchSubs.clear(); },
  };
}
