// One material and one merge tool for every solid thing in a court. Colour, roughness, metalness, glow, texture layer and
// cloth sway all live in the vertices, so a whole set is a handful of draw calls.
import * as THREE from 'three';
import { FOG_GLSL, HIT_GLSL, U, canvas, split, texOf } from './util.ts';
import { LAYER_M, layerArrays, layerId, type Layer } from './layers.ts';
import { LAYER_NOMIRROR } from './util.ts';

/** Surface: layer, colour, roughness, metalness, emissive strength, flicker channel, sway weight, uv scale. */
export interface Surf { l: Layer; c: string; r: number; m: number; e: number; ch: number; w: number; s: number }
export const sf = (l: Layer, c: string, r = .8, m = 0, o: Partial<Surf> = {}): Surf => ({ l, c, r, m, e: 0, ch: 0, w: 0, s: 1, ...o });
/** Light-emitting plain surface. */
export const em = (c: string, e: number, ch = 0): Surf => sf('plain', c, .6, 0, { e, ch });

export interface BakeLight { p: [number, number, number]; c: string; i: number; r: number }
/** Cheap coloured bounce: wrapped point lights summed into the vertices at build time. No occlusion, so keep radii honest. */
export function bake(pos: ArrayLike<number>, nor: ArrayLike<number>, n: number, lights: BakeLight[], out: Float32Array) {
  const L = lights.map(l => { const c = new THREE.Color(l.c); return [l.p[0], l.p[1], l.p[2], c.r * l.i, c.g * l.i, c.b * l.i, l.r]; });
  for (let k = 0; k < n; k++) {
    const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2], a = nor[k * 3], b = nor[k * 3 + 1], c = nor[k * 3 + 2]; let R = 0, G = 0, B = 0;
    for (const l of L) { const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz, r2 = l[6] * l[6]; if (d2 > r2) continue; const d = Math.sqrt(d2) + 1e-4, nl = Math.max(0, ((a * dx + b * dy + c * dz) / d + .3) / 1.3), w = 1 - d2 / r2, f = nl * w * w / (1 + d2 * .35); R += l[3] * f; G += l[4] * f; B += l[5] * f; }
    out[k * 3] = R; out[k * 3 + 1] = G; out[k * 3 + 2] = B;
  }
}

const SPEC: [string, number][] = [['position', 3], ['normal', 3], ['uv', 2], ['aCol', 3], ['aMat', 4], ['aFx', 2], ['aOut', 4]];
class Bin {
  n = 0; ni = 0; cap = 4096; a = SPEC.map(([, s]) => new Float32Array(4096 * s)); idx = new Uint32Array(8192);
  room(v: number, i: number) {
    if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap *= 2; this.a = this.a.map((o, k) => { const q = new Float32Array(this.cap * SPEC[k][1]); q.set(o); return q; }); }
    if (this.ni + i > this.idx.length) { const q = new Uint32Array(Math.max(this.idx.length * 2, this.ni + i)); q.set(this.idx); this.idx = q; }
  }
}
export interface UberSet { solid: THREE.Material; atlas: THREE.CanvasTexture; shell: THREE.Material; ghost: THREE.Material; dispose(): void }
/** A chamfered box: 44 triangles, but its edges catch light, which is most of what separates a prop from a crate of nothing. */
function chamfer(w: number, h: number, d: number, c: number) {
  const p: number[] = [], n: number[] = [], uv: number[] = [], ix: number[] = [], H = [w / 2, h / 2, d / 2], I = [H[0] - c, H[1] - c, H[2] - c], id: Record<string, number> = {};
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, k = p.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0], m = [0, 0, 0]; q[ax] = H[ax] * s; q[u] = I[u] * a; q[v] = I[v] * b; m[ax] = s; id[`${ax}${[0, 1, 2].map(t => (t === ax ? s : t === u ? a : b)).join()}`] = p.length / 3; p.push(...q); n.push(...m); uv.push(...(ax === 0 ? [-q[2] * s, q[1]] : ax === 1 ? [q[0], -q[2] * s] : [q[0] * s, q[1]])); }
    s > 0 ? ix.push(k, k + 1, k + 2, k, k + 2, k + 3) : ix.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const at = (ax: number, s: number[]) => id[`${ax}${s.join()}`];
  const tri = (a: number, b: number, e: number) => { const V = (i: number) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), A = V(a), f = V(b).sub(A).cross(V(e).sub(A)); f.dot(A) >= 0 ? ix.push(a, b, e) : ix.push(a, e, b); };
  for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) { const S = (q: number) => { const o = [0, 0, 0]; o[e] = q; o[a] = s; o[b] = t; return o; }; const A = at(a, S(-1)), B = at(a, S(1)), C = at(b, S(1)), D = at(b, S(-1)); tri(A, B, C); tri(A, C, D); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, [x, y, z]), at(1, [x, y, z]), at(2, [x, y, z]));
  return { p, n, uv, ix };
}
const boxCache = new Map<string, ReturnType<typeof chamfer>>();
const _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();

