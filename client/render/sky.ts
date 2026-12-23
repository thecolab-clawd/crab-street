// The sky: a gradient that knows where the sun is, and clouds lit once into a panorama. Sea, hills and glass all look at the
// same sky, which is what makes them belong together.
import * as THREE from 'three';
import { FINITE } from './finite.ts';
import { OUT_GLSL, U } from './util.ts';

export interface SkyOpts {
  zenith: string; mid: string; /** Horizon towards the sun, and with your back to it. */ horizon: string; away: string; ground: string;
  sun: THREE.Vector3; sunColor: string; sunI: number; glow: string; glowI: number; stars: number; aurora: number;
  cloud: { cover: number; lit: string; dark: string; cirrus: number; /** Kilometres to the lower deck. */ base: number; seed: number };
}
export interface Sky { mesh: THREE.Mesh; u: SkyU; /** Paint the clouds. Again after a lost context. */ bake(r: THREE.WebGLRenderer): void; dispose(): void }
export type SkyU = Record<string, { value: unknown }>;

/** skyBase: clear air. skyCloud: premultiplied cloud and its cover. skyAt: both, blurred by lod, for reflections. */
export const SKY_GLSL = /* glsl */`
uniform vec3 kZ,kM,kH,kA,kG,kS,kGl,kSd; uniform sampler2D uSky; uniform float kDrift;
vec3 skyBase(vec3 d){ float y=d.y; float az=dot(normalize(d.xz+1e-5),normalize(kSd.xz+1e-5)); vec3 H=mix(kA,kH,smoothstep(-.35,.97,az));
 vec3 c=mix(H,kM,1.-exp(-max(y,0.)*8.5)); c=mix(c,kZ,smoothstep(.08,.8,y)); c=mix(c,kG,smoothstep(-.02,-.3,y));
 float s=max(0.,dot(d,kSd)); return c+kGl*(.5*pow(s,7.)*exp(-max(0.,y)*4.5)+.4*pow(s,40.)+.9*pow(s,420.)); }
vec4 skyCloud(vec3 d,float lod){ return textureLod(uSky,vec2(atan(d.x,-d.z)*.1591549+.5+kDrift,sqrt(max(d.y,0.))),lod); }
vec3 skyAt(vec3 d,float lod){ vec4 k=skyCloud(d,lod); return skyBase(d)*(1.-k.a)+k.rgb; }`;

