// The director's running order around the football: walk-on, goal, replay, full time. Decides whose camera is live and whether the sim should wait.
import type { ControllerDef, CourtView, MatchConfig, MatchState, SimEvent } from '../../shared/types.ts';
import { Phase } from '../../shared/types.ts';
import { TEAM_SIZE, TICK, attackDir, teamOf } from '../../shared/constants.ts';
import { SUPERS } from '../../shared/content/powerups.ts';
import { type Pose, copyPose, pose } from './cameras.ts';
import { Recorder, readClip, type Clip } from './recorder.ts';
import { celebrate, flyby, group, lineup, replayAngles, winners, type Shot } from './shots.ts';
import type { Overlay, Plate } from './overlay.ts';
import { clamp, lerp, smoother } from './util.ts';

type Mode = 'play' | 'intro' | 'goal' | 'replay' | 'over';
interface Seg { shot: Shot; from: number; to: number; dur: number; slowAt: number; slowK: number; name: string; bare?: boolean; }
/** How a goal is told, in real seconds: the pitch as it was, then the scorer, then again. */
const GOAL = { hold: .72, run: .8, act: 2.05, runNet: .55, actNet: 1.05 };
/** The scorer's run and where everybody ends up, worked out once at the cut. */
interface Party { who: number; x: number; z: number; dir: number; side: number; run: number; mates: { i: number; at: number; lat: number; back: number }[]; }
const RUN = 4.3, JOIN = 5.4; // m/s
/** For the podium: a signature that ends on the floor, or hides the face, gives way to one you can photograph. */
const PRONE = new Set(['kneeslide', 'worm', 'backflip', 'sheepshear', 'aeroplane', 'crabwalk', 'bow', 'teatime']), STAND = ['fistpump', 'taunt', 'shrug'];
const LINES = ['Dave saw it late.', 'Dave blames the sun.', 'Dave is fine.', 'Not a word from Dave.', 'Dave got a hand to nothing.'];
const first = (n: string) => n.split(' ')[0];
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
  /** Bodies that would only be a shape in the way of this shot. */
  /** On film nobody may stand between the lens and the story: 1 = solid, near 0 = seen through. Ball and scorer are the story. */
  seen(i: number, s: MatchState, lens: { x: number; y: number; z: number }): number {
    if (this.mode !== 'replay' && !this.replayState) return 1; const who = this.clip?.scorer ?? -1; if (i === who) return 1; const p = s.players[i], q = s.players[who]; let d = 9;
    const line = (tx: number, ty: number, tz: number) => { const dx = tx - lens.x, dz = tz - lens.z, L = dx * dx + dz * dz || 1, k = ((p.x - lens.x) * dx + (p.z - lens.z) * dz) / L; if (k < 0 || k > 1 - .35 / Math.sqrt(L) || lerp(lens.y, ty, k) > p.y + 2.1) return; d = Math.min(d, Math.hypot(lens.x + dx * k - p.x, lens.z + dz * k - p.z)); };
    line(s.ball.x, s.ball.y, s.ball.z); if (q) line(q.x, q.y + 1.1, q.z); return lerp(.16, 1, clamp((d - .45) / .35));
  }
  hidden(i: number) { return !!this.replayState && !!this.segs[this.seg]?.bare && i === TEAM_SIZE * 2 + 1 - (this.clip?.team ?? 0);
  }
  /** Ask the runner to run the sim quickly through dead time once the film is over. */
  hurry(s: MatchState) { return !this.online && this.mode === 'play' && (s.phase === Phase.Intro || (s.phase === Phase.Goal && this.played)); }
  onEvent(e: SimEvent, s: MatchState) {
    if (e.k === 'over') this.winner = e.id;
    if (e.k === 'goal') { this.goalInfo = { team: e.id === 1 ? 1 : 0, scorer: e.p >= 0 ? e.p : s.ball.last, assist: e.q, at: this.rec.clock }; this.mode = 'goal'; this.t = 0; this.played = false; this.lineState = null; this.party = null; }
    if (e.k === 'kickoff' && this.mode !== 'play' && this.mode !== 'over') this.toPlay(false);
  }
  skip() {
    if (this.h.overlay.wiping) return;
    if (this.mode === 'intro') { this.t = 1e3; return; } if (this.mode === 'over') { if (this.wall > 1.2 && !this.doneSent) { this.finish(); if (this.replayState) this.nextReel(); } return; }
    if (this.mode === 'replay' || (this.mode === 'goal' && this.t > .8 && !this.online)) this.h.overlay.wipe('', this.cfg.teams[this.goalInfo?.team ?? 0].kit, () => this.toPlay(true), .4);
  }
  private toPlay(done: boolean) { this.h.overlay.replay(false, ''); this.h.overlay.wait(false); if (this.cfg.mode !== 'training') this.h.overlay.untag(); this.h.overlay.names([]); if (this.replayState) { this.h.clear(); this.h.mode('play'); } this.replayState = null; if (this.lineState) { this.lineState = null; this.h.clear(); } this.mode = 'play'; this.blend = 1; this.played = done; }
  /** Which state to draw this frame. */
  state(live: MatchState): MatchState { return this.replayState ?? this.lineState ?? live; }
  /** A named performance for this body, or null to animate it from state. Only ever set while a posed scene is on screen. */
  act(i: number): string | null { return this.lineState && !this.replayState && !this.moving[i] ? this.acts[i] ?? null : null; }
  private acts: (string | null)[] = []; private moving: boolean[] = []; private party: Party | null = null;
  /** Events that belong to a replay in progress. */
  events(): SimEvent[] { const e = this.pending; this.pending = []; return e; }
  /** Returns the pose to use instead of the gameplay camera, or null. `scale` in the result slows the drawn world. */
  update(dt: number, live: MatchState, game: Pose, real = dt): { pose: Pose | null; dt: number } {
    // The goal is told in real seconds: slow motion on the hit must not also slow the storytelling.
    if (this.mode === 'goal' || this.mode === 'over') dt = this.lineState || this.mode === 'over' ? real : dt; this.t += this.mode === 'goal' ? real : dt; const o = this.h.overlay; o.bar(this.mode === 'replay' ? this.t * 4 : this.mode === 'intro' ? clamp((this.total - this.t) * 3) : this.replayState ? 1 : 0);
    if (live.phase === Phase.Over && this.mode !== 'over' && this.mode !== 'replay' && !(this.mode === 'goal' && this.t < 2)) { this.mode = 'over'; this.t = 0; this.lineState = null; this.reel = -1; this.finished = false; this.nextReel(); }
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
    const { fly, line } = this.intro;
    // Online the walk-on waits for whoever is still loading: the server holds the clock at the very start of the intro until everybody is in.
    const waiting = this.online && live.phase === Phase.Intro && live.phaseT < 50 && this.t < 900; if (waiting) { this.t = Math.min(this.t, fly * .8); if (this.t >= fly * .8) this.waited += dt; } this.h.overlay.wait(waiting && this.waited > .7); this.drift += ((waiting ? .17 * Math.sin(this.waited * .35) : 0) - this.drift) * Math.min(1, dt * 3);
    const t = this.t; if (t >= this.total) { this.h.overlay.names([]); this.lineState = null; this.mode = 'play'; copyPose(this.from, t > 900 ? game : this.p); this.blend = t > 900 ? 1 : 0; this.h.clear(); return t > 900 ? null : this.p; }
    if (t < fly) { this.lineState = null; flyby(this.h.court())(clamp(t + this.drift * fly, 0, fly), fly, live, this.p); return this.p; }
    const team = (t < fly + line ? 0 : 1) as 0 | 1, u = t - fly - team * line; this.pose(live, team, u); lineup(team)(u, line, this.lineState!, this.p); return this.p;
  }
  /** Stand a team shoulder to shoulder for its portrait. Only the drawing moves; the sim still has them at kick-off. */
  private pose(live: MatchState, team: 0 | 1, _u: number) {
    const s = this.lineState = this.clone(live, this.lineState ?? undefined), d = attackDir(team);
    s.players.forEach((p, i) => { p.vx = p.vz = 0; if (teamOf(i) === team && i < TEAM_SIZE * 2) { const k = i % TEAM_SIZE; p.x = -d * (3 + (k === 1 ? -.35 : 0)); p.z = (k - 1) * 1.28 * d; p.face = d > 0 ? 0 : Math.PI; p.y = 0; } else { p.x = -d * 13; p.z = ((i % 3) - 1) * 5; } });
    s.ball.x = -d * 2.1; s.ball.z = .75; s.ball.owner = -1; this.acts = s.players.map((_, i) => (teamOf(i) === team && i < TEAM_SIZE * 2 ? ['menu', 'taunt', 'wave'][(i + this.cfg.seed) % 3] : null));
  }
  /** The scorer runs at the lens, two mates come in behind and open up beside him. The sim is not asked; by the time it matters again there has been a cut. */
  private stage(live: MatchState, who: number) {
    const s = this.lineState = this.clone(live), h = s.players[who], team = teamOf(who), run = this.online ? GOAL.runNet : GOAL.run, far = RUN * run + 3.7; let best = -1e9, dir = 0, x0 = h.x, z0 = h.z; const X = 11.6, Z = 6.2; x0 = clamp(x0, -X, X); z0 = clamp(z0, -Z, Z);
    // Any way he likes, as long as there is room to run and room for a camera; rather towards the near side, so the far stand is behind him.
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), over = (d: number, m: number) => Math.max(0, Math.abs(x0 + c * d) - 14.5 + m) + Math.max(0, Math.abs(z0 + n * d) - 8 + m); const v = -over(far, 0) * 3 - over(RUN * run, 1.4) * 4 + n * .9 + Math.cos(a - h.face) * .4 - (Math.abs(c) > .97 ? .3 : 0); if (v > best) { best = v; dir = a; } }
    const mates = [0, 1, 2].map(k => team * TEAM_SIZE + k).filter(i => i !== who).map((i, k) => ({ i, at: run + (k ? .5 : .18), lat: 0, back: k ? .75 : .5 })), sd = (i: number) => -Math.sin(dir) * (s.players[i].x - h.x) + Math.cos(dir) * (s.players[i].z - h.z);
    mates.sort((a, b) => sd(a.i) - sd(b.i)).forEach((m, k) => { m.lat = k ? 1.3 : -1.3; }); // each joins on the side he was already on
    this.party = { who, x: x0, z: z0, dir, side: (live.tick >> 3) % 2 ? 1 : -1, run, mates };
    s.players.forEach((p, i) => { p.vx = p.vz = 0; if (teamOf(i) === team && i < TEAM_SIZE * 2) return; const c = Math.cos(dir), n = Math.sin(dir), u = (p.x - x0) * c + (p.z - z0) * n, v = -(p.x - x0) * n + (p.z - z0) * c; if (u > -2.2 && u < far + 1.5 && Math.abs(v) < 3) { const q = v < 0 ? -1 : 1, b = -3.4 - (i % 3) * .9; p.x = clamp(x0 + c * b - n * q * (2.2 + (i % 3) * .8), -14, 14); p.z = clamp(z0 + n * b + c * q * (2.2 + (i % 3) * .8), -7.8, 7.8); } p.face = dir + (i % 2 ? .7 : -.7); p.y = 0; });
    this.acts = s.players.map((_, i) => (i === who ? this.cfg.lineup[i].celebration : teamOf(i) === team && i < TEAM_SIZE * 2 ? STAND[(i + live.score[0] + live.score[1]) % 2] : i >= TEAM_SIZE * 2 && teamOf(i) === team ? 'wave' : 'dejected'));
  }
  private perform(t: number) {
    const g = this.party!, s = this.lineState!, c = Math.cos(g.dir), n = Math.sin(g.dir); this.moving.length = 0;
    const put = (i: number, along: number, lat: number, v: number, face: number) => { const p = s.players[i]; p.x = clamp(g.x + c * along - n * lat, -14.4, 14.4); p.z = clamp(g.z + n * along + c * lat, -7.95, 7.95); p.vx = c * v; p.vz = n * v; p.y = p.vy = 0; p.face = face; p.charge = 0; p.combo = 0; p.input.mx = v ? c : 0; p.input.mz = v ? n : 0; if (v) { this.moving[i] = true; p.act = 0; p.actT = t * TICK; p.actDur = 0; p.skill = -1; } };
    const end = RUN * g.run; put(g.who, RUN * Math.min(t, g.run), 0, t < g.run ? RUN : 0, g.dir + (t < g.run ? 0 : -g.side * .06));
    // Mates arrive one after the other and stop a little turned in, never so far that the lens loses their faces.
    for (const m of g.mates) { const left = Math.max(0, m.at - t); put(m.i, end - m.back - JOIN * left, m.lat * (1 + .35 * Math.min(1, left)), left > 0 ? JOIN : 0, g.dir - (left > 0 ? 0 : Math.sign(m.lat) * .24)); }
    s.ball.owner = -1;
  }
  /** Full time: winners shoulder to shoulder on the centre spot, on their feet, faces up. Everyone else has a think in the background. */
  private podium(live: MatchState, win: number) {
    const s = this.lineState = this.clone(live); s.hazards.length = 0; this.moving.length = 0; s.players.forEach((p, i) => { p.vx = p.vz = p.y = 0; const t = teamOf(i), k = i % TEAM_SIZE; if (i >= TEAM_SIZE * 2) return; if (t === win) { p.x = [.25, -.3, -.3][k]; p.z = [0, 1.32, -1.32][k]; p.face = [0, -.16, .16][k]; } else { p.x = -7 - k * 1.3; p.z = (k - 1) * 3.4; p.face = Math.PI + (k - 1) * .5; } });
    Object.assign(s.ball, { x: -.95, y: .13, z: .7, vx: 0, vy: 0, vz: 0, owner: -1, superT: 0 }); this.acts = s.players.map((_, i) => { const c = this.cfg.lineup[i]?.celebration; return teamOf(i) !== win ? 'dejected' : i >= TEAM_SIZE * 2 ? 'wave' : PRONE.has(c) ? STAND[i % 3] : c; });
  }
  /** Name plates during the walk-on. Projected by the runner, which knows the lens. */
  plates(project: (x: number, y: number, z: number, out: { x: number; y: number }) => boolean): Plate[] {
    if (this.mode !== 'intro' || !this.lineState || this.t < this.intro.fly) return []; const { fly, line } = this.intro, team = this.t < fly + line ? 0 : 1, u = this.t - fly - team * line, out: Plate[] = [];
    for (let k = 0; k < TEAM_SIZE; k++) { const i = team * TEAM_SIZE + k, p = this.lineState.players[i], q = { x: 0, y: 0 }; if (!project(p.x + attackDir(team) * .5, 0, p.z, q)) continue; const human = this.cfg.controllers.find((c: ControllerDef) => c.scope === 'player' && c.body === i && c.team === team), e = this.cfg.lineup[i];
      out.push({ name: human?.name ?? e.name, sub: k === 1 ? this.cfg.teams[team].name : '', x: q.x, y: q.y, show: clamp((u - .08 - k * .11) / .2), ink: human?.color ?? this.cfg.teams[team].kit.primary }); }
    return out;
  }
  private doGoal(_dt: number, live: MatchState, _game: Pose): Pose | null {
    const g = this.goalInfo!, t = this.t, o = this.h.overlay; if (t < GOAL.hold || this.cfg.mode === 'training') return null; // stay on the pitch: ball, net and crowd have the picture to themselves
    const own = teamOf(g.scorer) !== g.team, star = own ? g.team * TEAM_SIZE : g.scorer, run = this.online ? GOAL.runNet : GOAL.run, dur = run + (this.online ? GOAL.actNet : GOAL.act); // nobody celebrates an own goal except the other lot
    if (!this.party) {
      this.stage(live, star); this.h.clear(); this.h.cheer(g.team); const name = (i: number) => first(this.cfg.lineup[i]?.name ?? ''), sum = live.score[0] + live.score[1], T = this.cfg.teams;
      o.tag(own ? 'Own goal' : name(star), own ? `${name(g.scorer)} would like that back` : `${g.assist >= 0 ? `From ${name(g.assist)}. ` : ''}${LINES[sum % LINES.length]}`, T[g.team].kit.primary, dur - .1);
    }
    this.perform(t - GOAL.hold); celebrate(star, this.party!.dir, this.party!.side, run)(t - GOAL.hold, dur, this.lineState!, this.p);
    if (t > GOAL.hold + dur - .2 && !o.wiping && !this.played) { this.played = true; if (!this.prepare(g, live)) { this.toPlay(true); return null; } o.wipe('', this.cfg.teams[g.team].kit, () => this.beginReplay(this.clip!, this.online ? this.budget(live) : 0), .42); }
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
    this.h.clear(); this.h.mode('replay'); if (!reel) this.lineState = null; this.replayState = this.clone(c.base); if (!reel) { this.mode = 'replay'; this.t = 0; this.h.overlay.replay(true, this.online ? '' : this.h.hint()); } else this.h.overlay.replay(true, '', 'Goal of the match'); this.clip = c;
    const A = Object.fromEntries(replayAngles(c, t => readClip(c, t, this.replayState!)).map(x => [x.name, x])), flight = c.goal - c.strike, end = Math.min(c.goal + .55, c.times[c.frames - 1]), a = Math.max(0, c.strike - 1.05), mid = c.strike + Math.min(.34, flight * .6);
    const segs: Seg[] = [{ ...A.strike, from: a, to: mid, dur: 2.3, slowAt: c.strike, slowK: .28 }];
    if (flight > .3) segs.push({ ...(c.superId && flight > .55 ? A.rail : A.face), from: Math.max(0, c.strike - .22), to: Math.max(c.strike + .1, c.goal - .05), dur: 1.5, slowAt: c.strike + .04, slowK: .4 });
    segs.push({ ...A.goal, from: Math.max(0, c.goal - clamp(flight * .8, .42, .85)), to: end, dur: 2, slowAt: c.goal, slowK: .3 });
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
    const r = this.film(dt); if (r.end && !this.h.overlay.wiping && !this.finished) { this.finished = true; this.h.overlay.wipe('', this.cfg.teams[this.goalInfo?.team ?? 0].kit, () => { this.finished = false; this.toPlay(true); }, .42); }
    return { pose: this.p, dt: r.dt };
  }
  private nextReel() {
    this.reel++; this.t = 0; const had = !!this.replayState; this.replayState = null; this.h.overlay.replay(false, ''); if (had) { this.h.clear(); this.h.mode('play'); }
    // The best goal gets its own moment between the podium and the results. Never behind them, where nobody can see it.
    if (this.reel === 1 && !this.doneSent && this.best && this.best !== this.clip) this.beginReplay(this.best, 0, true);
  }
  private doOver(dt: number, live: MatchState): { pose: Pose; dt: number } {
    const win = this.winner >= 0 ? this.winner : live.score[0] === live.score[1] ? (this.goalInfo?.team ?? 0) : live.score[0] > live.score[1] ? 0 : 1; this.wall += dt;
    if (!this.lineState) { this.podium(live, win); this.h.clear(); this.h.cheer(win); const T = this.cfg.teams; this.h.overlay.tag(`${T[0].short} ${live.score[0]} \u2013 ${live.score[1]} ${T[1].short}`, `${T[win].name}${this.winner >= 0 && live.score[win] <= live.score[1 - win] ? ', by default' : ''}`, T[win].kit.primary, 4.1); }
    if (this.replayState) { const r = this.film(dt); if (r.end) { this.finish(); this.nextReel(); } return { pose: this.p, dt: r.dt }; }
    const k = this.reel % 4, dur = k === 0 ? 4.2 : 3.2; (k === 0 ? group(win) : winners(win, k - 1))(this.t, dur, this.lineState!, this.p); if (this.t >= dur) { this.nextReel(); if (!this.replayState) this.finish(); } return { pose: this.p, dt };
  }
  private finish() { if (!this.doneSent) { this.doneSent = true; this.h.done(); } }
  private winner = -1; // as the match announced it: after a forfeit the score says something else
  private wall = 0; private doneSent = false; private waited = 0; private drift = 0;
}
