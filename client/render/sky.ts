// Sky dome, sea, and the lit-window shaders for everything beyond the court.
import * as THREE from 'three';
import { FOG_GLSL, OUT_GLSL, U, rng, type Rng } from './util.ts';

export interface SkyOpts { zenith: string; mid: string; horizon: string; ground: string; sun: THREE.Vector3; sunColor: string; sunI: number; glow: string; glowI: number; cloud: number; cloudLit: string; cloudDark: string; stars: number; aurora: number }
const SKY_GLSL = /* glsl */`
uniform vec3 kZ,kM,kH,kG,kS,kGl,kCL,kCD,kSd; uniform float kCloud,kStar,kAur; uniform sampler2D uNoise; uniform float uTime;
float sh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 skyBase(vec3 d){ float y=d.y; vec3 c=mix(kH,kM,smoothstep(0.,.22,y)); c=mix(c,kZ,smoothstep(.12,.75,y)); c=mix(c,kG,smoothstep(.0,-.12,y));
 float s=max(0.,dot(d,kSd)); vec2 h=normalize(d.xz+1e-4),g=normalize(kSd.xz+1e-4); float az=.5+.5*dot(h,g); c+=kGl*(pow(az,5.)*exp(-abs(y-.02)*6.)+.35*pow(s,18.)); return c; }
vec3 skyFull(vec3 d){ vec3 c=skyBase(d); float y=max(d.y,0.);
 if(kStar>0.&&d.y>0.){ vec3 a=abs(d); vec2 u=d.xz/(1.+d.y)*70.; vec2 i=floor(u),f=fract(u)-.5; float h=sh(i); vec2 o=vec2(sh(i+5.),sh(i+9.))-.5; float r=length(f-o*.7); float st=smoothstep(.93,1.,h)*smoothstep(.11,.0,r)*(.7+.3*sin(uTime*(1.+h*3.)+h*90.)); float mw=texture2D(uNoise,d.xz*.35+.2).r*exp(-pow((d.x*.6+d.z*.5-.1)*3.2,2.)); c+=vec3(.75,.86,1.)*st*kStar*2.4*smoothstep(0.,.2,y); c+=vec3(.16,.17,.28)*mw*mw*kStar*.6; }
 if(kAur>0.&&d.y>0.&&d.z<.35){ float az=atan(d.x,-d.z); vec3 a=vec3(0.); for(int i=0;i<3;i++){ float I=float(i),n=texture2D(uNoise,vec2(az*.13+I*.37+uTime*.0015,I*.31+.1)).r; float e=y-(.09+.12*I+(n-.5)*.42); float body=smoothstep(-.014,.022,e)*exp(-max(e,0.)*(6.5-I)); float ray=.25+1.2*pow(texture2D(uNoise,vec2(az*1.4+n*.8+uTime*.004,I*.2+.05)).g,1.6); float on=smoothstep(.28,.6,texture2D(uNoise,vec2(az*.09+I*.41-uTime*.001,.7)).r); a+=mix(vec3(.08,1.,.45),vec3(.62,.12,.75),smoothstep(.02,.26,e))*body*ray*on*(1.-I*.22); } c+=a*kAur*.24*smoothstep(.35,-.25,d.z)*smoothstep(.0,.05,y); }
 if(kCloud>0.&&d.y>.0){ vec2 p=d.xz/(d.y+.16); float n=texture2D(uNoise,p*vec2(.035,.075)+uTime*.0006).r*.62+texture2D(uNoise,p*vec2(.11,.2)-uTime*.001).r*.38+texture2D(uNoise,p*.6).g*.12; float k=smoothstep(1.02-kCloud,1.22-kCloud,n); float lit=smoothstep(1.35-kCloud,1.-kCloud,n); float s=pow(max(0.,dot(d,kSd)),3.); c=mix(c,mix(kCD,kCL,clamp(lit*.75+s*.6,0.,1.)),k*smoothstep(.0,.1,d.y)*.88); }
 return c; }`;
