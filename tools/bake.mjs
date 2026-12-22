// Sculpts every character part from code into public/chars/pack.bin. Usage: node tools/bake.mjs [name-prefix ...]   ('-' repacks only)
import * as esbuild from 'esbuild'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
process.chdir(path.resolve(import.meta.dirname, '..'));
const out = process.env.BAKE_JS || '.tmp/chars/bake.mjs';
await esbuild.build({ entryPoints: ['tools/bake/main.ts'], bundle: true, platform: 'node', format: 'esm', outfile: out, packages: 'external', logLevel: 'warning' });
process.exit(spawnSync(process.execPath, [out, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
