// Sparse surface nets, projection on to the surface, simplification to three LODs, AO.
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import type { P3, Sdf } from './sdf.ts';
import type { Solid } from './sheet.ts';
export interface Piece {
  sdf: Sdf; lo: P3; hi: P3; cell: number;
  mat: number | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => number);
  tris: number;                       // LOD0 budget
  lod?: [number, number];             // LOD1 and LOD2 as fractions of LOD0
  paint?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [number, number, number]; // 0..1 each
  bones: (x: number, y: number, z: number) => [number, number][];
  detail?: (x: number, y: number, z: number) => number; // >1 keeps more triangles here
  occ?: Sdf;                          // what else casts occlusion on this piece
  ao?: number;                        // strength
  minLod?: number;                    // drop entirely at LODs above this
  lean?: false;                       // take the full budget
  slack?: number;                     // for fields that overestimate distance
  flow?: (x: number, y: number, z: number) => [number, number, number]; // hair: strand direction, stored in place of the rest position
}
/** A surface that arrives as triangles (cloth, soles, laces) instead of a distance field. */
export interface MeshPiece {
  solid: () => Solid; tris: number; err?: number /* how far simplifying may move it: tight for cords and zips */; lod?: [number, number]; minLod?: number;
  bones: (x: number, y: number, z: number) => [number, number][];  // called with the cut position
  tint?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [number, number]; // paint y and z
  lock?: (x: number, y: number, z: number, edge: number) => boolean; // corners of the finest level that must stay: a neckline is read as a curve
  keep?: number;                      // weight of the edge-distance field: stitching stays parallel to hems
}
export interface Baked { rest: Float32Array; pos: Float32Array; nor: Float32Array; ao: Float32Array; mat: Uint8Array; paint: Uint8Array; bi: Uint8Array; bw: Uint8Array; lods: Uint32Array[]; dir?: Uint16Array /* hair: the way each strand runs, octahedral */ }
/** Something that builds its own vertices (hair). */
export interface RawPiece { raw: () => Baked | Promise<Baked> }