const CLOUD_FRAG = /* glsl */`
varying vec2 q; uniform sampler2D uNoise; uniform vec3 kCL,kCD; uniform vec4 kC; uniform float kPx; ${SKY_GLSL}
// p in kilometres on the cloud deck, fp the footprint of one texel there: every octave picks its own mip, so the horizon stays clean.
float n1(vec2 p,float f,float fp){ return textureLod(uNoise,p*f,max(0.,log2(fp*f*256.))).r; }
float n2(vec2 p,float f,float fp){ return textureLod(uNoise,p*f,max(0.,log2(fp*f*256.))).g; }
const mat2 R1=mat2(.8,.6,-.6,.8);
float dens(vec2 p,float fp){ float m=n1(p+kC.w*7.,.0062,fp); vec2 w=p+vec2(n1(p,.021,fp),n1(p+31.,.021,fp))*5.; vec2 r=R1*w;
 float b=1.-abs(n1(r*vec2(1.,1.6),.038,fp)*2.-1.); float n=n1(w*vec2(1.,1.5),.031,fp)*.42+b*.2+n1(r,.093,fp)*.22+n2(p,.16,fp)*.16;
 return clamp((n+(m-.5)*.75-(1.-kC.x))*3.4,0.,1.); }
float shell(float y,float h){ float R=6371.; return sqrt(R*R*y*y+2.*R*h+h*h)-R*y; }
void main(){ float a=(q.x-.5)*6.2831853,y=q.y*q.y,c=sqrt(1.-y*y); vec3 d=vec3(sin(a)*c,y,-cos(a)*c); vec2 g=normalize(kSd.xz+1e-5); float s=max(0.,dot(d,kSd)); vec3 sky=skyBase(d);
 vec3 rgb=vec3(0.); float al=0.;
 // High ice first: long fibres combed by the wind, bright because the sun still reaches them.
 { float t=shell(y,8.5); vec2 p=d.xz*t; float fp=t*kPx/sqrt(max(y,.02)); vec2 w=R1*p+n1(p,.006,fp)*vec2(26.,9.); float n=n1(w*vec2(.22,1.),.022,fp)*.6+n2(w*vec2(.12,1.),.03,fp)*.4; float k=smoothstep(.45,.95,n+(n1(p+90.,.004,fp)-.5)*.8)*kC.y; k*=exp(-t/170.); vec3 e=mix(sky*1.15,kCL*1.15,.55+.4*pow(s,4.)); rgb=e*k; al=k; }
 { float t=shell(y,kC.z); vec2 p=d.xz*t; float fp=t*kPx/sqrt(max(y,.012)),D=dens(p,fp); if(D>0.){ float sh=0.; for(int i=1;i<=6;i++) sh+=dens(p+g*float(i)*float(i)*.085,fp)*(.5+.18*float(i)); float T=exp(-sh*.95),thin=exp(-D*2.6);
   vec3 lit=kCL*(T*(1.05+1.6*pow(s,6.))+thin*(.25+1.5*pow(s,14.))); vec3 e=kCD*(.72+.5*thin)+mix(sky,kCD,.6)*.18+lit; float o=smoothstep(0.,.5,D)*(1.-.35*thin); float air=1.-exp(-t/62.); e=mix(e,sky,air*.92); o*=1.-air*.55; rgb=rgb*(1.-o)+e*o; al=al*(1.-o)+o; } }
 gl_FragColor=vec4(rgb,al); ${FINITE} }`;

const NIGHT_GLSL = /* glsl */`
uniform float kStar,kAur,uTime; uniform sampler2D uNoise; float sh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// One star per cell, never thinner than a pixel, so a moving camera cannot make them blink. Most are faint, a few are not.
vec3 stars(vec2 u,float px){ vec2 i=floor(u),f=fract(u)-.5; float h=sh(i); vec2 o=(vec2(sh(i+5.),sh(i+9.))-.5)*.7; float m=pow(sh(i+3.),22.)*5.+pow(sh(i+7.),4.)*.22+.015,r=length(f-o),w=max(px*.62,.006); float tw=1.+.22*sin(uTime*(2.+h*5.)+h*90.); return mix(vec3(1.,.82,.62),vec3(.7,.84,1.),sh(i+21.))*m*tw*step(.45,h)*exp(-r*r/(w*w)); }
vec3 night(vec3 d){ vec3 c=vec3(0.); if(d.y<=0.) return c; vec2 p=d.xz/(1.+d.y); float px=length(fwidth(p)); float ext=smoothstep(.0,.28,d.y);
 float b=dot(d,normalize(vec3(.62,-.34,.7))),band=exp(-b*b*22.); float dust=texture2D(uNoise,p*.9+.2).r,fine=texture2D(uNoise,p*3.1).g;
 if(kStar>0.){ c+=(stars(p*46.,px*46.)+stars(p*83.+17.,px*83.)*.6*(.4+1.4*band))*kStar*ext; float mw=band*smoothstep(.25,.85,dust*.65+fine*.35)*(1.-.75*smoothstep(.5,.75,texture2D(uNoise,p*1.7+.6).r)*exp(-b*b*160.)); c+=mix(vec3(.10,.11,.17),vec3(.2,.16,.15),dust)*mw*kStar*.55*ext; }
 if(kAur>0.&&d.z<.4){ // three curtains: a sharp lower hem, rays that lean on the same folds, green fading to violet
  float az=atan(d.x,-d.z); for(int i=0;i<3;i++){ float I=float(i); vec2 q=vec2(az*(.16+.03*I)+I*.37+uTime*.0012,I*.31+.1+uTime*.0004); float n=texture2D(uNoise,q).r,n3=texture2D(uNoise,q*vec2(3.1,1.)+.2).r; float hem=.075+.085*I+(n-.45)*.34+(n3-.5)*.035,e=d.y-hem; float fold=abs(texture2D(uNoise,q+vec2(.004,0.)).r-n)*30.;
   float ray=.7+.55*texture2D(uNoise,vec2(az*1.1+n*1.6+uTime*.003,I*.2+.05)).g+.22*texture2D(uNoise,vec2(az*3.1+n*3.,I*.3)).g; float body=smoothstep(-.012,.018,e)*exp(-max(e,0.)*(11.-2.*I)/ray); float on=smoothstep(.46,.74,texture2D(uNoise,vec2(az*.12+I*.41-uTime*.0008,.7)).r);
   c+=mix(mix(vec3(.12,.95,.42),vec3(.05,.62,.5),smoothstep(.0,.12,e)),vec3(.5,.1,.62),smoothstep(.1,.34,e))*body*ray*on*(.45+fold)*(1.-.2*I)*kAur*.2*smoothstep(.4,-.2,d.z); } }
 return c; }`;

