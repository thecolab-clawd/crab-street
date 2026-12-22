// Everything that needs three.js, loaded after the menus are already on screen.
import { HalfFloatType, NoToneMapping, WebGLRenderTarget } from 'three';
import type { CourtId, CourtView, MatchConfig, MatchSession, Settings } from '../../shared/types.ts';
import { createCourt, createLocalSession, createStage, loadCharacters, PLAYS, type Stage } from './mods.ts';
import { MenuScene } from './menu.ts';
import { Runner, type RunnerDeps } from './runner.ts';

export type { Runner };
export class Engine {
  readonly stage: Stage; readonly runner: Runner; readonly menu: MenuScene; readonly plays = PLAYS; court: CourtView | null = null; private courtKey = ''; private loading: { key: string; p: Promise<CourtView> } | null = null; private wantMenu = ''; playing = false; private chars: Promise<void> | null = null;
  constructor(readonly canvas: HTMLCanvasElement, deps: RunnerDeps) {
    // Menus need the page to show through the canvas; the stage asks for an opaque one. Same context, one extra flag.
    const get = canvas.getContext.bind(canvas) as (t: string, a?: object) => RenderingContext | null; canvas.getContext = ((t: string, a?: object) => get(t, { ...a, alpha: true, premultipliedAlpha: true })) as typeof canvas.getContext;
    this.stage = createStage(canvas, { ...deps.settings() }); this.menu = new MenuScene(this.stage, () => (this.playing ? null : this.menuCourt())); this.runner = new Runner(this.stage, () => this.court, deps);
  }
  private menuCourt() { return this.wantMenu && this.wantMenu === this.courtKey ? this.court : null; }
  load(progress: (f: number) => void) { return (this.chars ??= loadCharacters(progress)); }
  /** One court lives at a time. Asking again for the same one is free, which makes rematches quick. */
  async setCourt(id: CourtId, time: MatchConfig['time']): Promise<void> {
    const key = `${id}:${time}`; if (key === this.courtKey) return; if (this.loading) { const l = this.loading; await l.p.catch(() => {}); if (key === this.courtKey) return; }
    const p = createCourt(id, time, this.stage); this.loading = { key, p }; try { const v = await p, old = this.court; this.court = v; this.courtKey = key; this.stage.setCourt(v); old?.dispose(); } finally { this.loading = null; }
  }
  showCourt(id: CourtId | null, time: MatchConfig['time'] = 'default') { this.wantMenu = id ? `${id}:${time}` : ''; if (id && !this.playing && this.wantMenu !== this.courtKey) this.setCourt(id, time).then(() => { const k = this.wantMenu; if (k && k !== this.courtKey && !this.playing) this.showCourt(k.split(':')[0] as CourtId, k.split(':')[1] as MatchConfig['time']); }).catch(e => console.error(e)); }
  async startMatch(session: MatchSession, devices: ReadonlyMap<number, string>, progress: (v: number, label: string) => void) {
    const c = session.config; progress(.05, 'Finding the ball'); await this.load(f => progress(.05 + f * .3, 'Lacing up')); await this.setCourt(c.court, c.time); progress(.6, 'Sweeping the court');
    await this.runner.start(session, devices, f => progress(.6 + f * .3, 'Picking teams')); if (this.runner.session !== session) return; // the menu keeps drawing until this point, so the loading card may show people
    this.playing = true; this.menu.clear(); this.stage.resize(); this.runner.fx?.warm(this.runner.views);
    // Compile everything now: a hitch on the loading card is free, a hitch on the first tackle is not.
    this.runner.frame(0); await this.compile(); if (this.runner.session !== session) return; this.stage.render(0); this.runner.fx?.clear(); progress(1, 'Go on then');
  }
  /** three builds different programs for the canvas and for an off-screen target. With post-processing on, the scene is drawn off screen, so it must be compiled that way or the real programs link one by one inside the first draw. */
  private async compile() {
    const r = this.stage.renderer, rt = r.toneMapping === NoToneMapping ? new WebGLRenderTarget(1, 1, { type: HalfFloatType }) : null, old = r.getRenderTarget(); let done: Promise<unknown>;
    r.setRenderTarget(rt); try { done = r.compileAsync(this.stage.scene, this.stage.camera); } finally { r.setRenderTarget(old); }
    await done.catch(() => {}); rt?.dispose();
  }
  local(config: MatchConfig) { return createLocalSession(config, config.controllers.map(c => c.slot)); }
  stopMatch() { this.runner.stop(); this.playing = false; }
  frame(dt: number) {
    if (this.playing) { this.runner.frame(dt); if (this.runner.session) { this.stage.render(dt); if (this.menu.showing) this.menu.frame(dt, true); this.solid(); } } else this.menu.frame(dt);
    if (!this.playing && this.menuCourt()) this.solid();
  }
  /** Effects leave odd alpha behind; in a match the page must never show through. */
  private solid() { const gl = this.stage.renderer.getContext(); this.stage.renderer.setRenderTarget(null); gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); this.stage.renderer.state.buffers.color.reset(); }
  applySettings(s: Settings) { this.stage.applySettings({ ...s }); } // a copy: the stage compares old with new, and the profile edits one object in place
}
