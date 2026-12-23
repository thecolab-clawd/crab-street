// 3D behind the menus: characters pinned to boxes in the page, and a slow tour of the current court.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CharacterView, CourtView } from '../../shared/types.ts';
import type { StageCharacter, StageShot } from '../ui/api.ts';
import type { Stage } from '../render/index.ts';
import { createCharacter } from './mods.ts';
import { clamp, damp, lerpAngle, smooth } from './util.ts';

interface Figure { c: StageCharacter; view: CharacterView; hold: THREE.Group; yaw: number; x: number; y: number; h: number; pop: number; look: string; cel: string; celT: number; dim: boolean; born: number; }
const TALL = 1.98, BUST_H = .82, BUST_Y = 1.2, DARK = new THREE.MeshBasicMaterial({ color: '#171412', fog: false, toneMapped: false });
export class MenuScene {
  private figs = new Map<string, Figure>(); private group = new THREE.Group(); private lights = new THREE.Group(); private env: THREE.Texture | null = null; private time = 0; private fly = .1; private backdrop = '#ece1ca'; private queue: StageCharacter[] = []; private fade = 1;
  private solo = new THREE.Scene(); private lens = new THREE.PerspectiveCamera(22, 1, .1, 60);
  constructor(private stage: Stage, private court: () => CourtView | null) {
    const key = new THREE.DirectionalLight('#fff1dc', 3.1), rim = new THREE.DirectionalLight('#8fe9ff', 2.4), kick = new THREE.DirectionalLight('#ff6a3d', 1.7); key.position.set(-2.4, 3.2, 4); rim.position.set(3, 2.6, -3.2); kick.position.set(-3.4, .6, -2); this.lights.add(key, rim, kick, new THREE.HemisphereLight('#dfe9ff', '#8a6a55', .5));
    this.solo.add(this.lights);
  }
  get busy() { return this.queue.length > 0; }
  show(shot: StageShot | null) {
    const want = shot?.characters ?? []; if (shot) this.backdrop = shot.backdrop; const keys = new Set(want.map(c => c.key));
    for (const [k, f] of this.figs) if (!keys.has(k)) { this.drop(f); this.figs.delete(k); }
    this.queue = [];
    for (const c of want) { const f = this.figs.get(c.key); if (!f) { this.queue.push(c); continue; } const look = JSON.stringify([c.look, c.kit]); if (look !== f.look) { f.look = look; f.dim = false; f.view.setLook(c.look, c.kit); f.pop = 1; } if (f.c.pose !== c.pose) f.celT = 0; f.c = c; }
  }
  celebrate(key: string, name: string) { const f = this.figs.get(key); if (f) { f.cel = name; f.celT = 2.8; } }
  private drop(f: Figure) { this.undim(f); f.view.dispose(); f.hold.removeFromParent(); }
  private build(c: StageCharacter) {
    const view = createCharacter(c.look, c.kit, { quality: this.stage.quality }), hold = new THREE.Group(); hold.add(view.root); this.group.add(hold); view.setLod(0);
    this.figs.set(c.key, { c, view, hold, yaw: c.yaw, x: 0, y: 0, h: 0, pop: 0, look: JSON.stringify([c.look, c.kit]), cel: '', celT: 0, dim: false, born: this.time });
  }
  private undim(f: Figure) { if (!f.dim) return; f.dim = false; f.view.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.csMat) { m.material = m.userData.csMat; delete m.userData.csMat; } }); }
  private applyDim(f: Figure) { if (!!f.c.dim === f.dim) return; if (!f.c.dim) { this.undim(f); return; } f.dim = true; f.view.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.userData.csMat = m.material; m.material = DARK; } }); }
  /** Tools: keep time but draw nothing. */
  blind = false;
  get showing() { return this.figs.size > 0 || this.queue.length > 0; }
  /** `over`: draw the figures on top of a finished match, behind the results. */
  frame(dt: number, over = false) {
    this.time += dt; const st = this.stage, court = over ? null : this.court(), W = st.renderer.domElement.clientWidth || innerWidth, H = st.renderer.domElement.clientHeight || innerHeight;
    if (this.queue.length) this.build(this.queue.shift()!); // one body per frame keeps the menu fluid while a line-up arrives
    let cam: THREE.PerspectiveCamera = this.lens;
    if (court) { this.fly = (this.fly + dt / 48) % 2; const t = this.fly < 1 ? this.fly : 2 - this.fly; cam = st.camera; cam.fov = 45; cam.up.set(0, 1, 0); court.flyby(smooth(t) * .9 + .05, cam); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); court.update(dt, this.time, .18, null); }
    else { cam.aspect = W / H; cam.position.set(0, 0, 0); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
    const home = court ? st.scene : this.solo; if (this.group.parent !== home) home.add(this.group); this.group.position.copy(cam.position); this.group.quaternion.copy(cam.quaternion); this.group.visible = this.figs.size > 0;
    const D = 6.5, view = 2 * D * Math.tan(cam.fov * Math.PI / 360), ppm = H / view;
    for (const f of this.figs.values()) {
      const r = f.c.region, bust = f.c.frame === 'bust', d = D - (f.c.z ?? 0) * .55, k = d / D, tall = bust ? BUST_H : TALL, a = damp(14, dt), first = f.h === 0; const x = r.x + r.w / 2, y = r.y + r.h;
      f.x = first ? x : f.x + (x - f.x) * a; f.y = first ? y : f.y + (y - f.y) * a; f.h = first ? r.h : f.h + (r.h - f.h) * a; f.yaw = lerpAngle(f.yaw, f.c.yaw, damp(9, dt)); f.pop *= Math.exp(-dt * 9);
      const s = f.h / ppm / tall * k, px = (f.x - W / 2) / ppm * k, py = -(f.y - H / 2) / ppm * k, ap = clamp((this.time - f.born) / .22), off = Math.atan2(px, d);
      f.hold.position.set(px, py - (bust ? BUST_Y * s : 0) - (1 - smooth(ap)) * .12 * s, -d); f.hold.scale.setScalar(s * (1 + .035 * Math.sin(f.pop * Math.PI))); f.hold.rotation.y = f.yaw + off; // undo the lens so people at the edge still face you
      f.celT = Math.max(0, f.celT - dt); f.view.play(f.celT > 0 ? f.cel : f.c.pose, dt, this.time + f.x * .01); this.applyDim(f);
    }
    if (court) this.stage.render(dt); else if (over) this.top(cam); else this.direct(cam, W, H);
  }
  private top(cam: THREE.PerspectiveCamera) {
    if (this.blind) return;
    const r = this.stage.renderer, tm = r.toneMapping, ex = r.toneMappingExposure, ac = r.autoClear; this.light(); r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1.05; r.autoClear = false; r.setRenderTarget(null); r.clearDepth(); r.render(this.solo, cam); r.autoClear = ac; r.toneMapping = tm; r.toneMappingExposure = ex;
  }
  private light() { if (!this.env) { const p = new THREE.PMREMGenerator(this.stage.renderer), room = new RoomEnvironment(); this.env = p.fromScene(room, .04).texture; room.dispose(); p.dispose(); } this.solo.environment = this.env; this.solo.environmentIntensity = .55; }
  /** Characters over paper: transparent, no post, drawn large and scaled down by the browser for clean edges. */
  private direct(cam: THREE.PerspectiveCamera, W: number, H: number) {
    if (this.blind) return;
    const r = this.stage.renderer, tm = r.toneMapping, ex = r.toneMappingExposure; this.light();
    const soft = this.stage.quality === 'low', pr = Math.min(soft ? 1.5 : 2.5, (devicePixelRatio || 1) * (soft ? 1 : 1.6)); if (Math.abs(r.getPixelRatio() - pr) > .01 || r.domElement.width !== Math.floor(W * pr) || r.domElement.height !== Math.floor(H * pr)) { r.setPixelRatio(pr); r.setSize(W, H, false); this.resized = true; }
    r.info.reset(); r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1.05; r.setClearAlpha(0); r.setRenderTarget(null);
    r.clear(); // the stage keeps autoClear off: without this the last figure of one screen stays on the canvas for good
    if (this.figs.size) r.render(this.solo, cam); r.toneMapping = tm; r.toneMappingExposure = ex; r.setClearAlpha(1);
  }
  /** The stage must size its own targets again after we borrowed the canvas. */
  private resized = false;
  release() { if (this.resized) { this.resized = false; this.stage.resize(); } }
  clear() { this.show(null); this.release(); }
  get flat() { return this.backdrop; }
}
