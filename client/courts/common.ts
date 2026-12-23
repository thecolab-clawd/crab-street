// What a court builder returns, and the plumbing that turns it into a CourtView.
import * as THREE from 'three';
import type { CourtView, MatchState, SimEvent } from '../../shared/types.ts';
import { PITCH } from '../../shared/constants.ts';
import { DRIFT, U, addHit, smooth } from '../render/util.ts';
import { createBlobs } from '../render/floor.ts';
import type { CourtHints, Stage } from '../render/stage.ts';

/** yaw 0 looks along +z, PI/2 along +x (three's rotation.y), so the far stand is yaw 0. */
export interface Spot { x: number; y: number; z: number; yaw: number; sit?: boolean }
export interface Built {
  root: THREE.Group; look: CourtView['look']; hints: CourtHints; spots: Spot[];
  /** Key frames for the fly-through: position, target, field of view. */ path: [[number, number, number], [number, number, number], number][];
  tick?(dt: number, t: number, ex: number): void; event?(e: SimEvent): void; wet?: number; flicker?(t: number, fx: Float32Array, ex: number): void; dispose(): void;
}
/** Key light helper: tight shadow box is fitted by the stage. */
export function keyLight(dir: THREE.Vector3, color: string, power: number) {
  const L = new THREE.DirectionalLight(color, power); L.position.copy(dir).normalize().multiplyScalar(40); L.castShadow = true; const g = new THREE.Group(); g.add(L, L.target); return g;
}
export function lamp(rank: number, color: string, power: number, p: [number, number, number], range: number) { const L = new THREE.PointLight(color, power, range, 1.6); L.position.set(...p); L.userData.light = rank; return L; }

export function toView(b: Built, stage: Stage): CourtView {
  const blobs = createBlobs(stage.preset.blob); b.root.add(blobs.mesh); b.root.userData.hints = b.hints;
  const off = stage.onQuality(() => { (blobs.mesh.material as THREE.ShaderMaterial).uniforms.k.value = stage.preset.blob; });
  const curve = (k: 0 | 1) => new THREE.CatmullRomCurve3(b.path.map(p => new THREE.Vector3(...p[k])), false, 'centripetal'), eye = curve(0), aim = curve(1), v = new THREE.Vector3(); let goalT = 9, ex = 0;
  return {
    root: b.root, look: b.look,
    update(dt, time, excitement, s: MatchState | null) {
      U.uTime.value = time % 3600; U.uWet.value = b.wet ?? 0; goalT += dt; ex += (Math.max(excitement, goalT < 3 ? 1 : 0) - ex) * Math.min(1, dt * 3);
      const fx = U.uFx.value; fx.fill(1); const n = Math.sin(time * 31.7) * Math.sin(time * 13.1) * Math.sin(time * 5.3);
      fx[1] = n > .32 ? .35 : 1; fx[2] = .86 + .14 * Math.sin(time * 6.2); fx[3] = Math.sin(time * 1.7 + 1) * Math.sin(time * 23) > .55 ? .15 : 1; fx[7] = goalT < 3 ? 1 + 1.4 * (Math.sin(goalT * 24) > 0 ? 1 : 0) * (1 - goalT / 3) : .85 + .3 * ex; b.flicker?.(time, fx, ex);
      blobs.begin(); if (s) { for (const [i, p] of s.players.entries()) blobs.add(p.x + (DRIFT[i * 2] || 0), p.y, p.z + (DRIFT[i * 2 + 1] || 0), .48); blobs.add(s.ball.x, s.ball.y - .13, s.ball.z, .2); U.uBall.value.set(s.ball.x, s.ball.y, s.ball.z, 1); } else U.uBall.value.y = -9; blobs.end();
      b.tick?.(dt, time, ex);
    },
    onEvent(e) {
      if (e.k === 'wall') addHit(e.x, e.y, e.z, .35 + e.v); else if (e.k === 'cage') addHit(e.x, e.y, e.z, .5 + e.v); else if (e.k === 'post') addHit(e.x, e.y, e.z, .3 + e.v * .4); else if (e.k === 'net') addHit(e.x, e.y, e.z, .6 + e.v);
      else if (e.k === 'goal') { goalT = 0; addHit(Math.sign(e.x || 1) * (PITCH.halfL + PITCH.goalD), Math.max(.4, e.y), e.z, 1.3); }
      b.event?.(e);
    },
    flyby(t, cam) { t = Math.min(1, Math.max(0, t)); eye.getPoint(t, cam.position); aim.getPoint(t, v); cam.up.set(0, 1, 0); cam.lookAt(v); const f = t * (b.path.length - 1), i = Math.min(b.path.length - 2, f | 0), fov = b.path[i][2] + (b.path[i + 1][2] - b.path[i][2]) * smooth(0, 1, f - i); if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } },
    dispose() { off(); b.dispose(); b.root.traverse(o => { const m = (o as THREE.Mesh).material, L = o as THREE.DirectionalLight; if (m) (Array.isArray(m) ? m : [m]).forEach(q => q.dispose()); if (L.isDirectionalLight) L.dispose(); }); blobs.mesh.geometry.dispose(); (blobs.mesh.material as THREE.Material).dispose(); },
  };
}
