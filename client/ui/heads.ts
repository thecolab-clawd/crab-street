// Head shots of the real 3D people, for tiles and the match panel. Each is drawn once on a small canvas of its own and kept.
// They come from createCharacter, so whatever the character module builds today is what the tile shows.
import type { WebGLRenderer, Scene, PerspectiveCamera } from 'three';
import type { Appearance, Kit } from '../../shared/types.ts';
import { h } from './kit.ts';

const SIZE = 176, KEEP = 90, INK = '#14110f';
/** Which part of somebody the picture is of, and what he is caught doing. */
export type Crop = 'head' | 'chest' | 'legs' | 'feet' | 'wrist' | 'all'; export interface View { crop?: Crop; play?: string; at?: number; yaw?: number; /** height to centre on, when he is off the ground */ mid?: number; }
/** Metres of him that fit the frame, and the height it is centred on. */
const CROPS: Record<Exclude<Crop, 'head'>, [number, number]> = { chest: [.98, 1.24], legs: [.94, .6], feet: [.5, .13], wrist: [.62, .98], all: [2.3, 1.02] };
/** Every celebration at the moment you would put on a poster: seconds in, and how far to turn him so the shape reads. */
export const POSTER: Record<string, View> = { kneeslide: { at: 1.2, yaw: .7 }, aeroplane: { at: 1, yaw: .25 }, robot: { at: 2.3, yaw: .2 }, backflip: { at: .72, yaw: 1.25, mid: 1.62 }, shrug: { at: 1.1, yaw: 0 }, worm: { at: 1.4, yaw: 1.35 }, fistpump: { at: .28, yaw: .5 }, floss: { at: .22, yaw: 0 }, bow: { at: 2, yaw: 1.1 }, sheepshear: { at: .5, yaw: 1 }, teatime: { at: 2.4, yaw: .5 }, crabwalk: { at: .45, yaw: 0 } };
interface Job { key: string; look: Appearance; kit: Kit | null; view: View; }
const done = new Map<string, HTMLCanvasElement>(), waiting = new Map<string, Set<HTMLCanvasElement>>(), queue: Job[] = [];
let running = false;
const keyOf = (look: Appearance, kit: Kit | null, view: View) => JSON.stringify([look, kit, view]);
function paint(to: HTMLCanvasElement, from: HTMLCanvasElement) {
  const g = to.getContext('2d')!; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, SIZE, SIZE); g.drawImage(from, 0, 0);
  if (to.dataset.dim) { g.globalCompositeOperation = 'source-in'; g.fillStyle = INK; g.fillRect(0, 0, SIZE, SIZE); } to.classList.add('ok');
}
let front = 0; // tiles asked for in one go are drawn in the order they are on the page, ahead of anything that was only being got ready
function ask(look: Appearance, kit: Kit | null, soon = false, view: View = {}) {
  const key = keyOf(look, kit, view), was = queue.findIndex(j => j.key === key); if (done.has(key) || (was >= 0 && !soon)) return key; const job = was >= 0 ? queue.splice(was, 1)[0] : { key, look: { ...look }, kit, view };
  if (!soon) queue.push(job); else { if (was >= 0 && was < front) front--; if (!front) queueMicrotask(() => { front = 0; }); queue.splice(Math.min(front++, queue.length), 0, job); } void run(); return key;
}
/** Draw these before they are needed, e.g. while the loading card is up. */
export const warmHeads = (list: { look: Appearance; kit: Kit | null }[]) => list.forEach(l => ask(l.look, l.kit));
/** A canvas that fills itself in as soon as its picture exists. `dim`: a flat silhouette. */
export function shot3d(look: Appearance, kit: Kit | null, view: View = {}, dim = false): HTMLCanvasElement {
  const e = h('canvas.mug', { width: SIZE, height: SIZE, 'aria-hidden': 'true' }) as HTMLCanvasElement; if (dim) e.dataset.dim = '1';
  const key = ask(look, kit, true, view), got = done.get(key); if (got) paint(e, got); else { const w = waiting.get(key) ?? new Set(); w.add(e); waiting.set(key, w); } return e;
}
export const head3d = (look: Appearance, kit: Kit | null, dim = false) => shot3d(look, kit, {}, dim);

