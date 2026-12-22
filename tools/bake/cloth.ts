// Garment toolkit. A garment is an outer surface f (offset and draped off the body), hollowed near its openings,
// with collars, cuffs and hems built in "surface coordinates" (distance from f, distance from the opening) so trims hug the cloth.
import { type P3, type Sdf, abs, clamp, cone, curve, ellipsoid, exp, hypot, lerp, max, min, noise, sin, smax, smin, sstep, tube, tubeD, PI } from './sdf.ts';
import { arm, leg, neck, torso } from './body.ts';
import type { Piece } from './mesh.ts';
import { bodyW, legBlend } from './weights.ts';
import { MAT } from '../../client/chars/rig.ts';
import { box3 } from './parts.ts';

export const R2 = Math.SQRT1_2;
/** Arm coordinates: a = metres down the arm from the shoulder, u = across (down-inwards positive), w = forward. */
export const armA = (x: number, y: number) => ((abs(x) - 0.178) - (y - 1.372)) * R2;
export const armU = (x: number, y: number) => -((abs(x) - 0.178) + (y - 1.372)) * R2;
/** Piecewise-smooth profile lookup: [y, value, y, value ...] ascending in y. */
export const prof = (k: readonly number[], v: number) => { if (v <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (v <= k[i]) { const t = (v - k[i - 2]) / (k[i] - k[i - 2]); return lerp(k[i - 1], k[i + 1], t * t * (3 - 2 * t)); } return k[k.length - 1]; };
/** One pressed crease: ridge with a valley either side. */
export interface Crease { t: ReturnType<typeof tube>; w: number; h: number }
export const crease = (pts: P3[], w: number, h: number): Crease => ({ t: tube(curve(pts, 8), pts.map((_, i) => (i === 0 || i === pts.length - 1 ? 0 : 0.0001))), w, h });
export const creases = (list: Crease[]) => (x: number, y: number, z: number) => { let o = 0; for (const c of list) { const d = tubeD(x, y, z, c.t, c.w * 3); if (d < c.w * 3) { const u = d / c.w; o += c.h * exp(-u * u) * (1 - 0.55 * u * u); } } return o; };
/** Rings of cloth bunching along a limb. */
export const bunch = (a: number, ang: number, at: number, spread: number, pitch: number, h: number, seed: number) => { const g = (a - at) / spread; if (abs(g) > 2.4) return 0; const wob = 0.5 * sin(ang * 1.0 + seed) + 0.28 * sin(ang * 2 + seed * 2.3); return h * exp(-g * g) * (abs(sin(((a - at) / pitch + wob) * PI)) ** 0.8 - 0.55); };

export interface TopSpec {
  off: number;                        // gap over the shoulders and chest
  rx: readonly number[]; rz: readonly number[]; // half width / half depth of the body tube by height
  hem: number; hemDip?: number;       // hem height, extra drop at the back
  neckR?: number; neckY?: number; nape?: number; vee?: number;
  sleeve?: { end: number; r: readonly number[]; bunch?: [number, number, number, number][] }; // radius by distance down the arm
  armhole?: number;                   // sleeveless: how far off the arm the cloth stops
  fold?: number; thick?: number; creases?: Crease[]; disp?: (x: number, y: number, z: number) => number;
}
export interface Top { f: Sdf; sleeve: Sdf | null; neckCut: Sdf; hemCut: Sdf; armCut: Sdf | null; shell: Sdf; sleeveShell: Sdf | null; cover: Sdf; s: TopSpec }
const zc = -0.008;
export function makeTop(s: TopSpec): Top {
  const th = max(s.thick ?? 0, 0.0085), fold = s.fold ?? 1, cr = s.creases ? creases(s.creases) : () => 0;
  const nR = s.neckR ?? 0.077, nY = s.neckY ?? 1.42;
  const sleeve0: Sdf | null = s.sleeve ? (x, y, z) => {
    const q = s.sleeve!, a = armA(x, y), u = armU(x, y), w = z + 0.02 - 0.02 * sstep(0.3, 0.5, a), R = prof(q.r, a) - 0.03 * sstep(0.05, -0.03, a), ang = Math.atan2(w, u);
    let d = max(hypot(u - 0.006 * sstep(0, 0.2, a), w) - R, -0.05 - a); d = smin(d, arm(abs(x), y, z) - s.off, 0.02);
    for (const [at, spread, pitch, h] of q.bunch ?? []) d -= bunch(a, ang, at, spread, pitch, h, x > 0 ? 1 : 2.2);
    return min(d - fold * 0.0022 * noise(x * 14, y * 14, z * 12 + 7), arm(abs(x), y, z) - 0.005);
  } : null;
  const f: Sdf = (x, y, z) => {
    const X = abs(x), rx = prof(s.rx, y), rz = prof(s.rz, y), k = hypot(X / rx, (z - zc) / rz);
    let d = max((k - 1) * min(rx, rz) * (0.75 + 0.25 * min(1, k)), y - 1.36);
    // Over the hips it must clear whatever trousers are underneath.
    const hipGap = lerp(s.off, max(s.off, 0.025), sstep(1.06, 0.97, y)), under = min(torso(x, y, z), y < 1.0 ? leg(X, y, z) : 1); d = smin(d, under - hipGap, 0.05);
    if (y > 1.1 && X > 0.08) d = smin(d, sleeve0 ? max(sleeve0(x, y, z), seamE(x, y) - 0.12) : max(arm(X, y, z) - s.off, armA(x, y) - 0.05), 0.035);
    // Gentle hang: long vertical undulations that grow towards the hem, pulls from the armpit, and named creases.
    const low = sstep(1.28, s.hem, y), ang = Math.atan2(x, z - zc);
    d -= fold * low * 0.0058 * (sin(ang * 5 + 1.7 * noise(x * 6, y * 3, 3) + y * 7) * 0.6 + noise(x * 15, y * 4.5, z * 15) * 0.8);
    d -= fold * 0.0024 * noise(x * 11 + 4, y * 11, z * 11) + cr(x, y, z); if (s.disp) d -= s.disp(x, y, z);
    if (sleeve0) { const e = seamE(x, y) / 0.0035; if (abs(e) < 3) d += 0.0026 * exp(-e * e); }     // stitched-in shoulder seam
    return min(d, (y > 1.3 ? smin(torso(x, y, z), neck(x, y, z), 0.03) : torso(x, y, z)) - 0.0055);
  };
  const neckCut: Sdf = (x, y, z) => { const cy = nY + 0.045 + (s.nape ?? 0.35) * max(0, -z - 0.01); let c = y < cy ? ellipsoid(x, y, z, 0, cy, 0.0, nR * 1.06, 0.088, nR * 1.34) : hypot(x / 1.06, z / 1.34) - nR; if (s.vee) c = min(c, max(abs(x) - (y - (nY - s.vee)) * 0.52, -z, nY - s.vee - y) * 0.85);
    return s.nape === undefined ? min(c, (nY + 0.036 + hypot(1.5 * max(0, abs(x) - 0.045), 0.012) - y) * 0.8) : c; };   // crew necks stop at the base of the neck all the way round
  const hemCut: Sdf = (x, y, z) => s.hem - (s.hemDip ?? 0) * sstep(0.05, -0.09, z) + 0.004 * sin(x * 16 + z * 9) - y;
  const armCut = s.armhole !== undefined ? ((x, y, z) => min(arm(abs(x), y, z) - s.armhole!, max(0.176 - abs(x), 1.25 - y)) ) as Sdf : null;
  // Past the seam the sleeve is just its own tube; near it both pieces share one surface, so the join is flush.
  const sl: Sdf | null = sleeve0 && ((x, y, z) => { const t = sstep(0.05, 0.1, seamE(x, y)); return t >= 1 ? sleeve0(x, y, z) : lerp(f(x, y, z), sleeve0(x, y, z), t); });
  const hollow = (d: number, open: number, depth: number) => max(d, -max(d + th, open - depth)); // only carve where the inside can be seen
  const shell: Sdf = (x, y, z) => {
    const d = f(x, y, z), n = neckCut(x, y, z), h = hemCut(x, y, z), a = armCut ? -armCut(x, y, z) : -1; let o = hollow(d, -h, 0.035); o = max(o, -max(d + th, n - 0.014));
    if (armCut) o = max(o, -max(d + th, -a - 0.02));
    return smax(smax(smax(o, h, 0.003), -n, 0.003), sl ? seamE(x, y) - 0.001 : a, 0.003);
  };
  const sleeveShell: Sdf | null = sl && ((x, y, z) => { const d = sl!(x, y, z), a = armA(x, y), e = a - s.sleeve!.end; return smax(smax(hollow(d, -e, 0.035), -0.001 - seamE(x, y), 0.002), e, 0.003); });
  const cover: Sdf = (x, y, z) => {
    let c = max(f(x, y, z), hemCut(x, y, z) + 0.022, sl ? seamE(x, y) - 0.01 : -1); c = max(c, 0.012 - neckCutDist(neckCut, x, y, z)); if (armCut) c = max(c, 0.012 - armCut(x, y, z));
    if (sl) c = min(c, max(sl(x, y, z), armA(x, y) - s.sleeve!.end + 0.022, 0.02 - armA(x, y), armU(x, y) - 0.12));
    return c;
  };
  return { f, sleeve: sl, neckCut, hemCut, armCut, shell, sleeveShell, cover, s };
}
/** Signed distance across the armhole seam, positive down the sleeve. */
export const seamE = (x: number, y: number) => { const u = armU(x, y); return armA(x, y) - 0.018 - 0.5 * max(0, u - 0.005) - 4 * max(0, u - 0.088); };
const neckCutDist = (n: Sdf, x: number, y: number, z: number) => (y > 1.2 ? n(x, y, z) : 1);
/** Rounded band in surface coordinates: e = signed distance from an edge, d = distance from the cloth. */
export const bandS = (e: number, d: number, hw: number, ht: number, r = 0.0028) => { const a = abs(e) - hw + r, b = abs(d) - ht + r; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r; };
const T3: P3 = [-0.3, 0.6, -0.26];
export const topPieces = (t: Top, o: { tris?: number; sleeveTris?: number; collar?: number | false; collarMat?: number; hemBand?: number; cuff?: number; ribMat?: number; mat?: number; sleeveMat?: number; bindArm?: boolean; collarH?: number } = {}): Piece[] => {
  const s = t.s, rib = o.ribMat ?? MAT.topRib, out: Piece[] = [], th = max(s.thick ?? 0, 0.0085), inner = (f: Sdf, m: number) => (x: number, y: number, z: number) => (f(x, y, z) < -th * 0.7 ? MAT.inner : m);
  const y0 = s.hem - (s.hemDip ?? 0) - 0.02;
  out.push({ sdf: t.shell, ...box3(0.36, y0, 1.52, -0.24, 0.24), lo: [-0.36, y0, T3[2]], cell: 0.0038, tris: o.tris ?? 5600, mat: inner(t.f, o.mat ?? MAT.top), bones: topW(s.hem), ao: 0.9, slack: 1.5, detail: (_x, y) => (y > 1.3 ? 1.4 : 1) });
  if (t.sleeveShell) out.push({ sdf: t.sleeveShell, ...box3(0.72, 0.84, 1.52, -0.18, 0.18), cell: 0.0038, tris: o.sleeveTris ?? (s.sleeve!.end > 0.3 ? 4200 : 1900), mat: inner(t.sleeve!, o.sleeveMat ?? MAT.sleeve), bones: sleeveSeamW(s.hem), ao: 0.9, slack: 1.5, occ: t.shell });
  if (o.collar !== false) { const h = o.collar ?? 0.0095; out.push({ sdf: (x, y, z) => (y < 1.2 ? 1 : max(bandS(t.neckCut(x, y, z) + h * 0.3, t.f(x, y, z) + 0.0012, h, 0.0046), y - (s.neckY ?? 1.42) - 0.125 + 0.45 * z)), ...box3(0.16, 1.2, 1.52, -0.16, 0.18), cell: 0.0026, tris: 1100, lod: [0.35, 0.14], mat: o.collarMat ?? rib, bones: bodyW, ao: 0.6 }); }
  if (o.hemBand) out.push({ sdf: (x, y, z) => bandS(t.hemCut(x, y, z) + o.hemBand! * 0.75, t.f(x, y, z) + 0.001, o.hemBand!, 0.0052, 0.004), ...box3(0.3, y0 - 0.03, s.hem + 0.11, -0.24, 0.24), cell: 0.0036, tris: 1300, lod: [0.4, 0.14], mat: rib, bones: topW(s.hem), ao: 0.7 });
  if (o.cuff && t.sleeve) out.push({ sdf: (x, y, z) => max(bandS(armA(x, y) - s.sleeve!.end + o.cuff! * 0.6, t.sleeve!(x, y, z) + 0.001, o.cuff!, 0.005, 0.0035), 0.06 - seamE(x, y)), ...box3(0.72, 0.84, 1.45, -0.16, 0.16), cell: 0.003, tris: 1100, lod: [0.4, 0.16], mat: rib, bones: sleeveW, ao: 0.7 });
  if (o.bindArm && t.armCut) out.push({ sdf: (x, y, z) => (y < 1.1 ? 1 : bandS(t.armCut!(x, y, z) - 0.002, t.f(x, y, z) + 0.001, 0.0062, 0.004)), ...box3(0.3, 1.12, 1.5, -0.2, 0.2), cell: 0.0028, tris: 1000, lod: [0.35, 0.14], mat: rib, bones: bodyW, ao: 0.6 });
  return out;
};
/** Shirts hang from the ribs: below the waist they follow the pelvis and a springy hem bone, and the thighs right at the hem. */
export const topW = (hem: number) => (x: number, y: number, z: number) => {
  const w = bodyW(x, max(y, 1.02), z), low = sstep(1.12, hem, y) * sstep(1.04, 0.94, hem);
  if (low <= 0) return w;
  // Near the hem the cloth rides on whatever the shorts beneath do, or a lifted thigh comes straight through it.
  const legs = legBlend(x, y, z) * 0.9 * sstep(1.0, 0.93, y), h = low * 0.5 * (1 - legs), k = 1 - legs - h;
  const r = w.map(([b, v]) => [b, v * k] as [number, number]); r.push([HEM, h]);
  if (legs > 0) { const l = sstep(-0.045, 0.045, x); r.push([THL, legs * l], [THR, legs * (1 - l)]); } return r;
};
/** Right at the seam the sleeve must move exactly as the shirt does. */
export const sleeveSeamW = (hem: number) => (x: number, y: number, z: number) => { const t = sstep(0, 0.07, seamE(x, y)), a = topW(hem)(x, y, z), b = sleeveW(x, y, z); return t >= 1 ? b : [...a.map(([i, w]) => [i, w * (1 - t)] as [number, number]), ...b.map(([i, w]) => [i, w * t] as [number, number])]; };
import { B } from '../../client/chars/rig.ts';
const HEM = B.hem, THL = B.thighL, THR = B.thighR;
/** Sleeves never follow the torso once clear of the armpit, however loose they are. */
export const sleeveW = (x: number, y: number, z: number) => { const a = armA(x, y), u = clamp(armU(x, y), -0.03, 0.022), X = 0.178 + (a - u) * R2, Y = 1.372 - (a + u) * R2; return bodyW(x < 0 ? -X : X, Y, clamp(z, -0.055, 0.03)); };

/* ------------------------------------------------ legs */
export interface LegSpec { off: number; r: readonly number[]; end: number; waist: number; fold?: number; thick?: number; bunch?: [number, number, number, number][]; disp?: Sdf; seat?: number; hugSeat?: boolean }
export interface Bottom { f: Sdf; shell: Sdf; cover: Sdf; s: LegSpec }
const legC = (y: number) => [lerp(0.114, 0.094, sstep(0.1, 0.9, y)), lerp(-0.02, 0.004, sstep(0.1, 0.5, y))];
export function makeBottom(s: LegSpec): Bottom {
  const th = max(s.thick ?? 0, 0.0085), fold = s.fold ?? 1;
  const f: Sdf = (x, y, z) => {
    const X = abs(x), [cx, cz] = legC(y), R = prof(s.r, y), ang = Math.atan2(X - cx, z - cz); let d = max(hypot(X - cx, z - cz) - R, y - 0.9); d = smin(d, max(leg(X, y, z), y - 0.93) - s.off, 0.012);
    for (const [at, spread, pitch, h] of s.bunch ?? []) d -= bunch(y, ang, at, spread, pitch, h, x > 0 ? 0.4 : 1.9);
    const seat = max(torso(x, y, z), 0.84 - y) - (s.seat ?? min(s.off, 0.012)); d = smin(d, seat, 0.05);
    // Whiskers from the crotch and a soft wobble.
    if (y > 0.72 && z > 0) d -= fold * 0.0035 * exp(-(((y - 0.86 - X * 0.35) / 0.05) ** 2)) * sin((y - X * 0.55) * 210);
    d -= fold * 0.0028 * noise(x * 12, y * 9 + 3, z * 12); if (s.disp) d -= s.disp(x, y, z);
    d = min(d, min(leg(X, y, z), torso(x, y, z)) - 0.0035);
    return y < 0.84 ? smax(d, 0.006 * sstep(0.835, 0.8, y) - X, 0.006) : d;   // two legs, not a skirt: an inseam gap below the crotch
  };
  const shell: Sdf = (x, y, z) => { const d = f(x, y, z), lo = s.end - y, hi = y - s.waist; return smax(smax(max(d, -max(d + th, min(-lo - 9, 9), lo > -0.035 ? -1 : 1), -max(d + th, hi > -0.03 ? -1 : 1)), lo, 0.003), hi, 0.003); };
  return { f, shell, cover: (x, y, z) => max(f(x, y, z), s.end + 0.024 - y, y - s.waist + 0.02), s };
}
export const bottomPieces = (b: Bottom, o: { tris?: number; mat?: number; hemBand?: number; hemMat?: number; band?: number; bandMat?: number } = {}): Piece[] => {
  const s = b.s, out: Piece[] = [], th = max(s.thick ?? 0, 0.0085);
  out.push({ sdf: b.shell, ...box3(0.32, s.end - 0.012, s.waist + 0.012, -0.24, 0.24), cell: 0.0038, tris: o.tris ?? 5000, mat: (x, y, z) => (b.f(x, y, z) < -th * 0.7 ? MAT.inner : o.mat ?? MAT.bottom), bones: bodyW, ao: 0.9, slack: 1.5 });
  const w = o.band ?? 0.018; out.push({ sdf: (x, y, z) => bandS(y - s.waist + w * 0.6, b.f(x, y, z) + 0.001, w, 0.0052, 0.004), ...box3(0.24, s.waist - 0.06, s.waist + 0.04, -0.22, 0.22), cell: 0.0036, tris: 900, lod: [0.35, 0.12], mat: o.bandMat ?? MAT.bottomRib, bones: bodyW, ao: 0.6 });
  if (o.hemBand) out.push({ sdf: (x, y, z) => bandS(y - s.end - o.hemBand! * 0.7, b.f(x, y, z) + 0.001, o.hemBand!, 0.0048, 0.0035), ...box3(0.3, s.end - 0.03, s.end + 0.08, -0.22, 0.22), cell: 0.0032, tris: 1100, lod: [0.4, 0.14], mat: o.hemMat ?? MAT.bottomRib, bones: bodyW, ao: 0.6 });
  return out;
};
export const bodySkin: Sdf = (x, y, z) => { const X = abs(x); let d = torso(x, y, z); if (y > 1.3) d = smin(d, neck(x, y, z), 0.03); if (X > 0.04 && y > 0.8) d = smin(d, arm(X, y, z), 0.055); if (y < 1.05) d = smin(d, leg(X, y, z), 0.03); return d; };
void smin;
