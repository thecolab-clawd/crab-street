// Packs the few MakeHuman assets we use into tools/bake/base/human.bin.gz, so the bake never needs the checkout.
//   node tools/bake/import.mjs <path to makehuman/data>
// Only bundled assets under CC0 1.0 are read (LICENSE.ASSETS.md of that project), and every file has to say so itself.
// These readers are our own, written from the look of the data files; no MakeHuman program code is used here.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const root = process.argv[2]; if (!root) throw new Error('usage: import.mjs <makehuman/data>');
const read = f => { const s = fs.readFileSync(path.join(root, f), 'utf8'); if (!/CC0/.test(s.slice(0, 700)) && !/"license": "CC0"/.test(s)) throw new Error(`${f} does not state CC0`); return s; };

/* The mesh. Body, tongue, joint markers, eyes, lashes and teeth are the first 15128 points; clothing helpers after that are left behind. */
const KEEP = 15128, xyz = [], uv = [], groups = {}, order = []; let g = '';
for (const line of read('3dobjs/base.obj').split('\n')) {
  const p = line.trim().split(/\s+/);
  if (p[0] === 'v') xyz.push(p.slice(1, 4).map(Number)); else if (p[0] === 'vt') uv.push(p.slice(1, 3).map(Number)); else if (p[0] === 'g') { g = p[1]; if (!groups[g]) { groups[g] = []; order.push(g); } }
  else if (p[0] === 'f') groups[g].push(p.slice(1).map(q => q.split('/').map(n => +n - 1)));
}
const joints = {}, faces = [], parts = {};
for (const n of order) {
  const f = groups[n], first = Math.min(...f.flat().map(q => q[0]));
  if (n.startsWith('joint-')) { if (first < KEEP) joints[n.slice(6)] = first; continue; }
  const name = n === 'body' ? 'body' : /eyelashes/.test(n) ? 'lash' : /-(l|r)-eye$/.test(n) ? 'eye' : /teeth/.test(n) ? 'teeth' : /tongue/.test(n) ? 'tongue' : ''; if (!name) continue;
  (parts[name] ??= []).push([faces.length / 8, f.length]); for (const q of f) for (let k = 0; k < 4; k++) faces.push(...(q[k] ?? q[2]));
}

/* Morph targets: adults only. */
const list = d => fs.readdirSync(path.join(root, 'targets', d)).filter(f => f.endsWith('.target')).map(f => `${d}/${f.slice(0, -7)}`);
const M = 'macrodetails/', want = [
  ...['african', 'asian', 'caucasian'].flatMap(r => ['male', 'female'].map(s => `${M}${r}-${s}-young`)), `${M}caucasian-male-old`, `${M}caucasian-female-old`,
  ...['male', 'female'].flatMap(s => [...['averagemuscle', 'maxmuscle'].flatMap(m => ['minweight', 'averageweight', 'maxweight'].map(w => `${M}universal-${s}-young-${m}-${w}`)), `${M}universal-${s}-old-averagemuscle-averageweight`,
    ...['averagemuscle', 'maxmuscle'].flatMap(m => [`${M}height/${s}-young-${m}-averageweight-maxheight`, `${M}height/${s}-young-${m}-averageweight-minheight`, `${M}proportions/${s}-young-${m}-averageweight-idealproportions`])]),
  ...['averagemuscle', 'maxmuscle'].map(m => `breast/female-young-${m}-averageweight-mincup-averagefirmness`),
  ...['head', 'forehead', 'eyebrows', 'eyes', 'nose', 'mouth', 'ears', 'chin', 'cheek', 'neck'].flatMap(list),
  ...list('armslegs').filter(f => !/foot-trans|hand-trans|fingers-distance/.test(f)), ...list('torso').filter(f => !/trans/.test(f)), ...list('hip').filter(f => !/trans/.test(f)), ...list('buttocks'), ...list('stomach').filter(f => /tone/.test(f)), ...list('measure'),
  ...list('asym').filter(f => !/breast|trunk/.test(f)), ...['african', 'asian', 'caucasian'].flatMap(r => list(`expression/units/${r}`)),
];
const bytes = [], num = n => { n = n < 0 ? -2 * n - 1 : 2 * n; while (n > 127) { bytes.push((n & 127) | 128); n >>>= 7; } bytes.push(n); }, targets = {};
for (const t of want) {
  const rows = read(`targets/${t}.target`).split('\n').filter(l => l && !l.startsWith('#')).map(l => l.trim().split(/\s+/).map(Number)).filter(r => r[0] < KEEP && (r[1] || r[2] || r[3])).sort((a, b) => a[0] - b[0]); let last = 0; const at = bytes.length;
  for (const r of rows) { num(r[0] - last); last = r[0]; } for (let k = 1; k < 4; k++) for (const r of rows) num(Math.round(r[k] * 1000));
  targets[t.replace(/^macrodetails\//, '').replace(/^expression\/units\//, 'x/')] = [at, rows.length];
}

/* Bone weights, by the source's own bone names. */
const W = JSON.parse(read('rigs/default_weights.mhw')).weights, bones = Object.keys(W), per = Array.from({ length: KEEP }, () => []);
bones.forEach((b, i) => { for (const [v, w] of W[b]) if (v < KEEP) per[v].push([i, w]); });
const wcount = new Uint8Array(per.map(p => p.length)), wbone = new Uint8Array(per.flatMap(p => p.map(q => q[0]))), wval = new Uint16Array(per.flatMap(p => p.map(q => Math.round(q[1] * 1000))));

const arrays = { xyz: new Int16Array(xyz.slice(0, KEEP).flat().map(v => Math.round(v * 1000))), uv: new Uint16Array(uv.flat().map(v => Math.round(Math.min(1, Math.max(0, v)) * 65535))), faces: new Uint16Array(faces), wcount, wbone, wval, targets: new Uint8Array(bytes) }, index = {}, chunks = []; let off = 0;
for (const [k, a] of Object.entries(arrays)) { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (8 - (b.length % 8)) % 8; index[k] = [off, b.length]; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; }
const head = Buffer.from(JSON.stringify({ source: 'MakeHuman base mesh hm08, targets, weights and joint markers. CC0 1.0.', n: KEEP, parts, joints, bones, targets, index })), size = Buffer.alloc(4); size.writeUInt32LE(head.length);
const out = path.resolve(import.meta.dirname, 'base/human.bin.gz'), gz = zlib.gzipSync(Buffer.concat([size, head, ...chunks]), { level: 9 }); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, gz);
console.log(`${want.length} targets, ${faces.length / 8} faces, ${uv.length} uvs -> ${(gz.length / 1e6).toFixed(2)} MB`);
