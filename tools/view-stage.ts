// Page half of tools/view-stage.mjs: one court, stand-in players in play, fixed cameras.
import * as THREE from 'three';
import { createStage } from '../client/render/stage.ts';
import { createBall } from '../client/render/ball.ts';
import { createCourt } from '../client/courts/index.ts';
import { BALLS } from '../shared/content/balls.ts';
import type { BallView, CourtView, MatchState, SimEvent } from '../shared/types.ts';
const W = window as any, Q = new URLSearchParams(location.search), cv = document.querySelector('canvas')!;
const get = HTMLCanvasElement.prototype.getContext as any; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, a: any) { return get.call(this, t, t.startsWith('webgl') ? { ...a, preserveDrawingBuffer: true } : a); } as any;
const st = createStage(cv, { quality: Q.get('q') || 'high', resScale: 1, fpsCap: 0, motionBlur: false, reducedMotion: !!Q.get('still') } as any); W.stage = st;
let court: CourtView | null = null, ball: BallView | null = null, time = 20; const men = new THREE.Group(); st.scene.add(men);
const P = [[-3, -2, '#e8482c'], [2.4, 1.6, '#e8482c'], [6, -4.5, '#e8482c'], [1, -.6, '#f2ead8'], [5.4, 3, '#f2ead8'], [9.5, -.5, '#f2ead8'], [-14.2, .3, '#20242c'], [14.2, -.4, '#20242c']] as const;
for (const [x, z, c] of P) {
  const g = new THREE.Group(), m = (k: string, r = .7) => new THREE.MeshStandardMaterial({ color: k, roughness: r }), add = (geo: THREE.BufferGeometry, mt: THREE.Material, px: number, py: number, pz: number, rz = 0, rx = 0) => { const q = new THREE.Mesh(geo, mt); q.position.set(px, py, pz); q.rotation.set(rx, 0, rz); q.castShadow = q.receiveShadow = true; g.add(q); };
  add(new THREE.CapsuleGeometry(.19, .34, 6, 14), m(c), 0, 1.13, 0); add(new THREE.SphereGeometry(.2, 20, 14), m('#b9805c', .55), 0, 1.68, 0); add(new THREE.SphereGeometry(.21, 20, 14, 0, 7, 0, 1.5), m('#1c1412'), 0, 1.71, 0); add(new THREE.CylinderGeometry(.2, .22, .26, 14), m('#1b2230'), 0, .82, 0);
  for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(.075, .62, 4, 10), m('#b9805c', .55), s * .12, .45, s * .08, 0, s * .25); add(new THREE.BoxGeometry(.13, .11, .3), m('#f5f5f5', .4), s * .12, .06, s * .18); add(new THREE.CapsuleGeometry(.06, .5, 4, 10), m('#b9805c', .55), s * .3, 1.1, 0, s * .45); }
  g.position.set(x, 0, z); g.rotation.y = x * 1.7; men.add(g);
}
const state = { ball: { x: 1.6, y: .13, z: 1.1, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0 }, players: P.map(([x, z]) => ({ x, y: 0, z })) } as unknown as MatchState;
const look = (p: number[], a: number[], f: number) => { st.camera.position.set(p[0], p[1], p[2]); st.camera.up.set(0, 1, 0); st.camera.lookAt(a[0], a[1], a[2]); st.camera.fov = f; st.camera.updateProjectionMatrix(); };
/** The runtime's own broadcast framing (client/game/cameras.ts) for a ball at rest at x, z: pitch, distance, field of view. */
const play = (x: number, z: number, pitch: number, d: number, fov: number, k: number, kz: number) => { const X = Math.max(-11.5, Math.min(11.5, x)), Z = z * kz; look([X * k, .6 + Math.sin(pitch) * d, Z + Math.cos(pitch) * d], [X, .6, Z], fov); };
const CAMS: Record<string, () => void> = {
  tele: () => play(0, 0, .44, 14.4, 37, .93, .34), teleL: () => play(-11.5, -3, .44, 14.4, 37, .93, .34), teleR: () => play(11.5, 3, .44, 14.4, 37, .93, .34), st: () => play(0, 0, .27, 9.6, 47, .9, .6), stL: () => play(-11, 0, .27, 9.6, 47, .9, .6), stR: () => play(11, 0, .27, 9.6, 47, .9, .6),
  /** The outside critic's own views. */ cfar: () => look([0, 6, 8], [0, 5, -30], 18), cfront: () => look([0, 2.6, -6], [0, 3.4, 14], 48), czl: () => look([0, 2.6, 2], [-12, 3.6, -14], 24), czr: () => look([0, 2.6, 2], [12, 3.6, -14], 24), cendL: () => look([-2, 2.2, 0], [-18, 2.8, -3], 42), cendR: () => look([2, 2.2, 0], [18, 2.8, -3], 42), csky: () => look([-4, 1.8, 5], [4, 9, -22], 50),
  /** Candidate for the runtime: a flatter, slightly wider lens that lets the horizon into the top of the frame. */ rec: () => play(0, 0, .34, 14.6, 40, .93, .34), recL: () => play(-11, 0, .34, 14.6, 40, .93, .34), recR: () => play(11, 0, .34, 14.6, 40, .93, .34),
  town: () => look([1.5, 6.4, -15.5], [22, 0, -120], 34), sea: () => look([0, 4, -13], [-4, .5, -60], 40), far: () => look([0, 5, -13], [0, 9, -120], 26), farL: () => look([0, 5, -13], [-90, 9, -100], 26), farR: () => look([0, 5, -13], [90, 9, -100], 26), loom: () => look([-6.4, 1.9, -8.95], [-9.4, 1.4, -12], 44), cone: () => look([-10, 1.8, -9.4], [-11.6, 1.8, -14], 40), brick: () => look([-20, 2.4, -10], [-24, 3.4, -17], 44), shaft: () => look([14, 2, 6], [-10, 6, -10], 62), boat: () => look([-3.6, .9, -14.2], [-10, -.6, -17.6], 46), roofs: () => look([4, 4.5, -13], [12, -3, -60], 50), floor: () => look([.6, .55, 3.2], [1.6, 0, .6], 46), mesh: () => look([3, 2.4, -5.6], [5.4, 2.6, -8.7], 42), wall: () => look([-1, 1.1, -5.6], [1.6, .7, -8.7], 40),
  game: () => look([0, 7.2, 13.9], [0, .6, 0], 37), gameL: () => look([-9, 7.2, 13.9], [-9.7, .6, 0], 37), gameR: () => look([9, 7.2, 13.9], [9.7, .6, 0], 37), street: () => look([1.8, 3.3, 9.8], [2, .6, 0], 47),
  low: () => look([-7, 1.1, 5.2], [3, 1.5, -5], 52), low2: () => look([6, .9, -4], [-9, 2.2, 5], 55), low3: () => look([-3, 1.3, -6.5], [1, 1.8, 6], 55), goal: () => look([-19.6, 3.2, 1.2], [0, .6, 0], 46), goal2: () => look([17.4, 1.5, -2.6], [4, .8, 1.4], 48), net: () => look([11.5, 1.2, 2.8], [15.6, 1, -.2], 50), hero: () => look([1.2, .5, 3.4], [1, 1.2, -4], 42), wide: () => look([-20, 11, 22], [2, 1, -4], 48), back: () => look([12, 14, -30], [0, 0, 0], 50),
};
W.load = async (id: any, t: any) => { if (court) { st.setCourt(null); court.dispose(); } court = await createCourt(id, t, st); st.setCourt(court, court.look); ball?.dispose(); ball = createBall(Q.get('ball') || 'classic', st); st.scene.add(ball.root); };
/** Exercises the parts screenshots miss: preset switches, resize, replay focus, flash, context loss and restore. */
W.torture = async () => {
  const base = { resScale: 1, fpsCap: 0, motionBlur: true } as any, log: string[] = [], mean = () => { const c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d')!; x.drawImage(cv, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return Math.round(s / (32 * 18 * 3)); };
  const step = (n: string) => { CAMS.game(); time += .03; court!.update(.03, time, .4, state); st.render(.03); log.push(`${n}: ${st.quality} mean ${mean()} calls ${st.info().calls}`); };
  step('start'); for (const quality of ['low', 'medium', 'ultra', 'high']) { st.applySettings({ ...base, quality }); step('switch'); } st.setFocus(9); step('focus'); st.setFocus(0); cv.style.width = '50vw'; await new Promise(r => setTimeout(r, 300)); step('half width'); cv.style.width = ''; await new Promise(r => setTimeout(r, 300)); st.flash('#ffffff', .5); step('flash');
  const e = st.renderer.getContext().getExtension('WEBGL_lose_context')!; e.loseContext(); await new Promise(r => setTimeout(r, 400)); st.render(.016); log.push('lost ok'); e.restoreContext(); await new Promise(r => setTimeout(r, 1500)); step('restored'); step('restored+1'); return log;
};
/** Who the triangles belong to: the heaviest meshes, with shadow casters marked. */
W.tally = () => { const o: [number, string][] = []; st.scene.traverseVisible(q => { const m = q as THREE.InstancedMesh; if (!(m as any).isMesh) return; const g = m.geometry as THREE.InstancedBufferGeometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : g.isInstancedBufferGeometry ? g.instanceCount : 1); let p = q.parent, up = ''; while (p && p !== st.scene) { up = p.name || up; p = p.parent; } o.push([n, `${Math.round(n)} ${q.castShadow ? 'shadow ' : ''}${q.name || up || g.type} L${q.layers.mask} ${men.getObjectById(q.id) ? 'stand-in' : ''}`]); }); return o.sort((a, b) => b[0] - a[0]).slice(0, 22).map(v => v[1]); };
W.balls = () => { ball?.root.removeFromParent(); men.visible = false; BALLS.forEach((d, i) => { const b = createBall(d.id, st); b.root.position.set((i % 6 - 2.5) * .34, .13 + 0, (i / 6 | 0) * .36); b.root.children[0].rotation.set(.5, .6, .2); st.scene.add(b.root); }); };
W.shot = (k: string) => {
  const hide = Q.get('hide')?.split(','); if (hide) st.scene.traverse(o => { if (hide.includes(o.name) || hide.includes(o.type)) o.visible = false; });
  if (Q.get('bare')) { men.visible = false; court!.root.traverse(o => { if (o.name === 'crowd' || (o as any).isInstancedMesh && (o as any).geometry.type === 'CapsuleGeometry') o.visible = false; }); if (ball) ball.root.visible = false; }
  if (k.startsWith('fly')) court!.flyby(+k.slice(3) / 100, st.camera); else if (k === 'balls') { W.balls(); look([0, .75, 1.55], [0, .1, .16], 36); } else if (k === 'ballsfar') look([0, 8, 14], [0, .5, -1], 12); else if (k === 'focus') { look([1.2, .5, 3.4], [1, 1.2, -4], 42); st.setFocus(3); } else cam(k);
  if (k === 'net') { Object.assign(state.ball, { x: 15.95, y: .9, z: .5 }); court!.onEvent({ k: 'goal', x: 15.9, y: .9, z: .5, v: 1 } as SimEvent); }
  for (let i = 0; i < 2; i++) { time += .07; court!.update(.07, time, .4, state); ball!.update(state.ball, .07); st.render(.07); } if (k === 'net') Object.assign(state.ball, { x: 1.6, y: .13, z: 1.1 }); if (k === 'focus') st.setFocus(0); return st.info();
};
/** One frame of a 60 Hz run: a slow pan along the pitch, or a locked-off camera, so every change between frames is the scene's own. */
W.frame = (k: string, i: number, pan: number) => {
  if (Q.get('hide')) court!.root.traverse(o => { if (o.name === Q.get('hide')) o.visible = false; });
  if (Q.get('bare')) { men.visible = false; if (ball) ball.root.visible = false; } if (k.startsWith('fly')) court!.flyby(+k.slice(3) / 100, st.camera); else cam(k); const c = st.camera; c.position.x += pan * i / 60; c.updateMatrixWorld();
  if (i === 0) time = 20; time += 1 / 60; court!.update(1 / 60, time, .4, state); st.render(1 / 60); return st.info();
};
/** A named camera, or one spelled out: name@px;py;pz;tx;ty;tz;fov */
function cam(k: string) { const [, s] = k.split('@'); if (!s) return CAMS[k](); const n = s.split(';').map(Number); look(n.slice(0, 3), n.slice(3, 6), n[6]); }
W.ready = true;
