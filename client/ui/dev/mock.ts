// Stand-in app for working on menus and the HUD alone: real sim, plain 3D, a lobby full of imaginary people. Never shipped.
import * as THREE from 'three';
import type { CharacterView, MatchConfig, MatchSession } from '../../../shared/types.ts';
import { createLocalSession } from '../../../shared/sim/session.ts';
import { teamOf } from '../../../shared/constants.ts';
import { ROSTER } from '../../../shared/content/roster.ts';
import { createCharacter, loadCharacters } from '../../chars/index.ts';
import { createInput } from '../../input/index.ts';
import { profile } from '../../profile.ts';
import type { AppApi, LobbyState, OnlineApi, OnlineEvent, OnlinePlayer, StageShot, UiHandle } from '../api.ts';
import { crewById } from '../content/teams.ts';
import { createUI } from '../index.ts';

const canvas = document.getElementById('game') as HTMLCanvasElement, gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); gl.setPixelRatio(Math.min(2, devicePixelRatio)); gl.setClearColor(0, 0);
const size = () => gl.setSize(innerWidth, innerHeight, false); size(); addEventListener('resize', size);
const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff3dd', 3); sun.position.set(-2, 4, 5); const rim = new THREE.DirectionalLight('#7fe9ff', 2); rim.position.set(3, 2, -4); scene.add(sun, rim, new THREE.HemisphereLight('#fff', '#a86', .9));
const lens = new THREE.PerspectiveCamera(20, 1, .1, 60), figs = new Map<string, { v: CharacterView; sig: string }>(); let shot: StageShot | null = null, court = false;
const input = createInput(() => profile.settings); let session: MatchSession | null = null, devices = new Map<number, string>(), bodies: CharacterView[] = [], paused = false, over = false, ui: UiHandle; const log: string[] = [];
const world = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 200); world.background = new THREE.Color('#33404a'); world.add(sun.clone(), new THREE.HemisphereLight('#fff', '#a86', 1.2)); const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 17), new THREE.MeshStandardMaterial({ color: '#75695a' })); floor.rotation.x = -Math.PI / 2; world.add(floor, new THREE.GridHelper(40, 40, '#998', '#665')); const ball = new THREE.Mesh(new THREE.SphereGeometry(.16), new THREE.MeshStandardMaterial({ color: '#fff' })); world.add(ball);

