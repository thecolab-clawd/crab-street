// One spectator, cut from the same body as the players: a few plain surfaces laid over each other, standing (pos) and sitting (rest).
// The mat byte holds a role and paint holds (hair style, on an arm); client/chars/crowd.ts reads them. Everything is one triangle budget, no levels.
import { MeshoptSimplifier } from 'meshoptimizer';
import { part } from './parts.ts';
import { B } from '../../client/chars/rig.ts';
import { BODY_N, WEIGHTS, eyeCentre } from './person.ts';
import { LIP_RINGS, REF, SKIN_TRIS, normalsOf } from './part_human.ts';
import { HEADNESS } from './builds.ts';
import { Out, hairline, isEar } from './groom.ts';
import { rayAO } from './sim.ts';
import type { P3 } from './sdf.ts';

const SKIN = 0, TOP = 1, LEG = 2, HAIR = 3, SHOE = 4, EYE = 5, HAT = 6;
const SH: P3 = [0.193, 1.442, 0.0185], EL0: P3 = [0.388, 1.242, 0.018], WR0: P3 = [0.527, 1.109, 0.217], HIP: P3 = [0.111, 0.9735, 0], KNEE: P3 = [0.15, 0.534, 0.028], DROP = 0.43;
type M3 = number[];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** The turn that takes one direction to another, or a share of it. */
const turn = (a: P3, b: P3, share = 1): M3 => { const u = unit(a), w = unit(b), c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]] as P3, ang = Math.atan2(Math.hypot(...c), u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) * share, [x, y, z] = unit(c), s = Math.sin(ang), k = Math.cos(ang), t = 1 - k; return [t * x * x + k, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + k, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + k]; };
const mul = (m: M3, v: P3): P3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
type Move = (p: P3) => P3; const about = (m: M3, o: P3, to: P3 = o): Move => p => { const q = mul(m, sub(p, o)); return [q[0] + to[0], q[1] + to[1], q[2] + to[2]]; };
const flip = (f: Move): Move => p => { const q = f([-p[0], p[1], p[2]]); return [-q[0], q[1], q[2]]; };

/* Arms straight down, where the shader expects them; then the same body on a seat. */
/* The elbow lands at EL1: crowd.ts bends arms there. */
const DOWN: P3 = [0.06, -1, 0], upper = turn(sub(EL0, SH), DOWN), half = turn(sub(EL0, SH), DOWN, 0.5), EL1 = about(upper, SH)(EL0), fore = turn(sub(WR0, EL0), [0.03, -1, 0.06]);
const lying = turn([0, -1, 0], [0.05, -0.02, 1]), halfLying = turn([0, -1, 0], [0.05, -0.02, 1], 0.5), KNEE1 = about(lying, HIP)(KNEE);
const id: Move = p => p, shin: Move = p => [p[0] + KNEE1[0] - KNEE[0], p[1] + KNEE1[1] - KNEE[1], p[2] + KNEE1[2] - KNEE[2]];
const halfElbow = (p: P3): P3 => { const a = about(upper, SH)(p), b = about(fore, EL0, EL1)(p); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }, halfKnee = (p: P3): P3 => { const a = about(lying, HIP)(p), b = shin(p); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };
const NAME = Object.fromEntries(Object.entries(B).map(([k, v]) => [v, k]));
const stands = (b: number): Move => { const n = NAME[b], s = n.endsWith('R') ? flip : (f: Move) => f, k = n.slice(0, -1); return k === 'dlt' ? s(about(half, SH)) : k === 'uarm' ? s(about(upper, SH)) : k === 'elb' ? s(halfElbow) : /^(farm|ftw|hand)$/.test(k) || WRISTS.has(b) ? s(about(fore, EL0, EL1)) : k === 'grn' ? s(about(halfClose, HIP)) : /^(thigh|kne|shin|foot|toe)$/.test(k) ? s(about(close, HIP)) : id; };
// The source stands astride; people waiting do not.
const close = turn([0.092, -0.9, 0], [0.012, -0.9, 0]), halfClose = turn([0.092, -0.9, 0], [0.012, -0.9, 0], 0.5);
const sits = (b: number): Move => { const n = NAME[b], s = n.endsWith('R') ? flip : (f: Move) => f, k = n.slice(0, -1); return k === 'grn' ? s(about(halfLying, HIP)) : k === 'thigh' ? s(about(lying, HIP)) : k === 'kne' ? s(halfKnee) : /^(shin|foot|toe)$/.test(k) ? s(shin) : id; };
const WRISTS = new Set<number>(); for (let v = 0; v < BODY_N; v++) if (REF[v * 3] ** 2 > 0.5 ** 2) for (const [b, w] of WEIGHTS[v]) if (w > 0.3) WRISTS.add(b);
const skinned = (which: (b: number) => Move) => { const o = REF.slice(), memo = new Map<number, Move>(); for (let v = 0; v < BODY_N; v++) { const p: P3 = [REF[v * 3], REF[v * 3 + 1], REF[v * 3 + 2]], q = [0, 0, 0]; let s = 0; for (const [b, w] of WEIGHTS[v]) { let f = memo.get(b); if (!f) memo.set(b, f = which(b)); const r = f(p); for (let k = 0; k < 3; k++) q[k] += r[k] * w; s += w; } for (let k = 0; k < 3; k++) o[v * 3 + k] = q[k] / (s || 1); } return o; };

