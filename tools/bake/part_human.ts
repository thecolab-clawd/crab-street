// The one body everyone shares: geometry, materials, three levels of detail, and the morphs that make it many people.
import { MeshoptSimplifier } from 'meshoptimizer';
import { BODY_N, FACES, N, PARTS, WEIGHTS, apply, eyeCentre, eyeRadius, frame, mark, skinBytes, dials, type P3, type Recipe, type Sex } from './person.ts';
import { AGE, BUILDS, FACES_LIB, HEADNESS, PICKS, body, faceDelta, settle } from './builds.ts';
import { B, MAT, NB } from '../../client/chars/rig.ts';
import { rayAO } from './sim.ts';

export const REF = body('m', 'athletic').p;
/** Source vertices that travel: skin, tongue, teeth, lashes. Our own eyeballs and two eye-centre markers follow them. */
const SRC = [...range(0, 13606), ...range(14742, 15128)], EYES_AT = SRC.length;
function range(a: number, b: number) { return Array.from({ length: b - a }, (_, i) => a + i); }
const tris = (f: [number, number][], use = (_q: number[]) => true) => { const o: number[] = []; for (const [at, n] of f) for (let i = at; i < at + n; i++) { const q = [0, 1, 2, 3].map(k => FACES[(i * 4 + k) * 2]); if (!use(q)) continue; if (q[0] !== q[1] && q[1] !== q[2]) o.push(q[0], q[1], q[2]); if (q[3] !== q[2] && q[3] !== q[0]) o.push(q[0], q[2], q[3]); } return o; };
export const SKIN_TRIS = new Uint32Array(tris(PARTS.body));
export const normalsOf = (p: Float32Array, idx: ArrayLike<number>) => { const n = new Float32Array(p.length); for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (const v of [a, b, c]) { n[v] += x; n[v + 1] += y; n[v + 2] += z; } } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; };
export const REF_NOR = normalsOf(REF, SKIN_TRIS);

/* Neighbours, for walking rings and flooding regions. */
const ADJ: number[][] = Array.from({ length: BODY_N }, () => []); { const [[at, n]] = PARTS.body; for (let i = at; i < at + n; i++) for (let k = 0; k < 4; k++) { const a = FACES[(i * 4 + k) * 2], b = FACES[(i * 4 + ((k + 1) % 4)) * 2]; if (a !== b) { if (!ADJ[a].includes(b)) ADJ[a].push(b); if (!ADJ[b].includes(a)) ADJ[b].push(a); } } }
const flood = (from: number[], wall: Set<number>) => { const o = new Set(from), q = [...from]; while (q.length) for (const b of ADJ[q.pop()!]) if (!o.has(b) && !wall.has(b)) { o.add(b); q.push(b); } return o; };
/** Rings of edges round the mouth, from where the lips meet outwards. The fifth is the edge of the red. */
const ring = (s: number) => { let prev = s, cur = ADJ[s].reduce((a, b) => (REF[b * 3] > REF[a * 3] ? b : a)); const o = [s]; for (let k = 0; k < 60 && cur !== s; k++) { o.push(cur); const near = new Set<number>(); for (const [at, n] of PARTS.body) void at, void n; for (const q of QUADS.get(cur)!) if (q.includes(prev)) for (const v of q) near.add(v); const nx = ADJ[cur].filter(a => !near.has(a)); if (nx.length !== 1) break; prev = cur; cur = nx[0]; } return o; };
const QUADS = new Map<number, number[][]>(); { const [[at, n]] = PARTS.body; for (let i = at; i < at + n; i++) { const q = [0, 1, 2, 3].map(k => FACES[(i * 4 + k) * 2]); for (const v of q) { const l = QUADS.get(v); if (l) l.push(q); else QUADS.set(v, [q]); } } }
export const LIP_RINGS = [474, 468, 509, 467, 466, 455, 362].map(ring);
const seam = new Set(LIP_RINGS[0]), inside = flood([656], seam);
const LIPS = new Float32Array(BODY_N); LIP_RINGS.forEach((r, i) => { for (const v of r) LIPS[v] = [1, 1, 1, 1, 0.94, 0.5, 0.04][i]; });

