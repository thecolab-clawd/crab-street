// Turns what happens in a match into sound: events, footsteps, FULL SENDs, the crowd and the place.
import { Act, Phase, type CourtId, type MatchConfig, type MatchState, type SimEvent } from '../../shared/types.ts';
import { OUTFIELD, PITCH, teamOf } from '../../shared/constants.ts';
import { POWERUPS, SUPERS } from '../../shared/content/powerups.ts'; import { SKILLS } from '../../shared/content/skills.ts';
import type { Graph } from './graph.ts'; import type { Music } from './music.ts'; import type { Loop, Sounds } from './sounds.ts'; import type { TrackId } from './tracklist.ts';
const SURF: Record<CourtId, 'C' | 'T' | 'B'> = { krd: 'C', bluff: 'T', mill: 'B' };
const AMB: Record<CourtId, string> = { krd: 'amCity', bluff: 'amSea', mill: 'amMill' };
const SKILL: Record<string, string> = { stepover: 'skStep', rollL: 'skRoll', rollR: 'skRoll', dragback: 'skRoll', panna: 'skSnap', elasticoL: 'skSnap', elasticoR: 'skSnap', rainbow: 'skScoop', roulette: 'skSpin', croquetaL: 'skSnap', croquetaR: 'skSnap', sombrero: 'skScoop', hocus: 'skSnap', atw: 'skScoop', heelflick: 'skSnap', fakeshot: 'skFake' };
const FLIGHT: Record<string, string> = { comet: 'flComet', taniwha: 'flUndertow', fantail: 'flFantail', silver: 'flCloud', neon: 'flNeon', yarn: 'flYarn' };
const POWER: Record<string, string> = { flatwhite: 'pwFlatwhite', gumboot: 'pwGumboot', magnet: 'pwMagnet', jandal: 'pwJandal', pavlova: 'pwPavlova', teabreak: 'pwTea', sheep: 'pwSheep', hightops: 'pwHightops' };
const HAZARD: Record<string, string> = { jandal: 'jandalHit', pavlova: 'slip', sheep: 'bleat' };
/** Minor-pentatonic home note of each track, so tuned effects land in key. */
const HOME: Record<TrackId, number> = { menu: 4, krd: 5, bluff: 9, mill: 2, dnb: 7, dairy: 0, party: 9, golden: 2 };
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24], near = (d: number) => ((d + 6) % 12 + 12) % 12 - 6;
export class MatchSound {
  court: CourtId | null = null; private cfg: MatchConfig | null = null; private stride: number[] = []; private foot: Act[] = []; private flight: Loop | null = null; private beds: { l: Loop; k: string }[] = []; private ex = 0; private shotT = -99; private shotBy = -1; private nextAmb = 4; private nextChant = 14; private wound = -1; private supOn = false; private time = 0; private tick = -1; private oohT = -9; private bedCourt = '';
  constructor(private g: Graph, private snd: Sounds, private music: Music, private golden: () => void, private result: (r: 'win' | 'lose' | 'draw') => void) {}
  private key(from: number) { return Math.pow(2, near(HOME[this.music.id ?? 'menu'] - from) / 12); }
  start(court: CourtId) { this.court = court; this.cfg = null; this.ex = 0.15; this.nextChant = 14; this.supOn = false; this.wound = -1; }
  stop() { this.court = null; for (const b of this.beds) this.snd.end(b.l, 0.4); this.beds = []; this.bedCourt = ''; if (this.flight) this.snd.end(this.flight); this.flight = null; }
  private crowd(n: string, gain = 1, gap = 0.6, at?: number) { return this.snd.play(n, { gain, bus: this.g.crowd, vary: 0.05, pri: 3, at }, gap); }
  private ooh(gain: number) { if (this.time - this.oohT < 0.9) return; this.oohT = this.time; this.crowd('crOoh', gain); }
  event(e: SimEvent, s: MatchState, c: MatchConfig) {
    this.cfg = c; const S = SURF[c.court], P = this.snd, me = P.ear.me, mine = me !== undefined && e.p === me, v = Math.max(0, Math.min(1, e.v)), at = { x: e.x, y: e.y, z: e.z }, own = mine ? 1.25 : 1, hit = (n: string, gain: number, o = {}, gap = 0.03) => P.play(n, { ...at, gain: gain * own, pri: 2, ...o }, gap);
    switch (e.k) {
      case 'whistle': hit('whistle', 1, { pri: 4 }, 0.4); break;
      case 'kickoff': this.crowd('crCheer', 0.55); break;
      case 'touch': hit('touch' + S, 0.55 + 0.6 * v, { rate: 0.95 + 0.12 * v }, 0.05); break;
      case 'pass': hit('pass', 0.65 + 0.5 * v, { rate: 0.94 + 0.12 * v }); break;
      case 'lob': hit('lob', 0.75 + 0.4 * v); break;
      case 'shot': { const a = s.players[e.p]?.act, vol = a === Act.Volley || a === Act.Bicycle; this.shotT = this.time; this.shotBy = e.p; hit(a === Act.Header ? 'header' : vol ? 'volley' : 'shot', 0.6 + 0.55 * v, { pri: 4, rate: 1.06 - 0.1 * v }); if (v > 0.55 || vol) this.g.duck(2.5, 0.12); break; }
      case 'super': if (s.ball.superT > 0) this.launch(s); else this.windup(e.p, s); break;
      case 'superReady': { const us = me === undefined || teamOf(me) === (e.p >= 0 ? teamOf(e.p) : e.id); P.play('heat', { gain: us ? 1 : 0.4, rate: this.key(5), vary: 0, pri: 4 }, 0.5); break; }
      case 'bounce': hit('bounce' + S, 0.25 + 0.9 * v, { rate: 0.92 + 0.14 * v }, 0.06); break;
      case 'wall': hit('wall', 0.35 + 0.8 * v, { rate: 0.92 + 0.12 * v }, 0.06); this.miss(e, false); break;
      case 'cage': hit('cage', 0.35 + 0.8 * v, { rate: 0.94 + 0.1 * v }, 0.08); this.miss(e, true); break;
      case 'post': hit('post', 0.7 + 0.4 * v, { pri: 5 }, 0.1); this.g.duck(5, 0.25); this.ooh(1.25); break;
      case 'net': hit('net', 0.7 + 0.4 * v, { pri: 4 }, 0.2); break;
      case 'goal': this.goal(e, me); break;
      case 'save': hit('save', 0.8 + 0.3 * v, { pri: 4 }); this.g.duck(3, 0.2); this.ooh(0.95); break;
      case 'catch': hit('catch', 0.9); break;
      case 'tackle': if (v === 0 && e.q < 0) { hit('skFake', 0.5); break; } hit('tackle', 0.75 + 0.4 * v, { pri: 3 }); if (v > 0.7) this.crowd('crOi', 0.5, 2); break;
      case 'slide': hit('slide' + S, 0.9, { pri: 2 }, 0.2); break;
      case 'fall': hit('fall', 0.65 + 0.5 * v, { pri: 3 }, 0.1); break;
      case 'shove': hit('shove', 0.9, {}, 0.1); break;
      case 'skill': hit(SKILL[SKILLS[e.id]?.id] ?? 'skStep', 1, { pri: 3 }, 0.08); break;
      case 'nutmeg': hit('nutmeg', 1.1, { pri: 5, vary: 0.015 }, 0.2); this.g.duck(6, 0.55); this.oohT = this.time; this.crowd('crMeg', 1.1); break;
      case 'combo': { const n = Math.max(1, Math.round(e.v) || s.players[e.p]?.combo || 1), k = PENTA[Math.min(PENTA.length - 1, n - 1)]; hit('combo', 0.75 + 0.05 * Math.min(6, n), { rate: this.key(0) * Math.pow(2, k / 12), vary: 0, pri: 3 }); if (n === 4) this.crowd('crOoh', 0.6, 2); if (n >= 6) this.crowd('crCheer', 0.8, 3); break; }
      case 'wallpass': hit('combo', 0.6, { rate: this.key(0) * 1.498, vary: 0 }); break;
      case 'pickup': hit('pickup', mine ? 1 : 0.6, { pri: 3 }); break;
      case 'power': hit(POWER[POWERUPS[e.id]?.id] ?? 'pickup', 1, { pri: 4 }, 0.4); break;
      case 'hazard': hit(HAZARD[POWERUPS[e.id]?.id] ?? 'slip', 0.5 + 0.5 * v, { pri: 3 }, 0.15); if (POWERUPS[e.id]?.id !== 'sheep' && v > 0.6) this.ooh(0.6); break;
      case 'tea': hit('pwTea', 1, { pri: 4 }, 2.5); this.crowd('crGroan', 0.5, 2); break;
      case 'bark': hit('call', mine ? 1 : 0.7, {}, 0.25); break;
      case 'emote': hit('emote', 1, {}, 0.3); if (Math.random() < 0.4) this.crowd('crHey', 0.6, 2); break;
      case 'swap': P.play('uiMove', { gain: 0.8, bus: this.g.ui }, 0.05); break;
      case 'over': P.play('whistleLong', { pri: 5, vary: 0 }, 2); this.crowd('crCheer', 1); this.crowd('crApplause', 1.1); this.g.duck(9, 2, 0.8); this.result(e.id < 0 ? 'draw' : me === undefined || teamOf(me) === e.id ? 'win' : 'lose'); break;
    }
  }
  private miss(e: SimEvent, high: boolean) { if (this.time - this.shotT > 1.3 || Math.abs(e.x) < PITCH.halfL - 1.6) return; const wide = Math.abs(e.z) - PITCH.goalHalfW; this.shotT = -99; if (wide < 1.5 && e.y < PITCH.goalH + 1.2) this.ooh(1); else if (high || wide > 3) this.crowd('crGroan', 0.75, 1.2); }
  private goal(e: SimEvent, me?: number) {
    const against = me !== undefined && teamOf(me) !== e.id; this.g.sweep(false); this.g.duck(11, Math.max(0.1, this.music.grid(1, 0.05) - this.g.ctx.currentTime), 0.02); this.music.goal(); this.g.duckBeds(5, 1.6);
    this.crowd('crRoar', against ? 0.75 : 1.1, 1); this.crowd(against ? 'crGroan' : 'crCheer', 0.9, 0.5); this.crowd('crApplause', 0.9, 2, this.g.ctx.currentTime + 1.7); this.ex = 1; this.nextChant = Math.min(this.nextChant, 7);
  }
  private windup(p: number, s: MatchState) { if (this.wound === p) return; this.wound = p; const q = s.players[p]; this.snd.play('windup', { x: q?.x ?? 0, z: q?.z ?? 0, gain: 1.1, vary: 0, pri: 5 }, 0.3); this.g.sweep(true); this.g.duckBeds(6, 0.5); this.crowd('crOoh', 0.5, 1); }
  private launch(s: MatchState) {
    if (this.supOn) return; this.supOn = true; this.wound = -1; const b = s.ball, id = this.cfg?.lineup[b.superBy]?.superId ?? SUPERS[0].id; this.snd.play('launch', { x: b.x, z: b.z, gain: 1.15, pri: 6, vary: 0.02 }, 0.3); this.shotT = this.time; this.shotBy = b.superBy;
    this.g.duck(8, 0.1, 0.12); this.g.sweep(false, this.music.grid(0.5, 0.01)); // the low end comes back on the half beat, just behind the boot
    if (this.flight) this.snd.end(this.flight); this.flight = this.snd.loop(FLIGHT[id] ?? 'flComet', this.g.sfx, 0, 1, true);
  }
  update(dt: number, s: MatchState | null, excitement: number, cfg?: MatchConfig) {
    if (cfg) this.cfg = cfg; this.time += dt; const sdt = s ? Math.max(0, Math.min(0.1, (s.tick - this.tick) / 60)) : 0; if (s) this.tick = s.tick; /* feet move with the match clock: none while paused, slow in slow motion */ const c = this.cfg, court = c?.court ?? this.court; if (!s || !court) return; const S = SURF[court], t = this.g.ctx.currentTime, wet = court === 'krd' && c?.time === 'alt';
    if (s.golden && s.phase !== Phase.Over) this.golden();
    // Feet: one step per stride length, both quieter and shorter at a jog.
    for (let i = 0; i < s.players.length; i++) {
      const p = s.players[i], sp = Math.hypot(p.vx, p.vz), run = p.act === Act.Run || p.act === Act.Stumble || p.act === Act.KeeperReady; if (run && sdt > 0 && p.y < 0.08 && sp > 0.9) { this.stride[i] = (this.stride[i] ?? Math.random()) + sp * sdt / (0.62 + sp * 0.115); if (this.stride[i] >= 1) { this.stride[i] -= 1; if (this.stride[i] > 1) this.stride[i] = 0; const g = (0.35 + sp * 0.085) * (i === this.snd.ear.me ? 1.2 : 0.8); this.snd.play(wet ? 'stepWet' : 'step' + S, { x: p.x, z: p.z, gain: g, vary: 0.07, pri: 0 }, 0.025); } }
      if (this.foot[i] === Act.Run && p.act !== Act.Run && p.act !== Act.Pass && sp > 4 && i < OUTFIELD && S !== 'T' && Math.random() < 0.35) this.snd.play('squeak', { x: p.x, z: p.z, gain: S === 'B' ? 1 : 0.5, pri: 0 }, 0.3); this.foot[i] = p.act;
      if (p.act === Act.FullSend && s.ball.superT <= 0 && this.wound !== i) this.windup(i, s); else if (this.wound === i && p.act !== Act.FullSend && s.ball.superT <= 0) { this.wound = -1; this.g.sweep(false, this.music.grid(1, 0.01)); } // tackled out of it
    }
    if (s.ball.superT > 0) { this.launch(s); if (this.flight) { const [p, a] = this.snd.place(s.ball.x, s.ball.z, s.ball.y), f = this.flight; f.g.gain.setTargetAtTime(a * 1.15, t, 0.02); f.p!.pan.setTargetAtTime(p, t, 0.02); f.s.playbackRate.setTargetAtTime(0.85 + Math.min(1, Math.hypot(s.ball.vx, s.ball.vz) / 30) * 0.4, t, 0.05); } } else if (this.supOn) { this.supOn = false; if (this.flight) this.snd.end(this.flight, 0.06); this.flight = null; }
    // The stand: quick to rise, slow to settle.
    const x = Math.max(0, Math.min(1, excitement)); this.ex += (x - this.ex) * (1 - Math.exp(-dt / (x > this.ex ? 0.5 : 2.6))); const E = this.ex, id = court + (wet ? 'w' : '');
    if (this.bedCourt !== id && this.snd.has('crClapBed') && this.snd.has(AMB[court]) && (!wet || this.snd.has('amRain'))) { for (const b of this.beds) this.snd.end(b.l, 0.5); this.bedCourt = id; const add = (k: string, bus: GainNode) => { const l = this.snd.loop(k, bus); if (l) this.beds.push({ l, k }); }; this.beds = []; add('crMurmur', this.g.crowd); add('crBuzz', this.g.crowd); add('crClapBed', this.g.crowd); add(AMB[court], this.g.amb); if (wet) add('amRain', this.g.amb); }
    for (const b of this.beds) { const g = b.k === 'crMurmur' ? 0.75 + 0.35 * Math.min(1, E * 2) - 0.4 * E * E : b.k === 'crBuzz' ? Math.pow(E, 1.6) * 0.95 : b.k === 'crClapBed' ? Math.max(0, E - 0.55) * 1.5 : 1; b.l.g.gain.setTargetAtTime(g, t, 0.15); }
    if ((this.nextAmb -= dt) < 0) { this.nextAmb = 5 + Math.random() * 11; const n = court === 'bluff' ? ['gull', 'gull', 'gull', 'creak', 'creak', 'horn'] : court === 'krd' ? ['busby', 'busby', 'busby', 'siren'] : ['loomOne']; this.snd.play(n[(Math.random() * n.length) | 0], { bus: this.g.amb, pan: Math.random() * 1.6 - 0.8, vary: 0.08, gain: 0.7 + Math.random() * 0.5, pri: 0 }); }
    if (s.phase === Phase.Play && (this.nextChant -= dt) < 0) { this.nextChant = 22 + Math.random() * 20; if (E > 0.25) this.chant(0.5 + 0.5 * E); }
  }
  /** "CRAB STREET", three claps, in time with whatever is playing. */
  private chant(g: number) { let u = this.music.beatLen; while (u < 0.42) u *= 2; while (u > 0.85) u /= 2; const t0 = this.music.grid(4, 0.05), one = (n: string, b: number, v: number) => this.crowd(n, v, 0, t0 + b * u); for (let r = 0; r < 4; r++) { const v = g * (0.55 + 0.17 * r), b = r * 4; one('crCrab', b, v); one('crStreet', b + 1, v); one('crStomp', b + 2, v); one('crStomp', b + 2.5, v); one('crStomp', b + 3, v); } }
}
