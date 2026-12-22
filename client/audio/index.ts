// AUDIO entry point. Everything is synthesised by a worker after the first gesture; before that, calls are remembered or ignored.
import type { CourtId, MatchConfig, MatchState, Settings, SimEvent } from '../../shared/types.ts';
import { Graph } from './graph.ts'; import { MatchSound } from './match.ts'; import { Music } from './music.ts'; import { Sounds, type Listener } from './sounds.ts';
import type { FromCore, ToCore } from './render/protocol.ts';
import { groupOf } from './sfx/groups.ts';
import { COURT_TRACKS, TRACKS, type TrackId } from './tracklist.ts';
export { TRACKS }; export type { Listener, TrackId };
export type UiSound = 'move' | 'select' | 'back' | 'error' | 'unlock' | 'coin' | 'countdown' | 'go' | 'ready' | 'toggle' | 'tear';
export type Jingle = 'win' | 'lose' | 'draw' | 'intro' | 'unlock';
export type MusicMode = 'play' | 'paused' | 'replay';
type Want = { kind: 'menu' } | { kind: 'match'; id: TrackId } | { kind: 'preview'; id: TrackId } | null;
interface Rig { ctx: AudioContext; g: Graph; music: Music; snd: Sounds; match: MatchSound; send: (m: ToCore) => void; }
const UI = (n: UiSound) => 'ui' + n[0].toUpperCase() + n.slice(1);

