// Turns a look into one merged, skinned geometry with three index buffers. Cached: eight Daves cost one Dave.
import * as THREE from 'three';
import type { Appearance } from '../../shared/types.ts';
import { getPart, hasPart, type Part } from './pack.ts';
import { makeWarp, EYES, type Warp } from './warp.ts';
import { B, MAT, NB } from './rig.ts';

export interface Built { lods: THREE.BufferGeometry[]; warp: Warp; inverses: THREE.Matrix4[]; tris: number[]; verts: number; lens: boolean; refs: number; key: string }
const cache = new Map<string, Built>();

/** Everything worn, inside out. */
export function partsFor(l: Appearance): string[] {
  if (l.species === 'crab') return ['crab', 'shoe-' + (l.shoes === 'barefoot' || l.shoes === 'jandal' ? 'runner' : l.shoes)].filter(hasPart);
  const dave = l.species === 'dave', hat = l.hat !== 'none' && !dave, eyes = EYES[l.eyes] ?? EYES.almond;
  const out = ['body', 'nails', 'eyes', 'brow-' + l.brows, 'hair-' + l.hair, dave ? 'beard-dave' : 'beard-' + l.beard];
  if (eyes.lash) out.push('lash');
  if (dave) { out.push('dave'); out.splice(1, 1); } // gloves: no nails
  else {
    const boots = l.shoes === 'gumboot';
    if (l.socks !== 'none') out.push('sock-' + l.socks);
    out.push('bottom-' + l.bottom + (boots && ['joggers', 'track', 'jeans', 'cargo'].includes(l.bottom) ? '-tucked' : ''), 'top-' + l.top, 'shoe-' + l.shoes, 'wrist-' + l.wrist, 'neck-' + l.neck, 'glasses-' + l.glasses, 'mask-' + l.mask);
    if (hat) out.push('hat-' + l.hat);
  }
  return out.map(n => (hasPart(n) ? n : n.replace('-tucked', ''))).filter(hasPart);
}

export function build(look: Appearance): Built {
  const names = partsFor(look), key = [look.species, look.body, look.head, look.eyes, look.nose, look.mouth, ...names].join('|'), hit = cache.get(key);
  if (hit) { hit.refs++; return hit; }
  const parts = names.map(getPart), warp = makeWarp(look), n = parts.reduce((s, p) => s + p.n, 0);
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), bind = new Float32Array(n * 3), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), pm = new Uint8Array(n * 4);
  const hat = parts.find(p => p.name.startsWith('hat-')), q = new Float32Array(9), idx: number[][] = [[], [], []], hidden = new Uint8Array(getBody(parts)?.n ?? 0);
  for (const p of parts) if (p.cover) for (let i = 0; i < hidden.length; i++) if (p.cover[i >> 3] & (1 << (i & 7))) hidden[i] = 1;
  // Trousers narrow where a shirt hangs over them, so two moving layers never fight for the same space.
  const hem = Number(parts.find(p => p.name.startsWith('top-'))?.meta.hem ?? 9), leg = Number(parts.find(p => p.name.startsWith('bottom-'))?.meta.end ?? 9);
  let v = 0;
  for (const p of parts) {
    const under = p.name.startsWith('bottom-'), sock = p.name.startsWith('sock-'), calf = p.name === 'body';
    const squash = hat && p.name.startsWith('hair-') ? hatSquash(hat) : null;
    for (let i = 0; i < p.n; i++, v++) {
      let x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]; const nx = p.nor[i * 3], ny = p.nor[i * 3 + 1], nz = p.nor[i * 3 + 2], m = p.mat[i];
      if (under && y > hem - 0.055) { const k = Math.min(1, (y - hem + 0.055) / 0.05) * 0.029, cx = Math.sign(x) * Math.min(Math.abs(x), 0.07), dx = x - cx, dz = z + 0.01, l = Math.hypot(dx, dz) || 1; x -= (dx / l) * k; z -= (dz / l) * k; }
      const back = under ? Math.min(1, Math.max(0, (y - hem + 0.1) / 0.04)) : (sock || calf) && y < 0.75 ? Math.min(1, Math.max(0, (y - leg + 0.07) / 0.03)) : 0;
      const eye = m === MAT.eye || m === MAT.lid || p.name === 'lash';
      if (squash) { squash(x, y, z); [x, y, z] = sq; }
      if (p.rest !== p.pos) { bind[v * 3] = p.rest[i * 3]; bind[v * 3 + 1] = p.rest[i * 3 + 1]; bind[v * 3 + 2] = p.rest[i * 3 + 2]; } else { bind[v * 3] = x; bind[v * 3 + 1] = y; bind[v * 3 + 2] = z; }
      warp.point(q, 0, x, y, z, p.bi, p.bw, i, eye);
      // Push two tangents through the same warp to get the true normal afterwards.
      const e = 0.0015, ax = Math.abs(nx) < 0.6 ? 1 : 0, ay = 1 - ax; let tx = ay * nz, ty = -ax * nz, tz = ax * ny - ay * nx; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const ux = ny * tz - nz * ty, uy = nz * tx - nx * tz, uz = nx * ty - ny * tx;
      warp.point(q, 3, x + tx * e, y + ty * e, z + tz * e, p.bi, p.bw, i, eye); warp.point(q, 6, x + ux * e, y + uy * e, z + uz * e, p.bi, p.bw, i, eye);
      const a0 = q[3] - q[0], a1 = q[4] - q[1], a2 = q[5] - q[2], b0 = q[6] - q[0], b1 = q[7] - q[1], b2 = q[8] - q[2];
      const cx = a1 * b2 - a2 * b1, cy = a2 * b0 - a0 * b2, cz = a0 * b1 - a1 * b0, cl = Math.hypot(cx, cy, cz) || 1;
      pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2]; nor[v * 4] = (cx / cl) * 127; nor[v * 4 + 1] = (cy / cl) * 127; nor[v * 4 + 2] = (cz / cl) * 127; nor[v * 4 + 3] = p.ao[i] >> 1;
      pm[v * 4] = m; pm[v * 4 + 1] = p.paint[i * 4]; pm[v * 4 + 2] = p.paint[i * 4 + 1]; pm[v * 4 + 3] = under || sock || calf && y < 0.75 ? back * 248 : p.paint[i * 4 + 2];
    }
    bi.set(p.bi, (v - p.n) * 4); bw.set(p.bw, (v - p.n) * 4);
    const o = v - p.n, isBody = p.name === 'body';
    p.lods.forEach((l, k) => { for (let t = 0; t < l.length; t += 3) { const a = l[t], b = l[t + 1], c = l[t + 2]; if (isBody && hidden[a] && hidden[b] && hidden[c]) continue; idx[k].push(a + o, b + o, c + o); } });
  }
  const attrs: [string, THREE.BufferAttribute][] = [['position', new THREE.BufferAttribute(pos, 3)], ['normal', new THREE.BufferAttribute(nor, 4, true)], ['aBind', new THREE.BufferAttribute(bind, 3)], ['skinIndex', new THREE.BufferAttribute(bi, 4)], ['skinWeight', new THREE.BufferAttribute(bw, 4, true)], ['aMat', new THREE.BufferAttribute(pm, 4)]];
  attrs.push(['aAO', attrs[1][1]]); // occlusion rides in the normal's spare byte
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.8), box = new THREE.Box3(new THREE.Vector3(-1.3, -0.5, -1.3), new THREE.Vector3(1.3, 2.6, 1.3));
  const lods = idx.map(ix => { const g = new THREE.BufferGeometry(); for (const [k, a] of attrs) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1)); g.boundingSphere = sphere; g.boundingBox = box; return g; });
  const inverses = Array.from({ length: NB }, (_, i) => new THREE.Matrix4().makeTranslation(-warp.joints[i * 3], -warp.joints[i * 3 + 1], -warp.joints[i * 3 + 2]));
  const out: Built = { lods, warp, inverses, tris: idx.map(a => a.length / 3), verts: n, lens: names.some(s => s.startsWith('glasses-')), refs: 1, key };
  cache.set(key, out); return out;
}
export function release(b: Built) { if (--b.refs > 0) return; b.lods.forEach(g => g.dispose()); cache.delete(b.key); }
const getBody = (p: Part[]) => p.find(q => q.name === 'body');

