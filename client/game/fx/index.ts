// The effects director: listens to state and events, spends particles. Everything visual that is not a body, a ball or a building.
import { DRIFT } from '../../render/util.ts';
import { FINITE } from '../../render/finite.ts';
import * as THREE from 'three';
import type { BallState, CharacterView, ControllerDef, MatchConfig, MatchState, Settings, SimEvent } from '../../../shared/types.ts';
import { Phase } from '../../../shared/types.ts';
import { BALL_R, HEAT_MAX, OUTFIELD, PITCH, attackDir, isKeeper, teamOf } from '../../../shared/constants.ts';
import { COURTS } from '../../../shared/content/courts.ts';
import { POWERUPS, powerIndex } from '../../../shared/content/powerups.ts';
import { clamp, rng } from '../util.ts';
import { beacon } from '../kits.ts';
import { Spr } from './atlas.ts';
import { Particles, type Emit } from './particles.ts';
import { Ribbons, Rib } from './ribbons.ts';
import { Decals, Dec } from './decals.ts';
import { Pickups } from './pickups.ts';
import { Markers } from './markers.ts';
import { SuperFx } from './supers.ts';
import { Ghosts } from './ghosts.ts';

export interface FxOptions { scene: THREE.Scene; density: number; shadows: boolean; ghosts: boolean; light: boolean; flash(c: string, a: number): void; }
export interface FxFrame { state: MatchState; dt: number; camera: THREE.Camera; settings: Settings; local: readonly number[]; views: (CharacterView | undefined)[]; cinematic: boolean; /** Painted shadows under bodies, for when real ones are too dear. */ blobs?: boolean; }
const W = new THREE.Color('#ffffff'), HOT = new THREE.Color('#ffb347'), DARK = new THREE.Color('#1b1713');
const SURF = { concrete: { dust: '#b9b2a8', chip: '#8f8a83' }, timber: { dust: '#cbb89a', chip: '#c49a63' }, boards: { dust: '#d9c29a', chip: '#b87a3c' } } as const;
const P_ = { boot: powerIndex('gumboot'), magnet: powerIndex('magnet'), coffee: powerIndex('flatwhite'), moon: powerIndex('hightops'), tea: powerIndex('teabreak') };

