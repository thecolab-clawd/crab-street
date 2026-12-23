// Bodies in motion, measured on the posed skeleton: do feet meet the ball, push off the floor, and stay out of each other's way?
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { loadPack } from '../client/chars/pack.ts'; import { Character } from '../client/chars/character.ts'; import { scenario } from '../client/chars/viewsim.ts'; import { B } from '../client/chars/rig.ts';
import { ROSTER } from '../shared/content/roster.ts'; import type { BallState, PlayerState } from '../shared/types.ts';

const ctx: unknown = new Proxy({}, { get: (_t, k) => (k === 'getImageData' || k === 'createImageData' ? (_a: number, _b: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => ctx), set: () => true });
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }) }, Path2D: class { constructor() { return ctx as object; } } });
const real = globalThis.fetch; globalThis.fetch = (async () => new Response(fs.readFileSync('public/chars/pack.bin'))) as typeof fetch; await loadPack('pack'); globalThis.fetch = real;

const PEOPLE = ['zeke', 'mele', 'priya'], a = new THREE.Vector3(), m = new THREE.Matrix4();
interface Frame { k: number; p: PlayerState; b: BallState; at(bone: string): THREE.Vector3; gap(foot: number): number; feet: { z: number; low: number }[] }
/** Every frame of a scenario, posed. gap: metres between that shoe's skin and the ball. */
function film(name: string, id: string, ticks: number, look: (f: Frame) => void) {
  const s = scenario(name), ch = new Character(ROSTER.find(r => r.id === id)!.look, null, 'low'), g = (ch as unknown as { built: { lods: THREE.BufferGeometry[] } }).built.lods[0], P = g.getAttribute('position'), I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight');
  const shoes = ['L', 'R'].map(q => { const o: number[] = []; for (let n = 0; n < P.count; n++) { let w = 0; for (let e = 0; e < 4; e++) if ([B['foot' + q], B['toe' + q]].includes(I.getComponent(n, e))) w += W.getComponent(n, e); if (w > 0.75) o.push(n); } return o.filter((_n, i) => i % 5 === 0); });
  for (let k = 0; k < ticks; k++) {
    s.step(k); const p = s.state.players[s.body], b = s.state.ball; ch.update(p, b, 1 / 60, (k + 1) / 60); ch.root.updateMatrixWorld(true); const S = ch.rig.skeleton, M = [B.footL, B.toeL, B.footR, B.toeR].map(i => m.multiplyMatrices(S.bones[i].matrixWorld, S.boneInverses[i]).clone());
    const skin = shoes.map((v, f) => v.map(n => { const x = new THREE.Vector3(); let w = 0; for (let e = 0; e < 4; e++) { const j = [B.footL, B.toeL, B.footR, B.toeR].indexOf(I.getComponent(n, e)), q = W.getComponent(n, e); if (j < 0 || j >> 1 !== f) continue; x.addScaledVector(a.fromBufferAttribute(P, n).applyMatrix4(M[j]), q); w += q; } return x.divideScalar(w || 1); }));
    look({ k, p, b, at: n => new THREE.Vector3().setFromMatrixPosition(S.bones[B[n]].matrixWorld), gap: f => Math.min(...skin[f].map(v => v.distanceTo(b as unknown as THREE.Vector3))) - 0.13, feet: skin.map(v => ({ z: v.reduce((q, x) => q + (x.x - p.x) * Math.cos(p.face) + (x.z - p.z) * Math.sin(p.face), 0) / v.length, low: Math.min(...v.map(x => x.y)) })) });
  } ch.dispose();
}

test('a kick, a volley and a trap all happen on the ball', () => {
  for (const id of PEOPLE) for (const [name, act, most] of [['pass', 1, 12], ['lob', 2, 12], ['shoot', 3, 12], ['shoot+still', 3, 12], ['volley', 4, 15], ['trap', 14, 15]] as const) {
    let was = [9, 9], prev = 0, hit = 0, seen = false; film(name, id, 60, f => { const now = act === 14 ? f.p.act === 14 : f.p.act === act && f.p.hit === 1; if (now && !prev && !seen) { seen = true; hit = Math.min(...was.map(Math.abs)) * 1000; } prev = +now; was = [f.gap(0), f.gap(1)]; });
    assert.ok(seen, `${name} never happened`); assert.ok(hit < most, `${id} ${name}: foot ${hit.toFixed(0)} mm from the ball`);
  }
});
test('dribbling is running: feet reach the floor and push off behind him', () => {
  for (const id of PEOPLE) for (const name of ['dribble', 'fastdribble', 'stop']) {
    let air = 0, most = 0, back = 9; film(name, id, 110, f => { if (f.k < 30) return; air = f.feet.some(q => q.low < 0.02) ? 0 : air + 1; most = Math.max(most, air); back = Math.min(back, f.feet[0].z, f.feet[1].z); });
    assert.ok(most <= 16, `${id} ${name}: ${most} frames without touching the floor`); if (name !== 'stop') assert.ok(back < -0.35, `${id} ${name}: trailing foot only ${(-back * 100).toFixed(0)} cm behind`);
  }
});
test('knees stay out over the feet when he waits for the ball', () => {
  for (const id of PEOPLE) film('idle', id, 60, f => { if (f.k < 59) return; for (const [s, g] of [['L', 1], ['R', -1]] as const) { const h = f.at('thigh' + s), n = f.at('shin' + s), q = f.at('foot' + s), t = (h.y - n.y) / (h.y - q.y), side = new THREE.Vector3(Math.sin(f.p.face), 0, -Math.cos(f.p.face)), out = n.sub(h.lerp(q, t)).dot(side) * g * 1000; assert.ok(out > 25, `${id}: ${s} knee ${out.toFixed(0)} mm outside the line from hip to ankle`); } });
});
test('a sidestep never crosses the ankles', () => {
  for (const id of PEOPLE) film('jockey', id, 45, f => { if (f.k < 12) return; const l = f.at('footL'), r = f.at('footR'), apart = (l.x - r.x) * Math.sin(f.p.face) - (l.z - r.z) * Math.cos(f.p.face); assert.ok(apart > 0.05, `${id}: ankles ${(apart * 100).toFixed(0)} cm apart at ${f.k}`); });
});
