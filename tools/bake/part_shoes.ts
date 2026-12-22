// Shoes: a clean upper cut from the last, panels cut from that same skin, and soles lofted round the outline so every edge is true.
import { part } from './parts.ts';
import { MAT } from '../../client/chars/rig.ts';
import { type P3, type Sdf, abs, clamp, cone, cos, curve, ellipsoid, hypot, lerp, max, min, sin, smin, sstep, PI } from './sdf.ts';
import { foot } from './body.ts';
import { bodyW } from './weights.ts';
import { cut, grid, mergeSolid, mirrorSheet, normals, puff, skin, smooth, subdivide, sweep, type Fn, type Sheet, type Solid } from './sheet.ts';
import { edging, field, panel } from './garment.ts';
import type { MeshPiece } from './mesh.ts';
import { shoe } from './refit.ts';

const cx = (z: number) => lerp(0.116, 0.1315, sstep(-0.06, 0.09, z));
/** Foot-shaped outline in plan. */
const plan = (x: number, z: number) => { const a = hypot(x - 0.116, z + 0.052) - 0.043, b = hypot((x - 0.132) * 0.98, z - 0.088) - 0.053, c = hypot((x - 0.128) * 1.0, (z - 0.13) * 0.88) - 0.047; const t = clamp((z + 0.052) / 0.14), m = abs(x - lerp(0.116, 0.132, t)) - lerp(0.041, 0.051, t), mid = max(m, abs(z - 0.018) - 0.07); return smin(smin(a, smin(b, c, 0.03), 0.02), mid, 0.014); };
const spring = (z: number) => 0.015 * sstep(0.09, 0.2, z) + 0.005 * sstep(-0.05, -0.1, z);
/** The outline as evenly spaced points with outward directions, starting at the heel. */
const LINE = (() => {
  const raw = Array.from({ length: 720 }, (_, i) => { const a = (i / 720) * 2 * PI + PI, dx = sin(a), dz = cos(a); let lo = 0, hi = 0.25; for (let k = 0; k < 26; k++) { const m = (lo + hi) / 2; if (plan(0.124 + dx * m, 0.03 + dz * m) < 0) lo = m; else hi = m; } return [0.124 + dx * lo, 0.03 + dz * lo]; });
  const len = [0]; raw.forEach((p, i) => { const q = raw[(i + 1) % 720]; len.push(len[i] + hypot(q[0] - p[0], q[1] - p[1])); });
  const L = len[720], at = (s: number) => { s = ((s % L) + L) % L; let i = 0; while (len[i + 1] < s) i++; const t = (s - len[i]) / (len[i + 1] - len[i]), a = raw[i], b = raw[(i + 1) % 720]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; };
  return { L, at: (u: number) => { const p = at(u * L), a = at(u * L - 0.006), b = at(u * L + 0.006), dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz); return { x: p[0], z: p[1], nx: -dz / l, nz: dx / l, s: u * L }; } };
})();
{ const q = LINE.at(0.25); if (plan(q.x + q.nx * 0.01, q.z + q.nz * 0.01) < 0) throw Error('shoe outline is inside out'); }

type Ring = (u: number, x: number, z: number) => [number, number]; // how far out, how high
const plain = (s: Sheet): Solid => ({ pos: [...s.p], nor: [...normals(s.p, s.idx)], rest: [...s.p], edge: Array(s.p.length / 3).fill(0.06), mat: [...s.p].filter((_, i) => i % 3 === 0).map(() => s.tag[0]), idx: [...s.idx] });
/** Rings from top to bottom; a repeated ring makes a hard edge. cap closes the underside. */
const loft = (rings: Ring[], mat: number, o: { tris: number; n?: number; cap?: boolean | 'up'; minLod?: number; lod?: [number, number] }): MeshPiece => ({
  solid: () => {
    const n = o.n ?? 132, strips: Ring[][] = [[]]; rings.forEach((r, i) => { strips[strips.length - 1].push(r); if (rings[i + 1] === r) strips.push([]); });
    const solids = strips.filter(s => s.length > 1).map(s => grid(n, s.length - 1, (u, v) => { const k = Math.round((1 - v) * (s.length - 1)), q = LINE.at(1 - u), [off, y] = s[k](1 - u, q.x, q.z); return [q.x + q.nx * off, y, q.z + q.nz * off]; }, true, mat)).map(flip);
    if (o.cap !== false) { const last = o.cap === 'up' ? rings[0] : rings[rings.length - 1]; solids.push(grid(n, 3, (u, v) => { const q = LINE.at(1 - u), [off, y] = last(1 - u, q.x, q.z), k = v, mz = clamp(q.z, -0.05, 0.13), mx = cx(mz); return [lerp(mx, q.x + q.nx * off, k), y, lerp(mz, q.z + q.nz * off, k)]; }, true, mat)); const c = solids[solids.length - 1]; const N = normals(c.p, c.idx); let up = 0; for (let i = 1; i < N.length; i += 3) up += N[i]; if (up > 0 !== (o.cap === 'up')) solids[solids.length - 1] = flip(c); }
    return mergeSolid(...solids.flatMap(s => [plain(s), plain(mirrorSheet(s))]));
  }, tris: o.tris, lod: o.lod ?? [0.4, 0.14], minLod: o.minLod, bones: bodyW,
});
const flip = (s: Sheet): Sheet => { const idx = s.idx.slice(); for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; } return { ...s, idx }; };
const ring = (off: number | Ring, y: number | ((z: number) => number)): Ring => (u, x, z) => [typeof off === 'number' ? off : off(u, x, z)[0], (typeof y === 'number' ? y : y(z))];

