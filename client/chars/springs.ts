// Cheap follow-through: hair, hoodie strings, pendants, coat tails and shirt hems each hang from one point mass.
import * as THREE from 'three';
import { B } from './rig.ts';
import type { Skeleton } from './solve.ts';

interface Def { bone: string; tip: [number, number, number]; k: number; damp: number; g: number; max: number; part: RegExp }
const HAIR = /^hair-(locs|boxbraids|longbraids|mullet|ponytail|pigtails|bob|long|waves|undercut)$/;
const DEFS: Def[] = [
  { bone: 'hairB1', tip: [0, -0.14, -0.02], k: 190, damp: 11, g: 5, max: 0.6, part: HAIR }, { bone: 'hairB2', tip: [0, -0.14, -0.01], k: 110, damp: 9, g: 6, max: 0.6, part: HAIR }, { bone: 'hairB3', tip: [0, -0.12, 0], k: 90, damp: 8, g: 6, max: 0.6, part: HAIR },
  { bone: 'hairL', tip: [0.02, -0.17, 0], k: 130, damp: 9, g: 5, max: 0.5, part: HAIR }, { bone: 'hairR', tip: [-0.02, -0.17, 0], k: 130, damp: 9, g: 5, max: 0.5, part: HAIR },
  { bone: 'hairT', tip: [0, 0.12, 0], k: 420, damp: 13, g: 0, max: 0.28, part: /^hair-(mohawk|topknot|hightop)|^hat-pompom/ },
  { bone: 'strL', tip: [0, -0.14, 0.01], k: 45, damp: 5, g: 9, max: 0.9, part: /hoodie$|^neck-scarf/ }, { bone: 'strR', tip: [0, -0.14, 0.01], k: 45, damp: 5.4, g: 9, max: 0.9, part: /hoodie$/ },
  { bone: 'pend', tip: [0, -0.06, 0.03], k: 60, damp: 5, g: 9, max: 0.7, part: /^neck-(chain|cord|whistle)/ },
  { bone: 'tailL', tip: [0, -0.4, -0.02], k: 40, damp: 5, g: 9, max: 0.9, part: /^dave$/ }, { bone: 'tailR', tip: [0, -0.4, -0.02], k: 40, damp: 5.5, g: 9, max: 0.9, part: /^dave$/ },
  { bone: 'hem', tip: [0, -0.16, 0], k: 260, damp: 13, g: 3, max: 0.2, part: /^top-/ },
];
interface Node { i: number; d: Def; rest: THREE.Vector3; len: number; tip: THREE.Vector3; vel: THREE.Vector3; live: boolean }
const at = new THREE.Vector3(), goal = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3(), id = new THREE.Quaternion();

export class Springs {
  private nodes: Node[] = []; private asleep = true;
  constructor(private rig: Skeleton) {}
  fit(parts: string[]) { this.nodes = DEFS.filter(d => parts.some(p => d.part.test(p))).map(d => { const rest = new THREE.Vector3(...d.tip); return { i: B[d.bone], d, len: rest.length(), rest: rest.normalize(), tip: new THREE.Vector3(), vel: new THREE.Vector3(), live: false }; }); }
  /** Follow the parent rigidly (cheap mode, or after a teleport). */
  rest() { if (this.asleep) return; for (const n of this.nodes) { this.rig.bones[n.i].quaternion.copy(id); n.live = false; } this.asleep = true; }
  jump() { for (const n of this.nodes) n.live = false; }
  /** World matrices of the rig must be current. */
  step(dt: number) {
    if (dt <= 0) return; this.asleep = false; const steps = dt > 0.02 ? 2 : 1, h = Math.min(dt, 0.05) / steps;
    for (const n of this.nodes) {
      const b = this.rig.bones[n.i], par = b.parent!; b.updateWorldMatrix(false, false); par.matrixWorld.decompose(pos, q, s); at.setFromMatrixPosition(b.matrixWorld); const L = n.len * s.y;
      goal.copy(n.rest).applyQuaternion(q).multiplyScalar(L).add(at); if (!n.live || n.tip.distanceToSquared(goal) > 1) { n.tip.copy(goal); n.vel.set(0, 0, 0); n.live = true; }
      for (let k = 0; k < steps; k++) {
        n.vel.x += (goal.x - n.tip.x) * n.d.k * h; n.vel.y += ((goal.y - n.tip.y) * n.d.k - n.d.g * 0.35) * h; n.vel.z += (goal.z - n.tip.z) * n.d.k * h; n.vel.multiplyScalar(Math.exp(-n.d.damp * h)); n.tip.addScaledVector(n.vel, h);
        dir.copy(n.tip).sub(at).normalize(); n.tip.copy(at).addScaledVector(dir, L);
      }
      dir.applyQuaternion(qi.copy(q).invert()); const a = n.rest.angleTo(dir); b.quaternion.setFromUnitVectors(n.rest, dir); if (a > n.d.max) b.quaternion.slerp(id, 1 - n.d.max / a);
      b.updateMatrix(); b.matrixWorld.multiplyMatrices(par.matrixWorld, b.matrix);
    }
  }
}
