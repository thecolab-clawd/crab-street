// Afterimages for skill moves: the same skinned mesh drawn again with its bones frozen, in kit colour.
import * as THREE from 'three';
import type { CharacterView } from '../../../shared/types.ts';
import { teamOf } from '../../../shared/constants.ts';

interface Ghost { meshes: THREE.Object3D[]; mat: THREE.ShaderMaterial; age: number; on: boolean; }
const LIFE = .34;
export class Ghosts {
  readonly group = new THREE.Group(); private pool: Ghost[] = []; private bursts: { i: number; left: number; next: number }[] = [];
  constructor(private max: number) { this.group.name = 'fx-ghosts'; }
  burst(i: number, secs: number) { if (this.max && i >= 0) { this.bursts = this.bursts.filter(b => b.i !== i); this.bursts.push({ i, left: secs, next: 0 }); } }
  warm(views: CharacterView[]) { if (this.max && views[0]) this.snap(views[0], new THREE.Color()); }
  private material() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;\n#include <common>\n#include <skinning_pars_vertex>\nvoid main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <defaultnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\nvN=normalize(transformedNormal); vV=normalize(-mvPosition.xyz); }`,
      fragmentShader: `uniform vec3 c; uniform float a; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(max(0.,1.-abs(dot(normalize(vN),normalize(vV)))),1.6); gl_FragColor=vec4(c*(.25+1.6*f)*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  }
  private snap(view: CharacterView, color: THREE.Color) {
    let g = this.pool.find(x => !x.on); if (!g) { if (this.pool.length >= this.max) return; this.pool.push(g = { meshes: [], mat: this.material(), age: 0, on: false }); }
    this.drop(g); g.on = true; g.age = 0; (g.mat.uniforms.c.value as THREE.Color).copy(color); const gg = g; view.root.updateWorldMatrix(true, true);
    view.root.traverseVisible(o => {
      const m = o as THREE.SkinnedMesh; if (!m.isMesh || (m.material as THREE.Material).transparent || m.userData.noGhost) return; let c: THREE.Mesh;
      if (m.isSkinnedMesh) {
        const k = new THREE.SkinnedMesh(m.geometry, g!.mat), sk = new THREE.Skeleton(m.skeleton.bones, m.skeleton.boneInverses); m.skeleton.update(); sk.boneMatrices!.set(m.skeleton.boneMatrices!.subarray(0, sk.boneMatrices!.length)); sk.update = () => {}; // frozen: the live bones move on without it
        k.bindMode = THREE.DetachedBindMode; k.skeleton = sk; k.bindMatrix.copy(m.bindMatrix); k.bindMatrixInverse.copy(m.bindMatrixInverse); c = k;
      } else c = new THREE.Mesh(m.geometry, g!.mat);
      c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); c.frustumCulled = false; c.renderOrder = 4; c.updateMatrixWorld(true); gg.meshes.push(c); this.group.add(c);
    });
  }
  private drop(g: Ghost) { for (const m of g.meshes) { m.removeFromParent(); (m as THREE.SkinnedMesh).skeleton?.dispose(); } g.meshes.length = 0; g.on = false; }
  update(dt: number, views: (CharacterView | undefined)[], kits: THREE.Color[][]) {
    for (const b of this.bursts) { b.left -= dt; b.next -= dt; if (b.next <= 0 && views[b.i]) { b.next = .085; this.snap(views[b.i]!, kits[teamOf(b.i)][0]); } }
    this.bursts = this.bursts.filter(b => b.left > 0);
    for (const g of this.pool) if (g.on) { g.age += dt; if (g.age >= LIFE) this.drop(g); else g.mat.uniforms.a.value = .42 * (1 - g.age / LIFE); }
  }
  clear() { this.bursts.length = 0; this.pool.forEach(g => this.drop(g)); }
  dispose() { this.clear(); this.pool.forEach(g => g.mat.dispose()); this.group.removeFromParent(); }
}
