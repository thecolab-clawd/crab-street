// Dev-only page for judging characters. Driven by tools/charview/shoot.mjs through window.view.
import * as THREE from 'three';
import { loadPack, partNames } from './pack.ts';
import { Character } from './character.ts';
import { ROSTER, DAVE_LOOK } from '../../shared/content/roster.ts';
import { COSMETICS, defaultLook, validateLook } from '../../shared/content/cosmetics.ts';
import { createCrowd } from './crowd.ts';
import { scenario } from './viewsim.ts';
import type { Appearance, Kit } from '../../shared/types.ts';

const canvas = document.createElement('canvas'); document.body.style.margin = '0'; document.body.append(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#5a6068');
{ // studio: big soft key, cool fill, warm floor bounce
  const env = new THREE.Scene(), panel = (c: string, i: number, w: number, h: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1, 0); env.add(m); };
  env.background = new THREE.Color('#3a3f47').multiplyScalar(0.7); panel('#fff1dc', 9, 4, 4, 5, 6, 6); panel('#9fc4ff', 3, 5, 5, -8, 3, 3); panel('#ffb27a', 5, 2, 5, -5, 4, -7); panel('#c9d9ff', 5, 2, 5, 6, 4, -6); panel('#8a7a68', 0.9, 14, 14, 0, -3, 0);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env, 0.03).texture; scene.environmentIntensity = 0.75;
}
const key = new THREE.DirectionalLight('#fff0d8', 2.6); key.position.set(2.6, 4.4, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0012; key.shadow.normalBias = 0.035; scene.add(key, key.target);
const rim = new THREE.DirectionalLight('#bcd4ff', 2.6); rim.position.set(-3, 3.5, -4.5); scene.add(rim, rim.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: '#6b6f74', roughness: 0.9 })); { const g = new THREE.GridHelper(60, 120, '#4a4f55', '#565b61'); g.position.y = 0.002; scene.add(g); g.visible = false; (window as any).grid = g; } floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 100);

