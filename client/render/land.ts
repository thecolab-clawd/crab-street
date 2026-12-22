// Hills, shoreline, bush and the houses under it, at true scale. Height is ridged noise with gullies; the shader decides what grows
// where, and the air takes the colour away with distance.
import * as THREE from 'three';
import { FAR_GLSL } from './far.ts';
import { SKY_GLSL, type Sky } from './sky.ts';
import { OUT_GLSL, U, canvas, clamp, lerp, rng, smooth, texOf } from './util.ts';

const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function vnoise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x: number, y: number, n: number) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * vnoise(x, y); const t = x * 1.62 - y * 1.18; y = x * 1.18 + y * 1.62 + 9.7; x = t + 3.1; a *= .5; } return s; };
/** Azimuths in degrees, 0 dead ahead (-z), positive to the right. */
export interface Range { az: [number, number]; r: [number, number]; /** Crest height by azimuth, 0..1 across the range. */ h: [number, number][]; rough: number; seed: number; bush: number; cols: number; rows: number }
const crest = (h: [number, number][], u: number) => { for (let i = 1; i < h.length; i++) if (u <= h[i][0]) return lerp(h[i - 1][1], h[i][1], smooth(h[i - 1][0], h[i][0], u)); return h[h.length - 1][1]; };
/** How far the shoreline wanders in and out at this bearing. */
const shore = (g: Range, az: number) => 1 + (fbm(az * Math.PI / 20 + g.seed, 1, 3) - .45) * .22;
export function groundAt(g: Range, az: number, r: number, sea: number) {
  const u = (az - g.az[0]) / (g.az[1] - g.az[0]), a = az * Math.PI / 180, wob = shore(g, az), t = clamp((r / wob - g.r[0]) / (g.r[1] - g.r[0])), x = Math.sin(a) * r, z = -Math.cos(a) * r, s = 5.2 / (g.r[1] - g.r[0]), q = x * s + g.seed * 13, p = z * s;
  const rid = 1 - Math.abs(fbm(q * 1.3, p * 1.3, 5) * 2 - 1), body = smooth(0, .62, t) * (1 - smooth(.72, 1.05, t) * .7), H = crest(g.h, u) * smooth(0, .06, u) * smooth(1, .94, u);
  return sea - 2 + Math.min(1, t * 26) * 3.4 + H * body * (1 - g.rough + g.rough * (rid * 1.15 + (fbm(q * 4, p * 4, 4) - .47) * .7) * (1 - .55 * smooth(.45, .8, t)));
}
export interface LandOpts { ranges: Range[]; sea: number; sunCol: string; sunI: number; amb: string; ambI: number; /** Visibility in metres. */ haze: number; low: boolean; grass: string; bushC: string; rock: string; town?: { range: number; az: [number, number]; n: number; lit: number }; trees?: { range: number; az: [number, number]; n: number; up: number }[] }