/** Hats press hair flat: anything above the brim line is pulled in to just off the scalp. */
const sq: [number, number, number] = [0, 0, 0];
function hatSquash(hat: Part) {
  const y0 = +(hat.meta.line ?? 1.7), tilt = +(hat.meta.tilt ?? 0), gap = +(hat.meta.gap ?? 0.006), soft = +(hat.meta.soft ?? 0.03);
  const band = hat.meta.band !== undefined;
  return (x: number, y: number, z: number) => {
    sq[0] = x; sq[1] = y; sq[2] = z; const over = (y - (y0 + tilt * z)) / soft; if (hat.meta.open || (band && over <= -0.5)) return;
    const dx = x / 0.107, dy = (y - 1.692) / 0.11, dz = (z + 0.02) / 0.126, r = Math.hypot(dx, dy, dz), lim = 1 + (gap + (band ? 0 : 0.95 * Math.max(0, y0 + tilt * z - y))) / 0.11; // below the brim it springs back out gradually
    if (r <= lim) return; const rel = (y - y0 - tilt * z) / 0.024, k = band ? Math.exp(-rel * rel * rel * rel) : 1, t = 1 + (lim / r - 1) * k; sq[0] = x * t; sq[1] = 1.692 + (y - 1.692) * t; sq[2] = -0.02 + (z + 0.02) * t;
  };
}

/** Cup and saucer as two rigid meshes about their own feet: [saucer, cup]. They use the character's material. */
let china: THREE.BufferGeometry[] | null = null;
export function prop(): THREE.BufferGeometry[] | null {
  if (china) return china; if (!hasPart('prop-tea')) return null; const p = getPart('prop-tea'), O = [0, 1.37, 0.1], nor = new Int8Array(p.n * 4), pos = new Float32Array(p.n * 3), pm = new Uint8Array(p.n * 4);
  for (let i = 0; i < p.n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = p.pos[i * 3 + k] - O[k]; nor[i * 4 + k] = p.nor[i * 3 + k] * 127; } nor[i * 4 + 3] = p.ao[i] >> 1; pm[i * 4] = p.mat[i]; }
  return china = [B.pend, B.strR].map(bone => { const g = new THREE.BufferGeometry(), ix: number[] = [], l = p.lods[0]; for (let t = 0; t < l.length; t += 3) if (p.bi[l[t] * 4] === bone) ix.push(l[t], l[t + 1], l[t + 2]); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aAO', g.getAttribute('normal')); g.setAttribute('aBind', g.getAttribute('position')); g.setAttribute('aMat', new THREE.BufferAttribute(pm, 4)); g.setIndex(ix); return g; });
}
