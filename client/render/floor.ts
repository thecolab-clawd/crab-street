// The ground: textured slab or planks, painted street art, analytic line markings (sharp at any distance), wear, puddles, rain
// rings, baked neon pools and a roughness-blurred planar reflection.
import * as THREE from 'three';
import { PITCH } from '../../shared/constants.ts';
import { U, texOf } from './util.ts';
import { layerArrays, layerId } from './layers.ts';
import { bake, type BakeLight } from './uber.ts';
import type { Preset } from './quality.ts';

export interface FloorOpts {
  kind: 'concrete' | 'timber' | 'boards'; rect: [number, number, number, number]; tint: string; line: string; paint: HTMLCanvasElement | null;
  /** How much paint has survived, 0..1. */ keep: number; rough: number; puddles: number; rain: number; reflect: number; lights: BakeLight[]; outer?: string;
}
/** Metres covered by the paint canvas, centred on the spot. */
export const PAINT = { w: 32, h: 18 };
export function createFloor(o: FloorOpts, p: Preset) {
  const [x0, z0, x1, z1] = o.rect, seg = p.detail ? .7 : 1.4, g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) / seg), Math.ceil((z1 - z0) / seg)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const glow = new Float32Array(g.attributes.position.count * 3); bake(g.attributes.position.array, g.attributes.normal.array, g.attributes.position.count, o.lights, glow); g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 3));
  const A = layerArrays(p.tex, p.aniso), paint = o.paint ? texOf(o.paint, true, false) : null; if (paint) paint.anisotropy = p.aniso;
  const m = new THREE.MeshStandardMaterial({ color: o.tint, roughness: o.rough, metalness: 0 });
  const uni = { uRain: { value: o.rain }, uPud: { value: o.puddles }, uKeep: { value: o.keep }, uReflect: { value: o.reflect } };
  const wood = o.kind !== 'concrete', f = (n: number) => n.toFixed(4);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni, { uLay: { value: A.map }, uLayN: { value: A.nrm }, uPaint: { value: paint }, uNoise: U.uNoise, uTime: U.uTime, uMirror: U.uMirror, uMirrorM: U.uMirrorM, uMirrorK: U.uMirrorK, uLine: { value: new THREE.Color(o.line) }, uOuter: { value: new THREE.Color(o.outer ?? o.tint) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGlow; varying vec3 vGlow, vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow; vWP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray uLay,uLayN; uniform sampler2D uNoise,uMirror; ${paint ? 'uniform sampler2D uPaint;' : ''} uniform mat4 uMirrorM; uniform float uMirrorK,uTime,uRain,uPud,uKeep,uReflect; uniform vec3 uLine,uOuter; varying vec3 vGlow,vWP;
float csPud; vec3 csNW; float csWet;
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ln(float d,float w){ float a=max(fwidth(d),.002); return 1.-smoothstep(w-a,w+a,abs(d)); }
float sdR(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
/** Expanding rings, one per cell, for rain on standing water. */
vec2 rings(vec2 p,float t){ vec2 n=vec2(0.); for(int k=0;k<2;k++){ float s=k==0?4.3:6.7; vec2 q=p*s+float(k)*7.3,c=floor(q); float h=hh(c+float(k)*19.),a=fract(t*(.9+h*.6)+h*7.); vec2 o=vec2(hh(c+3.1+floor(t*(.9+h*.6)+h*7.)),hh(c+8.7))*.5+.25,d=fract(q)-o; float r=length(d),w=(r-a*.42)*26.; n+=d/max(r,.01)*sin(w)*exp(-w*w*.12)*(1.-a); } return n; }`)
      .replace('#include <map_fragment>', `
vec2 P=vWP.xz; float edge=sdR(P,vec2(${f(PITCH.halfL)},${f(PITCH.halfW)}),${f(PITCH.cornerR)}); float inn=1.-smoothstep(-.02,.02,edge);
float na=texture2D(uNoise,P*.043).r, nb=texture2D(uNoise,P*.21+.3).g, nc=texture2D(uNoise,P*.013+.6).r, nd=texture2D(uNoise,P*.9).g;
${wood ? `
float BW=${o.kind === 'boards' ? '.16' : '.24'}; float pid=floor(P.y/BW),fv=fract(P.y/BW),h0=hh(vec2(pid,3.)),h1=hh(vec2(pid,11.)); vec2 uv=vec2(P.x*${o.kind === 'boards' ? '.42' : '.36'}+h0*7.,(floor(h1*8.)+fv)/8.);
vec2 gx=vec2(dFdx(P.x)*.4,dFdx(P.y)/BW/8.),gy=vec2(dFdy(P.x)*.4,dFdy(P.y)/BW/8.); vec4 T=textureGrad(uLay,vec3(uv,${layerId('planks')}),gx,gy); vec3 N=textureGrad(uLayN,vec3(uv,${layerId('planks')}),gx,gy).xyz*2.-1.;
float seg2=floor(P.x/3.1+h0*9.),ht=hh(vec2(pid,seg2)); float gapF=max(fwidth(P.y)/BW,.0005); T.rgb*=mix(.62,1.2,ht)*mix(vec3(1.),vec3(1.06,.98,.9),h1);
// close-range grain: long fibres that fade out before they get thinner than a pixel, silvering and checks in old timber
vec2 fw=vec2(length(vec2(dFdx(P.x),dFdy(P.x))),length(vec2(dFdx(P.y),dFdy(P.y)))); float nearF=1.-smoothstep(.0025,.011,fw.y); vec2 gp=vec2(P.x*.55+h0*13.,P.y*7.3+h1*9.); float gr=texture2D(uNoise,gp).g,gr2=texture2D(uNoise,gp*vec2(2.3,3.1)+.4).g; float fib=(gr*.6+gr2*.4-.45);
T.rgb*=1.+fib*nearF*.9; N.y+=(texture2D(uNoise,gp+vec2(0.,.012)).g-gr)*nearF*2.2; T.a*=1.+fib*nearF*.6; ${o.kind === 'timber' ? 'float chk=smoothstep(.60,.72,texture2D(uNoise,vec2(P.x*.21+h1*5.,P.y*3.9+h0*7.)).g)*nearF; T.rgb*=1.-.55*chk;' : ''}
float gw=${o.kind === 'boards' ? '.012' : '.03'}*(.6+.8*h1),ge=min(fv,1.-fv); float gap=1.-smoothstep(gw-gapF*.5,gw+gapF*.8,ge); gap*=min(1.,gw*2./gapF); N.y+=(fv<.5?-1.:1.)*exp(-ge*${o.kind === 'boards' ? '60.' : '26.'})*.35*(1.-smoothstep(.2,.6,gapF));` : `
vec2 uv=P/3.6,uw=mat2(.8,.6,-.6,.8)*P/2.3; vec4 T=mix(texture(uLay,vec3(uv,${layerId('concrete')})),texture(uLay,vec3(uw,${layerId('concrete')})),smoothstep(.35,.65,na)); vec3 N=mix(texture(uLayN,vec3(uv,${layerId('concrete')})).xyz,texture(uLayN,vec3(uw,${layerId('concrete')})).xyz,smoothstep(.35,.65,na))*2.-1.;
vec2 jt=abs(fract(P/vec2(5.,4.25)+.5)-.5)*vec2(5.,4.25); float jn=min(jt.x,jt.y),ja=max(fwidth(jn),.004); float joint=1.-smoothstep(.012,.012+ja*1.5,jn); T.rgb*=1.-joint*.6;
// close-range aggregate: sand and stone chips showing where the surface has rubbed off, and the pinholes between them
float px=length(fwidth(P)); float nearF=1.-smoothstep(.004,.016,px); float ag=texture2D(uNoise,P*3.1).g,sg=texture2D(uNoise,P*7.9+.3).g,st=texture2D(uNoise,P*1.9+.7).b; T.rgb*=1.+((ag-.45)*.5+(sg-.45)*.55)*nearF; float chip=smoothstep(.2,.07,st)*step(.5,hh(floor(P*9.)))*nearF; T.rgb=mix(T.rgb,T.rgb*1.5+.04,chip*.5); T.rgb*=1.-.6*smoothstep(.68,.8,sg)*nearF; N.xy+=(vec2(texture2D(uNoise,P*3.1+vec2(.004,0.)).g,texture2D(uNoise,P*3.1+vec2(0.,.004)).g)-ag)*nearF*2.4;
float gap=0.;`}
vec3 base=mix(uOuter,diffuse,inn)*T.rgb*mix(.72,1.2,na)*mix(.86,1.1,nb);
// what paint is left: worn along the middle channel and in front of goal, where everyone plays
float traffic=exp(-dot(P*vec2(.11,.26),P*vec2(.11,.26)))*.16+exp(-dot(vec2(abs(P.x)-12.,P.y)*.42,vec2(abs(P.x)-12.,P.y)*.42))*.2;
float wear=nb*.6+nd*.28+na*.24-traffic; float left=smoothstep(.62-uKeep*.5-.07,.62-uKeep*.5+.09,wear);
${paint ? `vec4 art=texture2D(uPaint,P/vec2(${f(PAINT.w)},-${f(PAINT.h)})+.5); base=mix(base,art.rgb*mix(.72,1.1,T.g)*mix(.85,1.1,na),art.a*mix(.35,1.,left)*inn);` : ''}
float ax=abs(P.x),L=0.; L=max(L,ln(P.x,.045)); L=max(L,ln(length(P)-2.4,.045)); L=max(L,1.-smoothstep(.15,.17,length(P))); L=max(L,ln(edge+.32,.045));
float bd=sdR(vec2(ax-${f(PITCH.halfL)},P.y),vec2(4.,3.7),.9); L=max(L,ln(bd,.045)*step(ax,${f(PITCH.halfL - .3)})); L=max(L,1.-smoothstep(.1,.12,length(vec2(ax-${f(PITCH.halfL - 5.4)},P.y))));
float arc=length(vec2(ax-${f(PITCH.halfL - 4)},P.y))-1.5; L=max(L,ln(arc,.04)*step(ax,${f(PITCH.halfL - 4)})); L*=inn;
base=mix(base,uLine*mix(.75,1.05,T.g),L*mix(.42,1.,left)); { float th=left*max(L,inn*.8); vec2 e=vec2(dFdx(th),dFdy(th)); float rim=clamp((e.x-e.y)*1.6,-1.,1.)*(1.-smoothstep(.004,.02,length(fwidth(P)))); base*=1.+rim*.35; } base*=1.-.86*gap;
csPud=0.; csWet=uPud>0.?.5:0.;
if(uPud>0.){ float pn=nc*.62+na*.5; csPud=smoothstep(.0,.02,pn-(1.02-uPud*.62)); csPud=max(csPud,${wood ? '0.' : 'joint*.4'}); csWet=mix(.35,1.,smoothstep(-.12,.0,pn-(1.02-uPud*.62))); base*=mix(1.,.62,csWet)*mix(1.,.78,csPud); float lip=smoothstep(.0,.06,csPud)*smoothstep(.55,.06,csPud); base=mix(base,base*1.12,lip*.35); }
diffuseColor.rgb=base;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness*T.a*mix(.72,1.2,nb); roughnessFactor*=mix(1.,.8,L*left)*(1.+gap); ${o.kind === 'boards' ? 'roughnessFactor*=mix(.8,1.25,na);' : ''} roughnessFactor=clamp(mix(mix(roughnessFactor,.3,csWet*step(.001,uPud)*.75),.035,csPud),.03,1.);`)
      .replace('#include <normal_fragment_maps>', `{ N.xy*=${o.kind === 'boards' ? '.4' : '.8'}*(1.-csPud); vec2 rp=vec2(0.); if(uRain>0.) rp=rings(P,uTime)*uRain*mix(.08,.34,csPud)*(1.-smoothstep(.012,.05,length(fwidth(P)))); if(csPud>0.) rp+=(texture2D(uNoise,P*.31+uTime*.02).rg-.5)*.03*csPud; csNW=normalize(vec3(N.x*.55+rp.x,1.,-N.y*.55+rp.y)); float far=1.-smoothstep(18.,60.,length(vViewPosition)); csNW=normalize(mix(vec3(0.,1.,0.),csNW,mix(.35,1.,far))); normal=normalize((viewMatrix*vec4(csNW,0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vGlow;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if(uMirrorK>0.){ vec4 q=uMirrorM*vec4(vWP.x,0.,vWP.z,1.); vec2 u=q.xy/q.w+csNW.xz*vec2(.06,.09); float l=roughnessFactor*${wood ? '7.5' : '9.'},k=.0011*exp2(l*.92); vec3 c=vec3(0.); float rr=hh(gl_FragCoord.xy)*6.28;
 for(int i=0;i<6;i++){ float a=rr+float(i)*1.047,r=k*(.35+.65*fract(float(i)*.618)); c+=min(textureLod(uMirror,u+vec2(cos(a),sin(a)*1.8)*r,max(0.,l-.7)).rgb,vec3(7.)); } c/=6.;
 float nv=saturate(dot(normal,normalize(vViewPosition))),F=mix(${wood ? '.055' : '.07'},1.,pow(1.-nv,${wood ? '3.6' : '3.2'})); F*=mix(1.,.34,smoothstep(.05,.75,roughnessFactor));
 reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,c*F*uReflect,uMirrorK); }`);
  };
  m.customProgramCacheKey = () => `cs-floor-${o.kind}-${!!paint}`;
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'floor';
  return { mesh, uni, dispose() { g.dispose(); m.dispose(); paint?.dispose(); } };
}

/** Soft dark ovals under players and ball. Carries low where shadows are coarse, and just grounds feet elsewhere. */
export function createBlobs(strength: number) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { k: { value: strength } }, vertexShader: 'varying vec2 q; varying float a; void main(){ q=uv*2.-1.; a=instanceMatrix[1][1]; mat4 M=instanceMatrix; M[1][1]=1.; gl_Position=projectionMatrix*modelViewMatrix*M*vec4(position,1.); }', fragmentShader: 'uniform float k; varying vec2 q; varying float a; void main(){ float r=1.-min(1.,length(q)); gl_FragColor=vec4(0.,0.,.01,r*r*(3.-2.*r)*k*a);\n#include <colorspace_fragment>\n }' });
  const I = new THREE.InstancedMesh(g, m, 16); I.count = 0; I.frustumCulled = false; I.renderOrder = 2; I.layers.set(4); const M = new THREE.Matrix4();
  return { mesh: I, begin() { I.count = 0; }, add(x: number, y: number, z: number, r: number) { if (I.count >= 16) return; const f = Math.max(0, 1 - y / 2.4), s = r * (1 + y * .5); M.makeScale(s * 2, f, s * 2).setPosition(x, .012, z); I.setMatrixAt(I.count++, M); }, end() { I.instanceMatrix.needsUpdate = true; } };
}
