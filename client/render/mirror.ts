// Planar reflection of the court floor (y = 0) into a mip-chained target. The floor shader picks a mip by roughness.
import * as THREE from 'three';
import { U, LAYER_NOMIRROR } from './util.ts';
const plane = new THREE.Plane(), v4 = new THREE.Vector4(), q4 = new THREE.Vector4(), dir = new THREE.Vector3(), pos = new THREE.Vector3(), up = new THREE.Vector3();
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
/** Aim m as c seen in a level mirror at height y, with an oblique near plane so nothing below the surface leaks in. M maps world to its texture. */
export function mirrorCamera(c: THREE.PerspectiveCamera, m: THREE.PerspectiveCamera, y: number, M: THREE.Matrix4) {
  pos.setFromMatrixPosition(c.matrixWorld); c.getWorldDirection(dir); up.set(0, 1, 0).transformDirection(c.matrixWorld); const Y = 2 * y - pos.y;
  m.position.set(pos.x, Y, pos.z); m.up.set(up.x, -up.y, up.z); m.lookAt(pos.x + dir.x, Y - dir.y, pos.z + dir.z); m.near = c.near; m.far = c.far; m.updateMatrixWorld(); m.projectionMatrix.copy(c.projectionMatrix);
  M.copy(BIAS).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
  plane.set(up.set(0, 1, 0), .01 - y).applyMatrix4(m.matrixWorldInverse); v4.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = m.projectionMatrix.elements; q4.set((Math.sign(v4.x) + e[8]) / e[0], (Math.sign(v4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); v4.multiplyScalar(2 / v4.dot(q4));
  e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1; e[14] = v4.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
}
export class FloorMirror {
  rt: THREE.WebGLRenderTarget | null = null; cam = new THREE.PerspectiveCamera(); scale = 0;
  resize(w: number, h: number, scale: number) {
    this.scale = scale;
    if (!scale) { this.rt?.dispose(); this.rt = null; U.uMirror.value = null; U.uMirrorK.value = 0; return; }
    w = Math.max(64, w * scale | 0); h = Math.max(64, h * scale | 0);
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); U.uMirror.value = this.rt.texture; }
    else this.rt.setSize(w, h);
  }
  /** hidden = things that must not appear in their own reflection. */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, c: THREE.PerspectiveCamera, strength: number, hidden: THREE.Object3D[]) {
    pos.setFromMatrixPosition(c.matrixWorld);
    if (!this.rt || strength <= 0 || pos.y < .06) { U.uMirrorK.value = 0; return; }
    const m = this.cam; mirrorCamera(c, m, 0, U.uMirrorM.value); m.layers.mask = c.layers.mask; m.layers.disable(LAYER_NOMIRROR);
    U.uMirrorK.value = 0; U.uMirror.value = null; const was = hidden.filter(o => o.visible); was.forEach(o => (o.visible = false));
    const old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(); r.render(scene, m); r.setRenderTarget(old); was.forEach(o => (o.visible = true));
    U.uMirror.value = this.rt.texture;
    U.uMirrorK.value = strength;
  }
}
