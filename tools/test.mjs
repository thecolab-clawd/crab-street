// Bundles every test/*.test.ts and runs it with node's own test runner.
import * as esbuild from 'esbuild'; import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import path from 'node:path';
process.chdir(path.resolve(import.meta.dirname, '..')); const want = process.argv[2] || '';
const files = fs.readdirSync('test').filter(f => f.endsWith('.test.ts') && f.includes(want)); fs.rmSync('.tmp/test', { recursive: true, force: true });
await esbuild.build({ entryPoints: files.map(f => 'test/' + f), bundle: true, platform: 'node', format: 'esm', outdir: '.tmp/test', outExtension: { '.js': '.mjs' }, define: { DEBUG: 'true' }, logLevel: 'warning', packages: 'external', loader: { '.bin': 'binary' } });
process.exit(spawnSync(process.execPath, ['--test', ...files.map(f => '.tmp/test/' + f.replace('.ts', '.mjs'))], { stdio: 'inherit' }).status ?? 1);
