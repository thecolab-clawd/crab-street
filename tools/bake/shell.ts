// Fast questions about a pile of triangles: what is straight out from here, how far is the nearest edge, how far is the surface and on which side.
export class Shell {
  private bins = new Map<number, number[]>(); private rim: number[] = [];
  constructor(readonly pos: ArrayLike<number>, readonly idx: ArrayLike<number>, readonly C = 0.02, nor?: Float32Array) {
    const em = new Map<string, number>(), F = Math.floor, id = (v: number) => `${Math.round(pos[v * 3] * 2e4)},${Math.round(pos[v * 3 + 1] * 2e4)},${Math.round(pos[v * 3 + 2] * 2e4)}`, ids = new Map<number, string>(), name = (v: number) => ids.get(v) ?? (ids.set(v, id(v)), ids.get(v)!);
    for (let t = 0; t < idx.length; t += 3) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let k = 0; k < 3; k++) { for (let q = 0; q < 3; q++) { const v = pos[idx[t + k] * 3 + q]; lo[q] = Math.min(lo[q], v); hi[q] = Math.max(hi[q], v); } const a = idx[t + k], b = idx[t + (k + 1) % 3], A = name(a), B = name(b), key = A < B ? A + '|' + B : B + '|' + A; em.set(key, em.has(key) ? -1 : a * 1e6 + b); } for (let i = F(lo[0] / C); i <= F(hi[0] / C); i++) for (let j = F(lo[1] / C); j <= F(hi[1] / C); j++) for (let k = F(lo[2] / C); k <= F(hi[2] / C); k++) { const q = this.key(i, j, k), l = this.bins.get(q); if (l) l.push(t); else this.bins.set(q, [t]); } }
    for (const e of em.values()) if (e >= 0) this.rim.push(Math.floor(e / 1e6), e % 1e6); this.nor = nor;
  }
  private nor?: Float32Array;
  private key(i: number, j: number, k: number) { return (i + 512) + 1024 * ((j + 512) + 1024 * (k + 512)); }
  /** Distance along a ray, or Infinity. */
  ray(o: ArrayLike<number>, d: ArrayLike<number>, far: number): number {
    const { pos, idx, C } = this, F = Math.floor; let hit = Infinity; const seen = new Set<number>();
    for (let s = 0; s <= Math.min(far, hit) + C; s += C * 0.5) for (const t of this.bins.get(this.key(F((o[0] + d[0] * s) / C), F((o[1] + d[1] * s) / C), F((o[2] + d[2] * s) / C))) ?? []) { if (seen.has(t)) continue; seen.add(t);
      const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3, ax = pos[j] - pos[i], ay = pos[j + 1] - pos[i + 1], az = pos[j + 2] - pos[i + 2], bx = pos[k] - pos[i], by = pos[k + 1] - pos[i + 1], bz = pos[k + 2] - pos[i + 2], px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-13) continue; const q = 1 / det, sx = o[0] - pos[i], sy = o[1] - pos[i + 1], sz = o[2] - pos[i + 2], u = (sx * px + sy * py + sz * pz) * q; if (u < -1e-4 || u > 1.0001) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, w = (d[0] * qx + d[1] * qy + d[2] * qz) * q; if (w < -1e-4 || u + w > 1.0001) continue; const e = (bx * qx + by * qy + bz * qz) * q; if (e > -0.004 && e < hit) hit = e; }
    return hit <= far ? hit : Infinity;
  }
  edge(x: number, y: number, z: number): number { const p = this.pos; let best = 9; for (let i = 0; i < this.rim.length; i += 2) { const a = this.rim[i] * 3, b = this.rim[i + 1] * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], t = Math.min(1, Math.max(0, ((x - p[a]) * dx + (y - p[a + 1]) * dy + (z - p[a + 2]) * dz) / (dx * dx + dy * dy + dz * dz + 1e-12))), d = Math.hypot(x - p[a] - dx * t, y - p[a + 1] - dy * t, z - p[a + 2] - dz * t); if (d < best) best = d; } return best; }
  hides(p: ArrayLike<number>, n: ArrayLike<number>, reach: number, edge: number) { const h = this.ray(p, n, reach); if (h === Infinity) return false; return this.edge(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h) > edge; }
  /** Nearest point: signed distance (needs normals per vertex), triangle and barycentrics. */
  near(x: number, y: number, z: number, max = 0.4): { d: number; t: number; u: number; v: number } {
    const { pos: P, idx, C } = this, F = Math.floor, ci = F(x / C), cj = F(y / C), ck = F(z / C); let best = max * max, bt = -1, bu = 0, bv = 0;
    for (let r = 0; r * C - C < Math.sqrt(best); r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k += Math.abs(i) === r || Math.abs(j) === r ? 1 : Math.max(1, 2 * r)) for (const t of this.bins.get(this.key(ci + i, cj + j, ck + k)) ?? []) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2], fx = P[c] - P[a], fy = P[c + 1] - P[a + 1], fz = P[c + 2] - P[a + 2], px = x - P[a], py = y - P[a + 1], pz = z - P[a + 2];
      const d1 = ex * px + ey * py + ez * pz, d2 = fx * px + fy * py + fz * pz, ee = ex * ex + ey * ey + ez * ez, ef = ex * fx + ey * fy + ez * fz, ff = fx * fx + fy * fy + fz * fz, det = ee * ff - ef * ef || 1e-14; let u = (d1 * ff - d2 * ef) / det, v = (d2 * ee - d1 * ef) / det;
      if (u < 0 || v < 0 || u + v > 1) { // clamp to the nearest side
        let m = 1e9; const tryp = (U: number, V: number) => { const q = (ex * U + fx * V - px) ** 2 + (ey * U + fy * V - py) ** 2 + (ez * U + fz * V - pz) ** 2; if (q < m) { m = q; u = U; v = V; } }, cl = (q: number) => Math.min(1, Math.max(0, q)); tryp(cl(d1 / (ee || 1e-14)), 0); tryp(0, cl(d2 / (ff || 1e-14))); const gx = fx - ex, gy = fy - ey, gz = fz - ez, w = cl(((px - ex) * gx + (py - ey) * gy + (pz - ez) * gz) / (gx * gx + gy * gy + gz * gz || 1e-14)); tryp(1 - w, w); }
      const q = (ex * u + fx * v - px) ** 2 + (ey * u + fy * v - py) ** 2 + (ez * u + fz * v - pz) ** 2; if (q < best) { best = q; bt = t; bu = u; bv = v; }
    }
    if (bt < 0) return { d: max, t: -1, u: 0, v: 0 }; let s = 1; if (this.nor) { const a = idx[bt] * 3, b = idx[bt + 1] * 3, c = idx[bt + 2] * 3, w = 1 - bu - bv, N = this.nor, q = [0, 1, 2].map(k => [P[a + k] * w + P[b + k] * bu + P[c + k] * bv, N[a + k] * w + N[b + k] * bu + N[c + k] * bv]); s = (x - q[0][0]) * q[0][1] + (y - q[1][0]) * q[1][1] + (z - q[2][0]) * q[2][1] < 0 ? -1 : 1; }
    return { d: s * Math.sqrt(best), t: bt, u: bu, v: bv };
  }
}
/** Signed distance to a surface on a grid: exact within `band` metres of it, level beyond. Open edges are closed by the normals. */
export function gridField(pos: ArrayLike<number>, idx: ArrayLike<number>, nor: ArrayLike<number>, C = 0.0065, band = 0.045): (x: number, y: number, z: number) => number {
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let t = 0; t < idx.length; t++) for (let k = 0; k < 3; k++) { const v = pos[idx[t] * 3 + k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  const R = Math.ceil(band / C), o = lo.map(v => v - (R + 2) * C), n = hi.map((v, k) => Math.ceil((v - o[k]) / C) + R + 3), [W, H, D] = n, d = new Float32Array(W * H * D).fill(band), sg = new Int8Array(W * H * D);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, from = [0, 1, 2].map(k => Math.max(0, Math.floor((Math.min(pos[a + k], pos[b + k], pos[c + k]) - o[k]) / C) - R)), to = [0, 1, 2].map(k => Math.min(n[k] - 1, Math.ceil((Math.max(pos[a + k], pos[b + k], pos[c + k]) - o[k]) / C) + R));
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], ex = pos[b] - ax, ey = pos[b + 1] - ay, ez = pos[b + 2] - az, fx = pos[c] - ax, fy = pos[c + 1] - ay, fz = pos[c + 2] - az, ee = ex * ex + ey * ey + ez * ez, ef = ex * fx + ey * fy + ez * fz, ff = fx * fx + fy * fy + fz * fz, det = ee * ff - ef * ef || 1e-16, gx = fx - ex, gy = fy - ey, gz = fz - ez, gg = gx * gx + gy * gy + gz * gz || 1e-14;
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
      const px = o[0] + i * C - ax, py = o[1] + j * C - ay, pz = o[2] + k * C - az, d1 = ex * px + ey * py + ez * pz, d2 = fx * px + fy * py + fz * pz; let u = (d1 * ff - d2 * ef) / det, v = (d2 * ee - d1 * ef) / det;
      if (u < 0 || v < 0 || u + v > 1) { let m = 1e9, U = 0, V = 0; const u1 = Math.min(1, Math.max(0, d1 / (ee || 1e-14))), q1 = (ex * u1 - px) ** 2 + (ey * u1 - py) ** 2 + (ez * u1 - pz) ** 2; if (q1 < m) { m = q1; U = u1; V = 0; } const v1 = Math.min(1, Math.max(0, d2 / (ff || 1e-14))), q2 = (fx * v1 - px) ** 2 + (fy * v1 - py) ** 2 + (fz * v1 - pz) ** 2; if (q2 < m) { m = q2; U = 0; V = v1; } const w = Math.min(1, Math.max(0, ((px - ex) * gx + (py - ey) * gy + (pz - ez) * gz) / gg)), q3 = (ex + gx * w - px) ** 2 + (ey + gy * w - py) ** 2 + (ez + gz * w - pz) ** 2; if (q3 < m) { U = 1 - w; V = w; } u = U; v = V; }
      const x = px - ex * u - fx * v, y = py - ey * u - fy * v, z = pz - ez * u - fz * v, q = Math.sqrt(x * x + y * y + z * z), at = i + W * (j + H * k); if (q >= d[at]) continue; const w = 1 - u - v; d[at] = q; sg[at] = x * (nor[a] * w + nor[b] * u + nor[c] * v) + y * (nor[a + 1] * w + nor[b + 1] * u + nor[c + 1] * v) + z * (nor[a + 2] * w + nor[b + 2] * u + nor[c + 2] * v) < 0 ? -1 : 1;
    }
  }
  // Beyond the band: outside is whatever the corner of the box can reach.
  const q = [0]; sg[0] = 1; while (q.length) { const at = q.pop()!, i = at % W, j = Math.floor(at / W) % H, k = Math.floor(at / (W * H)); for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const I = i + x, J = j + y, K = k + z; if (I < 0 || J < 0 || K < 0 || I >= W || J >= H || K >= D) continue; const b = I + W * (J + H * K); if (sg[b] === 0) { sg[b] = 1; q.push(b); } } }
  for (let i = 0; i < d.length; i++) if (sg[i] < 1) d[i] = -d[i];
  const at = (i: number, j: number, k: number) => d[Math.min(W - 1, Math.max(0, i)) + W * (Math.min(H - 1, Math.max(0, j)) + H * Math.min(D - 1, Math.max(0, k)))];
  return (x, y, z) => { const X = (x - o[0]) / C, Y = (y - o[1]) / C, Z = (z - o[2]) / C; if (X < 0 || Y < 0 || Z < 0 || X > W - 1 || Y > H - 1 || Z > D - 1) return band; const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = X - i, v = Y - j, w = Z - k, m = (a: number, b: number, t: number) => a + (b - a) * t; return m(m(m(at(i, j, k), at(i + 1, j, k), u), m(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), m(m(at(i, j, k + 1), at(i + 1, j, k + 1), u), m(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); };
}
