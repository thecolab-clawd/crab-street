// Open water. The tile holds real slopes and their squares, so whatever a pixel can no longer resolve becomes roughness
// instead of noise: calm sparkle nearby, one long soft sun path far away, and nothing to alias in between.
import * as THREE from 'three';
import { FAR_GLSL } from './far.ts';
import { mirrorCamera } from './mirror.ts';
import { SKY_GLSL, type Sky } from './sky.ts';
import { LAYER_SEA, OUT_GLSL, U, canvas, rng, texOf, type Ctx } from './util.ts';

let tile: THREE.DataTexture | null = null;
/** Periodic patch of wind sea travelling along +x. RG slope (4 sigma), B squared slope, A height. */
function waveTile() {
  if (tile) return tile; const N = 256, R = rng(31), sx = new Float32Array(N * N), sy = new Float32Array(N * N), hh = new Float32Array(N * N), used = new Set<string>();
  const sin = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i / 4096 * 2 * Math.PI));
  for (let i = 0; i < 64; i++) {
    const k = 2.2 * Math.pow(22, Math.pow(i / 63, .85)), th = (R() + R() + R() - 1.5) * 1.15, a = Math.round(k * Math.cos(th)), b = Math.round(k * Math.sin(th)), id = `${a},${b}`; if ((!a && !b) || used.has(id)) continue; used.add(id);
    const K = Math.hypot(a, b), s = Math.pow(K, -.28) * R.r(.6, 1.2), ph = R.i(4096), da = s * a / K, db = s * b / K, ah = s / K;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = ((a * x + b * y) * 16 + ph) & 4095, o = y * N + x, c = sin[(p + 1024) & 4095]; sx[o] += da * c; sy[o] += db * c; hh[o] += ah * sin[p]; }
  }
  let v = 0, hv = 0; for (let i = 0; i < N * N; i++) { v += sx[i] ** 2 + sy[i] ** 2; hv += hh[i] ** 2; } const q = 1 / Math.sqrt(v / N / N), qh = 1 / Math.sqrt(hv / N / N), d = new Uint8Array(N * N * 4), e = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let i = 0; i < N * N; i++) { const a = sx[i] * q, b = sy[i] * q; d[i * 4] = e(a / 8 + .5); d[i * 4 + 1] = e(b / 8 + .5); d[i * 4 + 2] = e((a * a + b * b) / 16); d[i * 4 + 3] = e(hh[i] * qh / 8 + .5); }
  tile = new THREE.DataTexture(d, N, N); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.magFilter = THREE.LinearFilter; tile.minFilter = THREE.LinearMipmapLinearFilter; tile.generateMipmaps = true; tile.anisotropy = 8; tile.needsUpdate = true; return tile;
}
export interface SeaOpts {
  y: number; /** Light coming back out of the water, and of its shallows. */ deep: string; shallow: string; /** Root mean square slope: .08 sheltered, .15 breezy. */ wind: number; swell: number; seg: number;
  /** Metres until the haze has taken two thirds of the colour. */ haze: number; lamps?: { p: [number, number, number]; c: string; i: number }[];
  /** White where water meets things: painted from above in metres. */ foam?: (x: Ctx) => void; /** Size of the reflection buffer against the screen, 0 for none. */ mirror: number;
}
/** Window the foam map covers: x, z, width, depth. */
const FM = [-72, -72, 144, 108];
export interface Sea { mesh: THREE.Mesh; /** Draw the reflections. Run before the frame. */ pre(r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.PerspectiveCamera): void; dispose(): void }
export function createSea(sky: Sky, o: SeaOpts): Sea {
  // Vertices crowd round the set and run out to twenty kilometres, where the edge is the horizon.
  const g = new THREE.PlaneGeometry(2, 2, o.seg, o.seg).rotateX(-Math.PI / 2), a = g.attributes.position, f = (v: number) => Math.sign(v) * 34 * (Math.exp(Math.abs(v) * 6.4) - 1); for (let i = 0; i < a.count; i++) a.setXYZ(i, f(a.getX(i)), 0, f(a.getZ(i)));
  const lamps = o.lamps ?? [], n = lamps.length, foam = o.foam ? texOf(canvas(1024, 768, x => { x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 768); x.filter = 'blur(5px)'; x.scale(1024 / FM[2], 768 / FM[3]); x.translate(-FM[0], -FM[1]); o.foam!(x); }), false, false) : null;
  const rt = o.mirror ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null, cam = new THREE.PerspectiveCamera(), M = new THREE.Matrix4(), size = new THREE.Vector2();
  const m = new THREE.ShaderMaterial({
    uniforms: { ...sky.u, uW: { value: waveTile() }, uNoise: U.uNoise, uTime: U.uTime, uDeep: { value: new THREE.Color(o.deep) }, uShal: { value: new THREE.Color(o.shallow) }, uWind: { value: o.wind }, uSwell: { value: o.swell }, uHaze: { value: 1 / o.haze }, uFoam: { value: foam }, uRefl: { value: rt?.texture ?? null }, uReflM: { value: M }, uLP: { value: lamps.map(l => new THREE.Vector3(...l.p)) }, uLC: { value: lamps.map(l => new THREE.Color(l.c).multiplyScalar(l.i)) } },
    vertexShader: `uniform float uTime,uSwell; varying vec3 w; varying vec2 sw; varying float hg; ${FAR_GLSL}
void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; vec2 q=p.xz; float far=exp(-length(q)*.006),h=0.; vec2 s=vec2(0.); vec3 D[3]; D[0]=vec3(.92,.39,.23); D[1]=vec3(.55,.83,.37); D[2]=vec3(-.2,.98,.61);
 for(int i=0;i<3;i++){ float k=D[i].z,A=uSwell*(.6/float(i+1)),ph=dot(D[i].xy,q)*k-uTime*sqrt(9.8*k)*.8+float(i)*2.1; h+=A*sin(ph); s+=D[i].xy*A*k*cos(ph); } p.y+=h*far; sw=s*far; hg=h*far; w=p; gl_Position=farClip(p); }`,
    fragmentShader: `varying vec3 w; varying vec2 sw; varying float hg; uniform sampler2D uW,uNoise,uFoam,uRefl; uniform mat4 uReflM; uniform float uTime,uWind,uHaze,uSwell; uniform vec3 uDeep,uShal; ${n ? `uniform vec3 uLP[${n}],uLC[${n}];` : ''} ${SKY_GLSL}
/** One octave of sea: two copies crossing, so the pattern boils rather than slides. */
void oct(vec2 p,float L,float an,float v,float a,inout vec2 s,inout float var,inout float h){ for(int i=0;i<2;i++){ float t=an+(i==0?.38:-.44),c=cos(t),n=sin(t); mat2 R=mat2(c,-n,n,c); vec2 q=R*p; q.x-=uTime*v*(i==0?1.:.83); vec4 T=texture2D(uW,q/(i==0?L:L*1.37)+float(i)*.31); vec2 g=(T.xy-.50196)*8.; s+=(g*R)*a*.7071; var+=max(0.,T.z*16.-dot(g,g))*a*a*.25; h+=(T.w-.5)*a*L; } }
/** Chance that a facet leans just enough to throw a light at the eye. Slope space, so paths stretch by themselves. */
float glint(vec3 L,vec3 v,vec2 s,float var){ vec3 H=normalize(L+v); vec2 q=H.xz/max(H.y,.05)-s; float S=2.*var; return exp(-dot(q,q)/S)/(3.14159*S*pow(max(H.y,.3),4.))*(.02+.98*pow(1.-max(0.,dot(H,v)),5.)); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
/** One facet per cell. Cells are a few pixels across at any distance and fixed to the water, each lit for a moment with probability P. */
float spark(vec2 p,float k,float P){ vec2 f=max(abs(dFdx(p))+abs(dFdy(p)),vec2(1e-4)),c=exp2(ceil(log2(f*2.*k))),u=p/c,i=floor(u); float h=h2(mod(i,4096.)+c*3.1),ph=uTime*(9.+7.*h)+h*61.,n=floor(ph); vec2 o=vec2(h2(mod(i,4096.)+n*1.7+3.),h2(mod(i,4096.)+n*2.3+11.))*.6+.2,r=(fract(u)-o)*c/f; return step(h2(mod(i,4096.)+n*.73+27.),P)*exp(-dot(r,r)*1.5/k)*sin(fract(ph)*3.1416); }
void main(){ vec3 v=cameraPosition-w; float D=length(v); v/=D; vec2 p=w.xz,s=sw; float var=.0011,h=0.;
 // gusts: ruffled lanes and slicks a few boat-lengths wide are what give open water its size
 float gu=texture2D(uNoise,p*vec2(.0041,.0083)+uTime*vec2(.0011,.0004)).r*.65+texture2D(uNoise,p*vec2(.017,.031)-uTime*.002).r*.35; float g=mix(.42,1.45,smoothstep(.22,.72,gu))*uWind;
 oct(p,37.,.35,2.3,.42*uWind,s,var,h); oct(p,9.3,.1,1.5,.62*g,s,var,h); oct(p,2.35,.6,.75,.66*g,s,var,h);
 // two long swells from different weather, too long for the tile: they are what lifts and drops the whole harbour
 float a1=dot(p,vec2(.17,.985))*.21-uTime*1.15+texture2D(uNoise,p*.003).r*5.,a2=dot(p,vec2(-.78,.63))*.37-uTime*1.5+texture2D(uNoise,p*.005+.4).r*4.,fd=exp(-D*.0035)*uSwell*2.6; s+=(vec2(.17,.985)*cos(a1)*.24+vec2(-.78,.63)*cos(a2)*.17)*fd; h+=(sin(a1)*1.1+sin(a2)*.6)*fd;
 vec3 N=normalize(vec3(-s.x,1.,-s.y)); float nv=max(dot(N,v),.0),sg=sqrt(var); float F=.02+.98*pow(1.-max(nv,sg*.55),5.)/(1.+4.*sg);
 vec3 R=reflect(-v,N); R.y=abs(R.y)+sg*.75*(1.-nv); R=normalize(R); vec3 sky=skyAt(R,clamp(log2(1.+sg*170.),0.,7.));
 ${rt ? `{ vec4 q=uReflM*vec4(w.x,w.y-hg,w.z,1.); vec2 u=q.xy/q.w,j=vec2(-s.x*.055,-s.y*.16-abs(s.y)*.02); vec4 r=vec4(0.); float sm=sg*.11+.002; for(int i=0;i<4;i++){ float k=float(i)/3.; r+=textureLod(uRefl,u+j*(1.+.25*k)+vec2(0.,-sm*k*1.6),min(5.,sg*26.)*k); } r*=.25; sky=mix(sky,r.rgb/max(r.a,.02),clamp(r.a,0.,1.)); }` : ''}
 float lift=clamp(h*.5+hg*1.1,-.4,.6); vec3 body=mix(uDeep,uShal,clamp(.32+lift+dot(s,normalize(kSd.xz))*-1.2,0.,1.)); vec3 c=mix(body*(.35+.65*skyBase(vec3(0.,1.,0.)).b*2.),sky,F);
 if(kSd.y>0.){ // the sun path: a dim sheen, and on it hundreds of separate facets that each catch the sun for a few frames
  vec3 L=normalize(kSd),H=normalize(L+v); vec2 q=H.xz/max(H.y,.05)-s,az=normalize(kSd.xz+1e-5); float dist=smoothstep(60.,2600.,D); q=vec2(dot(q,az),dot(q,vec2(-az.y,az.x))*(1.+1.5*dist)); float P=exp(-dot(q,q)/(2.*(var+.0022))); float side=max(0.,abs(dot(H.xz/max(H.y,.05),vec2(-az.y,az.x)))-.06); P*=exp(-side*side/.012);
  float lane=texture2D(uNoise,p*vec2(.0063,.031)+uTime*.0016).g*.6+texture2D(uNoise,p*vec2(.0011,.0072)-uTime*.0007).g*.4; P*=mix(1.,smoothstep(.3,.68,lane)*1.35,.35+.5*dist); float cl=1.-skyCloud(kSd,3.).a*.5,hz1=exp(-D*uHaze*1.6);
  c+=kS*cl*hz1*(P*mix(.075,.05,dist)+(spark(p,1.,P*.9)*.5+spark(p+7.3,1.7,P*.7)*.6)*mix(1.,.5,dist)); }
 ${n ? `for(int i=0;i<${n};i++){ vec3 L=uLP[i]-w; float d=length(L); c+=uLC[i]*min(glint(L/d,v,s,var+.002)*.02/max(nv,.1),5.)/(1.+d*d*.0016); }` : ''}
 ${foam ? `{ vec2 u=(p-vec2(${FM[0]}.,${FM[1]}.))/vec2(${FM[2]}.,${FM[3]}.); float m=all(lessThan(abs(u-.5),vec2(.5)))?texture2D(uFoam,vec2(u.x,1.-u.y)).r:0.; if(m>.01){ float a=texture2D(uNoise,p*.23+s*.12+uTime*.006).b,b=texture2D(uNoise,p*.61-s*.1-uTime*.009).b,z=texture2D(uNoise,p*1.9).g; float lace=1.-smoothstep(.0,.42,min(a,b*1.15)); float k=smoothstep(.86,1.16,m*1.05+lace*.55+z*.25+lift*.5+.12*sin(uTime*.9+p.x*.6)); k=max(k,smoothstep(.6,.85,m+z*.35-lace*.12+lift*.2)*.9); float day=clamp(skyBase(vec3(0.,1.,0.)).b*3.,.12,1.); c=mix(c,sky*.3+vec3(.62,.66,.66)*day,k*.72); } }` : ''}
 float air=1.-exp(-D*uHaze); vec3 hz=skyBase(normalize(vec3(-v.x,.006,-v.z))); c=mix(c,hz,air); gl_FragColor=vec4(c,1.); ${OUT_GLSL} }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.position.y = o.y; mesh.frustumCulled = false; mesh.renderOrder = -5;
  return {
    mesh,
    pre(r, s, c) {
      if (!rt) return; r.getDrawingBufferSize(size); const W = Math.max(64, size.x * o.mirror | 0), H = Math.max(64, size.y * o.mirror | 0); if (rt.width !== W || rt.height !== H) rt.setSize(W, H);
      mirrorCamera(c, cam, o.y, M); cam.layers.set(LAYER_SEA); const old = r.getRenderTarget(), au = r.shadowMap.autoUpdate, al = r.getClearAlpha(), k = U.uMirrorK.value; U.uMirrorK.value = 0; r.shadowMap.autoUpdate = false; r.setClearAlpha(0); r.setRenderTarget(rt); r.clear(); r.render(s, cam); r.setRenderTarget(old); r.setClearAlpha(al); r.shadowMap.autoUpdate = au; U.uMirrorK.value = k;
    },
    dispose() { rt?.dispose(); foam?.dispose(); },
  };
}
