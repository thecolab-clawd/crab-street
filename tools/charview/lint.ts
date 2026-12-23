// See lint.mjs. Everything is measured on the posed skeleton and the skinned shoe, never on what the animation code thinks it did.
import fs from 'node:fs'; import v8 from 'node:v8'; import * as THREE from 'three';
import { loadPack } from '@tree/client/chars/pack.ts'; import { Character } from '@tree/client/chars/character.ts'; import { scenario } from '@tree/client/chars/viewsim.ts'; import { B } from '@tree/client/chars/rig.ts';
import { PK } from '@tree/client/chars/pose.ts';
import { ROSTER, DAVE_LOOK } from '@tree/shared/content/roster.ts'; import { SKILLS } from '@tree/shared/content/skills.ts';
import { createLocalSession, createBrain, think } from '@tree/shared/sim/index.ts'; import { makeConfig } from '@tree/shared/setup.ts';
import type { BallState, PlayerState } from '@tree/shared/types.ts';

const src = process.argv[2], argv = process.argv.slice(3), opt = (k: string, d: string) => argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const ACT = ['run', 'pass', 'lob', 'shoot', 'volley', 'header', 'bicycle', 'fullsend', 'tackle', 'slide', 'stumble', 'fall', 'getup', 'skill', 'trap', 'k-ready', 'k-diveL', 'k-diveR', 'k-jump', 'k-catch', 'k-throw', 'k-tea', 'celebrate', 'dejected', 'emote', 'shove', 'wallrun'];
interface Frame { p: PlayerState; b: BallState }
interface Rec { looks: number[]; frames: { players: PlayerState[]; ball: BallState }[] }

/* a page's worth of nothing, for the texture code */
const ctx: unknown = new Proxy({}, { get: (_t, k) => (k === 'getImageData' || k === 'createImageData' ? (_a: number, _b: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => ctx), set: () => true });
(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }) };
(globalThis as Record<string, unknown>).Path2D = class { constructor() { return ctx as object; } };
const file = (n: string | number) => `.tmp/anim/rec-${n}.bin`;

if (argv[0] === 'record') {
  const secs = +(argv[1] ?? 60), seeds = (argv[2] ?? '1,2,3,4').split(',').map(Number);
  for (const seed of seeds) {
    const c = makeConfig({ seed, mode: 'first5', difficulty: 'legend', humans: [{ team: 0 }], introTicks: 0, goalTicks: 280 }), S = createLocalSession(c, [0]), br: Record<number, ReturnType<typeof createBrain>> = {}, frames: Rec['frames'] = [], ev: Record<string, number> = {}; for (const e of S.state.players.keys()) void e;
    for (let k = 0; k < secs * 60; k++) { if (k % 1500 === 900) S.state.heat[k % 3000 === 900 ? 0 : 1] = 100; S.update(1 / 60 + 1e-9, slot => { const s = S.state, i = s.controls.find(q => q.slot === slot)?.body ?? 0; return think(s, c, i, br[i] ??= createBrain(c, i)); }); for (const e of S.drain()) ev[e.k] = (ev[e.k] ?? 0) + 1; frames.push(structuredClone({ players: S.state.players, ball: S.state.ball })); }
    fs.writeFileSync(file(seed), v8.serialize({ looks: c.lineup.map(l => ROSTER.findIndex(r => r.name === l.name)), frames } satisfies Rec)); console.log(`rec ${seed}: ${frames.length} ticks`, JSON.stringify(ev));
  }
  process.exit(0);
}

