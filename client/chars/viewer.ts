// Dev-only page for judging characters. Driven by tools/charview/shoot.mjs through window.view.
import * as THREE from 'three';
import { loadPack, partNames } from './pack.ts';
import { Character } from './character.ts';
import { ROSTER, DAVE_LOOK } from '../../shared/content/roster.ts';
import { COSMETICS, defaultLook, validateLook } from '../../shared/content/cosmetics.ts';
import { B, EXPR } from './rig.ts';
import { createCrowd } from './crowd.ts';
import { scenario } from './viewsim.ts';
import type { Face } from './motion.ts';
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

export interface Shot { look?: Partial<Appearance>; id?: string; kit?: Kit | null; yaw?: number; play?: string; t?: number; lod?: 0 | 1 | 2; cam: [number, number, number, number, number, number]; fov?: number; quality?: 'low' | 'high'; label?: string; face?: Face | null; blink?: number; eyes?: number /* camera this far from the person's own eyes, instead of cam */ }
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
      const T = s.t ?? 1; for (let t = 0; t < T; t += 1 / 60) ch.play(s.play ?? 'idle', 1 / 60, t); span(0, 0, 1.6); if (s.face || s.blink !== undefined) ch.hold(s.face ?? null, s.blink ?? 0);
      cam.fov = s.fov ?? 28; cam.position.set(s.cam[0], s.cam[1], s.cam[2]); cam.lookAt(s.cam[3], s.cam[4], s.cam[5]); if (s.eyes) { ch.root.updateMatrixWorld(true); const e = new THREE.Vector3().setFromMatrixPosition(ch.rig.bones[B.head].matrixWorld); cam.position.set(e.x, e.y + 0.02, e.z + s.eyes); cam.lookAt(e.x, e.y + 0.01, e.z); } cam.updateProjectionMatrix(); renderer.render(scene, cam);
      c.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h); label(c, s.label ?? s.id ?? '', (i % cols) * w + 4, Math.floor(i / cols) * h + 4); info.push({ ...ch.info, calls: renderer.info.render.calls });
    });
    (window as any).out = out; return info;
  },
  /** Portraits: the camera finds each person's own eyes. One row a look (or a look and an expression), one column a yaw. */
  heads(looks: (string | Partial<Appearance>)[], yaws: number[], d: number, faces: string[], blink: number | undefined, w: number, lod: 0 | 1 | 2, up = 0) {
    const h = Math.round(w * 1.2), rows = looks.flatMap(l => (faces.length ? faces : ['']).map(f => [l, f] as const)), per = faces.length ? Math.max(1, Math.floor(8 / yaws.length)) : Math.max(1, Math.floor(Math.max(1, Math.min(looks.length, 2400 / w / yaws.length)))), cols = yaws.length * per, out = document.createElement('canvas'); out.width = cols * w; out.height = Math.ceil(rows.length / per) * h; const c = out.getContext('2d')!; renderer.setPixelRatio(1); renderer.setSize(w, h); cam.aspect = w / h; const eye = new THREE.Vector3(), info: unknown[] = [];
    rows.forEach(([l, f], r) => {
      last.forEach(q => q.dispose()); const ch = new Character(lookOf((typeof l === 'string' ? { id: l } : { look: l }) as Shot), null, 'high'); last = [ch]; scene.add(ch.root); ch.setLod(lod); for (let t = 0; t < 1; t += 1 / 60) ch.play("idle", 1 / 60, t); info.push({ ...ch.info, fx: Object.fromEntries(EXPR.map((n, i) => [n, +ch.surface.u.uFx.value[i].toFixed(2)]).filter(e => e[1])), gaze: [ch.rig.gx, ch.rig.gy] });
      yaws.forEach((y, j) => { ch.root.rotation.y = y; ch.root.updateMatrixWorld(true); ch.play('idle', 1e-4, 1); if (f.startsWith('x:')) { const u = ch.surface.u.uFx.value.fill(0); for (const q of f.slice(2).split('+').filter(Boolean)) { const [n, v] = q.split('='); for (const e of n === 'smile' || n === 'blink' || n === 'browUp' ? [n + 'L', n + 'R'] : [n]) u[EXPR.indexOf(e as 'open')] = +(v ?? 1); } } else if (f || blink !== undefined) ch.hold((f || null) as Face | null, blink ?? 0); ch.root.updateMatrixWorld(true); eye.setFromMatrixPosition(ch.rig.bones[B.head].matrixWorld); span(0, 0, 1.2); cam.fov = 21; cam.position.set(eye.x, eye.y + 0.03 + up, eye.z + d + 0.1); cam.lookAt(eye.x, eye.y + 0.035 + up, eye.z); cam.updateProjectionMatrix(); renderer.render(scene, cam);
        const X = ((r % per) * yaws.length + j) * w, Y = Math.floor(r / per) * h; c.drawImage(canvas, X, Y, w, h); label(c, `${typeof l === 'string' ? l : Object.values(l).join(' ').slice(0, 40)} ${f}`, X + 4, Y + 4); });
    }); (window as any).out = out; return info;
  },
  lineup(ids: string[], gap: number, w: number, h: number, camera: number[], fov: number, play = 'idle', kit: Kit | null = null, lod: 0 | 1 | 2 = 0) {
    last.forEach(l => l.dispose()); last = ids.map((id, i) => { const ch = new Character(lookOf({ id } as Shot), kit, 'high'); ch.root.position.x = (i - (ids.length - 1) / 2) * gap; ch.setLod(lod); scene.add(ch.root); for (let t = 0; t < 1 + i * 0.37; t += 1 / 60) ch.play(play, 1 / 60, t); return ch; });
    span(0, 0, (ids.length * gap) / 2 + 1); renderer.setSize(w, h); cam.aspect = w / h; cam.fov = fov; cam.position.set(camera[0], camera[1], camera[2]); cam.lookAt(camera[3], camera[4], camera[5]); cam.updateProjectionMatrix(); renderer.render(scene, cam);
    const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d')!.drawImage(canvas, 0, 0); (window as any).out = out; return last.map(l => l.info);
  },
  /** One row per scenario, one tile per tick: the real sim driving a real body. */
  anim(rows: { name: string; ticks: number[]; side?: number; id?: string; lod?: 0 | 1 | 2; dist?: number; high?: number; wrap?: number; rec?: { players: any[]; ball: any }[]; body?: number }[], w: number, h: number) {
    const wrap = rows[0].wrap ?? 0, cols = wrap || Math.max(...rows.map(r => r.ticks.length)), tall = rows.map(r => Math.ceil(r.ticks.length / cols)), top = tall.map((_, i) => tall.slice(0, i).reduce((a, q) => a + q, 0)), out = document.createElement('canvas'); out.width = cols * w; out.height = tall.reduce((a, q) => a + q, 0) * h; const c = out.getContext('2d')!; renderer.setSize(w, h); cam.aspect = w / h; cam.fov = 27; last.forEach(l => l.dispose()); last = []; ballMesh.visible = true; const slip: Record<string, number> = {};
    rows.forEach((r, j) => {
      const sc = r.rec ? { state: r.rec[0], body: r.body!, yaw: 0, step(k: number) { this.state = r.rec![k]; } } : scenario(r.name), keeper = sc.body >= 6, ch = new Character(keeper ? DAVE_LOOK : lookOf({ id: r.id ?? 'zeke' } as Shot), KIT, 'high', 'fistpump'); scene.add(ch.root); ch.setLod(r.lod ?? 0); let t = 0, worst = 0, when = 0; const a = new THREE.Vector3(), prev = [new THREE.Vector3(), new THREE.Vector3()], pinned = [false, false];
      for (let k = 0; k <= Math.max(...r.ticks); k++) {
        sc.step(k); t += 1 / 60; const p = sc.state.players[sc.body], b = sc.state.ball; ch.update(p, b, 1 / 60, t);
        for (const i of [0, 1]) { ch.root.updateWorldMatrix(true, true); a.copy(ch.rig.footPos[i]).applyMatrix4(ch.root.children[0].matrixWorld); const f = ch.feet.f[i], pin = f.planted && f.ot > f.od; if (pin && pinned[i]) { const q = Math.hypot(a.x - prev[i].x, a.z - prev[i].z); if (q > worst) { worst = q; when = k; } } prev[i].copy(a); pinned[i] = pin; }
        const at = r.ticks.indexOf(k); if (at < 0) continue; ballMesh.position.set(b.x, b.y, b.z); const yaw = (r.side ?? 1.2) - (r.side === undefined || r.side > -9 ? sc.yaw : 0), D = r.dist ?? 5.4;
        cam.position.set(p.x + Math.cos(-yaw) * D, r.high ?? 1.5, p.z + Math.sin(-yaw) * D); const up = p.y * 0.8; cam.position.y += up; cam.lookAt(p.x, 1.02 + up, p.z); cam.updateProjectionMatrix(); span(p.x, p.z, 1.8); floor.position.set(p.x, 0, p.z); renderer.render(scene, cam); const X = (at % cols) * w, Y = (top[j] + Math.floor(at / cols)) * h; c.drawImage(canvas, X, Y, w, h); label(c, at ? '' + k : `${r.name} ${k}`, X + 3, Y + 3);
      }
      slip[`${r.name}@${when}`] = +(worst * 1000).toFixed(1); ch.dispose();
    });
    ballMesh.visible = false; floor.position.set(0, 0, 0); (window as any).out = out; return slip;
  },
  /** Many moments in one picture from a fixed camera, with the paths of both feet (red left, blue right), the pelvis (white) and the ball (yellow). */
  onion(r: { name: string; from: number; to: number; step: number; side?: number; id?: string }, w: number, h: number) {
    last.forEach(l => l.dispose()); last = []; const sc = scenario(r.name), ch = new Character(sc.body >= 6 ? DAVE_LOOK : lookOf({ id: r.id ?? 'zeke' } as Shot), KIT, 'high', 'fistpump'), out = document.createElement('canvas'), c = out.getContext('2d')!, tr: THREE.Vector3[][] = [[], [], [], []], snaps: { p: any; b: any; t: number }[] = []; out.width = w; out.height = h; scene.add(ch.root); ballMesh.visible = true; renderer.setSize(w, h);
    for (let k = 0; k <= r.to; k++) { sc.step(k); snaps.push(structuredClone({ p: sc.state.players[sc.body], b: sc.state.ball, t: k / 60 })); } const A = snaps[r.from].p, Z = snaps[r.to].p, mx = (A.x + Z.x) / 2, mz = (A.z + Z.z) / 2, L = Math.max(2.4, Math.hypot(Z.x - A.x, Z.z - A.z) + 1.6), D = Math.max(L / (w / h), 2.4) / (2 * Math.tan((27 * Math.PI) / 360)), yaw = r.side ?? 1.57; cam.fov = 27; cam.aspect = w / h; cam.position.set(mx + Math.cos(-yaw) * D, 1.3, mz + Math.sin(-yaw) * D); cam.lookAt(mx, 0.95, mz); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); floor.position.set(mx, 0, mz); c.globalAlpha = 1; let first = true;
    snaps.forEach((s, k) => { ch.update(s.p, s.b, 1 / 60, s.t); if (k < r.from) return; ch.root.updateMatrixWorld(true); const M = ch.root.children[0].matrixWorld; tr[0].push(ch.rig.footPos[0].clone().applyMatrix4(M)); tr[1].push(ch.rig.footPos[1].clone().applyMatrix4(M)); tr[2].push(new THREE.Vector3().setFromMatrixPosition(ch.rig.bones[0].matrixWorld)); tr[3].push(new THREE.Vector3(s.b.x, s.b.y, s.b.z)); if ((k - r.from) % r.step) return; ballMesh.position.set(s.b.x, s.b.y, s.b.z); span(s.p.x, s.p.z, 1.8); renderer.render(scene, cam); c.globalCompositeOperation = first ? 'source-over' : 'darken'; c.globalAlpha = 1; c.drawImage(canvas, 0, 0, w, h); first = false; });
    c.globalCompositeOperation = 'source-over'; tr.forEach((q, i) => { c.fillStyle = ['#ff4030', '#40a0ff', '#fff', '#ffe040'][i]; for (const v of q) { const n = v.clone().project(cam); c.fillRect((n.x * 0.5 + 0.5) * w - 1.5, (0.5 - n.y * 0.5) * h - 1.5, 3, 3); } }); label(c, `${r.name} ${r.from}-${r.to}`, 4, 4); ch.dispose(); ballMesh.visible = false; floor.position.set(0, 0, 0); (window as any).out = out; return {};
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
