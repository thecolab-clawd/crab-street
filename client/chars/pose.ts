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
  // Hands with somewhere to be: wrist target in the character's own frame, and how much it counts (0 leaves the arm to the angles above, which then only steer the elbow).
  'hXL', 'hYL', 'hZL', 'hIL', 'hXR', 'hYR', 'hZR', 'hIR',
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
const NEG = new Set(['rootX', 'rootRY', 'rootRZ', 'hipX', 'hipRY', 'hipRZ', 'spRY', 'spRZ', 'chRY', 'chRZ', 'hdRY', 'hdRZ', 'gazeX', 'ftXL', 'ftXR', 'hXL', 'hXR']);
const MIR = NAMES.map((n, i) => ({ to: PK[flipKey(n) as PoseKey] ?? i, neg: NEG.has(n) ? -1 : 1 }));
export function mirrorPose(p: Pose, tmp: Pose) { tmp.set(p); for (let i = 0; i < NP; i++) p[MIR[i].to] = tmp[i] * MIR[i].neg; }

const clipCache = new WeakMap<Clip, Clip>();
export function mirrorClip(c: Clip): Clip { let o = clipCache.get(c); if (!o) { o = {}; for (const k in c) { const n = flipKey(k) as PoseKey, v = c[k as PoseKey]!; o[n] = NEG.has(k) ? v.map((q, i) => (i & 1 ? -q : q)) : v; } clipCache.set(c, o); } return o; }
/** Everything but the feet: those have their own continuity in feet.ts. */
const FEET0 = PK.ftXL, FEET1 = PK.plantR, TRUNK = [PK.rootY, PK.rootRX, PK.rootRZ, PK.hipY, PK.hipRX, PK.hipRZ], HANDS = [PK.hXL, PK.hXR];

/** The shortest stretch of time a speed can be read from. */
const LONG = 1 / 250;
/** Inertial blending. When the source of motion changes, the body carries on with the speed it had and the difference dies away; the new motion plays at full strength from its first frame. */
export class Inertia {
  private off = new Float32Array(NP); private vel = new Float32Array(NP); private last = new Float32Array(NP); private lastV = new Float32Array(NP); private raw = new Float32Array(NP); private w = 0; private t = -1; private pending = 0; private primed = false; private seen = 0; private held = 0; private from = new Float32Array(NP);
  /** Call when the generator switches. dur: seconds until nothing of the old motion is left to see. */
  kick(dur: number) { this.pending = Math.max(0.02, dur); }
  reset() { this.t = -1; this.pending = 0; this.primed = false; }
  apply(p: Pose, dt: number) {
    const real = dt; if (this.pending && this.primed) {
      for (const h of HANDS) { if (this.last[h + 3] < 0.04) for (let k = 0; k < 3; k++) { this.last[h + k] = p[h + k]; this.lastV[h + k] = 0; } else if (p[h + 3] < 0.04) for (let k = 0; k < 3; k++) p[h + k] = this.last[h + k]; }
      this.raw.set(p); this.w = 5.5 / this.pending; this.t = 0; this.seen = 0;
      for (let i = 0; i < NP; i++) { let d = this.last[i] + this.lastV[i] * dt - p[i]; if (ANGLES.has(i)) d = wrapPi(d); this.off[i] = d; this.vel[i] = 0; }
    } else if (this.t >= 0 && dt > 0) {
      // The next frames show how fast the new motion goes; only then is the difference in speed known. The game all but stops time on a goal
      // or a hard knock: a hair's breadth over a sliver of a second reads as 25 m/s, so nothing is measured until enough time has gone by.
      this.seen += dt; const ready = this.t === 0 && this.seen >= LONG; if (this.t === 0 && !ready) dt = 0;
      if (ready) for (let i = 0; i < NP; i++) this.vel[i] = this.lastV[i] - clamp((p[i] - this.raw[i]) / this.seen, -25, 25);
      // Speed carried over may bring the trunk to its new place, never past it: somebody caught mid-fall by a goal went on through the floor.
      if (ready) for (const i of TRUNK) { const o = this.off[i], m = -this.w * o; this.vel[i] = o >= 0 ? Math.max(this.vel[i], m) : Math.min(this.vel[i], m); if ((i === PK.rootY || i === PK.hipY) && o < 0) this.vel[i] = Math.max(0, this.vel[i]); }
      this.t += dt; if (this.t * this.w > 9) this.t = -1;
    }
    this.pending = 0;
    if (this.t >= 0) { const t = this.t, w = this.w, e = Math.exp(-w * t); for (let i = 0; i < NP; i++) if (i < FEET0 || i > FEET1) p[i] += (this.off[i] + (this.vel[i] + w * this.off[i]) * t) * e; for (const h of HANDS) p[h + 3] = clamp(p[h + 3]); }
    if (!this.primed) { this.from.set(p); this.held = 0; this.lastV.fill(0); } else if (real > 0 && (this.held += real) >= LONG) { for (let i = 0; i < NP; i++) this.lastV[i] = clamp((p[i] - this.from[i]) / this.held, -25, 25); this.from.set(p); this.held = 0; }
    this.last.set(p); this.primed = true;
  }
}
/** Follow-through: arms, neck and shoulders hang off the trunk on soft springs, so they start late, overshoot and settle. */
const SOFT: [number, number][] = [...(['L', 'R'] as const).flatMap(s => ([['armF', 1], ['armA', 1], ['armT', 1], ['armE', 1.15], ['armW', 1.2], ['armH', 0.75], ['armC', 1]] as const).map(([k, f]) => [PK[`${k}${s}` as PoseKey], f] as [number, number])), [PK.hdRZ, 1.1], [PK.chRZ, 1.5], [PK.chRY, 1.7]];
export class Follow {
  private y = new Float32Array(SOFT.length); private v = new Float32Array(SOFT.length); private x = new Float32Array(SOFT.length); private live = false;
  reset() { this.live = false; }
  /** f: cycles a second of the spring; z: damping, under 1 overshoots. */
  apply(p: Pose, dt: number, f: number, z: number) {
    if (!this.live) { SOFT.forEach(([i], k) => { this.y[k] = this.x[k] = p[i]; this.v[k] = 0; }); this.live = true; return; }
    if (dt <= 0) { SOFT.forEach(([i], k) => { p[i] = this.y[k]; }); return; }
    const n = dt > 0.02 ? 3 : 1, h = Math.min(dt, 0.05) / n;
    SOFT.forEach(([i, m], k) => {
      const w = TAU * f * m, k1 = (2 * z) / w, k2 = Math.max(1 / (w * w), h * h * 0.5 + (h * k1) * 0.5, h * k1), k3 = 0.9 * z / w, x1 = p[i], xd = clamp((x1 - this.x[k]) / Math.min(dt, 0.05), -30, 30); this.x[k] = x1;
      for (let j = 0; j < n; j++) { this.y[k] += h * this.v[k]; this.v[k] += (h * (x1 + k3 * xd - this.y[k] - k1 * this.v[k])) / k2; } p[i] = this.y[k];
    });
  }
}
/** Settles on 1 after going past it: s is how far past. */
export const over = (a: number, b: number, v: number, s = 1.4) => { const t = clamp((v - a) / (b - a)) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };
/** Slow to start, then there: a whip. */
export const snap = (a: number, b: number, v: number, k = 3) => Math.pow(clamp((v - a) / (b - a)), k);
