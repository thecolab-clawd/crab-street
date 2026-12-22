// Fills a room with scripted players, over real sockets, at any server. For trying a deployment, giving one person someone to play with, and load tests.
//   node tools/netbots.mjs --url ws://127.0.0.1:8080/ws --code CDFG --players 5     join a room someone made
//   node tools/netbots.mjs --url ws://127.0.0.1:8080/ws --players 6 --seconds 60    make a room and play it
//   node tools/netbots.mjs --url ws://127.0.0.1:8080/ws --rooms 40 --lite           load: many rooms, clients that only talk
// Also: --format duel. Raise MAX_PER_ADDRESS and MAX_ROOMS on the server for load runs.
import * as esbuild from 'esbuild'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '..'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const out = path.join(root, `.tmp/netbots-${process.pid}.mjs`), format = arg('format', 'crew'), lite = process.argv.includes('--lite');
await esbuild.build({ absWorkingDir: root, entryPoints: ['test/net-bots.ts'], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: out, define: { DEBUG: 'false' }, logLevel: 'warning' });
const { run } = await import(pathToFileURL(out)); const fs = await import('node:fs'); fs.rmSync(out, { force: true });
try { await run({ url: arg('url', 'ws://127.0.0.1:8080/ws'), code: arg('code', '').toUpperCase(), players: +arg('players', format === 'duel' ? 2 : 6), rooms: +arg('rooms', 1), seconds: +arg('seconds', 30), lite, format }); process.exit(0); }
catch (e) { console.error(e.message); process.exit(1); }
