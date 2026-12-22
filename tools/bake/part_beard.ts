// Beards and moustaches, grown off the face itself: a combed shell plus a few big locks for shape.
import { part } from './parts.ts';
import { type P3, type Sdf, PI, abs, clamp, curve, exp, floor, lerp, max, min, noise, sin, smax, smin, sstep } from './sdf.ts';
import { head, mouthLine, MOUTH_W, MOUTH_Y as M } from './body.ts';
import { lock, lockFlow, lockPaint, locksD, nrm, soften, tri, type Lock } from './hair.ts';
import { headW } from './weights.ts';
import { MAT } from '../../client/chars/rig.ts';
import type { Piece } from './mesh.ts';

const nHead = (p: P3): P3 => { const e = 0.002; return nrm([head(p[0] + e, p[1], p[2]) - head(p[0] - e, p[1], p[2]), head(p[0], p[1] + e, p[2]) - head(p[0], p[1] - e, p[2]), head(p[0], p[1], p[2] + e) - head(p[0], p[1], p[2] - e)]); };
/** Forward-facing point on the face. */
const on = (x: number, y: number, o = 0.002): P3 => { let z = 0.17; for (let i = 0; i < 60; i++) { const d = head(x, y, z); if (d < 0.0004) break; z -= d * 0.7; } return [x, y, z + o]; };
const wisp = (pts: P3[], w: number, t: number, id: number, n = 10, tip = 0.08): Lock => { const P = curve(pts, n); return lock(P, P.map(nHead), P.map((_, i) => max(0.0009, w * lerp(0.62, 1, sstep(0, 0.35, i / n)) * lerp(1, tip, sstep(0.45, 1, i / n)))), P.map((_, i) => max(0.0009, t * lerp(1, tip, sstep(0.45, 1, i / n)))), id); };
const both = (ls: Lock[]): Lock[] => [...ls, ...ls.map(l => lock(l.p.map((p): P3 => [-p[0], p[1], p[2]]), l.n.map((p): P3 => [-p[0], p[1], p[2]]), l.w, l.t, l.id + 7))];
/** Past the chin the beard keeps the chin's own movement. */
const bones: Piece['bones'] = (x, y, z) => { const k = max(0, 1.53 - y); return headW(x * (1 - k), max(y, 1.535), z > 0.07 ? z - k * 0.2 : z); };
/** 0 at the beard's outline, growing inwards; keeps off the lips. */
const lips = (x: number, y: number, z: number) => (z < 0.07 ? 1 : max(abs(x) - MOUTH_W - 0.001, y > mouthLine(x) ? y - mouthLine(x) - 0.0088 : mouthLine(x) - y - 0.0125 * Math.sqrt(clamp(1 - (x / 0.036) ** 2))));
const jaw = (x: number, y: number, z: number, high: number) => { const X = abs(x), line = lerp(1.589, high, sstep(0.045, 0.092, X)); return min(line - y, z + 0.006 - 0.02 * sstep(1.55, 1.61, y) + 0.012, 0.6); };
interface Shell { h: number; high: number; drop?: number; zone?: (x: number, y: number, z: number) => number; soft?: number; flute?: number; ls?: Lock[]; tris: number; lo?: P3; hi?: P3 }
const shell = (n: string, o: Shell) => {
  const zone = (x: number, y: number, z: number) => min(jaw(x, y, z, o.high), lips(x, y, z) * 1.1, o.zone?.(x, y, z) ?? 1), L = o.ls ? locksD(o.ls, 0.0025) : null, LP = o.ls ? lockPaint(o.ls) : null;
  const cu = (x: number, y: number, z: number) => Math.atan2(x, z - 0.02) * 6.5 + 0.5 * noise(x * 24, y * 20, z * 24), down = (x: number, y: number, z: number): P3 => { const a = nHead([x, y, z]), e: P3 = [x * 2, -1, 0.25], k = a[0] * e[0] + a[1] * e[1] + a[2] * e[2]; return nrm([e[0] - a[0] * k, e[1] - a[1] * k, e[2] - a[2] * k]); }, F = o.ls ? lockFlow(o.ls, down) : down;
  const sdf: Sdf = (x, y, z) => { const e = zone(x, y, z), g = sstep(-0.001, o.soft ?? 0.016, e), fl = (o.flute ?? 0) * (1 - abs(sin(cu(x, y, z) * PI))) ** 2, full = o.h * (1 + (o.drop ?? 0) * exp(-(((y - 1.535) / 0.026) ** 2)) * sstep(0.0, 0.07, z)) * lerp(0.15, 1, sstep(1.645, 1.548, y - 0.25 * max(0, z - 0.03))); let d = max(head(x, y, z) - (full + 0.0015) * g + 0.0015 + fl * g, -0.004 - e); if (L) d = smin(d, max(L(x, y, z), -lips(x, y, z)), 0.005); return d; };
  part('beard-' + n, () => [{ sdf, lo: o.lo ?? [-0.13, 1.47, -0.03], hi: o.hi ?? [0.13, 1.67, 0.17], cell: 0.0021, tris: o.tris, lod: [0.4, 0.15], mat: MAT.beard, bones, ao: 0.8, slack: 1.6,
    paint: (x, y, z) => { const cov = sstep(-0.001, (o.soft ?? 0.016) * 0.75, zone(x, y, z)) * lerp(1, sstep(o.high + 0.002, o.high - 0.028, y), sstep(0.06, 0.08, abs(x))); if (L && LP && L(x, y, z) < 0.002) return soften(LP(x, y, z), 1); const u = cu(x, y, z); return soften([((floor(u) * 0.618) % 1 + 1) % 1, clamp(0.35 + (1.6 - y) * 3), o.flute ? u - floor(u) : tri(u * 2)], cov); }, flow: F }]);
};
const plain = (n: string, ls: Lock[], tris: number, k = 0.0022, y0 = 1.53) => { const F = lockFlow(ls, () => [1, 0, 0]), S = locksD(ls, k); part('beard-' + n, () => [{ sdf: S, lo: [-0.1, y0, 0.03], hi: [0.1, 1.64, 0.16], cell: 0.0015, tris, lod: [0.4, 0.18], mat: MAT.beard, bones, ao: 0.6, slack: 1.6, paint: ((P) => (x: number, y: number, z: number) => soften(P(x, y, z), 1))(lockPaint(ls)), flow: F }]); };
const N = Array.from;
/** A moustache wing: fat locks from under the nose, combed out and down over the lip. */
const wing = (drop: number, out: number, w: number, thick: number) => N({ length: 4 }, (_, i) => { const t = i / 3; return wisp([on(0.0015 + 0.004 * t, M + 0.0205 - 0.0055 * t, 0.0015), on(0.4 * out + 0.004 * t, M + 0.0165 - 0.0045 * t - drop * 0.35, thick), on(out + 0.004 * (1 - t), M + 0.0075 - 0.003 * t - drop, thick * 0.6)], w, thick, i); });
const curlTip = (x0: number, y0: number, r: number): P3[] => { const a = on(x0, y0, 0.0045); return [a, [a[0] + 0.012, a[1] - 0.0035, a[2] - 0.0045], [a[0] + 0.0235, a[1] + 0.0005, a[2] - 0.0095], [a[0] + 0.0285, a[1] + r, a[2] - 0.0085], [a[0] + 0.0225, a[1] + r * 1.55, a[2] - 0.0045]]; };
plain('moustache', both(wing(0.004, 0.031, 0.0058, 0.005)), 2200);
plain('handlebar', both([...wing(0.0005, 0.03, 0.0062, 0.0062), wisp([on(0.012, M + 0.0135, 0.004), ...curlTip(0.029, M + 0.0085, 0.013)], 0.0062, 0.0058, 5, 18, 0.18)]), 2800);
/** Dave's: twice the moustache, waxed to a point, never spoken of. */
plain('dave', both([...wing(0.0, 0.034, 0.0072, 0.0085), wisp([on(0.004, M + 0.02, 0.003), on(0.02, M + 0.0165, 0.009), ...curlTip(0.034, M + 0.0105, 0.0185).slice(1)], 0.0088, 0.0082, 5, 20, 0.1), wisp([on(0.008, M + 0.0135, 0.004), on(0.022, M + 0.0095, 0.0075), on(0.041, M + 0.0065, 0.004)], 0.0068, 0.0066, 6, 12, 0.1)]), 3400);
const mo = both(wing(0.004, 0.033, 0.0056, 0.0045));
shell('short', { h: 0.0042, high: 1.65, soft: 0.014, tris: 3400, ls: both(wing(0.004, 0.032, 0.005, 0.0032)) });
const chin = (n: number, len: number, w: number, spread: number, fwd: number) => both(N({ length: n }, (_, i) => { const t = i / Math.max(1, n - 1), x = 0.004 + spread * t, a = on(x, 1.557 + 0.012 * t * t, 0.002); return wisp([a, [a[0] * 1.05, a[1] - len * 0.4 * (1 - 0.35 * t), a[2] + fwd * (1 - 0.6 * t)], [a[0] * (0.75 + 0.2 * t), a[1] - len * (1 - 0.42 * t), a[2] + fwd * 0.4 - 0.02 * t]], w, w * 0.7, i + 11, 10, 0.1); }));
shell('full', { h: 0.0112, high: 1.652, drop: 0.35, flute: 0.0032, soft: 0.02, tris: 5600, ls: [...mo, ...chin(4, 0.034, 0.0125, 0.042, 0.007)] });
shell('big', { h: 0.0165, high: 1.652, drop: 0.7, flute: 0.005, soft: 0.024, tris: 7600, lo: [-0.14, 1.4, -0.03], hi: [0.14, 1.67, 0.2], ls: [...both(wing(0.006, 0.037, 0.0074, 0.0078)), ...chin(5, 0.085, 0.0175, 0.056, 0.014), ...chin(4, 0.062, 0.0165, 0.046, 0.021)] });
/** Circle beard: a neat moustache, a rope down each side of the mouth and a full chin, all one mass. */
plain('goatee', [...both([...wing(0.003, 0.033, 0.0056, 0.0046), wisp([on(0.03, M + 0.0085, 0.001), on(0.0385, M - 0.002, 0.0012), on(0.0345, M - 0.0175, 0.0015), on(0.022, M - 0.031, 0.002)], 0.0056, 0.0046, 5, 14, 0.8)]), ...chin(4, 0.03, 0.0105, 0.021, 0.005), wisp([on(0, M - 0.0175, 0.0005), on(0, M - 0.024, 0.002), on(0, M - 0.034, 0.004)], 0.0062, 0.005, 9, 8, 0.9)], 3000, 0.0045, 1.49);
shell('chops', { h: 0.0098, high: 1.662, flute: 0.0032, soft: 0.016, tris: 3800, zone: (x, y, z) => min((abs(x) - 0.046) * 0.9, 0.062 - z + 0.4 * (1.6 - y), y - 1.548) });
void smax;
