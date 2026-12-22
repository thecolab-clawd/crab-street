// The real game server for facecam's browser check. If the relay is not wired into server/ yet, the exact lines asked for in server/signal.ts are applied from outside.
import fs from 'node:fs'; import path from 'node:path';
import { startServer } from '../server/app.ts'; import { readConfig } from '../server/config.ts'; import { Gateway } from '../server/gateway.ts'; import { Room } from '../server/room.ts'; import { SECURITY } from '../server/static.ts';
import { configureSignal, handleSignal, leaveSignal } from '../server/signal.ts'; import { isSignal } from '../shared/net/signal.ts';

export async function serve(root: string, src: string) {
  const wired = (f: string) => /signal\.ts/.test(fs.readFileSync(path.join(src, 'server', f), 'utf8')), done: string[] = [];
  if (!wired('gateway.ts')) { done.push('gateway'); const p = Gateway.prototype as any, text = p.text; p.text = function (c: any, s: string, now: number) { if (isSignal(s)) { const q = c.seat; if (q && q.member.peer === c) handleSignal(q.room.members, q.member, s, now); return; } return text.call(this, c, s, now); }; }
  if (!wired('room.ts')) { done.push('room'); const p = Room.prototype as any; for (const k of ['drop', 'leave']) { const f = p[k]; p[k] = function (m: any, ...a: any[]) { const r = f.call(this, m, ...a); if (!m.peer) leaveSignal(this.members, m); return r; }; } }
  if (!/camera=\(self\)/.test(SECURITY['Permissions-Policy'])) { done.push('headers'); SECURITY['Permissions-Policy'] = 'camera=(self), microphone=(self), geolocation=()'; }
  const s = await startServer(readConfig({ HOST: '127.0.0.1', PORT: '0', PUBLIC_DIR: root })); return { port: s.port, close: s.close, patched: done, configure: configureSignal };
}
