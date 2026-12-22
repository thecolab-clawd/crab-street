// Puts the pieces together. index.ts runs this from the environment; tests run it on a random port.
import http from 'node:http'; import type { AddressInfo } from 'node:net';
import { Gateway } from './gateway.ts'; import { Rooms } from './rooms.ts'; import { loadStatic } from './static.ts'; import type { ServerConfig } from './config.ts';

export async function startServer(cfg: ServerConfig, log: (m: string) => void = () => {}) {
  const now = () => performance.now(), rooms = new Rooms(cfg.maxRooms, now, log), gate = new Gateway(rooms, cfg, now, log), files = await loadStatic(cfg.root);
  const server = http.createServer({ maxHeaderSize: 16_384, headersTimeout: 10_000, requestTimeout: 15_000, keepAliveTimeout: 65_000, connectionsCheckingInterval: 3000 }, (req, res) => {
    if (req.url === '/healthz') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return void res.end(JSON.stringify({ ok: true, rooms: rooms.size, players: rooms.people })); }
    files.handle(req, res);
  });
  server.timeout = 30_000; server.maxConnections = cfg.maxConns * 2 + 200; // half-sent requests and downloads nobody reads end here; sockets that became WebSockets are the gateway's business
  server.on('upgrade', (req, socket, head) => gate.upgrade(req, socket, head));
  server.on('clientError', (_e, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); else socket.destroy(); });
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(cfg.port, cfg.host, () => { server.off('error', no); ok(); }); });
  const stop = rooms.run();
  return {
    port: (server.address() as AddressInfo).port, rooms, gate, files: files.count, packed: files.packed,
    async close() { stop(); rooms.shut(1001, 'restart'); gate.close(); const done = new Promise<void>(r => server.close(() => r())); server.closeAllConnections(); setTimeout(() => server.closeAllConnections(), 300).unref(); await done; },
  };
}
