// Shoes and headgear are built round simple lasts of their own. These move the finished pieces on to the real body and give them its weights.
import { bakeMesh, bakePiece, type Baked, type MeshPiece, type Piece, type RawPiece } from './mesh.ts';
import { borrow, legField } from './tailor.ts';
import { part, type PartDef } from './parts.ts';
type Any = Piece | MeshPiece | RawPiece; type V3 = [number, number, number];
export const moved = (pieces: () => Any[], to: (p: V3) => V3, bones: ((p: V3) => [number, number][]) | null /* null: as it was */): (() => RawPiece[]) => () => pieces().map(p => ({ raw: async () => {
  const b: Baked = 'raw' in p ? await p.raw() : 'solid' in p ? await bakeMesh(p) : await bakePiece(p), n = b.ao.length, e = 1e-3;
  for (let i = 0; i < n; i++) {
    const q: V3 = [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]], N: V3 = [b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2]], P = to(q); // the normal turns with the surface: push two tangents through the map
    const a: V3 = Math.abs(N[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0], t: V3 = [a[1] * N[2] - a[2] * N[1], a[2] * N[0] - a[0] * N[2], a[0] * N[1] - a[1] * N[0]], s: V3 = [N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]], T = to([q[0] + t[0] * e, q[1] + t[1] * e, q[2] + t[2] * e]).map((v, k) => v - P[k]), S = to([q[0] + s[0] * e, q[1] + s[1] * e, q[2] + s[2] * e]).map((v, k) => v - P[k]);
    let M: V3 = [T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]]; const l = Math.hypot(...M) || 1; M = M.map(v => v / l) as V3; if (M[0] * N[0] + M[1] * N[1] + M[2] * N[2] < 0) M = M.map(v => -v) as V3; b.pos.set(P, i * 3); b.nor.set(M, i * 3); b.rest.set(P, i * 3);
    if (!bones) continue; const w = bones(P).filter(x => x[1] > 0.01).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = w.reduce((x, y) => x + y[1], 0); let left = 255; for (let k = 0; k < 4; k++) { const v = k < w.length ? (k === w.length - 1 ? left : Math.round((w[k][1] / sum) * 255)) : 0; left -= v; b.bi[i * 4 + k] = k < w.length ? w[k][0] : 0; b.bw[i * 4 + k] = v; }
  }
  return b;
} }));
const lastC = (z: number) => { const t = Math.min(1, Math.max(0, (z + 0.06) / 0.15)); return 0.116 + 0.0155 * t * t * (3 - 2 * t); };
/** From the shoe last to the reference foot: same size, 4 cm further forward, standing wider, with the shaft following the shin. */
export const toFoot = ([x, y, z]: V3): V3 => { const X = Math.abs(x), st = (a: number, b: number, v: number) => { const q = Math.min(1, Math.max(0, (v - a) / (b - a))); return q * q * (3 - 2 * q); }, t = Math.min(1, Math.max(0, (z + 0.05) / 0.12)), h = Math.max(0, y - 0.07), slim = 0.95 - 0.09 * st(0.09, 0.19, z), back = 0.011 * st(0.055, 0.1, y) * st(0, -0.045, z); return [Math.sign(x) * (0.2045 + 0.0065 * t + (X - lastC(z)) * slim - 0.115 * h - 0.012 * st(0.1, 0.19, z)), y * (1 - 0.17 * st(0.045, 0.14, z) * st(0.015, 0.04, y)), z + 0.044 + 0.03 * h - back + 0.05 * Math.max(0, z - 0.1)]; };
export const shoe = (name: string, pieces: () => Any[], extra: Omit<PartDef, 'pieces'> = {}) => part('shoe-' + name, moved(() => pieces().map(p => ('tris' in p ? { ...p, tris: p.tris * (name === 'boot' ? 1 : 0.7) } : p)), toFoot, ([x, y, z]) => borrow(x, Math.max(0.012, y), z, 0.014, 'trunk')), { ray: legField, hides: { reach: 0.05, edge: 0.012, also: name === 'jandal' ? undefined : (_x, y) => y < 0.088 }, meta: extra.meta });