const subs = new Set<(e: OnlineEvent) => void>(); let room: LobbyState | null = null; const tell = () => { if (duel && room && room.seats.length > 2) room = { ...room, options: { ...room.options, format: 'duel' }, seats: [room.seats[0], room.seats[3] && { ...room.seats[3], seat: 1 }] }; if (room) for (const f of [...subs]) f({ t: 'state', state: room }); };
const person = (id: string, name: string): OnlinePlayer => { const r = ROSTER.find(x => x.id === id)!; return { name, characterId: id, look: r.look, superId: r.superId, celebration: r.celebration }; };
let duel = false; // two seats instead of six
function open(me: OnlinePlayer, code = 'GRKT', others = true) {
  const team = (id: string) => { const c = crewById(id); return { name: c.name, short: c.short, kit: c.kit }; }; const seat = (p: OnlinePlayer, seat: number, x: object = {}) => ({ ...p, seat, slot: seat, ready: false, host: false, you: false, connected: true, ping: 30 + seat * 14, color: ['#ffd23f', '#3fd0ff', '#ff5fa8', '#8cf05a', '#ff9a3c', '#c9a3ff'][seat], ...x });
  room = { phase: 'connecting', code: '', seats: [null, null, null, null, null, null], mySeat: 0, teams: [team('krd'), team('blf')], options: { mode: 'first5', target: 5, seconds: 0, court: 'krd', time: 'default', ball: 'classic', difficulty: 'street', powerups: true, open: false }, countdown: 0, ping: 32, error: null }; tell();
  setTimeout(() => { if (!room) return; if (code === 'XXXX') { room = { ...room, phase: 'closed', error: 'not-found' }; return tell(); } room = { ...room, phase: 'lobby', code, seats: [seat(me, 0, { you: true, host: true }), others ? seat(person('gordon', 'Salty Fencepost'), 1, { ready: true }) : null, null, others ? seat(person('roxy', 'Certified Panelbeater'), 3) : null, others ? seat(person('zeke', 'Wet Jandal'), 4, { ready: true }) : null, null] }; tell(); }, 60);
}
const online: OnlineApi = {
  get state() { return room; }, on(f) { subs.add(f); return () => { subs.delete(f); }; }, createRoom(me, o) { duel = o.format === 'duel'; open(me); }, joinRoom: (c, me) => open(me, c), quickMatch: me => open(me), leave() { room = null; },
  setSeat(n) { if (!room) return; const seats = [...room.seats], me = seats[room.mySeat]!; seats[room.mySeat] = null; seats[n] = { ...me, seat: n }; room = { ...room, seats, mySeat: n }; tell(); }, setLook(me) { if (!room) return; const seats = [...room.seats]; seats[room.mySeat] = { ...seats[room.mySeat]!, ...me }; room = { ...room, seats }; tell(); },
  setReady(r) { if (!room) return; const seats = [...room.seats]; seats[room.mySeat] = { ...seats[room.mySeat]!, ready: r }; room = { ...room, seats }; tell(); }, setOptions(o) { if (room) { room = { ...room, options: { ...room.options, ...o } }; tell(); } }, start() { if (room) { room = { ...room, phase: 'starting', countdown: 3 }; tell(); } }, rematch() {}, kick(n) { if (!room) return; const seats = [...room.seats]; seats[n] = null; room = { ...room, seats }; tell(); }, setLocked(on) { if (room) { room = { ...room, locked: on }; tell(); } }, chat(p) { for (const f of subs) f({ t: 'chat', seat: room?.mySeat ?? 0, phrase: p }); }, shareUrl: () => location.origin + '/?room=' + (room?.code ?? ''),
};
const app: AppApi = {
  input, online, audio: { unlock() {}, ui(n) { log.push('sfx:' + n); }, menuMusic() {}, preview(t) { log.push('preview:' + t); } },
  async startMatch(c, d) { log.push('start'); app.quit(); await new Promise(r => setTimeout(r, 30)); devices = new Map(d.map(x => [x.slot, x.deviceId])); begin(c); input.setActive([...devices.values()]); input.flush(); },
  pause() { paused = true; }, resume() { paused = false; }, restart() { const c = session!.config; void app.startMatch({ ...c, seed: c.seed + 1 }, [...devices].map(([slot, deviceId]) => ({ slot, deviceId }))).then(() => ui.matchStarted(c, [...devices].map(([slot, deviceId]) => ({ slot, deviceId })), false)); },
  quit() { session?.leave(); session = null; bodies.forEach(b => b.dispose()); bodies = []; over = false; paused = false; }, setSlotDevice(s, d) { log.push(`slot${s}:${d}`); if (d) devices.set(s, d); else devices.delete(s); session?.setSlotActive(s, !!d); },
  showCharacters(s) { shot = s; }, showCourt(id) { court = !!id; }, previewCelebration(k, c) { log.push(`celebrate:${k}:${c}`); }, settingsChanged() {}, fillHeat(t) { if (session) session.view().heat[t] = 100; },
};
function begin(c: MatchConfig) { session = createLocalSession(c, c.controllers.map(k => k.slot)); over = false; paused = false; bodies = c.lineup.map((l, i) => { const v = createCharacter(l.look, c.teams[teamOf(i)].kit, { quality: 'low' }); world.add(v.root); return v; }); }
const v3 = new THREE.Vector3(); let clock = 0, manual = false;
const project = (x: number, y: number, z: number, o: { x: number; y: number }) => { v3.set(x, y, z).project(cam); o.x = (v3.x * .5 + .5) * innerWidth; o.y = (-v3.y * .5 + .5) * innerHeight; return v3.z < 1; };
function tick(dt: number, now: number, draw = true) {
  clock += dt; input.update(now); ui.update(dt); const W = innerWidth, H = innerHeight; gl.autoClear = true;
  if (session) {
    if (!paused) session.update(dt, sl => { const d = devices.get(sl), s = session!.view(), k = s.controls.find(q => q.slot === sl)!; return !d || ui.blocking ? { mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 } : input.read(d, { yaw: -Math.PI / 2 }, { hasBall: s.ball.owner === k.body, defending: s.ball.owner >= 0 && teamOf(s.ball.owner) !== teamOf(k.body), scope: session!.config.controllers.find(q => q.slot === sl)!.scope, superReady: s.heat[teamOf(k.body)] >= 100, held: s.players[k.body].held >= 0 }); });
    const s = session.view(); cam.aspect = W / H; cam.position.set(s.ball.x * .5, 12.5, 21); cam.lookAt(s.ball.x * .6, .5, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); ball.position.set(s.ball.x, s.ball.y, s.ball.z); s.players.forEach((p, i) => bodies[i].update(p, s.ball, dt, clock));
    ui.hud.update(s, session.config, session.localSlots, dt, project, {}); for (const e of session.drain()) ui.hud.onEvent(e, s, session.config, session.localSlots); if (session.status === 'ended' && !over) { over = true; ui.matchOver(s, session.config); } if (draw) gl.render(world, cam); return;
  }
  const want = shot?.characters ?? []; for (const [k, f] of figs) if (!want.some(c => c.key === k)) { f.v.dispose(); f.v.root.removeFromParent(); figs.delete(k); }
  scene.background = court ? new THREE.Color('#39454d') : null; lens.aspect = W / H; lens.position.set(0, 0, 0); lens.updateProjectionMatrix(); const D = 6, ppm = H / (2 * D * Math.tan(lens.fov * Math.PI / 360));
  for (const c of want) { let f = figs.get(c.key); const sig = JSON.stringify([c.look, c.kit]); if (!f) { const v = createCharacter(c.look, c.kit, { quality: 'high' }); scene.add(v.root); figs.set(c.key, f = { v, sig }); } else if (f.sig !== sig) { f.v.setLook(c.look, c.kit); f.sig = sig; } const k = (D - (c.z ?? 0) * .4) / D, s = c.region.h / ppm / 1.95 * k; f.v.play(c.pose, dt, clock); f.v.root.position.set((c.region.x + c.region.w / 2 - W / 2) / ppm * k, -(c.region.y + c.region.h - H / 2) / ppm * k, -D * k); f.v.root.scale.setScalar(s); f.v.root.rotation.y = c.yaw; }
  if (draw) gl.render(scene, lens);
}
await loadCharacters(); ui = createUI(app); let last = performance.now(); const loop = (n: number) => { requestAnimationFrame(loop); if (manual) return; tick(Math.min(.1, (n - last) / 1000), n); last = n; }; requestAnimationFrame(loop);
(window as any).__mock = { app, input, log, profile, get session() { return session; }, get paused() { return paused; }, get devices() { return [...devices]; }, get shot() { return shot; }, step(n = 1, dt = 1 / 60) { manual = true; for (let i = 0; i < n; i++) { last += dt * 1000; tick(dt, last, i === n - 1); } }, resume() { manual = false; last = performance.now(); } };
