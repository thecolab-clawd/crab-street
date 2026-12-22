// The head sculpt: one friendly neutral face built from a few clear planes. Every face in the game is a warp of this one
// (client/chars/warp.ts), so features sit on simple, well separated forms that survive being pushed a long way.
import { type P3, type Sdf, abs, box, bump, clamp, cone, cos, curve, ellipsoid, exp, hypot, len, lerp, max, min, sin, smax, smin, sstep, ssub, tube, tubeD } from './sdf.ts';
import { EYE, EYE_R } from '../../client/chars/rig.ts';

/* ------------------------------------------------ skull */
/** Skull only: hair, hats and beards are built from this. */
export const cranium: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = ellipsoid(x, y, z, 0, 1.692, -0.02, 0.107, 0.11, 0.126);
  d = smin(d, ellipsoid(x, y, z, 0, 1.7, 0.03, 0.09, 0.082, 0.076), 0.05);
  return smin(d, ellipsoid(x, y, z, 0, 1.63, -0.04, 0.094, 0.08, 0.092), 0.05);
};
/* ------------------------------------------------ ear */
const HELIX = tube(curve([[-0.001, 1.65, 0.0115], [0.004, 1.668, 0.0115], [0.0075, 1.684, 0.003], [0.0088, 1.683, -0.013], [0.0085, 1.664, -0.0235], [0.006, 1.642, -0.0225], [0.003, 1.625, -0.012]], 18), [0.0034, 0.0046, 0.0056, 0.0058, 0.0052, 0.0046, 0.004]);
const ANTI = tube(curve([[0.0035, 1.673, -0.006], [0.0052, 1.66, -0.0125], [0.005, 1.644, -0.0125], [0.0035, 1.633, -0.0045]], 10), [0.0028, 0.0042, 0.0042, 0.0032]);
export const ear: Sdf = (x, y, z) => {
  // Local frame hinged at the front of the ear and leaning out; u is thickness, v runs front to back.
  const k = 0.5, X = x - 0.1035, Zz = z - 0.001, u = X * cos(k) + Zz * sin(k), v = -X * sin(k) + Zz * cos(k);
  if (abs(u) > 0.05 || abs(v) > 0.06 || abs(y - 1.65) > 0.06) return 0.03;
  let d = ellipsoid(u, y, v, -0.001, 1.655, -0.006, 0.0078, 0.032, 0.0185);
  d = smin(d, ellipsoid(u, y, v, 0.001, 1.6245, -0.001, 0.0062, 0.0125, 0.0105), 0.01);                       // lobe
  d = ssub(d, ellipsoid(u, y, v, 0.0105, 1.656, -0.005, 0.0098, 0.0245, 0.0135), 0.004);                      // dish
  d = smin(d, tubeD(u, y, v, HELIX), 0.0045);
  d = smin(d, tubeD(u, y, v, ANTI), 0.004);
  d = ssub(d, ellipsoid(u, y, v, 0.0085, 1.6465, 0.0005, 0.008, 0.011, 0.0075), 0.004);                       // bowl
  return smin(d, ellipsoid(u, y, v, 0.0035, 1.6465, 0.0105, 0.0045, 0.0085, 0.0048), 0.005);                  // tragus
};
/* ------------------------------------------------ mouth */
export const MOUTH_Y = 1.5715, MOUTH_W = 0.0335;
/** Where the lips meet: a small dip under the cupid's bow, corners a touch up. That lift is what stops a resting face looking sad. */
export const mouthLine = (x: number) => { const a = min(abs(x), 0.05) / MOUTH_W; return MOUTH_Y - 0.0014 * exp(-((a / 0.24) ** 2)) + 0.0012 * a * a + 0.0018 * a ** 4; };
const M = MOUTH_Y;
const lipU = tube(curve([[0.0328, M + 0.0032, 0.0895], [0.0225, M + 0.0044, 0.1], [0.009, M + 0.0078, 0.107], [0, M + 0.0062, 0.1078]], 14), [0.0004, 0.0034, 0.0052, 0.0046]);
const lipD = tube(curve([[0.0318, M + 0.0018, 0.0892], [0.022, M - 0.0036, 0.0992], [0.01, M - 0.0074, 0.105], [0, M - 0.0078, 0.1058]], 14), [0.0004, 0.0038, 0.0066, 0.007]);
export const lipsMask = (x0: number, y: number, z: number) => { const x = abs(x0); return clamp(1 - (min(tubeD(x, y, z, lipU) - 0.0006, tubeD(x, y, z, lipD) - 0.0004)) / 0.0016); };
/** Cavity plus a hairline slit: at rest the jaw bone presses the lips together. */
export const mouthCut: Sdf = (x0, y, z) => {
  const x = abs(x0), t = clamp(1 - (x / MOUTH_W) ** 2), slit = max(abs(y - mouthLine(x)) - lerp(-0.0022, 0.0008, min(1, 1.5 * Math.sqrt(t))), x - MOUTH_W, 0.07 - z);
  return min(slit, ellipsoid(x, y, z, 0, M - 0.0005, 0.068, 0.0295, 0.0145, 0.0305));
};
/* ------------------------------------------------ eyes: everything is an angle about the eye centre */
export const AZ = 1.0;
/** The inner corner sits closer in than the outer one, clear of the bridge. */
const norm = (az: number) => (az < 0 ? az / 0.88 : az);
/** Upper lid margin and lower lid margin; az runs outwards. The peak sits a little towards the nose, the low point towards the ear. */
const arc = (t: number, p: number) => max(0, 1 - abs(t) ** 2.1) ** p;
export const lidEdgeU = (az: number) => 0.56 * arc(norm(az), 0.58) + 0.045 * az - 0.012;
export const lidEdgeD = (az: number) => -0.4 * arc(norm(az), 0.64) + 0.045 * az - 0.012;
const polar = (x: number, y: number, z: number): [number, number, number] => { const X = x - EYE[0], Y = y - EYE[1], Z = z - EYE[2]; return [len(X, Y, Z), Math.atan2(X, max(Z, 0.001)), Math.atan2(Y, hypot(X, Z))]; };
/** The upper lid slides under a soft fold; this is how far above the margin the fold sits. */
const fold = (az: number) => 0.045 + 0.15 * arc(az / (AZ + 0.06), 0.7);
const outside = (az: number, el: number, grow = 0) => { const w = (az < 0 ? 0.9 : AZ + 0.03) + grow, u = lidEdgeU(az) + fold(az) + grow, d = lidEdgeD(az) - grow; return max(el - u, d - el, (abs(az) - w)); };
export const eyeHole: Sdf = (x, y, z) => {
  if (z < EYE[2] - 0.012) return 0.02; const [r, az, el] = polar(x, y, z); if (r > EYE_R + 0.03) return r - EYE_R - 0.02;
  // Towards the nose the wall runs straight forward instead of fanning out, or it would tunnel into the bridge.
  const X = x - EYE[0], a = X < 0 ? max(az, -Math.asin(min(1, -X / (EYE_R * cos(el))))) : az, wall = -X - EYE_R * 0.8 * cos(el);
  return max(outside(a, el) * EYE_R * 0.8, X < 0 ? wall : -1, r - EYE_R - 0.03);
};
/** Room for the lid to travel under the fold, and nowhere else, so no hidden skin is wasted behind the eye. */
const eyeRoom: Sdf = (x, y, z) => {
  if (z < EYE[2] - 0.02) return 0.02; const [r, az, el] = polar(x, y, z); if (r > EYE_R + 0.03) return 0.02;
  const cav = EYE_R + lerp(0.0009, 0.0046, sstep(0.05, 0.3, el)); return max(r - cav, outside(az, el, 0.13) * EYE_R * 0.8);
};
/* ------------------------------------------------ the whole head */
export const head: Sdf = (x0, y, z) => {
  const x = abs(x0);
  let d = cranium(x, y, z);
  d = smin(d, ellipsoid(x, y, z, 0, 1.618, 0.018, 0.091, 0.092, 0.083), 0.045);                       // face mass
  d = smin(d, cone(x, y, z, [0.072, 1.594, -0.006], [0.024, 1.551, 0.064], 0.022, 0.022), 0.034);     // jaw line
  d = smin(d, ellipsoid(x, y, z, 0, 1.5455, 0.0785, 0.0255, 0.0175, 0.02), 0.026);                    // chin
  d = smin(d, ellipsoid(x, y, z, 0.054, 1.607, 0.062, 0.031, 0.025, 0.028), 0.03);                    // apple of the cheek
  d = ssub(d, ellipsoid(x, y, z, 0.109, 1.694, 0.076, 0.016, 0.03, 0.026), 0.04);                     // temple
  // A shallow dish either side of the bridge, then flesh wrapped round the eyeball: soft sockets, no pits.
  d = ssub(d, ellipsoid(x, y, z, EYE[0] - 0.008, EYE[1] + 0.012, EYE[2] + 0.046, 0.03, 0.016, 0.014), 0.026);
  d = smin(d, cone(x, y, z, [0.014, 1.6865, 0.089], [0.05, 1.694, 0.0855], 0.0105, 0.0115), 0.022);   // brow ridge
  d = smin(d, cone(x, y, z, [0.05, 1.694, 0.0855], [0.081, 1.678, 0.056], 0.0115, 0.0085), 0.022);
  if (z > 0.03) { const [r, , el] = polar(x, y, z); d = smin(d, r - EYE_R - lerp(0.0042, 0.0074, sstep(-0.2, 0.4, el)), 0.012); }
  // Nose: slim bridge, a proper ball for the tip, soft wings, a flat underside.
  let n = cone(x, y, z, [0, 1.672, 0.0885], [0, 1.624, 0.114], 0.009, 0.0108);
  n = smin(n, cone(x, y, z, [0.006, 1.668, 0.078], [0.012, 1.62, 0.097], 0.011, 0.011), 0.012);
  n = smin(n, ellipsoid(x, y, z, 0, 1.6135, 0.1205, 0.0148, 0.0132, 0.0142), 0.011);
  n = smin(n, ellipsoid(x, y, z, 0.0148, 1.609, 0.1065, 0.0094, 0.0092, 0.0125), 0.007);
  n = smax(n, 1.6005 + 0.2 * (z - 0.11) - y, 0.006);
  d = smin(d, n, 0.017);
  // Muzzle and lips.
  d = smin(d, ellipsoid(x, y, z, 0, 1.577, 0.071, 0.041, 0.035, 0.033), 0.024);
  d = ssub(d, ellipsoid(x, y, z, 0.0074, 1.6, 0.115, 0.0043, 0.0042, 0.0068), 0.003);                  // nostril
  d += 0.0014 * bump(x, y, z, 0, 1.59, 0.106, 0.004, 0.007, 0.02) + 0.0022 * bump(x, y, z, 0, 1.555, 0.1, 0.018, 0.0045, 0.02); // philtrum, crease above the chin
  d += 0.0011 * bump(x, y, z, 0.0385, 1.587, 0.086, 0.005, 0.016, 0.03) + 0.0012 * bump(x, y, z, 0.037, 1.5755, 0.088, 0.0035, 0.004, 0.012); // smile line, tuck at the corner
  d = smin(d, min(tubeD(x, y, z, lipU), tubeD(x, y, z, lipD)), 0.0048);
  d = ssub(d, mouthCut(x, y, z), 0.0011);
  d = smin(d, ear(x, y, z), 0.008);
  return d;
};
/** Head with the eyes cut in. Kept apart because beards, masks and glasses only want the forms. */
export const face: Sdf = (x0, y, z) => {
  const x = abs(x0); let d = head(x, y, z);
  if (z > 0.02 && y > 1.58 && y < 1.72) { d = ssub(d, eyeHole(x, y, z), lerp(0.0028, 0.0085, sstep(EYE[1] + 0.004, EYE[1] + 0.017, y))); d = max(d, -eyeRoom(x, y, z)); }
  return d;
};
/* ------------------------------------------------ eyeball, lid, lashes, teeth */
export const eyeball: Sdf = (x, y, z) => {
  const X = abs(x) - EYE[0], Y = y - EYE[1], Z = z - EYE[2];
  return smin(len(X, Y, Z) - EYE_R, len(X, Y, Z - 0.0135) - (EYE_R - 0.0123), 0.005);                  // small corneal bulge
};
export const lidU: Sdf = (x0, y, z) => {
  const [r, az, el] = polar(abs(x0), y, z), a = clamp(az, -AZ, AZ);
  return smax(smax(abs(r - EYE_R - 0.0025) - 0.0015, (lidEdgeU(a) - el) * EYE_R * 0.85, 0.0022), EYE[2] - 0.006 - z, 0.002);
};
/** One tapered sweep, not separate hairs: thin at the nose, a clean flick at the ear. */
export const lashes: Sdf = (x0, y, z) => {
  const [r, az, el] = polar(abs(x0), y, z), a = clamp(az, -AZ, 1.1), q = r - EYE_R - 0.0024, t = sstep(-0.75, 0.95, a);
  const w = 0.0008 + 0.0056 * t * t * (1 - 0.3 * sstep(0.35, 0.6, a) * sstep(0.86, 0.6, a)), e = lidEdgeU(a) - 0.004 + 24 * max(0, q) * (0.3 + 0.7 * t);
  return max(abs(el - e) * EYE_R - lerp(0.0009, 0.0003, clamp(q / w)), q - w, -q - 0.001, az - 1.03, -0.86 - az) * 0.7;
};
export const teeth: Sdf = (x, y, z) => {
  const arch = 0.0985 - 15 * x * x, up = box(x, y - M - 0.0055, z - arch + 0.0045, 0.0255, 0.0078, 0.0045, 0.0028), dn = box(x, y - M + 0.0095, z - arch + 0.007, 0.0225, 0.006, 0.004, 0.0025);
  const gap = 0.0005 * (1 - min(1, abs(((abs(x) / 0.0085 + 0.5) % 1) - 0.5) * 8));
  return min(up, dn) * 0.8 + max(0, gap);
};
export const tongue: Sdf = (x, y, z) => ellipsoid(x, y, z, 0, M - 0.0135, 0.074, 0.018, 0.0065, 0.022) + 0.001 * exp(-((x / 0.003) ** 2));
/* ------------------------------------------------ brows */
/** A brow is a flat tapered shape laid on the ridge: [thickness, arch, inner end, outer end, tail drop, squareness of the inner end]. */
const BROW: Record<string, [number, number, number, number, number, number]> = {
  natural: [0.0062, 0.0035, 0.015, 0.075, 0.006, 0.5], thick: [0.0085, 0.0032, 0.0125, 0.077, 0.005, 0.75], thin: [0.0036, 0.005, 0.0175, 0.075, 0.006, 0.2], arched: [0.0055, 0.0085, 0.016, 0.078, 0.007, 0.35],
  flat: [0.0068, 0.0002, 0.014, 0.074, 0.002, 0.9], slit: [0.0066, 0.005, 0.0145, 0.077, 0.005, 0.5], bushy: [0.0102, 0.002, 0.0105, 0.08, 0.008, 0.8],
};
export const brow = (kind: string): Sdf => {
  const [w, arch, a, b, drop, sq] = BROW[kind], rough = kind === 'bushy' ? 1 : 0;
  return (x0, y, z) => {
    const x = abs(x0), t = (x - a) / (b - a), T = clamp(t); if (y < 1.655 || y > 1.735 || z < 0.02) return 0.02;
    const mid = 1.6895 + arch * sin(min(1, T * 1.08) * 2.5) - drop * T * T + 0.002 * T, taper = lerp(lerp(0.55, 1, sq), 1, sstep(0, 0.22, T)) * lerp(1, 0.16, sstep(0.45, 1, T) ** 1.25);
    // Two or three deliberate nicks give a combed edge without turning into fur.
    const comb = 0.0011 * (0.25 + rough) * abs(sin(T * 11 + (y - mid) * 170)) * sstep(1, 0.6, T), h = w * taper - comb;
    const e = smax(abs(y - mid + (y > mid ? 0 : 0.0004)) - h, max(a - x, x - b) + 0.25 * abs(y - mid), 0.003), s = head(x, y, z), high = (0.0019 + 0.0012 * rough) * lerp(1, 0.55, T);
    let d = smax(e, abs(s) - high, 0.0022); if (kind === 'slit' && x0 > 0) d = smax(d, 0.0014 - abs(x - 0.059 - (y - 1.695) * 0.45), 0.001); return d;
  };
};