export interface Shot { look?: Partial<Appearance>; id?: string; kit?: Kit | null; yaw?: number; play?: string; t?: number; lod?: 0 | 1 | 2; cam: [number, number, number, number, number, number]; fov?: number; quality?: 'low' | 'high'; label?: string }
const lookOf = (s: Shot) => (s.id === 'dave' ? DAVE_LOOK : s.id ? { ...ROSTER.find(r => r.id === s.id)!.look, ...s.look } : { ...defaultLook(), ...s.look });
const label = (c: CanvasRenderingContext2D, t: string, x: number, y: number) => { c.font = 'bold 15px sans-serif'; c.fillStyle = '#000a'; c.fillRect(x, y, c.measureText(t).width + 12, 21); c.fillStyle = '#fff'; c.fillText(t, x + 6, y + 15); };
const span = (x: number, z: number, r: number) => { const c = key.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.5; c.far = 20; c.updateProjectionMatrix(); key.target.position.set(x, 1, z); key.position.set(x + 2.6, 5, z + 4); rim.target.position.set(x, 1, z); rim.position.set(x - 3, 3.6, z - 4.5); };
let last: Character[] = [];
const KIT: Kit = { primary: '#1c6fb5', secondary: '#f3efe4', accent: '#f4c22b', pattern: 'sash', crest: 2 };
const ballMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 3), new THREE.MeshStandardMaterial({ color: '#ffd23c', roughness: 0.5 })); ballMesh.castShadow = true; ballMesh.visible = false; scene.add(ballMesh);
const api = {
  ready: false, ROSTER: ROSTER.map(r => r.id), COSMETICS, parts: [] as string[], validateLook,
  /** Contact sheet: one tile per shot. */
  sheet(shots: Shot[], cols: number, w: number, h: number) {
    const out = document.createElement('canvas'); out.width = cols * w; out.height = Math.ceil(shots.length / cols) * h; const c = out.getContext('2d')!; renderer.setPixelRatio(1); renderer.setSize(w, h); cam.aspect = w / h; const info: unknown[] = [];
    shots.forEach((s, i) => {
      last.forEach(l => l.dispose()); const ch = new Character(lookOf(s), s.kit ?? null, s.quality ?? 'high'); last = [ch]; scene.add(ch.root); ch.setLod(s.lod ?? 0); ch.root.rotation.y = s.yaw ?? 0;
      const T = s.t ?? 1; for (let t = 0; t < T; t += 1 / 60) ch.play(s.play ?? 'idle', 1 / 60, t); span(0, 0, 1.6);
      cam.fov = s.fov ?? 28; cam.position.set(s.cam[0], s.cam[1], s.cam[2]); cam.lookAt(s.cam[3], s.cam[4], s.cam[5]); cam.updateProjectionMatrix(); renderer.render(scene, cam);
      c.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h); label(c, s.label ?? s.id ?? '', (i % cols) * w + 4, Math.floor(i / cols) * h + 4); info.push({ ...ch.info, calls: renderer.info.render.calls });
    });
    (window as any).out = out; return info;
  },
  lineup(ids: string[], gap: number, w: number, h: number, camera: number[], fov: number, play = 'idle', kit: Kit | null = null, lod: 0 | 1 | 2 = 0) {
    last.forEach(l => l.dispose()); last = ids.map((id, i) => { const ch = new Character(lookOf({ id } as Shot), kit, 'high'); ch.root.position.x = (i - (ids.length - 1) / 2) * gap; ch.setLod(lod); scene.add(ch.root); for (let t = 0; t < 1 + i * 0.37; t += 1 / 60) ch.play(play, 1 / 60, t); return ch; });
    span(0, 0, (ids.length * gap) / 2 + 1); renderer.setSize(w, h); cam.aspect = w / h; cam.fov = fov; cam.position.set(camera[0], camera[1], camera[2]); cam.lookAt(camera[3], camera[4], camera[5]); cam.updateProjectionMatrix(); renderer.render(scene, cam);
    const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d')!.drawImage(canvas, 0, 0); (window as any).out = out; return last.map(l => l.info);
  },
  /** One row per scenario, one tile per tick: the real sim driving a real body. */
  anim(rows: { name: string; ticks: number[]; side?: number; id?: string; lod?: 0 | 1 | 2; dist?: number }[], w: number, h: number) {
    const cols = Math.max(...rows.map(r => r.ticks.length)), out = document.createElement('canvas'); out.width = cols * w; out.height = rows.length * h; const c = out.getContext('2d')!; renderer.setSize(w, h); cam.aspect = w / h; cam.fov = 27; last.forEach(l => l.dispose()); last = []; ballMesh.visible = true; const slip: Record<string, number> = {};
    rows.forEach((r, j) => {
      const sc = scenario(r.name), keeper = sc.body >= 6, ch = new Character(keeper ? DAVE_LOOK : lookOf({ id: r.id ?? 'zeke' } as Shot), KIT, 'high', 'fistpump'); scene.add(ch.root); ch.setLod(r.lod ?? 0); let t = 0, worst = 0, when = 0; const a = new THREE.Vector3(), prev = [new THREE.Vector3(), new THREE.Vector3()], pinned = [false, false];
      for (let k = 0; k <= Math.max(...r.ticks); k++) {
        sc.step(k); t += 1 / 60; const p = sc.state.players[sc.body], b = sc.state.ball; ch.update(p, b, 1 / 60, t);
        for (const i of [0, 1]) { ch.root.updateWorldMatrix(true, true); a.copy(ch.rig.footPos[i]).applyMatrix4(ch.root.children[0].matrixWorld); const f = ch.feet.f[i], pin = f.planted && f.ot > f.od; if (pin && pinned[i]) { const q = Math.hypot(a.x - prev[i].x, a.z - prev[i].z); if (q > worst) { worst = q; when = k; } } prev[i].copy(a); pinned[i] = pin; }
        const at = r.ticks.indexOf(k); if (at < 0) continue; ballMesh.position.set(b.x, b.y, b.z); const yaw = (r.side ?? 1.2) - (r.side === undefined || r.side > -9 ? sc.yaw : 0), D = r.dist ?? 5.4;
        cam.position.set(p.x + Math.cos(-yaw) * D, 1.5, p.z + Math.sin(-yaw) * D); const up = p.y * 0.8; cam.position.y += up; cam.lookAt(p.x, 1.02 + up, p.z); cam.updateProjectionMatrix(); span(p.x, p.z, 1.8); floor.position.set(p.x, 0, p.z); renderer.render(scene, cam); c.drawImage(canvas, at * w, j * h, w, h); label(c, `${r.name} ${k}`, at * w + 3, j * h + 3);
      }
      slip[`${r.name}@${when}`] = +(worst * 1000).toFixed(1); ch.dispose();
    });
    ballMesh.visible = false; floor.position.set(0, 0, 0); (window as any).out = out; return slip;
  },
  /** The stands at rest, warming up and on their feet. */
  crowd(w: number, h: number, near: boolean) {
    last.forEach(l => l.dispose()); last = []; const spots = Array.from({ length: 48 }, (_, i) => ({ x: ((i % 12) - 5.5) * 0.62, y: Math.floor(i / 12) * 0.4 + (i >= 12 ? 0.05 : 0), z: -Math.floor(i / 12) * 0.8, yaw: 0, seated: i >= 12 })), cr = createCrowd(spots, { seed: 7, shadows: true }), out = document.createElement('canvas'); out.width = w; out.height = h * 3; const c = out.getContext('2d')!; scene.add(cr.mesh); span(0, 0, 5); renderer.setSize(w, h); cam.aspect = w / h; cam.fov = near ? 17 : 32; cam.position.set(near ? 1.2 : 1.5, 1.9, 8); cam.lookAt(0, near ? 1.2 : 1.3, -1); cam.updateProjectionMatrix();
    [0, 0.42, 1].forEach((e, j) => { let t = j * 5; for (let k = 0; k < 150; k++) { t += 1 / 60; cr.update(1 / 60, t, e); } renderer.render(scene, cam); c.drawImage(canvas, 0, j * h, w, h); label(c, `excitement ${e}`, 4, j * h + 4); }); scene.remove(cr.mesh); const tris = ((cr.mesh as THREE.Mesh).geometry.index!.count) / 3; cr.dispose(); (window as any).out = out; return { tris };
  },
  grab: () => ((window as any).out as HTMLCanvasElement).toDataURL('image/png'),
};
(window as any).view = api;
loadPack('./pack.bin').then(() => { api.parts = partNames(); api.ready = true; }).catch(e => { document.title = 'error ' + e; console.error(e); });
export type ViewApi = typeof api;