export class Batch {
  /** Phones: plain boxes, coarser rounds. Set by the court before it starts building. */ static lean = false;
  bins = new Map<string, Bin>(); stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  /** Small stuff: skipped by the mirror and by low. */ detail = false;
  cast = false; out: [number, number, number, number] = [0, 0, 0, 0];
  get m() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) { this.stack.push(this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)))); return this; }
  pop() { this.stack.pop(); return this; }
  at(x: number, y: number, z: number, ry: number, f: (b: this) => void, s = 1) { this.push(x, y, z, ry, s); f(this); this.pop(); return this; }
  raw(S: Surf, p: ArrayLike<number>, n: ArrayLike<number>, uv: ArrayLike<number>, ix: ArrayLike<number>, M: THREE.Matrix4, us = 1, vs = 1) {
    const key = (this.detail ? 'd' : 'm') + (this.cast ? 's' : ''), b = this.bins.get(key) ?? new Bin(); this.bins.set(key, b);
    const nv = p.length / 3; b.room(nv, ix.length); const [P, N, T, C, Q, F, O] = b.a, o = b.n; _nm.getNormalMatrix(M); _c.set(S.c); const lay = layerId(S.l);
    for (let i = 0; i < nv; i++) {
      const k = o + i; _v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(M).toArray(P, k * 3); _v.set(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]).applyMatrix3(_nm).normalize().toArray(N, k * 3);
      T[k * 2] = uv[i * 2] * us; T[k * 2 + 1] = uv[i * 2 + 1] * vs; C[k * 3] = _c.r; C[k * 3 + 1] = _c.g; C[k * 3 + 2] = _c.b; Q[k * 4] = S.r; Q[k * 4 + 1] = S.m; Q[k * 4 + 2] = S.e; Q[k * 4 + 3] = lay; F[k * 2] = S.ch; F[k * 2 + 1] = S.w; O.set(this.out, k * 4);
    }
    const flip = M.determinant() < 0; for (let i = 0; i < ix.length; i += 3) { b.idx[b.ni + i] = ix[i] + o; b.idx[b.ni + i + 1] = ix[i + (flip ? 2 : 1)] + o; b.idx[b.ni + i + 2] = ix[i + (flip ? 1 : 2)] + o; }
    b.n += nv; b.ni += ix.length; return this;
  }
  private place(x: number, y: number, z: number, ry: number, rx: number, rz: number) { return this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))); }
  /** y is the underside, because things stand on things. */
  box(S: Surf, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, ch = -1) {
    if (Batch.lean && Math.max(w, h, d) < .14) return this;
    if (Batch.lean) { const k = S.s / LAYER_M[S.l], g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv; for (let i = 0; i < 24; i++) { const f = i >> 3; u.setXY(i, u.getX(i) * (f === 0 ? d : w) * k, u.getY(i) * (f === 1 ? d : h) * k); } return this.geo(S, g, x, y + h / 2, z, ry, rx, rz); }
    if (ch < 0) ch = Math.min(.03, Math.min(w, h, d) * .16); const key = `${w},${h},${d},${ch}`; let g = boxCache.get(key); if (!g) { g = chamfer(w, h, d, ch); if (boxCache.size < 4000) boxCache.set(key, g); }
    const k = S.s / LAYER_M[S.l]; return this.raw(S, g.p, g.n, g.uv, g.ix, this.place(x, y + h / 2, z, ry, rx, rz), k, k);
  }
  geo(S: Surf, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, us = 1, vs = 1) {
    const n = g.attributes.position.count, uv = g.attributes.uv?.array ?? new Float32Array(n * 2); this.raw(S, g.attributes.position.array, g.attributes.normal.array, uv, g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i), this.place(x, y, z, ry, rx, rz), us, vs); g.dispose(); return this;
  }
  cyl(S: Surf, r0: number, r1: number, h: number, x = 0, y = 0, z = 0, seg = 12, rx = 0, rz = 0, open = false, ry = 0) {
    if (Batch.lean) seg = Math.max(5, seg * .6 | 0);
    const k = S.s / LAYER_M[S.l]; return this.geo(S, new THREE.CylinderGeometry(r1, r0, h, seg, 1, open).translate(0, h / 2, 0), x, y, z, ry, rx, rz, Math.max(1, Math.round(2 * Math.PI * Math.max(r0, r1) * k)), h * k);
  }
  /** Straight round bar between two points. */
  bar(S: Surf, r: number, a: [number, number, number], b: [number, number, number], seg = 6) {
    if (Batch.lean) seg = r < .03 ? 3 : 4;
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(); if (l < 1e-4) return this; const g = new THREE.CylinderGeometry(r, r, l, seg, 1, true).translate(0, l / 2, 0), M = this.m.clone().multiply(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    this.raw(S, g.attributes.position.array, g.attributes.normal.array, g.attributes.uv.array, g.index!.array, M, 1, l * S.s / LAYER_M[S.l]); return this;
  }
  tube(S: Surf, r: number, pts: [number, number, number][], seg = 0, rad = 6, closed = false) {
    if (Batch.lean) { seg = Math.max(4, seg * .5 | 0); rad = 4; }
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'centripetal'), L = c.getLength(); return this.geo(S, new THREE.TubeGeometry(c, seg || Math.max(4, pts.length * 4), r, rad, closed), 0, 0, 0, 0, 0, 0, 1, L * S.s / LAYER_M[S.l]);
  }
  /** Slack line from a to b. */
  sag(S: Surf, r: number, a: [number, number, number], b: [number, number, number], drop: number, seg = 10, rad = 4) { return this.tube(S, r, Array.from({ length: 5 }, (_, i) => { const t = i / 4; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as [number, number, number]; }), seg, rad); }
  ball(S: Surf, r: number, x: number, y: number, z: number, seg = 12, sy = 1) { if (Batch.lean) seg = Math.max(5, seg * .6 | 0); const k = S.s / LAYER_M[S.l]; return this.geo(S, new THREE.SphereGeometry(r, seg, Math.max(5, seg * .7 | 0)).scale(1, sy, 1), x, y, z, 0, 0, 0, Math.max(1, Math.round(6.28 * r * k)), Math.max(1, Math.round(3.14 * r * k))); }
  lathe(S: Surf, prof: [number, number][], x = 0, y = 0, z = 0, seg = 16, us = 0) { if (Batch.lean) seg = Math.max(6, seg * .55 | 0); const k = S.s / LAYER_M[S.l], R = Math.max(...prof.map(p => p[0])), H = Math.abs(prof[prof.length - 1][1] - prof[0][1]) + R; const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(Math.max(1e-4, p[0]), p[1])), seg); return this.geo(S, g, x, y, z, 0, 0, 0, us || Math.max(1, Math.round(6.28 * R * k)), H * k); }
  torus(S: Surf, R: number, r: number, x: number, y: number, z: number, rx = Math.PI / 2, ry = 0, a = 8, b = 20, arc = Math.PI * 2) { if (Batch.lean) { a = 4; b = Math.max(8, b * .5 | 0); } return this.geo(S, new THREE.TorusGeometry(R, r, a, b, arc), x, y, z, ry, rx, 0, 6.28 * R / LAYER_M[S.l] * S.s, 1); }
  /** Flat panel facing +z, cut from the court's atlas: rect is [u0, v0, u1, v1]. */
  decal(rect: number[], w: number, h: number, x = 0, y = 0, z = 0, ry = 0, o: Partial<Surf> = {}, rx = 0, nx = 1, ny = 1) {
    const g = new THREE.PlaneGeometry(w, h, nx, ny), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, rect[0] + (rect[2] - rect[0]) * u.getX(i), rect[1] + (rect[3] - rect[1]) * u.getY(i)); return this.geo(sf('atlas', '#ffffff', .85, 0, o), g, x, y, z, ry, rx);
  }
  get tris() { let n = 0; this.bins.forEach(b => (n += b.ni / 3)); return n; }
  build(mats: UberSet, lights: BakeLight[] = [], shell = false) {
    const root = new THREE.Group();
    this.bins.forEach((b, key) => {
      const g = new THREE.BufferGeometry(); SPEC.forEach(([name, s], i) => { if (name !== 'aOut' || shell) g.setAttribute(name, new THREE.BufferAttribute(b.a[i].slice(0, b.n * s), s)); });
      const glow = new Float32Array(b.n * 3); if (lights.length) bake(b.a[0], b.a[1], b.n, lights, glow); g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 3));
      g.setIndex(new THREE.BufferAttribute(b.n > 65535 ? b.idx.slice(0, b.ni) : new Uint16Array(b.idx.subarray(0, b.ni)), 1));
      // Big sets go in zones so what is out of shot costs nothing. Phones also skip shadows from dressing: their shadow map only covers the pitch.
      const parts = b.ni > (Batch.lean ? 3000 : 45000) ? split(g, shell ? (x, _y, z) => (x < -11 ? 0 : x > 11 ? 1 : z < 0 ? 2 : 3) : (x, _y, z) => (z < -20 ? (x < -15 ? 0 : x > 15 ? 1 : 2) : x < -16 ? 3 : x > 16 ? 4 : z < 0 ? 5 : 6)) : [g];
      for (const q of parts) { const M = new THREE.Mesh(q, shell ? mats.shell : mats.solid); M.receiveShadow = true; M.castShadow = key.endsWith('s') && (shell || !Batch.lean); if (key[0] === 'd') { M.layers.set(LAYER_NOMIRROR); M.userData.detail = 1; } root.add(M); }
      if (shell && key[0] !== 'd') { for (const q of parts) { const G = new THREE.Mesh(q, mats.ghost); G.renderOrder = 5; G.layers.set(LAYER_NOMIRROR); root.add(G); } }
    });
    this.bins.clear(); return root;
  }
}

