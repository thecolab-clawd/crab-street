// Shared headless Chrome launcher for screenshots, tests and clips.
// The dev box is small, so at most CHROME_SLOTS (default 2) browsers run at once; extra callers wait.
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path';
const DIR = path.resolve(import.meta.dirname, '../.tmp/slots'); fs.mkdirSync(DIR, { recursive: true });
const SLOTS = +(process.env.CHROME_SLOTS || 2);
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function slot() {
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      const f = path.join(DIR, String(i));
      try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); return f; }
      catch { try { if (!alive(+fs.readFileSync(f, 'utf8'))) fs.rmSync(f, { force: true }); } catch {} }
    }
    await new Promise(r => setTimeout(r, 700 + Math.random() * 600));
  }
}
/** Same arguments as chromium.launch. Always close() it, or exit the process. */
export async function launch(opts = {}) {
  const f = await slot(); const free = () => fs.rmSync(f, { force: true }); process.on('exit', free);
  const executablePath = process.env.CHROME || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
  const b = await chromium.launch({ executablePath, ...opts, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(opts.args || [])] });
  b.on('disconnected', free); return b;
}
