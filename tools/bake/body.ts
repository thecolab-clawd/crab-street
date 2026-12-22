// The human sculpt: one neutral athletic body. Body types and faces are warps applied at run time (client/chars/warp.ts).
import { type P3, type Sdf, abs, bump, clamp, cone, curve, ellipsoid, hypot, len, lerp, max, min, smax, smin, sstep, ssub, tube, tubeD, box, sin, cos } from './sdf.ts';
import { EYE, EYE_R } from '../../client/chars/rig.ts';

/* ------------------------------------------------ torso, neck */
export const torso: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = ellipsoid(x, y, z, 0, 1.275, -0.014, 0.142, 0.158, 0.096);                    // rib cage
  d = smin(d, ellipsoid(x, y, z, 0, 1.08, -0.004, 0.121, 0.15, 0.086), 0.1);            // waist
  d = smin(d, ellipsoid(x, y, z, 0, 0.945, -0.006, 0.138, 0.095, 0.095), 0.09);         // pelvis
  d = smin(d, ellipsoid(x, y, z, 0.064, 0.9, -0.05, 0.072, 0.078, 0.064), 0.05);        // glute
  d = smin(d, ellipsoid(x, y, z, 0.064, 1.31, 0.034, 0.082, 0.062, 0.046), 0.05);       // pec: a broad slab, not a dome
  d = smin(d, cone(x, y, z, [0.1, 1.31, -0.05], [0.075, 1.16, -0.045], 0.052, 0.036), 0.06); // lat
  d = smin(d, cone(x, y, z, [0.02, 1.465, -0.04], [0.16, 1.395, -0.026], 0.036, 0.04), 0.055); // trapezius
  d = smin(d, cone(x, y, z, [0.022, 1.392, 0.046], [0.15, 1.402, 0.012], 0.012, 0.016), 0.036); // collarbone
  d += 0.004 * bump(x, y, z, 0, 1.12, 0.09, 0.01, 0.12, 0.05) + 0.003 * bump(x, y, z, 0, 1.31, 0.09, 0.012, 0.05, 0.05) + 0.006 * bump(x, y, z, 0, 1.17, -0.1, 0.016, 0.2, 0.06); // midline, sternum, spine
  return d;
};
export const neck: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = cone(x, y, z, [0, 1.38, -0.034], [0, 1.58, -0.022], 0.07, 0.061);
  d = smin(d, cone(x, y, z, [0.066, 1.58, -0.028], [0.016, 1.41, 0.036], 0.013, 0.009), 0.03);
  return smin(d, ellipsoid(x, y, z, 0, 1.478, 0.028, 0.012, 0.016, 0.012), 0.02);
};
/* ------------------------------------------------ arm (left side, x > 0) */
const SH: P3 = [0.18, 1.37, -0.018], EL: P3 = [0.362, 1.188, -0.026], WR: P3 = [0.53, 1.02, -0.004];
export const arm: Sdf = (x, y, z) => {
  let d = cone(x, y, z, SH, EL, 0.046, 0.037);
  d = smin(d, cone(x, y, z, [0.186, 1.366, -0.016], [0.242, 1.306, -0.016], 0.055, 0.036), 0.035);      // deltoid
  d = smin(d, cone(x, y, z, [0.24, 1.305, 0.004], [0.318, 1.228, 0.002], 0.034, 0.03), 0.02);  // biceps
  d = smin(d, cone(x, y, z, [0.24, 1.32, -0.04], [0.325, 1.236, -0.044], 0.034, 0.025), 0.022); // triceps
  let f = cone(x, y, z, EL, WR, 0.036, 0.025);
  f = smin(f, cone(x, y, z, [0.39, 1.166, -0.012], [0.45, 1.102, -0.008], 0.036, 0.027), 0.03); // forearm mass
  d = smin(d, f, 0.05);
  return smin(d, ellipsoid(x, y, z, 0.368, 1.196, -0.05, 0.013, 0.013, 0.012), 0.022);
};
/* Hand frame: a = along the arm, w = towards the thumb (+z), n = palm side. */
const R2 = Math.SQRT1_2;
export const handPt = (a: number, w: number, n: number): P3 => [WR[0] + (a - n) * R2, WR[1] - (a + n) * R2, WR[2] + w + 0.004];
const fingers = ([[0.034, 0.099, 0.082, 0.0108], [0.0115, 0.104, 0.09, 0.0112], [-0.0115, 0.1, 0.083, 0.0106], [-0.0325, 0.09, 0.066, 0.0094]] as const).map(([w, a, l, r], i) => {
  const c = 0.12 + i * 0.05, bend = [0, 0.42, 0.75, 1]; // relaxed: outer fingers curl more
  return tube(bend.map((t): P3 => handPt(a + l * t * (1 - 0.14 * t), w * (1 + 0.1 * t), l * c * t * t * 2.2)), [r * 1.05, r, r * 0.97, r * 0.86]);
});
const thumbT = tube([handPt(0.022, 0.026, 0.008), handPt(0.052, 0.05, 0.016), handPt(0.082, 0.062, 0.022), handPt(0.104, 0.064, 0.027)], [0.0165, 0.0132, 0.0122, 0.0098]);
export const hand: Sdf = (x, y, z) => {
  const dx = x - WR[0], dy = y - WR[1], a = (dx - dy) * R2, n = -(dx + dy) * R2, w = z - WR[2] - 0.004;
  const wide = lerp(0.028, 0.044, sstep(0, 0.07, a));
  let d = box(a - 0.054, n - 0.002, w, 0.05, 0.0155, wide, 0.0148) * 0.9;
  d = smin(d, cone(a, n, w, [-0.02, 0, 0], [0.03, 0, 0], 0.0235, 0.021), 0.024);
  d = smin(d, ellipsoid(a, n, w, 0.038, 0.012, 0.026, 0.03, 0.013, 0.016), 0.014);       // thumb pad
  let f = 1e9; for (const t of fingers) f = min(f, tubeD(x, y, z, t, 0.05));
  d = smin(d, f, 0.009);
  return smin(d, tubeD(x, y, z, thumbT), 0.013);
};
export const nails: Sdf = (x, y, z) => {
  let d = 1e9;
  for (const t of fingers) { const a = t.pts[2], b = t.pts[3], m = t.r[3]; d = min(d, ellipsoid(x, y, z, lerp(a[0], b[0], 0.99) + m * 0.62, lerp(a[1], b[1], 0.99) + m * 0.5, lerp(a[2], b[2], 0.99), 0.0055, 0.0062, 0.0062)); }
  const e = thumbT.pts[3]; return min(d, ellipsoid(x, y, z, e[0] + 0.0035, e[1] + 0.001, e[2] + 0.0058, 0.0066, 0.0066, 0.0046));
};
/* ------------------------------------------------ leg (left side) */
const HP: P3 = [0.09, 0.9, 0], KN: P3 = [0.106, 0.5, 0.008], AN: P3 = [0.114, 0.105, -0.022];
const CALF_O = tube(curve([[0.112, 0.5, -0.012], [0.122, 0.4, -0.03], [0.116, 0.24, -0.026]], 6), [0.03, 0.043, 0.024]), CALF_I = tube(curve([[0.1, 0.5, -0.012], [0.094, 0.385, -0.03], [0.104, 0.24, -0.026]], 6), [0.028, 0.038, 0.022]);
export const leg: Sdf = (x, y, z) => {
  let d = cone(x, y, z, HP, KN, 0.083, 0.043);
  d = smin(d, cone(x, y, z, [0.112, 0.82, 0.03], [0.112, 0.56, 0.018], 0.056, 0.036), 0.045); // quads
  d = smin(d, cone(x, y, z, [0.088, 0.63, 0.024], [0.092, 0.565, 0.02], 0.034, 0.026), 0.035); // teardrop
  d = smin(d, cone(x, y, z, [0.095, 0.8, -0.035], [0.105, 0.56, -0.01], 0.052, 0.034), 0.045); // hamstring
  let s = cone(x, y, z, KN, AN, 0.041, 0.029);
  s = smin(s, tubeD(x, y, z, CALF_O), 0.03);
  s = smin(s, tubeD(x, y, z, CALF_I), 0.03);
  s = smin(s, cone(x, y, z, [0.108, 0.44, 0.028], [0.112, 0.14, 0.004], 0.017, 0.014), 0.024); // shin
  d = smin(d, s, 0.06);
  return smin(d, ellipsoid(x, y, z, 0.107, 0.508, 0.038, 0.026, 0.032, 0.018), 0.026);    // knee cap
};
const toes = ([[0.102, 0.024, 0.153, 0.0165], [0.124, 0.02, 0.157, 0.0118], [0.142, 0.019, 0.15, 0.0112], [0.157, 0.018, 0.139, 0.0105], [0.169, 0.017, 0.124, 0.0102]] as const);
export const foot: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0.115, 0.12, -0.026], [0.116, 0.05, -0.052], 0.033, 0.033);
  d = smin(d, cone(x, y, z, [0.116, 0.08, -0.01], [0.128, 0.032, 0.09], 0.037, 0.024), 0.03);
  d = smin(d, ellipsoid(x, y, z, 0.132, 0.026, 0.092, 0.043, 0.022, 0.046), 0.024);
  d = smin(d, ellipsoid(x, y, z, 0.117, 0.03, -0.055, 0.032, 0.031, 0.034), 0.02);
  d = smin(d, min(ellipsoid(x, y, z, 0.085, 0.112, -0.018, 0.014, 0.015, 0.016), ellipsoid(x, y, z, 0.143, 0.1, -0.03, 0.013, 0.015, 0.015)), 0.016); // ankle bones
  let t = 1e9; for (const [tx, ty, tz, r] of toes) t = min(t, cone(x, y, z, [tx * 0.8 + 0.026, 0.026, 0.1], [tx, ty, tz], r * 0.95, r));
  d = smin(d, t, 0.008);
  return smax(d, 0.004 - y, 0.008);
};
/* ------------------------------------------------ head */
const HELIX = tube(curve([[-0.002, 1.657, 0.008], [0.003, 1.675, 0.006], [0.006, 1.683, -0.007], [0.007, 1.673, -0.022], [0.006, 1.65, -0.026], [0.003, 1.632, -0.017], [-0.001, 1.621, -0.001]], 16), [0.0042, 0.005, 0.0054, 0.0054, 0.005, 0.005, 0.0068]);
export const ear: Sdf = (x, y, z) => {
  // Local frame hinged at the front of the ear and leaning out 24 degrees; u is thickness, v runs front to back.
  const k = 0.52, X = x - 0.107, Zz = z - 0.004, u = X * cos(k) + Zz * sin(k), v = -X * sin(k) + Zz * cos(k);
  let d = ellipsoid(u, y, v, -0.001, 1.65, -0.006, 0.0075, 0.031, 0.019);
  d = ssub(d, ellipsoid(u, y, v, 0.0095, 1.65, -0.004, 0.0098, 0.0205, 0.0125), 0.004);
  d = smin(d, tubeD(u, y, v, HELIX), 0.0045);
  d = smin(d, cone(u, y, v, [0.003, 1.668, -0.013], [0.0025, 1.638, -0.0145], 0.0035, 0.004), 0.004);   // inner fold
  return smin(d, ellipsoid(u, y, v, 0.002, 1.645, 0.011, 0.0045, 0.0085, 0.005), 0.006);
};
/** Skull only: hair, hats and beards are built from this. */
export const cranium: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = ellipsoid(x, y, z, 0, 1.692, -0.02, 0.107, 0.11, 0.126);
  d = smin(d, ellipsoid(x, y, z, 0, 1.7, 0.03, 0.09, 0.082, 0.076), 0.05);
  return smin(d, ellipsoid(x, y, z, 0, 1.63, -0.04, 0.094, 0.08, 0.092), 0.05);
};
export const MOUTH_Y = 1.567;
/** Mouth line droops slightly to the corners. */
export const mouthLine = (x: number) => MOUTH_Y + 0.0015 * cos(abs(x) * 90) - 14 * max(0, abs(x) - 0.018) ** 2 * 0.6;
const lipU = tube(curve([[0.0335, 1.5675, 0.0965], [0.023, 1.573, 0.1065], [0.0095, 1.5785, 0.1125], [0, 1.5768, 0.1135]], 10), [0.0024, 0.0042, 0.0053, 0.005]);
const lipD = tube(curve([[0.0325, 1.5655, 0.096], [0.021, 1.5585, 0.106], [0.009, 1.555, 0.1105], [0, 1.555, 0.111]], 10), [0.0024, 0.005, 0.0066, 0.0068]);
export const lipsMask = (x0: number, y: number, z: number) => { const x = abs(x0); return clamp(1 - (min(tubeD(x, y, z, lipU) - 0.0003, tubeD(x, y, z, lipD) - 0.0003)) / 0.0022); };
export const head: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = cranium(x, y, z);
  d = smin(d, ellipsoid(x, y, z, 0, 1.618, 0.024, 0.086, 0.1, 0.081), 0.045);                       // face
  d = smin(d, cone(x, y, z, [0.068, 1.582, -0.004], [0.02, 1.534, 0.071], 0.023, 0.021), 0.04);     // jaw line
  d = smin(d, ellipsoid(x, y, z, 0, 1.529, 0.081, 0.027, 0.018, 0.018), 0.026);                     // chin
  d = smin(d, ellipsoid(x, y, z, 0.06, 1.622, 0.062, 0.027, 0.02, 0.024), 0.036);                   // cheekbone
  d = smin(d, ellipsoid(x, y, z, 0.044, 1.592, 0.068, 0.028, 0.026, 0.024), 0.036);                 // cheek
  d = ssub(d, ellipsoid(x, y, z, 0.104, 1.694, 0.076, 0.016, 0.026, 0.026), 0.04);                  // temple
  // Shallow orbit, then flesh hugging the eyeball so the lids grow out of the face instead of sitting on it.
  d = ssub(d, ellipsoid(x, y, z, EYE[0] + 0.004, EYE[1] - 0.001, EYE[2] + 0.047, 0.034, 0.021, 0.022), 0.03);
  d = smin(d, len(x - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R - 0.0062, 0.014);
  d = smin(d, cone(x, y, z, [0.012, 1.6835, 0.0935], [0.046, 1.689, 0.0945], 0.0115, 0.0125), 0.02);
  d = smin(d, cone(x, y, z, [0.046, 1.689, 0.0945], [0.081, 1.675, 0.061], 0.0125, 0.0085), 0.02);
  d = smin(d, ellipsoid(x, y, z, 0, 1.688, 0.086, 0.024, 0.016, 0.0175), 0.018);                    // between the brows
  // Nose: bridge, tip, wings, underside.
  let n = cone(x, y, z, [0, 1.684, 0.094], [0, 1.622, 0.1195], 0.0105, 0.0118);
  n = smin(n, cone(x, y, z, [0.008, 1.676, 0.082], [0.012, 1.622, 0.1], 0.012, 0.011), 0.012);     // side planes
  n = smin(n, ellipsoid(x, y, z, 0, 1.6135, 0.1275, 0.0135, 0.0118, 0.0135), 0.012);
  n = smin(n, ellipsoid(x, y, z, 0.0142, 1.608, 0.1125, 0.009, 0.0088, 0.013), 0.008);
  n = smin(n, cone(x, y, z, [0, 1.606, 0.12], [0, 1.592, 0.1035], 0.0048, 0.005), 0.007);          // columella
  d = smin(d, n, 0.017);
  // Muzzle, philtrum, crease under the lip.
  d = smin(d, ellipsoid(x, y, z, 0, 1.575, 0.078, 0.04, 0.037, 0.0335), 0.026);
  d = smin(d, ellipsoid(x, y, z, 0, 1.587, 0.0915, 0.024, 0.014, 0.0155), 0.014);                    // upper lip stands forward of the cheeks
  d = ssub(d, ellipsoid(x, y, z, 0.0076, 1.5995, 0.119, 0.004, 0.0052, 0.0072), 0.0035);             // nostril
  d += 0.0018 * bump(x, y, z, 0, 1.589, 0.11, 0.0045, 0.008, 0.02) + 0.0026 * bump(x, y, z, 0, 1.5435, 0.105, 0.02, 0.005, 0.02);
  d += 0.0016 * bump(x, y, z, 0.041, 1.588, 0.09, 0.006, 0.018, 0.03);                              // smile line
  d = smin(d, min(tubeD(x, y, z, lipU), tubeD(x, y, z, lipD)), 0.006);
  // Mouth is sculpted slightly open; the jaw bone closes it at rest.
  d = ssub(d, mouthCut(x, y, z), 0.0022);
  return smin(d, ear(x, y, z), 0.009);
};
/** Everything in front of the eye that must stay open for the lids: a cone from the eye centre. */
export const eyeHole: Sdf = (x, y, z) => { const X = x - EYE[0], Y = y - EYE[1], Z = z - EYE[2], r = len(X, Y, Z), az = Math.atan2(X, max(Z, 0.001)), el = Math.atan2(Y, hypot(X, Z)); return max(r - EYE_R - lerp(0.013, 0.03, sstep(-0.016, 0.004, X)), (hypot(az / 0.94, (el - 0.045) / 0.6) - 1) * EYE_R * 0.6, -Z); };
export const mouthCut: Sdf = (x0, y, z) => {
  const x = abs(x0), t = clamp(1 - (x / 0.0315) ** 2), h = 0.0003 + 0.0034 * Math.sqrt(t), my = mouthLine(x);
  const slit = max(abs(y - my) - h, x - 0.0315, 0.074 - z);
  return smin(slit, ellipsoid(x, y, z, 0, 1.566, 0.068, 0.03, 0.017, 0.03), 0.004);
};
/** Skin all in one piece: head, neck, torso, arms, hands, legs, feet. */
export const body: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = y > 1.6 ? 1 : y < 0.72 ? 1 : torso(x, y, z);
  if (y > 1.3) d = smin(d, neck(x, y, z), 0.03);
  if (y > 0.8 && y < 1.55 && x > 0.04) { const a = arm(x, y, z); d = smin(d, a, 0.055); if (x > 0.44) d = smin(d, hand(x, y, z), 0.012); }
  if (y < 1.05) { let l = leg(x, y, z); if (y < 0.24) l = smin(l, foot(x, y, z), 0.02); d = smin(d, l, y > 0.8 ? 0.03 : 0.012); }
  if (y > 1.42) {
    d = smin(d, head(x, y, z), 0.016);
    if (z > 0.03) { d = ssub(d, eyeHole(x, y, z), 0.0045); d = max(d, EYE_R + 0.0009 - len(x - EYE[0], y - EYE[1], z - EYE[2])); }
  }
  return d;
};
/* ------------------------------------------------ eyes, lids, teeth */
export const eyeball: Sdf = (x, y, z) => {
  const X = abs(x) - EYE[0], Y = y - EYE[1], Z = z - EYE[2];
  return smin(len(X, Y, Z) - EYE_R, len(X, Y, Z - 0.0125) - (EYE_R - 0.0118), 0.004); // small corneal bulge
};
/** az, el: direction from the eye centre, el up, az outwards. */
const lidShell = (x: number, y: number, z: number, t: number) => abs(len(x, y, z) - (EYE_R + 0.0022)) - t;
export const lidEdgeU = (az: number) => 0.4 - 0.36 * az * az - 0.05 * az;
export const lidEdgeD = (az: number) => -0.36 + 0.3 * az * az;
export const lidU: Sdf = (x0, y, z) => {
  const X = abs(x0) - EYE[0], Y = y - EYE[1], Z = z - EYE[2], az = Math.atan2(X, max(Z, 0.001)), el = Math.atan2(Y, hypot(X, Z));
  return smax(smax(lidShell(X, Y, Z, 0.0016), (lidEdgeU(az) - el) * EYE_R, 0.0022), -Z - 0.004, 0.002);
};
export const lidD: Sdf = (x0, y, z) => {
  const X = abs(x0) - EYE[0], Y = y - EYE[1], Z = z - EYE[2], az = Math.atan2(X, max(Z, 0.001)), el = Math.atan2(Y, hypot(X, Z));
  return smax(smax(lidShell(X, Y, Z, 0.0014), (el - lidEdgeD(az)) * EYE_R, 0.002), -Z - 0.004, 0.002);
};
export const lashes: Sdf = (x0, y, z) => {
  const X = abs(x0) - EYE[0], Y = y - EYE[1], Z = z - EYE[2], az = Math.atan2(X, max(Z, 0.001)), el = Math.atan2(Y, hypot(X, Z)), r = len(X, Y, Z);
  const w = 0.0006 + 0.0034 * sstep(-0.5, 0.95, az), e = lidEdgeU(az);              // grows into a flick at the outer corner
  return max(abs(el - e + 0.015 - 0.1 * sstep(0.55, 1.05, az)) * EYE_R - 0.0011, r - (EYE_R + 0.0036 + w), EYE_R + 0.0005 - r, abs(az) - 1.02) * 0.8;
};
export const teeth: Sdf = (x, y, z) => {
  const arch = 0.084 + 0.022 - 16 * x * x, up = box(x, y - 1.5745, z - arch + 0.004, 0.024, 0.0058, 0.0045, 0.0025), dn = box(x, y - 1.5575, z - arch + 0.0065, 0.021, 0.0045, 0.004, 0.0022);
  const gap = 0.0007 * (1 - Math.min(1, abs(((abs(x) / 0.0078 + 0.5) % 1) - 0.5) * 9));
  return min(up, dn) * 0.8 + max(0, gap);
};
export const tongue: Sdf = (x, y, z) => ellipsoid(x, y, z, 0, 1.553, 0.078, 0.017, 0.0065, 0.021);
export const brow = (kind: string): Sdf => {
  const spec: Record<string, [thick: number, arch: number, inner: number, outer: number]> = { natural: [1, 0, 0.018, 0.076], thick: [1.4, 0, 0.015, 0.078], thin: [0.62, 0.001, 0.02, 0.076], arched: [0.8, 0.0045, 0.02, 0.078], flat: [1, -0.003, 0.017, 0.074], slit: [1.05, 0.002, 0.018, 0.077], bushy: [1.75, -0.001, 0.013, 0.08] };
  const [w, arch, a, b] = spec[kind];
  // Tufts laid along the ridge: a chunky brow with a combed silhouette, not a sausage. Depth comes from the skull itself.
  const onSkin = (x: number, y: number) => { let z = 0.15; for (let i = 0; i < 60; i++) { const d = head(x, y, z); if (d < 0.0003) break; z -= d * 0.8; } return z; };
  const at = (t: number): P3 => { const x = lerp(a, b, t), y = 1.6885 + arch * sin(t * 3.1) + 0.0085 * sin(Math.min(1, t * 1.05) * 2.35) - 0.0045 * t * t; return [x, y, onSkin(x, y) + 0.0009]; };
  const tufts = Array.from({ length: 13 }, (_, i) => { const t = i / 13, p = at(t), c = at(t + 0.12), q = at(Math.min(1.03, t + 0.24)), r = 0.0036 * w * (0.75 + 0.45 * sin(0.6 + t * 2.3)); return tube([[p[0], p[1] - 0.0026 * w, p[2]], [c[0], c[1] + 0.0004 * w, c[2] + 0.0004], [q[0], q[1] + 0.0016 * w, q[2] - 0.0003]], [r * 0.85, r, r * 0.4]); });
  return (x0, y, z) => { const x = abs(x0); let d = 1e9; for (const t of tufts) d = smin(d, tubeD(x, y, z, t, 0.02), 0.0024); if (kind === 'slit' && x0 > 0) d = max(d, 0.0016 - abs(x - 0.062 - (y - 1.69) * 0.4)); return d; };
};
