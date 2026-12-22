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
// The box is shared and small; a browser that gets killed is simply started again on the shots still missing.
const seen = new Set(), todo = courts.split(',').flatMap(c => times.split(',').map(t => ({ c, t, cams: cams.split(',') })));
for (let tries = 0; todo.length && tries < 5; tries++) {
  let b; try {
    b = await launch(); const pg = await b.newPage({ viewport: { width: W, height: H } }); pg.setDefaultTimeout(600000);
    pg.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(t) && !/GPU stall|swiftshader/i.test(t)) { seen.add(t); console.log('[page]', t.slice(0, 1800)); } }); pg.on('pageerror', e => console.log('[err]', e.stack?.slice(0, 900)));
    await pg.goto(`${url}?q=${quality.replace('-bare', '&bare=1')}`); await pg.waitForFunction('window.ready');
    while (todo.length) {
      const j = todo[0], t0 = Date.now(); await pg.evaluate(([c, t]) => window.load(c, t), [j.c, j.t]); const lt = Date.now() - t0;
      if (j.cams[0] === 'torture') { console.log((await pg.evaluate(() => window.torture())).join('\n')); j.cams.shift(); }
      if (j.cams[0] === 'tally') { j.cams.shift(); await pg.evaluate(() => window.shot('tele')); console.log((await pg.evaluate(() => window.tally())).join('\n')); }
      while (j.cams.length) { const cam = j.cams[0], t1 = Date.now(), i = await pg.evaluate(k => window.shot(k), cam), f = `shots/stage/${prefix}_${j.c}_${j.t}_${cam}.png`, d = await pg.evaluate(() => document.querySelector('canvas').toDataURL('image/png')); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f, `${quality} calls ${i.calls} tris ${i.triangles} load ${lt}ms draw ${Date.now() - t1}ms`); j.cams.shift(); }
      todo.shift();
    }
  } catch (e) { console.log('[retry]', String(e.message).split('\n')[0]); if (/is not a function|Error:/.test(e.message)) tries += 2; }
  await b?.close().catch(() => {});
}
srv.close(); process.exit(0);
