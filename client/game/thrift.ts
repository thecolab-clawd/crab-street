// The cheap picture for small machines. Measured on 'low': bodies were drawn twice (once into the shadow map), and a still court was
// drawn into that map every frame. Here the court's shadow is taken once and people get a painted one (fx/index.ts).
import * as THREE from 'three';
import type { Quality } from '../../shared/types.ts';

const SETTLE = 40; // frames a new court gets before its shadow is considered final: textures and late parts arrive in the first few
export class Thrift {
  private suns: THREE.DirectionalLight[] = []; private root: THREE.Object3D | null = null; private frames = 0;
  /** Every frame, before drawing. Cheap when nothing changed, and fully reversible when the player raises the quality mid-match. */
  update(q: Quality, court: THREE.Object3D | undefined, movers: THREE.Object3D[]) {
    const low = q === 'low'; if (court && court !== this.root) this.adopt(court); this.frames++;
    for (const m of movers) if (m.userData.thrift !== low) { m.userData.thrift = low; m.traverse(o => { if (!(o as THREE.Mesh).isMesh) return; o.userData.casts ??= o.castShadow; o.castShadow = !low && o.userData.casts; }); this.frames = 0; }
    for (const l of this.suns) { l.shadow.autoUpdate = !low; if (low && (!l.shadow.map || this.frames < SETTLE)) l.shadow.needsUpdate = true; }
  }
  private adopt(court: THREE.Object3D) {
    this.root = court; this.suns.length = 0; this.frames = 0; court.traverse(o => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight && l.castShadow) this.suns.push(l); });
  }
}
