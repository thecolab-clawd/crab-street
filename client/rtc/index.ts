// FACECAM: opt-in camera and voice between the players in a room, straight from browser to browser. The game never waits for it, and no method here
// throws. Off until somebody turns it on; nothing is recorded, stored, or sent to anyone who has not said yes AND been said yes to.
//
//   const fc = createFacecam({ send: text => online.signal(text), toast: ui.toast });
//
// FOR THE NET CLIENT (client/net/online.ts)
//   fc.setRoom(roomFrom(room, myId, up))   whenever the 'room' message, my id or the socket's state changes, and null on leave() or fail().
//                                          Leaving, or landing in another room, switches everything off. up = false while reconnecting.
//   fc.receive(msg)                        every parsed server message with t === 'rtc'
//   opts.send(text)                        put this text on the game socket as it is; do nothing when it is closed
// FOR THE UI
//   button('facecam', fc.label, () => shell.push(facecamScreen(shell, fc)))    one entry in the lobby, one in the pause menu; screen.ts has the screen:
//                                          notice, toggles, people, everything reachable by pad, keyboard and touch through the normal focus rules
//   fc.view.attach(el)                     lobby: all faces in a row inside el. Call again after each redraw; null goes back to the corner of the screen
//   fc.view.dock(slot, el)                 one face beside a player card or HUD panel; null undocks
//   fc.view.spotlight(slot, 'goal' | 'results' | null)    a big face. 'goal' leaves by itself. Returns false when there is no face to show, so just call it
//   fc.view.setVisible(on)                 hide the faces (not the on-air sign) during replays and the like
//   fc.on(cb)                              something changed: redraw a label
// FOR THE RUNTIME
//   fc.update(dt)                          every frame. Only counts frames: if the game drops under 60% of opts.targetFps(), video steps down first
//   nothing else. Solo and same screen: leave the room null, and the camera is a local bubble that is sent to nobody (opts.localSlot says whose).
import { Consent, type FacecamRoom, type Person } from './consent.ts';
import { Link, type LinkStatus } from './link.ts';
import { Media, mediaProblem, type Kind, type MediaError } from './media.ts';
import { Outbox, Throttle } from './pace.ts';
import { FacecamView } from './view.ts';
import { readSignalIn, type IceSetup } from '../../shared/net/signal.ts';
import { FORMATS, type WireRoom } from '../../shared/net/protocol.ts';
export { facecamScreen } from './screen.ts';
export type { FacecamRoom, Person } from './consent.ts';

export interface FacecamOptions {
  send(text: string): void;
  toast?(message: string, color?: string): void;
  targetFps?(): number;                  // what the player asked for; default 60
  localSlot?(): number;                  // whose bubble the local camera is outside a room; default 0
}
export interface PeerView extends Person {
  accepted: boolean;                     // I said yes
  asking: boolean;                       // they said yes and I have not answered
  mutual: boolean; blocked: boolean; muted: boolean; hidden: boolean;
  cam: boolean; mic: boolean;            // what they have switched on; only known once mutual
  seeing: boolean;                       // video is arriving
  link: LinkStatus | 'none';
}
export type Wish = { do: 'cam' | 'mic' } | { do: 'join' } | { do: 'accept'; id: number };
export interface FacecamState {
  problem: MediaError | null;            // facecam cannot work here at all (no HTTPS, old browser)
  room: boolean; open: boolean; up: boolean; agreed: boolean;
  notice: Wish | null;                   // the notice must be answered before this can happen
  cam: boolean; mic: boolean; camBusy: boolean; micBusy: boolean;
  onAir: number;                         // how many people can see or hear me right now
  videoLevel: 0 | 1 | 2;                 // 0 full, 1 reduced, 2 stopped, because this machine is struggling
  peers: PeerView[];
}
const SAY: Record<MediaError, string> = {
  insecure: 'Facecam needs a secure page (https).', unsupported: 'This browser cannot do facecam.', denied: 'The browser said no. Allow it in the address bar, then try again.',
  missing: 'Nothing plugged in that will do.', busy: 'Another app is hogging it.', unplugged: 'It came unplugged.', failed: 'That did not work. Try again.',
};
const NAME: Record<Kind, string> = { cam: 'Camera', mic: 'Microphone' };
/** From the server's room message to what facecam needs. */
export const roomFrom = (r: WireRoom | null, me: number, up: boolean): FacecamRoom | null => (r && me > 0 ? { key: `${r.code}:${me}`, me, open: r.options.open, up, people: r.seats.flatMap((s, slot) => (s ? [{ id: s.id, slot, name: s.name, color: s.color, team: FORMATS[r.options.format].team(slot) }] : [])) } : null);

