// Settings come from the environment (documented in docs/hosting.md). Anything unparsable falls back to the default.
import path from 'node:path';
export interface ServerConfig {
  host: string; port: number; root: string;
  origins: 'same' | 'any' | string[];
  proxyHeader: string;          // lower case; '' = use the socket's own address
  maxRooms: number; maxConns: number; maxPerAddress: number;
}
const int = (v: string | undefined, d: number, lo: number, hi: number) => { const n = Number(v); return v && Number.isInteger(n) && n >= lo && n <= hi ? n : d; };
export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const o = (env.ORIGINS || 'same').trim();
  return {
    host: env.HOST || '127.0.0.1', port: int(env.PORT, 8080, 0, 65535),
    root: env.PUBLIC_DIR || path.join(import.meta.dirname, 'public'),
    origins: o === 'same' || o === 'any' ? o : o.split(',').map(s => s.trim().toLowerCase().replace(/\/$/, '')).filter(Boolean),
    proxyHeader: (env.TRUST_PROXY_HEADER || '').trim().toLowerCase(),
    maxRooms: int(env.MAX_ROOMS, 60, 1, 10_000), maxConns: int(env.MAX_CONNECTIONS, 800, 1, 100_000), maxPerAddress: int(env.MAX_PER_ADDRESS, 16, 1, 100_000),
  };
}
