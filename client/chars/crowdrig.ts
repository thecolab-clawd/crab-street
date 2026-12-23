// The spectators' skeleton: sixteen bones out of the players' sixty, and a small solver that puts a person together from where the pelvis, hands and feet are.
// Written for hundreds of people a frame: numbers in, numbers out, nothing allocated.
export const CROWD_BONES = ['hips', 'spine', 'chest', 'head', 'uarmL', 'uarmR', 'farmL', 'farmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
const at = (n: string) => CROWD_BONES.indexOf(n);
/** Where the weight of one of the players' bones goes. */
export function crowdBone(n: string): [number, number][] {
  const s = /[LR]$/.test(n) ? n.slice(-1) : '', k = s ? n.slice(0, -1) : n, one = (q: string): [number, number][] => [[at(q), 1]], two = (a: string, b: string): [number, number][] => [[at(a), 0.5], [at(b), 0.5]];
  if (k === 'hips' || k === 'hem' || k === 'tail') return one('hips'); if (k === 'spine') return one('spine'); if (k === 'chest' || k === 'clav' || k === 'str' || k === 'pend') return one('chest'); if (k === 'neck') return two('chest', 'head');
  if (k === 'dlt') return two('chest', 'uarm' + s); if (k === 'elb') return two('uarm' + s, 'farm' + s); if (k === 'grn') return two('hips', 'thigh' + s); if (k === 'kne') return two('thigh' + s, 'shin' + s); if (k === 'ftw') return one('farm' + s); if (k === 'toe') return one('foot' + s);
  if (/^(hand|idx1|idx2|fin1|fin2|thumb)$/.test(k)) return one('hand' + s); if (/^(uarm|farm|thigh|shin|foot)$/.test(k)) return one(k + s); return one('head');
}

/** A way of being: metres and radians in the person's own frame, x to his left, z ahead, y from the floor. Hands are given from the middle of the chest, so they go where it goes. */
export const K = { px: 0, py: 1, pz: 2, pitch: 3, yaw: 4, roll: 5, spine: 6, twist: 7, side: 8, hdX: 9, hdY: 10, hdZ: 11, lx: 12, ly: 13, lz: 14, rx: 15, ry: 16, rz: 17, lp: 18, rp: 19, flx: 20, fly: 21, flz: 22, frx: 23, fry: 24, frz: 25, lh: 26, rh: 27 } as const;
export const NK = 28;
const M = new Float64Array(16 * 12), pole = [0, 0, 0], d = [0, 0, 0], u = [0, 0, 0], f = [0, 0, 0], n = [0, 0, 0], m = [0, 0, 0];
/** Turn by yaw, then pitch, then roll, on top of a parent. */
function local(o: number, p: number, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const a = cy * cz + sy * sx * sz, b = -cy * sz + sy * sx * cz, c = sy * cx, e = cx * sz, g = cx * cz, h = -sx, i = -sy * cz + cy * sx * sz, j = sy * sz + cy * sx * cz, k = cy * cx;
  if (p < 0) { M[o] = a; M[o + 1] = b; M[o + 2] = c; M[o + 3] = x; M[o + 4] = e; M[o + 5] = g; M[o + 6] = h; M[o + 7] = y; M[o + 8] = i; M[o + 9] = j; M[o + 10] = k; M[o + 11] = z; return; }
  for (let r = 0; r < 12; r += 4) { const A = M[p + r], D = M[p + r + 1], C = M[p + r + 2]; M[o + r] = A * a + D * e + C * i; M[o + r + 1] = A * b + D * g + C * j; M[o + r + 2] = A * c + D * h + C * k; M[o + r + 3] = A * x + D * y + C * z + M[p + r + 3]; }
}
const unit = (v: number[]) => { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return l; };
const cross = (o: number[], a: number[], b: number[]) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; };
/** Turns the bone that ran along a at rest, hinge h, to run along b with hinge k. */
function aim(o: number, a: number[], h: number[], b: number[], k: number[], x: number, y: number, z: number) {
  const ax = a[1] * h[2] - a[2] * h[1], ay = a[2] * h[0] - a[0] * h[2], az = a[0] * h[1] - a[1] * h[0], bx = b[1] * k[2] - b[2] * k[1], by = b[2] * k[0] - b[0] * k[2], bz = b[0] * k[1] - b[1] * k[0], T = [bx, by, bz], P = [x, y, z];
  for (let r = 0; r < 3; r++) { M[o + r * 4] = b[r] * a[0] + k[r] * h[0] + T[r] * ax; M[o + r * 4 + 1] = b[r] * a[1] + k[r] * h[1] + T[r] * ay; M[o + r * 4 + 2] = b[r] * a[2] + k[r] * h[2] + T[r] * az; M[o + r * 4 + 3] = P[r]; }
}
export class CrowdBody {
  private a: number[] = []; private b: number[] = []; private ua: number[][] = []; private ub: number[][] = []; private ha: number[][] = []; private hb: number[][] = [];
  /** Hip joint to sole. */ readonly tall: number; readonly shoulder: number; readonly eye: number; readonly hipX: number;
  constructor(readonly J: number[]) {
    const g = (i: number, k: number) => J[i * 3 + k], v = (i: number, j: number) => [0, 1, 2].map(k => g(j, k) - g(i, k));
    for (const [r, s, t, fwd] of [[4, 6, 8, 1], [5, 7, 9, 1], [10, 12, 14, -1], [11, 13, 15, -1]] as const) { const p = v(r, s), q = v(s, t); this.a.push(unit(p)); this.b.push(unit(q)); this.ua.push(p); this.ub.push(q); const h1 = [0, 0, 0], h2 = [0, 0, 0]; cross(h1, p, [0, 0, fwd]); unit(h1); cross(h2, q, [0, 0, fwd]); unit(h2); this.ha.push(h1); this.hb.push(h2); }
    this.tall = g(10, 1); this.shoulder = g(4, 1); this.eye = g(3, 1) + 0.14; this.hipX = g(10, 0);
  }
  private limb(i: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, up: number, lo: number) {
    const A = this.a[i], C = this.b[i]; d[0] = tx - x; d[1] = ty - y; d[2] = tz - z; let L = unit(d); const min = Math.sqrt(A * A + C * C - 1.7 * A * C); L = Math.max(min, Math.min((A + C) * 0.996, L)); const k = pole[0] * d[0] + pole[1] * d[1] + pole[2] * d[2]; pole[0] -= d[0] * k; pole[1] -= d[1] * k; pole[2] -= d[2] * k; unit(pole);
    const c = Math.max(-1, Math.min(1, (A * A + L * L - C * C) / (2 * A * L))), s = Math.sqrt(1 - c * c); for (let q = 0; q < 3; q++) u[q] = d[q] * c + pole[q] * s; const kx = x + u[0] * A, ky = y + u[1] * A, kz = z + u[2] * A; f[0] = x + d[0] * L - kx; f[1] = y + d[1] * L - ky; f[2] = z + d[2] * L - kz; unit(f); cross(n, pole, d); unit(n); m[0] = kx + f[0] * C; m[1] = ky + f[1] * C; m[2] = kz + f[2] * C;
    aim(up * 12, this.ua[i], this.ha[i], u, n, x, y, z); aim(lo * 12, this.ub[i], this.hb[i], f, n, kx, ky, kz);
  }
  /** Where a point in the person's own frame lies from the middle of the chest, after a solve. */
  toChest(x: number, y: number, z: number, o: number[]) { const a = x - M[27], b = y - M[31], c = z - M[35]; o[0] = M[24] * a + M[28] * b + M[32] * c; o[1] = M[25] * a + M[29] * b + M[33] * c - 0.13; o[2] = M[26] * a + M[30] * b + M[34] * c; return o; }
  /** Fills sixteen 3x4 matrices (rows) that take the rest pose to this one. */
  solve(p: Float32Array, o: number, out: Float32Array, at0: number) {
    const J = this.J, j = (i: number, k: number) => J[i * 3 + k], q = (k: number) => p[o + k];
    local(0, -1, q(0), q(1) + j(0, 1) - j(10, 1), q(2), q(3), q(4), q(5)); local(12, 0, j(1, 0) - j(0, 0), j(1, 1) - j(0, 1), j(1, 2) - j(0, 2), q(6) * 0.5, q(7) * 0.45, q(8) * 0.5); local(24, 12, j(2, 0) - j(1, 0), j(2, 1) - j(1, 1), j(2, 2) - j(1, 2), q(6) * 0.5, q(7) * 0.55, q(8) * 0.5); local(36, 24, j(3, 0) - j(2, 0), j(3, 1) - j(2, 1), j(3, 2) - j(2, 2), q(9), q(10), q(11));
    for (const s of [0, 1]) {
      const g = s ? -1 : 1, up = 4 + s, C = 24, x = j(up, 0) - j(2, 0), y = j(up, 1) - j(2, 1) + 0.035 * Math.max(0, Math.min(1.6, q(13 + s * 3) * 2)) - 0.012, z = j(up, 2) - j(2, 2), hx = q(12 + s * 3), hy = q(13 + s * 3) + 0.13, hz = q(14 + s * 3), w = q(18 + s);
      const T = (r: number, a: number, b: number, c: number) => M[C + r] * a + M[C + r + 1] * b + M[C + r + 2] * c, px = g * (0.35 + w), py = -0.75 + 0.6 * w, pz = -0.5; pole[0] = T(0, px, py, pz); pole[1] = T(4, px, py, pz); pole[2] = T(8, px, py, pz);
      this.limb(s, T(0, x, y, z) + M[27], T(4, x, y, z) + M[31], T(8, x, y, z) + M[35], T(0, hx, hy, hz) + M[27], T(4, hx, hy, hz) + M[31], T(8, hx, hy, hz) + M[35], up, 6 + s);
      // The hand carries on from the forearm, bent at the wrist by lh or rh.
      const F = (6 + s) * 12, H = (8 + s) * 12, b = q(26 + s), cb = Math.cos(b), sb = Math.sin(b), ax = this.hb[s]; const vx = ax[0], vy = ax[1], vz = ax[2], t = 1 - cb, R = [t * vx * vx + cb, t * vx * vy - sb * vz, t * vx * vz + sb * vy, t * vx * vy + sb * vz, t * vy * vy + cb, t * vy * vz - sb * vx, t * vx * vz - sb * vy, t * vy * vz + sb * vx, t * vz * vz + cb];
      for (let r = 0; r < 12; r += 4) { const A = M[F + r], D = M[F + r + 1], E = M[F + r + 2]; M[H + r] = A * R[0] + D * R[3] + E * R[6]; M[H + r + 1] = A * R[1] + D * R[4] + E * R[7]; M[H + r + 2] = A * R[2] + D * R[5] + E * R[8]; } M[H + 3] = m[0]; M[H + 7] = m[1]; M[H + 11] = m[2];
      const lx = j(10 + s, 0) - j(0, 0), ly = j(10 + s, 1) - j(0, 1), lz = j(10 + s, 2) - j(0, 2), O = 20 + s * 3, fx = q(O), fy = q(O + 1) + j(14 + s, 1), fz = q(O + 2); pole[0] = g * 0.22 + fx * 0.4; pole[1] = 0.25; pole[2] = 1;
      this.limb(2 + s, M[0] * lx + M[1] * ly + M[2] * lz + M[3], M[4] * lx + M[5] * ly + M[6] * lz + M[7], M[8] * lx + M[9] * ly + M[10] * lz + M[11], fx, fy, fz, 10 + s, 12 + s); local((14 + s) * 12, -1, m[0], m[1], m[2], Math.min(0.5, Math.max(0, q(O + 1) * 3)), g * 0.2, 0);
    }
    for (let i = 0; i < 16; i++) for (let r = 0; r < 3; r++) { const a = i * 12 + r * 4, b = at0 + a; out[b] = M[a]; out[b + 1] = M[a + 1]; out[b + 2] = M[a + 2]; out[b + 3] = M[a + 3] - M[a] * j(i, 0) - M[a + 1] * j(i, 1) - M[a + 2] * j(i, 2); }
  }
}
