// Shoes: a smooth last, then soles and panels laid on it in surface coordinates.
import { part, box3 } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { type P3, type Sdf, abs, clamp, cone, ellipsoid, hypot, lerp, max, min, noise, sin, smax, smin, sstep, PI, tube, tubeD, curve } from './sdf.ts';
import { foot, leg } from './body.ts';
import { bandS } from './cloth.ts';
import { bodyW } from './weights.ts';
import type { Piece } from './mesh.ts';

const pc = (f: Sdf, y0: number, y1: number, cell: number, tris: number, mat: Piece['mat'], ao = 0.7): Piece => ({ sdf: (x, y, z) => f(abs(x), y, z), ...box3(0.24, y0, y1, -0.16, 0.24), cell, tris, lod: [0.36, 0.12], mat, bones: bodyW, ao, slack: 1.5 });
const cx = (z: number) => lerp(0.116, 0.1315, sstep(-0.06, 0.09, z));
/** Foot-shaped outline in plan. */
const plan = (x: number, z: number) => { const a = hypot(x - 0.116, z + 0.052) - 0.041, b = hypot((x - 0.132) * 0.98, z - 0.088) - 0.05, c = hypot((x - 0.128) * 1.02, (z - 0.128) * 0.86) - 0.0455; const t = clamp((z + 0.052) / 0.14), m = abs(x - lerp(0.116, 0.132, t)) - lerp(0.041, 0.05, t), mid = max(m, abs(z - 0.018) - 0.07); return smin(smin(a, smin(b, c, 0.03), 0.02), mid, 0.012); };
const spring = (z: number) => 0.016 * sstep(0.09, 0.2, z) + 0.006 * sstep(-0.05, -0.1, z);
const last = (puff: number, high: number): Sdf => (x, y, z) => {
  let d = cone(x, y, z, [0.116, 0.045, -0.05], [0.13, 0.04, 0.085], 0.0405, 0.0465); d = smin(d, ellipsoid(x, y, z, 0.13, 0.036, 0.118, 0.047, 0.034, 0.064), 0.03);
  d = smin(d, cone(x, y, z, [0.1145, 0.12, -0.018], [0.127, 0.058, 0.075], 0.04, 0.034), 0.03); d = smin(d, cone(x, y, z, [0.113, high + 0.03, -0.019], [0.116, 0.07, -0.04], 0.044, 0.042), 0.035);
  return min(d, foot(x, y, z) - 0.008) - puff;
};
interface Shoe { top: number; split?: Sdf; tilt?: number; puff?: number; sole: number; heel?: number; grow?: number; soleDisp?: (x: number, y: number, z: number) => number; soleMat?: Piece['mat']; laces?: [number, number, number]; tongue?: boolean; collar?: number; extra?: (f: Sdf, cut: Sdf) => Piece[]; tris?: number; upperMat?: Piece['mat']; disp?: Sdf; lift?: number }
function shoe(name: string, s: Shoe) {
  const F = last(s.puff ?? 0.003, s.top), f: Sdf = s.disp ? (x, y, z) => F(x, y, z) - s.disp!(x, y, z) : F, heel = s.heel ?? s.sole, g = s.grow ?? 0.006;
  const cut: Sdf = (_x, y, z) => y - s.top - (s.tilt ?? 0.25) * (z + 0.02) * (z > -0.02 ? 1 : -0.55);
  const H = (z: number) => lerp(heel, s.sole, sstep(-0.03, 0.06, z)) + spring(z);
  const upper: Sdf = (x, y, z) => { const d = f(x, y, z), c = cut(x, y, z); return smax(smax(max(d, -max(d + 0.0085, -c - 0.03)), c, 0.004), H(z) - 0.012 - y, 0.003); };
  const sole: Sdf = (x, y, z) => { const p = min(plan(x, z) - g, f(x, max(y, 0.018), z) - max(0.0052, g * 0.8)) - (s.soleDisp?.(x, y, z) ?? 0), lo = spring(z) * 0.8 - y, hi = y - H(z) - 0.005 * sstep(0.02, 0.0, abs(p)); return smax(smax(p, lo, 0.007), hi, 0.004); };
  part('shoe-' + name, () => {
    const out = [pc(upper, -0.004, s.top + 0.06, 0.0032, s.tris ?? 3600, s.upperMat ?? MAT.shoe, 0.85), ...(s.split ? [pc((x, y, z) => smax(sole(x, y, z), -s.split!(x, y, z), 0.0015), -0.006, max(s.sole, heel) + 0.05, 0.003, 1700, MAT.sole), pc((x, y, z) => smax(sole(x, y, z) - 0.0008, s.split!(x, y, z), 0.0015), -0.006, max(s.sole, heel) + 0.05, 0.003, 1300, MAT.sole2)] : [pc(sole, -0.006, max(s.sole, heel) + 0.05, 0.0032, 2000, s.soleMat ?? MAT.sole)])];
    if (s.collar !== 0) out.push(pc((x, y, z) => hypot(max(0, abs(f(x, y, z) + 0.002) - 0.001), cut(x, y, z)) - (s.collar ?? 0.0062), s.top - 0.05, s.top + 0.05, 0.0028, 700, MAT.shoe2));
    if (s.tongue !== false && s.laces) out.push(pc((x, y, z) => { const u = x - cx(z) + 0.003, c = cut(x, y, z); return z < -0.01 ? 0.05 : smax(bandS(u, f(x, y, z) - 0.001, 0.0215, 0.0038), max(c - 0.018, s.laces![0] - 0.02 - y), 0.004); }, 0.03, s.top + 0.06, 0.003, 700, MAT.shoe2));
    if (s.laces) { const [y0, y1, n] = s.laces; out.push(pc((x, y, z) => { if (z < -0.02) return 0.05; const u = x - cx(z) + 0.003, d = f(x, y, z) - 0.0055; let m = 1; for (let i = 0; i < n; i++) { const Y = lerp(y0, y1, i / (n - 1)), sg = i & 1 ? 1 : -1, v = y - Y - sg * u * 0.22 + 0.45 * u * u * 20 * 0.02; m = min(m, hypot(max(0, abs(u) - 0.02), v * 0.85, d + 0.003 * (u / 0.02) ** 2) - 0.0033); }
      const bx = u, by = y - y1 - 0.007; for (const k of [-1, 1]) m = min(m, hypot(hypot((bx - k * 0.012) * 0.75, by + 0.3 * abs(bx)) - 0.0085, d - 0.002) - 0.0025, hypot(max(0, abs(bx - k * 0.014) - 0.004), by + 0.013 + abs(bx) * 0.2, d - 0.001) - 0.0024); return m * 0.8; }, y0 - 0.03, y1 + 0.04, 0.0021, 1700, MAT.lace)); }
    return [...out, ...(s.extra?.(f, cut) ?? [])];
  }, { cover: (x, y, z) => max(min(f(abs(x), y, z), plan(abs(x), z) - g), cut(abs(x), y, z) + 0.014), meta: { lift: s.lift ?? 0 } });
}
const lap = (f: Sdf, e: Sdf, y0: number, y1: number, mat: Piece['mat'], t = 0.0034, tris = 700, r = 0.0022): Piece => pc((x, y, z) => max(bandS(e(x, y, z) + 0.05, f(x, y, z) - 0.0004, 0.05, t, r), 0.014 + spring(z) - y), y0, y1, 0.0026, tris, mat);
const out = (x: number, z: number) => x - cx(z);
const toeCap = (f: Sdf, z0: number, y1 = 0.075, mat: number = MAT.shoe2) => lap(f, (x, y, z) => max(z0 - z + 3.2 * out(x, z) ** 2 * 6 * 0.4, y - y1), 0.0, y1 + 0.01, mat);
const heelCup = (f: Sdf, z0: number, y1: number, mat: number = MAT.shoe2) => lap(f, (x, y, z) => max(z - z0 + (y - 0.03) * 0.35, y - y1), 0, y1 + 0.01, mat);

