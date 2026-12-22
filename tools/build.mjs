// Bundles client and server into dist/. Usage: node tools/build.mjs [--watch] [--debug] [--out dir]
import * as esbuild from 'esbuild'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'); process.chdir(root);
const has = f => process.argv.includes(f), debug = has('--debug') || has('--watch');
const out = has('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'dist';
fs.mkdirSync(`${out}/public`, { recursive: true }); fs.cpSync('public', `${out}/public`, { recursive: true });
const common = { bundle: true, format: 'esm', logLevel: 'info', sourcemap: debug ? 'inline' : false, define: { DEBUG: String(debug) }, loader: { '.glsl': 'text', '.bin': 'binary' } };
const client = { ...common, entryPoints: ['client/main.ts'], outdir: `${out}/public`, entryNames: 'game', splitting: true, chunkNames: 'chunks/[name]-[hash]', target: 'es2022', minify: !debug };
const server = { ...common, entryPoints: ['server/index.ts'], outfile: `${out}/server.mjs`, platform: 'node', target: 'node20', packages: 'bundle', banner: { js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);" }, external: ['bufferutil', 'utf-8-validate'] };
if (has('--watch')) { for (const c of [client, server]) await (await esbuild.context(c)).watch(); }
else { fs.rmSync(`${out}/public/chunks`, { recursive: true, force: true }); await Promise.all([esbuild.build(client), esbuild.build(server)]); }
