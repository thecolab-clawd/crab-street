// Tailoring on the real body: its measurements, its distance field, its weights, and the patterns for shirts, shorts and socks.
// Everything here is in the pose the reference body was modelled in (arms ~50 degrees down, legs a little apart). See README.md.
import { type P3, type Sdf, abs, clamp, hypot, lerp, max, min, pow, sin, cos, smin, smax, sstep } from './sdf.ts';
import { B, MAT } from '../../client/chars/rig.ts';
import { BODY_N, WEIGHTS } from './person.ts';
import { REF, REF_NOR, SKIN_TRIS } from './part_human.ts';
import { gridField } from './shell.ts';
import { drape, lazyField, type Drape, type Field } from './sim.ts';
import { cut, neighbours, press, puff, skin, smooth, subdivide, whole, type Fn, type Sheet } from './sheet.ts';

export type W = [number, number][];
const share = (v: number, ...n: string[]) => n.reduce((a, k) => a + (WEIGHTS[v].get(B[k]) ?? 0), 0), LR = (...n: string[]) => n.flatMap(k => [k + 'L', k + 'R']);
const ARM = LR('uarm', 'dlt', 'elb', 'farm', 'ftw', 'hand', 'idx1', 'idx2', 'fin1', 'fin2', 'thumb'), LOW = LR('farm', 'ftw', 'hand', 'idx1', 'idx2', 'fin1', 'fin2', 'thumb');
const isArm = (v: number) => share(v, ...ARM) > 0.5, isFore = (v: number) => share(v, ...LOW) > 0.55, isHead = (v: number) => share(v, 'head') > 0.6;
const shellOf = (use: (v: number) => boolean) => { const ix: number[] = []; for (let t = 0; t < SKIN_TRIS.length; t += 3) if (use(SKIN_TRIS[t]) && use(SKIN_TRIS[t + 1]) && use(SKIN_TRIS[t + 2])) ix.push(SKIN_TRIS[t], SKIN_TRIS[t + 1], SKIN_TRIS[t + 2]); return gridField(REF, ix, REF_NOR); };
const lazy = <T>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); }, sdf = (s: () => Sdf): Sdf => (x, y, z) => s()(x, y, z);
/** Signed distance to parts of the body: the lot, everything but the forearms and head, and the legs alone. */
export const flesh = sdf(lazy(() => shellOf(() => true))), bust = sdf(lazy(() => shellOf(v => !isFore(v) && !isHead(v)))), legsOnly = sdf(lazy(() => shellOf(v => REF[v * 3 + 1] < 1.12 && !isArm(v))));
export const field = lazy(() => lazyField(flesh)), bustField = lazy(() => lazyField(bust)), legField = lazy(() => lazyField(legsOnly));

