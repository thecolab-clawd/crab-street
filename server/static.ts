// Serves the built client from memory. The request path is only ever a key into a map made at start-up, so there is nothing to traverse.
import fs from 'node:fs/promises'; import path from 'node:path'; import zlib from 'node:zlib'; import { promisify } from 'node:util'; import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
const brotli = promisify(zlib.brotliCompress), gzip = promisify(zlib.gzip);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.map': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm',
};
const PACKED = /\.(html|m?js|css|json|webmanifest|map|svg|txt|md|wasm|glb|gltf|bin|hdr|ico)$/;
const HASHED = /[-.][A-Z0-9]{8}\.\w+$/; // esbuild chunk names
export const SECURITY: Record<string, string> = {
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self' blob:", "connect-src 'self' blob: data:", "img-src 'self' data: blob:",
    "media-src 'self' blob:", "font-src 'self' data:", "style-src 'self'", "style-src-attr 'unsafe-inline'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
};
interface Asset { type: string; etag: string; cache: string; raw: Buffer; br?: Buffer; gz?: Buffer; }
export type StaticHandler = (req: IncomingMessage, res: ServerResponse) => void;

export async function loadStatic(root: string): Promise<{ handle: StaticHandler; count: number; packed: Promise<void> }> {
  const files = new Map<string, Asset>();
  const walk = async (dir: string, url: string): Promise<void> => {
    for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (e.name.startsWith('.')) continue;
      if (e.isDirectory()) await walk(path.join(dir, e.name), url + e.name + '/');
      else if (e.isFile()) { // not symlinks: they could point anywhere
        const raw = await fs.readFile(path.join(dir, e.name));
        files.set(url + e.name, { raw, type: TYPES[path.extname(e.name).toLowerCase()] ?? 'application/octet-stream', etag: createHash('sha256').update(raw).digest('base64url').slice(0, 20), cache: HASHED.test(e.name) ? 'public, max-age=31536000, immutable' : 'no-cache' });
      }
    }
  };
  await walk(root, '/');
  const index = files.get('/index.html'); if (index) files.set('/', index);
  // Compress in the background, one at a time, so the first match is not competing with brotli. Until then files go out unpacked.
  const packed = (async () => {
    for (const [name, a] of files) if (name !== '/' && a.raw.length > 512 && PACKED.test(name)) {
      const br = await brotli(a.raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 10, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: a.raw.length } });
      const gz = await gzip(a.raw, { level: 9 });
      if (br.length < a.raw.length * .95) a.br = br; if (gz.length < a.raw.length * .95) a.gz = gz;
    }
  })();
  packed.catch(() => {});

  const handle: StaticHandler = (req, res) => {
    for (const k in SECURITY) res.setHeader(k, SECURITY[k]);
    const plain = (code: number, text: string) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(req.method === 'HEAD' ? undefined : text); };
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return plain(405, 'Method not allowed'); }
    let name = (req.url ?? '/').split('?', 1)[0]; try { name = decodeURIComponent(name); } catch { return plain(400, 'Bad request'); }
    const a = files.get(name); if (!a) return plain(404, 'Not found');
    const accepts = String(req.headers['accept-encoding'] ?? ''), range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    res.setHeader('Content-Type', a.type); res.setHeader('Cache-Control', a.cache); if (a.br || a.gz) res.setHeader('Vary', 'Accept-Encoding');
    const enc = range ? '' : a.br && /\bbr\b/.test(accepts) ? 'br' : a.gz && /\bgzip\b/.test(accepts) ? 'gz' : '';
    const etag = `"${a.etag}${enc && '-' + enc}"`; res.setHeader('ETag', etag);
    if (String(req.headers['if-none-match'] ?? '').split(/,\s*/).some(t => t.replace(/^W\//, '') === etag)) { res.writeHead(304); return void res.end(); }
    let body = enc === 'br' ? a.br! : enc === 'gz' ? a.gz! : a.raw, code = 200;
    if (enc) res.setHeader('Content-Encoding', enc === 'br' ? 'br' : 'gzip');
    else res.setHeader('Accept-Ranges', 'bytes');
    if (range && (range[1] || range[2])) { // Safari will not play media without this
      const size = a.raw.length, from = range[1] ? +range[1] : Math.max(0, size - +range[2]), to = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
      if (from > to || from >= size) { res.setHeader('Content-Range', `bytes */${size}`); return plain(416, 'Range not satisfiable'); }
      body = a.raw.subarray(from, to + 1); code = 206; res.setHeader('Content-Range', `bytes ${from}-${to}/${size}`);
    }
    res.writeHead(code, { 'Content-Length': body.length }); res.end(req.method === 'HEAD' ? undefined : body);
  };
  return { handle, count: files.size, packed };
}