/* ------------------------------------------------ uppers */
interface Last { puff: number; toe?: number; top: number; tilt: number; ankle?: number; shape?: Sdf }
const last = (o: Last): Sdf => (x, y, z) => {
  let d = cone(x, y, z, [0.116, 0.05, -0.052], [0.13, 0.044, 0.085], 0.0415, 0.0475); d = smin(d, ellipsoid(x, y, z, 0.131, 0.034 + (o.toe ?? 0) * 0.5, 0.118, 0.05, 0.037 + (o.toe ?? 0), 0.066), 0.03);
  d = smin(d, cone(x, y, z, [0.1145, 0.125, -0.018], [0.127, 0.062, 0.078], 0.0415, 0.036), 0.03); d = smin(d, cone(x, y, z, [0.113, max(o.top + 0.05, 0.16), -0.02], [0.116, 0.07, -0.042], o.ankle ?? 0.045, 0.043), 0.035);
  d = min(d, foot(x, y, z) - 0.008) - o.puff; return o.shape ? d - o.shape(x, y, z) : d;
};
/** Along the lacing, from the toe box up over the instep to the ankle. */
const T = (y: number, z: number) => (y - 0.06 - (z - 0.1)) * Math.SQRT1_2;
interface Shoe extends Last { floor: (z: number) => number; throat?: { w: number; t0: number; open?: number }; rows?: number; collar?: { w: number; th: number; mat?: number }; upper?: number; lift?: number; cell?: number }
interface Made { f: Sdf; host: { sheet: () => Sheet; bones: typeof bodyW }; tongue: { sheet: () => Sheet; bones: typeof bodyW }; top: Fn; throat: Fn; at: (u: number, t: number, lift: number, s: number, bare?: boolean) => { p: P3; n: P3 }; s: Shoe }
const build = (s: Shoe): Made => {
  const f = last(s), F: Sdf = (x, y, z) => f(abs(x), y, z), top: Fn = (_x, y, z) => s.top + s.tilt * (z + 0.02) * (z > -0.02 ? 1 : -0.6) - y, th = s.throat;
  const throat: Fn = (x, y, z) => { if (!th || z < -0.02) return 1; const X = abs(x), u = X - cx(z) + 0.003, t = T(y, z), w = th.w + (th.open ?? 0.05) * max(0, t - th.t0), a = abs(u) - w, b = th.t0 - t; return a > -0.008 && b > -0.008 ? hypot(a + 0.008, b + 0.008) - 0.008 : max(a, b); };
  let raw: Sheet | null = null, a: Sheet | null = null, b: Sheet | null = null; const base = () => raw ??= smooth(skin(F, [-0.21, -0.004, -0.14], [0.21, s.top + 0.085, 0.215], s.cell ?? 0.0062), 1);
  const host = { sheet: () => a ??= [top, (_x: number, y: number, z: number) => y - s.floor(z) + 0.01, throat].reduce((m, g) => cut(m, (x, y, z) => -g(x, y, z)), base()), bones: bodyW };
  const tongue = { sheet: () => b ??= puff([((x, y, z) => { const X = abs(x), u = abs(X - cx(z) + 0.003), t = T(y, z); return th && z > -0.02 ? min(th.w + 0.006 + (th.open ?? 0.05) * max(0, t - th.t0) - u, t - th.t0 + 0.008, top(x, y, z) + 0.022 - 14 * u * u) : -1; }) as Fn].reduce((m, g) => cut(m, (x, y, z) => -g(x, y, z)), base()), (x, y, z) => -0.0026 + 0.009 * sstep(0.0, -0.022, top(x, y, z))), bones: bodyW };
  const at = (u: number, t: number, lift: number, sd: number): { p: P3; n: P3 } => { // look in along the diagonal
    let k = 0.25; const y0 = 0.06 + t * Math.SQRT1_2, z0 = 0.1 - t * Math.SQRT1_2, P = (q: number): P3 => { const z = z0 + q * Math.SQRT1_2; return [cx(clamp(z, -0.02, 0.12)) - 0.003 + u, y0 + q * Math.SQRT1_2, z]; }; for (let i = 0; i < 90; i++) { const d = f(...P(k)); if (d < 0.0002) break; k -= d * 0.7; }
    const p = P(k), e = 0.003, g: P3 = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)], l = hypot(...g) || 1, n: P3 = [g[0] / l, g[1] / l, g[2] / l];
    return { p: [sd * (p[0] + n[0] * lift), p[1] + n[1] * lift, p[2] + n[2] * lift], n: [sd * n[0], n[1], n[2]] }; };
  return { f, host, tongue, top, throat, at, s };
};
/** Narrow stripes need more points than the last carries. */
const finer = new WeakMap<object, Sheet>(), fine = (h: Made['host']) => ({ bones: h.bones, sheet: () => { let s = finer.get(h); if (!s) finer.set(h, s = subdivide(h.sheet())); return s; } });
/** Overlay cut from the upper. region > 0 is where the panel lies. */
const lay = (m: Made, region: Fn, mat: number, o: { up?: number; th?: number; tris?: number; raise?: Fn; fine?: boolean } = {}): MeshPiece => panel(o.fine ? fine(m.host) : m.host, { keep: [region], raise: o.raise ?? (() => o.up ?? 0.0022), th: o.th ?? 0.0032, mat, tris: o.tris ?? 700, lod: [0.4, 0.14], inner: mat });
const lace = (m: Made, pts: [number, number, number][], r: number, tris: number, minLod = 0, mat: number = MAT.lace): MeshPiece => ({ solid: () => mergeSolid(...[1, -1].map(sd => { const q = pts.map(([u, t, h]) => m.at(u, t, h, sd)); return sweep(q.map(v => v.p), r, r * 0.55, q.map(v => v.n), mat, 6); })), tris, err: r * 0.3, lod: [0.45, 0.2], minLod, bones: bodyW });
const laces = (m: Made, n: number, r = 0.0034): MeshPiece[] => {
  const th = m.s.throat!, t1 = T(m.s.top + m.s.tilt * 0.055 - 0.006, 0.035), t0 = th.t0 + 0.006, W = (t: number) => th.w + (th.open ?? 0.05) * max(0, t - th.t0) + 0.0055, row = (i: number) => lerp(t0, t1 - 0.004, i / (n - 1)), out: MeshPiece[] = [];
  // Criss-cross rows: each lace dips through its loop, crosses over the tongue, and goes under its partner every second time.
  for (let i = 0; i < n - 1; i++) for (const d of [1, -1]) out.push(lace(m, Array.from({ length: 9 }, (_, k): [number, number, number] => { const q = k / 8, t = lerp(row(i), row(i + 1), q), a = d * (q * 2 - 1), e = abs(q * 2 - 1); return [a * W(t), t, 0.0062 - 0.0048 * sstep(0.8, 1, e) + (d === (i & 1 ? 1 : -1) ? 0.0022 : 0) * (1 - e)]; }), r, 150, i > n - 4 ? 1 : 0));
  out.push(lace(m, Array.from({ length: 7 }, (_, k): [number, number, number] => [(k / 6 * 2 - 1) * W(t0), t0 - 0.002, 0.0056 - 0.0046 * sstep(0.7, 1, abs(k / 3 - 1))]), r, 90, 1));
  const B = row(n - 1) - 0.001; // the bow: two drooping loops, two tails, one knot
  for (const d of [1, -1]) { out.push(lace(m, Array.from({ length: 15 }, (_, k): [number, number, number] => { const a = (k / 14) * 2 * PI, R = 0.5 - 0.5 * cos(a); return [d * (0.002 + 0.025 * R + 0.002 * sin(a)), B + 0.0085 * sin(a) - 0.007 * R, 0.0095 + 0.004 * sin(a * 0.5) - 0.003 * R]; }), r * 0.92, 300, 1)); out.push(lace(m, Array.from({ length: 8 }, (_, k): [number, number, number] => { const q = k / 7; return [d * (0.003 + 0.017 * q), B - 0.032 * q - 0.003 * sin(q * PI), 0.0096 - 0.002 * q]; }), r * 0.92, 130)); }
  out.push(lace(m, [-1, -0.4, 0.4, 1].map((a): [number, number, number] => [a * 0.0048, B, 0.0112]), r * 1.55, 60, 1)); return out;
};
const out = (x: number, z: number) => abs(x) - cx(z);
/** Common panels. */
const toecap = (z0: number, bow = 9): Fn => (x, _y, z) => z - z0 - bow * out(x, z) ** 2;
const mudguard = (h: number, z0: number): Fn => (x, y, z) => min(z - z0, h + 0.018 * sstep(0.12, 0.17, z) - y - 3 * out(x, z) ** 2 * 0);
const counter = (z0: number, h: number, slope = 0.55): Fn => (_x, y, z) => min(z0 - z + (y - 0.05) * slope, h - y);
const stay = (m: Made, w: number, below = 0.012): Fn => (x, y, z) => (z < -0.025 ? -1 : min(w - m.throat(x, y, z), T(y, z) - m.s.throat!.t0 + below));
const loops = (m: Made, n: number, mat: number): MeshPiece[] => { const th = m.s.throat!, t1 = T(m.s.top + m.s.tilt * 0.055 - 0.006, 0.035); return [{ solid: () => mergeSolid(...Array.from({ length: n }, (_, i) => i).flatMap(i => [1, -1].flatMap(sd => [1, -1].map(d => { const t = lerp(th.t0 + 0.006, t1 - 0.004, i / (n - 1)), W = th.w + (th.open ?? 0.05) * max(0, t - th.t0), q = [0.001, 0.004, 0.0095, 0.013].map((u, k) => m.at(d * (W + u), t, [0.0056, 0.0072, 0.0062, 0.0026][k], sd)); return sweep(q.map(v => v.p), 0.0012, 0.0042, q.map(v => v.n), mat, 6); })))), tris: 90 * n, err: 0.0008, lod: [0.4, 0.1], minLod: 0, bones: bodyW }]; };
const cover = (m: Made): Sdf => (x, y, z) => max(min(m.f(abs(x), y, z), plan(abs(x), z) - 0.004), 0.014 - m.top(x, y, z));
interface Look { name: string; made: Made; parts: () => MeshPiece[]; tongue?: number; upperTris?: number }
const pieces = ({ made: m, parts, tongue = MAT.shoe, upperTris = 2400 }: Look): MeshPiece[] => [
  panel(m.host, { keep: [(x, y, z) => m.top(x, y, z) - (m.s.collar?.w ?? 0.01) + 0.004], mat: m.s.upper ?? MAT.shoe, th: 0.0036, inside: (_x, y) => (y > m.s.top - 0.03 ? 0.03 : 0.006), tris: upperTris, lod: [0.36, 0.12] }),
  edging(m.host, m.top, { w: m.s.collar?.w ?? 0.01, th: m.s.collar?.th ?? 0.0075, lift: 0.0026, mat: m.s.collar?.mat ?? MAT.shoe2, tris: 700, rows: 2, pitch: 0.009 }),
  ...(m.s.throat ? [panel(m.tongue, { mat: tongue, th: 0.0055, inside: () => 0.02, inner: tongue, tris: 420, lod: [0.4, 0.2] })] : []), ...parts(),
];
const model = (l: Look) => { shoe(l.name, () => pieces(l), { meta: { lift: l.made.s.lift ?? 0 } }); if (l.name === 'runner') part('shoe-crab', () => pieces(l), { ray: field }); }; // Clawd's own pair stays where his feet are
/** Simple soles: side wall with a rounded top edge, then the outsole under it. */
const wall = (f: Sdf, h: (z: number) => number, bulge0: number, split: number, mats: [number, number] = [MAT.sole, MAT.sole2], disp: (s: number, k: number) => number = () => 0, tris: [number, number] = [1500, 700]): MeshPiece[] => {
  // The wall always stands outside the upper it is glued to, wherever the last swells past the outline.
  const N = 90, raw = Array.from({ length: N }, (_, i) => { const q = LINE.at(i / N), Y = h(q.z); let o = 0.02; while (o > -0.006 && f(q.x + q.nx * o, Y, q.z + q.nz * o) > 0.0062) o -= 0.0005; return o; }), wide = raw.map((_, i) => { let s = 0, w = 0; for (let k = -5; k <= 5; k++) { const g = Math.exp(-k * k / 8); s += g * raw[(i + k + N) % N]; w += g; } return Math.max(s / w - bulge0 * 0.35, 0); });
  const more = (u: number) => { const t = (((u % 1) + 1) % 1) * N, i = Math.floor(t); return lerp(wide[i % N], wide[(i + 1) % N], t - i); }, bulge = bulge0;
  const lo = (z: number) => spring(z), y = (k: number) => (z: number) => lerp(lo(z) + split, h(z), k), r = (off: number, k: number): Ring => (u, _x, z) => [off + more(u) + disp(u * LINE.L, k), y(k)(z)];
  const edge = r(bulge * 0.92, 0), a: Ring = (u, _x, z) => [bulge * 0.92 + 0.0012 + more(u) + disp(u * LINE.L, 0) * 0.5, lo(z) + split], b: Ring = (u, _x, z) => [bulge * 0.86 + more(u), lo(z) + 0.0016], c: Ring = (u, _x, z) => [bulge * 0.86 - 0.002 + more(u), lo(z)];
  return [loft([r(-0.012, 1), r(bulge * 0.35 - 0.001, 1.0), r(bulge * 0.35 - 0.001, 1.0), r(bulge * 0.62, 0.97), r(bulge * 0.84, 0.86), r(bulge, 0.62), r(bulge, 0.32), edge], mats[0], { tris: tris[0], cap: false }), loft([r(bulge * 0.8, 0), a, a, b, c], mats[1], { tris: tris[1] })];
};
const S2 = MAT.shoe2, S1 = MAT.shoe;

