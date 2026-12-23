// Turns a look into one merged, skinned geometry with three index buffers. Cached: eight Daves cost one Dave.
import * as THREE from 'three';
import type { Appearance } from '../../shared/types.ts';
import { getHuman, getPart, hasPart, type Part } from './pack.ts';
import { carry, makePerson, sexOf, slots, type Person } from './people.ts';
import { partsFor } from './wear.ts';
import { B, BONES, CRAB_EYE, CRAB_EYE_R, CRAB_JOINTS, MAT, NB } from './rig.ts';

export interface Built { lods: THREE.BufferGeometry[]; joints: Float32Array /* rest pose of the skeleton */; native: Float32Array /* the same joints where the mesh was modelled */; person: Person | null; inverses: THREE.Matrix4[]; tris: number[]; verts: number; refs: number; key: string }
const cache = new Map<string, Built>();
/** Parts that belong to the head: free to sit wherever the skin beside them goes. Everything else is cloth and must stay outside it. */
const GROWN = /^(hair|beard|hat|glasses|mask)-/;

/** Triangles a person may have at each level. */
export const BUDGET = [45000, 14000, 5000];
export function build(look: Appearance): Built {
  const names = partsFor(look).filter(hasPart), key = [look.species, sexOf(look), look.body, look.head, look.eyes, look.nose, look.mouth, look.age ?? 0, ...names].join('|'), hit = cache.get(key);
  if (hit) { hit.refs++; return hit; }
  const parts = names.map(getPart), crab = look.species === 'crab', h = crab ? null : getHuman(), m = crab ? null : makePerson(look), n0 = h?.n ?? 0, n = parts.reduce((s, p) => s + p.n, n0);
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), bind = new Float32Array(n * 3), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), pm = new Uint8Array(n * 4), fx = new Uint16Array(n * 2), idx: number[][] = [[], [], []];
  if (h && m) { // the person
    const of = slots().of, off = new Uint8Array(h.n); for (const p of parts) if (p.cover) for (let i = 0; i < h.n; i++) if (p.cover[i >> 3] & (1 << (i & 7))) off[i] = 1;
    pos.set(m.pos); bind.set(h.pos); bi.set(h.bi); bw.set(h.bw); for (let i = 0; i < h.n; i++) { for (let k = 0; k < 3; k++) nor[i * 4 + k] = m.nor[i * 3 + k] * 127; nor[i * 4 + 3] = h.ao[i] >> 1; pm[i * 4] = h.mat[i]; for (let k = 0; k < 3; k++) pm[i * 4 + 1 + k] = h.paint[i * 3 + k]; fx[i * 2] = of[i]; }
    h.lods.forEach((l, k) => { for (let t = 0; t < l.length; t += 3) { const a = l[t], b = l[t + 1], c = l[t + 2]; if (off[a] + off[b] + off[c] < (k < 2 ? 3 : 2) /* big triangles poke out of a sleeve by one corner */) idx[k].push(a, b, c); } });
  }
  const s = (a: number, b: number, q: number) => { const t = Math.min(1, Math.max(0, (q - a) / (b - a))); return t * t * (3 - 2 * t); }, press = names.includes('hat-headband') ? (y: number, z: number) => s(0.046, 0.024, Math.abs(y - 1.748 - 0.1 * (z - 0.05))) : names.some(n => /^hat-(?!headphones|visor)/.test(n)) ? (y: number, z: number) => s(1.7, 1.73, y - 0.12 * (z - 0.05)) : undefined;
  // Almost every look fits its budget as baked. The few that pile everything on take plainer versions of the least looked-at things until they do.
  const total = [0, 1, 2].map(k => idx[k].length / 3 + parts.reduce((s, p) => s + p.lods[k].length / 3, 0)), plain = new Map<string, number>();
  for (const slot of ['wrist', 'neck', 'sock', 'bottom', 'beard', 'top', 'hat', 'mask', 'glasses', 'hair', 'shoe']) for (const p of parts) if (p.name.startsWith(slot + '-')) for (let k = 0; k < 3; k++) if (total[k] > BUDGET[k] && (k < 2 || /^(wrist|neck|sock|glasses|beard)$/.test(slot) /* a beard is painted on the skin as well */)) { total[k] -= (p.lods[k].length - (k < 2 ? p.lods[k + 1].length : 0)) / 3; plain.set(p.name + k, 1); }
  let v = n0; for (const p of parts) { const gone = press && /^hair-/.test(p.name) ? new Uint8Array(p.n) : undefined;
    if (m) carry(p, m, pos, v, GROWN.test(p.name) ? 0 : 0.004, /^beard-/.test(p.name) ? fx : undefined, /^hair-/.test(p.name) ? press : undefined, gone); else pos.set(p.pos, v * 3);
    bind.set(p.rest, v * 3); if (crab) for (let i = 0; i < p.n; i++) if (p.mat[i] === MAT.eye) for (let k = 0; k < 3; k++) bind[(v + i) * 3 + k] = (p.rest[i * 3 + k] - CRAB_EYE[k] * (k || p.rest[i * 3] > 0 ? 1 : -1)) / CRAB_EYE_R; // eyes are drawn on a unit ball
    bi.set(p.bi, v * 4); bw.set(p.bw, v * 4);
    for (let i = 0; i < p.n; i++) { const o = (v + i) * 4; for (let k = 0; k < 3; k++) nor[o + k] = p.nor[i * 3 + k] * 127; nor[o + 3] = p.ao[i] >> 1; pm[o] = p.mat[i]; pm[o + 1] = p.paint[i * 4]; pm[o + 2] = p.paint[i * 4 + 1]; pm[o + 3] = p.paint[i * 4 + 2]; fx[(v + i) * 2 + 1] = p.dir[i]; }
    p.lods.forEach((full, k) => { const l = !plain.has(p.name + k) ? full : k < 2 ? p.lods[k + 1] : []; for (let t = 0; t < l.length; t += 3) if (!gone || !(gone[l[t]] || gone[l[t + 1]] || gone[l[t + 2]])) idx[k].push(l[t] + v, l[t + 1] + v, l[t + 2] + v); }); v += p.n;
  }
  const attrs: [string, THREE.BufferAttribute][] = [['position', new THREE.BufferAttribute(pos, 3)], ['normal', new THREE.BufferAttribute(nor, 4, true)], ['aBind', new THREE.BufferAttribute(bind, 3)], ['skinIndex', new THREE.BufferAttribute(bi, 4)], ['skinWeight', new THREE.BufferAttribute(bw, 4, true)], ['aMat', new THREE.BufferAttribute(pm, 4)], ['aFx', new THREE.BufferAttribute(fx, 2)]];
  attrs.push(['aAO', attrs[1][1]]); // occlusion rides in the normal's spare byte
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.8), box = new THREE.Box3(new THREE.Vector3(-1.3, -0.5, -1.3), new THREE.Vector3(1.3, 2.6, 1.3));
  const lods = idx.map(ix => { const g = new THREE.BufferGeometry(); for (const [k, a] of attrs) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1)); g.boundingSphere = sphere; g.boundingBox = box; return g; });
  let joints = m?.joints, native = m?.native, inverses = m?.inverses; if (!joints || !native || !inverses) { joints = native = new Float32Array(BONES.flatMap(b => CRAB_JOINTS[b.name] ?? b.pos)); inverses = Array.from({ length: NB }, (_, i) => new THREE.Matrix4().makeTranslation(-joints![i * 3], -joints![i * 3 + 1], -joints![i * 3 + 2])); }
  const out: Built = { lods, joints, native, person: m, inverses, tris: idx.map(a => a.length / 3), verts: n, refs: 1, key };
  cache.set(key, out); return out;
}
export function release(b: Built) { if (--b.refs > 0) return; b.lods.forEach(g => g.dispose()); cache.delete(b.key); }

