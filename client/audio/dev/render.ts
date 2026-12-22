// Dev tool: node .tmp/audio/render.mjs [--balance] [--harmony] [--wav] [--spec] [ids...]. Renders tracks faster than real time and measures them.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { Engine, buildKit } from '../synth/engine.ts'; import type { Song } from '../synth/song.ts';
import { SONG_IDS, song } from '../tracks/index.ts'; import { LEVELS } from '../tracks/levels.ts'; import type { TrackId } from '../tracklist.ts';
import { BANDS, TARGET, dbf, lowMono, lufs, octaves, onsets, rms, spectro, stepAt, truePeak, wav } from './analyse.ts'; import { checkHarmony } from './harmony.ts';
const args = process.argv.slice(2), flag = (f: string) => args.includes('--' + f), ids = (args.filter(a => !a.startsWith('--')) as TrackId[]), list = ids.length ? ids : SONG_IDS, SR = 48000;
export const kitOf = (s: Song, sr = SR) => { const g = buildKit(s, sr); for (;;) { const r = g.next(); if (r.done) return r.value; } };
export function renderAll(s: Song, kit: Record<string, Float32Array[]>, bars = s.m.bars, start = 0, wrap = true): Float32Array[] { const e = new Engine(s, kit, SR, start, wrap), n = e.bar * bars, out = [0, 1, 2, 3, 4].map(() => new Float32Array(n)); e.render(out, 0, n); return out; }
export const mix = (c: Float32Array[]) => { const L = new Float32Array(c[0].length), R = L.slice(); for (let i = 0; i < L.length; i++) { L[i] = c[0][i] + c[1][i] + c[3][i]; R[i] = c[0][i] + c[2][i] + c[4][i]; } return [L, R]; };
export function png(px: Uint8Array, W: number, H: number): Buffer { const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1); } const ch = (t: string, d: Buffer) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; }; const h = Buffer.alloc(13); h.writeUInt32BE(W, 0); h.writeUInt32BE(H, 4); h[8] = 8; h[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', h), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]); }
const f1 = (n: number) => n.toFixed(1), OUT = 'shots/audio'; fs.mkdirSync(OUT, { recursive: true });

/** Solo each strip through the engine with a transparent master, measure it, and set the gain that puts it at the wanted loudness. */
function balance(id: TrackId) {
  const s = song(id), kit = kitOf(s), lv: Record<string, number> = {}, ev = s.ev, strips = s.strips, lpBars = s.m.bars; s.m.master = { ...s.m.master, thresh: 100, eq: s.m.master?.eq };
  for (const n of Object.keys(strips)) { s.ev = ev.filter(e => e.strip === n); if (!s.ev.length) { console.log(id, n, 'UNUSED'); lv[n] = -60; continue; } s.strips = { [n]: { ...strips[n], rev: 0, del: 0 } }; const autos = s.autos; s.autos = autos.filter(a => a.param !== 'rev' && a.param !== 'del'); s.levels = { [n]: -30, _master: 0 }; const [L, R] = mix(renderAll(s, kit, lpBars, 0, false)); lv[n] = +(-30 + strips[n].lvl - lufs(L, R, SR)).toFixed(2); s.autos = autos; }
  s.ev = ev; s.strips = strips; s.m.master = song(id).m.master; let g = 2; for (let k = 0; k < 3; k++) { s.levels = { ...lv, _master: g }; const [L, R] = mix(renderAll(s, kit)); g += -16 - lufs(L, R, SR); } lv._master = +g.toFixed(2); return lv;
}
if (/render\.mjs$/.test(process.argv[1])) {
if (flag('balance')) { const all = { ...LEVELS }; for (const id of list) { all[id] = balance(id); } fs.writeFileSync('.tmp/audio/levels-' + (ids.join('-') || 'all') + '.json', JSON.stringify(Object.fromEntries(list.map(i => [i, all[i]])))); }
else for (const id of list) {
  const s = song(id), h = checkHarmony(s); console.log(`\n== ${id} ${s.m.bpm}bpm ${s.m.bars} bars ${f1(s.m.bars * 240 / s.m.bpm)}s, loop ${f1((s.m.bars - s.m.loopBar) * 240 / s.m.bpm)}s; pitched notes ${h.notes}, chromatic ${h.outOfScale}, issues ${h.issues.length}`); for (const i of h.issues.slice(0, 25)) console.log('   ' + i); if (flag('harmony')) continue;
  const now = () => process.cpuUsage().user / 1000, t0 = now(), kit = kitOf(s), t1 = now(), c = renderAll(s, kit, s.m.bars + 2), t2 = now(), bar = c[0].length / (s.m.bars + 2), full = c.map(x => x.subarray(0, bar * s.m.bars)), [L, R] = mix(full);
  const lu = lufs(L, R, SR), tp = dbf(Math.max(truePeak(L), truePeak(R))), o = octaves(L, R, SR), ref = o[1] * 0.5 + o[2] * 0.5 + 0.5;
  console.log(`cpu: kit ${f1(t1 - t0)}ms mix ${f1(t2 - t1)}ms (${f1(c[0].length / SR * 1000 / (t2 - t1))}x)  LUFS ${f1(lu)}  TP ${f1(tp)}  crest ${f1(dbf(Math.max(...[L, R].map(x => x.reduce((a, b) => Math.max(a, Math.abs(b)), 0)))) - dbf(rms(L)))}  DC ${(L.reduce((a, b) => a + b, 0) / L.length).toExponential(1)}  lowmono ${f1(lowMono(L, R, SR))}  stems ${[[0, 0], [1, 2], [3, 4]].map(([a, b]) => f1(lufs(full[a], full[b], SR))).join(' / ')}`);
  console.log('octave vs target: ' + BANDS.map((b, i) => `${b}:${o[i] - ref - TARGET[i] >= 0 ? '+' : ''}${f1(o[i] - ref - TARGET[i])}`).join(' '));
  // Loop joins: second pass of the loop's first bar against the cached one that follows it.
  const lb = s.m.loopBar, j1 = Math.max(...c.map(x => stepAt(x.subarray(bar * (s.m.bars - 1), bar * s.m.bars), x.subarray(bar * s.m.bars, bar * (s.m.bars + 1))))), nat = Math.max(...full.map(x => stepAt(x.subarray(bar * lb, bar * (lb + 1)), x.subarray(bar * (lb + 1), bar * (lb + 2))))), j2 = Math.max(...c.map((x, k) => stepAt(x.subarray(bar * s.m.bars, bar * (s.m.bars + 1)), full[k].subarray(bar * (lb + 1), bar * (lb + 2))))), far = c.map((x, k) => { const d = x.slice(bar * (s.m.bars + 1) - 2000, bar * (s.m.bars + 1)); for (let i = 0; i < d.length; i++) d[i] -= full[k][bar * (lb + 1) - 2000 + i]; return dbf(rms(d)); });
  console.log(`loop join: step ${f1(j1)} / ${f1(j2)} (same barline unlooped ${f1(nat)}); second pass differs by ${far.map(f1).join(' ')} dB`);
  console.log('sections: ' + s.sections.map(q => { const a = q.bar * bar, b = a + q.bars * bar; return `${q.name} ${f1(lufs(L.subarray(a, b), R.subarray(a, b), SR))}LU ${f1(onsets(L, SR, a, b))}/s`; }).join(' | '));
  if (flag('wav')) fs.writeFileSync(path.join(OUT, id + '.wav'), wav([L, R], SR)); if (flag('spec')) fs.writeFileSync(path.join(OUT, id + '.png'), png(spectro(L, SR, 1400, 420, s.sections.map(q => q.bar * bar / SR)), 1400, 420));
}
}