const LINKS: number[][] = Array.from({ length: BODY_N }, () => []); for (let t = 0; t < SKIN_TRIS.length; t += 3) for (let k = 0; k < 3; k++) { const a = SKIN_TRIS[t + k], b = SKIN_TRIS[t + ((k + 1) % 3)]; if (!LINKS[a].includes(b)) LINKS[a].push(b); if (!LINKS[b].includes(a)) LINKS[b].push(a); }
/** Cloth: the body with its muscles ironed out, then let out by off. */
const cloth = (p: Float32Array, rounds: number, off: (v: number) => number) => { let a = p.slice(), b = p.slice(); for (let r = 0; r < rounds; r++) { for (let v = 0; v < BODY_N; v++) for (let k = 0; k < 3; k++) { let s = 0; for (const u of LINKS[v]) s += a[u * 3 + k]; b[v * 3 + k] = LINKS[v].length ? a[v * 3 + k] * 0.4 + (s / LINKS[v].length) * 0.6 : a[v * 3 + k]; } [a, b] = [b, a]; } const n = normalsOf(a, SKIN_TRIS); for (let v = 0; v < BODY_N; v++) for (let k = 0; k < 3; k++) a[v * 3 + k] += n[v * 3 + k] * off(v); return a; };

async function spectator() {
  await MeshoptSimplifier.ready; const o = new Out(), up = skinned(stands), sat = skinned(sits), N0 = normalsOf(up, SKIN_TRIS), occ = rayAO(up, N0, SKIN_TRIS, null, 0.25), Y = (v: number) => REF[v * 3 + 1], X = (v: number) => Math.abs(REF[v * 3]), Z = (v: number) => REF[v * 3 + 2];
  const along = (v: number) => (X(v) - SH[0]) * 0.698 - (Y(v) - SH[1]) * 0.716, armW = (v: number) => { let w = 0; for (const [b, q] of WEIGHTS[v]) if (/^(dlt|uarm|elb|farm|ftw|hand)/.test(NAME[b]) || WRISTS.has(b)) w += q; return w; }, lips = new Set(LIP_RINGS.slice(0, 5).flat()), inMouth = (v: number) => X(v) < 0.035 && Math.abs(Y(v) - 1.617) < 0.03 && Z(v) < 0.125;
  const lay = (role: number, use: (v: number) => boolean, tris: number, P: Float32Array, S: Float32Array, style = -1, shade: (v: number) => number = () => 1, arm = false, light = P) => {
    const src: number[] = []; for (let t = 0; t < SKIN_TRIS.length; t += 3) { const q = [SKIN_TRIS[t], SKIN_TRIS[t + 1], SKIN_TRIS[t + 2]]; if (q.every(use)) src.push(...q); }
    const nor = normalsOf(light, SKIN_TRIS), scale = MeshoptSimplifier.getScale(P, 3), w = 0.012 / scale, idx = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(src), P, 3, nor, 3, [w, w, w], null, tris * 3, 1, ['Regularize'])[0], at = new Map<number, number>();
    for (const v of idx) if (!at.has(v)) { at.set(v, o.ao.length); const egg = light !== P && Y(v) > 1.52 ? unit([up[v * 3], (up[v * 3 + 1] - 1.67) * 0.8, up[v * 3 + 2] - 0.03]) : [0, 0, 0], n = unit([nor[v * 3] + egg[0] * 1.3, nor[v * 3 + 1] + egg[1] * 1.3, nor[v * 3 + 2] + egg[2] * 1.3]); /* a face this coarse is lit half as an egg, or nostrils and lids turn into soot */ o.v([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], n, n, [S[v * 3], S[v * 3 + 1] - DROP, S[v * 3 + 2]], role, [(style + 1) / 5, arm || armW(v) > 0.5 && role === TOP ? 1 : 0, 0], (HEADNESS[v] > 0.3 ? 0.95 + 0.05 * occ[v] : 0.45 + 0.55 * occ[v]) * shade(v)); }
    o.lods[0].push(...[...idx].map(v => at.get(v)!));
  };
  const top = cloth(up, 10, v => 0.017 + (Y(v) < 1.1 && armW(v) < 0.3 ? 0.012 : 0)), legs = cloth(up, 6, v => 0.012 + 0.014 * Math.max(0, 1 - Y(v) / 0.5)), legsSat = cloth(sat, 6, v => 0.012 + 0.014 * Math.max(0, 1 - Y(v) / 0.5)), shoe = cloth(up, 16, () => 0.017), hands = cloth(up, 5, v => (X(v) > 0.5 ? 0.004 : 0)), shoeSat = cloth(sat, 16, () => 0.017);
  lay(TOP, v => HEADNESS[v] < 0.1 && (armW(v) > 0.35 ? along(v) < 0.2 : Y(v) > 0.925 && Y(v) < 1.5 - 0.35 * Math.max(0, Z(v)) && !(X(v) < 0.075 && Y(v) > 1.47)), 250, top, top);
  lay(LEG, v => armW(v) < 0.1 && Y(v) < 1.02 && Y(v) > 0.075, 170, legs, legsSat); lay(SHOE, v => Y(v) < 0.105 && armW(v) < 0.1, 64, shoe, shoeSat);
  lay(SKIN, v => HEADNESS[v] < 0.1 && armW(v) > 0.6 && along(v) > 0.15, 150, hands, hands, -1, () => 1, true);
  const c = eyeCentre(REF, 0), inSocket = (v: number) => Math.hypot(X(v) - c[0], Y(v) - c[1], Z(v) - c[2]) < 0.0145, socket = (v: number) => (Math.hypot(X(v) - c[0], Y(v) - c[1]) < 0.017 && Z(v) > 0.09 ? 0.86 : 1);
  lay(SKIN, v => (HEADNESS[v] > 0.02 || Y(v) > 1.43 && X(v) < 0.09) && !inMouth(v) && !inSocket(v) && armW(v) < 0.3, 380, cloth(up, 1, () => 0), up, -1, v => socket(v) * (lips.has(v) ? 0.85 : 1), false, cloth(up, 6, () => 0));
  /* Hair and hats: the scalp, let out. Each spectator keeps one style and folds the rest away. */
  const P3v = (v: number): P3 => [REF[v * 3], REF[v * 3 + 1], REF[v * 3 + 2]], line = (v: number) => Y(v) - hairline(P3v(v)), scalp = (v: number) => HEADNESS[v] > 0.5 && line(v) > -0.004 && !isEar(P3v(v)), out = (rounds: number, off: (v: number) => number) => cloth(up, rounds, off), soft = (v: number, k = 0.02) => Math.min(1, Math.max(0, line(v) / k));
  const cap = out(3, v => 0.003 + 0.013 * soft(v)), big = out(6, v => 0.012 + 0.052 * soft(v, 0.05)), long = out(4, v => 0.004 + 0.016 * soft(v)), hat = out(12, () => 0.02), beanie = out(14, v => 0.021 + 0.03 * Math.max(0, (Y(v) - 1.76) / 0.05));
  lay(HAIR, scalp, 60, cap, cap, 0); lay(HAIR, scalp, 80, big, big, 1); lay(HAIR, scalp, 56, long, long, 2);
  lay(HAT, v => HEADNESS[v] > 0.5 && Y(v) > 1.742 - 0.25 * Math.max(0, 0.06 - Z(v)) * 0.6 && !isEar(P3v(v)), 50, hat, hat, 3); lay(HAT, v => HEADNESS[v] > 0.5 && Y(v) > 1.725 && !isEar(P3v(v)), 56, beanie, beanie, 4);
  /* Loose pieces: eyes, the fall of long hair, a cap's peak. */
  const grid = (role: number, style: number, nu: number, nv: number, f: (u: number, v: number) => P3, ao: number) => { const base = o.ao.length, q = (u: number, v: number) => f(u, v); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = q(u, v), a = sub(q(u + 0.01, v), q(u - 0.01, v)), b = sub(q(u, v + 0.01), q(u, v - 0.01)), n = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]); o.v(p, n, n, [p[0], p[1] - DROP, p[2]], role, [(style + 1) / 5, 0, 0], ao); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, d = a + nu + 1; o.lods[0].push(a, b, d + 1, a, d + 1, d); } };
  for (const s of [1, -1]) grid(EYE, -1, 4, 2, (u, v) => { const a = (u - 0.5) * 1.5, b = (v - 0.5) * 1.0; return [s * c[0] + 0.0158 * Math.sin(a) * Math.cos(b), c[1] + 0.0158 * Math.sin(b), c[2] + 0.0158 * Math.cos(a) * Math.cos(b)]; }, 1);
  grid(HAIR, 2, 9, 4, (u, v) => { const a = (u - 0.5) * 4.1 + Math.PI, r = 0.098 + 0.012 * Math.sin(v * 3), y = 1.44 + 0.27 * v; return [-Math.sin(a) * -r * 1.02, y, 0.012 + Math.cos(a) * r * (1.02 + 0.1 * (1 - v)) - 0.012 * (1 - v)]; }, 0.85);
  grid(HAT, 3, 6, 2, (u, v) => { const a = (u - 0.5) * 2.1, r = 0.108 + 0.062 * v * Math.cos(a * 0.75); return [Math.sin(a) * r * 0.86, 1.752 - 0.012 * v - 0.03 * Math.abs(Math.sin(a)) ** 2, 0.045 + Math.cos(a) * r]; }, 0.9);
  o.lods[1] = []; o.lods[2] = []; return o.done();
}
if (process.env.INFO) console.log('elbow', EL1, 'shoulder', SH);
part('crowd', () => [{ raw: spectator }]);