/* ---- one body under the microscope */
const J = ['hips', 'chest', 'head', 'uarmL', 'farmL', 'handL', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'] as const; type JN = (typeof J)[number];
const POP: Partial<Record<JN, number>> = { hips: 0.04, chest: 0.055, head: 0.07, handL: 0.15, handR: 0.15, farmL: 0.1, farmR: 0.1, footL: 0.26, footR: 0.26, shinL: 0.14, shinR: 0.14 };
const WIDE: Record<string, [number, number]> = { slim: [0.135, 0.095], athletic: [0.15, 0.105], stocky: [0.175, 0.14], tall: [0.15, 0.105], curvy: [0.145, 0.11] };
interface Hit { kind: string; v: number; at: string }
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
const hits: Hit[] = [], tally: Record<string, { n: number; bad: number; sum: number; vals: number[] }> = {};
const note = (kind: string, v: number, bad: boolean, at: string, worse = v) => { const t = (tally[kind] ??= { n: 0, bad: 0, sum: 0, vals: [] }); t.n++; t.sum += v; if (t.vals.length < 400000) t.vals.push(v); if (bad) { t.bad++; hits.push({ kind, v: worse, at }); } };
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), m = new THREE.Matrix4(), only = opt('only', '');
const byAct: Record<string, Record<string, number>> = {};
class Probe {
  ch: Character; pos: Record<string, THREE.Vector3[]> = {}; shoe: { v: THREE.Vector3; i: number[]; w: number[] }[][]; sole: { v: THREE.Vector3; i: number[]; w: number[] }[][]; was: { p: THREE.Vector3; on: boolean }[][] = [[], []]; stance = [0, 0]; nrm: (THREE.Vector3 | null)[] = [null, null]; body: string; k = 0; h: number; last: Frame | null = null; prevGap: number[] = [9, 9]; prevHead = 9; feetSeen: boolean[] = [false, false]; air = 0;
  constructor(readonly look: (typeof ROSTER)[number]['look'], readonly name: string) {
    this.ch = new Character(look, null, 'low', 'fistpump'); this.ch.setLod(0); this.body = look.body; this.h = look.height; const g = (this.ch as unknown as { built: { lods: THREE.BufferGeometry[] } }).built.lods[0], P = g.getAttribute('position'), I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight');
    this.shoe = ['L', 'R'].map(s => { const f = B['foot' + s], t = B['toe' + s], out: { v: THREE.Vector3; i: number[]; w: number[] }[] = []; for (let n = 0; n < P.count; n++) { let w = 0; const i: number[] = [], ww: number[] = []; for (let k = 0; k < 4; k++) { const q = I.getComponent(n, k), x = W.getComponent(n, k); if (x > 0) { i.push(q); ww.push(x); } if (q === f || q === t) w += x; } if (w > 0.75) out.push({ v: new THREE.Vector3().fromBufferAttribute(P, n), i, w: ww }); } return out; });
    // Heel, both edges of the ball of the foot, toe tip: the places a sole can stand on.
    this.sole = this.shoe.map(all => { const low = Math.min(...all.map(q => q.v.y)), s = all.filter(q => q.v.y < low + 0.012), by = (f: (q: (typeof s)[0]) => number) => s.reduce((x, y) => (f(y) < f(x) ? y : x)); const z0 = by(q => q.v.z).v.z, z1 = by(q => -q.v.z).v.z, zb = z0 + (z1 - z0) * 0.68; return [by(q => q.v.z), by(q => Math.abs(q.v.z - zb) * 4 + q.v.x), by(q => Math.abs(q.v.z - zb) * 4 - q.v.x), by(q => -q.v.z)]; });
    this.shoe = this.shoe.map(all => all.filter((_q, i) => i % Math.max(1, Math.floor(all.length / 260)) === 0));
  }
  skin(q: { v: THREE.Vector3; i: number[]; w: number[] }, out: THREE.Vector3) { const S = this.ch.rig.skeleton; out.set(0, 0, 0); let s = 0; q.i.forEach((i, k) => { a.copy(q.v).applyMatrix4(m.multiplyMatrices(S.bones[i].matrixWorld, S.boneInverses[i])); out.addScaledVector(a, q.w[k]); s += q.w[k]; }); return out.multiplyScalar(1 / s); }
  /** Skin of the front of the head, taken from the body itself. */
  brow: { v: THREE.Vector3; i: number[]; w: number[] }[] = [];
  gapHead(ball: { x: number; y: number; z: number }) {
    if (!this.brow.length) { const g = (this.ch as unknown as { built: { lods: THREE.BufferGeometry[] } }).built.lods[2], P = g.getAttribute('position'), I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), eye = this.ch.rig.joints[B.eyeL * 3 + 1], used = new Set(g.index!.array); for (const n of used) if (I.getX(n) === B.head && W.getX(n) > 0.75 && P.getY(n) > eye && P.getZ(n) > 0.06) this.brow.push({ v: new THREE.Vector3().fromBufferAttribute(P, n), i: [B.head], w: [1] }); }
    let best = 9; b.set(ball.x, ball.y, ball.z); for (const q of this.brow) best = Math.min(best, this.skin(q, c).distanceTo(b)); return best - 0.13;
  }
  gap(foot: number, ball: { x: number; y: number; z: number }) { let best = 9; b.set(ball.x, ball.y, ball.z); for (const q of this.shoe[foot]) best = Math.min(best, this.skin(q, c).distanceTo(b)); return best - 0.13; }
  /** A pinned foot that still moved: the leg could not reach it, or the body swivelled over it. */
  whyDrag(s: number) { const p = this.ch.pose; if (!p) return ''; const o = s ? PK.ftXR : PK.ftXL, f = this.ch.rig.footPos[s], miss = Math.hypot(f.x - p[o], f.z - p[o + 2]), v = Math.round(Math.hypot(this.v.x, this.v.z) / 2) * 2; return (miss > 0.006 ? '-short' : '') + (p[o + 4] > 0.84 || p[o + 4] < -0.44 ? '-swivel' : '') + '-v' + v + (p[o + 3] > 0.3 ? '-toe' : p[o + 3] < -0.05 ? '-heel' : '-flat'); }
  v = { x: 0, z: 0 }; yaw = [0, 0];
  bone(n: string, out = V()) { return out.setFromMatrixPosition(this.ch.rig.bones[B[n]].matrixWorld); }
  frame(f: Frame, tag: string, dt = 1 / 60, play?: string) {
    const { p } = f, ch = this.ch, act = play ?? ACT[p.act], sk = p.act === 13 ? ':' + (SKILLS[p.skill]?.id ?? '?') : '', at = `${tag} ${this.name} ${act}${sk}@${p.actT} t${this.k}`; if (play) ch.play(play, dt, 5 + this.k / 60); else ch.update(p, f.b, dt, this.k / 60); ch.root.updateMatrixWorld(true); this.k++; this.v = { x: p.vx, z: p.vz };
    const jump = this.last && Math.hypot(p.x - this.last.p.x, p.z - this.last.p.z) > 0.6; if (jump) { this.pos = {}; this.was = [[], []]; this.stance = [0, 0]; this.nrm = [null, null]; }
    const want = !only || act === only || sk === ':' + only, N = (kind: string, v: number, bad: boolean, worse = v, what = '') => { if (want) { note(kind, v, bad, what ? at + ' ' + what : at, worse); if (bad) { const r = (byAct[act] ??= {}); r[kind] = (r[kind] ?? 0) + 1; } } }; if (want) { const r = (byAct[act] ??= {}); r.frames = (r.frames ?? 0) + 1; }
    /* pops: a change of speed no muscle makes, seen from the body's own place */
    const P: Record<string, THREE.Vector3> = {}; for (const n of J) { const q = this.bone(n), l = (this.pos[n] ??= []); P[n] = q.clone(); q.x -= p.x; q.y -= p.y; q.z -= p.z; l.push(q); if (l.length > 3) l.shift(); const lim = POP[n]; if (lim && l.length === 3) { const j = Math.hypot(l[2].x - 2 * l[1].x + l[0].x, l[2].y - 2 * l[1].y + l[0].y, l[2].z - 2 * l[1].z + l[0].z); N('pop', j / lim, j > lim, j / lim, n + (Math.abs(wrap(this.ch.root.rotation.y - 2 * this.yaw[0] + this.yaw[1])) > 0.06 ? '-turn' : '')); } }
    this.yaw = [ch.root.rotation.y, this.yaw[0]];
    /* feet on the floor */
    const free = p.act === 9 || p.act === 11 || p.act === 16 || p.act === 17 || p.act === 18 || p.act === 12 || (play && /slide|worm|backflip/.test(play)); let down = 0;
    for (const s of [0, 1]) {
      let best = 9, low = 9, on = false; this.sole[s].forEach((q, i) => { const w = this.skin(q, V()), o = this.was[s][i]; low = Math.min(low, w.y); const touch = w.y < 0.014; if (touch) on = true; if (touch && o?.on) best = Math.min(best, Math.hypot(w.x - o.p.x, w.z - o.p.z)); this.was[s][i] = { p: w, on: touch }; });
      if (on) down++; if (!free && !jump) { if (best < 9) { { const q = (ch as unknown as { feet?: { f: unknown[] } }).feet?.f?.[s] as unknown as { planted: boolean; key: string; v: number; stepping: boolean } | undefined; N('slide mm/frame', best * 1000, best > 0.008, best * 1000, q ? (q.planted ? 'pinned' + this.whyDrag(s) : q.stepping ? 'step' : 'air' + (q.v ?? 0).toFixed(1)) + '/' + (q.key ?? '') : ''); } this.stance[s] += best * 1000; } else if (this.stance[s] > 0) { N('slide mm/step', this.stance[s], this.stance[s] > 30); this.stance[s] = 0; } N('sunk mm', Math.max(0, -low * 1000), low < -0.02); }
    }
    this.air = down || free || p.act === 26 || p.y >= 0.01 ? 0 : this.air + 1; if (p.y < 0.01 && !free) N('floating frames', this.air, this.air > 14);
    /* joints */
    for (const s of ['L', 'R']) {
      const h = P['thigh' + s], k = P['shin' + s], n = P['foot' + s], e = P['farm' + s], u = P['uarm' + s], w = P['hand' + s], bend = a.copy(k).sub(h).angleTo(b.copy(n).sub(k)); N('knee deg', bend * 57.3, bend > 2.62);
      const nr = V().crossVectors(a.copy(k).sub(h), b.copy(n).sub(k)), i = s === 'L' ? 0 : 1; if (bend > 0.3) { nr.normalize(); const o = this.nrm[i]; if (o) N('knee turn deg/frame', nr.angleTo(o) * 57.3, nr.angleTo(o) > 0.6); this.nrm[i] = nr; } else this.nrm[i] = null;
      N('elbow deg', a.copy(e).sub(u).angleTo(b.copy(w).sub(e)) * 57.3, a.copy(e).sub(u).angleTo(b.copy(w).sub(e)) > 2.62);
      const F = ch.rig.bones[B['foot' + s]].matrixWorld, S = ch.rig.bones[B['shin' + s]].matrixWorld, fz = c.setFromMatrixColumn(F, 2).normalize(), sy = d.setFromMatrixColumn(S, 1).normalize(), flex = Math.asin(THREE.MathUtils.clamp(fz.dot(sy), -1, 1)) * 57.3; N('ankle deg', Math.abs(flex), flex > 42 || flex < -72);
      const kx = a.setFromMatrixColumn(S, 0).normalize(), tw = Math.asin(THREE.MathUtils.clamp(fz.dot(kx), -1, 1)) * 57.3; N('foot twist deg', Math.abs(tw), Math.abs(tw) > 58);
      /* hands, thighs and trunk */
      const hc = V().set(B['hand' + s] ? 0 : 0, 0, 0).copy(this.bone('fin1' + s)).lerp(w, 0.35); for (const [o, r] of [['L', 0.07], ['R', 0.07]] as const) { const t = new THREE.Line3(P['thigh' + o], P['shin' + o]).closestPointToPoint(hc, true, a).distanceTo(hc); N('hand in thigh mm', Math.max(0, (r * this.h + 0.028 - t) * 1000), t < r * this.h + 0.028 - 0.022); }
      const wd = WIDE[this.body] ?? WIDE.athletic; for (const [q, pad] of [[hc, 0.03], [V().copy(e).lerp(w, 0.55), 0.03]] as const) for (const bn of ['hips', 'chest']) { const l = a.copy(q).applyMatrix4(m.copy(ch.rig.bones[B[bn]].matrixWorld).invert()); if (this.look.species === 'crab') continue; if (l.y < -0.06 || l.y > (bn === 'hips' ? 0.2 : 0.17)) continue; const r = Math.hypot(l.x / (wd[0] + pad), l.z / (wd[1] + pad)), deep = (1 - r) * (wd[1] + pad); N('arm in body mm', Math.max(0, deep * 1000), deep > 0.028); }
    }
    { const s1 = new THREE.Line3(P.shinL, P.footL), s2 = new THREE.Line3(P.shinR, P.footR), f1 = new THREE.Line3(P.footL, P.toeL), f2 = new THREE.Line3(P.footR, P.toeR); let g = 9; for (let i = 0; i <= 6; i++) { const q = s1.at(i / 6, a); g = Math.min(g, s2.closestPointToPoint(q, true, b).distanceTo(q)); } N('shins crossing mm', Math.max(0, 80 - g * 1000), g < 0.055); g = 9; for (let i = 0; i <= 6; i++) { const q = f1.at(i / 6, a); g = Math.min(g, f2.closestPointToPoint(q, true, b).distanceTo(q)); } N('feet crossing mm', Math.max(0, 85 - g * 1000), g < 0.05); }
    /* is the foot on the ball when the ball is played? The last tick before it leaves is the contact picture. */
    if (!play && this.last) {
      const o = this.last.p, kick = p.act >= 1 && p.act <= 7 && p.hit === 1 && !(o.act === p.act && o.hit === 1), head = kick && p.act === 5, planned = o.touch <= 1, touch = p.act === 0 && p.touch > o.touch && p.foot !== o.foot && f.b.owner >= 0 && Math.hypot(f.b.x - p.x, f.b.z - p.z) < 1.7;
      if (kick) { const g = head ? this.prevHead : p.act === 7 ? Math.min(...this.prevGap) /* either foot: the sim swaps them during the wind-up */ : this.prevGap[p.foot]; N((head ? 'head' : ACT[p.act]) + ' contact mm', Math.abs(g) * 1000, Math.abs(g) > 0.03, Math.abs(g) * 1000); }
      if (touch) { const g = Math.min(Math.abs(this.prevGap[0]), Math.abs(this.prevGap[1])); N(planned ? 'dribble contact mm' : 'sudden touch mm', Math.abs(g) * 1000, Math.abs(g) > 0.03); }
      if (p.act === 14 && o.act !== 14) { const g = Math.min(this.prevGap[0], this.prevGap[1], this.prevHead, this.trunk(this.last.b)); N('trap contact mm', Math.max(0, g) * 1000, g > 0.05); }
      if (p.act === 13 && p.actT > 3 && f.b.y < 0.4) { const g = Math.min(this.gap(0, f.b), this.gap(1, f.b)); N('skill gap mm', Math.max(0, g) * 1000, g > 0.1); if (g < -0.035) N('skill foot in ball mm', -g * 1000, true); else N('skill foot in ball mm', Math.max(0, -g * 1000), false); }
    }
    if (!play) { this.prevGap = [this.gap(0, f.b), this.gap(1, f.b)]; this.prevHead = this.gapHead(f.b); }
    this.last = structuredClone(f);
  }
  trunk(b0: { x: number; y: number; z: number }) { b.set(b0.x, b0.y, b0.z); let g = 9; for (const [x, y, r] of [['hips', 'chest', 0.13], ['chest', 'neck', 0.12], ['thighL', 'shinL', 0.075], ['thighR', 'shinR', 0.075], ['shinL', 'footL', 0.055], ['shinR', 'footR', 0.055]] as const) g = Math.min(g, new THREE.Line3(this.bone(x), this.bone(y)).closestPointToPoint(b, true, a).distanceTo(b) - r - 0.13); return g; }
}