{ // Runner: swept side flash, rubber heel clip, stitched mudguard, wedge midsole.
  const H = (z: number) => lerp(0.043, 0.029, sstep(-0.05, 0.08, z)) + spring(z), m = build({ puff: 0.004, top: 0.112, tilt: 0.42, floor: H, throat: { w: 0.013, t0: 0.024 }, collar: { w: 0.013, th: 0.0095 } });
  model({ name: 'runner', made: m, tongue: S2, parts: () => [lay(m, stay(m, 0.0125), S1, { up: 0.0026 }), lay(m, mudguard(0.05, 0.118), S2), lay(m, counter(-0.048, 0.1), S2, { up: 0.003 }), lay(m, (x, y, z) => min(0.0022 + 0.0055 * sstep(0.075, -0.02, z) - abs(y - 0.06 - 6.5 * max(0, 0.02 - z) ** 2 - 0.28 * max(0, z - 0.02) + 0.012 * sstep(0.03, -0.05, z)), abs(out(x, z)) - 0.02, z + 0.052, 0.074 - z), S2, { up: 0.0032, tris: 520, fine: true }), ...loops(m, 5, S2), ...laces(m, 5), ...wall(m.f, H, 0.011, 0.01, undefined, (s, k) => -0.0022 * sstep(0.35, 0.5, k) * sstep(0.68, 0.52, k) * (sin(s * 40) > -0.6 ? 1 : 0))] }); }
{ // Boot: thin knit upper that climbs the ankle a little, moulded heel cup, one long side flash, a stiff plate and short turf studs.
  const H = (z: number) => 0.0165 + spring(z) * 0.9, m = build({ puff: 0.0004, top: 0.104, tilt: 0.36, floor: H, throat: { w: 0.0095, t0: 0.022, open: 0.035 }, collar: { w: 0.012, th: 0.0055, mat: S1 } });
  const flash: Fn = (x, y, z) => min(0.0035 + 0.007 * sstep(-0.04, 0.05, z) - abs(y - 0.047 - 0.34 * max(0, 0.05 - z) - 2.2 * max(0, 0.0 - z) ** 2), abs(out(x, z)) - 0.02, z + 0.05, 0.088 - z);
  model({ name: 'boot', made: m, tongue: S1, upperTris: 1350, parts: () => [lay(m, stay(m, 0.0085), S1, { up: 0.0016, th: 0.0022, tris: 460 }), lay(m, counter(-0.055, 0.078, 0.5), S2, { up: 0.0016, th: 0.0022, tris: 460 }), lay(m, flash, S2, { up: 0.0012, th: 0.002, tris: 420, fine: true }), lay(m, (x, y, z) => min(z - 0.128 - 7 * out(x, z) ** 2, 0.05 - y), S1, { up: 0.0012, th: 0.002, tris: 260 }), ...laces(m, 4, 0.0025), ...wall(m.f, H, 0.0034, 0.0075, [S2, MAT.sole2], (s, k) => lug(30, -0.0042)(s, k), [560, 620])] }); }
{ // Futsal: low, slim, gum sole that climbs the toe, T-shaped suede toe.
  const H = (z: number) => 0.022 + spring(z) + 0.006 * sstep(0.12, 0.17, z), m = build({ puff: 0.0015, top: 0.1, tilt: 0.42, floor: H, throat: { w: 0.0115, t0: 0.016 }, collar: { w: 0.01, th: 0.007 } });
  model({ name: 'futsal', made: m, tongue: S1, parts: () => [lay(m, (x, y, z) => { const u = abs(out(x, z)); return min(0.066 - y, max(z - 0.112 - 9 * u * u, min(0.013 - u, z - 0.085), min(0.043 + 0.1 * (z - 0.07) - y, z - 0.055))); }, S2, { tris: 800 }), lay(m, stay(m, 0.0105), S1, { up: 0.0024 }), lay(m, counter(-0.058, 0.092, 0.3), S2), ...[0, 1, 2].map(i => lay(m, (x, y, z) => min(0.0032 - abs((z - 0.012 - i * 0.0155) * 0.9 + (y - 0.06) * 0.5), abs(out(x, z)) - 0.022, 0.082 - y), S2, { tris: 170, fine: true })), ...laces(m, 5, 0.0031), ...wall(m.f, H, 0.0062, 0.006, [MAT.sole, MAT.sole])] }); }
{ // High top: canvas and rubber, toe bumper, ankle patch, contrast foxing line.
  const H = (z: number) => 0.034 + spring(z) * 0.7, m = build({ puff: 0.004, top: 0.188, tilt: 0.16, ankle: 0.0465, floor: H, throat: { w: 0.013, t0: 0.022, open: 0.03 }, collar: { w: 0.018, th: 0.011 } });
  model({ name: 'hitop', made: m, tongue: S1, upperTris: 3000, parts: () => [lay(m, toecap(0.128), MAT.sole, { up: 0.0026 }), lay(m, stay(m, 0.013), S2, { up: 0.0026, tris: 900 }), lay(m, counter(-0.045, 0.13, 0.12), S2), lay(m, (x, y, z) => 0.0085 - abs(y - 0.156 + 0.2 * z) + (z > 0.03 ? -1 : 0) + 0 * x, S2, { up: 0.0046, th: 0.0056 }), { solid: () => mergeSolid(...[1, -1].map(sd => disc(m.f, [0.19, 0.112, -0.022], 0.0155, 0.0038, S2, sd))), tris: 240, lod: [0.5, 0.2], bones: bodyW }, ...laces(m, 7), ...wall(m.f, H, 0.0075, 0.007), loft([ring(0.0074, z => H(z) - 0.0125), ring(0.0092, z => H(z) - 0.0128), ring(0.0092, z => H(z) - 0.016), ring(0.0074, z => H(z) - 0.0163)], MAT.sole2, { tris: 420, cap: false, minLod: 1 })] }); }
{ // Chunky: stacked, waved midsole and layered panels over panels.
  const H = (z: number) => lerp(0.062, 0.044, sstep(-0.05, 0.09, z)) + spring(z) * 0.8, m = build({ puff: 0.009, toe: 0.004, top: 0.124, tilt: 0.4, ankle: 0.047, floor: H, throat: { w: 0.014, t0: 0.03 }, collar: { w: 0.018, th: 0.014 }, lift: 0.012 });
  const wave = (s: number, k: number) => 0.0042 * sin(k * PI * 2.6 + 1.5 * sin(s * 26));
  model({ name: 'chunky', made: m, tongue: S1, parts: () => [lay(m, mudguard(0.074, 0.098), S2, { up: 0.003, th: 0.0045 }), lay(m, (x, y, z) => min(0.071 - y - 0.12 * (z - 0.02), 0.115 - z, z + 0.06 + 0 * x), S1, { up: 0.0036, th: 0.0045 }), lay(m, counter(-0.03, 0.108, 0.7), S2, { up: 0.0052, th: 0.006 }), lay(m, stay(m, 0.0145), S1, { up: 0.004, th: 0.005 }), ...[0, 1].map(i => lay(m, (x, y, z) => min(0.0052 - abs((z - 0.012 - i * 0.021) * 0.8 + (y - 0.075) * 0.62), abs(out(x, z)) - 0.026, 0.1 - y), S2, { up: 0.0058, th: 0.0048, tris: 260, fine: true })), ...loops(m, 5, S2), ...laces(m, 5, 0.0042), ...wall(m.f, H, 0.0165, 0.013, undefined, wave, [2600, 900])] }); }
{ // Slip-on: plain vamp, elastic gores, thick foxing.
  const H = (z: number) => 0.028 + spring(z) * 0.6, m = build({ puff: 0.0022, top: 0.092, tilt: 0.46, floor: H, collar: { w: 0.012, th: 0.0085 } });
  model({ name: 'slipon', made: m, parts: () => [lay(m, (x, y, z) => min(0.0075 + (y - 0.05) * 0.24 - abs(z - 0.03 - (y - 0.06) * 0.3), abs(out(x, z)) - 0.014, y - 0.048), S2, { up: 0.0008 }), lay(m, (x, y, z) => min(z - 0.052 - (y - 0.06) * 0.2 - 4 * out(x, z) ** 2, 1), S1, { up: 0.002, tris: 900 }), lay(m, counter(-0.075, 0.09, 0), S2, { tris: 200 }), ...wall(m.f, H, 0.0062, 0.0055), loft([ring(0.0061, z => H(z) - 0.0075), ring(0.0076, z => H(z) - 0.0078), ring(0.0076, z => H(z) - 0.0105), ring(0.0061, z => H(z) - 0.0108)], MAT.sole2, { tris: 420, cap: false, minLod: 1 })] }); }