/** One small renderer, alive only while there is something to draw: phones allow few contexts and the game needs the good one. */
async function run() {
  if (running) return; running = true; let gl: WebGLRenderer | null = null, off = () => {};
  try {
    const THREE = await import('three'), { createCharacter, loadCharacters } = await import('../chars/index.ts'), { detailTexture, atlasTexture } = await import('../chars/textures.ts'); await loadCharacters();
    const cv = document.createElement('canvas'); gl = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'low-power' }); gl.setPixelRatio(1); gl.setSize(SIZE, SIZE, false); gl.setClearColor(0, 0); gl.toneMapping = THREE.CustomToneMapping; gl.toneMappingExposure = 1.05;
    const scene: Scene = new THREE.Scene(), cam: PerspectiveCamera = new THREE.PerspectiveCamera(16, 1, .1, 20), key = new THREE.DirectionalLight('#fff1dc', 3.4), rim = new THREE.DirectionalLight('#8fe9ff', 2.6), at = new THREE.Vector3(); key.position.set(-1.6, 2.6, 4); rim.position.set(3, 2.4, -3); scene.add(key, rim, new THREE.HemisphereLight('#eef3ff', '#a07a62', 1.5));
    // Every renderer hangs a listener on each texture it uploads and leaves it there. The shared textures outlive this one, so take ours off again.
    const probe = new THREE.DataTexture(new Uint8Array(4), 1, 1); gl.initTexture(probe); const ours = (probe as unknown as { _listeners?: { dispose?: never[] } })._listeners?.dispose?.[0]; probe.dispose(); if (ours) off = () => { for (const t of [detailTexture(), atlasTexture()]) t.removeEventListener('dispose', ours); };
    let idle = 0; while (queue.length || idle++ < 20) { // linger a little: tiles tend to ask in bursts, and a context is slow to start
      const j = queue.shift(); if (!j) { await new Promise(r => setTimeout(r, 100)); continue; } idle = 0;
      try {
        const v = createCharacter(j.look, j.kit, { quality: 'medium' }); scene.add(v.root); v.setLod(0); const { crop = 'head', play = 'idle', at: when = .4, yaw = -.32 } = j.view, n = Math.ceil(when * 30); for (let i = 0; i < n; i++) v.play(play, 1 / 30, i / 30); v.root.rotation.y = yaw; v.root.updateMatrixWorld(true);
        if (crop === 'head') { v.anchor('head', at); const y = at.y + .075; cam.position.set(at.x, y + .05, at.z + 1.95); cam.lookAt(at.x, y, at.z); }
        else { const [see, mid] = CROPS[crop], k = j.look.height || 1, y = (j.view.mid ?? mid) * k, x = crop === 'wrist' ? .2 : 0; cam.position.set(x, y + (crop === 'feet' ? .5 : .1), see * k * 3.56); cam.lookAt(x, y, 0); } cam.updateMatrixWorld(); gl.render(scene, cam);
        const out = document.createElement('canvas'); out.width = out.height = SIZE; out.getContext('2d')!.drawImage(cv, 0, 0); v.dispose();
        if (done.size >= KEEP) done.delete(done.keys().next().value!); done.set(j.key, out); waiting.get(j.key)?.forEach(e => paint(e, out));
      } catch (e) { console.warn('head shot', e); } waiting.delete(j.key); await new Promise(r => setTimeout(r)); // a frame between heads keeps the menu moving
    }
  } catch { queue.length = 0; waiting.clear(); /* no second context to be had: tiles keep their plain colour */ }
  finally { off(); gl?.dispose(); gl?.forceContextLoss(); running = false; if (queue.length) void run(); }
}
