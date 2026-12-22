// Instanced spectators, animated in the vertex shader. One draw call however many turn up.
import * as THREE from 'three';
export interface CrowdSpot { x: number; y: number; z: number; yaw: number; seated?: boolean; }
export interface CrowdOpts { seed?: number; shadows?: boolean; colors?: string[]; }
export interface Crowd { mesh: THREE.Object3D; update(dt: number, time: number, excitement: number): void; dispose(): void; }

export function createCrowd(spots: CrowdSpot[], opts: CrowdOpts = {}): Crowd {
  const g = new THREE.CapsuleGeometry(0.2, 1.1, 4, 8); g.translate(0, 0.75, 0);
  const uTime = { value: 0 }, uExcite = { value: 0 }, m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.uniforms.uExcite = uExcite; s.vertexShader = 'uniform float uTime,uExcite;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += uExcite*.25*abs(sin(uTime*7.+instanceMatrix[3].x*9.+instanceMatrix[3].z*5.));'); };
  const mesh = new THREE.InstancedMesh(g, m, spots.length), o = new THREE.Object3D(), c = new THREE.Color(), pal = opts.colors ?? ['#e2472e', '#f4c22b', '#2c6fd1', '#1f5b45', '#f3efe4', '#6a3fa8'];
  spots.forEach((s, i) => { o.position.set(s.x, s.y, s.z); o.rotation.y = s.yaw; o.scale.set(1, s.seated ? 0.7 : 1, 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(pal[(i * 7) % pal.length])); });
  mesh.castShadow = !!opts.shadows;
  return { mesh, update(_dt, time, e) { uTime.value = time; uExcite.value += (e - uExcite.value) * 0.05; }, dispose() { g.dispose(); m.dispose(); mesh.dispose(); } };
}
