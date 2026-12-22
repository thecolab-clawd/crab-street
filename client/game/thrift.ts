// The cheap picture for small machines. Measured on 'low': bodies were drawn twice (once into the shadow map), and a still court was
// drawn into that map every frame. Here the court's shadow is taken once and people get a painted one (fx/index.ts).
import * as THREE from 'three';
import type { Quality } from '../../shared/types.ts';

const SETTLE = 40; // frames a new court gets before its shadow is considered final: textures and late parts arrive in the first few
export class Thrift {
  private suns: THREE.DirectionalLight[] = []; private crowd: THREE.InstancedMesh | null = null; private full = 0; private root: THREE.Object3D | null = null; private frames = 0;
  /** Every frame, before drawing. Cheap when nothing changed, and fully reversible when the player raises the quality mid-match. */
  update(q: Quality, court: THREE.Object3D | undefined, movers: THREE.Object3D[]) {
    const low = q === 'low'; if (court && court !== this.root) this.adopt(court); this.frames++;
    for (const m of movers) if (m.userData.thrift !== low) { m.userData.thrift = low; m.traverse(o => { if (!(o as THREE.Mesh).isMesh) return; o.userData.casts ??= o.castShadow; o.castShadow = !low && o.userData.casts; }); this.frames = 0; }
    for (const l of this.suns) { l.shadow.autoUpdate = !low; if (low && (!l.shadow.map || this.frames < SETTLE)) l.shadow.needsUpdate = true; }
    if (this.crowd) this.crowd.count = low ? Math.ceil(this.full * .46) : this.full;
  }
  private adopt(court: THREE.Object3D) {
    const crowds: THREE.InstancedMesh[] = []; this.root = court; this.suns.length = 0; this.frames = 0;
    court.traverse(o => { const l = o as THREE.DirectionalLight, c = o as THREE.InstancedMesh; if (l.isDirectionalLight && l.castShadow) this.suns.push(l); if (c.isInstancedMesh && c.name === 'crowd') crowds.push(c); }); const crowd = this.crowd = crowds[0] ?? null;
    if (crowd) { this.full = crowd.userData.full ??= crowd.count; if (!crowd.userData.dealt) { crowd.userData.dealt = true; deal(crowd, this.full); } }
  }
}
/** Reorder the crowd so that its first half is every other person, not one whole stand. */
function deal(m: THREE.InstancedMesh, n: number) {
  const order = [...Array(n).keys()].sort((a, b) => a % 2 - b % 2 || a - b), all: THREE.BufferAttribute[] = [m.instanceMatrix]; for (const a of Object.values(m.geometry.attributes)) if ((a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) all.push(a as THREE.BufferAttribute);
  for (const a of all) { const src = a.array.slice(), k = a.itemSize; order.forEach((from, to) => { for (let j = 0; j < k; j++) a.array[to * k + j] = src[from * k + j]; }); a.needsUpdate = true; }
}
