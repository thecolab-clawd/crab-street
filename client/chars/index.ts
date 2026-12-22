// Placeholder bodies so other modules can integrate. Same signatures as the finished version.
import * as THREE from 'three';
import type { Appearance, BallState, CharacterView, Kit, PlayerState, Quality } from '../../shared/types.ts';
export { ROSTER } from '../../shared/content/roster.ts';
export { COSMETICS, defaultLook, randomLook, validateLook } from '../../shared/content/cosmetics.ts';

export const PLAYS: string[] = ['idle', 'menu', 'kneeslide', 'aeroplane', 'robot', 'backflip', 'shrug', 'worm', 'fistpump', 'floss', 'bow', 'sheepshear', 'teatime', 'crabwalk', 'dejected', 'wave', 'taunt'];
export async function loadCharacters(onProgress?: (f: number) => void): Promise<void> { onProgress?.(1); }

export function createCharacter(look: Appearance, kit: Kit | null, _opts: { quality: Quality }): CharacterView {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mats: THREE.MeshStandardMaterial[] = [], geos: THREE.BufferGeometry[] = [];
  const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = body) => { geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const mat = () => { const m = new THREE.MeshStandardMaterial({ roughness: 0.7 }); mats.push(m); return m; };
  const skin = mat(), top = mat(), bottom = mat(), shoe = mat(), hair = mat();
  part(new THREE.CapsuleGeometry(0.19, 0.3, 6, 16), top, 0, 1.2, 0); part(new THREE.SphereGeometry(0.14, 20, 16), skin, 0, 1.62, 0); part(new THREE.SphereGeometry(0.147, 20, 12, 0, 7, 0, 1.4), hair, 0, 1.64, -0.015);
  const limb = (x: number, y: number, m: THREE.Material, r: number, len: number) => { const j = new THREE.Group(); j.position.set(x, y, 0); body.add(j); part(new THREE.CapsuleGeometry(r, len, 4, 10), m, 0, -len / 2, 0, j); return j; };
  const legs = [limb(0.11, 0.9, bottom, 0.085, 0.7), limb(-0.11, 0.9, bottom, 0.085, 0.7)], arms = [limb(0.25, 1.38, skin, 0.055, 0.5), limb(-0.25, 1.38, skin, 0.055, 0.5)];
  const feet = legs.map(l => part(new THREE.BoxGeometry(0.11, 0.09, 0.28), shoe, 0, -0.84, 0.06, l));
  let phase = 0;
  const pose = (speed: number, dt: number) => { phase += dt * (2 + speed * 2.2); const a = Math.min(1, speed / 5) * 0.8; legs[0].rotation.x = Math.sin(phase) * a; legs[1].rotation.x = -legs[0].rotation.x; arms[0].rotation.x = legs[1].rotation.x; arms[1].rotation.x = legs[0].rotation.x; };
  const view: CharacterView = {
    root,
    update(p: PlayerState, _b: BallState, dt: number) { root.position.set(p.x, p.y, p.z); root.rotation.y = Math.PI / 2 - p.face; pose(Math.hypot(p.vx, p.vz), dt); },
    play(_n, dt) { pose(0, dt); },
    setLook(l, k) { skin.color.set(l.skin); hair.color.set(l.hairColor); top.color.set(l.useKit && k ? k.primary : l.topColor); bottom.color.set(l.useKit && k ? k.secondary : l.bottomColor); shoe.color.set(l.shoeColor); root.scale.setScalar(l.height); },
    setLod() {},
    anchor(name, out) { root.updateWorldMatrix(true, false); const o = name === 'footL' ? feet[0] : name === 'footR' ? feet[1] : null; if (o) return o.getWorldPosition(out); return out.set(name === 'handL' ? 0.25 : name === 'handR' ? -0.25 : 0, name === 'head' ? 1.65 : name === 'chest' ? 1.25 : 0.9, 0).applyMatrix4(root.matrixWorld); },
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); root.removeFromParent(); },
  };
  view.setLook(look, kit); return view;
}