/* ------------------------------------------------ measurements (metres, athletic male, 1.81 m) */
export const SHOULDER: P3 = [0.212, 1.4419, 0.0185], ARM_DIR: P3 = [0.6616, -0.7498, 0];
/** Arm coordinates: a = metres down the arm from the shoulder joint (elbow 0.266), u = across, down and inwards. */
export const armA = (x: number, y: number) => (abs(x) - SHOULDER[0]) * ARM_DIR[0] + (y - SHOULDER[1]) * ARM_DIR[1], armU = (x: number, y: number) => (abs(x) - SHOULDER[0]) * ARM_DIR[1] - (y - SHOULDER[1]) * ARM_DIR[0];
export const prof = (k: readonly number[], v: number) => { if (v <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (v <= k[i]) { const t = (v - k[i - 2]) / (k[i] - k[i - 2]); return lerp(k[i - 1], k[i + 1], t * t * (3 - 2 * t)); } return k[k.length - 1]; };
/** Middle of the trunk from front to back, by height. */
const TRUNK_Z = [0.85, 0.03, 0.95, 0.012, 1.05, 0.02, 1.15, 0.036, 1.3, 0.028, 1.4, 0.017, 1.5, 0.013];
/** Middle of a leg by height: across, and front to back. */
export const legC = (y: number): [number, number] => [prof([0.07, 0.206, 0.2, 0.196, 0.32, 0.18, 0.42, 0.166, 0.52, 0.151, 0.62, 0.128, 0.72, 0.115, 0.82, 0.108, 0.92, 0.1], y), prof([0.07, 0.012, 0.3, -0.004, 0.42, -0.008, 0.52, 0.012, 0.62, 0.033, 0.8, 0.036, 0.92, 0.018], y)];
export const CROTCH = 0.895;

/* ------------------------------------------------ weights: averaged from the skin nearby */
const cells = new Map<string, Map<number, number[]>>(), G = 0.03;
/** Smooth weights from the skin within r of a place, counting only the vertices of one region. */
export function borrow(x: number, y: number, z: number, r: number, region: 'arm' | 'trunk' | 'all'): W {
  let g = cells.get(region); if (!g) { g = new Map(); cells.set(region, g); for (let v = 0; v < BODY_N; v++) { if (region !== 'all' && isArm(v) !== (region === 'arm')) continue; const q = key(REF[v * 3], REF[v * 3 + 1], REF[v * 3 + 2]), l = g.get(q); if (l) l.push(v); else g.set(q, [v]); } }
  for (let R = r; R < 0.5; R *= 1.6) { const o = new Map<number, number>(); let sum = 0; const n = Math.ceil((R * 2) / G); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) for (const v of g.get(key(x + i * G, y + j * G, z + k * G)) ?? []) { const d = hypot(REF[v * 3] - x, REF[v * 3 + 1] - y, REF[v * 3 + 2] - z), w = Math.exp(-((d / R) ** 2)); if (w < 0.02) continue; sum += w; for (const [b, q] of WEIGHTS[v]) o.set(b, (o.get(b) ?? 0) + q * w); } if (sum > 0.3) return [...o].map(([b, w]) => [b, w / sum]); }
  return [[B.hips, 1]];
}
const key = (x: number, y: number, z: number) => Math.floor(x / G) + 64 + 128 * (Math.floor(y / G) + 8 + 128 * (Math.floor(z / G) + 64));
const blend = (a: W, b: W, t: number): W => [...a.map(([i, w]) => [i, w * (1 - t)] as [number, number]), ...b.map(([i, w]) => [i, w * t] as [number, number])];

/* ------------------------------------------------ shirts */
export interface ShirtCut {
  half: readonly number[]; deep: readonly number[];   // half width and half depth by height
  off: number;                                        // stand-off over the shoulders
  hem: number; dip?: number; curve?: number;          // hem height, drop at the back, lift at the sides
  neck: { w: number; f: number; b: number; vee?: number; stand?: boolean /* climbs the neck to f in front and b behind */ };
  sleeve?: { end: number; r: readonly number[]; sag?: readonly number[] }; // end past ELBOW is measured on down the forearm
  hole?: { a: number; low: number };                  // no sleeves: where the strap ends along the arm, and the bottom of the armhole
}
export interface Ease { along?: number; round?: number; sleeveAlong?: number; sleeveRound?: number; bend?: number; steps?: number; hold?: Fn; relief?: Fn; cell?: number }
export interface Garment { sheet: () => Sheet; bones: (x: number, y: number, z: number) => W; e: Record<'hem' | 'sleeve' | 'neck' | 'seam', Fn>; c: ShirtCut }
const NECK_Y = 1.537;
/** True distance to an ellipse, so a collar is as wide at the shoulder as at the throat. */
const oval = (x: number, y: number, a: number, b: number) => { const X = abs(x), Y = abs(y); let t = 0.7071, u = 0.7071; for (let i = 0; i < 4; i++) { const ex = ((a * a - b * b) * t ** 3) / a, ey = ((b * b - a * a) * u ** 3) / b, r = hypot(a * t - ex, b * u - ey), q = hypot(X - ex, Y - ey) || 1e-9; t = min(1, max(0, (((X - ex) * r) / q + ex) / a)); u = min(1, max(0, (((Y - ey) * r) / q + ey) / b)); const l = hypot(t, u) || 1; t /= l; u /= l; } return hypot(X - a * t, Y - b * u) * (hypot(X / a, Y / b) < 1 ? -1 : 1); };
/** Down the forearm: metres past the elbow, and metres off its middle line. */
const ELB: P3 = [0.388, 1.242, 0.018], FORE: P3 = [0.5024, -0.4807, 0.7192];
export const ELBOW = 0.266;
const foreA = (x: number, y: number, z: number) => (abs(x) - ELB[0]) * FORE[0] + (y - ELB[1]) * FORE[1] + (z - ELB[2]) * FORE[2];
/** Sideways round the sleeve, towards the front: 0 along the outside of the arm from shoulder to cuff. */
export const armSide = (x: number, y: number, z: number) => { const s = foreA(x, y, z), q = -(0.520 * (abs(x) - ELB[0]) - 0.496 * (y - ELB[1]) - 0.695 * (z - ELB[2])); return lerp(z - 0.014, q, sstep(-0.05, 0.03, s) * sstep(0.3, 0.34, abs(x))); };
const foreR = (x: number, y: number, z: number) => { const s = max(0, foreA(x, y, z)); return hypot(abs(x) - ELB[0] - FORE[0] * s, y - ELB[1] - FORE[1] * s, z - ELB[2] - FORE[2] * s); };
/**
 * Weights that change evenly over a sheet. Picked up from the skin point by point they jump from one vertex to the next, and a jump is a tear as soon as the arm moves.
 * So they are worked out once for the whole cloth, evened out along it, and read back by place.
 */
