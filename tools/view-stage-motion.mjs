// Flicker finder. Renders a run of consecutive 60 Hz frames and marks pixels that jump and come straight back, which is what
// shimmer, z-fighting and shadow crawl look like. Smooth motion changes a pixel once; flicker reverses. Second differences tell them apart.
//   node tools/view-stage-motion.mjs bluff default tele [pan m/s] [frames] [WxH] [quality] [name of a mesh to hide]
import * as esbuild from 'esbuild'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { launch } from './chrome.mjs';
process.chdir(path.resolve(import.meta.dirname, '..'));
const [courts = 'bluff', times = 'default', cams = 'tele', pan = '0', frames = '12', size = '640x360', quality = 'high', hide = ''] = process.argv.slice(2), [W, H] = size.split('x').map(Number), N = +frames, out = '.tmp/stage/motion';
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync('shots/stage', { recursive: true });
await esbuild.build({ entryPoints: ['tools/view-stage.ts'], bundle: true, format: 'esm', outfile: `${out}/v.js`, define: { DEBUG: 'true' }, loader: { '.bin': 'binary' }, logLevel: 'error' });
fs.writeFileSync(`${out}/index.html`, '<!doctype html><style>body{margin:0;background:#000}canvas{width:100vw;height:100vh;display:block}</style><canvas id=c></canvas><script type=module src=v.js></script>');
const srv = http.createServer((q, r) => { const f = path.join(out, path.basename(q.url.split('?')[0]) || 'index.html'); fs.existsSync(f) ? r.writeHead(200, { 'content-type': f.endsWith('js') ? 'text/javascript' : 'text/html' }).end(fs.readFileSync(f)) : r.writeHead(204).end(); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await launch(); try {
  const pg = await b.newPage({ viewport: { width: W, height: H } }); pg.setDefaultTimeout(900000); pg.on('pageerror', e => console.log('[err]', e.message));
  await pg.goto(`http://127.0.0.1:${srv.address().port}/?q=${quality}&bare=1&still=1&hide=${hide}`); await pg.waitForFunction('window.ready');
  for (const c of courts.split(',')) for (const t of times.split(',')) {
    await pg.evaluate(([c, t]) => window.load(c, t), [c, t]);
    for (const cam of cams.split(',')) {
      const r = await pg.evaluate(async ([cam, N, pan]) => {
        const cv = document.querySelector('canvas'), w = cv.width, h = cv.height, o = document.createElement('canvas'); o.width = w; o.height = h; const x = o.getContext('2d', { willReadFrequently: true });
        const F = []; let base = null; for (let i = 0; i < N; i++) { window.frame(cam, i, pan); x.drawImage(cv, 0, 0); const d = x.getImageData(0, 0, w, h).data, l = new Float32Array(w * h); for (let k = 0; k < l.length; k++) l[k] = d[k * 4] * .25 + d[k * 4 + 1] * .65 + d[k * 4 + 2] * .1; F.push(l); if (i === N >> 1) base = x.getImageData(0, 0, w, h); if (i % 3 === 0) await new Promise(r => setTimeout(r)); }
        // Reversal energy: a step up followed by a step down of similar size.
        const e = new Float32Array(w * h); for (let i = 1; i < N - 1; i++) for (let k = 0; k < e.length; k++) { const a = F[i][k] - F[i - 1][k], b = F[i + 1][k] - F[i][k]; if (a * b < 0) e[k] += Math.min(Math.abs(a), Math.abs(b)); }
        let bad = 0, sum = 0; const gx = 8, gy = 6, grid = new Float32Array(gx * gy), d = base.data; for (let k = 0; k < e.length; k++) { const v = e[k] / (N - 2); sum += v; if (v > 3) { bad++; grid[(k / w / h * gy | 0) * gx + (k % w / w * gx | 0)]++; } const g = (d[k * 4] + d[k * 4 + 1] + d[k * 4 + 2]) / 9, q = Math.min(1, v / 8); d[k * 4] = g + q * 255; d[k * 4 + 1] = g + (q > .5 ? (q - .5) * 400 : 0); d[k * 4 + 2] = g; }
        // Largest single-frame jump of the whole picture catches pops and cloud or water loops.
        let pop = 0, at = 0; for (let i = 1; i < N; i++) { let s = 0; for (let k = 0; k < e.length; k++) s += Math.abs(F[i][k] - F[i - 1][k]); s /= e.length; if (s > pop) { pop = s; at = i; } }
        x.putImageData(base, 0, 0); return { png: o.toDataURL('image/png'), bad: bad / e.length * 100, mean: sum / e.length, pop, at, grid: [...grid].map(v => Math.round(v / (w * h / gx / gy) * 100)) };
      }, [cam, N, +pan]);
      const f = `shots/stage/motion_${c}_${t}_${cam}_${pan}.png`; fs.writeFileSync(f, Buffer.from(r.png.split(',')[1], 'base64'));
      console.log(`${f}  flickering ${r.bad.toFixed(2)}%  mean ${r.mean.toFixed(3)}  biggest frame step ${r.pop.toFixed(2)} at ${r.at}`); for (let j = 0; j < 6; j++) console.log('   ' + r.grid.slice(j * 8, j * 8 + 8).map(v => String(v).padStart(3)).join(''));
    }
  }
} finally { await b.close(); srv.close(); } process.exit(0);