/** Lugs: blocks cut into the tread edge. */
const lug = (n: number, d: number) => (s: number, k: number) => (k > 0.3 ? 0 : d * sstep(-0.15, 0.15, sin((s / LINE.L) * 2 * PI * n)));
{ // Work boot: moc toe, padded collar, welt, lugged sole with a heel.
  const H = (z: number) => lerp(0.043, 0.034, sstep(-0.03, 0.0, z)) + spring(z) * 0.8, m = build({ puff: 0.0065, toe: 0.006, top: 0.205, tilt: 0.12, ankle: 0.048, floor: H, throat: { w: 0.0135, t0: 0.034, open: 0.02 }, collar: { w: 0.03, th: 0.014 }, shape: (x, y, z) => 0.0022 * sstep(0.02, -0.02, z) * (sin(y * 120 + 8 * z) * sstep(0.09, 0.12, y) * sstep(0.18, 0.15, y)) + 0 * x });
  model({ name: 'workboot', made: m, tongue: S1, upperTris: 3200, parts: () => [lay(m, (x, y, z) => { const e = hypot(out(x, z) * 1.05, (z - 0.07) * 0.62) - 0.032; return min(e, z - 0.05, 0.1 - y); }, S1, { up: 0.003, th: 0.004, tris: 1000 }), lay(m, stay(m, 0.017, 0.006), S1, { up: 0.0034, th: 0.004, tris: 900 }), lay(m, counter(-0.035, 0.125, 0.25), S1, { up: 0.003, th: 0.004 }), ...laces(m, 7, 0.0036),
    { solid: () => mergeSolid(...[1, -1].map(sd => sweep(curve([[0.118, 0.19, -0.07], [0.118, 0.222, -0.083], [0.108, 0.222, -0.083], [0.108, 0.19, -0.07]].map(([x, y, z]) => [sd * (x + 0), y, z]) as P3[], 4) as P3[], 0.0018, 0.0045, null, S2, 6))), tris: 160, minLod: 0, bones: bodyW },
    loft([ring(-0.01, H), ring(0.0095, z => H(z) + 0.0012), ring(0.0118, H), ring(0.0118, z => H(z) - 0.004), ring(0.009, z => H(z) - 0.0052)], S2, { tris: 620, cap: false }), ...wall(m.f, z => H(z) - 0.0045, 0.0105, 0.013, [MAT.sole, MAT.sole], (s, k) => lug(26, -0.0048)(s, k), [1300, 900])] }); }
{ // Moon boot-shoe: pods under a floating midsole, one piece knit upper with a cage.
  const H = (z: number) => lerp(0.066, 0.054, sstep(-0.05, 0.09, z)) + spring(z) * 0.8, m = build({ puff: 0.0055, toe: 0.003, top: 0.15, tilt: 0.3, ankle: 0.0455, floor: H, throat: { w: 0.013, t0: 0.034, open: 0.03 }, collar: { w: 0.024, th: 0.0085, mat: S1 }, lift: 0.02 });
  const pod = (s: number, k: number) => -0.013 * sstep(0.1, 0.24, k) * sstep(0.72, 0.58, k) * sstep(-0.25, 0.25, sin((s / LINE.L) * 2 * PI * 13)) + 0.003 * sin(k * PI);
  model({ name: 'moon', made: m, tongue: S1, parts: () => [...[-0.045, -0.012, 0.021, 0.054].map(z0 => lay(m, (x, y, z) => min(0.0052 - 0.02 * (y - 0.06) - abs(z - z0 + (y - 0.06) * 0.62), abs(out(x, z)) - 0.017, 0.115 - y), S2, { up: 0.0044, th: 0.0056, tris: 260, fine: true })), lay(m, (x, y, z) => 0.071 + 0.004 * sin(z * 40) + 0.03 * sstep(0.1, 0.17, z) - y + 0 * x, S2, { up: 0.0036, th: 0.005, tris: 1000 }), ...laces(m, 4, 0.0038), ...wall(m.f, H, 0.013, 0.01, undefined, pod, [2800, 700])] }); }
