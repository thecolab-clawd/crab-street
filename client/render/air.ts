// Things made of light and weather: glow sprites, shafts, motes, rain.
import * as THREE from 'three';
import { FOG_GLSL, LAYER_NOENV, LAYER_NOMIRROR, OUT_GLSL, U, rng } from './util.ts';
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

export interface Halo { p: [number, number, number]; c: string; s: number; i: number; ch?: number }
/** Camera-facing glows round lamps and bulbs. One draw call for all of them. */
export function createHalos(list: Halo[]) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); const n = list.length, P = new Float32Array(n * 4), C = new Float32Array(n * 4), c = new THREE.Color();
  list.forEach((h, k) => { c.set(h.c); P.set([...h.p, h.s], k * 4); C.set([c.r * h.i, c.g * h.i, c.b * h.i, h.ch ?? 0], k * 4); }); g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ ...ADD, uniforms: { uFx: U.uFx, uFog: U.uFog }, vertexShader: 'attribute vec4 iP,iC; uniform float uFx[8]; varying vec2 q; varying vec3 c; varying float d; void main(){ q=position.xy; c=iC.rgb*uFx[int(iC.a+.5)]; vec3 r=iP.xyz-cameraPosition; float D=length(r),k=D>300.?(580.-84000./D)/D:1.; vec4 v=vec4(mat3(viewMatrix)*r*k,1.); d=D; v.xy+=position.xy*iP.w*k; v.z+=iP.w*.35*k; gl_Position=projectionMatrix*v; }', fragmentShader: `varying vec2 q; varying vec3 c; varying float d; uniform vec4 uFog; void main(){ float r=length(q); float a=max(0.,1.-r); a=a*a*a+.5*pow(a,14.); gl_FragColor=vec4(c*a*exp(-uFog.a*uFog.a*d*d*.6),1.); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.name = 'halos'; M.renderOrder = 6; M.layers.set(LAYER_NOENV); return M;
}
export interface Shaft { a: [number, number, number]; b: [number, number, number]; w0: [number, number]; w1: [number, number]; c: string; i: number; ch?: number }
/** Volumetric-looking beams: a few crossed sheets per beam, noise-modulated and faded at grazing angles so no edge ever shows. */
export function createShafts(list: Shaft[], sheets = 5) {
  const P: number[] = [], V: number[] = [], C: number[] = [], N: number[] = [], X: number[] = [], c = new THREE.Color();
  for (const s of list) {
    const a = new THREE.Vector3(...s.a), b = new THREE.Vector3(...s.b), d = b.clone().sub(a).normalize(), ux = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), uz = d.clone().cross(ux); c.set(s.c);
    for (let k = 0; k < sheets; k++) {
      const th = k / sheets * Math.PI, e = ux.clone().multiplyScalar(Math.cos(th)).addScaledVector(uz, Math.sin(th)), r = (w: [number, number]) => 1 / Math.hypot(Math.cos(th) / w[0], Math.sin(th) / w[1]), n = d.clone().cross(e);
      const q = [a.clone().addScaledVector(e, -r(s.w0)), a.clone().addScaledVector(e, r(s.w0)), b.clone().addScaledVector(e, r(s.w1)), b.clone().addScaledVector(e, -r(s.w1))], uv = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
      for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i].toArray()); V.push(...uv[i]); C.push(c.r * s.i / sheets, c.g * s.i / sheets, c.b * s.i / sheets); N.push(...n.toArray()); X.push(s.ch ?? 0); }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['uv', V, 2], ['aC', C, 3], ['normal', N, 3], ['aX', X, 1]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const m = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uFx: U.uFx }, vertexShader: 'attribute vec3 aC; attribute float aX; uniform float uFx[8]; varying vec2 q; varying vec3 c,w,n; void main(){ q=uv; c=aC*uFx[int(aX+.5)]; w=(modelMatrix*vec4(position,1.)).xyz; n=normal; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 q; varying vec3 c,w,n; void main(){ float e=1.-q.x*q.x; e*=e; float f=abs(dot(normalize(cameraPosition-w),normalize(n))); float s=texture2D(uNoise,vec2(w.x*.05+w.z*.03,w.y*.035)+uTime*vec2(.006,.011)).r; float a=e*smoothstep(0.,.5,f)*smoothstep(0.,.04,q.y)*pow(1.-q.y,1.15)*mix(.45,1.3,s)*smoothstep(2.5,13.,distance(cameraPosition,w)); gl_FragColor=vec4(c*a,1.); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.name = 'shafts'; M.renderOrder = 7; M.layers.set(LAYER_NOENV); return M;
}
/** Drifting specks in a box. fall > 0 for snow-like drift, 0 for dust. */
export function createMotes(n: number, box: [number, number, number, number, number, number], color: string, size: number, i = 1) {
  const R = rng(5), p = new Float32Array(n * 3), s = new Float32Array(n); for (let k = 0; k < n; k++) { for (let a = 0; a < 3; a++) p[k * 3 + a] = R(); s[k] = R(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ ...ADD, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(color).multiplyScalar(i) }, lo: { value: new THREE.Vector3(box[0], box[1], box[2]) }, sz: { value: new THREE.Vector3(box[3] - box[0], box[4] - box[1], box[5] - box[2]) }, S: { value: size } }, vertexShader: 'attribute float aS; uniform float uTime,S; uniform vec3 lo,sz; varying float a; void main(){ vec3 q=fract(position+vec3(uTime*.006*(aS-.3),-uTime*.004*aS,uTime*.004)+.01*sin(uTime*.4+aS*40.)); vec3 w=lo+q*sz; vec4 v=viewMatrix*vec4(w,1.); a=(.35+.65*pow(.5+.5*sin(uTime*(.4+aS)+aS*60.),3.))*smoothstep(0.,.12,q.y)*smoothstep(1.,.85,q.y)*smoothstep(.6,2.5,-v.z); gl_Position=projectionMatrix*v; gl_PointSize=clamp(S*(.5+aS)*projectionMatrix[1][1]*400./-v.z,1.,14.); }', fragmentShader: `uniform vec3 c; varying float a; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c*a*max(0.,1.-r),1.); ${OUT_GLSL} }` });
  const M = new THREE.Points(g, m); M.frustumCulled = false; M.renderOrder = 8; M.layers.set(LAYER_NOENV); return M;
}
/** Streaks that follow the camera, so a few thousand fill any view. */
export function createRain(n: number, color: string) {
  const R = rng(9), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => R()), 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(color) } }, vertexShader: `attribute vec4 iP; uniform float uTime; varying float a; varying vec2 q; void main(){ vec3 B=vec3(34.,16.,34.); vec3 f=vec3(0.); f.xz=cameraPosition.xz; vec3 o=vec3(iP.x*B.x,-uTime*(15.+iP.w*5.)+iP.y*B.y,iP.z*B.z)+vec3(uTime*1.6,0.,0.); vec3 w; w.xz=f.xz+mod(o.xz-f.xz,B.xz)-B.xz*.5; w.y=mod(o.y,B.y)+max(0.,cameraPosition.y-9.); float L=.32+iP.w*.35; vec3 d=normalize(vec3(-.1,1.,0.)); vec3 P=w+d*position.y*L; vec3 s=normalize(cross(d,cameraPosition-w)); vec4 v=viewMatrix*vec4(P,1.); float z=-v.z; v.xyz+=(viewMatrix*vec4(s,0.)).xyz*position.x*max(.0035,z*.00042); q=position.xy; a=smoothstep(1.,4.,z)*(1.-smoothstep(16.,26.,z))*(.5+.5*iP.w); gl_Position=projectionMatrix*v; }`, fragmentShader: `uniform vec3 c; varying float a; varying vec2 q; void main(){ gl_FragColor=vec4(c,a*.3*sin(q.y*3.1416)); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 9; M.layers.set(LAYER_NOENV); return M;
}
export { FOG_GLSL, LAYER_NOMIRROR };