function skyUniforms(o: SkyOpts) {
  const c = (h: string, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) });
  return { kZ: c(o.zenith), kM: c(o.mid), kH: c(o.horizon), kG: c(o.ground), kS: c(o.sunColor, o.sunI), kGl: c(o.glow, o.glowI), kCL: c(o.cloudLit), kCD: c(o.cloudDark), kSd: { value: o.sun.clone().normalize() }, kCloud: { value: o.cloud }, kStar: { value: o.stars }, kAur: { value: o.aurora }, uNoise: U.uNoise, uTime: U.uTime };
}
export function createSky(o: SkyOpts, disc = 0) {
  const u = { ...skyUniforms(o), uDisc: { value: disc } };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 w; void main(){ w=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }', fragmentShader: `varying vec3 w; uniform float uDisc; ${SKY_GLSL} void main(){ vec3 d=normalize(w); vec3 c=skyFull(d); float s=dot(d,kSd); if(uDisc>0.) c+=kS*smoothstep(uDisc,uDisc+.00012,s); gl_FragColor=vec4(c,1.); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); M.frustumCulled = false; M.renderOrder = -10; return M;
}

/** Open water at height y. Swell in the vertices, chop in the normal, sky by reflection, glitter from the sun. */
export function createSea(o: SkyOpts, y: number, deep: string, shallow: string, seg: number, lamps: { p: [number, number, number]; c: string; i: number }[] = []) {
  const g = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), f = (v: number) => Math.sign(v) * (Math.abs(v) * 40 + Math.pow(Math.abs(v), 4) * 460); a.setXYZ(i, f(x), 0, f(z)); }
  const n = Math.max(1, lamps.length), lp = Array.from({ length: n }, (_, i) => new THREE.Vector3(...(lamps[i]?.p ?? [0, 0, 0]))), lc = Array.from({ length: n }, (_, i) => new THREE.Color(lamps[i]?.c ?? '#000').multiplyScalar(lamps[i]?.i ?? 0));
  const m = new THREE.ShaderMaterial({ uniforms: { ...skyUniforms(o), uFog: U.uFog, uDeep: { value: new THREE.Color(deep) }, uShal: { value: new THREE.Color(shallow) }, uLP: { value: lp }, uLC: { value: lc } },
    vertexShader: `uniform float uTime; varying vec3 w; varying float hgt; void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; vec3 q=p; float k=0.; vec2 D[4]; D[0]=vec2(.8,.6); D[1]=vec2(-.5,.86); D[2]=vec2(.2,-.98); D[3]=vec2(.96,-.28); for(int i=0;i<4;i++){ float f=.32*pow(1.62,float(i)),A=.13/pow(1.5,float(i)),ph=dot(D[i],q.xz)*f+uTime*(.7+float(i)*.32); p.y+=A*sin(ph); p.xz+=D[i]*A*.8*cos(ph); k+=A*sin(ph); } hgt=k; w=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec3 w; varying float hgt; uniform vec3 uDeep,uShal,uLP[${n}],uLC[${n}]; ${FOG_GLSL} ${SKY_GLSL}
vec2 nn(vec2 p){ return texture2D(uNoise,p).rg-.45; }
void main(){ vec3 v=cameraPosition-w; float D=length(v); v/=D; vec2 p=w.xz; float t=uTime; float e=1./(1.+D*.012);
 vec2 s=nn(p*.021+t*vec2(.004,.006))*.3+nn(p*.067-t*vec2(.011,.005)).yx*.42+nn(p*.19+t*vec2(.02,-.017))*.42*e+nn(p*.53-t*.05)*.26*e*e;
 s*=.62/(1.+D*.006); vec3 N=normalize(vec3(s.x,1.,s.y)); float nv=max(.02,dot(N,v)); float F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(-v,N); R.y=abs(R.y)+.015; R=normalize(R);
 vec3 sky=skyBase(R); vec3 c=mix(mix(uDeep,uShal,clamp(hgt*1.6+.35+s.x*.5,0.,1.)),sky,clamp(F*1.05,0.,1.));
 float sp=max(0.,dot(R,kSd)); c+=kS*(pow(sp,900.)*.9+pow(sp,90.)*.035)*smoothstep(-.02,.08,kSd.y+.05);
 for(int i=0;i<${n};i++){ vec3 L=uLP[i]-w; float d=length(L); c+=uLC[i]*pow(max(0.,dot(R,L/d)),120.)*1.8/(1.+d*.06); }
 float fo=texture2D(uNoise,p*.09+t*.006).g*texture2D(uNoise,p*.31-t*.01).g; c+=(sky*.4+.08)*smoothstep(.42,.6,fo+hgt*.28)*.3*e*e*e;
 gl_FragColor=vec4(csFog(c,D*.55),1.); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.position.y = y; M.frustumCulled = false; return M;
}

/** Far buildings: boxes with a procedural window grid that melts to its average before it can shimmer. */
export interface Tower { x: number; z: number; w: number; d: number; h: number; y0: number; c: string; lit: number }
export function createCity(list: Tower[], warm = '#ffc27a', cool = '#a9d4ff', power = 1.5) {
  const P: number[] = [], N: number[] = [], T: number[] = [], C: number[] = [], I: number[] = [], c = new THREE.Color();
  list.forEach((b, k) => { c.set(b.c); const g = new THREE.BoxGeometry(b.w, b.h, b.d).translate(b.x, b.y0 + b.h / 2, b.z), o = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < 24; i++) { const f = i >> 2, side = f < 2 ? b.d : b.w; T.push(g.attributes.uv.getX(i) * side, g.attributes.uv.getY(i) * b.h, k * 1.37, f === 2 || f === 3 ? -1 : b.lit); C.push(c.r, c.g, c.b); } for (const i of g.index!.array) I.push(i + o); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 4)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ uniforms: { uFog: U.uFog, uW: { value: new THREE.Color(warm).multiplyScalar(power) }, uC: { value: new THREE.Color(cool).multiplyScalar(power) }, uTime: U.uTime }, vertexShader: 'attribute vec4 aT; attribute vec3 aC; varying vec4 t; varying vec3 c,w,n; void main(){ t=aT; c=aC; n=normal; w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: `varying vec4 t; varying vec3 c,w,n; uniform vec3 uW,uC; uniform float uTime; ${FOG_GLSL} float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){ vec3 k=c*(.75+.25*n.z+.12*n.x); if(t.w>=0.){ vec2 s=vec2(1.25+fract(t.z)*.9,2.7),u=t.xy/s,i=floor(u),f=fract(u); vec2 a=fwidth(u); float md=clamp(max(a.x,a.y)*1.6-.25,0.,1.); vec2 q=smoothstep(vec2(.14,.24)-a,vec2(.14,.24)+a,f)*smoothstep(vec2(.86,.84)+a,vec2(.86,.84)-a,f); float r=h(vec3(i,t.z)),fl=h(vec3(i.y,t.z,3.)),on=step(1.-t.w*(fl>.72?2.1:.75),r); vec3 L=mix(uW,uC,step(.8,h(vec3(i.yx,t.z+4.))))*(.12+.8*pow(h(vec3(i,t.z+9.)),1.7)); vec3 win=mix(vec3(.012,.02,.035),L,on); k=mix(mix(k,win,q.x*q.y),k*.55+(uW*.7+uC*.3)*t.w*.26,md); }
 gl_FragColor=vec4(csFog(k,distance(cameraPosition,w)*1.25),1.); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; return M;
}

/** Windows you can see into: one quad each, a ray-traced room behind the glass with furniture, curtains and a lamp. */
export interface Win { x: number; y: number; z: number; ry: number; w: number; h: number; lit: number }
export function createRooms(list: Win[], R: Rng = rng(3)) {
  const P: number[] = [], T: number[] = [], A: number[] = [], K: number[] = [], I: number[] = [], warm = ['#ffb469', '#ffd9a0', '#ff9a5c', '#ffe8c9', '#8fd3ff', '#ff7fb0', '#d9ffd0'], c = new THREE.Color();
  list.forEach((q, k) => { const cx = Math.cos(q.ry), sx = -Math.sin(q.ry); c.set(q.lit > 0 ? (R.chance(.8) ? R.pick(warm.slice(0, 4)) : R.pick(warm)) : '#1a2436'); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(q.x + cx * a * q.w / 2, q.y + b * q.h / 2, q.z + sx * a * q.w / 2); T.push(a * q.w / 2, b * q.h / 2, q.w, q.h); A.push(cx, sx, R() * 0 + (k * .6180339) % 1, q.lit); K.push(c.r, c.g, c.b); } const o = k * 4; I.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 4)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ uniforms: { uFog: U.uFog, uTime: U.uTime, uSkyC: { value: new THREE.Color('#2b4672') } }, vertexShader: 'attribute vec4 aT,aA; attribute vec3 aK; varying vec4 t,a; varying vec3 k,w; void main(){ t=aT; a=aA; k=aK; w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: `varying vec4 t,a; varying vec3 k,w; uniform vec3 uSkyC; uniform float uTime; ${FOG_GLSL}
float h(float n){ return fract(sin(n*91.7+a.z*437.3)*43758.5); }
void main(){ vec3 e=w-cameraPosition; float D=length(e); e/=D; vec3 X=vec3(a.x,0.,a.y),Z=vec3(-a.y,0.,a.x); vec3 r=vec3(dot(e,X),e.y,-dot(e,Z)); r.z=max(r.z,.02); vec2 H=t.zw*.5; float dep=2.2+h(1.)*1.6; vec3 o=vec3(t.xy,0.),B=vec3(H.x+.5,H.y+.45,dep);
 vec3 tt=vec3((sign(r.x)*B.x-o.x)/r.x,(sign(r.y)*B.y-o.y)/r.y,B.z/r.z); float m=min(tt.x,min(tt.y,tt.z)); vec3 p=o+r*m; vec3 wall=mix(vec3(.62,.5,.42),vec3(.35,.45,.5),h(2.)); if(h(3.)>.7) wall=vec3(.6,.28,.26); vec3 c=wall; float lite=1.;
 if(m==tt.y){ c=r.y>0.?vec3(.8):vec3(.3,.2,.14); } else if(m==tt.z){ vec2 q=p.xy/B.xy; float pic=step(abs(q.x-h(4.)*.8+.4),.2)*step(abs(q.y-.25),.24); c=mix(c,vec3(h(5.),h(6.),h(7.))*.7,pic); float sh=step(abs(q.x+.55),.3)*step(q.y,.5); c=mix(c,vec3(.24,.15,.1)+.25*step(.6,fract(q.y*5.))*h(floor(q.x*22.)+floor(q.y*5.)*7.),sh*step(.45,h(8.))); }
 // a flat card halfway in: a sofa back, a plant or somebody watching the match
 float zc=dep*.45,mc=zc/r.z; if(mc<m){ vec3 q=o+r*mc; float yy=q.y+B.y,xx=q.x-(h(9.)-.5)*B.x; float body=0.; if(h(10.)>.55){ body=step(length(vec2(xx,(yy-1.42)*.9)),.17)+step(abs(xx),.27-max(0.,yy-1.1)*.4)*step(yy,1.28); } else body=step(abs(xx),.75)*step(yy,.75+.05*sin(xx*4.)); if(body>0.){ c=vec3(h(11.),h(12.),h(13.))*.35+.05; p=q; } }
 float lamp=1./(.35+dot(p-vec3((h(14.)-.5)*B.x,B.y*.8,dep*.5),p-vec3((h(14.)-.5)*B.x,B.y*.8,dep*.5))*.5); vec3 col=c*k*(.35+lamp)*a.w; if(a.w<=0.) col=c*uSkyC*.05;
 float cur=h(15.); if(cur>.4){ float cw=.3+.5*h(16.); float f=smoothstep(1.-cw,1.-cw+.03,abs(t.x)/H.x); vec3 cc=mix(vec3(.8,.72,.6),vec3(h(17.),h(18.)*.6,h(19.)*.7),.4)*(.6+.4*sin(t.x*42.)); col=mix(col,cc*k*max(a.w,.02)*.42,f*.92); } if(cur<.14){ float bl=step(.35,fract(t.y*11.)); col=mix(col,k*max(a.w,.02)*.5,bl*step(-H.y*.3,t.y)); }
 vec2 fr=H-abs(t.xy); float fw=max(fwidth(t.x),.004); float bar=min(min(fr.x,fr.y),min(abs(t.x),abs(t.y-H.y*.3)+(H.y>.6?0.:9.))); col=mix(vec3(.05,.055,.065),col,smoothstep(.03,.03+fw,bar));
 float nv=max(0.,r.z); col+=uSkyC*(.04+.6*pow(1.-nv,4.)); gl_FragColor=vec4(csFog(col,D*.6),1.); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; return M;
}
