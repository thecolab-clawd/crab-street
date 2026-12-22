// The players behind tools/netbots.mjs. Over real sockets: either the real client (prediction and all) or, for load, a cheap one that only talks.
import WebSocket from 'ws';
import { createOnline, type NetEnv, type NetOptions } from '../client/net/online.ts'; import type { NetSession } from '../client/net/session.ts';
import { encodeInputs, PROTOCOL, S_SNAP, type Format } from '../shared/net/protocol.ts'; import { Reader, Writer } from '../shared/net/bytes.ts'; import { quantiseInput } from '../shared/net/snapshot.ts';
import { defaultLook } from '../shared/content/cosmetics.ts'; import type { PlayerInput } from '../shared/types.ts';
import { quantile, rng, script } from './net-harness.ts';
export interface BotArgs { url: string; code: string; players: number; rooms: number; seconds: number; lite: boolean; format: Format; }

const me = (i: number) => ({ name: `Netbot ${i + 1}`, characterId: 'mele', look: defaultLook(), superId: 'comet', celebration: 'bow' });
const options = (format: Format): NetOptions => ({ mode: 'timed', target: 0, seconds: 900, court: 'krd', time: 'default', ball: 'classic', difficulty: 'street', powerups: true, open: false, format });
const until = async (ok: () => boolean, ms = 15_000) => { const t = Date.now(); while (!ok()) { if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 20)); } return true; };

/** The game's own client with a scripted hand on the stick. */
async function real(a: BotArgs) {
  let bytes = 0; const env: NetEnv = { open: u => { const s = new WebSocket(u); s.on('message', d => { bytes += (d as Buffer).length ?? (d as ArrayBuffer).byteLength; }); return s as any; }, now: () => performance.now(), after: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t); }, store: null, page: '' };
  const ps = Array.from({ length: a.players }, (_, i) => ({ api: createOnline(a.url, env), brain: script(rng(i + 1)), heard: 0 })); let code = a.code;
  if (!code) { ps[0].api.createRoom(me(0), options(a.format)); if (!await until(() => ps[0].api.state?.phase === 'lobby')) throw new Error('could not make a room: ' + ps[0].api.state?.error); code = ps[0].api.state!.code; console.log('room', code); }
  for (const [i, p] of ps.entries()) if (a.code || i) { p.api.joinRoom(code, me(i)); if (!await until(() => !!p.api.state?.code || !!p.api.state?.error)) throw new Error('no answer'); if (p.api.state!.error) throw new Error('could not join: ' + p.api.state!.error); }
  if (!a.code) { ps[0].api.start(); } else for (const p of ps) p.api.setReady(true);
  console.log(`${ps.length} in, waiting for kick-off`); if (!await until(() => ps.every(p => p.api.session), 10 * 60_000)) throw new Error('never started');
  bytes = 0; const t0 = performance.now(); let voted = false;
  const loop = setInterval(() => { for (const p of ps) { const s = p.api.session as NetSession | null; if (!s) continue; s.measure = true; s.update(1 / 60, () => { const v = s.confirmed, k = v.controls.find(c => c.slot === s.localSlots[0]); return k ? p.brain(v, k.body) : { mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 }; }); s.view(); p.heard += s.drain().length; }
    const over = ps[0].api.state?.phase === 'results'; if (over && !voted) ps.forEach(p => p.api.rematch()); voted = over; }, 1000 / 60);
  await until(() => performance.now() - t0 > a.seconds * 1000 || ps.every(p => p.api.state?.phase === 'closed'), a.seconds * 1000 + 5000); clearInterval(loop); const secs = (performance.now() - t0) / 1000;
  for (const p of ps) { const s = p.api.session as NetSession | null, st = p.api.state; if (!s) { console.log('gone:', st?.error); continue; } const x = s.stats, q = (l: number[]) => quantile(l, .95).toFixed(3); console.log(`seat ${st!.mySeat} ping ${st!.ping} ms, ahead ${x.ahead}, fix p95 me ${q(x.fixMe)} ball ${q(x.fixBall)} others ${q(x.fixOther)} m, resim ${(x.resimMs / Math.max(1, x.resims)).toFixed(2)} ms, events ${p.heard}, unconfirmed ${s.events.ghosts}, score ${s.confirmed.score.join('-')}`); p.api.leave(); }
  console.log(`down ${(bytes / secs / ps.length / 1000).toFixed(1)} KB/s each`);
}