/** The source mouth rests a couple of millimetres open: the moves that bring the lips together, less and less with each ring outwards. */
function shutLips(p: Float32Array, k: number): Float32Array {
  const r0 = LIP_RINGS[0], d = new Float32Array(p.length), half = r0.findIndex((v, i) => i > 0 && Math.abs(REF[v * 3]) < 1e-5), upper = (i: number) => i <= 11 || i >= 27;
  const mid = (x: number) => { const y = [0, 0], n = [9, 9]; r0.forEach((v, i) => { const s = upper(i) ? 0 : 1, e = Math.abs(p[v * 3] - x); if (e < n[s]) { n[s] = e; y[s] = p[v * 3 + 1]; } }); return (y[0] + y[1]) / 2; }; void half;
  LIP_RINGS.slice(0, 6).forEach((r, q) => { r.forEach((v, i) => { const o = r0[i]; d[v * 3 + 1] = (mid(p[o * 3]) - p[o * 3 + 1]) * k * [1, 0.92, 0.75, 0.5, 0.26, 0.1][q]; }); });
  return d;
}
const lipsShut = (f: Float32Array) => { const q = REF.map((v, i) => v + f[i]) as Float32Array, d = shutLips(q, 1), b = shutLips(REF, 1); return f.map((v, i) => v + d[i] - b[i]) as Float32Array; };
/* ------------------------------------------------ expressions: what the face can do at runtime, as small moves of the skin */
const X = (o: Record<string, number>): Recipe => { const r: Recipe = {}; for (const k in o) for (const e of ['caucasian', 'african', 'asian']) for (const n of k.includes('*') ? [k.replace('*', 'left'), k.replace('*', 'right')] : [k]) r[`x/${e}/${n}`] = o[k] / 3; return r; };
const side = (d: Float32Array, s: 1 | -1) => { const o = d.slice(); for (let v = 0; v < N; v++) { const t = Math.min(1, Math.max(0, (REF[v * 3] * s) / 0.024 + 0.5)), w = t * t * (3 - 2 * t); for (let k = 0; k < 3; k++) o[v * 3 + k] *= w; } return o; };
/** The source tongue stays up when the jaw drops, which fills the mouth; let it lie behind the lower teeth. */
const tongueDown = (d: Float32Array) => { for (let v = BODY_N; v < 13606; v++) { const f = Math.min(1, Math.max(0, (REF[v * 3 + 2] - 0.08) / 0.06)); d[v * 3 + 1] -= 0.0245 * f; d[v * 3 + 2] -= 0.016 * f; } return d; };
const ex = (r: Recipe) => apply(new Float32Array(N * 3), r), L = 1 as const, R = -1 as const;
/** Order matters: client/chars/face.ts drives them by index (EXPR in rig.ts has the names). */
export const EXPRESSIONS: Record<string, () => Float32Array> = {
  blinkL: () => ex(X({ 'eye-left-closure': 1 })), blinkR: () => ex(X({ 'eye-right-closure': 1 })), wide: () => ex(X({ 'eye-*-opened-up': 1 })), squint: () => ex(X({ 'eye-*-slit': 1 })),
  browUpL: () => ex(X({ 'eyebrows-left-up': 1 })), browUpR: () => ex(X({ 'eyebrows-right-up': 1 })), browSad: () => ex(X({ 'eyebrows-*-inner-up': 1 })), browDown: () => ex(X({ 'eyebrows-*-down': 1 })),
  smileL: () => lipsShut(side(ex(X({ 'mouth-corner-puller': 1 })), L)), smileR: () => lipsShut(side(ex(X({ 'mouth-corner-puller': 1 })), R)), frown: () => lipsShut(ex(X({ 'mouth-depression': 1 }))), open: () => tongueDown(ex(X({ 'mouth-open': 1 }))),
  purse: () => lipsShut(ex(X({ 'mouth-pursing': 0.6, 'mouth-protusion': 0.4 }))), press: () => lipsShut(ex(X({ 'mouth-compression': 1 }))), snarl: () => ex(X({ 'mouth-upward-retraction': 0.8, 'nose-*-elevation': 0.6 })), stretch: () => ex(X({ 'mouth-retraction': 1 })),
  part: () => ex(X({ 'mouth-part-later': 1 })), nose: () => ex(X({ 'nose-compression': 0.6, 'nose-*-dilatation': 0.8 })),
};

