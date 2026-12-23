// Arms that have somewhere to be: hands to hips, balls, floors and team-mates by two-bone IK, and never through their owner.
import * as THREE from 'three';
import { B } from './rig.ts';
import { PK, clamp, type Pose } from './pose.ts';

const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3();
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), S = V(), E = V(), W = V(), T = V(), chestP = V(), chestQ = Q(), qA = Q(), qB = Q(), qC = Q(), q1 = Q();
/** Half width and half depth of the trunk, at the hips and at the chest. */
export type Trunk = [number, number, number, number];
export interface Limbs { bones: THREE.Bone[]; qHip: THREE.Quaternion; hipP: THREE.Vector3; kneeD: THREE.Vector3[]; thigh: number }

/** Runs after the authored arm angles are on the bones; those still decide which side the elbow bends to. */
export function reach(p: Pose, s: 'L' | 'R', { bones: b, qHip, hipP, kneeD, thigh }: Limbs, trunk: Trunk | null) {
  const o = s === 'L' ? PK.hXL : PK.hXR, m = s === 'L' ? 1 : -1, w = clamp(p[o + 3]); if (!trunk && w < 0.001) return;
  const sp = b[B.spine], ch = b[B.chest], cl = b[B['clav' + s]], u = b[B['uarm' + s]], f = b[B['farm' + s]], h = b[B['hand' + s]];
  S.copy(sp.position).applyQuaternion(qHip).add(hipP); qA.copy(qHip).multiply(sp.quaternion); S.add(v1.copy(ch.position).applyQuaternion(qA)); qA.multiply(ch.quaternion); chestP.copy(S); chestQ.copy(qA);
  S.add(v1.copy(cl.position).applyQuaternion(qA)); qA.multiply(cl.quaternion); S.add(v1.copy(u.position).applyQuaternion(qA)); qB.copy(qA).multiply(u.quaternion); E.copy(f.position).applyQuaternion(qB).add(S); qC.copy(qB).multiply(f.quaternion); W.copy(h.position).applyQuaternion(qC).add(E);
  T.copy(W); if (w > 0.001) T.lerp(v1.set(p[o], p[o + 1], p[o + 2]), w); let push = false;
  // Palm centre, tested against hips, chest and both thighs; eased straight out of whichever it is in.
  if (trunk) {
    v2.copy(h.position).normalize().applyQuaternion(qC).multiplyScalar(0.05).add(T);
    for (const c of [0, 1]) {
      const q = c ? chestQ : qHip, at = c ? chestP : hipP, ax = trunk[c * 2] + 0.034, az = trunk[c * 2 + 1] + 0.034, lo = c ? -0.1 : -0.12, hi = c ? 0.2 : 0.17;
      v3.copy(v2).sub(at).applyQuaternion(q1.copy(q).invert()); const fade = Math.min(clamp((v3.y - lo) / 0.05), clamp((hi - v3.y) / 0.05)), r = Math.hypot(v3.x / ax, v3.z / az); if (fade <= 0 || r >= 1) continue;
      const k = (1 / Math.max(r, 0.3) - 1) * fade; v1.set(v3.x * k + m * 0.02 * (1 - r), 0, v3.z * k).applyQuaternion(q); T.add(v1); v2.add(v1); push = true;
    }
    for (const i of [0, 1]) {
      const t = b[B[i ? 'thighR' : 'thighL']]; v3.copy(t.position).applyQuaternion(qHip).add(hipP); v4.copy(kneeD[i]).applyQuaternion(q1.copy(qHip).multiply(t.quaternion)).multiplyScalar(thigh); const k = clamp(v5.copy(v2).sub(v3).dot(v4) / v4.lengthSq());
      v5.copy(v2).sub(v3).addScaledVector(v4, -k); const d = v5.length(), r = trunk[0] * 0.64; if (d < r && d > 1e-4) { v1.copy(v5).multiplyScalar(r / d - 1); T.add(v1); v2.add(v1); push = true; }
    }
  }
  if (!push && w < 0.001) return;
  // Two bones, one triangle.
  const a = f.position.length(), c = h.position.length(); v1.copy(T).sub(S); const d = clamp(v1.length(), Math.sqrt(a * a + c * c - 1.62 * a * c) /* a forearm folds to about 145 degrees and no further */, (a + c) * 0.995); v1.normalize(); v2.copy(E).sub(S); v2.addScaledVector(v1, -v2.dot(v1)); if (v2.lengthSq() < 1e-5) v2.set(m * 0.3, -0.2, -1); v2.addScaledVector(v1, -v2.dot(v1)).normalize();
  const ca = clamp((a * a + d * d - c * c) / (2 * a * d), -1, 1); v3.copy(v1).multiplyScalar(ca * a).addScaledVector(v2, Math.sqrt(1 - ca * ca) * a).add(S); T.copy(S).addScaledVector(v1, d);
  qB.premultiply(q1.setFromUnitVectors(v4.copy(E).sub(S).normalize(), v5.copy(v3).sub(S).normalize())); u.quaternion.copy(qA).invert().multiply(qB);
  qC.copy(qB).multiply(f.quaternion); v4.copy(h.position).applyQuaternion(qC).normalize(); qC.premultiply(q1.setFromUnitVectors(v4, v5.copy(T).sub(v3).normalize())); f.quaternion.copy(qB).invert().multiply(qC);
}
