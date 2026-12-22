// A pose is a flat vector of meaningful numbers, so any two poses blend linearly and discontinuities can be eased away generically.
// Space: metres and radians in the character's own frame (+z ahead, +x to their left, y up, ground at 0).
const NAMES = [
  // Whole body about the pelvis: flips, falls, slides.
  'rootX', 'rootY', 'rootZ', 'rootRX', 'rootRY', 'rootRZ',
  'hipX', 'hipY', 'hipZ', 'hipRX', 'hipRY', 'hipRZ',
  'spRX', 'spRY', 'spRZ', 'chRX', 'chRY', 'chRZ', 'hdRX', 'hdRY', 'hdRZ',
  // Arms hang at 0. F forward, A out to the side, T twist (elbow outwards), E elbow bend, W forearm roll (palm up/back), H wrist bend, C shoulder shrug, G grip 0..1, P point.
  'armFL', 'armAL', 'armTL', 'armEL', 'armWL', 'armHL', 'armCL', 'gripL', 'pointL',
  'armFR', 'armAR', 'armTR', 'armER', 'armWR', 'armHR', 'armCR', 'gripR', 'pointR',
  // Feet: ball of the foot; pitch + lifts the heel; yaw + turns out; space 0 = ground, 1 = rides with the tumbling body.
  'ftXL', 'ftYL', 'ftZL', 'ftPL', 'ftWL', 'ftRL', 'kneeL', 'plantL',
  'ftXR', 'ftYR', 'ftZR', 'ftPR', 'ftWR', 'ftRR', 'kneeR', 'plantR',
  'legSpace',
  // Face.
  'jaw', 'smile', 'browUp', 'browAng', 'squint', 'look', 'gazeX', 'gazeY', 'pout',
] as const;
export type PoseKey = (typeof NAMES)[number];
export const PK = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<PoseKey, number>;
export const NP = NAMES.length;
export type Pose = Float32Array;
export type Side = 'L' | 'R';
const ANGLES = new Set([PK.rootRX, PK.rootRY, PK.rootRZ]);

