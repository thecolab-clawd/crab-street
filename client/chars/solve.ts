// Pose vector -> bones. FK for the upper body, two-bone IK for the legs, plus gaze, lids and face.
import * as THREE from 'three';
import { B, BONES, NB, EYE } from './rig.ts';
import { PK, clamp, type Pose } from './pose.ts';
import type { Warp } from './warp.ts';

const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const q1 = Q(), q2 = Q(), q3 = Q(), qRoot = Q(), qHip = Q(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), hipP = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const euler = (q: THREE.Quaternion, rx: number, ry: number, rz: number) => q.setFromAxisAngle(Y, ry).multiply(q3.setFromAxisAngle(X, rx)).multiply(q3.setFromAxisAngle(Z, rz));
const HALF = Math.SQRT1_2, down = { L: Q().setFromAxisAngle(Z, -Math.PI / 4), R: Q().setFromAxisAngle(Z, Math.PI / 4) }, up = { L: down.L.clone().invert(), R: down.R.clone().invert() };
void HALF;
const basis = (out: THREE.Matrix4, dir: THREE.Vector3, pole: THREE.Vector3) => { v4.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(); v5.crossVectors(dir, v4); return out.makeBasis(dir, v4, v5); };

export class Skeleton {
  readonly bones: THREE.Bone[] = []; readonly skeleton: THREE.Skeleton; readonly root: THREE.Bone;
  private leg!: { hip: THREE.Vector3; kneeD: THREE.Vector3; a: number; b: number; shinD: THREE.Vector3; ankle: THREE.Vector3; heel: number }[];
  private hips = V(); joints!: Float32Array;
  /** Model-space results of the last solve, for effects and contact tests. */
  readonly footPos = [V(), V()];
  constructor() {
    for (const d of BONES) { const b = new THREE.Bone(); b.name = d.name; this.bones.push(b); if (d.parent >= 0) this.bones[d.parent].add(b); }
    this.root = this.bones[0]; this.skeleton = new THREE.Skeleton(this.bones, BONES.map(() => new THREE.Matrix4()));
  }
  fit(w: Warp, inverses: THREE.Matrix4[]) {
    const j = this.joints = w.joints, at = (n: string) => new THREE.Vector3(j[B[n] * 3], j[B[n] * 3 + 1], j[B[n] * 3 + 2]);
    for (let i = 0; i < NB; i++) { const p = BONES[i].parent; this.bones[i].position.set(j[i * 3], j[i * 3 + 1], j[i * 3 + 2]); if (p >= 0) this.bones[i].position.sub(v1.set(j[p * 3], j[p * 3 + 1], j[p * 3 + 2])); this.skeleton.boneInverses[i] = inverses[i]; }
    this.hips.copy(at('hips'));
    this.leg = ['L', 'R'].map(s => { const h = at('thigh' + s), k = at('shin' + s), f = at('foot' + s), t = at('toe' + s), kd = k.clone().sub(h), sd = f.clone().sub(k); return { hip: h.sub(this.hips), a: kd.length(), b: sd.length(), kneeD: kd.normalize(), shinD: sd.normalize(), ankle: f.sub(t), heel: 0.165 }; });
  }
  /** Where the ground is in model space; below zero while the sim has us off it. */
  ground = 0;
  private lowest() {
    let lift = 0; for (const [i, r, k] of SOLID) { let n: THREE.Object3D = this.bones[i]; v1.copy(n.position); while ((n = n.parent!) && (n as THREE.Bone).isBone) v1.applyQuaternion(n.quaternion).add(n.position); lift = Math.max(lift, (this.ground + r - v1.y) * k); } return lift;
  }
  get hipHeight() { return this.hips.y; }

