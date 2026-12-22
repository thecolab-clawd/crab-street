// window.__cs: lets tools and tests drive the game by hand. Loaded only for debug builds or ?dev.
import type { MatchConfig, MatchState, PlayerInput, Settings, SimEvent } from '../../shared/types.ts';
import type { App } from './app.ts';
import { RIG } from './cameras.ts';
import type { SlotDevice } from '../ui/api.ts';
import { makeConfig, type SetupOpts } from '../../shared/setup.ts';
import { step, think, createBrain, emptyInput } from '../../shared/sim/index.ts';

type Script = ((s: MatchState, tick: number) => PlayerInput | null) | Partial<PlayerInput>[];
const full = (p: Partial<PlayerInput> | undefined): PlayerInput => ({ mx: 0, mz: 0, ax: 0, az: 0, buttons: 0, ...p });
export function installDevHook(app: App, settings: () => Settings) {
  let clock = 0; const log: SimEvent[] = []; let tapped: unknown = null;
  const tap = () => { const s = app.engine?.runner.session; if (!s || s === tapped) return; tapped = s; const d = s.drain.bind(s); s.drain = () => { const e = d(); log.push(...e); if (log.length > 4000) log.splice(0, 2000); return e; }; };
  const cs = {
    app, settings, log, makeConfig, rig: RIG, sim: { step, think, createBrain, emptyInput }, get engine() { return app.engine; }, get runner() { return app.engine?.runner; }, get session() { return app.engine?.runner.session ?? null; }, get state() { return app.engine?.runner.session?.view() ?? null; }, get drawn() { return app.engine?.runner.state ?? null; },
    /** Start a match from JSON. `devices` defaults to nothing plugged in: use script() or bots. */
    async start(o: SetupOpts = {}, devices: SlotDevice[] = []) { const c = makeConfig(o); await app.startMatch(c, devices); tap(); app.ui?.matchStarted?.(c, devices, false); return c.id; },
    script(slot: number, f: Script | null) { if (!f) app.script.delete(slot); else if (Array.isArray(f)) { let n = 0; app.script.set(slot, () => full(f[Math.min(n++, f.length - 1)])); } else app.script.set(slot, (s, t) => { const r = f(s, t); return r && full(r); }); },
    /** Stop real time: from now on only step() moves the world. */
    manual(on = true) { app.manual = on; clock ||= performance.now(); },
    /** Advance n frames of `dt`; only the last is drawn unless draw is 'all'. Independent of how long rendering takes. */
    step(n = 1, dt = 1 / 60, draw: 'last' | 'all' | 'none' = 'last') { app.manual = true; clock ||= performance.now(); tap(); const menu = app.engine?.menu, st = app.engine?.stage as { render(dt: number): void } | undefined, r = st?.render.bind(st); let owed = 0; for (let i = 0; i < n; i++) { clock += dt * 1000; if (menu) menu.blind = draw === 'none' || (draw === 'last' && i < n - 1); if (st && (draw === 'none' || (draw === 'last' && i < n - 1))) st.render = d => { owed += d; }; else if (st && r) st.render = d => { r(d + owed); owed = 0; }; try { app.tick(dt, clock); } finally { if (st && r) st.render = r; if (menu) menu.blind = false; } }
       return app.engine?.runner.session?.view().tick ?? 0; },
    /** Step without drawing until fn says stop, or give up after `max` frames. */
    until(fn: (s: MatchState, ev: SimEvent[], cs: unknown) => boolean, max = 3600, dt = 1 / 60) { for (let i = 0; i < max; i++) { const at = log.length; cs.step(1, dt, 'none'); const s = cs.state; if (s && fn(s, log.slice(at), cs)) return i + 1; } return -1; },
    jpeg(q = .86) { app.engine!.frame(0); return app.engine!.canvas.toDataURL('image/jpeg', q); },
    camera(p: { p: number[]; t: number[]; fov?: number } | null) { const r = app.engine?.runner; if (r) r.freeCam = p && (cam => { cam.position.fromArray(p.p); cam.up.set(0, 1, 0); cam.lookAt(p.t[0], p.t[1], p.t[2]); cam.fov = p.fov ?? 40; cam.updateProjectionMatrix(); }); },
    info() { const e = app.engine; if (!e) return null; const m = e.stage.renderer.info; return { ...e.stage.info(), geometries: m.memory.geometries, textures: m.memory.textures, programs: m.programs?.length, js: +(e.runner.jsMs.toFixed(2)), quality: e.stage.quality }; },
  };
  (window as unknown as { __cs: typeof cs }).__cs = cs; return cs;
}