export class Fx {
  readonly parts: Particles; readonly rib: Ribbons; readonly dec = new Decals(); readonly markers = new Markers(); readonly sup: SuperFx; readonly picks: Pickups; private ghosts: Ghosts; private light: THREE.PointLight | null = null; private root = new THREE.Group();
  private kits: THREE.Color[][]; private wet: boolean; private dustC: THREE.Color; private chipC: THREE.Color; private wood: boolean; private rand = rng(17); private t = 0; private step = new Float32Array(16); private slow = 0; private v = new THREE.Vector3(); private trail = 0; private cele = 0; private celeTeam = 0; private shocks: { x: number; z: number; r: number; t: number; d: number; c: THREE.Color; y: number; st?: Dec }[] = [];
  private reduced = false; private white = new THREE.Color('#ffffff'); private peel: THREE.Mesh; private lost = 0; private flood = { t: 9, x: 0, z: 0, c: new THREE.Color() };
  constructor(private o: FxOptions, private config: MatchConfig) {
    this.parts = new Particles(Math.round(clamp(3600 * o.density, 1000, 5000))); this.rib = new Ribbons(14); this.sup = new SuperFx(this.rib, this.parts, clamp(o.density, .7, 1.3)); this.sup.flash = (c, a) => o.flash(c, a); this.picks = new Pickups(o.shadows); this.ghosts = new Ghosts(o.ghosts ? 3 : 0);
    this.root.name = 'fx'; this.root.add(this.dec.mesh, this.parts.mesh, this.rib.mesh, this.sup.group, this.picks.group, this.markers.back, this.markers.mesh, this.ghosts.group);
    // One permanent light: adding or removing lights would recompile every material mid-match.
    if (o.light) { this.light = new THREE.PointLight('#ffffff', 0, 9, 1.6); this.root.add(this.light); }
    // When somebody stands in front of the ball, a thin hoop round where it is. Losing the ball is the one unforgivable thing; painting over people to show it is the second.
    this.peel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float k; varying vec2 p; void main(){ float r=length(p), f=max(fwidth(r),1e-4), w=max(.05,f*.9), in1=1.-smoothstep(w,w+f,abs(r-.8)), key=1.-smoothstep(w+f,w+f*2.2,abs(r-.8)); float a=max(in1,key*.6)*k; if(a<.01) discard; gl_FragColor=vec4(mix(vec3(.03,.02,.03),vec3(1.),in1),a); ${FINITE} }` })); this.peel.scale.setScalar(BALL_R * 2.1); this.peel.renderOrder = 29; this.peel.visible = false; this.root.add(this.peel);
    o.scene.add(this.root);
    this.kits = config.teams.map(t => [beacon(t.kit), t.kit.secondary, t.kit.accent].map(c => new THREE.Color(c))); this.markers.setKits(this.kits[0][0], this.kits[1][0]);
    const s = COURTS.find(c => c.id === config.court)?.surface ?? 'concrete'; this.wood = s !== 'concrete'; this.dustC = new THREE.Color(SURF[s].dust); this.chipC = new THREE.Color(SURF[s].chip); this.wet = config.court === 'krd';
  }
  /** Contact light: four frames, a hand's width, behind whoever is there. It says "hit", it never says "look at me". */
  private pop(x: number, y: number, z: number, k: number, c = HOT) {
    this.parts.emit({ n: 1, x, y, z, life: .066, vary: 0, size: .2 + .16 * k, size2: .34 + .22 * k, color: W, color2: c, gain: 1.5, add: 1, alpha: .75, spr: Spr.Star, behind: .4 });
    this.parts.emit({ n: 1, x, y, z, life: .1, vary: 0, size: .3 + .2 * k, size2: .5 + .3 * k, color: c, gain: .8, add: 1, alpha: .55, spr: Spr.Glow, behind: .45 });
  }
  /** The one that comes off the laces perfectly. A pressure ring square to the shot, a line of air pulled after it, and the trail runs hot all the way in. */
  sweet(b: BallState, k: number) {
    const sp = Math.hypot(b.vx, b.vz) || 1, dx = b.vx / sp, dz = b.vz / sp, c = this.kits[teamOf(Math.max(0, b.last))][0]; this.hot = k; this.pop(b.x, b.y, b.z, 1.5, c);
    this.shocks.push({ x: b.x, z: b.z, r: 1.3 + .8 * k, t: 0, d: .2, c: W, y: .02, st: Dec.Sweet });
    this.parts.emit({ n: this.reduced ? 5 : 8 + 8 * k | 0, x: b.x - dx * .2, y: b.y, z: b.z - dz * .2, box: .1, vx: dx * 9, vy: b.vy * .5, vz: dz * 9, spread: 1.7, life: .2, vary: .4, size: .07, size2: .02, color: W, color2: c, gain: 1.8, add: 1, spr: Spr.Streak, stretch: .16, drag: 5 });
  }
  private hot = 0;
  private e(o: Emit) { this.parts.emit({ ...o, n: Math.max(1, Math.round(o.n * this.o.density * (this.reduced ? .5 : 1))) }); }
  shock(x: number, z: number, r: number, d: number, c: THREE.Color, y = .02) { this.shocks.push({ x, z, r, t: 0, d, c, y }); }
  private scuff(x: number, y: number, z: number, vx: number, vz: number, k: number) {
    if (this.wet) { this.e({ n: 9 * k, x, y: y + .05, z, vx: vx * .35, vz: vz * .35, vy: 1.2, spread: 1.3, up: 2.2, life: .5, size: .06, size2: .03, color: this.white, alpha: .8, spr: Spr.Drop, grav: 13, stretch: .09 }); this.e({ n: 2 * k, x, y: .06, z, spread: .7, life: .4, size: .15, size2: .6, color: W, alpha: .28, spr: Spr.Smoke2, drag: 3 }); }
    else { this.e({ n: 4 * k, x, y: y + .06, z, vx: vx * .22, vz: vz * .22, vy: .4, spread: .7, life: .65, size: .18, size2: .75, color: this.dustC, alpha: .36, spr: Spr.Smoke, spin: 1.5, drag: 3 }); if (this.wood) this.e({ n: 4 * k, x, y: .08, z, vx: vx * .3, vz: vz * .3, spread: 1.4, up: 3, life: .6, size: .1, color: this.chipC, spr: Spr.Chip, spin: 14, grav: 12 }); }
  }
  onEvent(e: SimEvent, s: MatchState) {
    const p = s.players[e.p], kit = this.kits[p ? teamOf(e.p) : 0], { x, z } = e, y = Math.max(.05, e.y), v = e.v, b = s.ball;
    switch (e.k) {
      case 'touch': if (Math.hypot(b.vx, b.vz) > 6) this.e({ n: 2, x, y, z, spread: .8, life: .3, size: .12, size2: .3, color: this.dustC, alpha: .3, spr: Spr.Smoke, drag: 3 }); break;
      case 'pass': this.scuff(x, 0, z, b.vx * .3, b.vz * .3, .5); break;
      case 'lob': this.scuff(x, 0, z, 0, 0, 1); break;
      case 'shot': this.scuff(x, 0, z, b.vx * .3, b.vz * .3, 1 + v); this.hot = 0; this.pop(x, y, z, v); if (v > .6) this.shock(x, z, .5 + .5 * v, .2, W); break;
      case 'super': if (p) { this.sup.start(this.config.lineup[e.p]?.superId ?? 'comet', b); this.shock(x, z, 2.2, .35, this.sup.color.clone()); this.pop(x, y, z, 1.6, this.sup.color.clone()); this.scuff(x, 0, z, -b.vx * .2, -b.vz * .2, 2); this.o.flash('#' + this.sup.color.getHexString(), .06); } break;
      case 'bounce': if (v > .12) this.scuff(x, 0, z, b.vx * .2, b.vz * .2, .4 + v); break;
      case 'wall': case 'cage': this.e({ n: 4 + v * 10, x, y, z, spread: 1.5 + v * 2.5, life: .35, size: .09, size2: .02, color: HOT, gain: 2, add: 1, spr: Spr.Streak, stretch: .16, grav: 7 }); if (v > .4) this.pop(x, y, z, v * .8); break;
      case 'post': this.e({ n: 26, x, y, z, spread: 5, life: .55, size: .12, size2: .02, color: HOT, gain: 2.6, add: 1, spr: Spr.Streak, stretch: .15, grav: 9 }); this.pop(x, y, z, 1.8); break;
      case 'tackle': this.e({ n: 6, x, y: .2, z, spread: 2.6, up: 1.4, life: .25, size: .08, size2: .02, color: HOT, gain: 1.8, add: 1, spr: Spr.Streak, stretch: .14, grav: 9 }); this.pop(x, .3, z, .7); this.scuff(x, 0, z, 0, 0, 1); break;
      case 'slide': case 'fall': this.scuff(x, 0, z, p?.vx ?? 0, p?.vz ?? 0, 1.6); break;
      case 'shove': this.pop(x, 1, z, .4, this.dustC); break;
      case 'skill': if (p) { this.shock(p.x, p.z, .8, .22, kit[0]); this.smear(e.p, .26); } break;
      case 'nutmeg': { // the rudest thing in football gets its own firework
        this.shock(x, z, 1.9, .4, kit[0]); for (let i = 0; i < 2; i++) this.e({ n: 8, x, y: .25, z, spread: 3, up: 2.4, life: .5, size: .15, size2: .03, color: i ? W : kit[0], gain: 1.9, add: .9, spr: i ? Spr.Star : Spr.Tri, spin: 7, grav: 6, drag: 1 });
        this.pop(x, .3, z, 1.2, kit[0]); this.smear(e.p, .3); break; }
      case 'combo': if (p) this.e({ n: 6 + v, x: p.x, y: 1, z: p.z, box: .3, boxY: .6, vy: 1.5, life: .7, size: .14, size2: .02, color: kit[0], gain: 2, add: 1, spr: Spr.Star, spin: 5 }); break;
      case 'wallpass': this.shock(x, z, 1.1, .3, kit[0]); break;
      case 'superReady': for (let i = 0; i < OUTFIELD; i++) if (teamOf(i) === e.id) { const q = s.players[i]; this.shock(q.x, q.z, 1.8, .6, this.kits[e.id][0]); this.e({ n: 10, x: q.x, y: .3, z: q.z, box: .35, vy: 3, life: .8, size: .16, size2: .02, color: this.kits[e.id][0], gain: 2, add: 1, spr: Spr.Flame }); } break;
      case 'pickup': { const c = new THREE.Color(POWERUPS[e.id]?.color ?? '#fff'); this.shock(x, z, 1.7, .4, c); this.e({ n: 20, x, y: .5, z, spread: 2.4, up: 3.4, life: .7, size: .18, size2: .02, color: c, gain: 1.8, add: .9, spr: Spr.Star, spin: 5, grav: 6 }); break; }
      case 'power': { const c = new THREE.Color(POWERUPS[e.id]?.color ?? '#fff'); if (p) { this.shock(p.x, p.z, 2.1, .5, c); this.e({ n: 18, x: p.x, y: .8, z: p.z, box: .3, boxY: .6, spread: 1.4, vy: 1.6, life: .8, size: .18, size2: .03, color: c, gain: 1.7, add: .9, spr: Spr.Dots }); } break; }
      case 'hazard': this.e({ n: 14, x, y: .15, z, spread: 2.4, up: 2.6, life: .6, size: .13, size2: .08, color: new THREE.Color(POWERUPS[e.id]?.color ?? '#fff'), spr: Spr.Drop, grav: 11 }); break;
      case 'save': case 'catch': this.pop(x, y, z, e.k === 'save' ? 1 : .4, W); if (e.k === 'save') this.e({ n: 6, x, y, z, spread: 2.4, life: .22, size: .08, size2: .02, color: W, gain: 1.3, add: 1, spr: Spr.Streak, stretch: .14, drag: 3 }); if (this.sup.active) this.sup.impact(x, y, z); break;
      case 'goal': this.goal(e, s); break;
      case 'over': this.winner = e.id; break;
    }
  }
  private goal(e: SimEvent, s: MatchState) {
    const team = (e.id === 1 ? 1 : 0), kit = this.kits[team], gx = attackDir(team) * PITCH.halfL, y = Math.max(.4, s.ball.y), z = clamp(s.ball.z, -PITCH.goalHalfW, PITCH.goalHalfW), dir = -attackDir(team);
    if (this.sup.active) this.sup.impact(gx, y, z);
    this.o.flash(this.config.teams[team].kit.primary, this.reduced ? .04 : .24); this.cele = 3.2; this.celeTeam = team;
    this.pop(gx, y, z, 2, kit[0]); this.shock(gx, z, 4, .5, kit[0].clone().lerp(W, .35)); Object.assign(this.flood, { t: 0, x: gx, z }); this.flood.c.copy(kit[0]);
    for (const side of [-1, 1]) for (const [i, c] of kit.entries()) this.parts.emit({ n: this.reduced ? 8 : 30 + 34 * this.o.density | 0, x: gx, y: PITCH.goalH, z: side * PITCH.goalHalfW, vx: dir * 8, vy: 8.5, vz: side * -1.6, spread: 4.8, life: 3.8, size: .15, size2: .15, color: c, spr: i === 2 ? Spr.Square : Spr.Paper, spin: 9, grav: 5, drag: 1.3, vary: .5 });
    this.e({ n: 30, x: gx, y, z, vx: dir * 7, spread: 7, up: 4, life: .45, size: .16, size2: .02, color: kit[0], gain: 2.4, add: 1, spr: Spr.Streak, stretch: .14, grav: 7, drag: 1 });
  }
  private views: FxFrame['views'] = []; private smear(i: number, secs: number) { this.ghosts.burst(i, secs, this.views); }
  /** Paper keeps falling through a camera cut. */
  cheer(team: number) { this.cele = 3; this.celeTeam = team; for (let i = 0; i < 14; i++) this.parts.emit({ n: 5, x: attackDir(team) * (3 + this.rand() * 11), y: 1.5 + this.rand() * 4.5, z: (this.rand() - .5) * 14, spread: 1, life: 4, size: .12, color: this.kits[team][i % 3], spr: Spr.Paper, spin: 8, grav: 2.6, drag: 1.4 }); }
  private winner = -1;
  /** Winners only, behind the results. `team` leads on score; a forfeit says otherwise. */
  confetti(team: number, dt: number) { if (this.winner >= 0) team = this.winner; if (this.rand() < dt * 14) { const c = this.kits[team][(this.rand() * 3) | 0]; this.e({ n: 8, x: (this.rand() - .5) * 22, y: 6.5, z: (this.rand() - .5) * 12, spread: 1, life: 5, size: .13, color: c, spr: Spr.Paper, spin: 8, grav: 2.4, drag: 1.4 }); } }
  setRain(on: boolean) { this.wet = on || this.config.court === 'krd'; }
  update(f: FxFrame) {
    const { state: s, dt } = f, b = s.ball, d = this.dec; this.views = f.views; this.t += dt; this.reduced = f.settings.reducedMotion; d.begin();
    this.balls(b, dt, f, s);
    this.players(s, dt, f);
    this.picks.update(dt, s, d, this.parts);
    this.markers.update(dt, s, this.config.controllers, f.local, f.settings, f.camera, d, this.parts, f.cinematic || s.phase === Phase.Over || s.phase === Phase.Intro);
    if (f.blobs) for (const [i, p] of s.players.entries()) if (f.views[i]?.root.visible !== false) d.add(Dec.Shade, p.x + (DRIFT[i * 2] || 0), p.z + (DRIFT[i * 2 + 1] || 0), .62 + p.y * .12, 0, DARK, .8 / (1 + p.y * .5), 0, .014);
    if (this.cele > 0) { this.cele -= dt; if (this.rand() < dt * 9) this.e({ n: 6, x: attackDir(this.celeTeam) * (4 + this.rand() * 11), y: 6.2, z: (this.rand() - .5) * 14, spread: .8, life: 4, size: .12, color: this.kits[this.celeTeam][(this.rand() * 3) | 0], spr: Spr.Paper, spin: 8, grav: 2.6, drag: 1.4 }); }
    for (let i = this.shocks.length - 1; i >= 0; i--) { const k = this.shocks[i]; k.t += dt; if (k.t >= k.d) this.shocks.splice(i, 1); else d.add(k.st ?? Dec.Shock, k.x, k.z, k.r, 0, k.c, 1, k.t / k.d, k.y); }
    if (this.flood.t < .7) { const q = this.flood; q.t += dt; if (!this.reduced) d.add(Dec.Flood, q.x, q.z, 26, 0, q.c, 1, clamp(q.t / .7), .018); } // light off the net, right across the court
    this.ghosts.update(dt, f.views, this.kits); d.end(dt); this.rib.update(dt, f.camera); this.parts.update(dt, b);
  }
  private balls(b: BallState, dt: number, f: FxFrame, s: MatchState) {
    const d = this.dec, sp = Math.hypot(b.vx, b.vy, b.vz), curl = clamp(Math.abs(b.sy) / 14), up = Math.max(0, b.y - BALL_R); this.find(b, dt, f, s);
    d.add(Dec.Shade, b.x, b.z, .24 + up * .07, 0, DARK, .75 / (1 + up * .35), 0, .013);
    if (!f.cinematic) d.add(Dec.BallRing, b.x, b.z, .27, 0, W, .5 * (1 - clamp(up * 2))); // a pale hoop on the deck: the eye finds a circle faster than a small ball
    if (up > .55 && !f.cinematic) d.add(Dec.BallRing, b.x, b.z, .3 + Math.min(.55, up * .1), 0, W, clamp((up - .5) * 1.2) * .9); // where a high ball really is
    const live = this.sup.update(dt, b, b.superT > 0 && s.phase !== Phase.Kickoff);
    if (this.light) { const L = this.light; L.position.set(b.x, b.y + .5, b.z); L.color.copy(this.sup.color); if (this.flood.t < .5 && !this.reduced) { const q = this.flood; L.position.set(q.x, 1.6, q.z); L.color.copy(q.c); L.intensity = 160 * (1 - q.t / .5); return void this.tail(b, dt, f, live, sp, curl); } const want = live ? 60 : 0; L.intensity += (want - L.intensity) * Math.min(1, dt * 14); }
    this.tail(b, dt, f, live, sp, curl);
  }
  private tail(b: BallState, dt: number, f: FxFrame, live: boolean, sp: number, curl: number) {
    if (b.owner >= 0) this.hot = 0; const hot = this.hot, want = f.settings.ballTrail && !live && b.owner < 0 ? clamp((sp - (hot ? 5 : 10)) / 13) : 0; // an ordinary pass needs no comet's tail
    if (want > 0 && this.trail <= 0) { this.rib.begin(0, Rib.Soft, W, W, .3, .5); this.rib.begin(1, Rib.Neon, this.kits[0][0], W, .34, .8); }
    if (want > 0) { const t = b.last >= 0 ? teamOf(b.last) : 0, c = this.kits[t][0]; this.rib.tint(0, W, c, .18 + want * (.3 + .45 * hot)); this.rib.push(0, b.x, b.y, b.z, .2 + want * (.1 + .16 * hot)); this.rib.tint(1, c, c, curl * want); if (curl > .15) this.rib.push(1, b.x, b.y + .06 * Math.sin(this.t * 40), b.z, .1 + curl * .08); }
    else if (this.trail > 0) { this.rib.end(0); this.rib.end(1); } this.trail = want;
  }
  /** Is the ball behind somebody? Two thin legs hide less than a chest. */
  private find(b: BallState, dt: number, f: FxFrame, s: MatchState) {
    const c = f.camera.position; let hid = false; if (!f.cinematic) for (let i = 0; i < s.players.length && !hid; i++) { const p = s.players[i], dx = b.x - c.x, dz = b.z - c.z, L = dx * dx + dz * dz || 1, k = ((p.x - c.x) * dx + (p.z - c.z) * dz) / L; if (k < .05 || k > 1 - .1 / Math.sqrt(L)) continue; const h = c.y + (b.y - c.y) * k - p.y; hid = h < 1.85 && Math.hypot(c.x + dx * k - p.x, c.z + dz * k - p.z) < (h > .8 ? .25 : .15); }
    this.lost = clamp(this.lost + (hid ? dt / .1 : -dt / .16)); const m = this.peel; m.visible = this.lost > .01 && !f.cinematic; if (m.visible) { m.position.set(b.x, b.y, b.z); m.quaternion.copy(f.camera.quaternion); (m.material as THREE.ShaderMaterial).uniforms.k.value = this.lost; }
  }
  private players(s: MatchState, dt: number, f: FxFrame) {
    this.slow += dt; const tick = this.slow > .05; if (tick) this.slow = 0;
    for (let i = 0; i < s.players.length; i++) {
      const p = s.players[i], t = teamOf(i), sp = Math.hypot(p.vx, p.vz), kit = this.kits[t][0], air = p.y > .05;
      if (sp > 4.2 && !air) { this.step[i] += sp * dt; if (this.step[i] > 1.35) { this.step[i] = 0; this.scuff(p.x - Math.cos(p.face) * .15, 0, p.z - Math.sin(p.face) * .15, -p.vx * .4, -p.vz * .4, sp > 6.5 ? .35 : .15); } }
      if (isKeeper(i)) continue;
      const full = s.heat[t] >= HEAT_MAX && s.phase === Phase.Play, has = s.ball.owner === i;
      if (full) { this.dec.add(Dec.Aura, p.x, p.z, has ? 1.5 : .95, 0, kit, has ? .95 : .4); if (tick && (has || i % 3 === ((this.t * 9) | 0) % 3)) this.e({ n: has ? 2 : 1, x: p.x, y: .15, z: p.z, box: .34, boxY: .1, vx: p.vx * .4, vz: p.vz * .4, vy: 1.7, life: .75, size: has ? .3 : .16, size2: .02, color: kit, color2: HOT, gain: 1.6, add: 1, alpha: .7, spr: has ? Spr.Flame : Spr.Glow, spin: 2 }); }
      if (p.fx >= 0 && p.fxT > 0 && p.fx < POWERUPS.length) this.power(p.fx, i, p, tick, f);
    }
  }
  private power(k: number, i: number, p: MatchState['players'][number], tick: boolean, f: FxFrame) {
    const c = new THREE.Color(POWERUPS[k].color), v = f.views[i], fade = p.fxT < 90 ? .4 + .6 * Math.abs(Math.sin(p.fxT * .16)) : 1; this.dec.add(Dec.Pad, p.x, p.z, .8, 0, c, .5 * fade); if (!v || !tick) return; const a = this.v;
    if (k === P_.coffee) { this.e({ n: 1, x: p.x, y: 1.1, z: p.z, box: .2, boxY: .5, vx: -p.vx * .1, vz: -p.vz * .1, life: .35, size: .2, size2: .02, color: c, gain: 1.2, add: .8, spr: Spr.Streak, stretch: .5 }); v.anchor('head', a); this.e({ n: 1, x: a.x, y: a.y + .2, z: a.z, vy: .8, life: .7, size: .12, size2: .4, color: W, alpha: .25, spr: Spr.Smoke2, spin: 1 }); }
    else if (k === P_.boot) { v.anchor('footR', a); this.e({ n: 2, x: a.x, y: a.y, z: a.z, box: .08, vy: .8, spread: .3, life: .35, size: .26, size2: .04, color: c, color2: HOT, gain: 1.8, add: 1, spr: Spr.Flame, spin: 3 }); }
    else if (k === P_.moon) { for (const n of ['footL', 'footR'] as const) { v.anchor(n, a); this.e({ n: 1, x: a.x, y: Math.max(.05, a.y - .05), z: a.z, vy: -.5, life: .4, size: .18, size2: .03, color: c, gain: 1.8, add: 1, spr: p.y > .2 ? Spr.Star : Spr.Ring }); } }
    else if (k === P_.magnet) { const b = f.state.ball, d = Math.hypot(b.x - p.x, b.z - p.z); if (d < 4 && this.rand() < .6) { v.anchor(this.rand() < .5 ? 'footL' : 'footR', a); this.rib.bolt(8 + (i % 4), a.x, a.y, a.z, b.x, b.y, b.z, .09, c, this.rand, .1); } }
  }
  /** Put one of everything rare on stage so its shader is compiled on the loading card. */
  warm(views: CharacterView[]) { this.ghosts.warm(views); this.sup.shells.warm(true); this.parts.emit({ n: 1, x: 0, y: -9, z: 0, life: .1, size: .01, color: W, spr: Spr.Glow }); }
  /** Before a camera cut to another moment in time: nothing from the old moment may linger. */
  clear() { this.sup.shells.warm(false); this.parts.clear(); this.rib.clear(); this.sup.stop(); this.picks.clear(); this.shocks.length = 0; this.ghosts.clear(); this.trail = 0; this.cele = 0; this.hot = 0; this.flood.t = 9; this.lost = 0; }
  dispose() { for (const x of [this.parts, this.rib, this.dec, this.markers, this.sup, this.picks, this.ghosts]) x.dispose(); this.peel.geometry.dispose(); (this.peel.material as THREE.Material).dispose(); this.light?.dispose(); this.root.removeFromParent(); }
}
