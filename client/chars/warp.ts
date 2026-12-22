// One sculpt, many people. Body types scale each bone's flesh about its joint; faces are smooth warps of the head.
// Clothes, hair and hats go through the same functions as the skin, so everything keeps fitting.
import { B, BONES, CRAB_JOINTS, EYE, NB, type V3 } from './rig.ts';
import type { Appearance } from '../../shared/types.ts';

const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const g1 = (v: number, c: number, r: number) => { const a = (v - c) / r; return a > 3 || a < -3 ? 0 : Math.exp(-a * a); };

interface BodySpec { chest: V3; waist: V3; hips: V3; arm: number; armL: number; leg: number; thigh: number; legL: number; neck: number; hand: number; foot: number; belly: number; bust: number; shoulders: number }
const base: BodySpec = { chest: [1, 1, 1], waist: [1, 1, 1], hips: [1, 1, 1], arm: 1.08, armL: 1, leg: 1.05, thigh: 1.02, legL: 0.965, neck: 1.04, hand: 1.13, foot: 1.1, belly: 0, bust: 0, shoulders: 1.1 };
const BODY: Record<Appearance['body'], BodySpec> = {
  athletic: base,
  slim: { ...base, chest: [0.9, 1, 0.9], waist: [0.88, 1, 0.9], hips: [0.92, 1, 0.92], arm: 0.88, leg: 0.92, thigh: 0.88, neck: 0.9, hand: 1.05, foot: 1.04, shoulders: 1.0 },
  stocky: { ...base, chest: [1.15, 0.97, 1.2], waist: [1.24, 0.97, 1.28], hips: [1.13, 1, 1.18], arm: 1.32, armL: 0.98, leg: 1.2, thigh: 1.2, legL: 0.91, neck: 1.2, hand: 1.22, foot: 1.14, belly: 0.034, shoulders: 1.18 },
  tall: { ...base, chest: [0.99, 1.05, 0.97], waist: [0.94, 1.06, 0.95], hips: [0.96, 1.02, 0.97], arm: 1.0, armL: 1.07, leg: 0.98, thigh: 0.95, legL: 1.03, neck: 1.0, hand: 1.16, foot: 1.14, shoulders: 1.1 },
  curvy: { ...base, chest: [0.95, 0.98, 1], waist: [0.94, 1, 1.0], hips: [1.13, 1, 1.13], arm: 0.98, armL: 0.97, leg: 1.06, thigh: 1.17, legL: 0.94, neck: 0.92, hand: 1.04, foot: 1.03, bust: 0.034, shoulders: 1.0 },
};
interface HeadSpec { jawW: number; faceL: number; chin: number; chinW: number; cheek: number; cheekbone: number; skullW: number; skullH: number; brow: number; ears: number; age: number }
const h = (o: Partial<HeadSpec>): HeadSpec => ({ jawW: 0, faceL: 0, chin: 0, chinW: 0, cheek: 0, cheekbone: 0, skullW: 0, skullH: 0, brow: 0, ears: 0, age: 0, ...o });
export const HEADS: HeadSpec[] = [
  h({}),                                                                                         // oval
  h({ jawW: 0.13, chinW: 0.22, chin: 0.002, brow: 0.004, skullW: 0.02, ears: 0.1 }),                // square
  h({ jawW: 0.08, faceL: -0.055, cheek: 0.011, chin: -0.004, skullW: 0.055, skullH: -0.02 }),       // round
  h({ jawW: -0.05, faceL: 0.085, chin: 0.005, cheek: -0.004, skullW: -0.045, ears: 0.1 }),          // long
  h({ jawW: -0.13, chinW: -0.2, chin: -0.001, cheekbone: 0.004, skullW: 0.03, ears: -0.08 }),       // heart
  h({ jawW: 0.21, chinW: 0.32, chin: 0.009, brow: 0.0055, cheek: 0.004, skullW: 0.0, skullH: -0.02, ears: 0.08 }), // heavy jaw
  h({ jawW: -0.085, cheekbone: 0.0075, cheek: -0.005, faceL: 0.025, chinW: -0.05 }),                // diamond
  h({ jawW: 0.02, faceL: 0.05, cheek: -0.0075, cheekbone: 0.005, brow: 0.0055, chin: 0.006, ears: 0.3, age: 1 }),  // weathered
];
interface NoseSpec { w: number; wing: number; len: number; out: number; tip: number; hook: number; skew: number }
const nz = (o: Partial<NoseSpec>): NoseSpec => ({ w: 0, wing: 0, len: 0, out: 0, tip: 0, hook: 0, skew: 0, ...o });
const NOSE: Record<string, NoseSpec> = {
  straight: nz({}), button: nz({ len: -0.007, out: -0.001, tip: 0.005, w: 0.1 }), broad: nz({ w: 0.3, wing: 0.55, out: -0.002, len: -0.001 }), long: nz({ len: 0.009, out: 0.006, w: -0.08 }),
  hooked: nz({ len: 0.006, out: 0.007, hook: 0.0075, tip: -0.003, w: 0.05 }), snub: nz({ len: -0.004, tip: 0.0085, out: 0.001, hook: -0.004 }), broken: nz({ w: 0.22, wing: 0.15, hook: 0.0055, skew: 0.0065, out: 0.002 }),
};
const MOUTH: Record<string, { full: number; w: number; smirk: number }> = { neutral: { full: 0, w: 0, smirk: 0 }, full: { full: 0.42, w: 0.04, smirk: 0 }, thin: { full: -0.42, w: 0.04, smirk: 0 }, wide: { full: 0.05, w: 0.2, smirk: 0 }, smirk: { full: 0, w: 0.07, smirk: 0.0045 }, pout: { full: 0.55, w: -0.16, smirk: 0 } };
/** open/low are resting lid rotations (radians, + closes); tilt turns the lid line. */
export const EYES: Record<string, { size: number; tilt: number; open: number; low: number; lash: boolean }> = {
  almond: { size: 0, tilt: 0.06, open: 0.02, low: 0, lash: false }, round: { size: 0.09, tilt: 0.02, open: -0.07, low: 0.05, lash: true }, hooded: { size: -0.03, tilt: -0.07, open: 0.16, low: 0, lash: false },
  sharp: { size: 0.03, tilt: 0.17, open: 0.06, low: 0.03, lash: true }, sleepy: { size: 0, tilt: -0.1, open: 0.2, low: -0.03, lash: false }, wide: { size: 0.12, tilt: 0.04, open: -0.13, low: 0.09, lash: true }, mono: { size: -0.02, tilt: 0.1, open: 0.17, low: -0.05, lash: false },
};

