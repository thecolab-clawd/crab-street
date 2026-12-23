// Offline cloth: position-based dynamics on a coarse sheet, against the body. Coarse on purpose: a handful of broad folds, then subdivision.
import type { Sdf } from './sdf.ts';
import { clamp } from './sdf.ts';
import type { Sheet } from './sheet.ts';

/** Distance field sampled on demand and interpolated: a few hundred steps against the raw sculpt would take minutes. */
export function lazyField(f: Sdf, cell = 0.007): { d: Sdf; g: (x: number, y: number, z: number, out: number[]) => number } {
  const N = 220, H = 300, D = 110, ox = -N * cell / 2, oy = -0.03, oz = -D * cell / 2, a = new Float32Array(N * H * D).fill(NaN);
  const at = (i: number, j: number, k: number) => { i = i < 0 ? 0 : i >= N ? N - 1 : i; j = j < 0 ? 0 : j >= H ? H - 1 : j; k = k < 0 ? 0 : k >= D ? D - 1 : k; const q = i + N * (j + H * k); let v = a[q]; if (v !== v) v = a[q] = f(ox + i * cell, oy + j * cell, oz + k * cell); return v; };
  const g = (x: number, y: number, z: number, o: number[]) => {
    const X = (x - ox) / cell, Y = (y - oy) / cell, Z = (z - oz) / cell, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = X - i, v = Y - j, w = Z - k;
    const c000 = at(i, j, k), c100 = at(i + 1, j, k), c010 = at(i, j + 1, k), c110 = at(i + 1, j + 1, k), c001 = at(i, j, k + 1), c101 = at(i + 1, j, k + 1), c011 = at(i, j + 1, k + 1), c111 = at(i + 1, j + 1, k + 1);
    const a00 = c000 + (c100 - c000) * u, a10 = c010 + (c110 - c010) * u, a01 = c001 + (c101 - c001) * u, a11 = c011 + (c111 - c011) * u, b0 = a00 + (a10 - a00) * v, b1 = a01 + (a11 - a01) * v;
    o[0] = ((c100 - c000) * (1 - v) + (c110 - c010) * v) * (1 - w) + ((c101 - c001) * (1 - v) + (c111 - c011) * v) * w; o[1] = (a10 - a00) * (1 - w) + (a11 - a01) * w; o[2] = b1 - b0; const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return b0 + (b1 - b0) * w;
  };
  const t = [0, 0, 0]; return { d: (x, y, z) => g(x, y, z, t), g };
}
export type Field = ReturnType<typeof lazyField>;
export interface Drape {
  body: Field;
  gap: (x: number, y: number, z: number) => number;               // how far off the body the cloth rests
  pull?: (x: number, y: number, z: number) => [number, number, number];  // gravity where this bit of cloth will really hang
  ease?: (x: number, y: number, z: number) => { t: [number, number, number]; along: number; round: number }; // extra cloth: along the limb, and round it
  pin?: (x: number, y: number, z: number) => number;              // 0 free .. 1 fixed where it was cut
  firm?: (x: number, y: number, z: number) => number;             // 1 where the cloth is doubled and stitched: a hem hangs level, it does not curl
  bend?: number; steps?: number; grip?: number; keep?: number; split?: number; // split: below this height each leg stays on its own side
}
export function drape(s: Sheet, o: Drape): Sheet {
  const n = s.p.length / 3, r = s.r, p = s.p.slice(), v = new Float64Array(n * 3), prev = new Float64Array(n * 3), G = new Float64Array(n * 3), pin = new Float64Array(n), gap = new Float64Array(n), side = new Int8Array(n);
  const em = new Map<number, number>(), A: number[] = [], K: number[] = [], bendK = o.bend ?? 0.12;
  const link = (a: number, b: number, k: number) => { A.push(a, b); K.push(k); };
  for (let t = 0; t < s.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = s.idx[t + k], b = s.idx[t + (k + 1) % 3], c = s.idx[t + (k + 2) % 3], q = a < b ? a * 1e7 + b : b * 1e7 + a, h = em.get(q); if (h === undefined) { em.set(q, c); link(a, b, 1); } else if (h !== c) link(h, c, o.firm ? Math.max(bendK, 0.9 * Math.min(o.firm(r[h * 3], r[h * 3 + 1], r[h * 3 + 2]), o.firm(r[c * 3], r[c * 3 + 1], r[c * 3 + 2]))) : bendK); }
  const m = K.length, L = new Float64Array(m), ia = new Uint32Array(A), kk = new Float64Array(K);
  for (let e = 0; e < m; e++) {
    const a = ia[e * 2] * 3, b = ia[e * 2 + 1] * 3, dx = r[b] - r[a], dy = r[b + 1] - r[a + 1], dz = r[b + 2] - r[a + 2]; let l = Math.hypot(dx, dy, dz);
    if (o.ease) { const q = o.ease((r[a] + r[b]) / 2, (r[a + 1] + r[b + 1]) / 2, (r[a + 2] + r[b + 2]) / 2), d = dx * q.t[0] + dy * q.t[1] + dz * q.t[2], x2 = Math.max(0, l * l - d * d); l = Math.sqrt(q.along * q.along * d * d + q.round * q.round * x2); }
    L[e] = l;
  }
  for (let i = 0; i < n; i++) { const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2], g = o.pull?.(x, y, z) ?? [0, -1, 0]; G.set(g, i * 3); pin[i] = o.pin?.(x, y, z) ?? 0; gap[i] = o.gap(x, y, z); side[i] = Math.sign(x);
    // A breath of unevenness, or a perfectly regular sheet never decides which way to fold.
    if (pin[i] < 0.5) { const q = Math.sin(x * 91 + y * 57) * Math.cos(z * 73 - y * 41) * 0.0012; p[i * 3] += q; p[i * 3 + 2] += q; } }
  const steps = o.steps ?? 220, h = 1 / 60, grip = o.grip ?? 0.35, nrm = [0, 0, 0], keep = o.keep ?? 0;
  for (let st = 0; st < steps; st++) {
    const damp = st < steps * 0.6 ? 0.97 : 0.88; prev.set(p);
    for (let i = 0; i < n * 3; i++) { v[i] = (v[i] + G[i] * 1.6 * h) * damp; p[i] += clamp(v[i] * h, -0.012, 0.012); }
    for (let it = 0; it < 14; it++) {
      for (let e0 = 0; e0 < m; e0++) {
        const e = it & 1 ? m - 1 - e0 : e0, a = ia[e * 2], b = ia[e * 2 + 1], wa = 1 - pin[a], wb = 1 - pin[b], w = wa + wb; if (w <= 0) continue; const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, c = kk[e] * (l - L[e]) / (l * w);
        p[i] += dx * c * wa; p[i + 1] += dy * c * wa; p[i + 2] += dz * c * wa; p[j] -= dx * c * wb; p[j + 1] -= dy * c * wb; p[j + 2] -= dz * c * wb;
      }
      if (it % 3 === 0 || it === 13) for (let i = 0; i < n; i++) {
        const q = i * 3, d = o.body.g(p[q], p[q + 1], p[q + 2], nrm) - gap[i];
        if (d < 0) { p[q] -= nrm[0] * d; p[q + 1] -= nrm[1] * d; p[q + 2] -= nrm[2] * d; if (it === 13) { const mx = p[q] - prev[q], my = p[q + 1] - prev[q + 1], mz = p[q + 2] - prev[q + 2], k = mx * nrm[0] + my * nrm[1] + mz * nrm[2]; p[q] -= (mx - k * nrm[0]) * grip; p[q + 1] -= (my - k * nrm[1]) * grip; p[q + 2] -= (mz - k * nrm[2]) * grip; } }
        if (o.split && side[i] && r[q + 1] < o.split && p[q] * side[i] < 0.004) p[q] = 0.004 * side[i];
      }
      for (let i = 0; i < n; i++) if (pin[i] > 0) for (let k = 0; k < 3; k++) p[i * 3 + k] += (r[i * 3 + k] - p[i * 3 + k]) * pin[i];
    }
    // keep: a hint of memory of the cut shape, for crisp garments.
    if (keep) for (let i = 0; i < n * 3; i++) p[i] += (r[i] - p[i]) * keep;
    for (let i = 0; i < n * 3; i++) v[i] = (p[i] - prev[i]) / h;
  }
  if (process.env.SIM_LOG) { let mx = 0, av = 0, c = 0; for (let e = 0; e < m; e++) if (kk[e] === 1) { const a = ia[e * 2] * 3, b = ia[e * 2 + 1] * 3, q = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]) / L[e] - 1; av += q; c++; mx = Math.max(mx, q); } let sp = 0; for (const q of v) sp = Math.max(sp, Math.abs(q)); console.log(`   drape ${n} v, stretch mean ${(av / c * 100).toFixed(1)}% max ${(mx * 100).toFixed(0)}%, still moving ${(sp * 1000).toFixed(0)} mm/s`); }
  return { ...s, p };
}

