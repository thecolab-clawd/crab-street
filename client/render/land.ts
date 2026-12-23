// Hills, shoreline, bush and the houses under it, at true scale. Height is ridged noise with gullies; the shader decides what grows
// where, and the air takes the colour away with distance.
import * as THREE from 'three';
import { FAR_GLSL } from './far.ts';
import { SKY_GLSL, type Sky } from './sky.ts';
import { CELLS, cellsOf, treeMesh, type Tree } from './trees.ts';
import { OUT_GLSL, U, clamp, lerp, rng, smooth, wedges } from './util.ts';

const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function vnoise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x: number, y: number, n: number) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * vnoise(x, y); const t = x * 1.62 - y * 1.18; y = x * 1.18 + y * 1.62 + 9.7; x = t + 3.1; a *= .5; } return s; };
/** Azimuths in degrees, 0 dead ahead (-z), positive to the right. */
export interface Range { az: [number, number]; r: [number, number]; /** Crest height by azimuth, 0..1 across the range. */ h: [number, number][]; rough: number; seed: number; bush: number; cols: number; rows: number }
const crest = (h: [number, number][], u: number) => { for (let i = 1; i < h.length; i++) if (u <= h[i][0]) return lerp(h[i - 1][1], h[i][1], smooth(h[i - 1][0], h[i][0], u)); return h[h.length - 1][1]; };
/** How far the shoreline wanders in and out at this bearing. */
const shore = (g: Range, az: number) => 1 + (fbm(az * Math.PI / 20 + g.seed, 1, 3) - .45) * .22 + (fbm(az * .9 + g.seed * 3.7, 4, 4) - .47) * .045;
export function groundAt(g: Range, az: number, r: number, sea: number) {
  const u = (az - g.az[0]) / (g.az[1] - g.az[0]), a = az * Math.PI / 180, wob = shore(g, az), t = clamp((r / wob - g.r[0]) / (g.r[1] - g.r[0])), x = Math.sin(a) * r, z = -Math.cos(a) * r, s = 5.2 / (g.r[1] - g.r[0]), q = x * s + g.seed * 13, p = z * s;
  const rid = 1 - Math.abs(fbm(q * 1.3, p * 1.3, 5) * 2 - 1), body = smooth(0, .62, t) * (1 - smooth(.72, 1.05, t) * .7), H = crest(g.h, u) * smooth(0, .06, u) * smooth(1, .94, u);
  // Up from the water: a shelf of rock and shingle, then a bank that is waist high here and a small cliff there.
  const m = (r / wob - g.r[0]) * 1600 / (g.r[1] - g.r[0]), cliff = smooth(.44, .66, fbm(az * .55 + g.seed * 5, 7, 3)) * 7 + 1.2 + fbm(az * 3.1, g.seed + 3, 2) * 1.6;
  const ends = smooth(.004, .05, u + (fbm(m * .021, g.seed, 2) - .5) * .05) * smooth(.998, .97, u); // a point of land runs down into the water, it is not sawn off
  return sea - 2 + (smooth(-4, 20, m) * 2.9 + smooth(12, 30, m) * cliff) * ends + H * body * (1 - g.rough + g.rough * (rid * 1.15 + (.6 - Math.abs(fbm(q * 4, p * 4, 4) * 2 - 1)) * .55) * (1 - .55 * smooth(.45, .8, t)));
}
export interface LandOpts { ranges: Range[]; sea: number; sunCol: string; sunI: number; amb: string; ambI: number; /** Visibility in metres. */ haze: number; low: boolean; grass: string; bushC: string; rock: string; town?: { range: number; az: [number, number]; n: number; lit: number }; trees?: { range: number; az: [number, number]; n: number; up: number; /** Stand them on the crest instead of the shore. */ ridge?: boolean }[] }