/** Resting human: weight slightly on the toes, knees and elbows never locked. */
export function restPose(p: Pose) {
  p.fill(0); const s = (k: PoseKey, v: number) => { p[PK[k]] = v; };
  for (const q of ['L', 'R'] as const) { const m = q === 'L' ? 1 : -1; s(`armA${q}`, 0.2); s(`armE${q}`, 0.32); s(`armF${q}`, 0.02); s(`grip${q}`, 0.22); s(`ftX${q}`, 0.135 * m); s(`ftZ${q}`, 0.1); s(`ftW${q}`, 0.17); s(`plant${q}`, 1); }
  s('hipY', -0.012); s('look', 1); s('hipRX', 0.03); s('chRX', -0.02); s('smile', 0.12);
}
export const set = (p: Pose, o: Partial<Record<PoseKey, number>>, w = 1) => { for (const k in o) { const i = PK[k as PoseKey]; p[i] += (o[k as PoseKey]! - p[i]) * w; } };
export const add = (p: Pose, o: Partial<Record<PoseKey, number>>, w = 1) => { for (const k in o) p[PK[k as PoseKey]] += o[k as PoseKey]! * w; };
export const mix = (a: Pose, b: Pose, w: number, out = a) => { for (let i = 0; i < NP; i++) out[i] = a[i] + (b[i] - a[i]) * w; };

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const wrapPi = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
/** 0 -> 1 -> 0 with the peak at m. */
export const hump = (a: number, m: number, b: number, v: number) => (v <= a || v >= b ? 0 : v < m ? ss(a, m, v) : 1 - ss(m, b, v));
/** Keyframed scalar: [time, value, time, value...], smooth between keys, with a Catmull-Rom feel so motion carries through. */
export function keys(t: number, k: readonly number[]): number {
  const n = k.length / 2; if (t <= k[0]) return k[1]; if (t >= k[(n - 1) * 2]) return k[n * 2 - 1];
  let i = 0; while (t > k[(i + 1) * 2]) i++;
  const T = (j: number) => k[clamp(j, 0, n - 1) * 2], V = (j: number) => k[clamp(j, 0, n - 1) * 2 + 1], t0 = T(i), t1 = T(i + 1), h = t1 - t0, u = (t - t0) / h;
  // Monotone tangents: no overshoot the author did not ask for.
  const sl = (j: number) => (V(j + 1) - V(j)) / Math.max(1e-6, T(j + 1) - T(j)), tan = (j: number) => { if (j <= 0 || j >= n - 1) return 0; const a = sl(j - 1), b = sl(j); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const a = tan(i) * h, b = tan(i + 1) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * V(i) + (u3 - 2 * u2 + u) * a + (3 * u2 - 2 * u3) * V(i + 1) + (u3 - u2) * b;
}
/** A clip is a set of keyed tracks. Times are 0..1 of the act unless stated. */
export type Clip = Partial<Record<PoseKey, readonly number[]>>;
export const playClip = (p: Pose, c: Clip, t: number, w = 1) => { for (const k in c) { const i = PK[k as PoseKey]; p[i] += (keys(t, c[k as PoseKey]!) - p[i]) * w; } };
/** The same clip performed on the other side. */
const flipKey = (k: string) => (/(L|R)$/.test(k) && !/^(hip|sp|ch|hd|root)R$/.test(k) ? k.slice(0, -1) + (k.endsWith('L') ? 'R' : 'L') : k);
const NEG = new Set(['rootX', 'rootRY', 'rootRZ', 'hipX', 'hipRY', 'hipRZ', 'spRY', 'spRZ', 'chRY', 'chRZ', 'hdRY', 'hdRZ', 'gazeX', 'ftXL', 'ftXR']);
const MIR = NAMES.map((n, i) => ({ to: PK[flipKey(n) as PoseKey] ?? i, neg: NEG.has(n) ? -1 : 1 }));
export function mirrorPose(p: Pose, tmp: Pose) { tmp.set(p); for (let i = 0; i < NP; i++) p[MIR[i].to] = tmp[i] * MIR[i].neg; }

const clipCache = new WeakMap<Clip, Clip>();
export function mirrorClip(c: Clip): Clip { let o = clipCache.get(c); if (!o) { o = {}; for (const k in c) { const n = flipKey(k) as PoseKey, v = c[k as PoseKey]!; o[n] = NEG.has(k) ? v.map((q, i) => (i & 1 ? -q : q)) : v; } clipCache.set(c, o); } return o; }
/** Everything but the feet: those have their own continuity in feet.ts. */
const FEET0 = PK.ftXL, FEET1 = PK.plantR;

/** Inertial blending: when the source of motion changes, remember the jump and let it decay instead of cross-fading two clips. */
export class Inertia {
  private off = new Float32Array(NP); private vel = new Float32Array(NP); private last = new Float32Array(NP); private lastV = new Float32Array(NP); private left = 0; private dur = 0.001; private primed = false;
  /** Call when the generator switches; dur in seconds. */
  kick(dur: number) { this.left = this.dur = dur; this.pending = true; }
  private pending = false;
  reset() { this.left = 0; this.pending = false; this.primed = false; }
  apply(p: Pose, dt: number) {
    if (this.pending && this.primed) { for (let i = 0; i < NP; i++) { let d = this.last[i] - p[i]; if (ANGLES.has(i)) d = wrapPi(d); this.off[i] = d; this.vel[i] = this.lastV[i] * 0.5; } }
    this.pending = false;
    if (this.left > 0) { this.left = Math.max(0, this.left - dt); const u = 1 - this.left / this.dur, w = 1 - u * u * u * (u * (6 * u - 15) + 10), t = this.dur - this.left, e = t * (1 - u) * (1 - u); for (let i = 0; i < NP; i++) if (i < FEET0 || i > FEET1) p[i] += this.off[i] * w + this.vel[i] * e; }
    if (dt > 0) for (let i = 0; i < NP; i++) { const v = (p[i] - this.last[i]) / dt; this.lastV[i] = this.primed ? clamp(v, -12, 12) : 0; }
    this.last.set(p); this.primed = true;
  }
}
