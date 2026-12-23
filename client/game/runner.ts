// Plays any MatchSession: samples input, advances the session, and shows the result. Nothing in here can change the outcome of a match.
import * as THREE from 'three';
import { Act } from '../../shared/types.ts';
import type { Appearance, BallView, Kit, CharacterView, CourtView, MatchSession, MatchState, Settings, SimEvent } from '../../shared/types.ts';
import { Phase } from '../../shared/types.ts';
import { DT, OUTFIELD, PITCH, attackDir, teamOf } from '../../shared/constants.ts';
import type { Stage } from '../render/index.ts';
import type { Hud, HudContext, Project } from '../ui/api.ts';
import type { InputManager } from '../input/types.ts';
import type { AudioPort } from './ports.ts';
import { DRIFT } from '../render/util.ts';
import { Cameras, sending, type Pose } from './cameras.ts';
import { Excitement } from './excitement.ts';
import { Fx } from './fx/index.ts';
import { TimeFeel, crack, rumble, tension } from './feel.ts';
import { beacon, kitted, pickKits } from './kits.ts';
import { addRim, type Rim } from './rim.ts';
import { Thrift } from './thrift.ts';
import { SUPERS } from '../../shared/content/powerups.ts';
import { Overlay } from './overlay.ts';
import { Recorder } from './recorder.ts';
import { Show } from './show.ts';
import { clamp, damp, lerp } from './util.ts';
import { cloneState, createBall, createCharacter, emptyInput } from './mods.ts';

