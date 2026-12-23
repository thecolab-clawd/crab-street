// node tools/bake.mjs [name-prefix ...]   Rebakes matching parts (all by default), then writes public/chars/pack.bin.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';
import { PARTS } from './parts.ts';
import { rayAO } from './sim.ts';
import { Shell } from './shell.ts';
import { bakeMesh, bakePiece, join, type Baked } from './mesh.ts';
import { human, type Human } from './part_human.ts';
import './part_all.ts';
import { crowdJobs } from './part_crowd.ts';
import { loadPack } from '../../client/chars/pack.ts';
// BAKE_DIR and PACK_OUT let two people bake side by side without trampling each other.
const CACHE = process.env.BAKE_DIR || '.tmp/chars/parts/', PACK = process.env.PACK_OUT || 'public/chars/pack.bin';
const save = (name: string, b: Baked) => fs.writeFileSync(CACHE + name + '.bin', JSON.stringify({ n: b.ao.length, l: b.lods.map(l => l.length), r: 1, d: b.dir ? 1 : 0 }).padEnd(96) + '');
async function bake(name: string) {
  const t = Date.now(), def = PARTS[name], out: Baked[] = [];
  for (const [i, p] of def.pieces().entries()) { try { out.push('raw' in p ? await p.raw() : 'solid' in p ? await bakeMesh(p) : await bakePiece(p)); } catch (e) { throw new Error(`${name}[${i}]: ${(e as Error).message}`); } }
  const b = join(out), n = b.ao.length; if (def.ray) b.ao = rayAO(b.pos, b.nor, b.lods[0], def.ray()); write(name, b);
  return `${name.padEnd(18)} ${String(n).padStart(6)} v  ${b.lods.map(l => l.length / 3).join(' / ')} t  ${Date.now() - t} ms`;
}
function write(name: string, b: Baked) {
  save(name, b); fs.appendFileSync(CACHE + name + '.bin', Buffer.concat([b.pos, b.rest, b.nor, b.ao, b.mat, b.paint, b.bi, b.bw, ...b.lods, ...(b.dir ? [b.dir] : [])].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
}
function load(name: string): Baked {
  const f = fs.readFileSync(CACHE + name + '.bin'), h = JSON.parse(f.subarray(0, 96).toString()), n = h.n; let o = 96;
  const take = (bytes: number) => { const s = f.buffer.slice(f.byteOffset + o, f.byteOffset + o + bytes); o += bytes; return s as ArrayBuffer; };
  const pos = new Float32Array(take(n * 12));
  return { pos, rest: h.r ? new Float32Array(take(n * 12)) : pos, nor: new Float32Array(take(n * 12)), ao: new Float32Array(take(n * 4)), mat: new Uint8Array(take(n)), paint: new Uint8Array(take(n * 3)), bi: new Uint8Array(take(n * 4)), bw: new Uint8Array(take(n * 4)), lods: h.l.map((c: number) => new Uint32Array(take(c * 4))), dir: h.d ? new Uint16Array(take(n * 2)) : undefined };
}
const HUMAN = CACHE + 'human.json';
const plain = (h: Human) => JSON.stringify(h, (_k, v) => (ArrayBuffer.isView(v) ? { $: v.constructor.name, b: Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') } : v));
const revive = (t: string): Human => JSON.parse(t, (_k, v) => { if (!v?.$) return v; const b = Buffer.from(v.b, 'base64'), C = ({ Float32Array, Uint8Array, Uint32Array } as Record<string, new (b: ArrayBuffer) => unknown>)[v.$]; return new C(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); });
async function pack() {
  await MeshoptEncoder.ready;
  const chunks: Buffer[] = []; let off = 0; const put = (u: Uint8Array) => { const at = off; chunks.push(Buffer.from(u)); off += u.length; return [at, u.length]; };
  const extra = (name: string) => (fs.existsSync(CACHE + name + '.json') ? JSON.parse(fs.readFileSync(CACHE + name + '.json', 'utf8')) : undefined), parts: Record<string, unknown> = {}, names = Object.keys(PARTS).filter(n => fs.existsSync(CACHE + n + '.bin')), H = revive(fs.readFileSync(HUMAN, 'utf8'));
  for (const name of names) {
    const b = load(name), n = b.ao.length, lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], b.pos[i]); hi[i % 3] = Math.max(hi[i % 3], b.pos[i]); }
    // One step size for all axes keeps quantisation error even; 0.1 mm is below visible.
    const step = Math.max(1e-4, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 65535), a = new Uint16Array(n * 4), c = new Uint8Array(n * 4), d = new Uint8Array(n * 4);
    // Cloth also stores where each point was cut from (quarter-millimetre steps), so prints and weave follow the pattern piece.
    const cut = b.rest.some((v, i) => Math.abs(v - b.pos[i]) > 1e-4), rr = new Uint16Array(cut ? n * 4 : 0); if (cut) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) rr[i * 4 + k] = Math.round((b.rest[i * 3 + k] + 1) * 4000);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.round((b.pos[i * 3 + k] - lo[k]) / step);
      if (b.dir) a[i * 4 + 3] = b.dir[i];
      const [x, y, z] = b.nor.subarray(i * 3, i * 3 + 3), l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / l, v = y / l; if (z < 0) { const t = u; u = (1 - Math.abs(v)) * (t < 0 ? -1 : 1); v = (1 - Math.abs(t)) * (v < 0 ? -1 : 1); }
      c[i * 4] = Math.round(u * 127) + 128; c[i * 4 + 1] = Math.round(v * 127) + 128; c[i * 4 + 2] = Math.round(b.ao[i] * 31) * 8; c[i * 4 + 3] = b.mat[i];
      d.set(b.paint.subarray(i * 3, i * 3 + 3).map(q => (cut ? q & 254 : (q >> 3) << 3)), i * 4);
      // Zero unused influences so they compress away.
      for (let k = 0; k < 4; k++) if (b.bw[i * 4 + k] < 5) { b.bw[i * 4 + k] = 0; b.bi[i * 4 + k] = 0; }
      { let sum = 0; for (let k = 1; k < 4; k++) sum += b.bw[i * 4 + k] = Math.round(b.bw[i * 4 + k] / 4.25) * 4.25 | 0; b.bw[i * 4] = 255 - sum; }
    }
    const enc = (s: Uint8Array | Uint16Array, size: number) => put(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(s.buffer, s.byteOffset, s.byteLength), n, size));
    let cover: number[] | undefined; if (PARTS[name].hides) cover = put(hidden(H, b, PARTS[name].hides!));
    parts[name] = { n, lo: lo.map(v => +v.toFixed(6)), step, a: enc(a, 8), ...(cut ? { r: enc(rr, 8) } : {}), c: enc(c, 4), d: enc(d, 4), i: enc(b.bi, 4), w: enc(b.bw, 4), l: b.lods.map(l => (l.length ? [...put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(l.buffer, l.byteOffset, l.byteLength), l.length, 4)), l.length] : [0, 0, 0])), cover, meta: PARTS[name].meta ?? extra(name) };
  }
  /* The shared body, its morphs and the ten builds. */
  const q4 = (d: Float32Array, last?: number[]) => { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); const step = Math.max(last ? 2e-5 : 1e-5, m / 32000), n = d.length / 3, o = new Int16Array(n * 4); let was = 0; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) o[i * 4 + k] = Math.round(d[i * 3 + k] / step); if (last) { o[i * 4 + 3] = last[i] - was; was = last[i]; } } return [n, +step.toPrecision(6), ...put(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), n, 8))]; };
  const bytes = (n: number, size: number, f: (i: number, k: number) => number) => { const u = new Uint8Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) u[i * size + k] = f(i, k); return put(MeshoptEncoder.encodeVertexBuffer(u, n, size)); };
  const tri = (l: Uint32Array) => [...put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(l.buffer, l.byteOffset, l.byteLength), l.length, 4)), l.length], raw32 = (a: Float32Array) => { while (off % 4) { chunks.push(Buffer.alloc(1)); off++; } return put(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); };
  const person = { n: H.n, pos: q4(H.pos), info: bytes(H.n, 8, (i, k) => (k < 3 ? H.paint[i * 3 + k] : k === 3 ? Math.round(H.ao[i] * 255) : k === 4 ? H.mat[i] : 0)), i: bytes(H.n, 4, (i, k) => H.bi[i * 4 + k]), w: bytes(H.n, 4, (i, k) => H.bw[i * 4 + k]), l: H.lods.map(tri), skin: tri(H.skin), morphs: Object.fromEntries(Object.entries(H.morphs).map(([k, m]) => [k, q4(m.d, m.at)])), bodies: Object.fromEntries(Object.entries(H.bodies).map(([k, b]) => [k, { k: b.k, size: b.size, native: raw32(b.native), rest: raw32(b.rest), R: raw32(b.R) }])), eyes: H.eyes, eyeR: H.eyeR, expr: H.expr, faces: H.faces };
  const head = Buffer.from(JSON.stringify({ v: 2, person, parts })), size = Buffer.alloc(4); size.writeUInt32LE(head.length);
  const raw = Buffer.concat([size, head, ...chunks]), gz = zlib.gzipSync(raw, { level: 9 });
  fs.mkdirSync(path.dirname(PACK), { recursive: true }); fs.writeFileSync(PACK, gz);
  console.log(`pack: ${names.length} parts, ${(raw.length / 1e6).toFixed(2)} MB raw, ${(gz.length / 1e6).toFixed(2)} MB gzip`);
}
/** Skin that can never be seen under this part: there is cloth within reach straight out from it, and no edge of that cloth nearby. */
function hidden(H: Human, b: Baked, o: NonNullable<(typeof PARTS)[string]['hides']>) {
  const bits = new Uint8Array(Math.ceil(H.n / 8)), idx = b.lods[0].filter((_, i, a) => { const t = i - (i % 3); return !o.skip?.includes(b.mat[a[t]]); }), f = new Shell(b.pos, idx); for (let i = 0; i < H.eyes; i++) { if (H.mat[i] !== 0) continue; const p = H.pos.subarray(i * 3, i * 3 + 3), n = H.nor.subarray(i * 3, i * 3 + 3); if (o.also?.(p[0], p[1], p[2]) || f.hides(p, n, o.reach, o.edge)) bits[i >> 3] |= 1 << (i & 7); } return bits;
}
if (isMainThread) {
  fs.mkdirSync(CACHE, { recursive: true });
  const want = process.argv.slice(2); if (!fs.existsSync(HUMAN) || !want.length || want.some(w => 'human'.startsWith(w) && w !== '-')) { const t = Date.now(), h = await human(); fs.writeFileSync(HUMAN, plain(h)); console.log(`human ${h.n} v  ${h.lods.map(l => l.length / 3).join(' / ')} t  ${Object.keys(h.morphs).length} morphs  ${Date.now() - t} ms`); }
  const todo = Object.keys(PARTS).filter(n => want[0] !== '-' && !n.startsWith('crowd') && (!want.length || want.some(w => n.startsWith(w))));
  const jobs = [...todo]; let failed = 0;
  await Promise.all(Array.from({ length: Math.min(+(process.env.BAKE_THREADS || 5), jobs.length) }, () => new Promise<void>(res => {
    const w = new Worker(fileURLToPath(import.meta.url)), next = () => { const n = jobs.shift(); if (n) w.postMessage(n); else { w.terminate(); res(); } };
    w.on('message', (m: string) => { if (m.startsWith('!')) failed++; console.log(m); next(); }); w.on('error', e => { console.error(e); failed++; res(); }); next();
  })));
  // The stands wear what has just been baked, so they come last and the pack is written twice.
  if (want[0] !== '-' && (!want.length || want.some(w => 'crowd-0'.startsWith(w) || w.startsWith('crowd-')))) {
    await pack(); const real = globalThis.fetch; globalThis.fetch = (async () => new Response(fs.readFileSync(PACK))) as typeof fetch; await loadPack('pack'); globalThis.fetch = real;
    for (const j of crowdJobs()) { const t = Date.now(), { b, meta } = await j.make(); write(j.name, b); fs.writeFileSync(CACHE + j.name + '.json', JSON.stringify(meta)); console.log(`${j.name.padEnd(18)} ${String(b.ao.length).padStart(6)} v  ${b.lods.map(l => l.length / 3).join(' / ')} t  ${Date.now() - t} ms`); }
  }
  await pack(); if (failed) process.exitCode = 1;
} else parentPort!.on('message', async (n: string) => { try { parentPort!.postMessage(await bake(n)); } catch (e) { parentPort!.postMessage('! ' + (e as Error).stack); } });
