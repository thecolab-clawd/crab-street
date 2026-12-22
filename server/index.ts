import { readConfig } from './config.ts'; import { startServer } from './app.ts';
const cfg = readConfig(), app = await startServer(cfg, m => console.error(m));
console.log(`crab street: listening on port ${app.port}, ${app.files} files`);
if (!app.files) console.log('no client files found: run "npm run build" first');
let closing = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => {
  if (closing) process.exit(1); closing = true; setTimeout(() => process.exit(0), 3000).unref(); app.close().then(() => process.exit(0));
});
