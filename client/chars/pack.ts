// Decodes public/chars/pack.bin (written by tools/bake) into typed arrays: loose parts (clothes, hair, Clawd) and the one shared human body.
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Part {
  name: string; n: number;
  pos: Float32Array;   // bind pose, metres
  rest: Float32Array;  // where cloth was cut from, or the way hair grows; same as pos for everything else
  nor: Float32Array; ao: Uint8Array; mat: Uint8Array; paint: Uint8Array; // paint: 4 bytes a vertex, three used
  bi: Uint8Array; bw: Uint8Array; dir: Uint16Array; // dir: the way a strand of hair runs, octahedral
  lods: Uint32Array[];
  cover: Uint8Array | null; // bit per body vertex: hidden while this part is worn
  meta: Record<string, number | string | boolean>;
}
export interface Morph { at: Uint32Array; d: Float32Array }
export interface Build { k: number; size: number; native: Float32Array; rest: Float32Array; R: Float32Array }
/** The body in the pose it was modelled in, athletic male build. Morphs turn it into anyone else; builds hold each skeleton. */
export interface Human { n: number; pos: Float32Array; ao: Uint8Array; mat: Uint8Array; paint: Uint8Array; bi: Uint8Array; bw: Uint8Array; lods: Uint32Array[]; skin: Uint32Array; eyes: number; eyeR: number; expr: string[]; faces: number; morph(name: string): Morph | null; build(name: string): Build }
interface Entry { n: number; lo: number[]; step: number; a: number[]; r?: number[]; c: number[]; d: number[]; i: number[]; w: number[]; l: number[][]; cover?: number[]; meta?: Part['meta'] }
interface PersonEntry { n: number; pos: number[]; info: number[]; i: number[]; w: number[]; l: number[][]; skin: number[]; morphs: Record<string, number[]>; bodies: Record<string, { k: number; size: number; native: number[]; rest: number[]; R: number[] }>; eyes: number; eyeR: number; expr: string[]; faces: number }
let entries: Record<string, Entry> = {}, person: PersonEntry | null = null, made: Human | null = null, blob = new Uint8Array(0);
const parts = new Map<string, Part>();

export async function loadPack(url: string, onProgress?: (f: number) => void) {
  const res = await fetch(url); if (!res.ok || !res.body) throw new Error(`character pack: ${res.status}`);
  const total = +(res.headers.get('content-length') || 0), reader = res.body.getReader(), got: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; got.push(value); n += value.length; if (total) onProgress?.(Math.min(0.9, (n / total) * 0.9)); }
  let raw = new Uint8Array(n); { let o = 0; for (const g of got) { raw.set(g, o); o += g.length; } }
  // Some servers unpack gzip for us; only do it if the magic bytes are still there.
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const hl = new DataView(raw.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))); entries = head.parts; person = head.person ?? null; made = null; blob = raw.subarray(4 + hl); parts.clear();
  await MeshoptDecoder.ready; onProgress?.(1);
}
export const hasPart = (name: string) => name in entries;
export const partNames = () => Object.keys(entries);
const src = (o: number, l: number) => blob.subarray(o, o + l), vb = (n: number, size: number, o: number, l: number) => { const u = new Uint8Array(n * size); MeshoptDecoder.decodeVertexBuffer(u, n, size, src(o, l)); return u; };
const tri = ([o, l, count]: number[]) => { const t = new Uint8Array(count * 4); if (count) MeshoptDecoder.decodeIndexBuffer(t, count, 4, src(o, l)); return new Uint32Array(t.buffer); };

export function getPart(name: string): Part {
  const hit = parts.get(name); if (hit) return hit;
  const e = entries[name]; if (!e) throw new Error(`no part ${name}`);
  const n = e.n, V = (r: number[], size: number) => vb(n, size, r[0], r[1]);
  const a = new Uint16Array(V(e.a, 8).buffer), c = V(e.c, 4), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ao = new Uint8Array(n), mat = new Uint8Array(n), dir = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    dir[i] = a[i * 4 + 3]; for (let k = 0; k < 3; k++) pos[i * 3 + k] = e.lo[k] + a[i * 4 + k] * e.step;
    let u = (c[i * 4] - 128) / 127, v = (c[i * 4 + 1] - 128) / 127; const z = 1 - Math.abs(u) - Math.abs(v);
    if (z < 0) { const t = u; u = (1 - Math.abs(v)) * (t < 0 ? -1 : 1); v = (1 - Math.abs(t)) * (v < 0 ? -1 : 1); }
    const l = Math.hypot(u, v, z) || 1; nor[i * 3] = u / l; nor[i * 3 + 1] = v / l; nor[i * 3 + 2] = z / l; ao[i] = c[i * 4 + 2]; mat[i] = c[i * 4 + 3];
  }
  let rest = pos; if (e.r) { const q = new Uint16Array(V(e.r, 8).buffer); rest = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) rest[i * 3 + k] = q[i * 4 + k] / 4000 - 1; }
  const p: Part = { name, n, pos, rest, nor, ao, mat, paint: V(e.d, 4), bi: V(e.i, 4), bw: V(e.w, 4), dir, lods: e.l.map(tri), cover: e.cover ? src(e.cover[0], e.cover[1]) : null, meta: e.meta ?? {} };
  parts.set(name, p); return p;
}
export function getHuman(): Human {
  if (made) return made; const e = person; if (!e) throw new Error('character pack has no people in it');
  const q4 = ([n, step, o, l]: number[], idx: boolean): Morph => { const s = new Int16Array(vb(n, 8, o, l).buffer), d = new Float32Array(n * 3), at = new Uint32Array(idx ? n : 0); let v = 0; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) d[i * 3 + k] = s[i * 4 + k] * step; if (idx) at[i] = v += s[i * 4 + 3]; } return { at, d }; };
  const n = e.n, info = vb(n, 8, e.info[0], e.info[1]), paint = new Uint8Array(n * 3), ao = new Uint8Array(n), mat = new Uint8Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) paint[i * 3 + k] = info[i * 8 + k]; ao[i] = info[i * 8 + 3]; mat[i] = info[i * 8 + 4]; }
  const morphs = new Map<string, Morph | null>(), builds = new Map<string, Build>(), f32 = ([o, l]: number[]) => new Float32Array(blob.slice(o, o + l).buffer);
  return made = {
    n, pos: q4(e.pos, false).d, ao, mat, paint, bi: vb(n, 4, e.i[0], e.i[1]), bw: vb(n, 4, e.w[0], e.w[1]), lods: e.l.map(tri), skin: tri(e.skin), eyes: e.eyes, eyeR: e.eyeR, expr: e.expr, faces: e.faces,
    morph(name) { let m = morphs.get(name); if (m === undefined) { m = e.morphs[name] ? q4(e.morphs[name], true) : null; morphs.set(name, m); } return m; },
    build(name) { let b = builds.get(name); if (!b) { const s = e.bodies[name]; b = { k: s.k, size: s.size, native: f32(s.native), rest: f32(s.rest), R: f32(s.R) }; builds.set(name, b); } return b; },
  };
}
