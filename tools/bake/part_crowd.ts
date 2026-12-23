// The stands. Fifteen people dressed from the same wardrobe as the players, then boiled down: one mesh each at two levels, sixteen bones, colours left open.
// They are assembled by the game's own code (client/chars/assemble.ts) from the pack that has just been written, so they are baked last; see main.ts.
// Vertices are stored in the skeleton's rest pose (arms 45 degrees down). mat and paint mean what they mean on a player; client/chars/crowd.ts turns them into colours.
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import type { Appearance } from '../../shared/types.ts';
import { defaultLook } from '../../shared/content/cosmetics.ts';
import { build } from '../../client/chars/assemble.ts';
import { B, BONES, MAT } from '../../client/chars/rig.ts';
import { CROWD_BONES, crowdBone } from '../../client/chars/crowdrig.ts';
import type { Baked } from './mesh.ts';
import { PARTS } from './parts.ts';

const L = (o: Partial<Appearance>): Appearance => ({ ...defaultLook(), socks: 'none', beard: 'none', hat: 'none', ...o }) as Appearance;
export const CROWD: Appearance[] = [
  L({ sex: 'm', body: 'athletic', head: 1, hair: 'crop', top: 'tee', bottom: 'jeans', shoes: 'runner', beard: 'stubble', nose: 'straight' }),
  L({ sex: 'f', body: 'slim', head: 2, hair: 'ponytail', top: 'hoodie', bottom: 'jeans', shoes: 'runner', eyes: 'round' }),
  L({ sex: 'm', body: 'stocky', head: 5, hair: 'crop', hat: 'cap', top: 'swanny', bottom: 'jeans', shoes: 'workboot', beard: 'full', nose: 'broad' }),
  L({ sex: 'f', body: 'curvy', head: 9, hair: 'waves', top: 'tee', bottom: 'jeans', shoes: 'runner', mouth: 'full' }),
  L({ sex: 'm', body: 'tall', head: 8, hair: 'buzz', hat: 'beanie', top: 'puffer', bottom: 'cargo', shoes: 'hitop', beard: 'short' }),
  L({ sex: 'f', body: 'athletic', head: 6, hair: 'afro', top: 'bomber', bottom: 'jeans', shoes: 'hitop', mouth: 'full' }),
  L({ sex: 'm', body: 'slim', head: 14, hair: 'buzz', hat: 'capback', top: 'oversize', bottom: 'longshorts', socks: 'crew', shoes: 'runner' }),
  L({ sex: 'f', body: 'stocky', head: 11, age: 0.8, hair: 'bun', glasses: 'round', top: 'longsleeve', bottom: 'track', shoes: 'runner', nose: 'button' }),
  L({ sex: 'm', body: 'curvy', head: 7, age: 0.8, hair: 'sidepart', hat: 'flatcap', top: 'track', bottom: 'jeans', shoes: 'workboot', nose: 'hooked' }),
  L({ sex: 'm', body: 'stocky', head: 10, age: 0.25, hair: 'shaved', top: 'hoodie', bottom: 'joggers', shoes: 'runner', beard: 'short' }),
  L({ sex: 'f', body: 'tall', head: 13, hair: 'bob', top: 'track', bottom: 'jeans', shoes: 'runner' }),
  L({ sex: 'm', body: 'athletic', head: 3, hair: 'buzz', hat: 'pompom', top: 'bomber', neck: 'scarf', bottom: 'jeans', shoes: 'runner' }),
  L({ sex: 'm', body: 'curvy', head: 12, hair: 'crop', hat: 'bucket', top: 'tee', bottom: 'longshorts', socks: 'crew', shoes: 'runner', beard: 'stubble' }),
  L({ sex: 'f', body: 'slim', head: 0, hair: 'long', top: 'oversize', bottom: 'leggings', shoes: 'hitop' }),
  L({ sex: 'm', body: 'slim', head: 4, hair: 'middlepart', top: 'hoodie', bottom: 'jeans', shoes: 'hitop', eyes: 'mono' }),
];
/** Triangles close to and from the pitch. */
const TRIS = [5200, 1900];
const DROP = new Set<number>([MAT.lash, MAT.teeth, MAT.beard, MAT.string, MAT.lace, MAT.tea, MAT.china, MAT.nail]);

