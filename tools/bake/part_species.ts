// Dave the butler, Clawd the crab, and Dave's cup and saucer.
import { part, box3 } from './parts.ts';
import { MAT, B, CRAB_EYE, CRAB_EYE_R } from '../../client/chars/rig.ts';
import { type P3, type Sdf, abs, bump, clamp, cone, cos, curve, ellipsoid, exp, hypot, len, lerp, max, min, noise, sin, smax, smin, sstep, ssub, PI, tube, tubeD, box, torus } from './sdf.ts';
import { arm, handPt, leg } from './body.ts';
import { armA, bandS, bottomPieces, crease, makeBottom, makeTop, sleeveW, topPieces, topW } from './cloth.ts';
import { bodyW, rigid, type W } from './weights.ts';
import { oxford, oxfordCover } from './part_shoes.ts';
import type { Piece } from './mesh.ts';
const pc = (sdf: Sdf, x: number, y0: number, y1: number, z0: number, z1: number, cell: number, tris: number, mat: Piece['mat'], bones: Piece['bones'], ao = 0.8, paint?: Piece['paint']): Piece => ({ sdf, ...box3(x, y0, y1, z0, z1), cell, tris, lod: [0.36, 0.13], mat, bones, ao, slack: 1.6, paint });

/* ================================================ Dave */
{
  const RX = [0.8, 0.176, 0.95, 0.164, 1.05, 0.15, 1.2, 0.152, 1.36, 0.15], RZ = [0.8, 0.134, 0.95, 0.124, 1.05, 0.113, 1.2, 0.112, 1.36, 0.1], up = (a: number[], v: number) => a.map((q, i) => (i & 1 ? q + v : q));
  const shirt = makeTop({ nape: 1, off: 0.007, rx: RX, rz: RZ, hem: 0.98, creases: [], fold: 0.4, neckR: 0.074, neckY: 1.44 });
  const vest = makeTop({ nape: 1, off: 0.013, rx: up(RX, 0.006), rz: up(RZ, 0.006), hem: 0.955, creases: [], fold: 0.45, armhole: 0.02, neckR: 0.084, neckY: 1.4, vee: 0.15 });
  const coat = makeTop({ nape: 1, off: 0.021, rx: up(RX, 0.014), rz: up(RZ, 0.014), hem: 0.945, thick: 0.009, fold: 0.7, neckR: 0.083, neckY: 1.42, creases: [crease([[0.15, 1.28, 0.055], [0.12, 1.2, 0.09], [0.115, 1.1, 0.1]], 0.014, 0.004)], sleeve: { end: 0.462, r: [0, 0.07, 0.12, 0.063, 0.27, 0.055, 0.42, 0.047, 0.5, 0.043], bunch: [[0.27, 0.055, 0.032, 0.006], [0.12, 0.05, 0.04, 0.004]] } });
  // Cutaway front: wide open over the waistcoat, sweeping back from the waist.
  const openW = (y: number) => lerp(0.052, 0.078, sstep(1.2, 1.36, y)) + 0.045 * sstep(1.12, 0.95, y), open: Sdf = (x, y, z) => (z < 0 ? -1 : openW(y) - abs(x));
  const coatP = topPieces(coat, { collar: false, mat: MAT.black, sleeveMat: MAT.black, tris: 6200, sleeveTris: 3600 }), body0 = coatP[0]; body0.sdf = ((f: Sdf): Sdf => (x, y, z) => smax(f(x, y, z), open(x, y, z), 0.004))(body0.sdf);
  body0.mat = (x, y, z) => (coat.f(x, y, z) < -0.006 ? MAT.topRib : MAT.black);
  const tails: Sdf = (x, y, z) => { const X = abs(x), t = clamp((0.99 - y) / 0.46), w = lerp(0.142, 0.05, t * t * 0.7 + t * 0.3), zz = -0.13 - 0.03 * sin(t * 2.2) + 1.5 * X * X * (1 - 0.3 * t) + 0.005 * sin(X * 60 + y * 8) * t; return smax(smax(smax(abs(z - zz) * 0.86 - 0.0048, X - w, 0.004), 0.004 + 0.006 * t - X, 0.003), max(y - 1.0, 0.53 + 0.25 * (0.05 - X) * 0.4 - y), 0.005); };
  const tailW: Piece['bones'] = (x, y) => { const k = sstep(0.99, 0.86, y), s = x > 0 ? 'tailL' : 'tailR'; return [[B.hips, 1 - k], [B[s], k]]; };
  // Shawl lapels follow the opening.
  const lapel: Sdf = (x, y, z) => { if (z < -0.02) return 1; const e = abs(x) - openW(y), w = lerp(0.006, 0.04, sstep(1.06, 1.3, y)) * (1 - 0.45 * sstep(1.38, 1.45, y)); return max(bandS(e - w * 0.5 + 0.002, coat.f(x, y, z) - 0.0035, w * 0.5 + 0.002, 0.0045, 0.003), 1.03 - y); };
  const collarB: Sdf = (x, y, z) => { const b = 1.474 - 0.5 * (z + 0.02), r = hypot(x, (z + 0.008) * 0.84) - 0.083 - 0.5 * max(0, b - y); return smax(smax(abs(r) - 0.0045, abs(y - b + 0.008) - 0.021, 0.004), z - 0.045, 0.003); };
  const wing: Sdf = (x, y, z) => { const b = 1.462 - 0.5 * (z + 0.02), r = hypot(x, (z + 0.008) * 0.88) - 0.0745, d = smax(smax(abs(r) - 0.0036, abs(y - b - 0.012) - 0.026, 0.003), z > 0 ? 0.006 - abs(x) : -1, 0.003), X = abs(x), wingF = smax(abs((z - 0.084) * 0.8 + (X - 0.018) * 0.5 + (y - 1.44) * 0.55) - 0.0032, max(1.424 + 0.5 * abs(X - 0.026) - y, y - 1.456, X - 0.044, 0.008 - X), 0.003); return min(d, wingF); };
  const bow: Sdf = (x, y, z) => { const X = abs(x), Y = y - 1.417, Z = z - 0.103 + 0.35 * X, h = lerp(0.006, 0.0235, sstep(0.003, 0.05, X)); return min(smax(smax(abs(Y) - h, X - 0.054 - 0.004 * cos(Y * 90), 0.005), abs(Z) - 0.0065 - 0.003 * sin(X * 60) + 0.0018 * cos(Y * 260) * sstep(0.03, 0.01, X), 0.005), box(x, Y, Z - 0.002, 0.0095, 0.0115, 0.009, 0.005)); };
  const trousers = makeBottom({ off: 0.009, r: [0.08, 0.06, 0.2, 0.058, 0.36, 0.064, 0.5, 0.068, 0.7, 0.088, 0.86, 0.089], end: 0.088, waist: 0.99, fold: 0.6, bunch: [[0.13, 0.035, 0.03, 0.0055], [0.49, 0.045, 0.034, 0.004]], disp: (x, y, z) => 0.003 * exp(-(((abs(x) - 0.114) / 0.004) ** 2)) * (z > 0.02 ? 1 : 0) });
  const gStripe = pc((x, y, z) => max(bandS(z + 0.006, trousers.f(x, y, z) - 0.0004, 0.008, 0.0024, 0.0016), 0.12 - abs(x), 0.095 - y, y - 0.95), 0.24, 0.08, 0.97, -0.1, 0.1, 0.0036, 900, MAT.topRib, bodyW, 0.4);
  // Goalkeeper gloves: fat fingers, latex palm, a strap in the team colour.
  const gf = ([[0.036, 0.1, 0.094], [0.0115, 0.106, 0.102], [-0.0135, 0.102, 0.094], [-0.037, 0.092, 0.078]] as const).map(([w, a, l]) => tube([0, 0.5, 1].map(t => handPt(a + l * t, w * (1 + 0.16 * t), l * 0.24 * t * t)), [0.0165, 0.0162, 0.0142])), gt = tube([handPt(0.022, 0.032, 0.006), handPt(0.058, 0.062, 0.015), handPt(0.1, 0.079, 0.024)], [0.021, 0.0185, 0.0152]);
  const hc = (x: number, y: number, z: number): P3 => { const dx = abs(x) - 0.53, dy = y - 1.02; return [(dx - dy) * Math.SQRT1_2, -(dx + dy) * Math.SQRT1_2, z]; };
  const glove: Sdf = (x, y, z) => { const X = abs(x); if (X < 0.44) return 0.1; const [a, n, w] = hc(x, y, z); let d = box(a - 0.055, n - 0.002, w, 0.056, 0.0215, lerp(0.034, 0.053, sstep(0, 0.07, a)), 0.02) * 0.9; let f = 1; for (const t of gf) f = min(f, tubeD(X, y, z, t, 0.05)); d = smin(d, f, 0.008); d = smin(d, tubeD(X, y, z, gt), 0.012); d = smin(d, cone(a, n, w, [-0.055, 0, 0], [0.02, 0, 0], 0.042, 0.031), 0.012); d += 0.0022 * exp(-(((a - 0.103) / 0.003) ** 2)) + 0.0016 * exp(-(((a - 0.148) / 0.003) ** 2)); return max(d, -0.052 - a, -max(d + 0.007, a + 0.02)); };
  const strap: Sdf = (x, y, z) => { if (abs(x) < 0.44) return 0.1; const [a] = hc(x, y, z); return bandS(a + 0.012, glove(x, y, z), 0.0165, 0.0036, 0.003); }, back: Sdf = (x, y, z) => { if (abs(x) < 0.44) return 0.1; const [a, n, w] = hc(x, y, z); return max(bandS(max(abs(a - 0.058) - 0.026, abs(w) - 0.03 + 0.012 * sin(a * 90)) + 0.02, glove(x, y, z), 0.02, 0.0036, 0.003), n); };
  const buttons = (f: Sdf, pts: [number, number][], mat: number) => pc((x, y, z) => { if (z < 0) return 1; let d = 1; for (const [X, Y] of pts) d = min(d, hypot(hypot(abs(x) - X, y - Y) - 0.0035, f(x, y, z) - 0.001) - 0.0042); return d; }, 0.12, 0.96, 1.3, 0.05, 0.17, 0.0021, 700, mat, topW(0.95), 0.3);
  part('dave', () => [body0, ...coatP.slice(1), ...bottomPieces(trousers, { tris: 4200 }), gStripe,
    pc((x, y, z) => max(shirt.shell(x, y, z), 0.06 - z * 1 - 0.02, 1.15 - y, abs(x) - 0.13), 0.15, 1.13, 1.5, 0, 0.16, 0.0034, 1300, MAT.top, topW(0.98)), pc((x, y, z) => min(vest.shell(x, y, z), 1) + (z < -0.02 ? 0.1 : 0), 0.2, 0.93, 1.5, -0.03, 0.18, 0.0038, 2600, (x, y, z) => (vest.f(x, y, z) < -0.006 ? MAT.inner : MAT.top2), topW(0.95)),
    pc((x, y, z) => { if (z < 0) return 1; const e = vest.neckCut(x, y, z); return max(bandS(e - 0.0105, vest.f(x, y, z) - 0.002, 0.012, 0.0032, 0.0022), 1.23 - y); }, 0.12, 1.2, 1.46, 0.02, 0.17, 0.0028, 800, MAT.topTrim, topW(0.95)),
    pc(tails, 0.17, 0.5, 1.02, -0.24, -0.06, 0.0038, 2200, MAT.black, tailW), pc(lapel, 0.16, 1.0, 1.5, -0.03, 0.18, 0.003, 1500, MAT.topRib, topW(0.95)), pc(collarB, 0.13, 1.4, 1.53, -0.14, 0.07, 0.003, 1100, MAT.black, bodyW), pc(wing, 0.1, 1.39, 1.52, -0.11, 0.11, 0.0026, 1400, MAT.top, bodyW), pc(bow, 0.07, 1.38, 1.45, 0.06, 0.13, 0.0024, 900, MAT.topTrim, rigid('chest')),
    buttons(vest.f, [[0, 1.235], [0, 1.18], [0, 1.125], [0, 1.07], [0, 1.015]], MAT.metal), buttons(coat.f, [[0.104, 1.15], [0.104, 1.09], [0.112, 1.03]], MAT.metal),
    pc((x, y, z) => { const p = curve([[0.0, 1.095, 0.128], [0.03, 1.075, 0.133], [0.066, 1.09, 0.127]], 8), t = tube(p, 0.0022); return tubeD(x, y, z, t); }, 0.09, 1.06, 1.11, 0.11, 0.15, 0.0018, 400, MAT.metal, topW(0.95), 0.2),
    pc((x, y, z) => (abs(x) < 0.4 ? 0.1 : bandS(armA(x, y) - 0.463, arm(abs(x), y, z) - 0.0085, 0.0145, 0.004)), 0.6, 0.98, 1.13, -0.06, 0.06, 0.003, 700, MAT.top, sleeveW),
    pc(glove, 0.76, 0.76, 1.1, -0.08, 0.12, 0.0034, 4200, MAT.glove, bodyW, 0.9), pc(strap, 0.66, 0.92, 1.09, -0.08, 0.08, 0.003, 800, MAT.top2, bodyW), pc(back, 0.74, 0.84, 1.08, -0.07, 0.07, 0.003, 700, MAT.top2, bodyW), ...oxford()],
  { cover: (x, y, z) => min(max(coat.cover(x, y, z), abs(x) < 0.3 ? -1 : -1), max(shirt.cover(x, y, z), -1), trousers.cover(x, y, z), oxfordCover(x, y, z), (armA(x, y) > 0.49 && abs(x) > 0.44 ? -1 : 1), max(torusless(x, y, z), -1)) });
  function torusless(_x: number, y: number, z: number) { return max(abs(y - 1.2) - 0.2, z - 0.4) > 0 ? 1 : abs(_x) < 0.13 ? -1 : 1; }
  // Cup and saucer: sits in the left hand, carried by its own bone slot (the pendant, which Dave does not wear).
  const O: P3 = [0, 1.37, 0.1];
  const saucer: Sdf = (x, y, z) => { const r = hypot(x, z - O[2]), Y = y - O[1]; return smax(abs(Y - 0.0035 - 2.2 * max(0, r - 0.03) ** 2 * 3) - 0.0024, r - 0.068, 0.003); }, cup: Sdf = (x, y, z) => { const r = hypot(x, z - O[2]), Y = y - O[1] - 0.008, R = 0.022 + 0.022 * Math.sqrt(clamp(Y / 0.05)); const wall = smax(max(abs(r - R) - 0.0022, Y - 0.052), -Y, 0.002), base = max(r - 0.024, abs(Y - 0.001) - 0.003), h = max(torus(Y - 0.027, z - O[2], x - 0.052, 0.0135, 0.0032), 0.042 - x); return min(smin(wall, base, 0.004), h); };
  part('prop-tea', () => [pc(saucer, 0.08, 1.36, 1.4, 0.02, 0.18, 0.0021, 1500, MAT.china, rigid('pend')), pc(cup, 0.08, 1.36, 1.44, 0.02, 0.18, 0.0021, 2200, MAT.china, rigid('strR')), pc((x, y, z) => max(hypot(x, z - O[2]) - 0.038, abs(y - O[1] - 0.046) - 0.0015), 0.05, 1.4, 1.425, 0.05, 0.15, 0.002, 200, MAT.tea, rigid('strR')), pc((x, y, z) => hypot(hypot(x, z - O[2]) - 0.0605, y - O[1] - 0.0125) - 0.0018, 0.08, 1.37, 1.4, 0.02, 0.18, 0.002, 500, MAT.top2, rigid('pend'), 0)]);
}

