// The app the interface talks to. Light on purpose: the 3D arrives later, through Engine.
import type { MatchConfig, MatchSession, PlayerInput, MatchState, Settings, Team } from '../../shared/types.ts';
import { HEAT_MAX } from '../../shared/constants.ts';
import type { AppApi, SlotDevice, StageShot, UiHandle } from '../ui/api.ts';
import type { InputManager } from '../input/types.ts';
import { audio } from '../audio/index.ts';
import type { OnlineClient } from '../net/index.ts';
import type { Engine } from './engine.ts';
import { wireFacecam, type FacecamGlue } from '../rtc/glue.ts';

export class App implements AppApi {
  ui: UiHandle | null = null; engine: Engine | null = null; manual = false; readonly script = new Map<number, (s: MatchState, tick: number) => PlayerInput | null>();
  private boot: Promise<Engine> | null = null; private shot: StageShot | null = null; private wantCourt: [Parameters<AppApi['showCourt']>[0], MatchConfig['time']] = [null, 'default']; private token = 0; private last: { config: MatchConfig; devices: SlotDevice[] } | null = null; private lastT = 0; private bg = 0; private onlineFor: MatchSession | null = null; private dead = false; private over: MatchState | null = null;
  readonly audio = audio; readonly cam: FacecamGlue; readonly facecam: AppApi['facecam'];
  constructor(readonly input: InputManager, private getSettings: () => Settings, readonly online: OnlineClient) { this.cam = wireFacecam(online, { toast: (m, c) => this.ui?.toast(m, c), targetFps: () => this.getSettings().fpsCap || 60 }); this.facecam = this.cam.api; online.inputDelay = !!getSettings().inputDelay; }
  /** Fetch and start the 3D. Menus work without it, so nobody waits for this unless they press Play very quickly. */
  load(): Promise<Engine> {
    return (this.boot ??= (async () => {
      this.ui?.progress(.08, 'Unlocking the gate'); const { Engine } = await import('./engine.ts'); this.ui?.progress(.35, 'Chalking the lines');
      const e = new Engine(document.getElementById('game') as HTMLCanvasElement, { settings: this.getSettings, input: this.input, audio, hud: () => this.ui?.hud ?? null, blocking: () => this.ui?.blocking ?? false, onOver: s => { this.over = s; }, scripted: (slot, s) => this.script.get(slot)?.(s, s.tick) ?? null });
      await e.load(f => this.ui?.progress(.35 + f * .6, 'Waking the team')); this.engine = e; e.menu.show(this.shot); e.showCourt(...this.wantCourt); this.ui?.progress(1, 'Ready'); return e;
    })().catch(err => { this.boot = null; console.error(err); this.fail(err); throw err; }));
  }
  private fail(err: unknown) { const m = String((err as Error)?.message ?? err); this.ui?.fatal(/webgl|context/i.test(m) ? 'This browser cannot start the 3D. Turn on hardware acceleration, or try another browser.' : /import|fetch|load/i.test(m) ? 'Part of the game did not download. Check the connection and reload.' : 'Something broke getting the match ready. Not Dave this time.'); }
  /* ---------------------------------------------- matches */
  async startMatch(config: MatchConfig, devices: SlotDevice[]) { this.last = { config, devices }; await this.begin(e => e.local(structuredClone(config)), devices); }
  private async begin(make: (e: Engine) => MatchSession, devices: SlotDevice[]) {
    const mine = ++this.token; try {
      const e = await this.load(); if (mine !== this.token) return; e.stopMatch(); const session = make(e); await e.startMatch(session, new Map(devices.map(d => [d.slot, d.deviceId])), (v, l) => this.ui?.progress(v, l)); if (mine !== this.token) { e.stopMatch(); return; }
      this.input.setActive(devices.map(d => d.deviceId)); this.input.flush(); audio.matchMusic(session.config.court);
    } catch (err) { console.error(err); this.engine?.stopMatch(); this.fail(err); throw err; }
  }
  /** Online matches start when the server says so. */
  private async watchOnline() {
    const s = this.online.session; if (s === this.onlineFor) return; this.onlineFor = s; if (!s) return; const last = this.input.last().id, dev: SlotDevice[] = s.localSlots.map(slot => ({ slot, deviceId: last === 'kb2' ? 'kb1' : last }));
    this.online.loading(true);
    try { await this.begin(() => s, dev); if (this.onlineFor === s) this.ui?.matchStarted(s.config, dev, true); } catch { /* already shown */ } finally { if (this.onlineFor === s) this.online.loading(false); }
  }
  /** Outside the frame, because the interface may tear the match down from in here. */
  private finish() { const s = this.over, c = this.engine?.runner.session?.config; const net = !!this.engine?.runner.session?.online; if (s && net && this.online.state?.phase === 'playing') return; /* the server is still showing full time and would ignore a rematch vote */ this.over = null; if (s && c) { this.ui?.matchOver(s, c); if (net) this.cam.results(s, c); } }
  pause() { this.engine?.runner.setPaused(true); }
  resume() { this.input.flush(); this.engine?.runner.setPaused(false); }
  restart() { const l = this.last; if (l) void this.startMatch({ ...l.config, seed: (l.config.seed * 48271 + 11) >>> 1 }, this.devicesNow(l.devices)).catch(() => {}); }
  private devicesNow(d: SlotDevice[]) { const m = this.engine?.runner.devices; return m ? d.map(x => ({ slot: x.slot, deviceId: m.get(x.slot) ?? x.deviceId })) : d; }
  /** Back to the menus. Walking away from a running room or its results gives up the seat too, or the others get a ghost and the next match opens on top of the menu. Going back to the lobby keeps it. */
  quit() { const room = this.online.state?.phase; if (room === 'results' || room === 'starting' || room === 'playing') this.online.leave(); this.token++; this.engine?.stopMatch(); this.input.setActive([]); this.input.flush(); audio.menuMusic(); this.engine?.menu.show(this.shot); this.engine?.showCourt(...this.wantCourt); }
  endMatch() { this.token++; this.engine?.stopMatch(); this.input.setActive([]); audio.menuMusic(); this.engine?.menu.show(this.shot); }
  setSlotDevice(slot: number, deviceId: string | null) {
    const r = this.engine?.runner, ss = r?.session; if (!r || !ss) return; if (deviceId) { for (const [k, v] of r.devices) if (v === deviceId && k !== slot) r.devices.delete(k); r.devices.set(slot, deviceId); this.input.flush(deviceId); } else r.devices.delete(slot);
    ss.setSlotActive(slot, !!deviceId); this.input.setActive([...r.devices.values()]);
  }
  fillHeat(team: Team) { const ss = this.engine?.runner.session as (MatchSession & { state?: MatchState }) | null; if (ss && !ss.online) (ss.state ?? ss.view()).heat[team] = HEAT_MAX; }
  /* ---------------------------------------------- menu backdrop */
  showCharacters(shot: StageShot | null) { this.shot = shot; const e = this.engine; if (e && (!e.playing || !shot || e.runner.show?.mode === 'over')) e.menu.show(shot); }
  showCourt(id: Parameters<AppApi['showCourt']>[0], time: MatchConfig['time'] = 'default') { this.wantCourt = [id, time]; this.engine?.showCourt(id, time); }
  previewCelebration(key: string, name: string) { this.engine?.menu.celebrate(key, name); }
  settingsChanged(s: Settings) { this.online.inputDelay = !!s.inputDelay; audio.applySettings(s); this.engine?.applySettings(s); }
  /* ---------------------------------------------- frame loop */
  run() {
    const loop = (now: number) => { requestAnimationFrame(loop); if (this.manual || this.dead) return; const cap = this.getSettings().fpsCap; if (cap && now - this.lastT < 1000 / cap - 2) return; const dt = Math.min(.1, Math.max(0, (now - this.lastT) / 1000)); this.lastT = now; this.tick(dt, now); }; requestAnimationFrame(loop);
    // No frames arrive in a hidden tab. A local match waits; an online one keeps listening so it is current on return.
    document.addEventListener('visibilitychange', () => { clearInterval(this.bg); const r = this.engine?.runner; if (!document.hidden) {
        this.lastT = performance.now(); // coming back to a local match: land on the pause menu, not in the middle of a tackle
        if (this.engine?.playing && r?.session && !r.session.online && r.show?.mode !== 'over' && !this.ui?.blocking) this.ui?.pause?.(); return; } if (r?.session?.online) { let t = performance.now(); this.bg = window.setInterval(() => { const n = performance.now(); r.session?.update((n - t) / 1000, () => ({ mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 })); t = n; }, 200); } });
  }
  tick(dt: number, now: number) {
    try {
      this.input.update(now); const r = this.engine?.runner, filming = this.engine?.playing && r?.show && r.show.mode !== 'play' && !(this.ui?.blocking); if (filming && this.input.menuEvents().some(e => e.k === 'ok' && !e.repeat)) r!.skip();
      this.ui?.update(dt); void this.watchOnline(); this.engine?.frame(dt); this.cam.frame(dt, !!r?.show?.replaying && !this.ui?.blocking); this.finish(); if (!this.engine?.playing) audio.update(dt, null, .1);
    } catch (e) { this.dead = !this.manual; console.error(e); if (this.manual) throw e; this.ui?.fatal('Something broke mid-match. The score did not count, luckily for someone.'); this.online.leave(); this.quit(); setTimeout(() => { this.dead = false; }, 100); }
  }
}
