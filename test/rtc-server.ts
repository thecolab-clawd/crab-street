// The real game server for facecam's browser checks, without the default STUN server: tests make no outside requests.
import { startServer } from '../server/app.ts'; import { readConfig } from '../server/config.ts'; import { configureSignal } from '../server/signal.ts';
export async function serve(root: string) { configureSignal({ RTC_STUN: 'none' }); const s = await startServer(readConfig({ HOST: '127.0.0.1', PORT: '0', PUBLIC_DIR: root })); return { port: s.port, close: s.close, configure: configureSignal }; }