/* ------------------------------------------------ packing */
export interface Morph { at: number[]; d: Float32Array } // vertex numbers (ours) and moves in metres
export interface Human {
  n: number; pos: Float32Array; nor: Float32Array; ao: Float32Array; mat: Uint8Array; paint: Uint8Array; bi: Uint8Array; bw: Uint8Array; lods: Uint32Array[]; skin: Uint32Array;
  morphs: Record<string, Morph>; bodies: Record<string, { k: number; size: number; native: Float32Array; rest: Float32Array; R: Float32Array }>; eyes: number; eyeR: number; expr: string[]; picks: Record<string, string[]>; faces: number;
}
const pick = (d: Float32Array, extra: P3[], eps: number): Morph => { const at: number[] = [], o: number[] = []; const put = (i: number, x: number, y: number, z: number) => { if (Math.hypot(x, y, z) > eps) { at.push(i); o.push(x, y, z); } }; SRC.forEach((v, i) => put(i, d[v * 3], d[v * 3 + 1], d[v * 3 + 2])); extra.forEach((e, i) => put(EYES_AT + i, ...e)); return { at, d: new Float32Array(o) }; };
/** How eyeball centres move when the skin moves by d. */
const eyeMove = (p: Float32Array, d: Float32Array): P3[] => { const q = p.slice(); for (let i = 0; i < q.length; i++) q[i] += d[i]; return ([0, 1] as const).map(s => { const a = eyeCentre(p, s), b = eyeCentre(q, s); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as P3; }); };