export function createFacecam(opts: FacecamOptions): Facecam { return new Facecam(opts); }
export class Facecam {
  readonly view: FacecamView;
  private who = new Consent(); private media: Media; private box: Outbox; private links = new Map<number, Link>(); private setup: IceSetup = { t: 'rtc', k: 'setup', servers: [], relay: false };
  private muted = new Set<number>(); private hidden = new Set<number>(); private asked = new Set<number>(); private notice: Wish | null = null; private subs = new Set<() => void>();
  private speed = new Throttle(); private frames = 0; private span = 0; private timer = 0; private beat = 0; private queued = false; private dead = false; private lastState = ''; private failedSaid = new Set<number>();

  constructor(private opts: FacecamOptions) {
    this.media = new Media(() => { this.push(); this.touch(); }, k => this.say(`${NAME[k]}: ${SAY.unplugged}`)); this.box = new Outbox(s => { if (this.who.room?.up) this.opts.send(s); });
    this.view = new FacecamView(this); document.addEventListener('visibilitychange', this.onHide); addEventListener('pagehide', this.onLeave);
  }
  /* ---------------------------------------------- state */
  get state(): FacecamState {
    const w = this.who, m = this.media, air = !!(m.track.cam || m.track.mic); let onAir = 0;
    const peers = w.others.map((p): PeerView => {
      const t = w.their(p.id), l = this.links.get(p.id), mutual = w.mutual(p.id); if (mutual && air && l?.status === 'live') onAir++;
      return { ...p, accepted: w.accepted(p.id), asking: w.asking(p.id), mutual, blocked: w.blocked(p.id), muted: this.muted.has(p.id), hidden: this.hidden.has(p.id), cam: mutual && t.cam, mic: mutual && t.mic, seeing: !!l?.seeing, link: l?.status ?? 'none' };
    });
    return { problem: mediaProblem(), room: !!w.room, open: !w.blanket, up: !!w.room?.up, agreed: w.agreed, notice: this.notice, cam: !!m.track.cam, mic: !!m.track.mic, camBusy: m.busy.cam, micBusy: m.busy.mic, onAir, videoLevel: this.speed.level, peers };
  }
  /** For a menu entry: says when somebody is waiting for an answer. */
  get label(): string { const n = this.who.declined || this.who.resting ? 0 : this.who.others.filter(p => this.who.asking(p.id)).length; return n ? `Facecam (${n} asking)` : 'Facecam'; }
  on(cb: () => void): () => void { this.subs.add(cb); return () => { this.subs.delete(cb); }; }
  /** Many small changes, one redraw. */
  private touch() {
    if (this.queued || this.dead) return; this.queued = true;
    queueMicrotask(() => { this.queued = false; if (this.dead) return; this.tickWhileNeeded(); try { this.view.sync(); } catch {} for (const f of [...this.subs]) try { f(); } catch (e) { console.warn('facecam', e); } });
  }
  private say(m: string, c = '#ff4b1f') { try { this.opts.toast?.(m, c); } catch {} }