(globalThis as Record<string, unknown>).fetch = async () => new Response(fs.readFileSync(src + '/public/chars/pack.bin')); await loadPack('x');
const recs = opt('rec', '1,2,3,4').split(',').filter(n => n && fs.existsSync(file(n)));
for (const n of recs) { const r = v8.deserialize(fs.readFileSync(file(n))) as Rec, pr = r.looks.map(i => (i < 0 ? new Probe(DAVE_LOOK, 'dave') : new Probe(ROSTER[i].look, ROSTER[i].id))); for (const f of r.frames) f.players.forEach((p, i) => pr[i].frame({ p, b: f.ball }, 'm' + n)); pr.forEach(p => p.ch.dispose()); }
const clips = opt('clips', ''); const ALL = 'idle walk jog sprint turn stop jockey dribble fastdribble close pass lob shoot shoot+still send tackle slide fall fall+back trap k-ready k-diveL k-diveR k-diveR+low k-jump k-catch k-tea stumble shove header bicycle volley'.split(' ').concat(SKILLS.map(s => s.id));
for (const n of clips === 'all' ? ALL : clips.split(',').filter(Boolean)) for (const id of n.startsWith('k-') ? ['dave'] : ['zeke', 'mele', 'priya']) { const s = scenario(n), pr = new Probe(id === 'dave' ? DAVE_LOOK : ROSTER.find(r => r.id === id)!.look, id); for (let k = 0; k < 110; k++) { s.step(k); pr.frame({ p: s.state.players[s.body], b: s.state.ball }, 'clip:' + n); } pr.ch.dispose(); }
for (const n of opt('plays', '').split(',').filter(Boolean)) for (const id of opt('who', 'zeke,mele,priya,odette').split(',')) { const pr = new Probe(ROSTER.find(r => r.id === id)?.look ?? DAVE_LOOK, id), z = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: Math.PI / 2, act: 0, actT: 0, hit: 0, touch: 0 } as unknown as PlayerState; for (let k = 0; k < 420; k++) pr.frame({ p: z, b: { x: 0, y: 0, z: 9 } as BallState }, 'play', 1 / 60, n); pr.ch.dispose(); }

