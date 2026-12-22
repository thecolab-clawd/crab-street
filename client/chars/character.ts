import * as THREE from 'three';
import type { Appearance, BallState, CharacterView, Kit, PlayerState, Quality } from '../../shared/types.ts';
import { build, release, type Built } from './assemble.ts';
import { characterMaterial, Look } from './material.ts';
import { NP, restPose, type Pose } from './pose.ts';
import { Skeleton } from './solve.ts';
import { B } from './rig.ts';
import { EYES } from './warp.ts';

const ANCHOR = { head: 'head', footL: 'footL', footR: 'footR', handL: 'handL', handR: 'handR', chest: 'chest' } as const;
export class Character implements CharacterView {
  readonly root = new THREE.Group(); readonly rig = new Skeleton(); readonly pose: Pose = new Float32Array(NP);
  readonly surface = new Look(); private mesh: THREE.SkinnedMesh; private built!: Built; private mat: THREE.MeshStandardMaterial; look!: Appearance; private lod: 0 | 1 | 2 = 0;
  constructor(look: Appearance, kit: Kit | null, readonly quality: Quality) {
    this.mat = characterMaterial(this.surface, quality); this.mesh = new THREE.SkinnedMesh(undefined, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.root.add(this.mesh); this.mesh.add(this.rig.root); this.setLook(look, kit); restPose(this.pose); this.solve(null, 0);
  }
  solve(target: THREE.Vector3 | null, blink: number) { const e = EYES[this.look.eyes] ?? EYES.almond; this.rig.solve(this.pose, target, blink, e.open, e.low); }
  setLook(look: Appearance, kit: Kit | null) {
    this.look = look; this.surface.apply(look, kit); const old = this.built; this.built = build(look); if (old) release(old);
    if (old !== this.built) { this.rig.fit(this.built.warp, this.built.inverses); this.setLod(this.lod); this.mesh.bind(this.rig.skeleton, new THREE.Matrix4()); }
    this.mesh.scale.setScalar(look.height);
  }
  setLod(level: 0 | 1 | 2) { this.lod = level; this.mesh.geometry = this.built.lods[level]; }
  get info() { return { tris: this.built.tris, verts: this.built.verts }; }
  update(p: PlayerState, _b: BallState, _dt: number, _t: number) { this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = Math.PI / 2 - p.face; }
  play(_n: string, _dt: number, _t: number) { restPose(this.pose); this.solve(null, 0); }
  anchor(name: keyof typeof ANCHOR, out: THREE.Vector3) { return this.rig.bones[B[ANCHOR[name]]].getWorldPosition(out); }
  dispose() { release(this.built); this.mat.dispose(); this.root.removeFromParent(); }
}