  /* ---------------------------------------------- the player's choices. Call these straight from the press, so the browser may show its question */
  toggleCamera() { this.flip('cam'); }
  toggleMic() { this.flip('mic'); }
  private flip(k: Kind) {
    if (this.media.track[k] || this.media.busy[k]) return this.media.turnOff(k);
    const p = mediaProblem(); if (p) return this.say(SAY[p]);
    if (!this.who.room) { if (k === 'cam') void this.start(k); return; } // alone: a mirror. A microphone nobody hears is no use
    if (!this.who.agreed) { this.notice = { do: k }; return this.touch(); }
    if (this.who.resting) { this.who.resting = false; this.sync(); } void this.start(k);
  }
  private async start(k: Kind) { const e = await this.media.turnOn(k); if (e) this.say(`${NAME[k]}: ${SAY[e]}`); }
  /** Watch and listen without sending anything, or answer somebody who asked. */
  join() { if (!this.who.room) return; if (!this.who.agreed) this.notice = { do: 'join' }; else { this.who.agree(); this.sync(); } this.touch(); }
  accept(id: number) { if (!this.who.agreed) this.notice = { do: 'accept', id }; else { this.who.accept(id); this.failedSaid.delete(id); this.sync(); } this.touch(); }
  answerNotice(yes: boolean) {
    const w = this.notice; this.notice = null; if (!w) return; if (!yes) { this.who.declined = true; return this.touch(); }
    this.who.agree(); if (w.do === 'accept') this.who.accept(w.id); this.sync(); if (w.do === 'cam' || w.do === 'mic') void this.start(w.do); this.touch();
  }
  /** Take back a yes. They stop seeing and hearing me at once, and I them. */
  withdraw(id: number) { this.who.withdraw(id); this.sync(); this.touch(); }
  /** For the rest of this room: never connected, never asked about again. */
  block(id: number) { this.who.block(id); this.sync(); this.touch(); }
  mute(id: number, on = !this.muted.has(id)) { if (on) this.muted.add(id); else this.muted.delete(id); this.touch(); }
  hide(id: number, on = !this.hidden.has(id)) { if (on) this.hidden.add(id); else this.hidden.delete(id); this.touch(); }
  /** Start the connection again after it failed. Either side may: the server sees the yes go away and come back. */
  retry(id: number) { this.withdraw(id); this.failedSaid.delete(id); const at = this.who.room?.key; setTimeout(() => { if (this.who.room?.key === at) this.accept(id); }, 700); }
  /** Camera and microphone released, every connection closed, and nobody can connect until I start again. */
  allOff() { this.notice = null; this.who.resting = true; this.media.turnOff('cam'); this.media.turnOff('mic'); this.sync(); this.touch(); }

  /* ---------------------------------------------- the room */
  setRoom(r: FacecamRoom | null) {
    try {
      const back = !!r?.up && !this.who.room?.up, moved = this.who.setRoom(r);
      if (moved) { this.media.turnOff('cam'); this.media.turnOff('mic'); this.notice = null; this.muted.clear(); this.hidden.clear(); this.asked.clear(); this.failedSaid.clear(); this.box.clear(); this.lastState = ''; }
      if (!r?.up) this.box.clear(); if (back) this.lastState = ''; // a new connection knows nothing about me
      this.sync(); this.touch();
    } catch (e) { console.warn('facecam', e); }
  }
  receive(raw: unknown) {
    try {
      const m = readSignalIn(raw); if (!m || this.dead) return; if (m.k === 'setup') { this.setup = m; return; }
      if (m.k === 'state') {
        this.who.heard(m.from, m); const p = this.who.others.find(o => o.id === m.from);
        if (p && this.who.asking(p.id) && !this.who.declined && !this.asked.has(p.id)) { this.asked.add(p.id); if (!this.view.open) this.say(`${p.name} is up for facecam. It is in the menu if you are too.`, '#15a89f'); }
        this.sync(); return this.touch();
      }
      if (!this.who.mutual(m.from)) return; // the server checks this too; so do we
      let l = this.links.get(m.from); if (m.k === 'offer' && l && !l.caller && l.attempt && l.attempt !== m.n) { l.close(); this.links.delete(m.from); l = undefined; }
      if (!l && m.k !== 'answer') l = this.connect(m.from); l?.hear(m);
    } catch (e) { console.warn('facecam', e); }
  }
  /** Make reality match what has been agreed: tell the server, drop connections that lost their yes, start the ones that are due. */
  private sync() {
    const w = this.who, r = w.room; for (const [id, l] of this.links) if (!w.mutual(id)) { l.close(); this.links.delete(id); this.box.drop(id); }
    this.push(); if (!r?.up) return; const mine = !!(this.media.track.cam || this.media.track.mic);
    // Nobody's address is given away for nothing: connect only once one of the two has something to show or say.
    for (const p of w.others) if (r.me < p.id && !this.links.has(p.id) && w.mutual(p.id)) { const t = w.their(p.id); if (mine || t.cam || t.mic) this.connect(p.id); }
    this.feed();
  }
  private push() {
    const r = this.who.room; if (!r?.up) return; const s = { t: 'rtc', k: 'state', cam: !!this.media.track.cam, mic: !!this.media.track.mic, ok: this.who.ok.slice(0, 5) } as const, key = JSON.stringify(s);
    if (key !== this.lastState && (this.lastState || s.ok.length)) { this.lastState = key; this.box.setState({ ...s }); this.box.pump(performance.now()); this.tickWhileNeeded(); if (s.cam || s.mic) queueMicrotask(() => this.sync()); else this.feed(); }
  }
  private connect(id: number): Link | undefined {
    try {
      const l = new Link(this.who.room!.me < id, this.setup, {
        send: m => { this.tickWhileNeeded(); return this.box.push({ ...m, to: id }); }, candidate: (n, c) => { this.box.candidate(id, n, c); this.tickWhileNeeded(); }, // the queue empties on the timer
        changed: () => { if (l.status === 'failed' && !this.failedSaid.has(id)) { this.failedSaid.add(id); const p = this.who.others.find(o => o.id === id); if (p) this.say(`Facecam could not reach ${p.name}. Some networks do not allow it.`); } this.touch(); },
      });
      this.links.set(id, l); this.feed(); this.tickWhileNeeded(); return l;
    } catch (e) { console.warn('facecam', e); return undefined; } // no WebRTC here
  }
  /** Decide what each connection carries. */
  private feed() {
    const { cam, mic } = this.media.track, crowd = this.links.size > 2;
    for (const l of this.links.values()) { const v = Math.max(this.speed.level, l.net.level); l.sending(mic, v < 2 && !document.hidden ? cam : null, v ? 1 : 0, crowd); }
  }