/** Badge sitting on the side of the upper. */
function disc(f: Sdf, c: P3, r: number, h: number, mat: number, sd: number): Solid {
  const e = 0.003; let p = c; for (let i = 0; i < 20; i++) { const d = f(...p); p = [p[0] - d, p[1], p[2]]; } const g = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)], l = hypot(...g), n = g.map(v => v / l), t = [0, 0, 0], k = n[1]; t[0] = -k * n[0]; t[1] = 1 - k * n[1]; t[2] = -k * n[2]; const tl = hypot(...t); t.forEach((v, i) => (t[i] = v / tl)); const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  const s = grid(20, 5, (u, v) => { const a = u * 2 * PI, [q, o] = [[1, -0.6], [1, 0.5], [0.9, 0.95], [0.7, 1], [0.62, 0.6], [0.001, 0.62]][Math.round(v * 5)]; return [0, 1, 2].map(i => p[i] + (b[i] * cos(a) + t[i] * sin(a)) * r * q + n[i] * h * o) as unknown as P3; }, true, mat), N = normals(s.p, s.idx); let w = 0; for (let i = 0; i < N.length; i += 3) w += N[i] * n[0] + N[i + 1] * n[1] + N[i + 2] * n[2]; const q = w < 0 ? flip(s) : s; return plain(sd > 0 ? q : mirrorSheet(q));
}
{ // Gumboots: a wide straight shaft, one soft break at the ankle, ribbed toe guard and a fat sole.
  const H = (z: number) => 0.03 + spring(z) * 0.8, shaft: Sdf = (x, y, z) => { const X = abs(x); let d = last({ puff: 0.01, toe: 0.006, top: 0.1, tilt: 0 })(X, y, z); d = smin(d, max(cone(X, y, z, [0.111, 0.4, -0.02], [0.114, 0.1, -0.026], 0.077, 0.0575), y - 0.42), 0.035); return d - 0.0042 * sstep(0.05, 0, abs(y - 0.135)) * sin(y * 130 + z * 28 + 1); };
  const top: Fn = (_x, y, z) => 0.352 + 0.13 * (z + 0.02) - y; let made: Sheet | null = null; const host = { sheet: () => made ??= [top, (_x: number, y: number, z: number) => y - H(z) + 0.01].reduce((m, g) => cut(m, (x, y, z) => -g(x, y, z)), smooth(skin(shaft, [-0.23, -0.004, -0.14], [0.23, 0.4, 0.225], 0.0085), 1)), bones: bodyW }, m = { host } as unknown as Made;
  shoe('gumboot', () => [panel(host, { keep: [(x, y, z) => top(x, y, z) - 0.012], mat: S1, th: 0.004, inside: (_x, y) => (y > 0.25 ? 0.08 : 0.004), tris: 3000 }), edging(host, top, { w: 0.016, th: 0.0085, lift: 0.0028, mat: S2, inner: MAT.inner, tris: 800, rows: 2 }), lay(m, (x, y, z) => min(z - 0.1 - 5 * out(x, z) ** 2, 0.062 + 0.1 * (z - 0.1) - y), S2, { up: 0.0026, th: 0.004 }), lay(m, counter(-0.05, 0.12, 0.1), S1, { up: 0.003, th: 0.004 }), lay(m, (_x, y, z) => min(0.0055 - abs(y - 0.318 - 0.13 * (z + 0.02)), 1), S2, { up: 0.0018 }),
    ...wall(shaft, H, 0.0125, 0.012, [MAT.sole, MAT.sole2], (s, k) => lug(24, -0.005)(s, k))], { meta: { lift: 0.004 } }); }
{ // Jandals: a slab of layered foam under a real foot, and a fat Y strap.
  const lo = (z: number) => -0.021 + spring(z) * 0.35, up = (z: number) => 0.0045 + spring(z) * 0.35, r = (off: number, k: number): Ring => (_u, _x, z) => [off, lerp(lo(z), up(z), k)], P = (pts: P3[], w: number[], h: number): MeshPiece => ({ solid: () => mergeSolid(...[1, -1].map(sd => sweep((curve(pts, 7)).map(([x, y, z]): P3 => [sd * x, y, z]), t => lerp(w[0], w[1], sstep(0, 0.35, t)) * (1 - 0.25 * sstep(0.7, 1, t)), h, (curve(pts, 7)).map(([x, , z]): P3 => [sd * (x - 0.122) * 7, 0.6, (z - 0.02) * 2]), S1, 8))), tris: 640, lod: [0.4, 0.2], bones: bodyW }), e = r(0.0078, 0.52), g = r(0.0066, 0.3);
  shoe('jandal', () => [loft([r(-0.02, 1.0), r(0.004, 1), r(0.004, 1), r(0.0072, 0.92), e], S2, { tris: 1000, cap: 'up' }), loft([e, r(0.0082, 0.5), r(0.0082, 0.32), g], MAT.sole2, { tris: 500, cap: false }), loft([g, r(0.0076, 0.28), r(0.007, 0.03), r(0.004, 0)], S2, { tris: 600 }),
    P([[0.1125, 0.0, 0.13], [0.1135, 0.034, 0.122], [0.117, 0.058, 0.1], [0.101, 0.069, 0.066], [0.0795, 0.04, 0.03], [0.0795, 0.002, 0.012]], [0.0048, 0.0095], 0.0044), P([[0.1125, 0.0, 0.13], [0.1135, 0.034, 0.122], [0.118, 0.058, 0.1], [0.146, 0.0605, 0.07], [0.167, 0.032, 0.03], [0.1625, 0.002, 0.01]], [0.0048, 0.0095], 0.0044)], { meta: { lift: 0.021 } }); }
// Oxfords (Dave's): close, polished, stitched cap, stacked heel.
const OH = (z: number) => lerp(0.024, 0.014, sstep(-0.015, -0.005, z)) + spring(z) * 0.8, OX = build({ puff: 0.0002, top: 0.09, tilt: 0.36, floor: OH, throat: { w: 0.007, t0: 0.036, open: 0.02 }, collar: { w: 0.006, th: 0.0045, mat: S1 } });
export const oxfordParts = () => pieces({ name: 'oxford', made: OX, tongue: S1, parts: () => [lay(OX, toecap(0.112), S1, { up: 0.0014, th: 0.002 }), lay(OX, stay(OX, 0.017, 0.012), S1, { up: 0.0014, th: 0.002 }), lay(OX, counter(-0.05, 0.085, 0.3), S1, { up: 0.0014, th: 0.002 }), ...laces(OX, 4, 0.0021), ...wall(OX.f, OH, 0.0058, 0.005, [MAT.sole, MAT.sole])] });
export const oxfordCover = cover(OX);
