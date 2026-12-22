// Clawd the crab.
import { part, box3 } from './parts.ts';
import { MAT, B, CRAB_EYE, CRAB_EYE_R } from '../../client/chars/rig.ts';
import { type P3, type Sdf, abs, bump, clamp, cone, cos, curve, ellipsoid, exp, hypot, len, lerp, max, min, noise, sin, smax, smin, sstep, ssub, PI, tube, tubeD, box, torus } from './sdf.ts';
import { bandS } from './cloth.ts';
import { bodyW, rigid, type W } from './weights.ts';
import type { Piece } from './mesh.ts';
const pc = (sdf: Sdf, x: number, y0: number, y1: number, z0: number, z1: number, cell: number, tris: number, mat: Piece['mat'], bones: Piece['bones'], ao = 0.8, paint?: Piece['paint']): Piece => ({ sdf, ...box3(x, y0, y1, z0, z1), cell, tris, lod: [0.27, 0.043], mat, bones, ao, slack: 1.6, paint });

/* ================================================ Clawd */
{
  const shellTop: Sdf = (x, y, z) => { let d = ellipsoid(x, y, z, 0, 1.17, -0.005, 0.355, 0.225, 0.265); d = smin(d, ellipsoid(x, y, z, 0, 1.1, 0.02, 0.32, 0.2, 0.25), 0.05); d = smin(d, ellipsoid(x, y, z, 0, 1.3, -0.03, 0.2, 0.1, 0.17), 0.08); return d; };
  const rimY = (x: number, z: number) => 1.165 + 0.05 * abs(x) - 0.03 * z, KN: P3[] = [[0.13, 1.345, 0.09], [0.24, 1.29, -0.02], [0.1, 1.37, -0.09], [0.0, 1.385, 0.02], [0.2, 1.31, -0.14], [0.3, 1.2, -0.11], [0.3, 1.215, 0.07]];
  const shell: Sdf = (x, y, z) => { const X = abs(x); let d = shellTop(x, y, z); const r = y - rimY(x, z); d -= 0.014 * exp(-((r / 0.02) ** 2)) * (0.75 + 0.25 * cos(Math.atan2(x, z) * 22)); for (const k of KN) d -= 0.011 * bump(X, y, z, k[0], k[1], k[2], 0.026, 0.026, 0.026); d += 0.005 * exp(-(((r + 0.032) / 0.008) ** 2)); d += 0.004 * exp(-(((X - 0.09 - 0.25 * (y - 1.25)) / 0.008) ** 2)) * (y > 1.2 && z < 0.1 ? 1 : 0); return d - 0.002 * noise(x * 12, y * 12, z * 12); };
  // A proper grin, carved through the front of the shell.
  const mouthY = (x: number) => 1.13 + 2.1 * x * x, mouth: Sdf = (x, y, z) => { const t = clamp(1 - (x / 0.128) ** 2), h = 0.05 * t ** 0.62; return max(smax(y - mouthY(x) - 0.004, mouthY(x) - h * 1.75 - y, 0.01), abs(x) - 0.128, 0.14 - z); };
  const bodyS: Sdf = (x, y, z) => { let d = shell(x, y, z); d += 0.0; d -= 0.0075 * exp(-(((mouth(x, y, z) - 0.006) / 0.009) ** 2)) * (z > 0.1 ? 1 : 0); return ssub(d, mouth(x, y, z), 0.007); };
  const paint: Piece['paint'] = (x, y, z) => ([clamp(0.75 * sstep(0.02, 0.0, abs(y - rimY(x, z) + 0.03) - 0.006) + KN.reduce((s, k) => s + 0.7 * bump(abs(x), y, z, k[0], k[1], k[2], 0.03, 0.03, 0.03), 0)), clamp(0.95 * sstep(rimY(x, z) - 0.035, rimY(x, z) - 0.09, y)), z > 0.1 ? sstep(0.012, 0.006, mouth(x, y, z)) * sstep(-0.004, -0.014, shell(x, y, z)) : 0]);
  const chest: Piece['bones'] = (_x, y) => { const h = sstep(1.06, 0.94, y); return [[B.chest, 1 - h], [B.hips, h]]; };
  const [ex, ey, ez] = CRAB_EYE, R = CRAB_EYE_R, eb = (n: string) => (x: number): W => [[B[n + (x > 0 ? 'L' : 'R')], 1]];
  const stalk = tube(curve([[0.088, 1.33, 0.05], [0.09, 1.42, 0.07], [ex, ey - 0.03, ez - 0.012]], 6), [0.05, 0.035, 0.052]);
  const lid = (up: 1 | -1): Sdf => (x, y, z) => { const X = abs(x) - ex, Y = y - ey, Z = z - ez, el = Math.atan2(Y, hypot(X, max(Z, 0.0) + 0.0001)) + (Z < 0 ? up * 2 : 0), az = Math.atan2(X, max(Z, 0.001)), e = up > 0 ? 0.74 - 0.16 * az * az : -0.74 + 0.14 * az * az; return smax(abs(len(X, Y, Z) - R - 0.0052 + 0.0005 * up) - 0.0034, up * (e - el) * R, 0.0045); };
  const CB = tube(curve([[0.05, 1.689, 0.146], [0.078, 1.703, 0.15], [0.115, 1.707, 0.147], [0.158, 1.687, 0.128]], 10), [0.0085, 0.0118, 0.0105, 0.0035]);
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
    { ...pc(bodyS, 0.4, 0.86, 1.44, -0.32, 0.32, 0.0038, 14000, MAT.shell, chest, 1, paint), detail: (x, y, z) => (z > 0.1 && abs(mouth(x, y, z)) < 0.02 ? 5 : 1) },
    pc((x, y, z) => max(shell(x, y, z) + 0.05, 0.05 - z, 1.02 - y, y - 1.18, abs(x) - 0.15), 0.17, 1.0, 1.2, 0.04, 0.28, 0.005, 500, MAT.mouth, rigid('chest'), 0.6), pc((x, y, z) => ellipsoid(x, y, z, 0.012, 1.078, 0.195, 0.062, 0.024, 0.045) + 0.0025 * exp(-(((x - 0.012) / 0.004) ** 2)), 0.09, 1.04, 1.12, 0.12, 0.26, 0.0032, 500, MAT.mouth, rigid('chest'), 0.4, () => [1, 0, 0]),
    pc((x, y, z) => { const e = mouthY(x) - 0.0025 - y; return smax(max(abs(e - 0.0095) - 0.0125 * Math.sqrt(clamp(1 - (x / 0.1) ** 2)) + 0.0045 * exp(-((x / 0.0024) ** 2)), abs(x) - 0.1), abs(shell(x, y, z) + 0.022) - 0.006, 0.003); }, 0.12, 1.09, 1.18, 0.12, 0.28, 0.0026, 1100, MAT.teeth, rigid('chest'), 0.5),
    pc((x, y, z) => tubeD(abs(x), y, z, stalk) + 0.0018 * sin(y * 190), 0.19, 1.31, 1.62, -0.02, 0.18, 0.0036, 1700, MAT.shell, (_x, y) => { const k = sstep(1.35, 1.42, y); return [[B.chest, 1 - k], [B.head, k]]; }),
    pc((x, y, z) => smin(len(abs(x) - ex, y - ey, z - ez) - R, len(abs(x) - ex, y - ey, z - ez - 0.034) - (R - 0.0325), 0.01), 0.2, 1.49, 1.69, 0, 0.21, 0.0038, 2200, MAT.eye, eb('eye'), 0.5),
    pc(lid(1), 0.21, 1.48, 1.7, -0.01, 0.21, 0.0032, 2200, MAT.shell, eb('lidU'), 0.4), pc(lid(-1), 0.21, 1.48, 1.7, -0.01, 0.21, 0.0032, 1700, MAT.shell, eb('lidD'), 0.4),
    pc((x, y, z) => tubeD(abs(x), y, z, CB), 0.18, 1.67, 1.73, 0.1, 0.18, 0.0026, 700, MAT.black, eb('brow'), 0.2),
    pc(armS, 0.68, 0.9, 1.3, -0.02, 0.14, 0.0036, 2600, MAT.shell, x => { const X = abs(x), s = x > 0 ? 'L' : 'R', e = sstep(0.445, 0.468, X), h = sstep(0.565, 0.595, X); return [[B['uarm' + s], 1 - e], [B['farm' + s], e * (1 - h)], [B['hand' + s], h]]; }),
    pc(palm, 0.88, 0.7, 1.13, -0.02, 0.17, 0.0042, 3000, MAT.shell, x => [[B['hand' + (x > 0 ? 'L' : 'R')], 1]], 0.9, claw), pc(pincer, 0.88, 0.7, 1.13, 0.01, 0.15, 0.0038, 1800, MAT.shell, x => [[B['fin1' + (x > 0 ? 'L' : 'R')], 1]], 0.7, claw),
    pc(LG, 0.2, 0.08, 1.0, -0.09, 0.09, 0.004, 2800, MAT.shell, bodyW, 0.8, legRing), ...spare.map((t, i) => pc((x, y, z) => tubeD(abs(x), y, z, t) + 0.0022 * sin(y * 120), 0.47, 0.76, 1.08, -0.31, 0.02, 0.0036, 1100, MAT.shell, x => { const s = x > 0 ? 'L' : 'R'; return [[B[(i ? 'tail' : 'str') + s], 1]]; }, 0.7)),
    pc((x, y, z) => bandS(y - 0.165, LG(x, y, z) - 0.004 - 0.0035 * abs(sin(y * 170)), 0.055, 0.004), 0.2, 0.09, 0.24, -0.09, 0.07, 0.003, 1300, MAT.white, bodyW, 0.6), pc((x, y, z) => bandS(y - 0.2, LG(x, y, z) - 0.0085, 0.008, 0.002), 0.2, 0.18, 0.22, -0.09, 0.07, 0.0026, 500, MAT.top2, bodyW, 0.4),
    pc((x, y, z) => (x > 0 ? 0.1 : bandS(armA2(x, y) - 0.1, armS(x, y, z) - 0.002, 0.02, 0.006, 0.005)), 0.6, 0.98, 1.24, -0.02, 0.14, 0.0032, 700, MAT.top2, () => [[B.farmR, 1]], 0.4)]);
  function armA2(x: number, y: number) { return ((abs(x) - 0.455) - (y - 1.095)) * Math.SQRT1_2; }
}