  /* ---------------------------------------------- running */
  update(dt: number) { this.frames++; this.span += dt; }
  /** One slow timer, alive only while there is something to do. */
  private tickWhileNeeded() {
    const need = this.links.size > 0 || !this.box.idle || !!this.media.track.cam || !!this.media.track.mic;
    if (need && !this.timer) this.timer = window.setInterval(() => { try { this.tick(); } catch (e) { console.warn('facecam', e); } }, 125); else if (!need && this.timer) { clearInterval(this.timer); this.timer = 0; }
  }
  private tick() {
    const now = performance.now(); this.box.pump(now); if (!document.hidden) this.view.levels(id => (id === 0 ? this.media.level() : this.muted.has(id) ? 0 : this.links.get(id)?.level() ?? 0));
    if (this.beat % 4 === 0) for (const l of this.links.values()) l.look();
    if (++this.beat % 16) { if (this.beat % 8 === 0) this.tickWhileNeeded(); return; }
    let changed = false; for (const l of this.links.values()) l.check(now);
    if (this.span > 1) { const f = this.frames / this.span; if (this.media.track.cam && !document.hidden) changed = this.speed.feed(f >= (this.opts.targetFps?.() ?? 60) * .6); this.frames = this.span = 0; }
    if (this.media.track.cam) for (const l of this.links.values()) void l.judge().then(ok => { if (l.net.feed(ok)) this.feed(); }).catch(() => {});
    if (changed) { this.feed(); this.touch(); }
  }
  private onHide = () => { this.feed(); this.view.resume(); };
  private onLeave = () => { this.media.turnOff('cam'); this.media.turnOff('mic'); };
  /** For the view: what to show and play for a person; 0 is me. */
  streams(id: number): { video: MediaStream | null; audio: MediaStream | null; track: MediaStreamTrack | null } {
    if (id === 0) return { video: null, audio: null, track: this.media.track.cam };
    const l = this.links.get(id); return { video: l?.video ?? null, audio: l?.audio ?? null, track: null };
  }
  get me(): Person { const r = this.who.room; return r?.people.find(p => p.id === r.me) ?? { id: 0, slot: this.opts.localSlot?.() ?? 0, name: 'You', color: '#ff4b1f', team: 0 }; }
  /** Tests only. */
  link(id: number) { return this.links.get(id); }
  dispose() { this.setRoom(null); this.media.turnOff('cam'); this.media.turnOff('mic'); this.dead = true; clearInterval(this.timer); document.removeEventListener('visibilitychange', this.onHide); removeEventListener('pagehide', this.onLeave); this.view.dispose(); this.subs.clear(); }
}