export function nets(p: Piece) {
  const { sdf, lo, cell: c } = p, N = 8, n = [0, 1, 2].map(i => Math.ceil((p.hi[i] - lo[i]) / c / N)), [nx, ny, nz] = n, half = c * N * 0.5, reach = half * 1.7321 * (p.slack ?? 1.25) + c;
  const W = nx * N + 1, H = ny * N + 1, key = (i: number, j: number, k: number) => i + W * (j + H * k);
  const verts: number[] = [], map = new Map<number, number>(), quads: number[] = [], g = new Float32Array(9 * 9 * 9), at = (i: number, j: number, k: number) => g[i + 9 * (j + 9 * k)];
  for (let bz = 0; bz < nz; bz++) for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) {
    const ox = lo[0] + bx * N * c, oy = lo[1] + by * N * c, oz = lo[2] + bz * N * c;
    if (Math.abs(sdf(ox + half, oy + half, oz + half)) > reach) continue;
    let mn = 1, mx = -1;
    for (let k = 0; k < 9; k++) for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const v = sdf(ox + i * c, oy + j * c, oz + k * c); g[i + 9 * (j + 9 * k)] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
    if (mn > 0 || mx <= 0) continue;
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const v0 = at(i, j, k); let inside = 0; for (let q = 0; q < 8; q++) if (at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)) <= 0) inside++;
      if (!inside || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      const edge = (a: number, b: number, d: number, e: number, f: number, h: number) => { const u = at(i + a, j + b, k + d), v = at(i + e, j + f, k + h); if ((u <= 0) !== (v <= 0)) { const t = u / (u - v); sx += a + (e - a) * t; sy += b + (f - b) * t; sz += d + (h - d) * t; cnt++; } };
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
      const I = bx * N + i, J = by * N + j, K = bz * N + k;
      map.set(key(I, J, K), verts.length / 3); verts.push(ox + (i + sx / cnt) * c, oy + (j + sy / cnt) * c, oz + (k + sz / cnt) * c);
      const s = v0 <= 0;
      if (at(i + 1, j, k) <= 0 !== s) quads.push(s ? 1 : -1, I, J, K, I, J - 1, K, I, J - 1, K - 1, I, J, K - 1);
      if (at(i, j + 1, k) <= 0 !== s) quads.push(s ? 1 : -1, I, J, K, I, J, K - 1, I - 1, J, K - 1, I - 1, J, K);
      if (at(i, j, k + 1) <= 0 !== s) quads.push(s ? 1 : -1, I, J, K, I - 1, J, K, I - 1, J - 1, K, I, J - 1, K);
    }
  }
  const idx: number[] = [];
  for (let q = 0; q < quads.length; q += 13) {
    const v = [0, 1, 2, 3].map(m => map.get(key(quads[q + 1 + m * 3], quads[q + 2 + m * 3], quads[q + 3 + m * 3])));
    if (v.some(a => a === undefined)) continue;
    const [a, b, d, e] = (quads[q] > 0 ? v : [v[0], v[3], v[2], v[1]]) as number[]; idx.push(a, b, d, a, d, e);
  }
  return { pos: new Float32Array(verts), idx: new Uint32Array(idx) };
}
const grad = (f: Sdf, x: number, y: number, z: number, e: number): [number, number, number, number] => {
  const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)];
};
/** Garments and hair carry fine detail in the shader, so they can run leaner than their nominal budgets. */
const LEAN = 0.8;
export async function bakePiece(p: Piece): Promise<Baked> {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const m = nets(p), n = m.pos.length / 3; if (!n) throw new Error('empty piece');
  const nor = new Float32Array(n * 3), attr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], g = grad(p.sdf, x, y, z, p.cell * 0.45);
    for (let it = 0; it < 2; it++) { const d = Math.max(-1, Math.min(1, p.sdf(x, y, z) / Math.max(0.5, g[3]) / p.cell)) * p.cell * 0.7; x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    m.pos[i * 3] = x; m.pos[i * 3 + 1] = y; m.pos[i * 3 + 2] = z; g = grad(p.sdf, x, y, z, p.cell * 0.45);
    const w = p.detail?.(x, y, z) ?? 1; for (let k = 0; k < 3; k++) { nor[i * 3 + k] = g[k]; attr[i * 3 + k] = g[k] * w; }
  }
  const scale = MeshoptSimplifier.getScale(m.pos, 3), simp = (src: Uint32Array, tris: number) => MeshoptSimplifier.simplifyWithAttributes(src, m.pos, 3, attr, 3, [0.012 / scale, 0.012 / scale, 0.012 / scale], null, Math.min(src.length, Math.floor(tris) * 3), 1, ['Regularize'])[0];
  const l0 = simp(m.idx, p.tris * (p.lean === false ? 1 : LEAN)), [f1, f2] = p.lod ?? [0.36, 0.12], l1 = simp(l0, (l0.length / 3) * f1), l2 = simp(l1, (l0.length / 3) * f2);
  // Keep only the vertices LOD0 uses, in cache order.
  const [remap, count] = MeshoptEncoder.reorderMesh(l0, true, true), re = (a: Uint32Array) => a.map(v => remap[v]);
  const out: Baked = { rest: new Float32Array(count * 3), pos: new Float32Array(count * 3), nor: new Float32Array(count * 3), ao: new Float32Array(count), mat: new Uint8Array(count), paint: new Uint8Array(count * 3), bi: new Uint8Array(count * 4), bw: new Uint8Array(count * 4), lods: [l0, (p.minLod ?? 2) >= 1 ? re(l1) : new Uint32Array(0), (p.minLod ?? 2) >= 2 ? re(l2) : new Uint32Array(0)] };
  const occ: Sdf = p.occ ? (x, y, z) => Math.min(p.sdf(x, y, z), p.occ!(x, y, z)) : p.sdf, k = p.ao ?? 1;
  for (let i = 0; i < n; i++) {
    const j = remap[i]; if (!(j < count)) continue; // unused, or past the end of the remap table
    const [x, y, z] = m.pos.subarray(i * 3, i * 3 + 3), [a, b, c] = nor.subarray(i * 3, i * 3 + 3);
    out.pos.set([x, y, z], j * 3); out.rest.set(p.flow ? p.flow(x, y, z) : [x, y, z], j * 3); out.nor.set([a, b, c], j * 3);
    let o = 0, w = 0; for (const [h, q] of [[0.004, 1], [0.01, 0.9], [0.022, 0.8], [0.045, 0.6], [0.08, 0.4]]) { o += q * Math.max(0, Math.min(1, (h - occ(x + a * h, y + b * h, z + c * h)) / h)); w += q; }
    out.ao[j] = Math.max(0, 1 - k * 1.25 * (o / w));
    out.mat[j] = typeof p.mat === 'number' ? p.mat : p.mat(x, y, z, a, b, c);
    const t = p.paint?.(x, y, z, a, b, c); if (t) for (let q = 0; q < 3; q++) out.paint[j * 3 + q] = Math.round(Math.max(0, Math.min(1, t[q])) * 255);
    const merged = new Map<number, number>(); for (const [q, w] of p.bones(x, y, z)) merged.set(q, (merged.get(q) ?? 0) + w);
    const bs = [...merged].filter(v => v[1] > 0.004).sort((u, v) => v[1] - u[1]).slice(0, 4), sum = bs.reduce((u, v) => u + v[1], 0) || 1;
    let left = 255; bs.forEach(([bi, bw], q) => { const v = q === bs.length - 1 ? left : Math.min(left, Math.round((bw / sum) * 255)); out.bi[j * 4 + q] = bi; out.bw[j * 4 + q] = v; left -= v; });
  }
  return out;
}
const skinTo = (out: Baked, j: number, list: [number, number][]) => {
  const merged = new Map<number, number>(); for (const [q, w] of list) merged.set(q, (merged.get(q) ?? 0) + w);
  const bs = [...merged].filter(v => v[1] > 0.004).sort((u, v) => v[1] - u[1]).slice(0, 4), sum = bs.reduce((u, v) => u + v[1], 0) || 1; let left = 255;
  bs.forEach(([bi, bw], q) => { const v = q === bs.length - 1 ? left : Math.min(left, Math.round((bw / sum) * 255)); out.bi[j * 4 + q] = bi; out.bw[j * 4 + q] = v; left -= v; });
};
/** One dial for all cloth and shoes, to hold a dressed character to about 60k triangles. */
const THRIFT = 0.58;
export async function bakeMesh(p: MeshPiece): Promise<Baked> {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const s = p.solid(), n = s.pos.length / 3, pos = new Float32Array(s.pos), idx = new Uint32Array(s.idx), A = 8, at = new Float32Array(n * A), lock = p.lock || s.rim ? new Uint8Array(n) : null; if (!idx.length) throw new Error('empty mesh');
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { at[i * A + k] = s.nor[i * 3 + k]; at[i * A + 5 + k] = s.rest[i * 3 + k] - s.pos[i * 3 + k]; } at[i * A + 3] = Math.min(s.edge[i], 0.03) / 0.03; at[i * A + 4] = p.tint?.(s.rest[i * 3], s.rest[i * 3 + 1], s.rest[i * 3 + 2], at[i * A], at[i * A + 1], at[i * A + 2])[0] ?? 0; if (lock && (s.rim?.[i] || p.lock?.(s.rest[i * 3], s.rest[i * 3 + 1], s.rest[i * 3 + 2], s.edge[i]))) lock[i] = 1; }
  const scale = MeshoptSimplifier.getScale(pos, 3), w = 0.0065 / scale, e = (p.keep ?? 0.004) / scale, r = 0.25 / scale /* prints must not slide */, simp = (src: Uint32Array, tris: number, err: number, fix: Uint8Array | null = null) => MeshoptSimplifier.simplifyWithAttributes(src, pos, 3, at, A, [w, w, w, e, e * 0.7, r, r, r], fix as unknown as null, Math.min(src.length, Math.floor(tris) * 3), err / scale, ['Regularize'])[0];
  const [f1, f2] = p.lod ?? [0.36, 0.12], l0 = simp(idx, p.tris * THRIFT, p.err ?? 0.006, lock), bare = s.rim ? l0.filter((_, i) => { const t = i - (i % 3); return s.rim![l0[t]] < 2 && s.rim![l0[t + 1]] < 2 && s.rim![l0[t + 2]] < 2; }) : l0 /* from further off the two faces do without the lip */, l1 = simp(bare, p.tris * THRIFT * f1, Math.max(0.009, (p.err ?? 0.006) * 2)), l2 = simp(l1, p.tris * 0.62 * f2, 0.05);
  const [remap, count] = MeshoptEncoder.reorderMesh(l0, true, true), re = (a: Uint32Array) => a.map(v => remap[v]), ml = p.minLod ?? 2;
  const out: Baked = { rest: new Float32Array(count * 3), pos: new Float32Array(count * 3), nor: new Float32Array(count * 3), ao: new Float32Array(count).fill(1), mat: new Uint8Array(count), paint: new Uint8Array(count * 3), bi: new Uint8Array(count * 4), bw: new Uint8Array(count * 4), lods: [l0, ml >= 1 ? re(l1) : new Uint32Array(0), ml >= 2 ? re(l2) : new Uint32Array(0)] };
  for (let i = 0; i < n; i++) {
    const j = remap[i]; if (!(j < count)) continue; const [x, y, z] = s.rest.slice(i * 3, i * 3 + 3), N = s.nor.slice(i * 3, i * 3 + 3); out.pos.set(s.pos.slice(i * 3, i * 3 + 3), j * 3); out.rest.set([x, y, z], j * 3); out.nor.set(N, j * 3); out.mat[j] = s.mat[i];
    const t = p.tint?.(x, y, z, N[0], N[1], N[2]) ?? [0, 0]; out.paint[j * 3] = Math.min(255, Math.round(s.edge[i] * 4000)); out.paint[j * 3 + 1] = Math.round(Math.max(0, Math.min(1, t[0])) * 255); out.paint[j * 3 + 2] = Math.round(Math.max(0, Math.min(1, t[1])) * 255); skinTo(out, j, p.bones(x, y, z));
  }
  return out;
}
export function join(a: Baked[]): Baked {
  const n = a.reduce((s, b) => s + b.ao.length, 0), o: Baked = { rest: new Float32Array(n * 3), pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), ao: new Float32Array(n), mat: new Uint8Array(n), paint: new Uint8Array(n * 3), bi: new Uint8Array(n * 4), bw: new Uint8Array(n * 4), lods: [], ...(a.some(b => b.dir) ? { dir: new Uint16Array(n) } : {}) };
  let v = 0; const L: number[][] = [[], [], []];
  for (const b of a) { o.pos.set(b.pos, v * 3); o.rest.set(b.rest, v * 3); o.nor.set(b.nor, v * 3); o.ao.set(b.ao, v); o.mat.set(b.mat, v); o.paint.set(b.paint, v * 3); o.bi.set(b.bi, v * 4); o.bw.set(b.bw, v * 4); if (b.dir) o.dir!.set(b.dir, v); b.lods.forEach((l, i) => { for (const q of l) L[i].push(q + v); }); v += b.ao.length; }
  o.lods = L.map(l => new Uint32Array(l)); return o;
}