export interface RunnerDeps {
  settings(): Settings; input: InputManager; audio: AudioPort; hud(): Hud | null;
  /** UI wants the controls (pause menu, dialogs). */
  blocking(): boolean;
  /** Celebrations are over: show results. */
  onOver(s: MatchState): void;
  scripted?(slot: number, s: MatchState): ReturnType<typeof emptyInput> | null;
}
const nextFrame = () => new Promise<void>(r => setTimeout(r));
export class Runner {
  readonly cams = new Cameras(); readonly exc = new Excitement(); readonly overlay: Overlay; readonly devices = new Map<number, string>();
  session: MatchSession | null = null; fx: Fx | null = null; views: CharacterView[] = []; ball: BallView | null = null; show: Show | null = null; feel = new TimeFeel(false);
  /** Set by tools to hold one camera still. */
  freeCam: ((cam: THREE.PerspectiveCamera, s: MatchState) => void) | null = null;
  time = 0; paused = false; private posed = false; private rec: Recorder | null = null; private push = 0; private lastOwner = -1; private world = new THREE.Vector3(); private neutral = emptyInput(); private rx = new THREE.Vector3(); private drawn: MatchState | null = null; jsMs = 0; private looks: Appearance[] = []; private rims: Rim[] = []; private kits: [Kit, Kit] | null = null; private teams: MatchSession['config']['teams'] | null = null; private wallAt = -999; private freeAt = 0; private hum = { t: 0 }; private thrift = new Thrift(); private sendBy = -1;
  constructor(readonly stage: Stage, private court: () => CourtView | null, private d: RunnerDeps) { this.overlay = new Overlay(() => d.settings().reducedMotion); }
  get state(): MatchState | null { return this.drawn; }
  /** Bodies are built a few per task so the loading card keeps moving. */
  async start(session: MatchSession, devices: ReadonlyMap<number, string>, progress: (f: number) => void) {
    this.stop(); this.session = session; this.devices.clear(); devices.forEach((v, k) => this.devices.set(k, v)); const c = session.config, q = this.stage.quality, s = session.view(); this.kits = null; this.dress(); this.wallAt = -999; this.sendBy = -1; this.near1 = this.dark = 0; this.struck = 9;
    for (let i = 0; i < s.players.length; i++) { const v = createCharacter(kitted(c.lineup[i].look), c.teams[teamOf(i)].kit, { quality: q, celebration: c.lineup[i].celebration }); this.views.push(v); this.light(i, v); this.looks[i] = c.lineup[i].look; this.stage.scene.add(v.root); progress((i + 1) / (s.players.length + 2)); await nextFrame(); if (this.session !== session) return; }
    this.ball = createBall(c.ball, this.stage); this.stage.scene.add(this.ball.root); const P = this.stage.preset;
    this.fx = new Fx({ scene: this.stage.scene, density: P.particles, shadows: q !== 'low', ghosts: q !== 'low', light: P.lights >= 2, flash: (a, b) => this.stage.flash(a, b) }, c);
    this.rec = new Recorder(s.players.length); this.feel = new TimeFeel(session.online); this.cams.reset(); this.exc.reset(); this.push = 0; this.paused = false;
    this.show = new Show(c, session.online, this.rec, { overlay: this.overlay, court: () => this.court()!, clear: () => { this.fx?.clear(); }, calm: () => this.d.settings().reducedMotion, hint: () => `${this.d.input.glyph('pass', this.devices.get(session.localSlots[0] ?? -1))} skip`, mode: m => this.d.audio.setMode(m), done: () => { if (this.session) this.d.onOver(this.session.view()); }, cheer: t => this.fx?.cheer(t) }, cloneState);
    if (c.mode === 'training') this.show.mode = 'play'; progress(1);
  }
  private inputFor = (slot: number) => {
    const s = this.session!.view(), sc = this.d.scripted?.(slot, s); if (sc) return sc; const dev = this.devices.get(slot); if (!dev || this.d.blocking() || (this.show!.cinematic && s.phase !== Phase.Play && s.phase !== Phase.Kickoff)) return this.neutral;
    const ctl = s.controls.find(k => k.slot === slot), p = ctl && s.players[ctl.body], def = this.session!.config.controllers.find(k => k.slot === slot); const o = { x: 0, y: 0 }; if (p) this.project(p.x, .9, p.z, o);
    return this.d.input.read(dev, { yaw: this.cams.lookYaw, sx: o.x, sy: o.y }, { hasBall: !!ctl && s.ball.owner === ctl.body, scope: def?.scope ?? 'player', superReady: !!ctl && s.heat[teamOf(ctl.body)] >= 100, held: !!p && p.held >= 0 });
  };
  /** World to CSS pixels. */
  project: Project = (x, y, z, out) => { const v = this.world.set(x, y, z).project(this.stage.camera), r = this.stage.renderer.domElement; out.x = (v.x * .5 + .5) * (r.clientWidth || innerWidth); out.y = (-v.y * .5 + .5) * (r.clientHeight || innerHeight); return v.z < 1; };
  skip() { this.show?.skip(); this.d.input.flush(); }
  /** One frame. `dt` is wall time; everything below derives from it, so tools can step the game by hand. */
  frame(dt: number) {
    const ss = this.session, show = this.show, fx = this.fx; if (!ss || !show || !fx || !this.ball || !this.rec) return; const t0 = performance.now(), set = this.d.settings(), scale = this.paused ? 0 : this.feel.update(dt), wdt = dt * scale; this.time += wdt; const { d } = this;
    // 1. Advance. Online the session always gets the real time, whatever the picture is doing.
    const before = ss.view(); if (ss.online) ss.update(dt, this.inputFor); else if (!this.paused && !show.holds(before)) { ss.update(wdt, this.inputFor); for (let i = 0; i < 400 && show.hurry(ss.view()); i++) ss.update(DT, () => this.neutral); }
    if (ss.online) { this.dress(); this.relook(); } const live = ss.view(), events = ss.drain(), c = ss.config; if (!this.paused && !show.replaying) this.rec.push(live, events, wdt);
    for (const e of events) this.event(e, live);
    // 2. The film crew may overrule both the camera and the moment being shown.
    const want = sending(live) && !show.cinematic ? 1 : 0; this.push += (want - this.push) * damp(want ? 5 : 2.2, dt);
    const game = this.cams.update({ state: live, dt: this.paused ? 0 : wdt, local: ss.localSlots, defs: c.controllers, settings: set, aspect: this.stage.camera.aspect, push: set.reducedMotion ? 0 : this.push }), film = show.update(this.paused ? 0 : wdt, live, game, this.paused ? 0 : dt), s = this.drawn = show.state(live), vdt = this.paused ? 0 : film.dt, cam = this.stage.camera, staged = film.pose && !show.onPitch;
    for (const e of show.events()) { fx.onEvent(e, s); this.court()?.onEvent(e); if (e.k === 'shot' || e.k === 'super' || e.k === 'net' || e.k === 'post' || e.k === 'goal') d.audio.onEvent(e.k === 'goal' ? { ...e, k: 'net' } : e, s, c); }
    this.lean(dt, live, game, show.cinematic, set.reducedMotion);
    if (this.freeCam) { this.freeCam(cam, s); cam.updateMatrixWorld(); } else this.cams.apply(cam, film.pose ?? game, dt, set);
    if (live.ball.owner >= 0) this.freeAt = live.tick;
    // 3. Draw state into every view.
    const far = cam.position, fine = { low: 0, medium: 1, high: 3, ultra: 8 }[this.stage.quality], near = this.views.map((_, i) => Math.hypot(far.x - s.players[i].x, far.z - s.players[i].z)), cut = [...near].sort((a, b) => a - b)[Math.max(0, fine - 1)]; // full detail only for the few bodies closest to the lens
    for (let i = 0; i < this.views.length; i++) { const v = this.views[i], p = s.players[i], m = Math.hypot(far.x - p.x, far.y - 1, far.z - p.z) * cam.fov / 40; v.setLod(this.stage.quality === 'low' ? (m < 6 ? 1 : 2) : m < 9 && fine && near[i] <= cut ? 0 : m < 26 ? 1 : 2); const act = show.act(i);
      // A body that fails to pose holds its last one. That is ugly for a moment; ending everybody's match over it would be worse.
      try { if (act) { v.root.position.set(p.x, 0, p.z); v.root.rotation.y = Math.PI / 2 - p.face; v.play(act, vdt, this.time); } else v.update(p, s.ball, vdt, this.time); } catch (e) { if (!this.posed) { this.posed = true; console.error('body', i, 'act', p.act, p.skill, e); } }
      v.root.visible = !show.hidden(i) && (show.replaying || far.y > 3.4 || Math.hypot(far.x - p.x, far.z - p.z) > (staged ? 1.7 : 1.4)); // nobody walks through the lens; a replay has settled that already
      v.drift?.(DRIFT, i * 2); const fl = this.rims[i]?.fill; if (fl) fl.value += ((staged && show.mode !== 'intro' ? .85 : 0) - fl.value) * damp(staged ? 40 : 6, dt); }
    this.windup(live, show.cinematic); if (d.settings().rumble && !this.paused && !show.cinematic) tension(dt, live, d.input, this.devices, this.hum); this.ball.update(s.ball, vdt); const ex = this.exc.update(live, c, dt); if (s.phase === Phase.Over && !show.replaying && !this.paused) fx.confetti(live.score[1] > live.score[0] ? 1 : 0, dt);
    fx.update({ state: s, dt: vdt, camera: cam, settings: set, local: ss.localSlots, views: this.views, cinematic: show.cinematic, blobs: this.stage.quality === 'low' }); this.thrift.update(this.stage.quality, this.court()?.root, [...this.views.map(v => v.root), this.ball.root]); this.court()?.update(this.paused ? 0 : dt, this.time, ex, s);
    this.stage.setFocus(staged && film.pose && show.mode !== 'play' && show.mode !== 'intro' ? this.sharp(cam, s, cam.position.distanceTo(film.pose.t), dt) : 0);
    this.rx.setFromMatrixColumn(cam.matrixWorld, 0); const me = live.controls.find(k => k.slot === ss.localSlots[0]);
    d.audio.setListener({ x: cam.position.x, y: cam.position.y, z: cam.position.z, rx: this.rx.x, rz: this.rx.z, me: ss.localSlots.length === 1 ? me?.body : undefined }); d.audio.setIntensity(ex); d.audio.update(dt, live, ex, c);
    this.overlay.names(show.plates(this.project)); this.overlay.update(this.paused ? 0 : dt);
    const ctx: HudContext = { online: ss.online, ping: ss.ping, status: ss.status, cinematic: show.cinematic }; d.hud()?.update(live, c, ss.localSlots, dt, this.project, ctx); this.jsMs += (performance.now() - t0 - this.jsMs) * .1;
  }
  private event(e: SimEvent, s: MatchState) {
    const ss = this.session!, c = ss.config, { feel, cams, d } = this, mine = (i: number) => i >= 0 && s.controls.some(k => k.body === i && ss.localSlots.includes(k.slot)), near = mine(e.p) || mine(e.q);
    if (!this.show!.replaying) this.fx!.onEvent(e, s); this.court()?.onEvent(e); this.exc.onEvent(e); this.show!.onEvent(e, s); d.audio.onEvent(e, s, c); if (c.mode === 'training' || (e.k !== 'goal' && e.k !== 'super' && e.k !== 'over')) d.hud()?.onEvent(e, s, c, ss.localSlots); else if (e.k === 'super') d.hud()?.learned?.(e, s, c, ss.localSlots); else if (e.k === 'goal') d.hud()?.scored?.(e, s, c);
    // One voice each: the HUD shouts the word, then the film unit names the scorer. A FULL SEND and full time belong to the film unit alone.
    if (d.settings().rumble) rumble(e, s, d.input, this.devices);
    // Hit-stop is short and rare enough to be felt rather than noticed.
    switch (e.k) {
      case 'wall': this.wallAt = s.tick; if (this.near(e, s)) { this.exc.gasp(.4); cams.kick(.3); } break;
      case 'shot': { // Met first time, and best of all off the wall: the one thing in ordinary play that stops the clock.
        const once = s.tick - this.freeAt > 3 && e.p >= 0, off = once && s.tick - this.wallAt < 80; if (once && e.v > .3) { const k = off ? 1 : .35; this.fx!.sweet(s.ball, k); feel.hit(off ? .075 : .045); cams.kick(off ? .8 : .35); cams.shake(off ? .34 : .2); this.exc.gasp(off ? .35 : .12); if (mine(e.p) && d.settings().rumble) crack(d.input, this.devices.get(s.controls.find(k => k.body === e.p)!.slot), k); }
        else { if (e.v > .7) feel.hit(.03); cams.shake(.06 + e.v * .16); } break; }
      case 'super': this.struck = 0; feel.hit(.09); feel.ramp(.32, .22, .4); cams.shake(.65); cams.kick(1); break;
      case 'tackle': if (near) feel.hit(.04); cams.shake(near ? .24 : .06); break; case 'fall': if (near) cams.shake(.16); break;
      case 'nutmeg': feel.hit(.06); feel.ramp(.4, .16, .3); cams.kick(.7); break;
      case 'post': feel.hit(.06); cams.shake(.4); cams.kick(.45); this.exc.gasp(.3); break; case 'save': feel.hit(.04); cams.shake(.25); break; case 'cage': cams.shake(e.v * .12); if (this.near(e, s)) { this.exc.gasp(.45); cams.kick(.35); } break;
      case 'goal': feel.hit(.09); feel.ramp(.35, .28, .3); cams.shake(.85); cams.kick(1); break;
    }
  }
  /** Hit the boards beside or above the goal, off a real shot: everybody breathes in. */
  private near(e: SimEvent, s: MatchState) { return e.v > .45 && Math.abs(e.x) > PITCH.halfL - .7 && Math.abs(e.z) < PITCH.goalHalfW + 1.1 && s.ball.last >= 0 && attackDir(teamOf(s.ball.last)) * e.x > 0 && s.phase === Phase.Play; }
  /** A FULL SEND winds up in a darkened street with the lens leaning in on one man; the boot lands, the street dims round him for a fifth of a second (never to black: a dark screen reads as a fault), and the lights come back with the ball already gone. */
  private near1 = 0; private dark = 0; private struck = 9; private spot = { x: 0, y: 0 };
  private lean(dt: number, s: MatchState, game: Pose, film: boolean, calm: boolean) {
    if (this.paused) return; const i = film || s.phase !== Phase.Play || s.ball.superT > 0 ? -1 : s.players.findIndex((p, k) => p.act === Act.FullSend && s.ball.owner === k), wind = i >= 0 ? clamp(s.players[i].actT / 34) : 0; this.struck += dt;
    this.near1 += ((i >= 0 && !calm ? (this.session!.localSlots.length > 1 ? .12 : .3) : 0) - this.near1) * damp(i >= 0 ? 5 : 3.2, dt); const n = this.near1, b = s.ball; if (n > .002) { game.p.set(lerp(game.p.x, b.x, n), lerp(game.p.y, 1.6, n * .8), lerp(game.p.z, b.z, n)); game.t.set(lerp(game.t.x, b.x, n * 1.6), lerp(game.t.y, .95, n * 1.6), lerp(game.t.z, b.z, n * 1.6)); }
    const want = film ? 0 : i >= 0 ? .36 * wind : this.struck < .2 ? .5 : 0; this.dark += (want - this.dark) * damp(want > this.dark ? 30 : 9, dt); if (this.dark > .01 && (i >= 0 || this.struck < .05)) this.project(b.x, .9, b.z, this.spot); this.overlay.hush(this.dark * (calm ? .5 : 1), this.spot.x, this.spot.y);
  }
  /** The name of a FULL SEND belongs to the wind-up, while there is time to read it, and is gone when the ball goes. */
  private windup(s: MatchState, film: boolean) {
    const i = film || s.phase !== Phase.Play || s.ball.superT > 0 ? -1 : s.players.findIndex((p, k) => p.act === Act.FullSend && s.ball.owner === k); if (i === this.sendBy) return; const c = this.session!.config; this.sendBy = i;
    if (i < 0) { this.overlay.untag(); return; } const d = SUPERS.find(x => x.id === c.lineup[i].superId) ?? SUPERS[0]; this.overlay.tag(d.name, `${c.lineup[i].name.split(' ')[0]}, full send`, d.color, 1.2, true);
  }
  /** Shirts for tonight. The interface reads the same config, so the scoreboard wears them too. */
  private dress() { const c = this.session!.config; if (this.kits && c.teams === this.teams) return; this.kits ??= pickKits(c.teams, c.court); this.teams = c.teams = [{ ...c.teams[0], kit: this.kits[0] }, { ...c.teams[1], kit: this.kits[1] }]; }
  /** Team-coloured edge light; the keepers' black suits need it most. */
  /** What a focus puller would hold: the nearest person near the middle of the picture, else whatever the shot is aimed at. */
  private pulled = 0; private sharp(cam: THREE.PerspectiveCamera, s: MatchState, aim: number, dt: number) {
    let best = 1e9, d = aim; cam.updateMatrixWorld(); for (let i = 0; i < this.views.length; i++) { if (!this.views[i].root.visible) continue; const p = s.players[i], v = this.rx.set(p.x, 1.1, p.z), far = v.distanceTo(cam.position); v.project(cam); if (v.z > 1 || Math.abs(v.x) > .62 || Math.abs(v.y) > .9) continue; const k = far * (1 + Math.abs(v.x)); if (k < best && far < aim * 1.8 + 2) { best = k; d = far; } }
    return this.pulled = this.pulled && Math.abs(this.pulled - d) < 9 ? lerp(this.pulled, d, damp(7, dt)) : d;
  }
  private light(i: number, v: CharacterView) { const r = addRim(v), alt = this.session!.config.time === 'alt'; r.color.value.set(beacon(this.kits![teamOf(i)])).lerp(new THREE.Color('#ffffff'), .25); r.power.value = (i >= OUTFIELD ? 1.25 : .85) * (alt ? 1.35 : 1); this.rims[i] = r; }
  /** Online, people come and go mid-match and bring their own faces. */
  private relook() { const c = this.session!.config; this.views.forEach((v, i) => { const l = c.lineup[i].look; if (l !== this.looks[i]) { this.looks[i] = l; v.setLook(kitted(l), c.teams[teamOf(i)].kit); } }); }
  setPaused(p: boolean) { if (!this.session || this.session.online) return; this.paused = p; this.session.setPaused(p); this.d.audio.setMode(p ? 'paused' : 'play'); }
  stop() {
    this.views.forEach(v => v.dispose()); this.views.length = 0; this.rims.length = 0; this.ball?.dispose(); this.ball?.root.removeFromParent(); this.ball = null; this.fx?.dispose(); this.fx = null; this.show = null; this.rec = null; this.drawn = null; this.overlay.clear(); this.stage.setFocus(0);
    if (this.session) { this.session.leave(); this.session = null; } this.paused = false; this.freeCam = null; this.devices.clear();
  }
}
export const createRunner = (stage: Stage, court: () => CourtView | null, deps: RunnerDeps) => new Runner(stage, court, deps);
export { OUTFIELD, attackDir };