/* ---- the report */
const pc = (v: number[], q: number) => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; }, rows = Object.entries(tally).map(([k, t]) => ({ check: k, n: t.n, mean: +(t.sum / t.n).toFixed(2), p50: +pc(t.vals, 0.5).toFixed(1), p95: +pc(t.vals, 0.95).toFixed(1), max: +pc(t.vals, 1).toFixed(1), bad: t.bad, 'bad%': +((t.bad / t.n) * 100).toFixed(2) }));
console.table(rows.sort((x, y) => x.check.localeCompare(y.check)));
if (!argv.includes('--brief')) { console.log('\nfaults by act (per 1000 frames)'); for (const [k, r] of Object.entries(byAct)) { const { frames, ...rest } = r; console.log(`  ${k.padEnd(11)} ${String(frames).padStart(6)}  ` + Object.entries(rest).sort((x, y) => y[1] - x[1]).map(([n, v]) => `${n} ${((v / frames) * 1000).toFixed(1)}`).join(', ')); } }
const why = opt('why', ''); if (why) { const c: Record<string, number> = {}; for (const h of hits) if (h.kind === why) { const [, , what, , ...rest] = h.at.split(' '), k = what + ' ' + rest.join(' '); c[k] = (c[k] ?? 0) + 1; } console.log(`where ${why}:`, Object.entries(c).sort((x, y) => y[1] - x[1]).slice(0, 40).map(([k, n]) => `${k} x${n}`).join(', ')); } // --why=pop: which act, tick and joint
const w = +opt('worst', '4'); if (w) for (const k of Object.keys(tally)) { const h = hits.filter(x => x.kind === k).sort((x, y) => y.v - x.v).slice(0, w); if (h.length) console.log(`${k}: ` + h.map(x => `${x.v.toFixed(1)} (${x.at})`).join(' | ')); }
const j = opt('json', ''); if (j) fs.writeFileSync(j, JSON.stringify(rows, null, 1));
