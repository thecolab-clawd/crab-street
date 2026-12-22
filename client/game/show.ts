// The director's running order around the football: walk-on, goal, replay, full time. Decides whose camera is live and whether the sim should wait.
import type { ControllerDef, CourtView, MatchConfig, MatchState, SimEvent } from '../../shared/types.ts';
import { Phase } from '../../shared/types.ts';
import { TEAM_SIZE, TICK, attackDir, teamOf } from '../../shared/constants.ts';
import { SUPERS } from '../../shared/content/powerups.ts';
import { type Pose, copyPose, pose } from './cameras.ts';
import { Recorder, readClip, type Clip } from './recorder.ts';
import { celebrate, flyby, group, lineup, netHold, replayAngles, winners, type Shot } from './shots.ts';
import type { Overlay, Plate } from './overlay.ts';
import { clamp, lerp, smoother } from './util.ts';

type Mode = 'play' | 'intro' | 'goal' | 'replay' | 'over';
interface Seg { shot: Shot; from: number; to: number; dur: number; slowAt: number; slowK: number; name: string; }
export interface ShowHooks {
  overlay: Overlay; court(): CourtView; clear(): void;   // clear(): the picture jumps in time, drop trails and particles
  hint(): string; mode(m: 'play' | 'replay'): void; done(): void; // done(): show the results now
  cheer(team: number): void; // confetti over a posed scene
}
const INTRO = { fly: 2.5, line: 1.7 }, INTRO_NET = { fly: 1.2, line: 1.05 };
export class Show {
  mode: Mode = 'intro'; private t = 0; private segs: Seg[] = []; private seg = 0; private head = 0; private clip: Clip | null = null; private best: Clip | null = null; private goalInfo: { team: 0 | 1; scorer: number; assist: number; at: number } | null = null;
  private p = pose(); private from = pose(); private blend = 1; private reel = 0; private replayState: MatchState | null = null; private finished = false; private skipping = false; private evAt = 0; private pending: SimEvent[] = []; private played = false; private lineState: MatchState | null = null; private intro;
  constructor(private cfg: MatchConfig, private online: boolean, private rec: Recorder, private h: ShowHooks, private clone: (s: MatchState, into?: MatchState) => MatchState) { this.intro = online ? INTRO_NET : INTRO; }
  /** True while nobody controls anything: hides player markers and tags. */
  get cinematic() { return this.mode !== 'play' || this.blend < .6; }
  get replaying() { return this.mode === 'replay' || (this.mode === 'over' && !!this.replayState); }
  /** Local matches may keep the sim waiting while the film runs. Online the world never waits for one screen. */
  holds(s: MatchState): boolean {
    if (this.online || this.skipping) return false;
    if (this.mode === 'intro') return s.phaseT >= 30;
    return this.mode === 'replay' || (this.mode === 'goal' && s.phase === Phase.Goal && s.phaseT > 252);
  }
  /** Ask the runner to run the sim quickly through dead time once the film is over. */
  hurry(s: MatchState) { return !this.online && this.mode === 'play' && (s.phase === Phase.Intro || (s.phase === Phase.Goal && this.played)); }
  onEvent(e: SimEvent, s: MatchState) {
    if (e.k === 'over') this.winner = e.id;
    if (e.k === 'goal') { this.goalInfo = { team: e.id === 1 ? 1 : 0, scorer: e.p >= 0 ? e.p : s.ball.last, assist: e.q, at: this.rec.clock }; this.mode = 'goal'; this.t = 0; this.played = false; this.lineState = null; }
    if (e.k === 'kickoff' && this.mode !== 'play' && this.mode !== 'over') this.toPlay(false);
  }
  skip() {
    if (this.h.overlay.wiping) return;
    if (this.mode === 'intro') { this.t = 1e3; return; } if (this.mode === 'over') { if (this.wall > 1.2) this.finish(); return; }
    if (this.mode === 'replay' || (this.mode === 'goal' && this.t > .8 && !this.online)) this.h.overlay.wipe('', this.cfg.teams[this.goalInfo?.team ?? 0].kit, () => this.toPlay(true), .45);
  }
  private toPlay(done: boolean) { this.h.overlay.replay(false, ''); this.h.overlay.names([]); if (this.replayState) { this.h.clear(); this.h.mode('play'); } this.replayState = null; if (this.lineState) { this.lineState = null; this.h.clear(); } this.mode = 'play'; this.blend = 1; this.played = done; }
  /** Which state to draw this frame. */
  state(live: MatchState): MatchState { return this.replayState ?? this.lineState ?? live; }
  /** A named performance for this body, or null to animate it from state. Only ever set while a posed scene is on screen. */
  act(i: number): string | null { return this.lineState && !this.replayState ? this.acts[i] ?? null : null; }
  private acts: (string | null)[] = [];
  /** Events that belong to a replay in progress. */
  events(): SimEvent[] { const e = this.pending; this.pending = []; return e; }
  /** Returns the pose to use instead of the gameplay camera, or null. `scale` in the result slows the drawn world. */
  update(dt: number, live: MatchState, game: Pose): { pose: Pose | null; dt: number } {
    this.t += dt; const o = this.h.overlay; o.bar(this.mode === 'replay' ? this.t * 4 : this.mode === 'intro' ? clamp((this.total - this.t) * 3) : this.replayState ? 1 : 0);
    if (live.phase === Phase.Over && this.mode !== 'over' && this.mode !== 'replay' && !(this.mode === 'goal' && this.t < 2)) { this.mode = 'over'; this.t = 0; this.lineState = null; this.reel = -1; this.finished = false; this.nextReel(live); }
    switch (this.mode) {
      case 'intro': return { pose: this.doIntro(dt, live, game), dt };
      case 'goal': return { pose: this.doGoal(dt, live, game), dt };
      case 'replay': return this.doReplay(dt);
      case 'over': return this.doOver(dt, live);
      default: if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / .9); this.mix(game, smoother(this.blend)); return { pose: this.p, dt }; } return { pose: null, dt };
    }
  }
  private mix(game: Pose, k: number) { this.p.p.lerpVectors(this.from.p, game.p, k); this.p.t.lerpVectors(this.from.t, game.t, k); this.p.fov = lerp(this.from.fov, game.fov, k); this.p.roll = lerp(this.from.roll, game.roll, k); }
  private get total() { return this.intro.fly + this.intro.line * 2; }
  private doIntro(dt: number, live: MatchState, game: Pose): Pose | null {
    const { fly, line } = this.intro, t = this.t; if (t >= this.total) { this.h.overlay.names([]); this.lineState = null; this.mode = 'play'; copyPose(this.from, t > 900 ? game : this.p); this.blend = t > 900 ? 1 : 0; this.h.clear(); return t > 900 ? null : this.p; }
    if (t < fly) { this.lineState = null; flyby(this.h.court())(t, fly, live, this.p); return this.p; }
    const team = (t < fly + line ? 0 : 1) as 0 | 1, u = t - fly - team * line; this.pose(live, team, u); lineup(team)(u, line, this.lineState!, this.p); return this.p;
  }
  /** Stand a team shoulder to shoulder for its portrait. Only the drawing moves; the sim still has them at kick-off. */
  private pose(live: MatchState, team: 0 | 1, _u: number) {
    const s = this.lineState = this.clone(live, this.lineState ?? undefined), d = attackDir(team);
    s.players.forEach((p, i) => { p.vx = p.vz = 0; if (teamOf(i) === team && i < TEAM_SIZE * 2) { const k = i % TEAM_SIZE; p.x = -d * (3 + (k === 1 ? -.35 : 0)); p.z = (k - 1) * 1.28 * d; p.face = d > 0 ? 0 : Math.PI; p.y = 0; } else { p.x = -d * 13; p.z = ((i % 3) - 1) * 5; } });
    s.ball.x = -d * 2.1; s.ball.z = .75; s.ball.owner = -1; this.acts = s.players.map((_, i) => (teamOf(i) === team && i < TEAM_SIZE * 2 ? ['menu', 'taunt', 'wave'][(i + this.cfg.seed) % 3] : null));
  }
  /** The scorer performs, the crowd of bodies round them steps back. The sim is not asked; by the time it matters again there has been a cut. */
  private party(live: MatchState, who: number) {
    const s = this.lineState = this.clone(live), h = s.players[who], team = teamOf(who); h.x = clamp(h.x, -12, 12); h.z = clamp(h.z, -5.6, 5.6); h.vx = h.vz = h.y = 0; const angle = this.angle = [.5, -.5, 1, -1].find(a => Math.abs(h.x + Math.cos(h.face + a) * 5.2) < 14.5 && Math.abs(h.z + Math.sin(h.face + a) * 5.2) < 8) ?? .5; let mates = 0, foes = 0;
    s.players.forEach((p, i) => { if (i === who) return; p.vx = p.vz = 0; if (i >= TEAM_SIZE * 2 && Math.hypot(p.x - h.x, p.z - h.z) > 3) return; const mate = teamOf(i) === team, a = h.face + angle + Math.PI + (mate ? (mates++ % 2 ? .75 : -.75) : (foes++ % 3 - 1) * .55), r = mate ? 1.75 : 4.2; if (!mate && Math.hypot(p.x - h.x, p.z - h.z) > 5) return; p.x = clamp(h.x + Math.cos(a) * r, -14, 14); p.z = clamp(h.z + Math.sin(a) * r, -7.8, 7.8); p.face = Math.atan2(h.z - p.z, h.x - p.x); });
    this.acts = s.players.map((_, i) => (i === who ? this.cfg.lineup[i].celebration : teamOf(i) === team && i < TEAM_SIZE * 2 ? 'fistpump' : 'dejected'));
  }
  /** Full time: winners on the centre spot, everyone else having a think in the background. */
  private podium(live: MatchState, win: number) {
    const s = this.lineState = this.clone(live); s.hazards.length = 0; s.players.forEach((p, i) => { p.vx = p.vz = p.y = 0; const t = teamOf(i), k = i % TEAM_SIZE; if (i >= TEAM_SIZE * 2) return; if (t === win) { p.x = [0, -1.3, -1.3][k]; p.z = [0, 1.9, -1.9][k]; p.face = 0; } else { p.x = -7 - k * 1.3; p.z = (k - 1) * 3.4; p.face = Math.PI + (k - 1) * .5; } });
    Object.assign(s.ball, { x: 1.1, y: .13, z: .9, vx: 0, vy: 0, vz: 0, owner: -1, superT: 0 }); this.acts = s.players.map((_, i) => (teamOf(i) !== win ? 'dejected' : i < TEAM_SIZE * 2 ? this.cfg.lineup[i].celebration : 'wave'));
  }
  /** Name plates during the walk-on. Projected by the runner, which knows the lens. */
  plates(project: (x: number, y: number, z: number, out: { x: number; y: number }) => boolean): Plate[] {
    if (this.mode !== 'intro' || !this.lineState || this.t < this.intro.fly) return []; const { fly, line } = this.intro, team = this.t < fly + line ? 0 : 1, u = this.t - fly - team * line, out: Plate[] = [];
    for (let k = 0; k < TEAM_SIZE; k++) { const i = team * TEAM_SIZE + k, p = this.lineState.players[i], q = { x: 0, y: 0 }; if (!project(p.x, .62, p.z, q)) continue; const human = this.cfg.controllers.find((c: ControllerDef) => c.scope === 'player' && c.body === i && c.team === team), e = this.cfg.lineup[i];
      out.push({ name: human?.name ?? e.name, sub: this.cfg.teams[team].name, x: q.x, y: q.y, show: clamp((u - .08 - k * .11) / .2), ink: human?.color ?? this.cfg.teams[team].kit.primary }); }
    return out;
  }
  private doGoal(_dt: number, live: MatchState, _game: Pose): Pose | null {
    const g = this.goalInfo!, t = this.t, celT = this.online ? 1.5 : 2.4; if (t < .55) return null; // stay on the pitch for the hit itself
    if (t < .95) { netHold(g.team)(t - .55, .4, live, this.p); return this.p; }
    const training = this.cfg.mode === 'training'; if (training) return null;
    const own = teamOf(g.scorer) !== g.team, star = own ? g.team * TEAM_SIZE : g.scorer; // nobody celebrates an own goal except the other lot
    if (!this.lineState) { this.party(live, star); this.h.clear(); this.h.cheer(g.team); }
    celebrate(star, this.angle)(t - .95, celT, this.lineState!, this.p);
    if (t > .95 + celT - .3 && !this.h.overlay.wiping && !this.played) { this.played = true; const kit = this.cfg.teams[g.team].kit; if (!this.prepare(g, live)) { this.toPlay(true); return null; } this.h.overlay.wipe(['Again', 'Slower', 'Look at it', 'Poor Dave'][(live.score[0] + live.score[1] + this.cfg.seed) % 4], kit, () => this.beginReplay(this.clip!, this.online ? this.budget(live) : 0)); }
    return this.p;
  }
  /** Seconds of Goal phase left for an online replay, keeping a wipe's worth in hand. */
  private budget(live: MatchState) { return Math.max(1, (300 - live.phaseT) / TICK - .55); }
  private prepare(g: NonNullable<Show['goalInfo']>, live: MatchState): boolean {
    const c = this.rec.clip(this.rec.clock - g.at + 4.6, live); if (!c) return false; const start = this.rec.clock - g.at; c.goal = Math.max(.2, c.times[c.frames - 1] - start); c.team = g.team; c.scorer = g.scorer; c.assist = g.assist;
    let strike = -1, sup = false; for (const e of c.events) { const t = e.tick / 1000; if (t > c.goal) break; if (e.p === g.scorer && (e.k === 'shot' || e.k === 'super')) { strike = t; sup = e.k === 'super'; } else if (strike < 0 && e.p === g.scorer && (e.k === 'touch' || e.k === 'pass' || e.k === 'lob')) strike = t; }
    c.strike = strike >= 0 ? strike : Math.max(0, c.goal - .8); c.superId = sup ? this.cfg.lineup[g.scorer]?.superId ?? SUPERS[0].id : null;
    // Best goal of the night: spectacle first, then build-up, and a slight preference for the latest.
    const n = (k: string) => c.events.filter(e => e.k === k && e.tick / 1000 < c.goal).length, st = readClip(c, c.strike, this.clone(live)); c.score = (sup ? 3 : 0) + n('nutmeg') * 2.5 + n('skill') * .7 + n('wallpass') * .8 + n('pass') * .3 + Math.abs(attackDir(g.team) * 15 - st.ball.x) * .12 + st.ball.y * 1.6 + .2;
    this.clip = c; if (!this.best || c.score >= this.best.score) this.best = c; return true;
  }
  private beginReplay(c: Clip, budget: number, reel = false) {
    this.h.clear(); this.h.mode('replay'); if (!reel) this.lineState = null; this.replayState = this.clone(c.base); if (!reel) { this.mode = 'replay'; this.t = 0; this.h.overlay.replay(true, this.online ? '' : this.h.hint()); } this.clip = c;
    const A = replayAngles(c, t => readClip(c, t, this.replayState!)), flight = c.goal - c.strike, end = Math.min(c.goal + .55, c.times[c.frames - 1]), a = Math.max(0, c.strike - 1.15), mid = c.strike + Math.min(.32, flight * .6);
    const segs: Seg[] = [{ shot: A[0].shot, from: a, to: mid, dur: 2.5, slowAt: c.strike, slowK: .3, name: 'strike' }];
    if (flight > .42) segs.push({ shot: A[2].shot, from: Math.max(0, c.strike - .12), to: Math.min(end, c.goal + .12), dur: 1.9, slowAt: c.goal, slowK: .5, name: 'rail' });
    segs.push({ shot: A[1].shot, from: Math.max(0, c.goal - Math.min(1, Math.max(.55, flight + .15))), to: end, dur: 2.3, slowAt: c.goal, slowK: .32, name: 'goal' });
    if (budget) { const use = budget > 2.2 ? [segs[0], segs[segs.length - 1]] : [segs[segs.length - 1]], sum = use.reduce((n, s) => n + s.dur, 0); use.forEach(s => { s.dur *= budget / sum; }); if (use.length > 1) use[0].from = Math.max(0, c.strike - .55); this.segs = use; } else this.segs = segs;
    this.seg = 0; this.head = 0; this.evAt = this.segs[0].from; readClip(c, this.evAt, this.replayState);
  }
  /** Playhead speed: quick through the build-up, treacle at the moment that matters. Normalised so every angle takes exactly `dur`. */
  private playhead(s: Seg, u: number): number {
    const w = Math.max(.12, (s.to - s.from) * .16), rate = (t: number) => { const q = (t - s.slowAt) / w; return lerp(1, s.slowK, Math.exp(-q * q)); }; const N = 40; let sum = 0; const cum: number[] = [0];
    for (let i = 0; i < N; i++) { sum += 1 / rate(lerp(s.from, s.to, (i + .5) / N)); cum.push(sum); } const want = clamp(u) * sum; let i = 0; while (i < N - 1 && cum[i + 1] < want) i++; return lerp(s.from, s.to, (i + clamp((want - cum[i]) / (cum[i + 1] - cum[i]))) / N);
  }
  private film(dt: number): { dt: number; end: boolean } {
    const c = this.clip!, s = this.segs[this.seg]; this.head += dt; const was = this.evAt, at = this.playhead(s, this.head / s.dur); readClip(c, at, this.replayState!); for (const e of c.events) { const t = e.tick / 1000; if (t > was && t <= at) this.pending.push(e); } this.evAt = at;
    s.shot(Math.min(this.head, s.dur), s.dur, this.replayState!, this.p); const world = Math.max(0, at - was);
    if (this.head >= s.dur) { if (this.seg + 1 >= this.segs.length) return { dt: world, end: true }; this.seg++; this.head = 0; this.h.clear(); this.evAt = this.segs[this.seg].from; }
    return { dt: world, end: false };
  }
  private doReplay(dt: number): { pose: Pose; dt: number } {
    const r = this.film(dt); if (r.end && !this.h.overlay.wiping && !this.finished) { this.finished = true; this.h.overlay.wipe('', this.cfg.teams[this.goalInfo?.team ?? 0].kit, () => { this.finished = false; this.toPlay(true); }, .5); }
    return { pose: this.p, dt: r.dt };
  }
  private nextReel(live: MatchState) {
    this.reel++; this.t = 0; const had = !!this.replayState; this.replayState = null; if (had) { this.h.clear(); this.h.mode('play'); } if (this.reel === 1 && this.best && this.best !== this.clip) this.beginReplay(this.best, 0, true); void live;
  }
  private doOver(dt: number, live: MatchState): { pose: Pose; dt: number } {
    const win = this.winner >= 0 ? this.winner : live.score[0] === live.score[1] ? (this.goalInfo?.team ?? 0) : live.score[0] > live.score[1] ? 0 : 1; this.wall += dt; if (!this.lineState) { this.podium(live, win); this.h.clear(); this.h.cheer(win); } 
    if (this.replayState) { const r = this.film(dt); if (r.end) { this.finish(); this.nextReel(live); } return { pose: this.p, dt: r.dt }; }
    const k = this.reel % 4, dur = k === 0 ? 3.6 : 3.2; (k === 0 ? group(win) : winners(win, k - 1))(this.t, dur, this.lineState!, this.p); if (this.t >= dur) { this.nextReel(live); if (!this.replayState) this.finish(); } return { pose: this.p, dt };
  }
  private finish() { if (!this.doneSent) { this.doneSent = true; this.h.done(); } }
  private winner = -1; // as the match announced it: after a forfeit the score says something else
  private wall = 0; private doneSent = false; private angle = .6;
}