/** shell: the wall and cage. Its posts and rails are skipped when the lens is about to pass through them. ghost: near-side copy, drawn see-through where the camera stands outside that stretch of wall. */
function uber(size: number, aniso: number, atlas: THREE.Texture, kind: 'solid' | 'shell' | 'ghost') {
  const A = layerArrays(size, aniso), m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: kind === 'ghost', depthWrite: kind !== 'ghost' });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uLay: { value: A.map }, uLayN: { value: A.nrm }, uAtlas: { value: atlas }, uNoise: U.uNoise, uTime: U.uTime, uFx: U.uFx, uWet: U.uWet, uHit: U.uHit, uHitV: U.uHitV });
    const shell = kind !== 'solid';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aCol, aGlow; attribute vec4 aMat; attribute vec2 aFx; varying vec3 vCol, vGlow, vWP, vWN; varying vec4 vMat; varying vec2 vUv0; varying float vFx; uniform float uFx[8];
${shell ? HIT_GLSL + '\nattribute vec4 aOut; varying float vGhost;' : 'uniform float uTime;'}`)
      .replace('#include <begin_vertex>', `vec3 transformed=position; vCol=aCol; vGlow=aGlow; vMat=aMat; vUv0=uv; vFx=uFx[int(aFx.x+.5)];
