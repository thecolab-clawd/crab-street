// Renders a gameplay clip frame by frame, with sound. Needs ffmpeg (see tools/ffmpeg.mjs). Usage:
//   node tools/clip.mjs [--file=shots/game/clip.mp4] [--w=960 --h=540] [--fps=30] [--secs=12] [--from=goal|super|start|<seconds>] [--lead=5] [--humans=1|2] [--court=krd] [--time=alt] [--quality=high] [--seed=11] [--camera=tele] [--mute]
// The sim is deterministic, so it runs three times: once blind to find the moment, once drawing every frame at whatever speed this machine
// manages, and once in real time without drawing while the sound is recorded.
import { args, build, open, serve } from './gamelib.mjs'; import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { findFfmpeg } from './ffmpeg.mjs'; const ffmpeg = await findFfmpeg();
const W = +(args.w || 960), H = +(args.h || 540), fps = +(args.fps || 30), secs = +(args.secs || 12), from = String(args.from ?? 'goal'), lead = +(args.lead ?? 5), sub = Math.max(1, Math.round(60 / fps)), out = args.file || 'shots/game/clip.mp4';
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.mkdirSync('.tmp/game', { recursive: true });
const cfg = { court: args.court || 'krd', time: args.time || 'default', seed: +(args.seed || 11), mode: args.mode || 'first5', difficulty: args.difficulty || 'legend', humans: +(args.humans || 1) > 1 ? [{ team: 0 }, { team: 1 }] : [{ team: 0 }], powerups: args.powerups !== 'off' };
await build(); const srv = await serve(), { b, page } = await open(srv.url, { w: W, h: H, quality: args.quality || 'medium', settings: { camera: args.camera || 'tele' } });
/** Same start every time: humans are played by the match's own bots through the script hook. */
const begin = () => page.evaluate(async cfg => { await __cs.start(cfg); const c = __cs.session.config, S = __cs.sim, br = {}; for (const d of c.controllers) __cs.script(d.slot, s => { const i = s.controls.find(k => k.slot === d.slot)?.body ?? d.body; return S.think(s, c, i, br[i] ??= S.createBrain(c, i)); }); }, cfg);
await begin(); const at = from === 'start' ? 0 : /^\d/.test(from) ? Math.round(+from * 60) : await page.evaluate(k => { for (let i = 0; i < 40000; i++) { const n = __cs.log.length; __cs.step(1, 1 / 60, 'none'); if (__cs.log.slice(n).some(e => e.k === k)) return i; } return -1; }, from);
if (at < 0) { console.log(`no "${from}" in this match; try another --seed`); process.exit(1); }
const first = from === 'start' || /^\d/.test(from) ? at : Math.max(0, at - lead * 60), n = Math.round(secs * fps); console.log(`${from} at ${(at / 60).toFixed(1)} s; drawing ${n} frames from ${(first / 60).toFixed(1)} s`);
await begin(); await page.evaluate(n => __cs.step(Math.max(1, n), 1 / 60, 'none'), first);
const silent = '.tmp/game/clip-video.mp4', enc = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
const hud = args.hud !== 'off', t0 = Date.now(); // with the interface on, the page itself is photographed; without it the canvas alone, which is quicker
for (let i = 0; i < n; i++) { let j; if (hud) { await page.evaluate(k => __cs.step(k, 1 / 60, 'last'), sub); j = await page.screenshot({ type: 'jpeg', quality: 93, timeout: 300000 }); } else { const d = await page.evaluate(k => { __cs.step(k, 1 / 60, 'last'); return __cs.jpeg(.93); }, sub); j = Buffer.from(d.split(',')[1], 'base64'); } if (!enc.stdin.write(j)) await new Promise(r => enc.stdin.once('drain', r)); if (i % 60 === 59) console.log(`  ${i + 1}/${n} ${((Date.now() - t0) / (i + 1)).toFixed(0)} ms a frame`); }
enc.stdin.end(); await new Promise(r => enc.on('close', r)); let sound = null;
if (!args.mute) try {
  await page.mouse.click(5, 5); await page.evaluate(() => __cs.app.audio.unlock()); await begin();
  sound = await page.evaluate(async ([first, frames]) => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); __cs.step(Math.max(1, first), 1 / 60, 'none'); let d = __cs.app.audio.debug(); for (let i = 0; i < 900 && !(d?.ctx.state === 'running' && d.complete); i++) { await wait(200); d = __cs.app.audio.debug(); d?.music.tick?.(); } if (!d) return null;
    await wait(1500); const dest = d.ctx.createMediaStreamDestination(); d.graph.out.connect(dest); const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 }), parts = []; rec.ondataavailable = e => parts.push(e.data); const done = new Promise(r => { rec.onstop = r; }); rec.start(); const t = performance.now(); let k = 0, late = 0;
    while (k < frames) { const due = Math.min(frames, Math.floor((performance.now() - t) * .06)); late = Math.max(late, due - k); while (k < due) { __cs.step(1, 1 / 60, 'none'); k++; } await wait(4); }
    rec.stop(); await done; const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { data: btoa(s), late };
  }, [first, n * sub]);
} catch (e) { console.log('sound pass failed:', String(e).slice(0, 300)); }
if (sound?.data) { fs.writeFileSync('.tmp/game/clip.webm', Buffer.from(sound.data, 'base64')); const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', silent, '-i', '.tmp/game/clip.webm', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' }); console.log(r.status ? 'mux failed' : `sound added, worst stall ${(sound.late / 60 * 1000).toFixed(0)} ms`); } else { fs.copyFileSync(silent, out); console.log('silent clip'); }
console.log(out, `${(fs.statSync(out).size / 1e6).toFixed(1)} MB`); await b.close(); srv.close(); process.exit(0);
