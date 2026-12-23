// Nothing may stand between a match camera and the play. Real courts, real cameras, whole matches of bots: rays go from the lens to the
// ball, to everybody on the pitch and through a grid of screen points, against every solid triangle near the pitch.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { Cameras, sending } from '../client/game/cameras.ts';
import { ROOM, OPEN } from '../client/render/room.ts';
import { PRESETS } from '../client/render/quality.ts';
import { Batch } from '../client/render/uber.ts';
import { U, noiseTex } from '../client/render/util.ts';
import { toView, type Built } from '../client/courts/common.ts';
import { krd } from '../client/courts/krd.ts'; import { bluff } from '../client/courts/bluff.ts'; import { mill } from '../client/courts/mill.ts';
import type { Stage } from '../client/render/stage.ts';
import { cloneState, createBrain, createLocalSession, think, type Brain } from '../shared/sim/index.ts';
import { makeConfig, type HumanOpts } from '../shared/setup.ts';
import { PITCH } from '../shared/constants.ts';
import { Phase, type ControllerDef, type MatchState, type Settings } from '../shared/types.ts';

// ---- a browser that draws nothing: only the geometry matters here
const nothing: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 50 : nothing), apply: () => nothing, set: () => true });
const context = (c: any) => new Proxy({} as any, { get: (t, k) => (k in t ? t[k] : k === 'canvas' ? c : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => nothing), set: (t, k, v) => { t[k] = v; return true; } });
Object.assign(globalThis, { document: { createElement: () => { const c: any = { width: 1, height: 1, style: {}, addEventListener() {} }; c.getContext = () => (c.ctx ??= context(c)); return c; }, fonts: { load: async () => [] } }, ImageData: class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} } });

