// Shared by shot.mjs and clip.mjs: build, serve and open the game in a scripted browser.
import * as esbuild from 'esbuild'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { execSync, spawn } from 'node:child_process';
import { launch } from './chrome.mjs';
export const root = path.resolve(import.meta.dirname, '..');
export const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const OUT = path.join(root, args.out || '.tmp/game');
export async function build() {
  fs.mkdirSync(OUT + '/public', { recursive: true }); fs.cpSync(root + '/public', OUT + '/public', { recursive: true }); fs.rmSync(OUT + '/public/chunks', { recursive: true, force: true });
  // Several people edit this tree at once. If somebody is halfway through a change, use the last commit plus this module's own files.
  if (!args.head) try { return await bundle(root); } catch (e) { console.log('  working tree does not build, using the last commit:', String(e.message).split('\n')[1]); }
  await bundle(src = snapshot());
}
let src = root;
function snapshot() {
  const d = OUT + '-src'; fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); execSync(`git archive HEAD | tar -x -C "${d}"`, { cwd: root });
  for (const f of ['client/game', 'client/main.ts']) { fs.rmSync(`${d}/${f}`, { recursive: true, force: true }); fs.cpSync(`${root}/${f}`, `${d}/${f}`, { recursive: true }); } fs.symlinkSync(root + '/node_modules', d + '/node_modules'); fs.cpSync(d + '/public', OUT + '/public', { recursive: true }); return d;
}
async function bundle(root) {
  await esbuild.build({ entryPoints: [root + '/client/main.ts'], bundle: true, format: 'esm', splitting: true, outdir: OUT + '/public', entryNames: 'game', chunkNames: 'chunks/[name]-[hash]', target: 'es2022', define: { DEBUG: 'true' }, loader: { '.glsl': 'text', '.bin': 'binary' }, logLevel: 'silent', sourcemap: args.map ? 'inline' : false });
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
export async function serve() {
  const dir = path.resolve(OUT, 'public'), s = http.createServer((q, r) => { const f = path.resolve(dir, '.' + decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() };
}
/** The real server, for online tests. Picks its own port through PORT. */
export async function gameServer() {
  await esbuild.build({ entryPoints: [src + '/server/index.ts'], outfile: OUT + '/server.mjs', bundle: true, format: 'esm', platform: 'node', target: 'node20', define: { DEBUG: 'true' }, loader: { '.bin': 'binary' }, logLevel: 'error', banner: { js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);" }, external: ['bufferutil', 'utf-8-validate'] });
  const port = 20000 + Math.floor(Math.random() * 30000), p = spawn(process.execPath, [OUT + '/server.mjs'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => p.kill());
  await new Promise(r => { p.stdout.once('data', r); setTimeout(r, 2500); }); return { url: `http://127.0.0.1:${port}/`, close: () => p.kill() };
}
/** The real server inside this process, so a test can reach into its rooms: set a score, fill a seat, refuse new rooms. */
export async function labServer() {
  await esbuild.build({ entryPoints: [src + '/server/app.ts'], outfile: OUT + '/lab.mjs', bundle: true, format: 'esm', platform: 'node', target: 'node20', define: { DEBUG: 'true' }, loader: { '.bin': 'binary' }, logLevel: 'error', banner: { js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);" }, external: ['bufferutil', 'utf-8-validate'] });
  const { startServer } = await import(pathToFileURL(OUT + '/lab.mjs')), app = await startServer({ host: '127.0.0.1', port: 0, root: OUT + '/public', origins: 'same', proxyHeader: '', maxRooms: 60, maxConns: 100, maxPerAddress: 50 }, m => console.log('  [server]', m));
  return { url: `http://127.0.0.1:${app.port}/`, rooms: app.rooms, close: () => app.close() };
}
export async function open(url, { w = 640, h = 360, quality = 'low', settings = {}, query = '', scale = 1, browser, init } = {}) {
  const b = browser ?? await launch(); const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale }), page = await ctx.newPage(), errors = [];
  page.on('console', m => { if (m.type() === 'error' || args.verbose) { errors.push(m.text()); console.log('  [page]', m.text().slice(0, 600)); } }); page.on('pageerror', e => { errors.push(String(e.stack || e)); console.log('  [pageerror]', String(e.stack || e).slice(0, 900)); });
  if (init) await page.addInitScript(init.fn, init.arg);
  await page.goto(url + '?dev' + query, { timeout: 180000, waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__cs, null, { timeout: 300000 });
  await page.evaluate(([q, st]) => { Object.assign(__cs.settings(), { quality: q, ...st }); __cs.manual(); }, [quality, settings]); await page.waitForFunction(() => __cs.engine, null, { timeout: 300000 });
  await page.evaluate(([q]) => { __cs.engine.applySettings({ ...__cs.settings(), quality: q }); }, [quality]); return { b, ctx, page, errors };
}
export const jpeg = async (page, file, q = .86) => { const d = await page.evaluate(q => __cs.jpeg(q), q); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(d.split(',')[1], 'base64')); return file; };
/** Lay frames out in a grid with captions. Drawn by the browser: no image library needed. */
export async function sheet(b, files, out, { cols = 4, w = 400, labels = [] } = {}) {
  const page = await b.newPage(); const imgs = files.map(f => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64'));
  await page.setContent(`<body style="margin:0;background:#111;color:#fff;font:13px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:4px;width:max-content">${imgs.map((s, i) => `<div style="position:relative"><img src="${s}" style="width:${w}px;display:block"><b style="position:absolute;left:4px;top:3px;text-shadow:0 0 3px #000,0 0 3px #000">${labels[i] ?? i}</b></div>`).join('')}</div>`);
  await page.waitForFunction(() => [...document.images].every(i => i.complete)); await (await page.$('div')).screenshot({ path: out, type: 'jpeg', quality: 85 }); await page.close(); return out;
}
