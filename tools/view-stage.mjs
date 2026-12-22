// Screenshot harness for courts and balls. node tools/view-stage.mjs krd,bluff default,alt game,low [quality] [WxH] [prefix]
import * as esbuild from 'esbuild'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { launch } from './chrome.mjs';
process.chdir(path.resolve(import.meta.dirname, '..'));
const [courts = 'krd', times = 'default', cams = 'game', quality = 'high', size = '1280x720', prefix = 's'] = process.argv.slice(2), [W, H] = size.split('x').map(Number), out = '.tmp/stage/view';
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync('shots/stage', { recursive: true });
await esbuild.build({ entryPoints: ['tools/view-stage.ts'], bundle: true, format: 'esm', outfile: `${out}/v.js`, define: { DEBUG: 'true' }, loader: { '.bin': 'binary', '.woff2': 'dataurl', '.glsl': 'text' }, logLevel: 'error' });
fs.writeFileSync(`${out}/index.html`, '<!doctype html><style>body{margin:0;background:#000}canvas{width:100vw;height:100vh;display:block}@font-face{font-family:"League Gothic";src:url(a.woff2)}@font-face{font-family:"Covered By Your Grace";src:url(b.woff2)}</style><canvas id=c></canvas><script type=module src=v.js></script>');
fs.copyFileSync('public/fonts/league-gothic-latin-400-normal.woff2', `${out}/a.woff2`); fs.copyFileSync('public/fonts/covered-by-your-grace-latin-400-normal.woff2', `${out}/b.woff2`);
const srv = http.createServer((q, r) => { const f = path.join(out, path.basename(q.url.split('?')[0]) || 'index.html'); fs.existsSync(f) ? r.writeHead(200, { 'content-type': f.endsWith('js') ? 'text/javascript' : f.endsWith('html') ? 'text/html' : 'font/woff2' }).end(fs.readFileSync(f)) : r.writeHead(204).end(); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
const b = await launch(), pg = await b.newPage({ viewport: { width: W, height: H } }); pg.setDefaultTimeout(400000);
const seen = new Set(); pg.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(t) && !/GPU stall|swiftshader/i.test(t)) { seen.add(t); console.log('[page]', t.slice(0, 1800)); } }); pg.on('pageerror', e => console.log('[err]', e.stack?.slice(0, 900)));
try {
  await pg.goto(`${url}?q=${quality}`); await pg.waitForFunction('window.ready');
  for (const c of courts.split(',')) for (const t of times.split(',')) {
    const t0 = Date.now(); await pg.evaluate(([c, t]) => window.load(c, t), [c, t]); const lt = Date.now() - t0;
    for (const cam of cams.split(',')) { const t1 = Date.now(), i = await pg.evaluate(k => window.shot(k), cam); const f = `shots/stage/${prefix}_${c}_${t}_${cam}.png`; const d = await pg.evaluate(() => document.querySelector('canvas').toDataURL('image/png')); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f, `${quality} calls ${i.calls} tris ${i.triangles} load ${lt}ms draw ${Date.now() - t1}ms`); }
  }
} finally { await b.close(); srv.close(); }