/** Solid triangles in a grid of cubes, with the shell's own rule for going see-through. */
class Solids {
  T: number[] = []; O: number[] = []; names: string[] = []; shell: boolean[] = []; cells = new Map<number, number[]>(); private seen = new Int32Array(0); private stamp = 0;
  static S = 1.5; key(x: number, y: number, z: number) { return (x + 64) * 16384 + (y + 64) * 128 + (z + 64); }
  tri(p: number[], o: number[] | null, name: string) {
    const lo = [0, 1, 2].map(k => Math.min(p[k], p[k + 3], p[k + 6])), hi = [0, 1, 2].map(k => Math.max(p[k], p[k + 3], p[k + 6])); if (hi[1] < .04 || lo[0] > 40 || hi[0] < -40 || lo[2] > 45 || hi[2] < -30 || lo[1] > 20) return;
    const id = this.names.length; this.names.push(name); this.T.push(...p); this.O.push(...(o ?? [0, 0, 0])); this.shell.push(!!o); const S = Solids.S, a = lo.map((v, k) => Math.max([-28, -1, -21][k], Math.floor(v / S))), b = hi.map((v, k) => Math.min([28, 14, 31][k], Math.floor(v / S)));
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = this.key(x, y, z); let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(id); }
  }
  add(root: THREE.Object3D) {
    root.updateMatrixWorld(true); const v = new THREE.Vector3(), M = new THREE.Matrix4();
    root.traverseVisible(q => {
      const m = q as THREE.InstancedMesh, mt = m.material as THREE.Material | undefined; if (!m.isMesh || !mt || mt.transparent || (m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry || !(mt as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
      const g = m.geometry, P = g.attributes.position, O = g.attributes.aOut, ix = g.index!; for (let n = 0; n < (m.isInstancedMesh ? m.count : 1); n++) { M.copy(m.matrixWorld); if (m.isInstancedMesh) { const L = new THREE.Matrix4(); m.getMatrixAt(n, L); M.multiply(L); }
        for (let t = 0; t < ix.count; t += 3) { const p: number[] = []; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, ix.getX(t + k)).applyMatrix4(M); p.push(v.x, v.y, v.z); } const a = ix.getX(t); this.tri(p, O ? [O.getX(a), O.getY(a), O.getZ(a)] : null, O && O.getZ(a) > 50 ? 'goal frame' : m.isInstancedMesh ? 'hanging' : 'set'); } }
    });
  }
  block(x: number, y: number, z: number, w: number, h: number, d: number, name: string) { const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), P = g.attributes.position, ix = g.index!; for (let t = 0; t < ix.count; t += 3) this.tri([0, 1, 2].flatMap(k => { const i = ix.getX(t + k); return [P.getX(i), P.getY(i), P.getZ(i)]; }), null, name); }
  /** First solid thing on the way from a to b, stopping `short` metres before b. */
  hit(a: THREE.Vector3, bx: number, by: number, bz: number, short = .05): { d: number; name: string; at: number[] } | null {
    if (this.seen.length < this.names.length) this.seen = new Int32Array(this.names.length); const st = ++this.stamp, S = Solids.S, D = [bx - a.x, by - a.y, bz - a.z], L = Math.hypot(...D), o = [a.x, a.y, a.z]; for (let k = 0; k < 3; k++) D[k] /= L; const end = L - short;
    const c = o.map(v => Math.floor(v / S)), step = D.map(v => (v < 0 ? -1 : 1)), dt = D.map(v => (Math.abs(v) < 1e-9 ? 1e9 : S / Math.abs(v))), tm = D.map((v, k) => (Math.abs(v) < 1e-9 ? 1e9 : ((c[k] + (v > 0 ? 1 : 0)) * S - o[k]) / v)); let best = end, id = -1, T = this.T;
    for (let guard = 0; guard < 200; guard++) {
      for (const i of this.cells.get(this.key(c[0], c[1], c[2])) ?? []) { if (this.seen[i] === st) continue; this.seen[i] = st; const q = i * 9, e1x = T[q + 3] - T[q], e1y = T[q + 4] - T[q + 1], e1z = T[q + 5] - T[q + 2], e2x = T[q + 6] - T[q], e2y = T[q + 7] - T[q + 1], e2z = T[q + 8] - T[q + 2], px = D[1] * e2z - D[2] * e2y, py = D[2] * e2x - D[0] * e2z, pz = D[0] * e2y - D[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (det < 1e-9) continue; // back faces are never drawn
        const sx = o[0] - T[q], sy = o[1] - T[q + 1], sz = o[2] - T[q + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue; const rx = sy * e1z - sz * e1y, ry = sz * e1x - sx * e1z, rz = sx * e1y - sy * e1x, v = (D[0] * rx + D[1] * ry + D[2] * rz) / det; if (v < 0 || u + v > 1) continue; const t = (e2x * rx + e2y * ry + e2z * rz) / det;
        if (t > .1 && t < best && !((this.O[i * 3] || this.O[i * 3 + 1]) && a.x * this.O[i * 3] + a.z * this.O[i * 3 + 1] - this.O[i * 3 + 2] > -.05) && !(this.shell[i] && t < 1.3 && o[1] + D[1] * t > 1.3)) { best = t; id = i; } }
      const k = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : tm[1] < tm[2] ? 1 : 2; if (tm[k] > best) break; c[k] += step[k]; tm[k] += dt[k];
    }
    return id < 0 ? null : { d: best, name: this.names[id], at: o.map((v, k) => +(v + D[k] * best).toFixed(1)) };
  }
}
const COURTS = { krd, bluff, mill }, stage = (q: 'low' | 'high') => ({ preset: { ...PRESETS[q], tex: 8 }, renderer: nothing, onQuality: () => () => {} }) as unknown as Stage;
function solids(id: keyof typeof COURTS, alt: boolean, q: 'low' | 'high' = 'high') {
  U.uNoise.value = noiseTex(); Batch.lean = q === 'low'; const b: Built = COURTS[id](alt, stage(q)), s = new Solids(), spots = b.spots.slice(); const room = { ...(b.hints.room ?? OPEN) }, view = toView(b, stage(q));
  for (const t of [0, 40, 90]) { view.update(1 / 60, t, 0, null); if (t) b.root.traverse(o => { if (!(o as THREE.InstancedMesh).isInstancedMesh) (o as any).wasOn = o.visible, void 0; }); if (!t) s.add(b.root); else b.root.traverse(o => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.count < 100) s.add(m); }); }
  for (const p of spots) s.block(p.x, p.sit ? p.y - .4 : p.y, p.z, .5, 2, .45, 'crowd'); return { s, room, view };
}
interface Film { c: ReturnType<typeof makeConfig>; slots: number[]; states: MatchState[] }
const matches = new Map<string, Film>();
function match(name: string, humans: HumanOpts[], seed: number): Film {
  const old = matches.get(name); if (old) return old; const c = makeConfig({ seed, humans, mode: 'first5', introTicks: 30, goalTicks: 60 }), slots = c.controllers.map(d => d.slot), ss = createLocalSession(c, slots), brains: Brain[] = [], states: MatchState[] = [];
  for (let i = 0; i < 60 * 240 && ss.view().phase !== Phase.Over; i++) { ss.update(1 / 60, slot => { const s = ss.state, b = s.controls.find(k => k.slot === slot)!.body; return think(s, c, b, brains[b] ??= createBrain(c, b)); }); ss.drain(); if (i % 2 === 0) states.push(cloneState(ss.view())); }
  const f = { c, slots, states }; matches.set(name, f); return f;
}
interface Tally { frames: number; ball: number; me: number; others: number; cover: number; worst: number; nearest: number; past: number; wide: number; why: Map<string, number> }
function shoot(S: Solids, f: Film, defs: ControllerDef[], camera: Settings['camera'], aspect: number, every = 8): Tally {
  const cams = new Cameras(), cam = new THREE.PerspectiveCamera(37, aspect, .1, 600), set = { camera, camZoom: 1, shake: 0, reducedMotion: true } as Settings, r: Tally = { frames: 0, ball: 0, me: 0, others: 0, cover: 0, worst: 0, nearest: 99, past: 0, wide: 0, why: new Map() }, v = new THREE.Vector3(); let push = 0;
  const why = (k: string, h: { name: string; at: number[] }) => { const n = `${k}: ${h.name} at ${h.at}`; r.why.set(n, (r.why.get(n) ?? 0) + 1); };
  f.states.forEach((s, i) => {
    push += ((sending(s) ? 1 : 0) - push) * .16; const q = cams.update({ state: s, dt: 1 / 30, local: f.slots, defs, settings: set, aspect, push }); if (i % every || s.phase !== Phase.Play) return; cams.apply(cam, q, 1 / 30, set); r.frames++; r.wide = Math.max(r.wide, cam.fov); r.past = Math.max(r.past, cam.position.z);
    const e = cam.position, seen = (x: number, y: number, z: number) => { v.set(x, y, z).project(cam); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; }, clear = (x: number, y: number, z: number, short: number) => { const h = S.hit(e, x, y, z, short); return h && h.name !== 'goal frame' ? h : null; };
    let h = clear(s.ball.x, s.ball.y, s.ball.z, .15); if (h) { r.ball++; why('ball', h); }
    const mine = new Set(s.controls.map(k => k.body)); s.players.forEach((p, k) => { for (const y of [.35, 1, 1.7]) if (seen(p.x, p.y + y, p.z) && (h = clear(p.x, p.y + y, p.z, .3))) { if (mine.has(k)) { r.me++; why('me', h); } else { r.others++; why('other', h); } } });
    // anything big close to the lens, whether or not somebody happens to stand behind it: rays through the screen that stop where they enter the pitch
    let n = 0, all = 0; for (let a = -.9; a < 1; a += .2) for (let b = -.9; b < 1; b += .2) { v.set(a, b, .5).unproject(cam).sub(e).normalize(); const far = v.y < -.02 ? Math.min(60, -e.y / v.y) : 60, x = e.x + v.x * far, z = e.z + v.z * far, cx = Math.max(0, Math.abs(x) - PITCH.halfL + PITCH.cornerR), cz = Math.max(0, Math.abs(z) - PITCH.halfW + PITCH.cornerR), on = Math.hypot(cx, cz) < PITCH.cornerR - .3; if (!on) continue; all++; const g = clear(x, e.y + v.y * far, z, .1); if (g) { n++; r.nearest = Math.min(r.nearest, g.d); why('pitch', g); } }
    if (all) { r.cover += n / all; r.worst = Math.max(r.worst, n / all); }
  }); r.cover /= Math.max(1, r.frames); return r;
}
const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} x${n}`).join('; ');
const GAMES: [string, HumanOpts[], number][] = [['one', [{}], 11], ['duel', [{ team: 0 }, { team: 1 }], 12], ['pair', [{ team: 0 }, { team: 0 }], 13]];
test('the eye can find an obstacle that is there', () => { const s = new Solids(); s.block(0, 0, 12, 4, 8, .5, 'wall'); assert.equal(s.hit(new THREE.Vector3(0, 6, 16), 0, .1, 0)?.name, 'wall'); assert.equal(s.hit(new THREE.Vector3(0, 6, 10), 0, .1, 0), null); });
for (const id of Object.keys(COURTS) as (keyof typeof COURTS)[]) for (const alt of [false, true]) for (const q of ['high', 'low'] as const) test(`${id} ${alt ? 'alt' : 'default'} ${q}: nothing comes between the match cameras and the play`, () => {
  const { s, room } = solids(id, alt, q); Object.assign(ROOM, room); const bad: string[] = [];
  for (const [name, humans, seed] of GAMES) { const f = match(name, humans, seed); for (const camera of ['tele', 'street', 'chase'] as const) for (const aspect of name === 'one' ? [16 / 9, 2.16, .56] : [16 / 9]) {
    if (camera === 'chase' && name !== 'one') continue; const r = shoot(s, f, f.c.controllers, camera, aspect, alt || q === 'low' ? 16 : 8), line = `${id} ${name} ${camera} ${aspect.toFixed(2)}: ${r.frames} frames, ball ${r.ball} me ${r.me} others ${r.others}, pitch covered ${(r.cover * 100).toFixed(2)}% worst ${(r.worst * 100).toFixed(0)}%, lens to z ${r.past.toFixed(1)} fov ${r.wide.toFixed(0)}`; if (process.env.SIGHT) (r.ball + r.me + r.others || r.worst > .02) && console.log(line, top(r.why)); assert.ok(r.frames > 100);
    const wire = Math.ceil(r.frames * .003); if (r.ball > wire || r.me > wire || r.others > wire || r.worst > .05 || r.cover > .001) bad.push(line + ' <- ' + top(r.why)); } }
  // One stay wire crossing the ball for a single frame is a fence. Anything that lingers, or is wider than that, is in the way.
  assert.deepEqual(bad, []);
});