export function steady(sheet: () => Sheet, raw: (x: number, y: number, z: number) => W, rounds: number): (x: number, y: number, z: number) => W {
  const C = 0.012, key = (i: number, j: number, k: number) => i + 128 + 256 * (j + 32 + 256 * (k + 128)), F = Math.floor; let T: W[] | null = null, r = new Float64Array(0); const bins = new Map<number, number[]>();
  const make = () => {
    const s = sheet(), n = s.r.length / 3, N = Object.keys(B).length, nb = neighbours(s); let w = new Float32Array(n * N), q = new Float32Array(n * N); r = s.r;
    for (let i = 0; i < n; i++) { for (const [b, v] of raw(r[i * 3], r[i * 3 + 1], r[i * 3 + 2])) w[i * N + b] += v; const k = key(F(r[i * 3] / C), F(r[i * 3 + 1] / C), F(r[i * 3 + 2] / C)), l = bins.get(k); if (l) l.push(i); else bins.set(k, [i]); }
    const used = [...Array(N).keys()].filter(b => { for (let i = 0; i < n; i++) if (w[i * N + b] > 0) return true; return false; });
    for (let it = 0; it < rounds; it++) { for (let i = 0; i < n; i++) { const l = nb[i]; for (const b of used) { let v = 0; for (const j of l) v += w[j * N + b]; q[i * N + b] = 0.4 * w[i * N + b] + 0.6 * v / (l.length || 1); } } [w, q] = [q, w]; }
    T = Array.from({ length: n }, (_, i) => used.map(b => [b, w[i * N + b]] as [number, number]).filter(v => v[1] > 0.002));
  };
  return (x, y, z) => {
    if (!T) make(); const a = F(x / C), b = F(y / C), c = F(z / C), o = new Map<number, number>(); let sum = 0;
    for (let R = 1; R < 6 && !sum; R++) for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) for (const v of bins.get(key(a + i, b + j, c + k)) ?? []) { const d = (r[v * 3] - x) ** 2 + (r[v * 3 + 1] - y) ** 2 + (r[v * 3 + 2] - z) ** 2, w = 1 / (d + 1e-7); if (d > 0.000144 * R * R) continue; sum += w; for (const [q, u] of T![v]) o.set(q, (o.get(q) ?? 0) + u * w); }
    // Four bones a vertex. Taking the fifth's share off everyone means nobody drops out with a bump.
    const l = [...o].map(([q, u]) => [q, u / sum] as [number, number]).sort((u, v) => v[1] - u[1]), five = l[4]?.[1] ?? 0; return l.slice(0, 4).map(([q, u]) => [q, u - five]);
  };
}
/** Set-in sleeve: from the point of the shoulder, a shallow curve down to the armpit. Positive on the sleeve. */
export const armhole = (x: number, y: number) => (abs(x) - prof([1.29, 0.206, 1.35, 0.188, 1.42, 0.186, 1.49, 0.2], y)) * 0.9;
export function shirt(c: ShirtCut, s: Ease = {}): Garment {
  const S = c.sleeve, long = !!S && S.end > ELBOW, reachA = S ? S.end : -0.02, f: Sdf = (x, y, z) => {
    const X = abs(x), rx = prof(c.half, y), rz = prof(c.deep, y), zc = prof(TRUNK_Z, y), k = pow(pow(X / rx, 2.3) + pow(abs(z - zc) / rz, 2.3), 1 / 2.3); let d = max((k - 1) * min(rx, rz), y - 1.36);
    if (y > 1.02) d = smin(d, max(bust(x, y, z) - c.off, 1.08 - y, armA(x, y) - (S ? 0.12 : 0.06)), 0.05); else d = smin(d, max(legsOnly(x, y, z) - 0.024, 0.8 - y), 0.03);
    if (S && X > 0.08) { const a = armA(x, y), u = armU(x, y) - (S.sag ? prof(S.sag, a) : 0); let t = max(hypot(u, z - 0.012) - prof(S.r, a), -0.02 - a, long ? a - ELBOW : -1); if (long) t = smin(t, max(foreR(x, y, z) - prof(S.r, ELBOW + max(0, foreA(x, y, z))), -foreA(x, y, z) - 0.03), 0.03); d = smin(d, t, 0.045); }
    // Each blend above adds a little, and over a shoulder it all adds up to padding: there the cloth lies on the body, and falls free only below. A collar that stands keeps close to the neck.
    if (y > 1.2 && armA(x, y) < 0.24) { const a = armA(x, y), loose = lerp(sstep(1.42, 1.3, y), max(sstep(-0.03, 0.05, armU(x, y)), 0.45 * sstep(0.05, 0.2, a)), sstep(0, 0.06, a)); const cap = c.neck.stand ? loose * (1 - sstep(1.41, 1.46, y) * sstep(0.14, 0.1, X)) : max(loose, sstep(0.13, 0.08, X)); if (cap < 1) d = max(d, bust(x, y, z) - c.off - 0.06 * cap); }
    return d;
  };
  const along = (x: number, y: number, z: number) => { const a = armA(x, y); return long ? lerp(a, ELBOW + foreA(x, y, z), sstep(0.16, 0.24, a)) : a; };
  const e = {
    hem: ((x, y, z) => (abs(x) > 0.3 ? 0.05 : y - (c.hem - (c.dip ?? 0) * sstep(0.06, -0.06, z) + (c.curve ?? 0) * sstep(0.11, 0.2, abs(x))))) as Fn,
    sleeve: (S ? (x, y, z) => (long && armA(x, y) > 0.16 ? S.end - along(x, y, z) : max(S.end - along(x, y, z), armU(x, y) - 0.17)) : (x, y) => { const h = c.hole!, u = armU(x, y); return smax(h.a - armA(x, y) + 1.1 * max(0, u - 0.03), (h.low - y) * 0.9, 0.03); }) as Fn,
    neck: (c.neck.stand ? (x, y, z) => (abs(x) > 0.13 || y < 1.42 ? 0.05 : lerp(c.neck.b, c.neck.f, sstep(-0.05, 0.075, z)) - y) : (x, y, z) => { const q = sstep(-0.035, 0.05, z), H = NECK_Y - lerp(c.neck.b, c.neck.f, q), v = min(0, y - NECK_Y); let d = oval(x, v, c.neck.w, H); if (c.neck.vee && z > 0.03) d = smin(d, (abs(x) - (y - c.neck.vee) * 0.62) * 0.85, 0.006); d = min(d, NECK_Y + 0.03 - y); return y < 1.3 ? max(d, 0.03) : d; }) as Fn,
    seam: ((x, y) => armhole(x, y)) as Fn,
  };
  const armT = (x: number, y: number) => { if (!S) return 0; const u = armU(x, y); return sstep(-0.01, 0.075, armA(x, y) - 0.012 - 0.45 * max(0, u - 0.01) - 4 * max(0, u - 0.095)); }, dir = (x: number, t: number, a: number): P3 => { const sg = x < 0 ? -1 : 1; return [sg * sin(a) * t, -lerp(1, cos(a), t), 0]; };
  const trim: Fn = (x, y, z) => sstep(0.05, 0.012, min(e.hem(x, y, z), e.sleeve(x, y, z), e.neck(x, y, z)));
  let made: Sheet | null = null; const sheet = () => {
    if (made) return made; const reach = long ? 0.68 : SHOULDER[0] + (max(0.05, reachA) + 0.09) * ARM_DIR[0] + 0.08, fz = lazyField(f, 0.007).d;
    let m = skin(fz, [-reach, c.hem - 0.06 - (c.dip ?? 0), -0.24], [reach, 1.6, long ? 0.36 : 0.26], s.cell ?? 0.0125); for (const g of [e.hem, e.neck, e.sleeve]) m = cut(m, (x, y, z) => -g(x, y, z)); m = whole(m);
    const under = long ? field() : bustField(), legs = legField(), body: Field = { d: (x, y, z) => min(under.d(x, y, z), legs.d(x, y, z)), g: (x, y, z, o) => under.g(x, y, z, o) };
    m = drape(m, { body, gap: (_x, y, z) => { const a = along(_x, y, z); return a > 0.06 && y > (long ? 0.95 : 1.2) && abs(_x) > 0.2 ? (a > ELBOW ? 0.0055 : 0.009) : lerp(0.0055, 0.022, sstep(1.13, 1.06, y)); }, bend: s.bend ?? 0.1, steps: s.steps, firm: trim, pull: (x, y) => dir(x, armT(x, y), 0.6),
      ease: ((x, y, z) => { const t = armT(x, y), sg = x < 0 ? -1 : 1, D = long && foreA(x, y, z) > 0 ? FORE : ARM_DIR; return { t: t > 0.5 ? [sg * D[0], D[1], D[2]] : [0, 1, 0], along: lerp(lerp(s.along ?? 1.015, s.sleeveAlong ?? 1.02, t), 1, trim(x, y, z)), round: lerp(lerp(s.round ?? 1.015, s.sleeveRound ?? 1.01, t), 1, trim(x, y, z)) }; }) as Drape['ease'],
      pin: (x, y, z) => max(0.35 * sstep(0.03, 0, e.neck(x, y, z)), S ? 0 : 0.3 * sstep(0.02, 0, e.sleeve(x, y, z)), s.hold?.(x, y, z) ?? 0) });
    m = press(smooth(subdivide(press(smooth(m, 3, 0.5, 8), trim, 14)), 2, 0.5, 4), trim, 8); if (s.relief) m = puff(m, s.relief); return made = m;
  };
  // Over the shoulder a shirt goes exactly where the skin under it goes. Below the armpit the body of it hangs from the ribs and pelvis, whatever the arm does.
  // In front the hem lies on the lap: a lifted thigh carries it up, or the shorts would come through.
  // Between the thighs it has nothing to lie on and hangs, or a deep stance would show the inside of it.
  const LEG = new Set<number>([B.thighL, B.thighR, B.grnL, B.grnR]), sag = (w: W, x: number, k: number): W => { const f = k * lerp(0.62, 0, sstep(0.02, 0.1, abs(x))); let got = 0; const o = w.map(([b, v]) => { if (!LEG.has(b)) return [b, v] as [number, number]; got += v * f; return [b, v * (1 - f)] as [number, number]; }); return got ? [...o, [B.hips, got]] : o; };
  const raw = (x: number, y: number, z: number): W => { const t = armT(x, y), top = sstep(1.33, 1.415, y), lap = sstep(-0.04, 0.05, z) * sstep(1.09, 0.94, y), low = sstep(1.12, c.hem, y) * 0.3 * (1 - 0.85 * lap), X = min(abs(x), lerp(lerp(0.24, 0.17, sstep(0.95, 1.1, y)), 0.2, sstep(1.25, 1.36, y))) * Math.sign(x), at = (q: number) => borrow(q, max(y, 0.88) - 0.055 * lap, z, 0.04 + 0.03 * lap, 'trunk'), a: W = top < 1 && t < 1 ? blend(sag(blend(at(X), at(-X), 0.5 * lap * sstep(0.1, 0, abs(X))) /* one leg forward must not put a step in the middle of the hem */, x, lap), [[B.hem, 1]], low) : [], b: W = top > 0 || t > 0 ? borrow(x, y, z, 0.026, 'all') : []; return blend(a, b, max(t, top)); };
  return { sheet, bones: steady(sheet, raw, 24), e, c };
}