  solve(p: Pose, look: THREE.Vector3 | null, blink: number, lidRest: number, lidLow: number) {
    const b = this.bones, g = (k: number) => p[k];
    euler(qRoot, g(PK.rootRX), g(PK.rootRY), g(PK.rootRZ));
    euler(qHip, g(PK.hipRX), g(PK.hipRY), g(PK.hipRZ)); q1.copy(qRoot).multiply(qHip); b[B.hips].quaternion.copy(q1); qHip.copy(q1);
    // Pelvis: animated offset, then lowered until every planted foot can actually reach.
    hipP.set(g(PK.hipX), g(PK.hipY), g(PK.hipZ)).applyQuaternion(qRoot).add(this.hips); hipP.x += g(PK.rootX); hipP.y += g(PK.rootY); hipP.z += g(PK.rootZ);
    const tgt = [v2, v3], sp = g(PK.legSpace);
    for (let s = 0; s < 2; s++) {
      const o = s ? PK.ftXR : PK.ftXL, L = this.leg[s], sg = s ? -1 : 1, t = tgt[s], pitch = p[o + 3];
      euler(q1, pitch, p[o + 4] * sg, p[o + 5] * sg); t.set(p[o], p[o + 1] + 0.034, p[o + 2]); if (pitch < 0) t.y += Math.sin(-pitch) * L.heel * (1 - sp);
      t.add(v1.copy(L.ankle).applyQuaternion(q1));
      if (sp > 0) { v1.copy(t).sub(this.hips).applyQuaternion(qRoot).add(hipP); t.lerp(v1, sp); }
      const plant = p[o + 7] * (1 - sp); if (plant > 0.01) { v1.copy(L.hip).applyQuaternion(qHip).add(hipP); const r = (L.a + L.b) * 0.992, dx = t.x - v1.x, dz = t.z - v1.z, h2 = r * r - dx * dx - dz * dz, most = t.y + Math.sqrt(Math.max(0.12, h2)); if (v1.y > most) hipP.y += (most - v1.y) * plant; }
    }
    b[B.hips].position.copy(hipP);
    for (let s = 0; s < 2; s++) this.solveLeg(p, s, tgt[s], sp);

    euler(q1, g(PK.spRX), g(PK.spRY), g(PK.spRZ)); b[B.spine].quaternion.copy(q1);
    euler(q1, g(PK.chRX), g(PK.chRY), g(PK.chRZ)); b[B.chest].quaternion.copy(q1);
    this.arm(p, 'L'); this.arm(p, 'R'); this.head(p, look, blink, lidRest, lidLow);
    // Down on the floor or upside down, authored heights cannot suit every build: rest the lowest solid part on the ground.
    if (sp > 0.05 || g(PK.rootY) < -0.25) { const up = this.lowest(); if (up > 0) { b[B.hips].position.y += up; this.footPos[0].y += up; this.footPos[1].y += up; } }
  }
  private solveLeg(p: Pose, s: number, t: THREE.Vector3, sp: number) {
    const L = this.leg[s], n = s ? 'R' : 'L', b = this.bones, o = s ? PK.ftXR : PK.ftXL, sg = s ? -1 : 1;
    const hip = v1.copy(L.hip).applyQuaternion(qHip).add(hipP), to = t.clone().sub(hip), full = L.a + L.b; let d = to.length();
    // Soften the approach to a straight leg so the knee never pops.
    const lim = full * 0.965; if (d > lim) d = lim + (full * 0.998 - lim) * (1 - Math.exp(-(d - lim) / (full * 0.033)));
    d = Math.max(d, full * 0.27); const dir = to.normalize();
    // Knee points between where the pelvis and the foot point, plus an authored splay.
    const yaw = p[o + 4] * sg * 0.55 + p[o + 6] * sg, pole = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); q1.copy(qRoot).slerp(q2.identity(), (1 - sp) * 0.5);
    pole.applyQuaternion(qHip).lerp(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(q1), 0.4); pole.addScaledVector(v4.set(0, 1, 0).applyQuaternion(qHip), 0.25);
    const ca = clamp((L.a * L.a + d * d - L.b * L.b) / (2 * L.a * d), -1, 1), sa = Math.sqrt(1 - ca * ca), side = pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const kd = new THREE.Vector3().copy(dir).multiplyScalar(ca).addScaledVector(side, sa), knee = new THREE.Vector3().copy(hip).addScaledVector(kd, L.a), ank = new THREE.Vector3().copy(hip).addScaledVector(dir, d), sd = ank.clone().sub(knee).normalize();
    // Use the bend normal rather than the pole for both bones: keeps thigh and shin coplanar.
    const nrm = v2_.crossVectors(kd, sd); if (nrm.lengthSq() < 1e-5) nrm.crossVectors(kd, side); nrm.normalize(); if (nrm.dot(v4.crossVectors(kd, side)) > 0) nrm.negate(); 
    const fwdT = new THREE.Vector3().crossVectors(kd, nrm), fwdS = new THREE.Vector3().crossVectors(sd, nrm); if (fwdT.dot(side) < 0) { fwdT.negate(); } if (fwdS.dot(side) < 0) { fwdS.negate(); }
    q1.setFromRotationMatrix(basis(m1, kd, fwdT).multiply(basis(m2, L.kneeD, Z).transpose()));
    q2.setFromRotationMatrix(basis(m1, sd, fwdS).multiply(basis(m2, L.shinD, Z).transpose()));
    b[B['thigh' + n]].quaternion.copy(qHip).invert().multiply(q1); b[B['shin' + n]].quaternion.copy(q1).invert().multiply(q2);
    const pitch = p[o + 3]; euler(q1, pitch, p[o + 4] * sg, p[o + 5] * sg); if (sp > 0) { const q = qRoot.clone().multiply(q1); q1.slerp(q, sp); }
    b[B['foot' + n]].quaternion.copy(q2).invert().multiply(q1);
    const near = clamp(1 - p[o + 1] / 0.09) * (1 - sp); b[B['toe' + n]].quaternion.setFromAxisAngle(X, pitch > 0 ? -pitch * near * 0.95 : 0.12 * (1 - near));
    this.footPos[s].copy(ank).add(v4.copy(L.ankle).negate().applyQuaternion(q1));
  }
  private arm(p: Pose, s: 'L' | 'R') {
    const o = s === 'L' ? PK.armFL : PK.armFR, m = s === 'L' ? 1 : -1, b = this.bones, F = p[o], A = p[o + 1], T = p[o + 2], E = p[o + 3], W = p[o + 4], H = p[o + 5], C = p[o + 6], grip = p[o + 7], point = p[o + 8];
    // The collarbone takes a share of any raise, as a real one does.
    const lift = C + 0.3 * Math.max(0, Math.sin(A) * 0.8) + 0.22 * Math.max(0, F - 1), fwd = 0.16 * clamp(F, -1, 1.6);
    q2.setFromAxisAngle(Z, m * lift).multiply(q3.setFromAxisAngle(Y, -m * fwd)); b[B['clav' + s]].quaternion.copy(q2);
    q1.copy(q2).invert().multiply(q3.setFromAxisAngle(X, -F)).multiply(q2.setFromAxisAngle(Z, m * A)).multiply(q3.setFromAxisAngle(Y, m * T)).multiply(down[s]); b[B['uarm' + s]].quaternion.copy(q1);
    b[B['farm' + s]].quaternion.copy(up[s]).multiply(q3.setFromAxisAngle(X, -Math.max(0.05, E))).multiply(q2.setFromAxisAngle(Y, m * W * 0.5)).multiply(down[s]);
    b[B['hand' + s]].quaternion.copy(up[s]).multiply(q3.setFromAxisAngle(Y, m * W * 0.5)).multiply(q2.setFromAxisAngle(Z, -m * H)).multiply(down[s]);
    // Fingers curl towards the palm: about the forward axis once the hand hangs down.
    const c1 = grip * 1.35, c2 = grip * 1.75, i1 = c1 * (1 - point), i2 = c2 * (1 - point); const curl = (n: string, a: number) => b[B[n + s]].quaternion.setFromAxisAngle(Z, -m * a);
    curl('fin1', c1); curl('fin2', c2); curl('idx1', i1); curl('idx2', i2); b[B['thumb' + s]].quaternion.setFromAxisAngle(Z, -m * grip * 0.75).multiply(q3.setFromAxisAngle(X, grip * 0.55));
  }
  private gx = 0; private gy = 0; headYaw = 0; headPitch = 0;
  private head(p: Pose, look: THREE.Vector3 | null, blink: number, lidRest: number, lidLow: number) {
    const b = this.bones; let yaw = 0, pit = 0; const w = p[PK.look];
    if (look && w > 0.001) {
      // Direction to the target in chest space.
      q1.copy(qHip).multiply(b[B.spine].quaternion).multiply(b[B.chest].quaternion).invert(); v1.copy(look); v1.x -= hipP.x; v1.y -= hipP.y + 0.68; v1.z -= hipP.z; v1.applyQuaternion(q1);
      yaw = Math.atan2(v1.x, v1.z); pit = -Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); if (Math.abs(yaw) > 2.3) yaw *= 0.25; yaw *= w; pit *= w;
    }
    const hy = clamp(yaw * 0.72, -1.15, 1.15), hp = clamp(pit * 0.62, -0.7, 0.62); this.headYaw = hy; this.headPitch = hp;
    const rx = p[PK.hdRX] + hp, ry = p[PK.hdRY] + hy, rz = p[PK.hdRZ] - hy * 0.06;
    euler(q1, rx * 0.42, ry * 0.45, rz * 0.45); b[B.neck].quaternion.copy(q1); euler(q1, rx * 0.58, ry * 0.55, rz * 0.55); b[B.head].quaternion.copy(q1);
    this.gx = clamp(yaw - hy + p[PK.gazeX], -0.5, 0.5); this.gy = clamp(pit - hp + p[PK.gazeY], -0.3, 0.32);
    const jaw = p[PK.jaw], smile = p[PK.smile], bu = p[PK.browUp], ba = p[PK.browAng], sq = p[PK.squint], pout = p[PK.pout];
    b[B.jaw].quaternion.setFromAxisAngle(X, JAW_SHUT + jaw * 0.36); const J = this.joints;
    const off = (n: string, x: number, y: number, z: number) => { const i = B[n], h = B.head; b[i].position.set(J[i * 3] - J[h * 3] + x, J[i * 3 + 1] - J[h * 3 + 1] + y, J[i * 3 + 2] - J[h * 3 + 2] + z); };
    off('lipU', 0, 0.0022 * smile - 0.002 + 0.003 * jaw, pout * 0.004); off('lipD', 0, 0.0084 - 0.037 * jaw - 0.0006 * smile, 0.0005 + pout * 0.003 - jaw * 0.006); // the lower lip also rides the jaw
    for (const s of ['L', 'R'] as const) {
      const m = s === 'L' ? 1 : -1, sm = smile; off('mouth' + s, m * (sm > 0 ? 0.0095 * sm : 0.002 * sm) - m * pout * 0.007, (sm > 0 ? 0.0095 : 0.0085) * sm - jaw * 0.009 + 0.001, -0.0045 * Math.abs(sm) + pout * 0.002);
      off('brow' + s, -m * 0.003 * Math.max(0, ba), 0.0085 * bu - 0.0045 * Math.max(0, ba), 0.001); b[B['brow' + s]].quaternion.setFromAxisAngle(Z, m * ba * 0.34);
      b[B['eye' + s]].quaternion.setFromAxisAngle(Y, this.gx - m * 0.045).multiply(q3.setFromAxisAngle(X, this.gy));
      const open = lidRest + this.gy * 0.62 + sq * 0.2 - Math.max(0, bu) * 0.1, c = clamp(blink); b[B['lidU' + s]].quaternion.setFromAxisAngle(X, open + (0.74 - open) * c); b[B['lidD' + s]].quaternion.setFromAxisAngle(X, -lidLow + this.gy * 0.3 - sq * 0.24 - Math.max(0, smile) * 0.14 - 0.08 * c);
    }
  }
}
/** Rotation that brings the sculpted open mouth together. */
const SOLID: [number, number, number][] = [[B.hips, 0.125, 1], [B.chest, 0.13, 1], [B.head, 0.1, 1], [B.shinL, 0.066, 1], [B.shinR, 0.066, 1], [B.footL, 0.05, 1], [B.footR, 0.05, 1], [B.handL, 0.03, 0.4], [B.handR, 0.03, 0.4]];
export const JAW_SHUT = -0.074;
const v2_ = V(); void EYE;