shoe('runner', { top: 0.108, tilt: 0.42, sole: 0.026, heel: 0.036, grow: 0.007, laces: [0.074, 0.112, 5], split: (_x, y, z) => y - 0.011 - spring(z), extra: f => [toeCap(f, 0.128, 0.062), heelCup(f, -0.05, 0.098), lap(f, (x, y, z) => { const u = (z - 0.012) * 0.9 + (y - 0.062) * 0.75; return max(abs(u + 0.007 * sin((y - 0.03) * 70)) - 0.0105, 0.024 - abs(out(x, z)), y - 0.092); }, 0.02, 0.1, MAT.shoe2, 0.0036, 900)] });
shoe('futsal', { top: 0.1, tilt: 0.45, puff: 0.0015, sole: 0.019, grow: 0.004, laces: [0.07, 0.106, 5], extra: f => [lap(f, (x, y, z) => { const u = out(x, z); return max(min(0.112 - z + 14 * u * u, max(abs(u) - 0.015, 0.07 - z)), y - 0.072); }, 0.0, 0.08, MAT.shoe2), heelCup(f, -0.06, 0.09)] });
shoe('hitop', { top: 0.196, tilt: 0.16, puff: 0.004, sole: 0.03, grow: 0.006, laces: [0.078, 0.178, 7], collar: 0.008, split: (_x, y, z) => abs(y - 0.021 - spring(z)) - 0.003, tris: 4400, extra: f => [toeCap(f, 0.135, 0.058, MAT.sole), heelCup(f, -0.045, 0.12), lap(f, (x, y, z) => { const u = out(x, z); return max(abs(y - 0.148 + 0.12 * z) - 0.0125, z > 0.02 ? abs(u) - 0.2 : -1); }, 0.12, 0.18, MAT.shoe2, 0.0052, 900)] });
shoe('chunky', { top: 0.112, tilt: 0.4, puff: 0.0075, sole: 0.038, heel: 0.052, grow: 0.0125, laces: [0.082, 0.118, 5], soleDisp: (_x, y, z) => 0.0055 * abs(sin(((y + 0.25 * sin(z * 34) * 0.03) / 0.0145) * PI)) ** 0.7 - 0.003, split: (_x, y, z) => y + 0.0075 * sin(z * 34) - 0.017 - spring(z) * 0.6, extra: f => [toeCap(f, 0.122, 0.07), heelCup(f, -0.04, 0.1), lap(f, (x, y, z) => max(abs((z - 0.02) * 0.8 + (y - 0.07) * 0.5) - 0.024, 0.03 - abs(out(x, z)), y - 0.095, abs(y - 0.072) < 0.0022 ? 0.002 : -1), 0.03, 0.1, MAT.shoe2, 0.0042, 900)], lift: 0.012 });
shoe('slipon', { top: 0.094, tilt: 0.5, puff: 0.0015, sole: 0.022, grow: 0.004, extra: f => [lap(f, (x, y, z) => { const u = abs(out(x, z)); return max(abs(z - 0.022 - (y - 0.06) * 0.2) - 0.009 - (y - 0.05) * 0.22, 0.017 - u, y - 0.088, 0.042 - y); }, 0.03, 0.095, MAT.shoe2, 0.003, 600), toeCap(f, 0.155, 0.044, MAT.sole)], tongue: false });
shoe('workboot', { top: 0.212, tilt: 0.12, puff: 0.0055, sole: 0.03, heel: 0.04, grow: 0.0075, laces: [0.082, 0.196, 8], collar: 0.0105, tris: 4600, soleDisp: (x, y, z) => (y < 0.013 ? -0.004 * (sin(Math.atan2(x - 0.12, z - 0.03) * 30) > 0.1 ? 1 : 0) : 0), disp: (x, y, z) => 0.0014 * noise(x * 45, y * 45, z * 45) + (y > 0.1 && y < 0.19 ? 0.003 * abs(sin((y / 0.03) * PI)) * sstep(0.03, -0.01, z) : 0), extra: f => [toeCap(f, 0.118, 0.075, MAT.shoe), heelCup(f, -0.045, 0.13, MAT.shoe)] });
shoe('moon', { top: 0.15, tilt: 0.3, puff: 0.0035, sole: 0.046, heel: 0.054, grow: 0.011, laces: [0.1, 0.142, 4], lift: 0.02, soleDisp: (_x, y, z) => -0.012 * sstep(0.35, 0.9, sin((z + 0.02) * 105)) * sstep(0.008, 0.016, y) * sstep(0.04, 0.032, y) + 0.004 * sin((y / 0.048) * PI), split: (_x, y, z) => y - 0.012 - spring(z), extra: f => [heelCup(f, -0.035, 0.13), lap(f, (x, y, z) => { const w = 0.057 + 0.02 * sin((z + 0.05) * 26); return max(abs(y - w - 0.012) - 0.0055, 0.012 - abs(out(x, z))); }, 0.03, 0.11, MAT.shoe2, 0.0036, 1200)] });
/* Gumboots */
{
  const f: Sdf = (x, y, z) => { let d = last(0.0075, 0.1)(x, y, z); d = smin(d, max(cone(x, y, z, [0.111, 0.36, -0.016], [0.114, 0.1, -0.028], 0.0665, 0.0535), y - 0.36), 0.03); return d - 0.0022 * noise(x * 14, y * 16, z * 14) - 0.004 * sstep(0.03, 0, abs(y - 0.125)) * abs(sin(y * 150 + z * 30)); }, cut: Sdf = (_x, y, z) => y - 0.352 - 0.1 * (z + 0.02);
  part('shoe-gumboot', () => [pc((x, y, z) => { const d = f(x, y, z), c = cut(x, y, z); return smax(smax(max(d, -max(d + 0.009, -c - 0.05)), c, 0.003), 0.016 - y, 0.003); }, 0, 0.38, 0.0036, 4600, MAT.shoe, 0.9), pc((x, y, z) => smax(smax(min(plan(x, z) - 0.0085, f(x, max(y, 0.018), z) - 0.007) + (y < 0.012 && sin(z * 260) > 0.3 ? 0.003 : 0), spring(z) * 0.8 - y, 0.006), y - 0.026 - spring(z), 0.004), -0.005, 0.05, 0.0032, 1500, MAT.sole),
    pc((x, y, z) => bandS(cut(x, y, z) + 0.008, f(x, y, z), 0.0095, 0.005, 0.004), 0.32, 0.38, 0.003, 900, MAT.sole2), pc((x, y, z) => bandS(y - 0.034 - spring(z), f(x, y, z), 0.0045, 0.0036), 0.02, 0.07, 0.003, 700, MAT.sole2)], { cover: (x, y, z) => max(f(abs(x), y, z), cut(abs(x), y, z) + 0.03), meta: { lift: 0.004 } });
}
/* Jandals: foam sole under a real foot, Y strap through the toes. */
{
  const st = tube(curve([[0.1125, -0.002, 0.13], [0.1135, 0.03, 0.124], [0.1175, 0.052, 0.098]] as P3[], 6), 0.0052);
  const arm1 = tube(curve([[0.1175, 0.054, 0.098], [0.102, 0.061, 0.066], [0.086, 0.036, 0.03], [0.082, 0.0, 0.012]] as P3[], 10), [0.006, 0.0068, 0.0062, 0.006]), arm2 = tube(curve([[0.1175, 0.054, 0.098], [0.142, 0.052, 0.07], [0.158, 0.028, 0.03], [0.1575, 0.0, 0.01]] as P3[], 10), [0.006, 0.0068, 0.0062, 0.006]);
  part('shoe-jandal', () => [pc((x, y, z) => smax(smax(plan(x, z) - 0.009, -0.02 + spring(z) * 0.3 - y, 0.005), y - 0.0055 - spring(z) * 0.3, 0.005), -0.026, 0.02, 0.0032, 1500, MAT.shoe2), pc((x, y, z) => bandS(y + 0.0075 - spring(z) * 0.3, plan(x, z) - 0.009, 0.0035, 0.0022, 0.0018), -0.026, 0.02, 0.0026, 700, MAT.sole2), pc((x, y, z) => min(tubeD(x, y, z, st), tubeD(x, y, z, arm1), tubeD(x, y, z, arm2)), -0.01, 0.08, 0.0022, 1300, MAT.shoe)], { meta: { lift: 0.02 } });
}
/* Dave's oxfords */
export const oxford = (): Piece[] => { const f = last(0.0005, 0.09), cut: Sdf = (_x, y, z) => y - 0.092 - 0.4 * (z + 0.02) * (z > -0.02 ? 1 : -0.5); return [pc((x, y, z) => { const d = f(x, y, z) + 0.001 * (abs(z - 0.112 + 30 * out(x, z) ** 2) < 0.0024 ? 1 : 0), c = cut(x, y, z); return smax(smax(max(d, -max(d + 0.0085, -c - 0.03)), c, 0.004), 0.012 - y, 0.003); }, 0, 0.14, 0.003, 3000, MAT.shoe, 0.8), pc((x, y, z) => smax(smax(min(plan(x, z) - 0.0045, f(x, max(y, 0.018), z) - 0.0045), spring(z) - y, 0.004), y - 0.016 - spring(z), 0.003) + (z > -0.012 && z < 0.03 && y < 0.01 ? 0.004 : 0), -0.004, 0.04, 0.003, 1200, MAT.sole)]; };
export const oxfordCover: Sdf = (x, y, z) => max(last(0.0005, 0.09)(abs(x), y, z), y - 0.088);
void leg; void clamp;
