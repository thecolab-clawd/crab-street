// Frame strips of real bodies in motion, drawn in plain node: no browser, about a second a strip, so an animator can look as often as he likes.
//   node test/tools/animstrip.mjs out.png [--src=<tree>] [--size=150x200] [--cols=10] [--dist=5] [--high=1.4] [--fix] row...
// A row is scenario:from-to[+step][:side[:id]]. side is the camera's bearing round the body in radians: 0 in front, 1.57 on its left. play=<name> films a named performance.
// --fix leaves the camera where the middle frame needs it, so travel can be judged; --match is the game's own view (30 degrees down, 24 m).
import * as esbuild from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const out0 = path.resolve(process.argv[2]); process.chdir(path.resolve(import.meta.dirname, '../..'));
const src = path.resolve(process.argv.find(a => a.startsWith('--src='))?.slice(6) ?? '.'), out = `.tmp/anim/strip-${process.pid}.mjs`; fs.mkdirSync('.tmp/anim', { recursive: true }); fs.mkdirSync(path.dirname(out0), { recursive: true });
const tree = { name: 'tree', setup(b) { b.onResolve({ filter: /^@tree\// }, a => ({ path: path.join(src, a.path.slice(6)) })); } };
await esbuild.build({ entryPoints: ['test/tools/animstrip.ts'], bundle: true, platform: 'node', format: 'esm', outfile: out, define: { DEBUG: 'true' }, plugins: [tree], logLevel: 'error' });
const r = spawnSync(process.execPath, [out, src, out0, ...process.argv.slice(3)], { stdio: 'inherit' }); fs.rmSync(out, { force: true }); process.exit(r.status ?? 1);