/* ------------------------------------------------ shorts and trousers */
export interface LegCut { off: number; r: readonly number[]; end: number; waist: number }
export interface Legwear { sheet: () => Sheet; bones: (x: number, y: number, z: number) => W; e: { waist: Fn; end: Fn }; c: LegCut }
export function legwear(c: LegCut, s: Ease = {}): Legwear {
  const f: Sdf = (x, y, z) => { const X = abs(x), [cx, cz] = legC(y), skinD = legsOnly(x, y, z); let d = max(hypot(X - cx, z - cz) - prof(c.r, y), y - 0.95); d = smin(d, max(skinD - c.off, y - 1.02), 0.02); d = smin(d, max(skinD - min(c.off, 0.012), 0.86 - y), 0.04); if (y > 0.93) d = max(d, skinD - lerp(0.03, 0.0125, sstep(0.93, 1.01, y))); return y < CROTCH ? smax(d, 0.012 * sstep(CROTCH + 0.005, CROTCH - 0.04, y) - X, 0.006) : d; };
  const e = { waist: ((_x, y) => c.waist - y) as Fn, end: ((_x, y) => y - c.end) as Fn }; let made: Sheet | null = null;
  const sheet = () => { if (made) return made; const fz = lazyField(f, 0.006).d; let m = skin(fz, [-0.36, c.end - 0.05, -0.22], [0.36, c.waist + 0.04, 0.26], s.cell ?? 0.0115); m = cut(m, (_x, y) => y - c.waist); m = cut(m, (_x, y) => c.end - y);
    m = drape(m, { body: legField(), gap: () => 0.0045, bend: s.bend ?? 0.1, steps: s.steps, split: CROTCH, firm: (_x, y) => sstep(0.05, 0.015, y - c.end), ease: () => ({ t: [0, 1, 0], along: s.along ?? 1.01, round: s.round ?? 1.02 }), pin: (x, y, z) => max(sstep(c.waist - 0.06, c.waist - 0.03, y), s.hold?.(x, y, z) ?? 0) }); { const trim: Fn = (_x, y) => sstep(0.045, 0.012, y - c.end); m = press(smooth(subdivide(press(smooth(m, 3, 0.5, 8), trim, 8)), 2, 0.5, 4), trim, 6); } if (s.relief) m = puff(m, s.relief); return made = m; };
  // The front of a leg lies on the thigh. The back of it hangs, so a lifted knee leaves the cloth behind a little, and the hem swings.
  const slack = c.end > 0.45 ? 1 : 0, raw = (x: number, y: number, z: number): W => { const low = slack * sstep(0.84, c.end, y), back = sstep(0.05, -0.05, z - legC(y)[1]); return blend(borrow(x, max(y, 0.19) /* a trouser leg hangs from the shin, not the foot */, z, 0.04, 'trunk'), [[B.hem, 1]], low * (0.04 + 0.1 * back)); }; return { sheet, bones: steady(sheet, raw, 10), e, c };
}

/* ------------------------------------------------ anything that fits like a second skin */
export interface Skintight { sheet: () => Sheet; bones: (x: number, y: number, z: number) => W }
export function skintight(lo: P3, hi: P3, off: number | Sdf, keep: Fn[], cell = 0.0075, region: 'arm' | 'trunk' | 'all' = 'all'): Skintight {
  let made: Sheet | null = null; return { bones: (x, y, z) => borrow(x, y, z, 0.016, region), sheet: () => { if (made) return made; const src = region === 'trunk' ? legsOnly : flesh; let m = skin((x, y, z) => src(x, y, z) - (typeof off === 'number' ? off : off(x, y, z)), lo, hi, cell); for (const k of keep) m = cut(m, (x, y, z) => -k(x, y, z)); return made = smooth(m, 1); } };
}
void clamp; void MAT;