if(aFx.y>0.){ vec3 q=(modelMatrix*vec4(position,1.)).xyz; float a=sin(uTime*2.1+q.x*1.7+q.z*1.3)+.5*sin(uTime*3.7+q.x*3.1+q.y*2.); transformed+=vec3(.25,.12,1.)*a*aFx.y; }
${shell ? `if(aOut.w>0.){ float k=hitWave(position)*min(aOut.w,.3)*(aOut.w>.5?smoothstep(1.1,3.6,position.y):1.); transformed.xz+=aOut.xy*k; } vGhost=smoothstep(-.05,.45,dot(cameraPosition.xz,aOut.xy)-aOut.z)*step(.01,dot(aOut.xy,aOut.xy));` : ''}

#ifdef USE_INSTANCING
vWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
#else
vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*normal);
#endif
#ifdef USE_INSTANCING_COLOR
vCol*=instanceColor;
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray uLay,uLayN; uniform sampler2D uAtlas,uNoise; uniform float uWet; varying vec3 vCol, vGlow, vWP, vWN; varying vec4 vMat; varying vec2 vUv0; varying float vFx; ${shell ? 'varying float vGhost;' : ''}
vec4 csT; vec3 csN;`)
      .replace('#include <map_fragment>', `${kind === 'shell' ? 'if(vGhost>.004||(vWP.y>1.3&&dot(vViewPosition,vViewPosition)<1.7)) discard;' : kind === 'ghost' ? 'if(vGhost<=.004) discard; diffuseColor.a=mix(1.,.035,vGhost)*smoothstep(2.,6.,length(vViewPosition));' : ''}
