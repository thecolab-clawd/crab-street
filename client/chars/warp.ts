// One sculpt, many people. Body types scale each bone's flesh about its joint; faces are smooth warps of the head.
// Clothes, hair and hats go through the same functions as the skin, so everything keeps fitting.
import { B, BONES, CRAB_JOINTS, EYE, NB, type V3 } from './rig.ts';
import type { Appearance } from '../../shared/types.ts';

const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const g1 = (v: number, c: number, r: number) => { const a = (v - c) / r; return a > 3 || a < -3 ? 0 : Math.exp(-a * a); };

interface BodySpec { chest: V3; waist: V3; hips: V3; arm: number; armL: number; leg: number; thigh: number; legL: number; neck: number; hand: number; foot: number; belly: number; bust: number; shoulders: number }
const base: BodySpec = { chest: [1, 1, 1], waist: [1, 1, 1], hips: [1, 1, 1], arm: 1.08, armL: 1, leg: 1.05, thigh: 1.02, legL: 0.965, neck: 1.04, hand: 1.13, foot: 1.1, belly: 0, bust: 0, shoulders: 1.1 };
const BODY: Record<Appearance['body'], BodySpec> = {
  athletic: { ...base, chest: [1.05, 1, 1.04], waist: [0.97, 1, 0.99], hips: [0.97, 1, 0.98], shoulders: 1.17, arm: 1.12, leg: 1.08 },
  slim: { ...base, chest: [0.88, 1, 0.86], waist: [0.85, 1, 0.86], hips: [0.89, 1, 0.88], arm: 0.86, leg: 0.88, thigh: 0.83, neck: 0.88, hand: 1.08, foot: 1.07, shoulders: 1.0 },
  stocky: { ...base, chest: [1.2, 0.97, 1.24], waist: [1.3, 0.97, 1.34], hips: [1.14, 1, 1.2], arm: 1.4, armL: 0.97, leg: 1.28, thigh: 1.25, legL: 0.89, neck: 1.26, hand: 1.26, foot: 1.17, belly: 0.045, shoulders: 1.3 },
  tall: { ...base, chest: [1.02, 1.05, 0.96], waist: [0.92, 1.07, 0.92], hips: [0.93, 1.02, 0.93], arm: 1.0, armL: 1.08, leg: 0.98, thigh: 0.93, legL: 1.06, neck: 1.0, hand: 1.18, foot: 1.16, shoulders: 1.22 },
  curvy: { ...base, chest: [0.95, 0.98, 1], waist: [0.95, 1, 1.0], hips: [1.15, 1, 1.15], arm: 1.0, armL: 0.96, leg: 1.12, thigh: 1.22, legL: 0.93, neck: 0.92, hand: 1.06, foot: 1.05, bust: 0.034, shoulders: 1.02 },
};
/** Face shapes. Widths are fractions; gon pushes the corner of the jaw out; chin is metres of extra chin; hollow sinks the cheek; eyes scales them. */
interface HeadSpec { jawW: number; gon: number; faceL: number; chin: number; chinW: number; cheek: number; bone: number; skullW: number; skullH: number; brow: number; ears: number; earOut: number; hollow: number; eyes: number; apart: number; age: number }
const h = (o: Partial<HeadSpec>): HeadSpec => ({ jawW: 0, gon: 0, faceL: 0, chin: 0, chinW: 0, cheek: 0, bone: 0, skullW: 0, skullH: 0, brow: 0, ears: 0, earOut: 0, hollow: 0, eyes: 0, apart: 0, age: 0, ...o });
export const HEADS: HeadSpec[] = [
  h({ jawW: 0.02 }),                                                                                                                  // oval
  h({ jawW: 0.13, gon: 0.011, chinW: 0.5, chin: 0.004, brow: 0.004, faceL: 0.05, skullW: 0.0, eyes: -0.06, ears: 0.06 }),               // square
  h({ jawW: 0.13, faceL: -0.05, cheek: 0.0075, chinW: 0.25, chin: -0.002, skullW: 0.05, skullH: -0.03, ears: -0.04 }),                   // round
  h({ jawW: -0.06, faceL: 0.17, chinW: 0.1, chin: 0.005, cheek: -0.004, hollow: 0.003, skullW: -0.055, skullH: 0.03, ears: 0.02, earOut: 0.05, apart: -0.001 }), // long
  h({ jawW: -0.17, chinW: -0.22, chin: 0.001, bone: 0.004, cheek: 0.003, faceL: -0.01, skullW: 0.05, eyes: 0.06, ears: -0.1 }),          // heart
  h({ jawW: 0.2, gon: 0.016, chinW: 0.75, chin: 0.011, brow: 0.0065, faceL: 0.07, skullW: -0.02, skullH: -0.04, eyes: -0.1, ears: 0.04 }), // heavy jaw
  h({ jawW: -0.1, gon: 0.003, bone: 0.0085, hollow: 0.005, faceL: 0.07, chinW: -0.12, chin: 0.003, skullW: -0.01, eyes: 0.02 }),         // diamond
  h({ jawW: 0.04, gon: 0.007, faceL: 0.12, chinW: 0.35, chin: 0.008, bone: 0.006, hollow: 0.0065, brow: 0.007, eyes: -0.08, ears: 0.34, earOut: 0.15, age: 0.75 }), // weathered
];
interface NoseSpec { w: number; wing: number; len: number; out: number; tip: number; ball: number; hook: number; skew: number; flat: number }
const nz = (o: Partial<NoseSpec>): NoseSpec => ({ w: 0, wing: 0, len: 0, out: 0, tip: 0, ball: 0, hook: 0, skew: 0, flat: 0, ...o });
/** w bridge width, wing nostril width, len down, out forwards, tip turned up, ball tip size, hook hump on the bridge, skew sideways, flat sinks the bridge. */
const NOSE: Record<string, NoseSpec> = {
  straight: nz({ out: 0.001 }), button: nz({ len: -0.006, out: -0.003, tip: 0.0045, ball: 0.16, w: -0.05, flat: 0.004 }), broad: nz({ w: 0.3, wing: 0.5, ball: 0.2, out: -0.002, flat: 0.003 }), long: nz({ len: 0.012, out: 0.009, w: -0.12, wing: -0.12, ball: -0.1 }),
  hooked: nz({ len: 0.009, out: 0.008, hook: 0.01, tip: -0.003, w: 0.1, ball: 0.05 }), snub: nz({ len: -0.003, tip: 0.009, out: 0.0025, ball: -0.05, flat: 0.0045 }), broken: nz({ w: 0.42, wing: 0.25, ball: 0.22, hook: 0.006, skew: 0.0085, out: 0.0015, len: 0.003 }),
};
const MOUTH: Record<string, { full: number; w: number; smirk: number }> = { neutral: { full: 0, w: 0.04, smirk: 0 }, full: { full: 0.36, w: 0.06, smirk: 0 }, thin: { full: -0.45, w: 0.1, smirk: 0 }, wide: { full: 0.1, w: 0.22, smirk: 0.0008 }, smirk: { full: 0.05, w: 0.14, smirk: 0.0038 }, pout: { full: 0.45, w: -0.12, smirk: 0 } };
/** open/low are resting lid rotations (radians, + closes); tilt turns the lid line; hood drops the fold over the lid, thin squashes the eye's height. */
export const EYES: Record<string, { size: number; tilt: number; open: number; low: number; hood: number; lash: boolean }> = {
  almond: { size: 0.09, tilt: 0.07, open: 0.05, low: 0.03, hood: 0, lash: false }, round: { size: 0.16, tilt: 0.02, open: 0.0, low: 0.0, hood: 0, lash: true }, hooded: { size: 0.05, tilt: -0.06, open: 0.16, low: 0.05, hood: 0.0055, lash: false },
  sharp: { size: 0.1, tilt: 0.16, open: 0.11, low: 0.06, hood: 0, lash: true }, sleepy: { size: 0.09, tilt: -0.07, open: 0.22, low: 0, hood: 0.001, lash: false }, wide: { size: 0.19, tilt: 0.04, open: -0.05, low: 0, hood: 0, lash: true }, mono: { size: 0.06, tilt: 0.12, open: 0.09, low: 0.05, hood: 0.0065, lash: false },
};

