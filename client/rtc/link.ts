// One connection to one other person. Audio and video slots are agreed once at the start; switching a camera on or off afterwards only swaps the
// track in the slot, so there is nothing to renegotiate. The person with the lower id always makes the offers, so two offers can never collide.
import type { Candidate, IceSetup, Relayed } from '../../shared/net/signal.ts';
import { slimSdp } from './sdp.ts';
import { Throttle } from './pace.ts';

export type LinkStatus = 'connecting' | 'live' | 'trouble' | 'failed';
export interface LinkHost {
  send(m: Relayed): boolean;
  candidate(n: number, c: Candidate): void;
  changed(): void;
}
const CONNECT_MS = 10_000, RETRIES = 2, EARLY_MAX = 40;
export const BUDGET = { audio: 24_000, video: [120_000, 60_000], videoCrowd: [80_000, 45_000] }; // bits a second; crowd = three or more connections

export class Link {
  status: LinkStatus = 'connecting'; readonly net = new Throttle();
  readonly audio = new MediaStream(); readonly video = new MediaStream();
  /** Video is really arriving, not just promised. */
  seeing = false;
  private pc: RTCPeerConnection; private tx: { audio: RTCRtpSender | null; video: RTCRtpSender | null } = { audio: null, video: null }; private rx: RTCRtpReceiver | null = null; private eye: RTCRtpReceiver | null = null; private mark = ''; private moved = 0; private sourced = false;
  private n = 0; private early: Candidate[] = []; private since = performance.now(); private tries = 0; private closed = false; private count = 0; private chain: Promise<unknown> = Promise.resolve();
  private want: { mic: MediaStreamTrack | null; cam: MediaStreamTrack | null; level: 0 | 1; crowd: boolean } = { mic: null, cam: null, level: 0, crowd: false }; private shape = '';