/** Occlusion by short rays against the finished triangles and the body: sees folds, cuffs, collars and layers alike. */
export function rayAO(pos: Float32Array, nor: Float32Array, idx: Uint32Array, body: Field | null, far = 0.085): Float32Array {
  const C = 0.02, key = (i: number, j: number, k: number) => (i + 256) + 512 * ((j + 256) + 512 * (k + 256)), bins = new Map<number, number[]>(), n = pos.length / 3, F = Math.floor;
  for (let t = 0; t < idx.length; t += 3) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { const v = pos[idx[t + k] * 3 + q]; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; } for (let i = F(lo[0] / C); i <= F(hi[0] / C); i++) for (let j = F(lo[1] / C); j <= F(hi[1] / C); j++) for (let k = F(lo[2] / C); k <= F(hi[2] / C); k++) { const q = key(i, j, k), b = bins.get(q); if (b) b.push(t); else bins.set(q, [t]); } }
  const RAYS = 28, dirs = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, a = i * 2.399963, r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; }), out = new Float32Array(n), mark = new Int32Array(idx.length / 3).fill(-1); let ray = 0;
  for (let v = 0; v < n; v++) {
    const nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2], ax = Math.abs(nx) < 0.7 ? 1 : 0, ay = 1 - ax; let tx = ay * nz, ty = -ax * nz, tz = ax * ny - ay * nx; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, ox = pos[v * 3] + nx * 0.0014, oy = pos[v * 3 + 1] + ny * 0.0014, oz = pos[v * 3 + 2] + nz * 0.0014; let occ = 0;
    for (const [a, b, c] of dirs) {
      const dx = tx * a + bx * b + nx * c, dy = ty * a + by * b + ny * c, dz = tz * a + bz * b + nz * c; ray++; let hit = far;
      if (body) for (let s = 0.012; s < hit; s += 0.018) if (body.d(ox + dx * s, oy + dy * s, oz + dz * s) < 0) { hit = s; break; }
      for (let s = 0; s <= hit + C; s += C * 0.5) {
        const b = bins.get(key(F((ox + dx * s) / C), F((oy + dy * s) / C), F((oz + dz * s) / C))); if (!b) continue;
        for (const t of b) { if (mark[t / 3] === ray) continue; mark[t / 3] = ray; const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3, e1x = pos[j] - pos[i], e1y = pos[j + 1] - pos[i + 1], e1z = pos[j + 2] - pos[i + 2], e2x = pos[k] - pos[i], e2y = pos[k + 1] - pos[i + 1], e2z = pos[k + 2] - pos[i + 2], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const inv = 1 / det, sx = ox - pos[i], sy = oy - pos[i + 1], sz = oz - pos[i + 2], u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) continue; const d = (e2x * qx + e2y * qy + e2z * qz) * inv; if (d > 0.0004 && d < hit) hit = d; }
      }
      occ += 1 - Math.sqrt(hit / far);
    }
    out[v] = Math.max(0, 1 - 0.95 * occ / RAYS);
  }
  return out;
}