async function spectator(look: Appearance): Promise<Baked> {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const b = build(look), g = b.lods[1], A = (n: string) => g.getAttribute(n), P = A('position'), N = A('normal'), R = A('aBind'), bi = A('skinIndex'), bw = A('skinWeight'), M = A('aMat'), n = P.count, J = b.joints;
  // To the rest pose, fingers a little curled: nobody waits with a flat hand.
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), curl: Record<string, number> = { fin1: 0.7, fin2: 0.75, idx1: 0.55, idx2: 0.6, thumb: 0.3 };
  const turn = (bone: number): [number, number, number][] => { const s: [number, number, number][] = []; for (let k = bone; k >= 0; k = BONES[k].parent) { const m = /^(fin1|fin2|idx1|idx2|thumb)([LR])$/.exec(BONES[k].name); if (m) s.push([k, Math.cos(curl[m[1]]), (m[2] === 'L' ? -1 : 1) * Math.sin(curl[m[1]])]); } return s; }, turns = BONES.map((_, i) => turn(i));
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const w = bw.array[i * 4 + k] / 255; if (!w) continue; const q = bi.array[i * 4 + k], e = b.inverses[q].elements, x = P.array[i * 3], y = P.array[i * 3 + 1], z = P.array[i * 3 + 2], a = N.array[i * 4] / 127, c = N.array[i * 4 + 1] / 127, d = N.array[i * 4 + 2] / 127;
    let X = e[0] * x + e[4] * y + e[8] * z + e[12] + J[q * 3], Y = e[1] * x + e[5] * y + e[9] * z + e[13] + J[q * 3 + 1], nx = e[0] * a + e[4] * c + e[8] * d, ny = e[1] * a + e[5] * c + e[9] * d; const Z = e[2] * x + e[6] * y + e[10] * z + e[14] + J[q * 3 + 2], nz = e[2] * a + e[6] * c + e[10] * d;
    for (const [j, co, si] of turns[q]) { const dx = X - J[j * 3], dy = Y - J[j * 3 + 1]; X = J[j * 3] + dx * co - dy * si; Y = J[j * 3 + 1] + dx * si + dy * co; const t = nx * co - ny * si; ny = nx * si + ny * co; nx = t; }
    // Fingers together: a hand is a paddle at this distance.
    const f = /^(fin|idx)[12]/.test(BONES[q].name), zc = J[B[BONES[q].name.endsWith('L') ? 'handL' : 'handR'] * 3 + 2] + 0.006; pos[i * 3] += X * w; pos[i * 3 + 1] += Y * w; pos[i * 3 + 2] += (f ? zc + (Z - zc) * 0.74 : Z) * w; nor[i * 3] += nx * w; nor[i * 3 + 1] += ny * w; nor[i * 3 + 2] += nz * w;
  }
  const mat = new Uint8Array(n), attr = new Float32Array(n * 5), scale = MeshoptSimplifier.getScale(pos, 3), lock = new Uint8Array(n);
  for (let i = 0; i < n; i++) { mat[i] = M.array[i * 4]; const head = pos[i * 3 + 1] > J[B.head * 3 + 1] + 0.01 && Math.abs(pos[i * 3]) < 0.13 && pos[i * 3 + 2] > 0.02 && mat[i] === MAT.skin ? 4.5 : /^hand|^fin|^idx/.test(BONES[bi.array[i * 4]].name) ? 3 : 1; for (let k = 0; k < 3; k++) attr[i * 5 + k] = nor[i * 3 + k] * head; attr[i * 5 + 3] = mat[i] * 0.6; attr[i * 5 + 4] = (M.array[i * 4 + 1] / 255) * (mat[i] === MAT.skin ? 1.5 : 0); if (mat[i] === MAT.skin && M.array[i * 4 + 1] > 90 && pos[i * 3 + 1] > J[B.head * 3 + 1] - 0.1) lock[i] = 1; }
  const all = [...(g.index!.array as Uint16Array)], idx: number[] = []; for (let t = 0; t < all.length; t += 3) if (!DROP.has(mat[all[t]])) idx.push(all[t], all[t + 1], all[t + 2]);
  // Eyes stay whole; the rest shares what is left.
  const eye: number[] = [], rest: number[] = []; for (let t = 0; t < idx.length; t += 3) (mat[idx[t]] === MAT.eye ? eye : rest).push(idx[t], idx[t + 1], idx[t + 2]);
  const w = 0.009 / scale, simp = (src: Uint32Array, tris: number, err: number, hold: Uint8Array | null = null) => MeshoptSimplifier.simplifyWithAttributes(src, pos, 3, attr, 5, [w, w, w, w, w], hold, Math.min(src.length, tris * 3), err, ['Regularize'])[0];
  const front = eye.filter((_, i) => { const t = i - (i % 3); return R.array[eye[t] * 3 + 2] > 0.1 && R.array[eye[t + 1] * 3 + 2] > 0.1 && R.array[eye[t + 2] * 3 + 2] > 0.1; }), near = simp(new Uint32Array(rest), TRIS[0] - front.length / 3, 1, lock); let far = simp(near, TRIS[1] - 24, 1);
  if (far.length > TRIS[1] * 3.6) far = MeshoptSimplifier.simplifySloppy(near, pos, 3, null, TRIS[1] * 3, 1)[0];
  const l0 = new Uint32Array([...near, ...front]), [remap, count] = MeshoptEncoder.reorderMesh(l0, true, true), eyeFar = simp(new Uint32Array(front), 24, 1).map(v => remap[v]);
  const PROP = 48, m = count + PROP, o: Baked = { pos: new Float32Array(m * 3), rest: new Float32Array(m * 3), nor: new Float32Array(m * 3), ao: new Float32Array(m), mat: new Uint8Array(m), paint: new Uint8Array(m * 3), bi: new Uint8Array(m * 4), bw: new Uint8Array(m * 4), lods: [] };
  for (let i = 0; i < n; i++) {
    const j = remap[i]; if (!(j < count)) continue; const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1, W = new Map<number, number>();
    for (let k = 0; k < 3; k++) { o.pos[j * 3 + k] = pos[i * 3 + k]; o.rest[j * 3 + k] = R.array[i * 3 + k]; o.nor[j * 3 + k] = nor[i * 3 + k] / l; o.paint[j * 3 + k] = M.array[i * 4 + 1 + k]; } o.ao[j] = Math.min(1, (N.array[i * 4 + 3] / 127) * 1.02); o.mat[j] = mat[i];
    for (let k = 0; k < 4; k++) if (bw.array[i * 4 + k]) for (const [q, s] of crowdBone(BONES[bi.array[i * 4 + k]].name)) W.set(q, (W.get(q) ?? 0) + s * bw.array[i * 4 + k]);
    const top = [...W].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0); let left = 255; top.forEach(([q, s], k) => { const v = k === top.length - 1 ? left : Math.min(left, Math.round((s / sum) * 255)); o.bi[j * 4 + k] = q; o.bw[j * 4 + k] = v; left -= v; });
  }
  // A phone and a paper cup for the right hand; whoever has neither folds them away. paint x says which.
  const extra: number[] = [], H = (k: number) => J[B.handR * 3 + k], hand = CROWD_BONES.indexOf('handR'), D = [-0.7071, -0.7071, 0], S = [0.7071, -0.7071, 0]; let v = count;
  const box = (which: number, at: number[], u: number[], uh: number, w: number[], wh: number, d: number[], dh: number, taper: number) => { for (const [a, ah, b1, bh, c, ch] of [[u, uh, w, wh, d, dh], [w, wh, d, dh, u, uh], [d, dh, u, uh, w, wh]] as [number[], number, number[], number, number[], number][]) for (const s of [1, -1]) { const base = v; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c0 = [0, 1, 2].map(k => a[k] * ah * s + b1[k] * bh * p + c[k] * ch * q), up = c0[0] * u[0] + c0[1] * u[1] + c0[2] * u[2], f = up < 0 ? taper : 1; for (let k = 0; k < 3; k++) { const along = up * u[k]; o.pos[v * 3 + k] = at[k] + along + (c0[k] - along) * f; o.nor[v * 3 + k] = a[k] * s; o.rest[v * 3 + k] = 0; } o.ao[v] = 1; o.mat[v] = which === 1 ? MAT.lens : MAT.china; o.paint[v * 3] = which * 80; o.paint[v * 3 + 1] = which === 1 && a === d && s < 0 ? 255 : 0; o.bi[v * 4] = hand; o.bw[v * 4] = 255; v++; } if (s > 0) extra.push(base, base + 1, base + 2, base, base + 2, base + 3); else extra.push(base, base + 2, base + 1, base, base + 3, base + 2); } };
  const palm = [0, 1, 2].map(k => H(k) + D[k] * 0.085 + S[k] * 0.03); box(1, palm, [0, 0, 1], 0.075, D, 0.036, S, 0.0045, 1); box(2, palm.map((q, k) => q + S[k] * 0.012), [0, 0, 1], 0.055, D, 0.036, S, 0.036, 0.74);
  o.lods = [new Uint32Array([...l0, ...extra]), new Uint32Array([...far.map(q => remap[q]), ...eyeFar, ...extra]), new Uint32Array(0)];
  const keep = CROWD_BONES.map(k => B[k]); joints.set(look, keep.flatMap(k => [0, 1, 2].map(q => +J[k * 3 + q].toFixed(4)))); return o;
}
const joints = new Map<Appearance, number[]>();
export const crowdJobs = () => CROWD.map((look, i) => ({ name: 'crowd-' + i, make: async () => { const b = await spectator(look); return { b, meta: { joints: joints.get(look)!.join(' '), hair: look.hair, beard: look.beard, sex: look.sex ?? 'm', top: look.top, bottom: look.bottom, age: look.age ?? 0 } }; } }));
CROWD.forEach((_, i) => { PARTS['crowd-' + i] = { pieces: () => [] }; });