/** Cup and saucer as two rigid meshes about their own feet: [saucer, cup]. They use the character's material. */
let china: THREE.BufferGeometry[] | null = null;
export function prop(): THREE.BufferGeometry[] | null {
  if (china) return china; if (!hasPart('prop-tea')) return null; const p: Part = getPart('prop-tea'), O = [0, 1.37, 0.1], nor = new Int8Array(p.n * 4), pos = new Float32Array(p.n * 3), pm = new Uint8Array(p.n * 4);
  for (let i = 0; i < p.n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = p.pos[i * 3 + k] - O[k]; nor[i * 4 + k] = p.nor[i * 3 + k] * 127; } nor[i * 4 + 3] = p.ao[i] >> 1; pm[i * 4] = p.mat[i]; }
  return china = [B.pend, B.strR].map(bone => { const g = new THREE.BufferGeometry(), ix: number[] = [], l = p.lods[0]; for (let t = 0; t < l.length; t += 3) if (p.bi[l[t] * 4] === bone) ix.push(l[t], l[t + 1], l[t + 2]); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aAO', g.getAttribute('normal')); g.setAttribute('aBind', g.getAttribute('position')); g.setAttribute('aMat', new THREE.BufferAttribute(pm, 4)); g.setAttribute('aFx', new THREE.BufferAttribute(new Uint16Array(p.n * 2), 2)); g.setIndex(ix); return g; });
}
