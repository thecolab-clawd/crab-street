// Head shots of the real 3D people, for tiles and the match panel. Each is drawn once on a small canvas of its own and kept.
// They come from createCharacter, so whatever the character module builds today is what the tile shows.
import type { WebGLRenderer, Scene, PerspectiveCamera } from 'three';
import type { Appearance, Kit } from '../../shared/types.ts';
import { h } from './kit.ts';

const SIZE = 176, KEEP = 60, INK = '#14110f';
interface Job { key: string; look: Appearance; kit: Kit | null; }
const done = new Map<string, HTMLCanvasElement>(), waiting = new Map<string, Set<HTMLCanvasElement>>(), queue: Job[] = [];
let running = false;
const keyOf = (look: Appearance, kit: Kit | null) => JSON.stringify([look, kit]);

function paint(to: HTMLCanvasElement, from: HTMLCanvasElement) {
  const g = to.getContext('2d')!; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, SIZE, SIZE); g.drawImage(from, 0, 0);
  if (to.dataset.dim) { g.globalCompositeOperation = 'source-in'; g.fillStyle = INK; g.fillRect(0, 0, SIZE, SIZE); } to.classList.add('ok');
}
function ask(look: Appearance, kit: Kit | null, soon = false) { const key = keyOf(look, kit); if (done.has(key) || queue.some(j => j.key === key)) return key; const job = { key, look: { ...look }, kit }; soon ? queue.unshift(job) : queue.push(job); void run(); return key; }
/** Draw these before they are needed, e.g. while the loading card is up. */
export const warmHeads = (list: { look: Appearance; kit: Kit | null }[]) => list.forEach(l => ask(l.look, l.kit));
/** A canvas that fills itself in as soon as its head shot exists. `dim`: a flat silhouette for somebody not signed yet. */
export function head3d(look: Appearance, kit: Kit | null, dim = false): HTMLCanvasElement {
  const e = h('canvas.mug', { width: SIZE, height: SIZE, 'aria-hidden': 'true' }) as HTMLCanvasElement; if (dim) e.dataset.dim = '1';
  const key = ask(look, kit, true), got = done.get(key); if (got) paint(e, got); else { const w = waiting.get(key) ?? new Set(); w.add(e); waiting.set(key, w); } return e;
}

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
        const v = createCharacter(j.look, j.kit, { quality: 'medium' }); scene.add(v.root); v.setLod(0); for (let i = 0; i < 12; i++) v.play('idle', 1 / 30, i / 30); v.root.rotation.y = -.32; v.root.updateMatrixWorld(true); v.anchor('head', at);
        const y = at.y + .075; cam.position.set(at.x, y + .05, at.z + 1.95); cam.lookAt(at.x, y, at.z); gl.render(scene, cam);
        const out = document.createElement('canvas'); out.width = out.height = SIZE; out.getContext('2d')!.drawImage(cv, 0, 0); v.dispose();
        if (done.size >= KEEP) done.delete(done.keys().next().value!); done.set(j.key, out); waiting.get(j.key)?.forEach(e => paint(e, out));
      } catch (e) { console.warn('head shot', e); } waiting.delete(j.key); await new Promise(r => setTimeout(r)); // a frame between heads keeps the menu moving
    }
  } catch { queue.length = 0; waiting.clear(); /* no second context to be had: tiles keep their plain colour */ }
  finally { off(); gl?.dispose(); gl?.forceContextLoss(); running = false; if (queue.length) void run(); }
}
