// Rasterises traces: node test/tools/simpng.mjs <file.svg>...
import { launch } from '../../tools/chrome.mjs'; import fs from 'node:fs';
const b = await launch(); try { for (const f of process.argv.slice(2)) {
  const svg = fs.readFileSync(f, 'utf8'), [, w, h] = svg.match(/width="([\d.]+)" height="([\d.]+)"/), p = await b.newPage({ viewport: { width: Math.ceil(+w), height: Math.ceil(+h) } });
  await p.setContent(`<body style="margin:0">${svg}</body>`); await p.screenshot({ path: f.replace('.svg', '.png') }); await p.close();
} } finally { await b.close(); }
