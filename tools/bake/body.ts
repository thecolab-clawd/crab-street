// The human sculpt: one neutral athletic body. Body types and faces are warps applied at run time (client/chars/warp.ts).
import { type P3, type Sdf, abs, bump, clamp, cone, curve, ellipsoid, hypot, len, lerp, max, min, smax, smin, sstep, ssub, tube, tubeD, box, sin, cos } from './sdf.ts';
import { face } from './head.ts';

/* ------------------------------------------------ torso, neck */
export const torso: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = ellipsoid(x, y, z, 0, 1.285, -0.014, 0.15, 0.162, 0.099);                     // rib cage, widest high up
  d = smin(d, ellipsoid(x, y, z, 0, 1.08, -0.002, 0.115, 0.15, 0.083), 0.1);            // waist
  d = smin(d, ellipsoid(x, y, z, 0, 0.945, -0.006, 0.129, 0.09, 0.091), 0.08);          // pelvis
  d = smin(d, ellipsoid(x, y, z, 0.06, 0.902, -0.05, 0.068, 0.076, 0.062), 0.045);      // glute
  d = smin(d, ellipsoid(x, y, z, 0.066, 1.318, 0.037, 0.088, 0.056, 0.046), 0.035);     // pec: a broad slab with a definite lower edge
  d = smin(d, cone(x, y, z, [0.112, 1.325, -0.045], [0.078, 1.15, -0.042], 0.055, 0.032), 0.05); // lat, gives the V from behind
  d = smin(d, cone(x, y, z, [0.018, 1.49, -0.036], [0.158, 1.398, -0.026], 0.037, 0.036), 0.06);  // trapezius slopes from neck to shoulder point
  d = smin(d, ellipsoid(x, y, z, 0.085, 1.34, -0.088, 0.05, 0.062, 0.026), 0.04);       // shoulder blade
  d = smin(d, cone(x, y, z, [0.02, 1.394, 0.05], [0.155, 1.405, 0.008], 0.0115, 0.014), 0.03);   // collarbone
  d += 0.0045 * bump(x, y, z, 0, 1.12, 0.085, 0.01, 0.12, 0.05) + 0.004 * bump(x, y, z, 0, 1.31, 0.09, 0.012, 0.055, 0.05) + 0.007 * bump(x, y, z, 0, 1.18, -0.1, 0.016, 0.2, 0.06); // midline, sternum, spine
  d -= 0.0035 * (bump(x, y, z, 0.034, 1.165, 0.085, 0.022, 0.018, 0.04) + bump(x, y, z, 0.034, 1.115, 0.085, 0.022, 0.018, 0.04)); // a hint of abdominals
  return d;
};
export const neck: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = cone(x, y, z, [0, 1.38, -0.034], [0, 1.58, -0.022], 0.066, 0.06);
  d = smin(d, cone(x, y, z, [0.064, 1.575, -0.026], [0.014, 1.41, 0.04], 0.0145, 0.0095), 0.024); // sternomastoid
  return smin(d, ellipsoid(x, y, z, 0, 1.478, 0.028, 0.012, 0.016, 0.012), 0.02);
};
/* ------------------------------------------------ arm (left side, x > 0) */
const WR: P3 = [0.53, 1.02, -0.004];
/** Arm frame: a metres from the shoulder, u across (down and in), w forward. Muscles are placed in it. */
const AX = (a: number, u: number, w: number): P3 => [0.178 + (a - u) * Math.SQRT1_2, 1.372 - (a + u) * Math.SQRT1_2, w - 0.018];
const ARM = { bone: [AX(0, 0, 0), AX(0.258, 0, -0.006)], delt: [AX(-0.012, -0.012, 0.002), AX(0.062, -0.01, 0.002), AX(0.128, -0.006, 0)], delF: [AX(0.0, 0.0, 0.022), AX(0.085, -0.003, 0.014)], bi: [AX(0.1, 0.004, 0.018), AX(0.165, 0.004, 0.022), AX(0.222, 0.002, 0.014)], tri: [AX(0.06, 0.006, -0.022), AX(0.13, 0.002, -0.026), AX(0.215, 0, -0.022)],
  fore: [AX(0.252, 0, -0.004), AX(0.498, 0, 0.014)], brach: [AX(0.215, -0.012, 0.006), AX(0.3, -0.011, 0.013), AX(0.4, -0.004, 0.014)], flex: [AX(0.262, 0.012, -0.002), AX(0.325, 0.013, 0.002), AX(0.42, 0.006, 0.01)] };
