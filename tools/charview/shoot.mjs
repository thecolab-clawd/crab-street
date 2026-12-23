// Character contact sheets. Usage: node tools/charview/shoot.mjs <sheet> [arg]   -> shots/chars/<sheet>[-arg].png
import * as esbuild from 'esbuild'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { launch } from '../chrome.mjs';
import { SHEETS as HEADS } from './sheets.mjs'; import { BODY_SHEETS } from './sheets-bodies.mjs'; import { ANIM_SHEETS } from './sheets-anim.mjs';
const SHEETS = { ...HEADS, ...BODY_SHEETS, ...ANIM_SHEETS };
process.chdir(path.resolve(import.meta.dirname, '../..')); const dir = process.env.VIEW_DIR || '.tmp/chars/view', outDir = process.env.SHOT_DIR || 'shots/chars'; fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(outDir, { recursive: true });
if (!process.env.VIEW_KEEP) await esbuild.build({ entryPoints: [(process.env.VIEW_SRC || '.') + '/client/chars/viewer.ts'], bundle: true, format: 'esm', outfile: dir + '/viewer.js', define: { DEBUG: 'true' }, logLevel: 'warning' });
fs.writeFileSync(dir + '/index.html', '<!doctype html><link rel=icon href=data:,><meta charset=utf8><body><script type=module src=viewer.js></script>'); if (!process.env.VIEW_KEEP) fs.copyFileSync(process.env.PACK_OUT || 'public/chars/pack.bin', dir + '/pack.bin');
const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(new URL(q.url, 'http://x').pathname) || 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const jobs = process.argv.slice(2).join(' ').split(',').map(s => s.trim().split(' ')); const b = await launch(); let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } }); p.on('console', m => { const t = m.text(); if (m.type() === 'error' || /THREE|ERROR/.test(t)) { bad++; if (bad < 6) console.log('page:', t.slice(0, 1800)); } }); p.on('pageerror', e => { bad++; console.log('pageerror', e.stack?.slice(0, 900)); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForFunction(() => window.view?.ready, null, { timeout: 60000 });
  for (const [i, [name, ...args]] of jobs.entries()) { const t = Date.now(), info = await SHEETS[name](p, ...args), url = await p.evaluate(() => window.view.grab()), f = `${outDir}/${(process.env.OUT?.split(',')[i] ?? [name, ...args].join('-').replace(/[^\w-]/g, '_')).slice(0, 80)}.png`; fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f, `${Date.now() - t} ms`, process.env.INFO || name === 'anim' ? JSON.stringify(info) : ''); }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
