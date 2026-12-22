// The ball people pose with when there is no match on. One mesh, wearing the character's own material.
import * as THREE from 'three';
import { MAT } from './rig.ts';

let ball: THREE.BufferGeometry | null = null;
/** Unit sphere with the old twelve black patches. */
export function poseBall(): THREE.BufferGeometry {
  if (ball) return ball; const src = new THREE.IcosahedronGeometry(1, 7), pos = src.getAttribute('position') as THREE.BufferAttribute, n = pos.count, nor = new Int8Array(n * 4), mat = new Uint8Array(n * 4), g = new THREE.BufferGeometry(), f = (1 + Math.sqrt(5)) / 2, tips: THREE.Vector3[] = [], c = new THREE.Vector3(), v = new THREE.Vector3();
  for (const a of [-1, 1]) for (const b of [-f, f]) tips.push(new THREE.Vector3(0, a, b).normalize(), new THREE.Vector3(a, b, 0).normalize(), new THREE.Vector3(b, 0, a).normalize());
  for (let i = 0; i < n; i += 3) {
    c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, i + k)); c.normalize(); const near = Math.max(...tips.map(t => t.dot(c)));
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, i + k).normalize(); nor.set([v.x * 127, v.y * 127, v.z * 127, 127], (i + k) * 4); mat[(i + k) * 4] = near > 0.925 ? MAT.black : MAT.white; }
  }
  g.setAttribute('position', pos); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aAO', g.getAttribute('normal')); g.setAttribute('aBind', pos); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); src.dispose(); return (ball = g);
}