  constructor(readonly caller: boolean, setup: IceSetup, private host: LinkHost) {
    const pc = this.pc = new RTCPeerConnection({ iceServers: setup.servers, iceTransportPolicy: setup.relay ? 'relay' : 'all', bundlePolicy: 'max-bundle' });
    pc.onicecandidate = e => {
      const c = e.candidate; if (!c?.candidate || c.sdpMLineIndex === null || / tcptype /.test(c.candidate)) return; // browsers cannot accept TCP connections, so those only cost messages
      if (c.candidate.length <= 300 && c.sdpMLineIndex < 2) host.candidate(this.n, { c: c.candidate, m: c.sdpMLineIndex });
    };
    pc.onconnectionstatechange = () => this.watch(); pc.ontrack = e => this.receive(e.receiver);
    if (caller) { this.n = 1 + Math.floor(Math.random() * 0xfffffffe); for (const k of ['audio', 'video'] as const) this.tx[k] = pc.addTransceiver(k, { direction: 'sendrecv' }).sender; this.offer(false); }
  }
  /** Which attempt this is, 0 before the first offer has been heard. */
  get attempt() { return this.n; }
  /** Everything touching the connection runs in order; a failure marks the link, never the caller. */
  private run(f: () => Promise<unknown>) { this.chain = this.chain.then(() => (this.closed ? undefined : f())).catch(() => { if (!this.closed) this.fail(); }); }
  private offer(restart: boolean) {
    this.since = performance.now(); this.run(async () => {
      if (this.pc.signalingState === 'have-local-offer') await this.pc.setLocalDescription({ type: 'rollback' });
      await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart: restart })); this.say('offer');
    });
  }
  private say(k: 'offer' | 'answer') { if (!this.closed && !this.host.send({ t: 'rtc', k, n: this.n, sdp: slimSdp(this.pc.localDescription!.sdp) })) this.fail(); }

  hear(m: Relayed) {
    if (this.closed) return;
    if (m.k === 'ice') {
      if ((this.count += m.c.length) > 120) return; // nobody honest has this many addresses
      if (m.n !== this.n || !this.pc.remoteDescription) { if (this.early.length < EARLY_MAX) this.early.push(...m.c); return; }
      return this.run(() => this.add(m.c));
    }
    if (m.k === 'answer') { if (this.caller && m.n === this.n) this.run(async () => { if (this.pc.signalingState !== 'have-local-offer') return; await this.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); await this.flush(); }); return; }
    if (this.caller) return;
    this.run(async () => {
      if (m.n !== this.n || this.status !== 'connecting') this.since = performance.now(); this.n = m.n; if (this.status === 'failed') this.set('connecting'); // a repeat of a failing attempt does not buy more time
      await this.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      for (const t of this.pc.getTransceivers()) { const k = t.receiver.track.kind as 'audio' | 'video'; if (!this.tx[k]) { this.tx[k] = t.sender; t.direction = 'sendrecv'; } }
      await this.pc.setLocalDescription(await this.pc.createAnswer()); this.say('answer'); await this.flush(); this.shape = ''; await this.apply();
    });
  }
  private async add(list: Candidate[]) { for (const c of list) try { await this.pc.addIceCandidate({ candidate: c.c, sdpMLineIndex: c.m }); } catch { /* one odd address must not spoil the rest */ } }
  private flush() { const e = this.early; this.early = []; return this.add(e); }

  private receive(r: RTCRtpReceiver) {
    const t = r.track, s = t.kind === 'audio' ? this.audio : this.video; for (const x of s.getTracks()) s.removeTrack(x); s.addTrack(t); if (t.kind === 'audio') { this.rx = r; return; }
    this.eye = r; t.onmute = t.onunmute = t.onended = () => this.look(true);
  }
  /** Browsers do not reliably say when a picture stops coming, so look at whether the packets are still moving. Called a few times a second. */
  look(event = false) {
    const t = this.eye?.track; if (!t || this.closed) return; const now = performance.now(), src = this.eye!.getSynchronizationSources?.()[0], mark = src ? `${src.source}/${src.rtpTimestamp}/${src.timestamp}` : '';
    if (mark !== this.mark || (event && !t.muted)) { this.mark = mark; this.moved = now; } const on = !t.muted && t.readyState === 'live' && (src ? now - this.moved < 2500 : !this.mark && !this.sourced); this.sourced ||= !!src;
    if (on !== this.seeing) { this.seeing = on; this.host.changed(); }
  }
  private set(s: LinkStatus) { if (this.status !== s) { this.status = s; this.host.changed(); } }
  private fail() { this.set('failed'); }
  private watch() {
    if (this.closed) return; const s = this.pc.connectionState;
    if (s === 'connected') { this.tries = 0; this.set('live'); this.shape = ''; this.run(() => this.apply()); } // some browsers only accept bitrates once connected
    else if (s === 'disconnected') { this.since = performance.now(); this.set('trouble'); } else if (s === 'failed') { if (this.caller) this.since = -1e9; if (this.status === 'live') this.set('trouble'); } // only the caller can try again; the other side waits for it
  }
  /** Every couple of seconds. Tries again quietly a few times, then gives up. */
  check(now: number) {
    if (this.closed || this.status === 'live' || this.status === 'failed') return;
    const limit = this.caller ? CONNECT_MS : CONNECT_MS * (RETRIES + 1) + 3000; if (now - this.since < limit) return;
    if (this.caller && this.tries++ < RETRIES) { this.set('connecting'); this.offer(true); } else this.fail();
  }

  /** What should be going out. null = nothing. level 1 = small and slow. */
  sending(mic: MediaStreamTrack | null, cam: MediaStreamTrack | null, level: 0 | 1, crowd: boolean) { this.want = { mic, cam, level, crowd }; this.run(() => this.apply()); }
  private async apply() {
    const { mic, cam, level, crowd } = this.want, { audio, video } = this.tx; if (!audio || !video) return;
    if (audio.track !== mic) await audio.replaceTrack(mic); if (video.track !== cam) await video.replaceTrack(cam);
    const high = cam?.getSettings().height || 180, key = `${!!mic}${!!cam}${level}${crowd}${high}`; if (key === this.shape || this.pc.connectionState !== 'connected') return; this.shape = key;
    await this.limit(audio, { maxBitrate: BUDGET.audio });
    await this.limit(video, { maxBitrate: (crowd ? BUDGET.videoCrowd : BUDGET.video)[level], maxFramerate: level ? 8 : crowd ? 12 : 15, scaleResolutionDownBy: Math.max(1, high / (level || crowd ? 120 : 180)), priority: 'very-low' });
  }
  private async limit(s: RTCRtpSender, e: RTCRtpEncodingParameters) {
    try { const p = s.getParameters(); if (!p.encodings?.length) return; Object.assign(p.encodings[0], e); await s.setParameters(p); } catch { /* the browser keeps its own limits */ }
  }

  /** Their voice, 0..1, straight from the packets: no audio graph needed. */
  level(): number { return this.rx?.getSynchronizationSources?.()[0]?.audioLevel ?? 0; }
  /** Is this line good enough for the video going out? undefined = cannot tell. */
  async judge(): Promise<boolean | undefined> {
    if (this.closed || this.status !== 'live') return undefined; let room: number | undefined, loss: number | undefined, delay: number | undefined;
    (await this.pc.getStats()).forEach(r => {
      if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') { room = r.availableOutgoingBitrate; delay = r.currentRoundTripTime; }
      if (r.type === 'remote-inbound-rtp') loss = Math.max(loss ?? 0, r.fractionLost ?? 0);
    });
    if (room === undefined && loss === undefined) return undefined; const sending = !!this.tx.video?.track; // the estimate only means something while video is going out
    return (loss ?? 0) < .08 && (delay ?? 0) < 1 && !(sending && room !== undefined && room < (this.net.level ? 80_000 : 130_000));
  }
  stats() { return this.pc.getStats(); }
  close() {
    if (this.closed) return; this.closed = true; const pc = this.pc; pc.onicecandidate = pc.onconnectionstatechange = pc.ontrack = null;
    for (const s of [this.audio, this.video]) for (const t of s.getTracks()) { t.onmute = t.onunmute = t.onended = null; s.removeTrack(t); } try { pc.close(); } catch {}
  }
}