const upperTeeth = (() => { const v = [...new Set(tris(PARTS.teeth))], join = new Map(v.map(q => [q, q])), top = (q: number): number => (join.get(q) === q ? q : top(join.get(q)!)); const t = tris(PARTS.teeth); for (let i = 0; i < t.length; i += 3) for (const q of [t[i + 1], t[i + 2]]) join.set(top(q), top(t[i])); const most = v.reduce((a, b) => (REF[b * 3 + 1] > REF[a * 3 + 1] ? b : a)); return new Set(v.filter(q => top(q) === top(most))); })();
/** Where on its row of teeth a point is: distance round the arch from the middle (6 cm = 255), gum to edge, and which jaw. The shader draws single teeth from it. */
const toothPaint = (() => {
  const all = [...new Set(tris(PARTS.teeth))], rows = [true, false].map(up => { const v = all.filter(q => upperTeeth.has(q) === up && REF[q * 3] > -1e-4), out = v.filter(q => !v.some(w => w !== q && Math.abs(Math.atan2(REF[w * 3], REF[w * 3 + 2] - 0.1) - Math.atan2(REF[q * 3], REF[q * 3 + 2] - 0.1)) < 0.12 && Math.hypot(REF[w * 3], REF[w * 3 + 2] - 0.1) > Math.hypot(REF[q * 3], REF[q * 3 + 2] - 0.1) + 0.004)); return { v, line: out.map(q => [REF[q * 3], REF[q * 3 + 2]]).sort((a, b) => Math.atan2(a[0], a[1] - 0.1) - Math.atan2(b[0], b[1] - 0.1)) }; });
  return (v: number, paint: Uint8Array, o: number) => {
    const up = upperTeeth.has(v), { v: mine, line } = rows[up ? 0 : 1], x = Math.abs(REF[v * 3]), z = REF[v * 3 + 2], ang = Math.atan2(x, z - 0.1); let s = 0; for (let k = 1; k < line.length; k++) { const a = Math.atan2(line[k - 1][0], line[k - 1][1] - 0.1), b = Math.atan2(line[k][0], line[k][1] - 0.1), l = Math.hypot(line[k][0] - line[k - 1][0], (line[k][1] - line[k - 1][1])) * (b - a > 0.02 ? 1 : 0); s += l * Math.min(1, Math.max(0, (ang - a) / Math.max(1e-4, b - a))); }
    const near = mine.filter(q => Math.abs(Math.atan2(REF[q * 3], REF[q * 3 + 2] - 0.1) - ang) < 0.12).map(q => REF[q * 3 + 1]), lo = Math.min(...near), hi = Math.max(...near), h = (REF[v * 3 + 1] - lo) / Math.max(1e-4, hi - lo);
    paint[o] = Math.min(255, (s / 0.06) * 255); paint[o + 1] = 255 * (up ? 1 - h : h); paint[o + 2] = up ? 0 : 255;
  };
})();
export async function human(): Promise<Human> {
  await MeshoptSimplifier.ready; const er = eyeRadius(REF), S = SRC.length, at = new Map(SRC.map((v, i) => [v, i])), re = (a: ArrayLike<number>) => Uint32Array.from(a as number[], v => at.get(v)!);
  // Eyeballs: rings about the line of sight, close together over the iris. Kept in units of the eye's own radius; the runtime puts them in their sockets.
  const RINGS = [0, 0.12, 0.22, 0.31, 0.4, 0.5, 0.62, 0.8, 1.05, 1.35, 1.75], SEG = 20, ball: P3[] = [[0, 0, 1]], bi0: number[] = []; for (const a of RINGS.slice(1)) for (let i = 0; i < SEG; i++) { const t = (i / SEG) * Math.PI * 2; ball.push([Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)]); }
  for (let i = 0; i < SEG; i++) bi0.push(0, 1 + i, 1 + ((i + 1) % SEG)); for (let r = 0; r < RINGS.length - 2; r++) for (let i = 0; i < SEG; i++) { const a = 1 + r * SEG + i, b = 1 + r * SEG + ((i + 1) % SEG); bi0.push(a, a + SEG, b + SEG, a, b + SEG, b); }
  const n = S + 2 + ball.length * 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ao = new Float32Array(n).fill(1), mat = new Uint8Array(n), paint = new Uint8Array(n * 3), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4);
  const lash1 = tris(PARTS.lash), lash = [...lash1, ...lash1.map((_, i, a) => a[i - (i % 3) + 2 - (i % 3)])], /* seen from both sides */ teeth = tris(PARTS.teeth), tongue = tris(PARTS.tongue), all = new Uint32Array([...SKIN_TRIS, ...teeth, ...tongue]), N0 = normalsOf(REF, [...all, ...lash]), occ = rayAO(REF, N0, all, null, 0.06);
  SRC.forEach((v, i) => {
    pos.set(REF.subarray(v * 3, v * 3 + 3), i * 3); if (v >= 14992) pos[i * 3 + 1] -= upperTeeth.has(v) ? 0.0055 : 0.004; /* the source teeth sit too high to show under a lifted lip */ nor.set(N0.subarray(v * 3, v * 3 + 3), i * 3); ao[i] = v < BODY_N ? occ[v] : 1; mat[i] = v < BODY_N ? (inside.has(v) ? MAT.mouth : MAT.skin) : v < 13606 ? MAT.mouth : v < 14992 ? MAT.lash : MAT.teeth;
    if (v >= 13606 && v < 14992) void 0; else if (v >= 14992) toothPaint(v, paint, i * 3); else if (v >= BODY_N) { pos[i * 3 + 1] -= 0.004; pos[i * 3 + 2] -= 0.006; }
    if (v < BODY_N) { paint[i * 3] = LIPS[v] * 255; paint[i * 3 + 1] = flush(v) * 255; } else if (v < 13606) paint[i * 3] = 255;
    if (v < BODY_N) skinBytes([[WEIGHTS[v], 1]], bi, bw, i); else skinBytes([[new Map([[B.head, 1]]), 1]], bi, bw, i);
  });
  { const d = shutLips(REF, 1.25); SRC.forEach((v, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] += d[v * 3 + k]; }); }
  lashPaint(at, paint, pos);
  for (const s of [0, 1] as const) { const c = eyeCentre(REF, s); pos.set(c, (S + s) * 3); ball.forEach((q, j) => { const i = S + 2 + s * ball.length + j; pos.set(q, i * 3); nor.set(q, i * 3); mat[i] = MAT.eye; bi[i * 4] = B[s ? 'eyeR' : 'eyeL']; bw[i * 4] = 255; paint[i * 3] = s * 255; }); }
  const eyeTris = [0, 1].flatMap(s => bi0.map(v => S + 2 + s * ball.length + v));

  /* Levels of detail. What every garment hides is never shipped as surface: the seat, down to the shortest shorts. The rest of the trunk shows under one shirt or another (short hems, wide armholes), and each garment drops what it covers. */
  const top = mark(REF, 'neck')[1], crotch = mark(REF, 'l-upper-leg')[1], hiddenTrunk = (v: number) => { const x = Math.abs(REF[v * 3]), y = REF[v * 3 + 1], z = REF[v * 3 + 2], w = WEIGHTS[v], arm = (w.get(B.uarmL) ?? 0) + (w.get(B.uarmR) ?? 0) + (w.get(B.dltL) ?? 0) + (w.get(B.dltR) ?? 0) + (w.get(B.farmL) ?? 0) + (w.get(B.farmR) ?? 0) + (w.get(B.elbL) ?? 0) + (w.get(B.elbR) ?? 0); return y > crotch - 0.12 && y < 0.95 && y < top - 0.075 - 0.05 * Math.max(0, (z - 0) / 0.1) - (x > 0.1 ? 0.0 : 0) && arm < 0.3 && x < 0.24; };
  const skinTris: number[] = []; for (let t = 0; t < SKIN_TRIS.length; t += 3) { const q = [SKIN_TRIS[t], SKIN_TRIS[t + 1], SKIN_TRIS[t + 2]]; if (!q.every(hiddenTrunk)) skinTris.push(...q); }
  const attr = new Float32Array(N * 5); for (let v = 0; v < BODY_N; v++) { attr.set(N0.subarray(v * 3, v * 3 + 3), v * 5); attr[v * 5 + 3] = LIPS[v] * 1.6; attr[v * 5 + 4] = inside.has(v) ? 2 : 0; }
  const P = REF.slice(0, N * 3), scale = MeshoptSimplifier.getScale(P, 3); // The rims of the lids stay on the ball and the lips stay met, however far away.
  const rim = new Uint8Array(N); for (const v of LIP_RINGS[0]) rim[v] = 1; for (const e of [0, 1] as const) { const c = eyeCentre(REF, e); for (let v = 0; v < BODY_N; v++) if (Math.hypot(REF[v * 3] - c[0], REF[v * 3 + 1] - c[1], REF[v * 3 + 2] - c[2]) < er * 1.13 && REF[v * 3 + 2] > c[2] + er * 0.35) rim[v] = 1; }
  if (process.env.INFO) console.log('locked', rim.reduce((a, b) => a + b, 0));
  const cut = (src: Uint32Array, count: number, w: number, hold = true) => MeshoptSimplifier.simplifyWithAttributes(src, P, 3, attr, 5, [w / scale, w / scale, w / scale, w / scale, w / scale], hold ? rim : null, count * 3, 1, ['Regularize', 'LockBorder'])[0];
  // Faces keep more than their share: the head is thinned separately from the limbs.
  const isHead = (v: number) => HEADNESS[v] > 0.45, split = (a: ArrayLike<number>) => { const h: number[] = [], r: number[] = []; for (let t = 0; t < a.length; t += 3) (isHead(a[t]) && isHead(a[t + 1]) && isHead(a[t + 2]) ? h : r).push(a[t], a[t + 1], a[t + 2]); return [new Uint32Array(h), new Uint32Array(r)]; };
  const [h0, r00] = split(skinTris), r0 = cut(r00, 6900, 0.012), l0 = [...h0, ...r0], h1 = cut(h0, 2100, 0.007), r1 = cut(r0, 2200, 0.014), h2 = cut(h1, 1200, 0.004, false), r2 = cut(r1, 1150, 0.004);
  const lods = [re([...l0, ...teeth, ...tongue, ...lash]), re([...h1, ...r1, ...lash]), re([...h2, ...r2])].map((l, i) => new Uint32Array([...l, ...(i < 2 ? eyeTris : eyeTris.filter((_, t) => Math.floor(t / 3) % (bi0.length / 3) < SEG * 7))]));

  /* Everything that makes one person differ from another. */
  const morphs: Human['morphs'] = {}, bodies: Human['bodies'] = {}, still = (): P3[] => [[0, 0, 0], [0, 0, 0]];
  for (const sex of ['m', 'f'] as Sex[]) for (const b of BUILDS) {
    const q = body(sex, b), d = q.p.map((v, i) => v - REF[i]) as Float32Array, f = frame(q.p); if (sex + b !== 'mathletic') morphs[`body-${sex}-${b}`] = pick(d, eyeMove(REF, d), -1);
    // Soles on the ground in the rest pose, legs together under the hips.
    const sole = Math.min(...[f.rest[B.footL][1] - f.native[B.footL][1], f.rest[B.footR][1] - f.native[B.footR][1]]); bodies[`${sex}-${b}`] = { k: (q.k * er) / er, size: q.size, native: new Float32Array(f.native.flat()), rest: new Float32Array(f.rest.map((r, i) => [r[0] - (ARMS.has(i) ? Math.sign(r[0]) * (sex === 'm' ? 0.019 : 0.012) : 0), r[1] - sole, r[2]]).flat()), R: new Float32Array(f.R.flat()) };
  }
  const KREF = body('m', 'athletic').k, sized = (d: Float32Array) => d.map(v => v * KREF) as Float32Array; // source size -> reference head size
  for (const sex of ['m', 'f'] as Sex[]) { FACES_LIB.forEach((f, i) => { const d = sized(faceDelta(sex, f)); morphs[`face-${sex}-${i}`] = pick(d, eyeMove(REF, d), 4e-5); }); const a = sized(settle(ex(AGE(sex)), sex)); morphs[`age-${sex}`] = pick(a, eyeMove(REF, a), 6e-5); }
  for (const slot in PICKS) for (const id in PICKS[slot]) { const d = sized(settle(ex(PICKS[slot][id]), 'm')); morphs[`${slot}-${id}`] = pick(d, eyeMove(REF, d), 4e-5); }
  for (const e in EXPRESSIONS) morphs[`x-${e}`] = pick(sized(EXPRESSIONS[e]()), still(), 5e-5);
  return { n, pos, nor, ao, mat, paint, bi, bw, lods, skin: re(SKIN_TRIS), morphs, bodies, eyes: S, eyeR: er, expr: Object.keys(EXPRESSIONS), picks: Object.fromEntries(Object.entries(PICKS).map(([k, v]) => [k, Object.keys(v)])), faces: FACES_LIB.length };
}
/** With the arms hanging the shoulders close in on the ribs; the model stands with them half raised. */
const ARMS = new Set(['uarm', 'dlt', 'elb', 'farm', 'ftw', 'hand', 'idx1', 'idx2', 'fin1', 'fin2', 'thumb', 'strR'].flatMap(n => [B[n + 'L'], B[n + 'R']]).filter(i => i !== undefined));
/** Where blood shows: nose, cheeks, ears, knuckles, elbows, knees. */
const flush = (() => {
  const g = (v: number, c: P3, r: number) => { const d = Math.hypot(REF[v * 3] - c[0], REF[v * 3 + 1] - c[1], REF[v * 3 + 2] - c[2]) / r; return Math.exp(-d * d); }, pts: [P3, number, number][] = [], at = (v: number): P3 => [REF[v * 3], REF[v * 3 + 1], REF[v * 3 + 2]], tip = at(5054), eye = eyeCentre(REF, 0); pts.push([tip, 0.016, 1]);
  for (const s of [1, -1]) { pts.push([[eye[0] * s * 1.25, eye[1] - 0.038, eye[2] - 0.0], 0.026, 0.6]); let ear = 0; for (let v = 0; v < BODY_N; v++) if (HEADNESS[v] > 0.9 && REF[v * 3] * s > REF[ear * 3] * s && Math.abs(REF[v * 3 + 1] - eye[1]) < 0.04) ear = v; pts.push([at(ear), 0.03, 0.9]); }
  for (const s of ['l', 'r']) { for (const f of [1, 2, 3, 4, 5]) for (const j of f === 1 ? [2, 3] : [1, 2, 3]) pts.push([mark(REF, `${s}-finger-${f}-${j}`), 0.012, j === 3 ? 0.35 : 0.65]); const e = mark(REF, s + '-elbow'), k = mark(REF, s + '-knee'); pts.push([[e[0] * 1.02, e[1] + 0.0, e[2] - 0.045], 0.03, 0.8], [[k[0], k[1] - 0.005, k[2] + 0.055], 0.045, 0.75]); }
  return (v: number) => Math.min(1, pts.reduce((a, [c, r, w]) => a + (Math.abs(REF[v * 3] - c[0]) < r * 3 ? w * g(v, c, r) : 0), 0));
})();
/** Lash strips: paint x runs along the lid, y from root to tip, z marks the upper lid. Each strip was modelled as a double row of quads. */
function lashPaint(at: Map<number, number>, paint: Uint8Array, pos: Float32Array) {
  const groups = PARTS.lash, byV = new Map<number, Set<number>>(); for (const [f, n] of groups) for (let i = f; i < f + n; i++) { const q = [0, 1, 2, 3].map(k => FACES[(i * 4 + k) * 2]); q.forEach((v, k) => { for (const w of [q[(k + 1) % 4], q[(k + 3) % 4]]) if (w !== v) (byV.get(v) ?? byV.set(v, new Set()).get(v)!).add(w); }); }
  const seen = new Set<number>(); for (const v0 of byV.keys()) {
    if (seen.has(v0)) continue; const q = [v0], comp: number[] = []; seen.add(v0); while (q.length) { const v = q.pop()!; comp.push(v); for (const w of byV.get(v)!) if (!seen.has(w)) { seen.add(w); q.push(w); } }
    const c = eyeCentre(REF, REF[v0 * 3] > 0 ? 0 : 1), r = (v: number) => Math.hypot(REF[v * 3] - c[0], REF[v * 3 + 1] - c[1], REF[v * 3 + 2] - c[2]), rs = comp.map(r), lo = Math.min(...rs), hi = Math.max(...rs), xs = comp.map(v => REF[v * 3] * Math.sign(c[0])), x0 = Math.min(...xs), x1 = Math.max(...xs), my = comp.reduce((a, v) => a + REF[v * 3 + 1], 0) / comp.length;
    comp.forEach((v, i) => { const o = at.get(v)! * 3, t = (rs[i] - lo) / (hi - lo), up = my > c[1] - 0.003; if (up) { /* longer, with a curl */ for (let k = 0; k < 3; k++) pos[o + k] += (REF[v * 3 + k] - c[k]) * 0.16 * t; pos[o + 1] += 0.0022 * t * t; } paint[o] = ((xs[i] - x0) / (x1 - x0)) * 255; paint[o + 1] = ((rs[i] - lo) / (hi - lo)) * 255; paint[o + 2] = up ? 255 : 0; });
  }
}
void NB; void dials;