/** Talks like a client without simulating anything, so one process can fill hundreds of seats. */
class Lite {
  code = ''; tick = 0; at = 0; bytes = 0; snaps = 0; gap = 0; late = 0; closed = 0; private w = new Writer(); private r: () => number; private held: PlayerInput; private ws: WebSocket; private sent = 0; begun = false;
  constructor(url: string, n: number, hello: object) {
    this.r = rng(n + 1); this.held = quantiseInput({ mx: 1, mz: 0, ax: 0, az: 0, buttons: 0 }); this.ws = new WebSocket(url); this.ws.on('error', () => {}); this.ws.on('close', c => { this.closed = c || 1; }); this.ws.on('open', () => this.ws.send(JSON.stringify(hello)));
    this.ws.on('message', (d, bin) => {
      const b = d as Buffer; this.bytes += b.length; if (!bin) { const m = JSON.parse(b.toString()); if (m.t === 'room') this.code = m.code; if (m.t === 'begin') this.begun = true; if (m.t === 'error') this.closed = 2; return; }
      if (b[0] !== S_SNAP) return; const r = new Reader(b), now = performance.now(); r.u8(); r.u8(); this.tick = r.vu(); if (this.at) { const g = now - this.at; this.gap = Math.max(this.gap, g); if (g > 50) this.late++; } this.at = now; this.snaps++;
    });
  }
  say(m: object) { this.ws.send(JSON.stringify(m)); }
  play() { if (!this.at || this.ws.readyState !== 1) return; const t = this.tick + Math.floor((performance.now() - this.at) * .06) + 3; if (t <= this.sent) return; if (this.r() < .05) { const a = this.r() * 6.28; this.held = quantiseInput({ mx: Math.cos(a), mz: Math.sin(a), ax: 0, az: 0, buttons: this.r() < .3 ? 8 : 1 }); } this.sent = t; this.ws.send(encodeInputs(this.w, t, [this.held, this.held, this.held])); }
  reset() { this.bytes = this.snaps = this.gap = this.late = 0; }
  bye() { this.say({ t: 'leave' }); this.ws.close(); }
}
async function lite(a: BotArgs) {
  const all: Lite[] = []; let n = 0;
  for (let r = 0; r < a.rooms; r++) {
    let code = a.code; const team: Lite[] = []; for (let i = 0; i < a.players; i++) { const b = new Lite(a.url, n++, code ? { t: 'join', v: PROTOCOL, me: me(i), code } : { t: 'create', v: PROTOCOL, me: me(i), options: options(a.format) }); team.push(b); if (!code) { if (!await until(() => !!b.code || !!b.closed) || b.closed) throw new Error(`room ${r + 1} refused (check MAX_ROOMS, MAX_CONNECTIONS, MAX_PER_ADDRESS on the server)`); code = b.code; } }
    if (!await until(() => team.every(b => b.code || b.closed)) || team.some(b => b.closed)) throw new Error('someone could not get in'); if (!a.code) team[0].say({ t: 'start' }); all.push(...team);
  }
  await until(() => all.every(b => b.begun), 60_000); await new Promise(r => setTimeout(r, 2000)); all.forEach(b => b.reset()); console.log(`${a.rooms} rooms, ${all.length} players, measuring`);
  const t0 = performance.now(), loop = setInterval(() => all.forEach(b => b.play()), 1000 / 60); await new Promise(r => setTimeout(r, a.seconds * 1000)); clearInterval(loop); const s = (performance.now() - t0) / 1000;
  console.log(`down ${(all.reduce((x, b) => x + b.bytes, 0) / all.length / s / 1000).toFixed(1)} KB/s each, ${(all.reduce((x, b) => x + b.snaps, 0) / all.length / s).toFixed(1)} snapshots/s, gaps over 50 ms ${(all.reduce((x, b) => x + b.late, 0) / all.reduce((x, b) => x + b.snaps, 0) * 100).toFixed(2)}%, longest ${Math.max(...all.map(b => b.gap)).toFixed(0)} ms, dropped ${all.filter(b => b.closed).length}`); all.forEach(b => b.bye()); await new Promise(r => setTimeout(r, 500));
}
export const run = (a: BotArgs) => (a.lite ? lite(a) : real(a));