export const HEAD_SCALE = 1.13;
export interface Warp {
  joints: Float32Array;                                    // bind position per bone, this person
  point(out: Float32Array, o: number, x: number, y: number, z: number, bi: Uint8Array, bw: Uint8Array, v: number, eye: boolean): void;
  footY: number;
}
/** Clawd has one body and it is perfect; only the skeleton differs. */
function crabWarp(): Warp {
  const joints = new Float32Array(NB * 3); BONES.forEach((b, i) => joints.set(CRAB_JOINTS[b.name] ?? b.pos, i * 3));
  return { joints, footY: 0, point(out, o, x, y, z) { out[o] = x; out[o + 1] = y; out[o + 2] = z; } };
}
export function makeWarp(look: Appearance): Warp {
  if (look.species === 'crab') return crabWarp();
  const b = BODY[look.body], f = HEADS[look.head] ?? HEADS[0], nose = NOSE[look.nose] ?? NOSE.straight, mouth = MOUTH[look.mouth] ?? MOUTH.neutral, eye = EYES[look.eyes] ?? EYES.almond;
  const tmp = new Float32Array(3);
  const face = (x0: number, y0: number, z0: number) => {
    let x = x0, y = y0, z = z0; const X = Math.abs(x0), s = x0 < 0 ? -1 : 1;
    if (y0 > 1.47) {
      const gate = ss(1.47, 1.505, y0), low = ss(1.655, 1.545, y0) * ss(1.47, 1.52, y0 + z0 * 0.4) * gate, front = ss(-0.03, 0.05, z0), up = ss(1.62, 1.76, y0);
      // Eyes first: scale about each centre so socket, lids and eyeball agree.
      if (eye.size && z0 > 0) { const dx = X - EYE[0], dy = y0 - EYE[1], dz = z0 - EYE[2], r = Math.sqrt(dx * dx + dy * dy + dz * dz), k = eye.size * (1 - ss(0.036, 0.062, r)); x += s * dx * k; y += dy * k; z += dz * k; }
      // Nose, about its root.
      const nw = g1(X, 0, 0.021) * ss(1.588, 1.601, y0) * ss(1.7, 1.665, y0) * ss(0.088, 0.112, z0);
      if (nw > 0.001) {
        const t = Math.min(1, Math.max(0, (1.68 - y0) / 0.075)); // 0 root, 1 tip
        x += x0 * nw * (nose.w * 0.8 + nose.wing * ss(0.7, 1, t) * ss(0.006, 0.013, X)); y -= nw * nose.len * t; y += nw * nose.tip * ss(0.6, 1, t) * ss(0.1, 0.135, z0);
        z += nw * (nose.out * t + nose.hook * g1(t, 0.45, 0.28)); x += nw * nose.skew * Math.sin(t * 4.2) * (t < 0.75 ? 1 : 0.6);
      }
      const mw = g1(X, 0, 0.045) * g1(y0, 1.567, 0.019) * ss(0.06, 0.09, z0);
      if (mw > 0.001) { y += (y0 - 1.567) * mouth.full * mw * 1.3; z += mouth.full * 0.0055 * mw * g1(X, 0, 0.026); x += x0 * mouth.w * mw; y += mouth.smirk * mw * ss(0.012, 0.034, x0); }
      x += x0 * (f.jawW * low + f.skullW * up + f.chinW * ss(1.565, 1.525, y0) * ss(0.03, 0.07, z0) * gate) + s * (f.cheek * g1(y0, 1.59, 0.04) * front * ss(0.02, 0.06, X) + f.cheekbone * g1(y0, 1.628, 0.022) * front * ss(0.03, 0.065, X));
      z += f.cheek * 0.7 * g1(y0, 1.59, 0.035) * g1(X, 0.05, 0.03) * front + f.brow * g1(y0, 1.688, 0.016) * front * ss(0.1, 0.06, X) + f.chin * 0.8 * g1(y0, 1.525, 0.025) * ss(0.04, 0.08, z0);
      y += (y0 - EYE[1]) * (y0 < EYE[1] ? f.faceL * ss(1.44, 1.52, y0 + z0 * 0.4) * gate : f.skullH + f.faceL * 0.25) - f.chin * ss(1.565, 1.52, y0) * front * gate;
      if (f.ears) { const e = ss(0.106, 0.116, X) * ss(1.59, 1.61, y0) * ss(1.7, 1.685, y0) * ss(0.03, 0.015, z0) * ss(-0.05, -0.035, z0); x += s * (X - 0.107) * f.ears * e; y += (y0 - 1.645) * f.ears * e; }
      if (f.age) z -= 0.003 * g1(X, 0.046, 0.012) * g1(y0, 1.622, 0.008) * front; // tired eyes
    } else if (b.belly || b.bust) {
      if (z0 > -0.06) { const fr = ss(-0.04, 0.06, z0); z += fr * (b.belly * g1(y0, 1.07, 0.11) * g1(X, 0, 0.13) + b.bust * g1(y0, 1.262, 0.058) * g1(X, 0.062, 0.062)); }
    }
    tmp[0] = x; tmp[1] = y; tmp[2] = z;
  };

  /* Per-bone linear part: scale l along the bone, r across it. */
  const S = new Float32Array(NB * 9), P = new Float32Array(NB * 3), J = BONES.map(q => q.pos);
  const diag = (i: number, v: V3) => { S.fill(0, i * 9, i * 9 + 9); S[i * 9] = v[0]; S[i * 9 + 4] = v[1]; S[i * 9 + 8] = v[2]; };
  const along = (i: number, to: V3, l: number, r: number) => { const a = J[i], d = [to[0] - a[0], to[1] - a[1], to[2] - a[2]], n = Math.hypot(d[0], d[1], d[2]); for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) S[i * 9 + u * 3 + v] = (u === v ? r : 0) + ((l - r) * d[u] * d[v]) / (n * n); };
  for (let i = 0; i < NB; i++) diag(i, [1, 1, 1]);
  diag(B.hips, b.hips); diag(B.spine, b.waist); diag(B.chest, b.chest); diag(B.neck, [b.neck, 1, b.neck]);
  // Stylisation: a slightly big head for everyone. Every bone on the head shares it.
  for (let i = 0; i < NB; i++) { let q = i; while (q > B.head) q = BONES[q].parent; if (q === B.head) diag(i, [HEAD_SCALE, HEAD_SCALE, HEAD_SCALE]); }
  for (const s of ['L', 'R']) {
    diag(B['clav' + s], [b.shoulders, 1, (b.chest[2] + b.arm) / 2]);
    along(B['uarm' + s], J[B['farm' + s]], b.armL, b.arm); along(B['farm' + s], J[B['hand' + s]], b.armL, 1 + (b.arm - 1) * 0.8);
    for (const q of ['hand', 'idx1', 'idx2', 'fin1', 'fin2', 'thumb']) diag(B[q + s], [b.hand, b.hand, b.hand]);
    along(B['thigh' + s], J[B['shin' + s]], b.legL, b.thigh); along(B['shin' + s], J[B['foot' + s]], b.legL, b.leg); diag(B['foot' + s], [b.foot, 1, b.foot]); diag(B['toe' + s], [b.foot, 1, b.foot]);
  }
  for (const s of ['tailL', 'tailR', 'hem']) diag(B[s], b.hips); for (const s of ['strL', 'strR', 'pend']) diag(B[s], b.chest);
  const joints = new Float32Array(NB * 3);
  for (let i = 0; i < NB; i++) {
    const p = BONES[i].parent; if (p < 0) { joints.set(J[i], i * 3); continue; }
    if (i >= B.jaw && i < B.hairB1 || i >= B.hairB1 && i <= B.hairT) face(J[i][0], J[i][1], J[i][2]); else { face(J[i][0], J[i][1], J[i][2]); if (J[i][1] > 1.3 && J[i][1] < 1.5) { tmp[0] = J[i][0]; tmp[1] = J[i][1]; tmp[2] = J[i][2]; } }
    const dx = tmp[0] - J[p][0], dy = tmp[1] - J[p][1], dz = tmp[2] - J[p][2], m = p * 9;
    for (let k = 0; k < 3; k++) joints[i * 3 + k] = joints[p * 3 + k] + S[m + k * 3] * dx + S[m + k * 3 + 1] * dy + S[m + k * 3 + 2] * dz;
  }
  const footY = joints[B.footL * 3 + 1] - J[B.footL][1]; // leg length change; subtract so soles stay on the ground
  for (let i = 0; i < NB; i++) joints[i * 3 + 1] -= footY;
  for (let i = 0; i < NB; i++) { const a = J[i], m = i * 9; for (let k = 0; k < 3; k++) P[i * 3 + k] = joints[i * 3 + k] - (S[m + k * 3] * a[0] + S[m + k * 3 + 1] * a[1] + S[m + k * 3 + 2] * a[2]); }
  const ct = Math.cos(eye.tilt), st = Math.sin(eye.tilt), es = 1 + eye.size;
  return {
    joints, footY,
    point(out, o, x, y, z, bi, bw, v, isEye) {
      if (isEye) { // eyeballs and lids stay round: they ride on the warped socket centre
        const s = x < 0 ? -1 : 1, cx = EYE[0] * s; face(cx, EYE[1], EYE[2]); const dx = (x - cx) * es, dy = (y - EYE[1]) * es, dz = (z - EYE[2]) * es;
        tmp[0] += dx * ct - s * dy * st; tmp[1] += s * dx * st + dy * ct; tmp[2] += dz;
      } else face(x, y, z);
      const a = tmp[0], c = tmp[1], d = tmp[2]; let X = 0, Y = 0, Z = 0;
      for (let k = 0; k < 4; k++) { const w = bw[v * 4 + k]; if (!w) continue; const i = bi[v * 4 + k], m = i * 9, q = i * 3, u = w / 255; X += u * (P[q] + S[m] * a + S[m + 1] * c + S[m + 2] * d); Y += u * (P[q + 1] + S[m + 3] * a + S[m + 4] * c + S[m + 5] * d); Z += u * (P[q + 2] + S[m + 6] * a + S[m + 7] * c + S[m + 8] * d); }
      out[o] = X; out[o + 1] = Y; out[o + 2] = Z;
    },
  };
}