const LIT = /* glsl */`uniform vec3 uSunC,uAmb; uniform float uAir; vec3 air(vec3 c,vec3 w){ vec3 r=w-cameraPosition; float D=length(r); r/=D; float low=exp(-max(0.,w.y)*.012); return mix(c,skyBase(normalize(vec3(r.x,max(.008,r.y*.6),r.z))),1.-exp(-D*uAir*(1.+.5*low))); }`;
export function createLand(sky: Sky, o: LandOpts) {
  const P: number[] = [], N: number[] = [], K: number[] = [], I: number[] = [], root = new THREE.Group(), junk: { dispose(): void }[] = [], lights: [number, number, number][] = [];
  const u = { ...sky.u, uNoise: U.uNoise, uSunC: { value: new THREE.Color(o.sunCol).multiplyScalar(o.sunI) }, uAmb: { value: new THREE.Color(o.amb).multiplyScalar(o.ambI) }, uAir: { value: 1 / o.haze }, uGr: { value: new THREE.Color(o.grass) }, uBu: { value: new THREE.Color(o.bushC) }, uRo: { value: new THREE.Color(o.rock) } };
  for (const g of o.ranges) {
    const nc = Math.round(g.cols * (o.low ? .4 : .85)), nr = Math.round(g.rows * (o.low ? .5 : .82)), b = P.length / 3, e = (g.r[1] - g.r[0]) * .004;
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= nc; i++) { const az = lerp(g.az[0], g.az[1], i / nc), r = (g.r[0] + (g.r[1] - g.r[0]) * Math.pow(j / nr, 1.5)) * shore(g, az), a = az * Math.PI / 180, y = groundAt(g, az, r, o.sea), da = e / r * 57.3, dx = (groundAt(g, az + da, r, o.sea) - y) / e, dr = (groundAt(g, az, r + e, o.sea) - y) / e, c = Math.cos(a), s = Math.sin(a), n = new THREE.Vector3(-(dx * c + dr * s), 1, -(dx * s - dr * c)).normalize(); P.push(s * r, y, -c * r); N.push(n.x, n.y, n.z); K.push(g.bush, (g.r[1] - g.r[0]) / 1400); }
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { const q = b + j * (nc + 1) + i; I.push(q, q + 1, q + nc + 2, q, q + nc + 2, q + nc + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec2 aK; varying vec3 w,n; varying vec2 k; ${FAR_GLSL} void main(){ w=position; n=normal; k=aK; gl_Position=farClip(w); }`, fragmentShader: `varying vec3 w,n; varying vec2 k; uniform sampler2D uNoise; uniform vec3 uGr,uBu,uRo; ${SKY_GLSL} ${LIT}
void main(){ vec3 N=normalize(n); vec2 p=w.xz/max(1.,k.y); float a=texture2D(uNoise,p*.00093).r,b=texture2D(uNoise,p*.0041+.3).g; vec3 c1=texture2D(uNoise,p*.0052+w.y*.004).rgb,c2=texture2D(uNoise,p*.017+w.y*.011).rgb; float alt=w.y-(${o.sea.toFixed(1)});
 // bush holds the gullies and the lee; wind keeps the tops in tussock; rock where nothing can hang on
 float bu=smoothstep(.36,.56,a*.55+b*.35+(1.-N.y)*.75+(k.x-.5)*.8-smoothstep(120.,330.,alt/max(1.,k.y*.6))*.35); vec3 al=mix(uGr*mix(.7,1.25,c1.r)*mix(.85,1.1,c2.g),uBu*mix(.35,1.55,c2.g)*mix(.7,1.2,c1.g),bu); al=mix(al,uRo*mix(.7,1.2,c2.g),smoothstep(.74,.6,N.y+(c2.g-.5)*.16)*.8); al=mix(al,uRo*.8,smoothstep(3.4,1.6,alt+c2.g*2.)); al*=mix(.35,1.,smoothstep(.4,1.5,alt));
 N=normalize(N+vec3(c2.r-.45,0.,c2.g-.45)*mix(.35,1.5,bu)+vec3(c1.g-.45,0.,c1.r-.45)*mix(.3,.9,bu)); float nl=max(0.,dot(N,normalize(kSd+vec3(0.,.12,0.)))); vec3 v=normalize(cameraPosition-w); float back=pow(max(0.,-dot(v,kSd)),4.)*pow(1.-max(0.,dot(N,v)),2.);
 vec3 c=al*(uSunC*(nl+back*.35)+uAmb*(.55+.45*N.y)); gl_FragColor=vec4(air(c,w),1.); ${OUT_GLSL} }` });
  const land = new THREE.Mesh(g, m); land.frustumCulled = false; land.renderOrder = -4; root.add(land);

  if (o.trees?.length) {
    // Real foliage is a cloud of clumps, each lit from above, so that is how the cards are painted: shade in red, cover in alpha.
    const R = rng(19), C = canvas(1024, 256, x => { const clump = (cx: number, cy: number, r: number, n: number) => { for (let i = 0; i < n; i++) { const a = R.r(0, 6.28), d = Math.sqrt(R()) * r, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * .72, l = clamp(.38 + (cy - py) / r * .42 + R.r(-.16, .16)) * 255 | 0; x.fillStyle = `rgb(${l},${l},${l})`; x.beginPath(); x.ellipse(px, py, R.r(2, 5.5), R.r(1.5, 3.5), R.r(0, 3), 0, 7); x.fill(); } }, trunk = (cx: number, y0: number, y1: number, w: number, lean = 0) => { x.strokeStyle = '#2c2c2c'; x.lineWidth = w; x.beginPath(); x.moveTo(cx, y0); x.quadraticCurveTo(cx, (y0 + y1) / 2, cx + lean, y1); x.stroke(); };
      trunk(120, 256, 150, 11, 18); for (let i = 0; i < 17; i++) clump(R.r(40, 226), R.r(70, 160) - Math.abs(R.r(-20, 20)), R.r(20, 38), 120); // macrocarpa, combed by the wind
      for (let i = 0; i < 15; i++) { const t = i / 14; clump(384 + R.r(-12, 12), 30 + t * 205, 14 + t * 52, 100); } trunk(384, 256, 220, 10); // shelter-belt pine
      for (let i = 0; i < 22; i++) clump(640 + R.r(-104, 104), 210 - Math.pow(R(), 1.5) * 130, R.r(18, 36), 95); clump(640, 236, 100, 260); // low coastal bush
      for (const [cx, h] of [[850, 60], [905, 24], [960, 84]]) { trunk(cx, 256, h + 14, 6, R.r(-5, 5)); for (let i = 0; i < 90; i++) { const a = R.r(-3.5, .35), l = R.r(18, 44); x.strokeStyle = `rgb(${[0, 0, 0].map(() => 90 + (-Math.sin(a) * 90 | 0)).join()})`; x.lineWidth = 2.2; x.beginPath(); x.moveTo(cx, h + 14); x.quadraticCurveTo(cx + Math.cos(a) * l * .6, h + 14 + Math.sin(a) * l * .8, cx + Math.cos(a) * l, h + 14 + Math.sin(a) * l * .6 + 9); x.stroke(); } } }); // cabbage trees
    const t = texOf(C, false, false), A: number[] = [], B: number[] = []; t.anisotropy = 4; junk.push(t);
    for (const s of o.trees) { const q = o.ranges[s.range]; for (let i = 0; i < s.n * (o.low ? .4 : 1); i++) { // groves, not confetti
      let az = R.r(...s.az), k = 0; while (vnoise(az * .9 + 40, 3) < .45 && k++ < 6) az = R.r(...s.az); const r = (q.r[0] + (q.r[1] - q.r[0]) * (.034 + Math.pow(R(), 2.2) * s.up)) * shore(q, az), a = az * Math.PI / 180, kind = R.chance(.6) ? 2 : R.chance(.72) ? 0 : R.chance(.4) ? 1 : 3, h = [10, 13, 6, 7][kind] * R.r(.7, 1.3); A.push(Math.sin(a) * r, groundAt(q, az, r, o.sea) - h * .06, -Math.cos(a) * r, h); B.push(kind, R.r(.7, 1.25), R.chance(.5) ? 1 : -1); } }
    const q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), G = new THREE.InstancedBufferGeometry(); G.index = q.index; G.setAttribute('position', q.attributes.position); G.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); G.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 3)); G.instanceCount = A.length / 4;
    const M = new THREE.ShaderMaterial({ uniforms: { ...u, uT: { value: t } }, vertexShader: `attribute vec4 iA; attribute vec3 iB; varying vec2 q; varying vec3 w,n; varying float k; ${FAR_GLSL} void main(){ vec2 d=normalize(iA.xz-cameraPosition.xz); vec3 X=vec3(-d.y,0.,d.x); w=iA.xyz+X*position.x*iA.w*1.05+vec3(0.,position.y*iA.w,0.); q=vec2((iB.x+.5+position.x*iB.z*.98)*.25,position.y); n=normalize(X*position.x*2.2+vec3(0.,position.y*1.4-.2,0.)-vec3(d.x,0.,d.y)*.7); k=iB.y; gl_Position=farClip(w); }`, fragmentShader: `varying vec2 q; varying vec3 w,n; varying float k; uniform sampler2D uT; uniform vec3 uBu; ${SKY_GLSL} ${LIT} void main(){ vec4 t=texture2D(uT,q); if(t.a<.42) discard; float l=t.r/max(t.a,.5); vec3 N=normalize(n),v=normalize(cameraPosition-w); float nl=max(0.,dot(N,kSd)*.8+.2),back=pow(max(0.,-dot(v,kSd)),6.)*l; vec3 c=uBu*k*(.6+2.*l)*(uSunC*(nl*l+back*.5)+uAmb*(.4+.6*l)); gl_FragColor=vec4(air(c,w),1.); ${OUT_GLSL} }` });
    const T = new THREE.Mesh(G, M); T.frustumCulled = false; T.renderOrder = -3; root.add(T);
  }
  if (o.town) {
    const R = rng(61), q = o.ranges[o.town.range], G = { P: [] as number[], N: [] as number[], C: [] as number[] }, c = new THREE.Color();
    for (let i = 0; i < o.town.n; i++) { const az = R.r(...o.town.az), r = (q.r[0] + (q.r[1] - q.r[0]) * (.04 + Math.pow(R(), 1.6) * .16)) * shore(q, az), a = az * Math.PI / 180, X = Math.sin(a) * r, Z = -Math.cos(a) * r, y = groundAt(q, az, r, o.sea) - .6, big = R.chance(.12), w = big ? R.r(18, 36) : R.r(8, 14), d = big ? R.r(12, 18) : R.r(7, 10), h = big ? R.r(5, 8) : R.r(3.2, 4.2), rh = big ? 2 : R.r(1.8, 2.8), t = a + R.r(-.5, .5) + (R.chance(.4) ? 1.57 : 0), cs = Math.cos(t), sn = Math.sin(t);
      const wall = R.pick(['#e8e2d2', '#d8cdb4', '#c9d2d0', '#e6d9b0', '#b8c4b4', '#dfe3e2']), roof = R.pick(['#7a3228', '#4a5a52', '#8a8f92', '#35424c', '#94452f']); const V = (x: number, Y: number, z: number) => [X + x * cs + z * sn, y + Y, Z - x * sn + z * cs], quad = (A: number[], B: number[], D: number[], E: number[], k: string) => { const n = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).cross(new THREE.Vector3(E[0] - A[0], E[1] - A[1], E[2] - A[2])).normalize(); c.set(k); for (const p of [A, B, D, A, D, E]) { G.P.push(...p); G.N.push(n.x, n.y, n.z); G.C.push(c.r, c.g, c.b); } };
      const x = w / 2, z = d / 2, e = .5; quad(V(-x, 0, z), V(x, 0, z), V(x, h, z), V(-x, h, z), wall); quad(V(x, 0, -z), V(-x, 0, -z), V(-x, h, -z), V(x, h, -z), wall); quad(V(x, 0, z), V(x, 0, -z), V(x, h, -z), V(x, h, z), wall); quad(V(-x, 0, -z), V(-x, 0, z), V(-x, h, z), V(-x, h, -z), wall); quad(V(-x - e, h, z + e), V(x + e, h, z + e), V(x - z * .5, h + rh, 0), V(-x + z * .5, h + rh, 0), roof); quad(V(x + e, h, -z - e), V(-x - e, h, -z - e), V(-x + z * .5, h + rh, 0), V(x - z * .5, h + rh, 0), roof); quad(V(x + e, h, z + e), V(x + e, h, -z - e), V(x - z * .5, h + rh, 0), V(x - z * .5, h + rh, 0), roof); quad(V(-x - e, h, -z - e), V(-x - e, h, z + e), V(-x + z * .5, h + rh, 0), V(-x + z * .5, h + rh, 0), roof);
      if (R.chance(o.town.lit)) lights.push([X, y + 2.4, Z]); }
    const H = new THREE.BufferGeometry(); H.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); H.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); H.setAttribute('aC', new THREE.Float32BufferAttribute(G.C, 3));
    const M = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec3 aC; varying vec3 w,n,c; ${FAR_GLSL} void main(){ w=position; n=normal; c=aC; gl_Position=farClip(w); }`, fragmentShader: `varying vec3 w,n,c; ${SKY_GLSL} ${LIT} void main(){ vec3 N=normalize(n); vec3 k=c*.8*(uSunC*max(0.,dot(N,kSd))+uAmb*(.7+.3*N.y)); gl_FragColor=vec4(air(k,w),1.); ${OUT_GLSL} }` });
    const T = new THREE.Mesh(H, M); T.frustumCulled = false; T.renderOrder = -4; root.add(T);
  }
  return { root, lights, dispose() { junk.forEach(j => j.dispose()); } };
}
