// AUDIO: scores checked as data, and the renderer checked for the faults you would hear: clashes, clicks, clipping, NaNs, wrong loudness.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { SONG_IDS, song } from '../client/audio/tracks/index.ts'; import { TRACKS, COURT_TRACKS } from '../client/audio/tracklist.ts'; import { JINGLES, jingle } from '../client/audio/tracks/jingles.ts';
import { checkHarmony } from '../client/audio/dev/harmony.ts'; import { dbf, lufs, stepAt } from '../client/audio/dev/analyse.ts';
import { Core } from '../client/audio/render/core.ts'; import { pack, unpack } from '../client/audio/render/codec.ts'; import type { FromCore } from '../client/audio/render/protocol.ts';
import { SFX, makeSfx } from '../client/audio/sfx/bank.ts'; import { groupOf } from '../client/audio/sfx/groups.ts';

test('every track is long enough, described correctly and in key', () => {
  assert.deepEqual([...SONG_IDS].sort(), TRACKS.map(t => t.id).sort());
  for (const id of SONG_IDS) { const s = song(id), secs = (s.m.bars - s.m.loopBar) * 240 / s.m.bpm; assert.ok(secs >= 90, `${id} loops after ${secs}s`); assert.equal(s.m.bpm, TRACKS.find(t => t.id === id)!.bpm); assert.deepEqual(checkHarmony(s).issues, [], id); for (const n of Object.keys(s.strips)) { assert.ok(n in s.levels, `${id}/${n} has no measured level`); assert.ok(s.ev.some(e => e.strip === n), `${id}/${n} is never played`); } assert.ok(s.sections.length >= 5 && s.stingBars >= 0); }
  for (const l of Object.values(COURT_TRACKS)) for (const t of l) assert.ok(SONG_IDS.includes(t));
});
test('jingles are in key', () => { for (const n of Object.keys(JINGLES)) assert.deepEqual(checkHarmony(jingle(n)).issues, [], n); });
test('the cache codec is transparent enough', () => { const x = new Float32Array(48000); for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin(i * 0.008) + 0.1 * Math.sin(i * 0.4) + 0.02 * Math.sin(i * 1.9); const y = unpack(pack(x)!); let e = 0, p = 0; for (let i = 0; i < x.length; i++) { e += (x[i] - y[i]) ** 2; p += x[i] ** 2; } assert.ok(10 * Math.log10(p / e) > 48); assert.equal(pack(new Float32Array(100)), null); });
for (const lite of [false, true]) test(`a whole track through the renderer, ${lite ? 'phone' : 'desktop'} settings`, () => {
  const bars: (Float32Array | null)[][] = []; let bytes = 0, info!: Extract<FromCore, { t: 'track' }>, sting = 0; const core = new Core(m => { if (m.t === 'track') info = m; else if (m.t === 'progress') bytes = m.bytes; else if (m.t === 'bar') bars[m.bar] = m.ch; else if (m.t === 'sting') sting = m.ch[0].length; });
  core.handle({ t: 'init', rate: 48000, lite }); core.handle({ t: 'track', gen: 1, id: 'golden', flat: false }); while (core.step()); for (let b = 0; b <= info.bars; b++) core.handle({ t: 'bar', gen: 1, bar: b, prev: b - 1 });
  assert.equal(bars.length, info.bars + 1); assert.ok(sting > 48000); assert.ok(bytes < 28e6, `${bytes} bytes cached`);
  const n = info.barLen, L = new Float32Array(n * info.bars), R = L.slice(); for (let b = 0; b < info.bars; b++) for (let i = 0; i < n; i++) { const c = bars[b], m = c[0]?.[i] ?? 0; L[b * n + i] = m + (c[1]?.[i] ?? 0) + (c[3]?.[i] ?? 0); R[b * n + i] = m + (c[2]?.[i] ?? 0) + (c[4]?.[i] ?? 0); }
  let pk = 0, dc = 0; for (const v of L) { pk = Math.max(pk, Math.abs(v)); dc += v; } assert.ok(isFinite(pk) && pk < 0.95, `peak ${pk}`); assert.ok(Math.abs(dc / L.length) < 1e-3); assert.ok(Math.abs(lufs(L, R, 48000) + 16) < 1.5, `loudness ${lufs(L, R, 48000)}`);
  const flat = (b: number, k: number) => bars[b][k] ?? new Float32Array(n); for (let k = 0; k < 5; k++) { const a = flat(info.bars, k), q = flat(info.loopBar + 1, k); let jump = 0; for (let i = 1; i < 100; i++) jump = Math.max(jump, Math.abs(q[i] - q[i - 1]), Math.abs(a[n - i] - a[n - i - 1])); assert.ok(Math.abs(q[0] - a[n - 1]) <= jump * 1.5 + 0.004, `loop seam in channel ${k}: ${dbf(Math.abs(q[0] - a[n - 1]))} dB`); } void stepAt;
});
test('every effect renders, is finite, and ends quietly', () => { for (const n of Object.keys(SFX)) { assert.ok(groupOf(n)); if (/^(am|crMurmur|crBuzz|crRoar)/.test(n)) continue; const { ch, sr } = makeSfx(n, 0, 48000, true); assert.ok(sr === 24000 || sr === 16000); for (const c of ch) { let p = 0; for (const v of c) { assert.ok(isFinite(v), n); p = Math.max(p, Math.abs(v)); } assert.ok(p > 0.01 && p <= 0.96, `${n} peak ${p}`); if (!SFX[n].loop) assert.ok(Math.abs(c[c.length - 1]) < 0.002, `${n} ends on a step`); } } });