/* ================================================ Clawd */
{
  const shellTop: Sdf = (x, y, z) => { let d = ellipsoid(x, y, z, 0, 1.17, -0.005, 0.355, 0.225, 0.265); d = smin(d, ellipsoid(x, y, z, 0, 1.1, 0.02, 0.32, 0.2, 0.25), 0.05); d = smin(d, ellipsoid(x, y, z, 0, 1.3, -0.03, 0.2, 0.1, 0.17), 0.08); return d; };
  const rimY = (x: number, z: number) => 1.165 + 0.05 * abs(x) - 0.03 * z, KN: P3[] = [[0.13, 1.345, 0.09], [0.24, 1.29, -0.02], [0.1, 1.37, -0.09], [0.0, 1.385, 0.02], [0.2, 1.31, -0.14], [0.3, 1.2, -0.11], [0.3, 1.215, 0.07]];
  const shell: Sdf = (x, y, z) => { const X = abs(x); let d = shellTop(x, y, z); const r = y - rimY(x, z); d -= 0.014 * exp(-((r / 0.02) ** 2)) * (0.75 + 0.25 * cos(Math.atan2(x, z) * 22)); for (const k of KN) d -= 0.011 * bump(X, y, z, k[0], k[1], k[2], 0.026, 0.026, 0.026); d += 0.005 * exp(-(((r + 0.032) / 0.008) ** 2)); d += 0.004 * exp(-(((X - 0.09 - 0.25 * (y - 1.25)) / 0.008) ** 2)) * (y > 1.2 && z < 0.1 ? 1 : 0); return d - 0.002 * noise(x * 12, y * 12, z * 12); };
  // A proper grin, carved through the front of the shell.
  const mouthY = (x: number) => 1.135 + 1.5 * x * x, mouth: Sdf = (x, y, z) => { const t = clamp(1 - (x / 0.128) ** 2), h = 0.044 * Math.sqrt(t); return max(smax(y - mouthY(x) - 0.004, mouthY(x) - h * 1.75 - y, 0.008), abs(x) - 0.128, 0.14 - z); };
  const bodyS: Sdf = (x, y, z) => { let d = shell(x, y, z); d += 0.0; d -= 0.0075 * exp(-(((mouth(x, y, z) - 0.006) / 0.009) ** 2)) * (z > 0.1 ? 1 : 0); return ssub(d, mouth(x, y, z), 0.007); };
  const paint: Piece['paint'] = (x, y, z) => ([clamp(0.75 * sstep(0.02, 0.0, abs(y - rimY(x, z) + 0.03) - 0.006) + KN.reduce((s, k) => s + 0.7 * bump(abs(x), y, z, k[0], k[1], k[2], 0.03, 0.03, 0.03), 0)), clamp(0.95 * sstep(rimY(x, z) - 0.035, rimY(x, z) - 0.09, y)), z > 0.1 ? sstep(0.012, 0.006, mouth(x, y, z)) * sstep(-0.004, -0.014, shell(x, y, z)) : 0]);
  const chest: Piece['bones'] = (_x, y) => { const h = sstep(1.06, 0.94, y); return [[B.chest, 1 - h], [B.hips, h]]; };
  const [ex, ey, ez] = CRAB_EYE, R = CRAB_EYE_R, eb = (n: string) => (x: number): W => [[B[n + (x > 0 ? 'L' : 'R')], 1]];
  const stalk = tube(curve([[0.075, 1.34, 0.06], [0.088, 1.43, 0.075], [ex, ey - 0.02, ez - 0.01]], 6), [0.036, 0.0265, 0.033]);
  const lid = (up: 1 | -1): Sdf => (x, y, z) => { const X = abs(x) - ex, Y = y - ey, Z = z - ez, el = Math.atan2(Y, hypot(X, max(Z, 0.0) + 0.0001)) + (Z < 0 ? up * 2 : 0), az = Math.atan2(X, max(Z, 0.001)), e = up > 0 ? 0.62 - 0.12 * az * az : -0.72 + 0.12 * az * az; return smax(abs(len(X, Y, Z) - R - 0.0045) - 0.0032, up * (e - el) * R, 0.004); };
  const CB = tube(curve([[0.066, 1.6625, 0.137], [0.09, 1.675, 0.141], [0.12, 1.677, 0.138], [0.152, 1.664, 0.124]], 8), [0.0075, 0.0095, 0.009, 0.006]);
  const aS: P3 = [0.3, 1.235, 0.05], aE: P3 = [0.455, 1.095, 0.06], aH: P3 = [0.575, 0.975, 0.075];
  const armS: Sdf = (x, y, z) => { const X = abs(x); let d = smin(cone(X, y, z, aS, aE, 0.042, 0.034), len(X - aE[0], y - aE[1], z - aE[2]) - 0.043, 0.008); d = min(d, smin(cone(X, y, z, [0.468, 1.083, 0.061], aH, 0.036, 0.042), len(X - aH[0] + 0.012, y - aH[1] - 0.012, z - aH[2]) - 0.044, 0.01)); return d + 0.003 * exp(-(((X - 0.4 + (y - 1.15)) / 0.006) ** 2)); };
  // Big soft-edged claw: fixed lower jaw on the hand, upper pincer on the finger bone.
  const cu = (x: number, y: number, z: number): P3 => { const dx = abs(x) - aH[0], dy = y - aH[1]; return [(dx - dy) * Math.SQRT1_2, (dx + dy) * Math.SQRT1_2, z - aH[2]]; };
  const palm: Sdf = (x, y, z) => { const [a, n, w] = cu(x, y, z); let d = ellipsoid(a, n, w, 0.085, 0, 0, 0.095, 0.083, 0.062); d = smin(d, tubeD(a, n, w, LOWER), 0.03); d = ssub(d, ellipsoid(a, n, w, 0.2, 0.046, 0, 0.082, 0.042, 0.08), 0.014); d -= 0.007 * (bump(a, n, w, 0.155, 0.002, 0, 0.012, 0.016, 0.02) + bump(a, n, w, 0.195, -0.014, 0, 0.012, 0.016, 0.02)); return d; };
  const LOWER = tube(curve([[0.1, -0.035, 0], [0.17, -0.055, 0], [0.225, -0.036, 0], [0.252, 0.004, 0]], 10), [0.05, 0.043, 0.03, 0.009]), UPPER = tube(curve([[0.085, 0.05, 0], [0.145, 0.079, 0], [0.205, 0.066, 0], [0.25, 0.022, 0]], 10), [0.036, 0.034, 0.025, 0.008]);
  const pincer: Sdf = (x, y, z) => { const [a, n, w] = cu(x, y, z); let d = tubeD(a, n * 1, w * 0.85, UPPER); d -= 0.006 * (bump(a, n, w, 0.15, 0.045, 0, 0.011, 0.014, 0.02) + bump(a, n, w, 0.19, 0.04, 0, 0.011, 0.014, 0.02)); return smin(d, len(a - 0.082, n - 0.05, w) - 0.037, 0.012); };
  const claw: Piece['paint'] = (x, y, z) => { const [a] = cu(x, y, z); return [0, 0.8 * sstep(0.17, 0.25, a), 0]; };
  const LG: Sdf = (x, y, z) => { const X = abs(x); let d = smin(cone(X, y, z, [0.1, 0.93, 0], [0.106, 0.52, 0.012], 0.066, 0.042), len(X - 0.106, y - 0.5, z - 0.014) - 0.049, 0.01); d = min(d, smin(cone(X, y, z, [0.107, 0.475, 0.01], [0.114, 0.1, -0.02], 0.041, 0.031), len(X - 0.107, y - 0.462, z - 0.01) - 0.042, 0.01)); return d + 0.0035 * exp(-(((y - 0.7) / 0.006) ** 2)) + 0.003 * exp(-(((y - 0.3) / 0.006) ** 2)); };
  const spare = [tube(curve([[0.25, 1.03, -0.05], [0.36, 1.03, -0.1], [0.43, 0.93, -0.12], [0.44, 0.81, -0.11]], 10), [0.032, 0.029, 0.023, 0.006]), tube(curve([[0.21, 1.0, -0.13], [0.29, 1.0, -0.23], [0.34, 0.9, -0.27], [0.345, 0.78, -0.27]], 10), [0.03, 0.028, 0.022, 0.006])];
  const legRing: Piece['paint'] = (_x, y) => [0, 0.55 * sstep(0.55, 0.47, y) * sstep(0.4, 0.47, y), 0];
  part('crab', () => [
    { ...pc(bodyS, 0.4, 0.86, 1.44, -0.32, 0.32, 0.0045, 9000, MAT.shell, chest, 1, paint), detail: (x, y, z) => (z > 0.1 && abs(mouth(x, y, z)) < 0.02 ? 3 : 1) },
    pc((x, y, z) => max(shell(x, y, z) + 0.05, 0.05 - z, 1.02 - y, y - 1.18, abs(x) - 0.15), 0.17, 1.0, 1.2, 0.04, 0.28, 0.005, 500, MAT.mouth, rigid('chest'), 0.6), pc((x, y, z) => ellipsoid(x, y, z, 0.012, 1.078, 0.195, 0.062, 0.024, 0.045) + 0.0025 * exp(-(((x - 0.012) / 0.004) ** 2)), 0.09, 1.04, 1.12, 0.12, 0.26, 0.0032, 500, MAT.mouth, rigid('chest'), 0.4, () => [1, 0, 0]),
    pc((x, y, z) => { const e = mouthY(x) - 0.0025 - y; return smax(max(abs(e - 0.008) - 0.0085 + 0.0014 * abs(sin(x * 95)), abs(x) - 0.088), abs(shell(x, y, z) + 0.022) - 0.006, 0.003); }, 0.12, 1.1, 1.17, 0.12, 0.28, 0.0028, 700, MAT.teeth, rigid('chest'), 0.5),
    pc((x, y, z) => tubeD(abs(x), y, z, stalk) + 0.0018 * sin(y * 190), 0.18, 1.33, 1.6, 0, 0.17, 0.0034, 1500, MAT.shell, (_x, y) => { const k = sstep(1.35, 1.42, y); return [[B.chest, 1 - k], [B.head, k]]; }),
    pc((x, y, z) => smin(len(abs(x) - ex, y - ey, z - ez) - R, len(abs(x) - ex, y - ey, z - ez - 0.026) - (R - 0.0245), 0.008), 0.19, 1.52, 1.69, 0.02, 0.18, 0.0036, 1700, MAT.eye, eb('eye'), 0.5),
    pc(lid(1), 0.2, 1.52, 1.69, 0.01, 0.19, 0.0028, 1700, MAT.shell, eb('lidU'), 0.4), pc(lid(-1), 0.2, 1.51, 1.69, 0.01, 0.19, 0.0028, 1300, MAT.shell, eb('lidD'), 0.4),
    pc((x, y, z) => tubeD(abs(x), y, z, CB), 0.17, 1.65, 1.71, 0.09, 0.16, 0.0028, 500, MAT.black, eb('brow'), 0.2),
    pc(armS, 0.68, 0.9, 1.3, -0.02, 0.14, 0.0036, 2600, MAT.shell, x => { const X = abs(x), s = x > 0 ? 'L' : 'R', e = sstep(0.445, 0.468, X), h = sstep(0.565, 0.595, X); return [[B['uarm' + s], 1 - e], [B['farm' + s], e * (1 - h)], [B['hand' + s], h]]; }),
    pc(palm, 0.88, 0.7, 1.13, -0.02, 0.17, 0.0042, 3000, MAT.shell, x => [[B['hand' + (x > 0 ? 'L' : 'R')], 1]], 0.9, claw), pc(pincer, 0.88, 0.7, 1.13, 0.01, 0.15, 0.0038, 1800, MAT.shell, x => [[B['fin1' + (x > 0 ? 'L' : 'R')], 1]], 0.7, claw),
    pc(LG, 0.2, 0.08, 1.0, -0.09, 0.09, 0.004, 2800, MAT.shell, bodyW, 0.8, legRing), ...spare.map((t, i) => pc((x, y, z) => tubeD(abs(x), y, z, t) + 0.0022 * sin(y * 120), 0.47, 0.76, 1.08, -0.31, 0.02, 0.0036, 1100, MAT.shell, x => { const s = x > 0 ? 'L' : 'R'; return [[B[(i ? 'tail' : 'str') + s], 1]]; }, 0.7)),
    pc((x, y, z) => bandS(y - 0.165, LG(x, y, z) - 0.004 - 0.0035 * abs(sin(y * 170)), 0.055, 0.004), 0.2, 0.09, 0.24, -0.09, 0.07, 0.003, 1300, MAT.white, bodyW, 0.6), pc((x, y, z) => bandS(y - 0.2, LG(x, y, z) - 0.0085, 0.008, 0.002), 0.2, 0.18, 0.22, -0.09, 0.07, 0.0026, 500, MAT.top2, bodyW, 0.4),
    pc((x, y, z) => (x > 0 ? 0.1 : bandS(armA2(x, y) - 0.1, armS(x, y, z) - 0.002, 0.02, 0.006, 0.005)), 0.6, 0.98, 1.24, -0.02, 0.14, 0.0032, 700, MAT.top2, () => [[B.farmR, 1]], 0.4)]);
  function armA2(x: number, y: number) { return ((abs(x) - 0.455) - (y - 1.095)) * Math.SQRT1_2; }
}
void leg; void bump; void curve;
