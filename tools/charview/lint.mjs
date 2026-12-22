// Numbers for the animator. Runs real bodies through recorded matches and set pieces, without a browser, and measures what the eye would object to.
//   node tools/charview/lint.mjs record [seconds] [seeds]     put some bot matches on file (.tmp/anim/rec-*.bin), so before and after see the same football
//   node tools/charview/lint.mjs [--src=<tree>] [--clips=a,b] [--rec=1,2] [--worst=12] [--only=act] [--json=file]
import * as esbuild from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
process.chdir(path.resolve(import.meta.dirname, '../..')); const src = path.resolve(process.argv.find(a => a.startsWith('--src='))?.slice(6) ?? '.'), out = `.tmp/anim/lint-${process.pid}.mjs`; fs.mkdirSync('.tmp/anim', { recursive: true });
const tree = { name: 'tree', setup(b) { b.onResolve({ filter: /^@tree\// }, a => ({ path: path.join(src, a.path.slice(6)) })); } };
await esbuild.build({ entryPoints: ['tools/charview/lint.ts'], bundle: true, platform: 'node', format: 'esm', outfile: out, define: { DEBUG: 'true' }, plugins: [tree], logLevel: 'error' });
const r = spawnSync(process.execPath, [out, src, ...process.argv.slice(2)], { stdio: 'inherit' }); fs.rmSync(out, { force: true }); process.exit(r.status ?? 1);