const LIT = /* glsl */`uniform vec3 uSunC,uAmb; uniform float uAir; vec3 air(vec3 c,vec3 w){ vec3 r=w-cameraPosition; float D=length(r); r/=D; float low=exp(-max(0.,w.y)*.012); float s=max(0.,dot(r,kSd)); return mix(c,skyBase(normalize(vec3(r.x,max(.008,r.y*.6),r.z))),1.-exp(-D*uAir*(1.+.5*low+1.5*s*s*s*s))); }`;
export function createLand(sky: Sky, o: LandOpts) {
  const P: number[] = [], N: number[] = [], K: number[] = [], I: number[] = [], root = new THREE.Group(), junk: { dispose(): void }[] = [], lights: [number, number, number][] = [];
  const u = { ...sky.u, uNoise: U.uNoise, uSunC: { value: new THREE.Color(o.sunCol).multiplyScalar(o.sunI) }, uAmb: { value: new THREE.Color(o.amb).multiplyScalar(o.ambI) }, uAir: { value: 1 / o.haze }, uGr: { value: new THREE.Color(o.grass) }, uBu: { value: new THREE.Color(o.bushC) }, uRo: { value: new THREE.Color(o.rock) } };
  for (const g of o.ranges) {
    const nc = Math.round(g.cols * (o.low ? .3 : .85)), nr = Math.round(g.rows * (o.low ? .4 : .82)), b = P.length / 3, e = (g.r[1] - g.r[0]) * .004;
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= nc; i++) { const az = lerp(g.az[0], g.az[1], i / nc), r = (g.r[0] + (g.r[1] - g.r[0]) * Math.pow(j / nr, 1.5)) * shore(g, az), a = az * Math.PI / 180, y = groundAt(g, az, r, o.sea), da = e / r * 57.3, dx = (groundAt(g, az + da, r, o.sea) - y) / e, dr = (groundAt(g, az, r + e, o.sea) - y) / e, c = Math.cos(a), s = Math.sin(a), n = new THREE.Vector3(-(dx * c + dr * s), 1, -(dx * s - dr * c)).normalize(); P.push(s * r, y, -c * r); N.push(n.x, n.y, n.z); K.push(g.bush, (g.r[1] - g.r[0]) / 1400); }
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { const q = b + j * (nc + 1) + i; I.push(q, q + 1, q + nc + 2, q, q + nc + 2, q + nc + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec2 aK; varying vec3 w,n; varying vec2 k; ${FAR_GLSL} void main(){ w=position; n=normal; k=aK; gl_Position=farClip(w); }`, fragmentShader: `varying vec3 w,n; varying vec2 k; uniform sampler2D uNoise; uniform vec3 uGr,uBu,uRo; ${SKY_GLSL} ${LIT}
void main(){ vec3 N=normalize(n); vec2 p=w.xz/max(1.,k.y); float a=texture2D(uNoise,p*.00093).r,b=texture2D(uNoise,p*.0041+.3).g; vec3 c1=texture2D(uNoise,p*.0052+w.y*.004).rgb,c2=texture2D(uNoise,p*.017+w.y*.011).rgb; float alt=w.y-(${o.sea.toFixed(1)});
 // bush holds the gullies and the lee; wind keeps the tops in tussock; rock where nothing can hang on
 vec3 c3=texture2D(uNoise,p*.061+w.y*.043).rgb; float bu=smoothstep(.43,.5,a*.5+b*.3+(c2.g-.5)*.22+(c3.g-.5)*.12+.06+(1.-N.y)*.75+(k.x-.5)*.8-smoothstep(120.,330.,alt/max(1.,k.y*.6))*.35); vec3 al=mix(uGr*mix(.7,1.25,c1.r)*mix(.85,1.1,c2.g),uBu*mix(.35,1.55,c2.g)*mix(.7,1.2,c1.g),bu); al=mix(al,uRo*mix(.7,1.2,c2.g),smoothstep(.72,.64,N.y+(c2.g-.5)*.16)*.8); float px=length(fwidth(p)),near=1.-smoothstep(3.,14.,px); float scr=smoothstep(.56,.63,c3.g*.6+c2.r*.4)*(1.-bu)*near; al=mix(al,uBu*mix(.6,1.3,c3.r),scr*.8); al*=mix(1.,mix(.55,1.35,smoothstep(.3,.7,c3.g)),bu*near); al=mix(al,uRo*.8,smoothstep(3.4,1.6,alt+c2.g*2.)); al*=mix(.35,1.,smoothstep(.4,1.5,alt));
 N=normalize(N+vec3(c2.r-.45,0.,c2.g-.45)*mix(.35,1.5,bu)+vec3(c1.g-.45,0.,c1.r-.45)*mix(.3,.9,bu)); float nl=max(0.,dot(N,normalize(kSd+vec3(0.,.12,0.)))); vec3 v=normalize(cameraPosition-w); float back=pow(max(0.,-dot(v,kSd)),4.)*pow(1.-max(0.,dot(N,v)),2.);
 vec3 c=al*(uSunC*(nl+back*.35)+uAmb*(.55+.45*N.y)); gl_FragColor=vec4(air(c,w),1.); ${OUT_GLSL} }` });
  for (const q of wedges(g)) { const land = new THREE.Mesh(q, m); land.renderOrder = -4; root.add(land); }

  if (o.trees?.length) {
    // Nobody scatters trees evenly: they stand in shelter belts across the paddocks, in clumps by the water, on their own by a gate, with scrub filling the banks.
    const R = rng(19), L: Tree[] = [], put = (q: Range, az: number, r: number, cell: number, k = 1) => { const a = az * Math.PI / 180, h = R.r(...CELLS[cell].h) * k; L.push({ x: Math.sin(a) * r, y: groundAt(q, az, r, o.sea) - h * .055, z: -Math.cos(a) * r, cell, h, shade: R.r(.78, 1.18), flip: CELLS[cell].kind !== 'cypress' && R.chance(.5) }); };
    const C = { cy: cellsOf('cypress'), pine: cellsOf('pine'), nor: cellsOf('norfolk'), belt: cellsOf('belt'), bush: cellsOf('bush'), cab: cellsOf('cabbage'), scrub: cellsOf('scrub') }, deg = (m: number, r: number) => m / r * 57.3;
    for (const s of o.trees) { const q = o.ranges[s.range], D = q.r[1] - q.r[0], n = s.n * (o.low ? .35 : 1) | 0, at = (az: number, t: number) => (q.r[0] + D * t) * shore(q, az);
      for (let i = 0; i < n;) {
        const az = R.r(...s.az), kind = R(), t = s.ridge ? R.r(.5, .7) : .02 + Math.pow(R(), 1.7) * s.up, r = at(az, t);
        if (s.ridge ? kind < .5 : kind < .2) { const m = 3 + R.i(s.ridge ? 3 : 5), run = R.r(-.5, .5), cell = R.pick(C.belt); for (let k = 0; k < m; k++, i++) put(q, az + deg(k * 15, r), r + k * run * 14, R.chance(.8) ? cell : R.pick(C.cy), R.r(.85, 1.1)); }
        else if (kind < .52) { const m = 3 + R.i(7), sp = R.pick([C.cy, C.cy, C.pine, C.bush]); for (let k = 0; k < m; k++, i++) put(q, az + deg(R.r(-1, 1) * R.r(4, 26), r), r + R.r(-24, 24), R.chance(.75) ? R.pick(sp) : R.pick(C.bush), R.r(.6, 1.05)); for (let k = 0; k < 3; k++) put(q, az + deg(R.r(-26, 26), r), r - R.r(8, 26), R.pick(C.scrub)); }
        else if (kind < .56 && t < .12 && !s.ridge) { const m = 2 + R.i(4); for (let k = 0; k < m; k++, i++) put(q, az + deg(k * 17, r), r + R.r(-3, 3), C.nor[0], R.r(.7, 1)); }
        else if (kind < .8) { const m = 2 + R.i(5); for (let k = 0; k < m; k++, i++) put(q, az + deg(R.r(-20, 20), r), r + R.r(-10, 10), R.chance(.3) ? R.pick(C.bush) : R.pick(C.scrub), R.r(.7, 1.3)); }
        else { put(q, az, r, R.pick(R.chance(.5) ? C.cy : R.chance(.5) ? C.cab : C.pine), R.r(.7, 1)); put(q, az + deg(R.r(-6, 6), r), r - 6, R.pick(C.scrub)); i++; } }
      // the bank above the tide line: never bare
      if (!s.ridge) for (let az = s.az[0] - 3; az < s.az[1] + 2; az += deg(o.low ? 26 : 9, q.r[0]) * R.r(.5, 1.5)) if (vnoise(az * 1.7 + 9, 2) > .4) put(q, az, at(az, R.r(24, 46) / D), R.pick(R.chance(.8) ? C.scrub : C.bush), R.r(.7, 1.25)); }
    root.add(treeMesh(L, o.low ? 96 : 256, u, { far: FAR_GLSL, sky: SKY_GLSL, lit: LIT, out: OUT_GLSL }));
  }
  if (o.town) {
    const R = rng(61), q = o.ranges[o.town.range], G = { P: [] as number[], N: [] as number[], C: [] as number[], W: [] as number[] }, c = new THREE.Color();
    for (let i = 0; i < o.town.n; i++) { const az = R.r(...o.town.az), r = (q.r[0] + (q.r[1] - q.r[0]) * (.04 + Math.pow(R(), 1.6) * .16)) * shore(q, az), a = az * Math.PI / 180, X = Math.sin(a) * r, Z = -Math.cos(a) * r, y = groundAt(q, az, r, o.sea) - .6, big = R.chance(.12), w = big ? R.r(18, 36) : R.r(8, 14), d = big ? R.r(12, 18) : R.r(7, 10), h = big ? R.r(5, 8) : R.r(3.2, 4.2), rh = big ? 2 : R.r(1.8, 2.8), t = a + R.r(-.5, .5) + (R.chance(.4) ? 1.57 : 0), cs = Math.cos(t), sn = Math.sin(t);
      const wall = R.pick(['#e8e2d2', '#d8cdb4', '#c9d2d0', '#e6d9b0', '#b8c4b4', '#dfe3e2']), roof = R.pick(['#7a3228', '#4a5a52', '#8a8f92', '#35424c', '#94452f']); const V = (x: number, Y: number, z: number) => [X + x * cs + z * sn, y + Y, Z - x * sn + z * cs], quad = (A: number[], B: number[], D: number[], E: number[], k: string) => { const n = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).cross(new THREE.Vector3(E[0] - A[0], E[1] - A[1], E[2] - A[2])).normalize(); c.set(k); const L = Math.hypot(B[0] - A[0], B[2] - A[2]), T = E[1] - A[1], uv = [[0, 0], [L, 0], [L, T], [0, 0], [L, T], [0, T]]; [A, B, D, A, D, E].forEach((p, i) => { G.P.push(...p); G.N.push(n.x, n.y, n.z); G.C.push(c.r, c.g, c.b); G.W.push(uv[i][0], uv[i][1], k === wall ? L : 0); }); };
      const x = w / 2, z = d / 2, e = .5; quad(V(-x, 0, z), V(x, 0, z), V(x, h, z), V(-x, h, z), wall); quad(V(x, 0, -z), V(-x, 0, -z), V(-x, h, -z), V(x, h, -z), wall); quad(V(x, 0, z), V(x, 0, -z), V(x, h, -z), V(x, h, z), wall); quad(V(-x, 0, -z), V(-x, 0, z), V(-x, h, z), V(-x, h, -z), wall); quad(V(-x - e, h, z + e), V(x + e, h, z + e), V(x - z * .5, h + rh, 0), V(-x + z * .5, h + rh, 0), roof); quad(V(x + e, h, -z - e), V(-x - e, h, -z - e), V(-x + z * .5, h + rh, 0), V(x - z * .5, h + rh, 0), roof); quad(V(x + e, h, z + e), V(x + e, h, -z - e), V(x - z * .5, h + rh, 0), V(x - z * .5, h + rh, 0), roof); quad(V(-x - e, h, -z - e), V(-x - e, h, z + e), V(-x + z * .5, h + rh, 0), V(-x + z * .5, h + rh, 0), roof);
      if (R.chance(o.town.lit)) lights.push([X, y + 2.4, Z]); }
    const H = new THREE.BufferGeometry(); H.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); H.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); H.setAttribute('aC', new THREE.Float32BufferAttribute(G.C, 3)); H.setAttribute('aW', new THREE.Float32BufferAttribute(G.W, 3));
    const M = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec3 aC,aW; varying vec3 w,n,c,t; ${FAR_GLSL} void main(){ w=position; n=normal; c=aC; t=aW; gl_Position=farClip(w); }`, fragmentShader: `varying vec3 w,n,c,t; ${SKY_GLSL} ${LIT} void main(){ vec3 N=normalize(n),q=c; if(t.z>.5){ float B=t.z/max(1.,floor(t.z/2.9)),x=t.x/B,a=max(.02,fwidth(x)),b=max(.02,fwidth(t.y)),m=abs(fract(x)-.5); q=mix(q,vec3(.045,.055,.065),(1.-smoothstep(.2-a*.5,.2+a*.5,m))*smoothstep(1.5-b*.5,1.5+b*.5,t.y)*(1.-smoothstep(2.65-b*.5,2.65+b*.5,t.y))); q*=mix(.7,1.,smoothstep(0.,1.3,t.y)); } vec3 k=q*.8*(uSunC*max(0.,dot(N,kSd))+uAmb*(.7+.3*N.y)); gl_FragColor=vec4(air(k,w),1.); ${OUT_GLSL} }` });
    const T = new THREE.Mesh(H, M); T.frustumCulled = false; T.renderOrder = -4; root.add(T);
  }
  return { root, lights, dispose() { junk.forEach(j => j.dispose()); } };
}