class Audio {
  private rig: Rig | null = null; private dead = false; private settings: Settings | null = null; private want: Want = null; private court: CourtId | null = null; private rounds: Partial<Record<CourtId, number>> = {}; private I = 0.4; private mode: MusicMode = 'play'; private ear: Listener | null = null; private wantGolden = false; private hidden = false; private perf = { sfxMs: 0 };
  /** Call from any user gesture; safe to call on every one. */
  unlock(): void {
    if (this.dead) return; if (this.rig) { this.wake(); return; }
    try {
      const AC = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) { this.dead = true; return; }
      const ctx = new AC({ latencyHint: 'interactive' }), b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); b.connect(ctx.destination); b.start(); // some phones only open the output for a sound started inside the gesture
      const g = new Graph(ctx), snd = new Sounds(g); g.out.connect(ctx.destination); const q: ToCore[] = []; let port: ((m: ToCore) => void) | null = null; const send = (m: ToCore) => { if (port) port(m); else q.push(m); };
      const music = new Music(g, send), match = new MatchSound(g, snd, music, () => this.goGolden(), r => setTimeout(() => this.jingle(r), 1500)); this.rig = { ctx, g, music, snd, match, send };
      const nav = globalThis.navigator as Navigator & { deviceMemory?: number }, lite = (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4 || !!globalThis.matchMedia?.('(pointer: coarse)').matches; send({ t: 'init', rate: ctx.sampleRate, lite });
      void this.boot(m => this.recv(m)).then(p => { port = p; for (const m of q) p(m); q.length = 0; }).catch(() => { this.dead = true; });
      if (this.settings) g.volumes(this.settings); if (this.ear) snd.ear = this.ear; g.mode(this.mode); music.intensity = this.I; if (this.court) match.start(this.court); this.sync(); send({ t: 'sfx', group: 'ui' }); send({ t: 'sfx', group: 'match' }); if (this.court) this.place(this.court);
      ctx.onstatechange = () => { if (ctx.state !== 'running') return; music.tick(); }; const wake = () => this.wake(); for (const e of ['pointerdown', 'keydown', 'touchend']) globalThis.addEventListener?.(e, wake, { passive: true }); // calls and alarms leave the context "interrupted" until the next touch
      globalThis.document?.addEventListener('visibilitychange', () => { this.hidden = document.hidden; if (this.hidden) void ctx.suspend().catch(() => {}); else this.wake(); }); setInterval(() => { if (ctx.state === 'running') music.tick(); }, 180); this.wake();
    } catch { this.dead = true; this.rig = null; }
  }
  private wake() { const c = this.rig?.ctx; if (c && !this.hidden && c.state !== 'running' && c.state !== 'closed') void c.resume().catch(() => {}); }
  /** A worker if we can have one; otherwise the same code in small slices on this thread. */
  private async boot(recv: (m: FromCore) => void): Promise<(m: ToCore) => void> {
    const mod = await import('./render/worker.ts');
    const local = () => { const core = new mod.Core(m => recv(m)); let on = false; const pump = () => { const t = performance.now(); let more = true; while (more && performance.now() - t < 4) more = core.step(); on = more; if (more) setTimeout(pump, 6); }; return (m: ToCore) => { core.handle(m); if (!on) { on = true; setTimeout(pump, 0); } }; };
    try {
      const w = new Worker(mod.url, { type: 'module' }), log: ToCore[] = []; let alive = false, alt: ((m: ToCore) => void) | null = null; w.onmessage = e => { alive = true; recv(e.data as FromCore); };
      w.onerror = () => { if (alive || alt) return; alt = local(); for (const m of log) alt(m); log.length = 0; }; // module workers missing or blocked: replay what was asked
      return m => { if (alt) alt(m); else { if (!alive) log.push(m); w.postMessage(m); } };
    } catch { return local(); }
  }
  private recv(m: FromCore) { const r = this.rig; if (!r) return; if (m.t === 'sfx') r.snd.recv(m); else if (m.t === 'sfxDone') this.perf.sfxMs += m.ms; else if (m.t === 'jingle') this.playJingle(m.ch, m.rate); else r.music.recv(m); }
  private muted(id: TrackId) { return !!this.settings?.mutedTracks?.includes(id); }
  private sync() { const r = this.rig, w = this.want; if (!r) return; if (!w) { r.music.stop(); return; } let id: TrackId | undefined = w.kind === 'menu' ? 'menu' : w.id; if (w.kind !== 'preview' && this.muted(id)) id = (w.kind === 'match' && this.court ? COURT_TRACKS[this.court] : TRACKS.map(t => t.id)).find(t => !this.muted(t)); if (id) r.music.play(id, w.kind !== 'match'); else r.music.stop(); }
  applySettings(s: Settings): void { const ch = String(s.mutedTracks) !== String(this.settings?.mutedTracks); this.settings = { ...s, mutedTracks: [...(s.mutedTracks ?? [])] }; this.rig?.g.volumes(s); if (ch) this.sync(); }
  menuMusic(): void { this.court = null; this.rig?.match.stop(); this.setMode('play'); this.want = { kind: 'menu' }; this.sync(); }
  /** A court's own tune first, then its others on rematches. */
  matchMusic(court: CourtId): void { const n = this.rounds[court] ?? 0; this.rounds[court] = n + 1; const list = COURT_TRACKS[court].filter(t => !this.muted(t)), id = list.length ? list[n % list.length] : COURT_TRACKS[court][0]; this.court = court; this.wantGolden = false; this.rig?.match.stop(); this.rig?.match.start(court); this.place(court); this.setMode('play'); this.want = { kind: 'match', id }; this.sync(); }
  private placed: CourtId | null = null;
  private place(c: CourtId) { const r = this.rig; if (!r || this.placed === c) return; this.placed = c; r.snd.drop(n => { const g = groupOf(n); return g !== 'ui' && g !== 'match' && g !== c; }); r.send({ t: 'sfx', group: c }); }
  private goGolden() { if (this.wantGolden || this.want?.kind !== 'match') return; this.wantGolden = true; if (this.muted('golden')) return; this.want = { kind: 'match', id: 'golden' }; this.sync(); }
  stopMusic(): void { this.want = null; this.sync(); }
  setIntensity(v: number): void { this.I = v; if (this.rig) this.rig.music.intensity = v; }
  /** Pause menus and replays: music moves next door. */
  setMode(m: MusicMode): void { if (m === this.mode) return; this.mode = m; this.rig?.g.mode(m); }
  setListener(l: Listener): void { this.ear = l; if (this.rig) this.rig.snd.ear = l; }
  onEvent(e: SimEvent, s: MatchState, c: MatchConfig, l?: Listener): void { if (l) this.setListener(l); const r = this.rig; if (r && r.ctx.state === 'running') r.match.event(e, s, c); }
  update(dt: number, s: MatchState | null, excitement: number, c?: MatchConfig): void { const r = this.rig; if (!r || r.ctx.state !== 'running') return; r.music.tick(); if (this.court) r.match.update(dt, s, excitement, c); }
  ui(n: UiSound): void { const r = this.rig; r?.snd.play(UI(n), { bus: r.g.ui, pri: 5, vary: n === 'move' ? 0.05 : 0 }, 0.02); }
  private jingled = { n: '', t: -9 };
  /** win / lose / draw play by themselves after the final whistle; asking again within a few seconds is ignored. */
  jingle(n: Jingle): void { const t = performance.now() / 1000; if (n === this.jingled.n && t - this.jingled.t < 6) return; this.jingled = { n, t }; this.rig?.send({ t: 'jingle', name: n }); }
  private playJingle(ch: Float32Array[], rate: number) { const r = this.rig; if (!r || r.ctx.state !== 'running') return; const b = r.ctx.createBuffer(2, ch[0].length, rate); ch.forEach((x, i) => b.copyToChannel(x as Float32Array<ArrayBuffer>, i)); const s = r.ctx.createBufferSource(), v = r.ctx.createGain(); s.buffer = b; v.gain.value = 0.8; s.connect(v).connect(r.g.direct); r.g.duck(26, b.duration * 0.8, 0.5); s.start(r.ctx.currentTime + 0.03); }
  /** Jukebox: play one track in full; null puts back whatever was on. */
  preview(id: TrackId | null): void { if (id) { if (this.want?.kind !== 'preview') this.before = this.want; this.want = { kind: 'preview', id }; } else { if (this.want?.kind !== 'preview') return; this.want = this.before; } this.rig?.g.mode(id ? 'play' : this.mode); this.sync(); }
  private before: Want = null;
  /** For the dev overlay and tests: costs so far, and the nodes. */
  debug() { const r = this.rig; return r && { ctx: r.ctx, graph: r.g, music: r.music, sounds: r.snd, track: r.music.id, renderMs: r.music.stats.ms, complete: r.music.stats.complete, late: r.music.stats.late, sfxMs: this.perf.sfxMs, bytes: { cache: r.music.stats.bytes, held: r.music.heldBytes, sfx: r.snd.bytes } }; }
}
export const audio = new Audio();
