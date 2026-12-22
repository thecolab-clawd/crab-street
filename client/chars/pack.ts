// Decodes public/chars/pack.bin (written by tools/bake) into typed arrays.
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Part {
  name: string; n: number;
  pos: Float32Array;   // bind pose, metres
  rest: Float32Array;  // where cloth was cut from; same as pos for everything else
  nor: Float32Array; ao: Uint8Array; mat: Uint8Array; paint: Uint8Array; // paint: 4 bytes a vertex, three used
  bi: Uint8Array; bw: Uint8Array;
  lods: Uint32Array[];
  cover: Uint8Array | null; // bit per body vertex: hidden while this part is worn
  meta: Record<string, number | string | boolean>;
}
interface Entry { n: number; lo: number[]; step: number; a: number[]; r?: number[]; c: number[]; d: number[]; i: number[]; w: number[]; l: number[][]; cover?: number[]; meta?: Part['meta'] }
let entries: Record<string, Entry> = {}, blob = new Uint8Array(0);
const parts = new Map<string, Part>();

export async function loadPack(url: string, onProgress?: (f: number) => void) {
  const res = await fetch(url); if (!res.ok || !res.body) throw new Error(`character pack: ${res.status}`);
  const total = +(res.headers.get('content-length') || 0), reader = res.body.getReader(), got: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; got.push(value); n += value.length; if (total) onProgress?.(Math.min(0.9, (n / total) * 0.9)); }
  let raw = new Uint8Array(n); { let o = 0; for (const g of got) { raw.set(g, o); o += g.length; } }
  // Some servers unpack gzip for us; only do it if the magic bytes are still there.
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const hl = new DataView(raw.buffer).getUint32(0, true); entries = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))).parts; blob = raw.subarray(4 + hl); parts.clear();
  await MeshoptDecoder.ready; onProgress?.(1);
}
export const hasPart = (name: string) => name in entries;
export const partNames = () => Object.keys(entries);

export function getPart(name: string): Part {
  const hit = parts.get(name); if (hit) return hit;
  const e = entries[name]; if (!e) throw new Error(`no part ${name}`);
  const n = e.n, src = ([o, l]: number[]) => blob.subarray(o, o + l), vb = (r: number[], size: number) => { const o = new Uint8Array(n * size); MeshoptDecoder.decodeVertexBuffer(o, n, size, src(r)); return o; };
  const a = new Uint16Array(vb(e.a, 8).buffer), c = vb(e.c, 4), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ao = new Uint8Array(n), mat = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = e.lo[k] + a[i * 4 + k] * e.step;
    let u = (c[i * 4] - 128) / 127, v = (c[i * 4 + 1] - 128) / 127; const z = 1 - Math.abs(u) - Math.abs(v);
    if (z < 0) { const t = u; u = (1 - Math.abs(v)) * (t < 0 ? -1 : 1); v = (1 - Math.abs(t)) * (v < 0 ? -1 : 1); }
    const l = Math.hypot(u, v, z) || 1; nor[i * 3] = u / l; nor[i * 3 + 1] = v / l; nor[i * 3 + 2] = z / l; ao[i] = c[i * 4 + 2]; mat[i] = c[i * 4 + 3];
  }
  let rest = pos; if (e.r) { const q = new Uint16Array(vb(e.r, 8).buffer); rest = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) rest[i * 3 + k] = q[i * 4 + k] / 4000 - 1; }
  const lods = e.l.map(([o, l, count]) => { const t = new Uint8Array(count * 4); if (count) MeshoptDecoder.decodeIndexBuffer(t, count, 4, blob.subarray(o, o + l)); return new Uint32Array(t.buffer); });
  const p: Part = { name, n, pos, rest, nor, ao, mat, paint: vb(e.d, 4), bi: vb(e.i, 4), bw: vb(e.w, 4), lods, cover: e.cover ? src(e.cover) : null, meta: e.meta ?? {} };
  parts.set(name, p); return p;
}
