// One footballer: reads the sim, decides what to perform, and keeps every change of mind smooth.
import * as THREE from 'three';
import type { Appearance, BallState, CharacterView, Kit, PlayerState, Quality } from '../../shared/types.ts';
import { build, prop, release, type Built } from './assemble.ts';
import { characterMaterial, Look } from './material.ts';
import { PK, ss, type Pose } from './pose.ts';
import { Skeleton } from './solve.ts';
import { B } from './rig.ts';
import { partsFor } from './wear.ts';
import { Actor } from './actor.ts';
import { poseBall } from './props.ts';
import { poseCrab, poseFace } from './face.ts';
import { face, type Face } from './motion.ts';
import { Pull } from './folds.ts';
import { Springs } from './springs.ts';
import { sip } from './acts.ts';

const ANCHOR = { head: 'head', footL: 'footL', footR: 'footR', handL: 'handL', handR: 'handR', chest: 'chest' } as const;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 9973) / 9973; };
const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), w = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export class Character implements CharacterView {
  readonly root = new THREE.Group(); readonly rig = new Skeleton(); readonly surface = new Look(); private actor = new Actor(this.rig);
  private mesh: THREE.SkinnedMesh; private built!: Built; private mat: THREE.MeshStandardMaterial; look!: Appearance; private lod: 0 | 1 | 2 = 0; private springs = new Springs(this.rig); private pull = new Pull(); private cup: THREE.Mesh[] | null = null; private ball: THREE.Mesh | null = null; private lastX = 0; private lastZ = 0;
  constructor(look: Appearance, kit: Kit | null, readonly quality: Quality, public celebration = 'fistpump') {
    this.mat = characterMaterial(this.surface, quality); { const u = this.surface.u; u.uPullA.value = this.pull.arm; u.uPullL.value = this.pull.leg; u.uPullB.value = this.pull.body; } this.mesh = new THREE.SkinnedMesh(undefined, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'character';
    this.root.add(this.mesh); this.mesh.add(this.rig.root); this.setLook(look, kit); this.solve(null, 0);
  }
  get pose(): Pose { return this.actor.pose; } get feet() { return this.actor.feet; }
  private solve(target: THREE.Vector3 | null, blink: number) { const l = this.look; this.rig.solve(this.pose, target); if (l.species === 'crab') poseCrab(this.rig, this.pose, blink); else poseFace(this.rig, this.pose, l.mood ?? 'easy', blink, this.actor.seed > 0.5 ? 1 : -1, this.surface.u.uFx.value, this.surface.u.uLid.value); }
  /** Freeze an expression and a blink amount on the current pose (contact sheets). */
  hold(f: Face | null, blink: number) { if (f) face(this.pose, f); this.solve(null, blink); }
  setLook(look: Appearance, kit: Kit | null) {
    this.look = look; this.surface.apply(look, kit); const old = this.built; this.built = build(look); if (old) release(old);
    if (old !== this.built) { this.rig.fit(this.built.joints, this.built.inverses); this.surface.wear(this.built.person); this.setLod(this.lod); this.mesh.bind(this.rig.skeleton, new THREE.Matrix4()); this.springs.fit(partsFor(look)); }
    this.actor.fit(look, kit, this.built, hash(look.hair + look.skin + look.top + look.number + look.body + look.head)); this.mesh.scale.setScalar(look.height);
  }
  setLod(level: 0 | 1 | 2) { this.lod = level; this.surface.u.uFar.value = level; this.mesh.geometry = this.built.lods[level]; }
  get info() { return { tris: this.built.tris, verts: this.built.verts }; }

  update(p: PlayerState, b: BallState, dt: number, time: number) {
    this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = this.actor.heading(p, dt); if (Math.hypot(p.x - this.lastX, p.z - this.lastZ) > 0.7 + 14 * dt) this.springs.jump(); this.lastX = p.x; this.lastZ = p.z;
    if (this.actor.sim(p, b, dt, time, this.root.rotation.y, this.celebration)) { this.stand(); this.draw(dt, time); } // false: paused, or a second draw of the same instant
  }
  play(name: string, dt: number, time: number) { this.actor.show(name, dt, time, { x: this.root.position.x, z: this.root.position.z, yaw: this.root.rotation.y }); this.stand(); this.draw(dt, time); }
  /** Friends close the last stride to the scorer on their own; the game does not need to know. */
  private stand() { const o = this.actor.shift; this.mesh.position.set(o.x, 0, o.y); this.mesh.rotation.y = o.z; }
  drift(out: Float32Array, at: number) { const o = this.mesh.position, c = Math.cos(this.root.rotation.y), s = Math.sin(this.root.rotation.y); out[at] = o.x * c + o.z * s; out[at + 1] = o.z * c - o.x * s; }
  private draw(dt: number, time: number) {
    const m = this.actor.m; if (m.crab) this.crab(this.pose, time); this.solve(m.look, this.actor.blink); if (!m.crab) this.pull.read(this.rig.bones, this.built.joints, dt); const rich = this.quality !== 'low' && this.lod < 2;
    if (rich) { this.root.updateWorldMatrix(true, false); this.mesh.updateMatrix(); this.mesh.matrixWorld.multiplyMatrices(this.root.matrixWorld, this.mesh.matrix); this.rig.root.updateMatrixWorld(true); if (!m.crab) this.springs.step(dt); } else if (!m.crab) this.springs.rest();
    this.tea(m.tea); this.poser(time);
  }
  /** The ball he poses with, if he is posing with one. */
  private poser(time: number) {
    const o = this.actor.m.prop; if (!o) { if (this.ball) this.ball.visible = false; return; } if (!this.ball) { this.ball = new THREE.Mesh(poseBall(), this.mat); this.ball.castShadow = true; this.ball.matrixAutoUpdate = false; this.mesh.add(this.ball); }
    const R = 0.13 / this.look.height; this.ball.visible = true; v.set(o.x, o.y, o.z); if (o.tip) { this.mesh.updateWorldMatrix(true, true); const b = this.rig.bones[B['idx2' + o.tip]]; v.copy(b.position).multiplyScalar(0.75).applyMatrix4(b.matrixWorld).applyMatrix4(m4.copy(this.mesh.matrixWorld).invert()); v.y += R + 0.006; }
    qa.setFromAxisAngle(X, o.roll ?? 0.5); if (o.spin) qa.premultiply(qb.setFromAxisAngle(Y, time * o.spin)); this.ball.matrix.compose(v, qa, w.setScalar(R)); this.ball.matrixWorldNeedsUpdate = true;
  }
  /** Shell-shaped people hold their arms out, and the spare legs paddle along. */
  private crab(p: Pose, time: number) {
    for (const o of [PK.armFL, PK.armFR]) { p[o + 1] = Math.max(p[o + 1], 0.1) + 0.42; p[o + 3] = Math.min(p[o + 3] * 0.85 + 0.25, 1.7); p[o + 2] += 0.35; p[o + 7] = 0; } p[PK.spRY] *= 0.4; p[PK.chRY] *= 0.55; p[PK.spRX] *= 0.7; p[PK.look] *= 0.8; p[PK.chRZ] += p[PK.hipX] * 0.5;
    const a = this.feet.moving ? this.feet.beat * 2 : time * 2.2, k = this.feet.moving ? 0.34 : 0.09; (['strL', 'tailL', 'strR', 'tailR'] as const).forEach((n, i) => { const sd = i < 2 ? 1 : -1; this.rig.bones[B[n]].rotation.set(Math.sin(a + i * 1.7) * k, 0, sd * (0.05 + Math.cos(a + i * 1.7) * k * 0.6)); });
  }
  private tea(t: number) {
    if (t < 0) { if (this.cup) for (const c of this.cup) c.visible = false; return; }
    if (!this.cup) { const g = prop(); if (!g) return; this.cup = g.map(x => { const o = new THREE.Mesh(x, this.mat); o.castShadow = true; o.matrixAutoUpdate = false; this.mesh.add(o); return o; }); }
    // Both hands are placed by the pose; the china simply stays level in them.
    this.mesh.updateWorldMatrix(true, true); const inv = m4.copy(this.mesh.matrixWorld).invert(), b = this.rig.bones, palm = (s: 'L' | 'R', out: THREE.Vector3) => { const f = b[B['fin1' + s]].position, n = s === 'L' ? 1 : -1; return out.set(f.x * 1.05 - 0.02 * n, f.y * 1.05 - 0.02, 0.012).applyMatrix4(b[B['hand' + s]].matrixWorld).applyMatrix4(inv); };
    const k = sip(t), [saucer, cup] = this.cup; saucer.visible = cup.visible = true; palm('L', v); v.y += 0.034; qa.setFromAxisAngle(Y, -0.3); saucer.matrix.compose(v, qa, one); palm('R', w); w.x += 0.05; w.y -= 0.035; w.lerp(v, 1 - ss(0, 0.25, k)); qa.multiply(qb.setFromAxisAngle(X, -0.6 * ss(0.75, 1, k))); cup.matrix.compose(w, qa, one);
  }
  anchor(name: keyof typeof ANCHOR, out: THREE.Vector3) { const b = this.rig.bones[B[ANCHOR[name]]]; b.updateWorldMatrix(true, false); return out.setFromMatrixPosition(b.matrixWorld); }
  dispose() { this.actor.dispose(); release(this.built); this.mat.dispose(); this.rig.skeleton.dispose(); this.root.removeFromParent(); }
}