const T_ = { delt: tube(curve(ARM.delt, 6), [0.05, 0.047, 0.027]), bi: tube(curve(ARM.bi, 6), [0.022, 0.0335, 0.02]), tri: tube(curve(ARM.tri, 6), [0.03, 0.0335, 0.02]), brach: tube(curve(ARM.brach, 6), [0.016, 0.0275, 0.017]), flex: tube(curve(ARM.flex, 6), [0.02, 0.0285, 0.017]) };
export const arm: Sdf = (x, y, z) => {
  let d = cone(x, y, z, ARM.bone[0], ARM.bone[1], 0.04, 0.031);
  d = smin(d, tubeD(x, y, z, T_.delt), 0.022);                                             // deltoid: full cap, tucks in at the insertion
  d = smin(d, cone(x, y, z, ARM.delF[0], ARM.delF[1], 0.032, 0.022), 0.022);
  d = smin(d, tubeD(x, y, z, T_.bi), 0.016);
  d = smin(d, tubeD(x, y, z, T_.tri), 0.018);
  let f = cone(x, y, z, ARM.fore[0], ARM.fore[1], 0.031, 0.0215);
  f = smin(f, tubeD(x, y, z, T_.brach), 0.02);                                             // outer forearm swells just below the elbow
  f = smin(f, tubeD(x, y, z, T_.flex), 0.02);
  d = smin(d, f, 0.028);
  return smin(d, ellipsoid(x, y, z, 0.366, 1.194, -0.05, 0.011, 0.011, 0.012), 0.018);     // point of the elbow
};
/* Hand frame: a = along the arm, w = towards the thumb (+z), n = palm side. */
const R2 = Math.SQRT1_2;
export const handPt = (a: number, w: number, n: number): P3 => [WR[0] + (a - n) * R2, WR[1] - (a + n) * R2, WR[2] + w + 0.004];
const fingers = ([[0.0335, 0.098, 0.084, 0.0112], [0.0112, 0.104, 0.093, 0.0116], [-0.0115, 0.1, 0.086, 0.011], [-0.0325, 0.09, 0.068, 0.0097]] as const).map(([w, a, l, r], i) => {
  const c = 0.12 + i * 0.05, bend = [0, 0.24, 0.44, 0.74, 1]; // relaxed: outer fingers curl more
  return tube(bend.map((t): P3 => handPt(a + l * t * (1 - 0.14 * t), w * (1 + 0.1 * t), l * c * t * t * 2.2)), [r * 1.12, r * 0.98, r * 1.05, r * 0.96, r * 0.82]);
});
const thumbT = tube([handPt(0.022, 0.024, 0.008), handPt(0.052, 0.049, 0.016), handPt(0.068, 0.057, 0.0195), handPt(0.084, 0.0625, 0.022), handPt(0.107, 0.066, 0.027)], [0.0185, 0.0138, 0.0128, 0.0134, 0.0098]);
export const hand: Sdf = (x, y, z) => {
  const dx = x - WR[0], dy = y - WR[1], a = (dx - dy) * R2, n = -(dx + dy) * R2, w = z - WR[2] - 0.004;
  const wide = lerp(0.026, 0.0445, sstep(0, 0.075, a));
  let d = box(a - 0.054, n - 0.002 + 0.0035 * sstep(0.02, 0.045, abs(w)), w, 0.05, 0.0145, wide, 0.0138) * 0.9;  // back of the hand is gently arched
  d = smin(d, cone(a, n, w, [-0.02, 0, 0], [0.03, 0, 0], 0.022, 0.0205), 0.024);
  d = smin(d, ellipsoid(a, n, w, 0.04, 0.012, 0.026, 0.033, 0.0135, 0.0165), 0.012);     // thumb pad
  d = smin(d, ellipsoid(a, n, w, 0.05, 0.0105, -0.028, 0.036, 0.011, 0.012), 0.012);     // heel of the hand
  let f = 1e9; for (const t of fingers) f = min(f, tubeD(x, y, z, t, 0.05));
  d = smin(d, f, 0.0075);
  for (const [w0, a0] of [[0.0335, 0.098], [0.0112, 0.104], [-0.0115, 0.1], [-0.0325, 0.09]]) d -= 0.0032 * bump(a, n, w, a0, -0.011, w0, 0.011, 0.01, 0.0075); // knuckles
  return smin(d, tubeD(x, y, z, thumbT), 0.014);
};
export const nails: Sdf = (x, y, z) => {
  let d = 1e9;
  for (const t of fingers) { const a = t.pts[3], b = t.pts[4], m = t.r[4]; d = min(d, ellipsoid(x, y, z, lerp(a[0], b[0], 0.99) + m * 0.62, lerp(a[1], b[1], 0.99) + m * 0.5, lerp(a[2], b[2], 0.99), 0.0055, 0.0062, 0.0062)); }
  const e = thumbT.pts[4]; return min(d, ellipsoid(x, y, z, e[0] + 0.0035, e[1] + 0.001, e[2] + 0.0058, 0.0066, 0.0066, 0.0046));
};
/* ------------------------------------------------ leg (left side) */
const HP: P3 = [0.086, 0.9, 0], KN: P3 = [0.105, 0.5, 0.006], AN: P3 = [0.114, 0.105, -0.022];
const LT = {
  calfO: tube(curve([[0.114, 0.49, -0.014], [0.126, 0.392, -0.03], [0.121, 0.3, -0.032], [0.116, 0.2, -0.026]], 8), [0.024, 0.0405, 0.031, 0.017]), calfI: tube(curve([[0.1, 0.49, -0.014], [0.09, 0.375, -0.03], [0.099, 0.27, -0.031], [0.107, 0.18, -0.026]], 8), [0.022, 0.0385, 0.027, 0.016]),
  sweep: tube(curve([[0.112, 0.82, 0.018], [0.119, 0.69, 0.024], [0.117, 0.575, 0.02]], 6), [0.057, 0.05, 0.031]), rect: tube(curve([[0.094, 0.84, 0.034], [0.103, 0.69, 0.041], [0.106, 0.57, 0.03]], 6), [0.044, 0.043, 0.026]), drop: tube(curve([[0.086, 0.66, 0.02], [0.083, 0.585, 0.026], [0.09, 0.54, 0.02]], 6), [0.028, 0.0315, 0.019]),
  ham: tube(curve([[0.092, 0.82, -0.032], [0.102, 0.68, -0.032], [0.106, 0.545, -0.018]], 6), [0.052, 0.045, 0.027]),
};
export const leg: Sdf = (x, y, z) => {
  let d = cone(x, y, z, HP, KN, 0.081, 0.036);
  d = smin(d, tubeD(x, y, z, LT.sweep), 0.03);
  d = smin(d, tubeD(x, y, z, LT.rect), 0.028);
  d = smin(d, tubeD(x, y, z, LT.drop), 0.022);
  d = smin(d, tubeD(x, y, z, LT.ham), 0.035);
  let s = cone(x, y, z, KN, AN, 0.036, 0.0265);
  s = smin(s, tubeD(x, y, z, LT.calfO), 0.024);
  s = smin(s, tubeD(x, y, z, LT.calfI), 0.024);
  s = smin(s, cone(x, y, z, [0.107, 0.44, 0.024], [0.112, 0.14, 0.002], 0.0165, 0.0135), 0.022);  // shin
  s = smin(s, cone(x, y, z, [0.114, 0.2, -0.043], [0.1155, 0.07, -0.062], 0.0095, 0.013), 0.022); // Achilles
  d = smin(d, s, 0.034);
  d = smin(d, ellipsoid(x, y, z, 0.106, 0.512, 0.039, 0.0235, 0.028, 0.0155), 0.016);             // knee cap
  return smin(d, ellipsoid(x, y, z, 0.107, 0.452, 0.032, 0.0135, 0.016, 0.0105), 0.018);          // bump below it
};
const toes = ([[0.102, 0.024, 0.153, 0.0165], [0.124, 0.02, 0.157, 0.0118], [0.142, 0.019, 0.15, 0.0112], [0.157, 0.018, 0.139, 0.0105], [0.169, 0.017, 0.124, 0.0102]] as const);
export const foot: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0.115, 0.12, -0.026], [0.116, 0.05, -0.05], 0.031, 0.032);
  d = smin(d, cone(x, y, z, [0.115, 0.082, -0.008], [0.124, 0.034, 0.09], 0.034, 0.024), 0.028);
  d = smin(d, ellipsoid(x, y, z, 0.132, 0.026, 0.092, 0.043, 0.022, 0.046), 0.022);
  d = smin(d, ellipsoid(x, y, z, 0.117, 0.03, -0.06, 0.031, 0.031, 0.032), 0.018);          // heel
  d = smin(d, min(ellipsoid(x, y, z, 0.086, 0.112, -0.018, 0.0125, 0.0145, 0.0155), ellipsoid(x, y, z, 0.142, 0.1, -0.03, 0.012, 0.0145, 0.0145)), 0.012); // ankle bones
  d += 0.006 * bump(x, y, z, 0.088, 0.008, 0.02, 0.022, 0.018, 0.04);                       // arch
  let t = 1e9; for (const [tx, ty, tz, r] of toes) t = min(t, cone(x, y, z, [tx * 0.8 + 0.026, 0.026, 0.1], [tx, ty, tz], r * 0.92, r));
  d = smin(d, t, 0.0065);
  return smax(d, 0.004 - y, 0.008);
};
/* ------------------------------------------------ head: see head.ts */
export * from './head.ts';
/** Skin all in one piece: head, neck, torso, arms, hands, legs, feet. */
export const body: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = y > 1.6 ? 1 : y < 0.72 ? 1 : torso(x, y, z);
  if (y > 1.3) d = smin(d, neck(x, y, z), 0.03);
  if (y > 0.8 && y < 1.55 && x > 0.04) { const a = arm(x, y, z); d = smin(d, a, 0.055); if (x > 0.44) d = smin(d, hand(x, y, z), 0.012); }
  if (y < 1.05) { let l = leg(x, y, z); if (y < 0.24) l = smin(l, foot(x, y, z), 0.02); d = smin(d, l, y > 0.8 ? 0.03 : 0.012); }
  if (y > 1.42) d = smin(d, face(x, y, z), 0.016);
  return d;
};