export function createSky(o: SkyOpts, r: THREE.WebGLRenderer, size: number, disc = 0): Sky {
  const c = (h: string, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) });
  const rt = new THREE.WebGLRenderTarget(size, size / 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const u: SkyU = { kZ: c(o.zenith), kM: c(o.mid), kH: c(o.horizon), kA: c(o.away), kG: c(o.ground), kS: c(o.sunColor, o.sunI), kGl: c(o.glow, o.glowI), kSd: { value: o.sun.clone().normalize() }, uSky: { value: rt.texture }, kDrift: { value: 0 } };
  const bakeM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...u, uSky: { value: null }, uNoise: U.uNoise, kCL: c(o.cloud.lit), kCD: c(o.cloud.dark), kC: { value: new THREE.Vector4(o.cloud.cover, o.cloud.cirrus, o.cloud.base, o.cloud.seed) }, kPx: { value: 6.283 / size } }, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: CLOUD_FRAG });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeM), cam = new THREE.Camera(), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...u, uDisc: { value: disc }, uNoise: U.uNoise, uTime: U.uTime, kStar: { value: o.stars }, kAur: { value: o.aurora } }, vertexShader: 'varying vec3 w; void main(){ w=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }', fragmentShader: `varying vec3 w; uniform float uDisc; ${SKY_GLSL} ${NIGHT_GLSL}
void main(){ vec3 d=normalize(w); vec3 c=skyBase(d); ${o.stars || o.aurora ? 'c+=night(d);' : ''} vec4 k=vec4(0.); if(d.y>0.){ vec2 j=texture2D(uNoise,d.xz/(d.y+.2)*1.7).rg-.5; k=skyCloud(normalize(d+vec3(j.x,j.y*.4,-j.x)*.0035),0.); } c=c*(1.-k.a)+k.rgb; if(uDisc>0.){ float sd=max(0.,dot(d,kSd)),see=1.-k.a*.72; c+=kS*see*(smoothstep(uDisc-.000006,uDisc+.000012,sd)+.045*pow(sd,5200.)+.012*pow(sd,900.)); }
 gl_FragColor=vec4(c,1.); ${OUT_GLSL} }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.onBeforeRender = () => { u.kDrift.value = (U.uTime.value * .00006) % 1; };
  const bake = (g: THREE.WebGLRenderer) => { const old = g.getRenderTarget(), tm = g.toneMapping, au = g.shadowMap.autoUpdate; g.toneMapping = THREE.NoToneMapping; g.shadowMap.autoUpdate = false; g.setRenderTarget(rt); g.render(sc, cam); g.setRenderTarget(old); g.toneMapping = tm; g.shadowMap.autoUpdate = au; };
  bake(r); return { mesh, u, bake, dispose() { rt.dispose(); bakeM.dispose(); quad.geometry.dispose(); } };
}
