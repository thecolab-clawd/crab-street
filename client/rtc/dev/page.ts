// A bare page around the real facecam, menu shell, input and game server, for check.mjs. Never shipped.
import { createFacecam, facecamScreen, roomFrom } from '../index.ts';
import { Shell } from '../../ui/shell.ts'; import { printTextures } from '../../ui/art.ts'; import { h } from '../../ui/kit.ts'; import { createInput } from '../../input/index.ts'; import { profile } from '../../profile.ts';
import { PROTOCOL, type WireRoom } from '../../../shared/net/protocol.ts'; import { ROSTER } from '../../../shared/content/roster.ts';

const w = window as any, counts = (w.counts = { pc: 0, gum: 0 }); // before anything of ours runs
const PC = window.RTCPeerConnection; window.RTCPeerConnection = class extends PC { constructor(c?: RTCConfiguration) { super(c); counts.pc++; } } as typeof PC;
if (navigator.mediaDevices) { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = c => { counts.gum++; return g(c); }; }

const input = createInput(() => profile.settings), toasts: string[] = (w.toasts = []);
const shell = new Shell({ input, audio: { ui() {}, unlock() {}, menuMusic() {}, preview() {} }, showCharacters() {}, showCourt() {} } as any);
let ws: WebSocket | null = null, token = '', me = -1, room: WireRoom | null = null, up = false, fps = 60;
const fc = createFacecam({ send: s => { if (ws?.readyState === 1) ws.send(s); }, toast: m => { toasts.push(m); shell.toast(m); }, targetFps: () => fps }), tell = () => fc.setRoom(roomFrom(room, me, up));
function dial(hello: object) {
  const s = (ws = new WebSocket(`${location.origin.replace('http', 'ws')}/ws`)); s.binaryType = 'arraybuffer'; s.onopen = () => s.send(JSON.stringify(hello));
  s.onmessage = e => { if (typeof e.data !== 'string') return; const m = JSON.parse(e.data); if (m.t === 'joined') { me = m.id; token = m.token; } else if (m.t === 'room') { room = m; up = true; tell(); } else if (m.t === 'rtc') fc.receive(m); };
  s.onclose = e => { if (ws === s) { w.gone = e.code; up = false; tell(); } };
}
const person = (name: string) => { const r = ROSTER[0]; return { name, characterId: r.id, look: r.look, superId: r.superId, celebration: r.celebration }; };
w.T = {
  fc, shell, h, create: (n: string, options = {}) => dial({ t: 'create', v: PROTOCOL, me: person(n), options }), join: (n: string, code: string) => dial({ t: 'join', v: PROTOCOL, me: person(n), code }), quick: (n: string) => dial({ t: 'quick', v: PROTOCOL, me: person(n), format: 'crew' }),
  leave() { ws?.send('{"t":"leave"}'); const s = ws; ws = null; s?.close(); room = null; tell(); }, drop() { const s = ws!; s.close(); s.onclose = null; up = false; tell(); }, resume() { dial({ t: 'resume', v: PROTOCOL, token, ev: 0 }); },
  step() { input.update(performance.now()); shell.update(.016); }, raw: (s: string) => ws?.send(s), open: () => shell.push(facecamScreen(shell, fc)), shut: () => shell.clear(), slow: (n: number) => { fps = n; }, get code() { return room?.code; }, get me() { return me; },
  async stats() { const out: any = {}; for (const p of fc.state.peers) { const l = fc.link(p.id); if (!l) continue; const o = (out[p.name] = { vin: 0, ain: 0, abytes: 0, vout: 0, aout: 0, kbps: 0, w: 0, h: 0 } as any); (await l.stats()).forEach((r: any) => { if (r.type === 'inbound-rtp' && r.kind === 'video') { o.vin = r.framesDecoded ?? 0; o.w = r.frameWidth; o.h = r.frameHeight; o.fps = r.framesPerSecond; } if (r.type === 'inbound-rtp' && r.kind === 'audio') { o.ain = r.packetsReceived; o.abytes = r.bytesReceived; o.energy = r.totalAudioEnergy; } if (r.type === 'outbound-rtp' && r.kind === 'video') { o.vout = r.framesEncoded ?? 0; o.vbytes = r.bytesSent; o.enc = r.totalEncodeTime; } if (r.type === 'outbound-rtp' && r.kind === 'audio') { o.aout = r.packetsSent; o.aobytes = r.bytesSent; } }); } return out; },
};
let t = performance.now(); const loop = (now: number) => { requestAnimationFrame(loop); input.update(now); shell.update((now - t) / 1000); fc.update((now - t) / 1000); t = now; }; requestAnimationFrame(loop);
void printTextures().then(() => document.fonts.ready).then(() => { w.ready = true; });
