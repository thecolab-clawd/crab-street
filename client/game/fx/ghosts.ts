// The smear a skill move leaves: the body itself, drawn once more with its trailing side pulled back the way it came.
// It shares the live skeleton, so it can never come loose from the player, and it is gone about a tenth of a second after the move.
import * as THREE from 'three';
import type { CharacterView } from '../../../shared/types.ts';
import { teamOf } from '../../../shared/constants.ts';

interface Smear { body: number; left: number; from: THREE.SkinnedMesh; mesh: THREE.SkinnedMesh; mat: THREE.ShaderMaterial; hist: Float32Array; n: number; }
const TAIL = .11, KEEP = 8, REACH = .62; // seconds of path shown, samples kept, longest streak in metres
export class Ghosts {
  readonly group = new THREE.Group(); private pool: Smear[] = []; private o = new THREE.Vector3();
  constructor(private max: number) { this.group.name = 'fx-smear'; }
  burst(i: number, secs: number, views: readonly (CharacterView | undefined)[]) {
    if (!this.max || i < 0) return; const on = this.pool.find(s => s.body === i); if (on) { on.left = Math.max(on.left, secs); return; }
    let from: THREE.SkinnedMesh | null = null; views[i]?.root.traverse(o => { if (!from && (o as THREE.SkinnedMesh).isSkinnedMesh) from = o as THREE.SkinnedMesh; }); if (!from) return;
    const old = this.pool.find(s => s.body < 0) ?? (this.pool.length < this.max ? null : this.pool.reduce((a, b) => (a.left < b.left ? a : b))), src = from as THREE.SkinnedMesh; let s = old;
    if (!s) { const mat = this.material(), mesh = new THREE.SkinnedMesh(src.geometry, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; mesh.renderOrder = 4; mesh.bindMode = THREE.DetachedBindMode; this.group.add(mesh); /* detached and never moved: the bones are already in world space */ this.pool.push(s = { body: i, left: 0, from: src, mesh, mat, hist: new Float32Array(KEEP * 4), n: 0 }); }
    s.body = i; s.left = secs; s.from = src; s.n = 0; s.mesh.geometry = src.geometry; s.mesh.skeleton = src.skeleton; s.mat.uniforms.a.value = 0; s.mesh.visible = false;
  }
  warm(views: CharacterView[]) { this.burst(0, .05, views); if (this.pool[0]) this.pool[0].mesh.visible = true; }
  private material() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 }, d: { value: new THREE.Vector3() } },
      vertexShader: `uniform vec3 d; varying float k; varying float h;\n#include <common>\n#include <skinning_pars_vertex>\nvoid main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <defaultnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>
        vec3 dv=(viewMatrix*vec4(d,0.)).xyz; float L=length(dv); k=L>.01?smoothstep(.05,.9,dot(normalize(transformedNormal),dv/L)):0.; h=position.y;
        mvPosition.xyz+=dv*k*(.55+.45*sin(position.y*31.+position.x*17.)); mvPosition.z-=.05; gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: `uniform vec3 c; uniform float a; varying float k; varying float h; void main(){ float s=k*(1.-k)*4.; gl_FragColor=vec4(c*s*(.6+.4*sin(h*60.))*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  }
  update(dt: number, views: (CharacterView | undefined)[], kits: THREE.Color[][]) {
    for (const s of this.pool) {
      if (s.body < 0) { s.mesh.visible = false; continue; } const v = views[s.body]; if (dt > 0) s.left -= dt; if (!v || s.left < -TAIL) { s.body = -1; s.mesh.visible = false; continue; } if (dt <= 0) continue;
      const p = v.root.position, H = s.hist; H.copyWithin(4, 0, (KEEP - 1) * 4); H[0] = p.x; H[1] = p.y; H[2] = p.z; H[3] = dt; s.n = Math.min(KEEP, s.n + 1);
      let t = 0, k = 0; while (k < s.n - 1 && t < TAIL) t += H[k++ * 4 + 3]; this.o.set(H[k * 4] - p.x, H[k * 4 + 1] - p.y, H[k * 4 + 2] - p.z); const L = this.o.length(); if (L > 2.5) { s.n = 1; this.o.set(0, 0, 0); } else if (L > REACH) this.o.multiplyScalar(REACH / L);
      s.mesh.geometry = s.from.geometry; (s.mat.uniforms.d.value as THREE.Vector3).copy(this.o); (s.mat.uniforms.c.value as THREE.Color).copy(kits[teamOf(s.body)][0]);
      s.mat.uniforms.a.value = .95 * Math.min(1, 1 + Math.min(0, s.left) / TAIL) * Math.min(1, L / .25); s.mesh.visible = s.mat.uniforms.a.value > .02 && v.root.visible;
    }
  }
  clear() { for (const s of this.pool) { s.body = -1; s.mesh.visible = false; } }
  dispose() { this.pool.forEach(s => { s.mesh.removeFromParent(); s.mat.dispose(); }); this.pool.length = 0; this.group.removeFromParent(); }
}