vec2 gx=dFdx(vUv0),gy=dFdy(vUv0); float lay=floor(vMat.w+.5); csN=vec3(0.,0.,1.);
if(lay>14.5){ csT=textureGrad(uAtlas,vUv0,gx,gy); if(csT.a<.4) discard; csT.a=1.; }
else { vec2 f=vec2(1.,-1.); csT=textureGrad(uLay,vec3(vUv0*f,lay),gx*f,gy*f); csN=textureGrad(uLayN,vec3(vUv0*f,lay),gx*f,gy*f).xyz*2.-1.; }
float mac=texture2D(uNoise,vWP.xz*.083+vWP.y*vec2(.11,.17)).r, mic=texture2D(uNoise,vWP.xz*.41+vWP.yy*.37).g;
diffuseColor.rgb=vCol*csT.rgb*(lay>14.5?1.:mix(.74,1.16,mac)*mix(.9,1.08,mic)); float wet=uWet*smoothstep(.1,.8,vWN.y)*smoothstep(.2,.55,mac); diffuseColor.rgb*=1.-.45*wet;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMat.x*csT.a*mix(.8,1.15,mic),.04,1.); roughnessFactor=mix(roughnessFactor,.08,wet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;')
      .replace('#include <normal_fragment_maps>', `{ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition),a=cross(q1,normal),b=cross(normal,q0),T=a*gx.x+b*gy.x,B=a*gx.y+b*gy.y; float dt=max(dot(T,T),dot(B,B)); if(dt>1e-20){ float k=inversesqrt(dt)*faceDirection; csN.xy*=1.-.8*wet; normal=normalize(T*k*csN.x+B*k*csN.y+normal*max(csN.z,.2)); } }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(vGlow+vMat.z*vFx);');
  };
  m.customProgramCacheKey = () => 'cs-uber-' + kind; if (kind !== 'solid') m.side = THREE.FrontSide; return m;
}
export function uberSet(size: number, aniso: number, atlasCanvas?: HTMLCanvasElement): UberSet {
  const atlas = texOf(atlasCanvas ?? canvas(4, 4), true, false); atlas.anisotropy = aniso;
  const solid = uber(size, aniso, atlas, 'solid'), shell = uber(size, aniso, atlas, 'shell'), ghost = uber(size, aniso, atlas, 'ghost');
  return { solid, shell, ghost, atlas, dispose() { solid.dispose(); shell.dispose(); ghost.dispose(); atlas.dispose(); } };
}
export { FOG_GLSL };