/** Stylised proportions: about six heads tall. */
export const HEAD_SCALE = 1.2;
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
  const age = Math.max(f.age, look.age ?? 0), size = (1 + eye.size) * (1 + f.eyes) - 1, ct = Math.cos(eye.tilt), st = Math.sin(eye.tilt), M = 1.5715;
  const face = (x0: number, y0: number, z0: number) => {
    let x = x0, y = y0, z = z0; const X = Math.abs(x0), s = x0 < 0 ? -1 : 1;
    if (y0 > 1.47) {
      const gate = ss(1.47, 1.51, y0), low = ss(1.645, 1.555, y0) * ss(1.47, 1.525, y0 + z0 * 0.4) * gate, front = ss(-0.03, 0.05, z0), up = ss(1.62, 1.76, y0);
      // Eyes first: scale and turn about each centre so fold, lower lid and eyeball agree.
      if (z0 > 0) {
        const dx = X - EYE[0], dy = y0 - EYE[1], dz = z0 - EYE[2], r = Math.sqrt(dx * dx + dy * dy + dz * dz), k = 1 - ss(0.042, 0.066, r * (1 - 0.3 * ss(-0.012, 0.03, dx)));
        if (k > 0) {
          const es = 1 + size * k, c = 1 + (ct - 1) * k, n = st * k; x = s * (EYE[0] + f.apart * k + (dx * c - dy * n) * es); y = EYE[1] + (dx * n + dy * c) * es; z = EYE[2] + dz * es;
          const el = Math.atan2(dy, Math.hypot(dx, dz)), az = Math.atan2(dx, Math.max(dz, 0.001));
          if (eye.hood) { const q = g1(el, 0.78, 0.26) * ss(1.5, 0.7, Math.abs(az)) * ss(0.03, 0.036, r); y -= eye.hood * q; z += eye.hood * 0.35 * q; }
          if (age) { const q = ss(1.2, 0.6, Math.abs(az)) * ss(0.055, 0.045, r); z += age * q * (0.0016 * g1(el, -0.68, 0.14) - 0.0032 * g1(el, -0.92, 0.09)); y -= age * 0.002 * g1(el, 0.75, 0.25) * ss(0.2, 0.9, az) * ss(0.03, 0.036, r); }
        }
      }
      // Nose, about its root.
      const nw = g1(X, 0, 0.0225) * ss(1.59, 1.6, y0) * ss(1.695, 1.662, y0) * ss(0.08, 0.102, z0);
      if (nw > 0.001) {
        const t = Math.min(1, Math.max(0, (1.672 - y0) / 0.066)), tip = ss(0.62, 0.95, t); // 0 root, 1 underside
        x += x0 * nw * (nose.w * 0.85 * (1 - tip * 0.6) + nose.ball * tip * ss(0.02, 0.012, X) + nose.wing * tip * ss(0.007, 0.014, X)); y += nw * (-nose.len * t + nose.tip * tip * ss(0.095, 0.13, z0) + nose.ball * (y0 - 1.6135) * tip * 0.8);
        z += nw * (nose.out * t + nose.hook * g1(t, 0.42, 0.26) - nose.flat * g1(t, 0.25, 0.4) + nose.ball * 0.05 * tip * ss(0.105, 0.125, z0)); x += nw * nose.skew * Math.sin(t * 4.4) * (t < 0.72 ? 1 : 0.7);
      }
      const mw = g1(X, 0, 0.044) * g1(y0, M, 0.02) * ss(0.055, 0.085, z0);
      if (mw > 0.001) { { const dy = y0 - M; y += Math.sign(dy) * Math.max(0, Math.abs(dy) - 0.0022) * mouth.full * mw * 1.2; } z += mouth.full * 0.0055 * mw * g1(X, 0, 0.026); x += x0 * mouth.w * mw; y += mouth.smirk * mw * ss(0.008, 0.032, x0); }
      x += x0 * (f.jawW * low + f.skullW * up + f.chinW * ss(1.568, 1.54, y0) * ss(0.02, 0.06, z0) * g1(X, 0, 0.055) * gate)
        + s * (f.cheek * g1(y0, 1.598, 0.036) * front * ss(0.02, 0.06, X) + f.bone * g1(y0, 1.624, 0.02) * front * ss(0.035, 0.07, X) + f.gon * g1(y0, 1.572, 0.024) * g1(z0, 0.0, 0.036) * ss(0.03, 0.07, X) - f.hollow * g1(y0, 1.592, 0.018) * front * ss(0.03, 0.06, X));
      z += f.cheek * 0.75 * g1(y0, 1.6, 0.03) * g1(X, 0.052, 0.028) * front + f.bone * 0.5 * g1(y0, 1.622, 0.016) * g1(X, 0.062, 0.02) * front - f.hollow * 0.8 * g1(y0, 1.588, 0.015) * g1(X, 0.05, 0.016) * front
        + f.brow * g1(y0, 1.694, 0.015) * front * ss(0.1, 0.06, X) + f.chin * 0.9 * g1(y0, 1.543, 0.02) * g1(X, 0, 0.04) * ss(0.03, 0.07, z0);
      y += (y0 - EYE[1]) * (y0 < EYE[1] ? f.faceL * ss(1.44, 1.53, y0 + z0 * 0.4) * gate : f.skullH + f.faceL * 0.12) - f.chin * ss(1.568, 1.535, y0) * front * gate;
      const e = ss(0.1, 0.112, X) * ss(1.59, 1.61, y0) * ss(1.71, 1.69, y0) * ss(0.03, 0.015, z0) * ss(-0.055, -0.04, z0);
      if (e > 0) { x += s * (X - 0.1) * (f.ears + f.earOut) * e; y += (y0 - 1.65) * f.ears * e; z += (z0 - 0.004) * f.ears * e; }
      if (age && z0 > 0.02) {
        // Years: the cheek settles over a fold from nose to mouth, a little jowl, softer temples. Fine lines are in the shader.
        const u = Math.min(1, Math.max(0, (1.612 - y0) / 0.05)), fx = 0.0205 + 0.021 * u ** 0.8, w = g1(y0, 1.588, 0.026); z += age * w * (-0.0036 * g1(X, fx, 0.0035) + 0.0026 * g1(X, fx + 0.0095, 0.0065));
        x += s * age * 0.0055 * g1(y0, 1.553, 0.014) * ss(0.03, 0.055, X); y -= age * 0.004 * g1(y0, 1.558, 0.014) * ss(0.03, 0.055, X); x -= s * age * 0.004 * g1(y0, 1.69, 0.025) * ss(0.06, 0.09, X);
      }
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
  // Everything on the head shares the head's own placement. Its joints were moved by the face warp, and so were the vertices; counting that twice pulls lips apart on long faces.
  for (let i = 0; i < NB; i++) { let q = i; while (q > B.head) q = BONES[q].parent; if (q === B.head) for (let k = 0; k < 3; k++) P[i * 3 + k] = P[B.head * 3 + k]; }
  const es = 1 + size;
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
