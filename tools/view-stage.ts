// Page half of tools/view-stage.mjs: one court, stand-in players in play, fixed cameras.
import * as THREE from 'three';
import { createStage } from '../client/render/stage.ts';
import { createBall } from '../client/render/ball.ts';
import { createCourt } from '../client/courts/index.ts';
import { BALLS } from '../shared/content/balls.ts';
import type { BallView, CourtView, MatchState, SimEvent } from '../shared/types.ts';
const W = window as any, Q = new URLSearchParams(location.search), cv = document.querySelector('canvas')!;
const get = HTMLCanvasElement.prototype.getContext as any; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, a: any) { return get.call(this, t, t.startsWith('webgl') ? { ...a, preserveDrawingBuffer: true } : a); } as any;
const st = createStage(cv, { quality: Q.get('q') || 'high', resScale: 1, fpsCap: 0, motionBlur: false } as any); W.stage = st;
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
const CAMS: Record<string, () => void> = {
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
W.balls = () => { ball?.root.removeFromParent(); men.visible = false; BALLS.forEach((d, i) => { const b = createBall(d.id, st); b.root.position.set((i % 6 - 2.5) * .34, .13 + 0, (i / 6 | 0) * .36); b.root.children[0].rotation.set(.5, .6, .2); st.scene.add(b.root); }); };
W.shot = (k: string) => {
  if (Q.get('bare')) { men.visible = false; court!.root.traverse(o => { if (o.name === 'crowd' || (o as any).isInstancedMesh && (o as any).geometry.type === 'CapsuleGeometry') o.visible = false; }); if (ball) ball.root.visible = false; }
  if (k.startsWith('fly')) court!.flyby(+k.slice(3) / 100, st.camera); else if (k === 'balls') { W.balls(); look([0, .75, 1.55], [0, .1, .16], 36); } else if (k === 'ballsfar') look([0, 8, 14], [0, .5, -1], 12); else if (k === 'focus') { look([1.2, .5, 3.4], [1, 1.2, -4], 42); st.setFocus(3); } else CAMS[k]();
  if (k === 'net') { Object.assign(state.ball, { x: 15.95, y: .9, z: .5 }); court!.onEvent({ k: 'goal', x: 15.9, y: .9, z: .5, v: 1 } as SimEvent); }
  for (let i = 0; i < 2; i++) { time += .07; court!.update(.07, time, .4, state); ball!.update(state.ball, .07); st.render(.07); } if (k === 'net') Object.assign(state.ball, { x: 1.6, y: .13, z: 1.1 }); if (k === 'focus') st.setFocus(0); return st.info();
};
W.ready = true;
