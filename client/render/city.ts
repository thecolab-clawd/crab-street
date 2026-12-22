// The city beyond the parapet: towers with floors, bays, slabs, plant and crowns at true scale, filtered so a window can shrink
// to nothing without twinkling, and rooms you can see into across the street.
import * as THREE from 'three';
import { FAR_GLSL } from './far.ts';
import { SKY_GLSL, type Sky } from './sky.ts';
import { FOG_GLSL, OUT_GLSL, U, rng, wedges, type Rng } from './util.ts';

/** glass: curtain wall. office: precast with ribbon glazing. flats: balconies. old: brick and punched sashes. plain: no windows. */
export type Skin = 'glass' | 'office' | 'flats' | 'old' | 'plain' | 'ground';
const SKIN: Skin[] = ['glass', 'office', 'flats', 'old', 'plain', 'ground'];
export interface Block { x: number; z: number; w: number; d: number; h: number; y0: number; ry: number; c: string; skin: Skin; lit: number; seed: number; /** Podium, setback and rooftop clutter. */ fancy: boolean }
export class City {
  /** Phones: no parapets, one box of plant per roof. */ constructor(private lean = false) {}
  P: number[] = []; N: number[] = []; T: number[] = []; Q: number[] = []; C: number[] = []; I: number[] = []; private c = new THREE.Color();
  /** Box standing on y. uv in metres on every face, so floors line up right round the corner. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, ry: number, col: string, skin: Skin, lit: number, seed: number, v0 = 0, glow = 0) {
    this.c.set(col); const cs = Math.cos(ry), sn = Math.sin(ry), W = w / 2, D = d / 2, k = SKIN.indexOf(skin);
    const face = (a: number[][], n: number[], L: number, u0: number, s: number) => { const o = this.P.length / 3; a.forEach(([X, Y, Z], i) => { this.P.push(x + X * cs + Z * sn, y + Y, z - X * sn + Z * cs); this.N.push(n[0] * cs + n[2] * sn, n[1], -n[0] * sn + n[2] * cs); this.T.push(i === 1 || i === 2 ? L : 0, v0 + (i > 1 ? h : 0), L, v0 + h); this.Q.push(s, seed + u0, lit, glow); this.C.push(this.c.r, this.c.g, this.c.b); }); this.I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    face([[-W, 0, D], [W, 0, D], [W, h, D], [-W, h, D]], [0, 0, 1], w, 0, k); face([[W, 0, -D], [-W, 0, -D], [-W, h, -D], [W, h, -D]], [0, 0, -1], w, .1, k); face([[W, 0, D], [W, 0, -D], [W, h, -D], [W, h, D]], [1, 0, 0], d, .2, k); face([[-W, 0, -D], [-W, 0, D], [-W, h, D], [-W, h, -D]], [-1, 0, 0], d, .3, k); face([[-W, h, D], [W, h, D], [W, h, -D], [-W, h, -D]], [0, 1, 0], w, .4, 4);
  }
  /** A whole building: base, shaft, maybe a setback, parapet, plant room and the things people bolt to roofs. */
  add(b: Block) {
    const R = rng(b.seed * 977 + 5 | 0), cs = Math.cos(b.ry), sn = Math.sin(b.ry), at = (x: number, z: number): [number, number] => [b.x + x * cs + z * sn, b.z - x * sn + z * cs], put = (x: number, y: number, z: number, w: number, h: number, d: number, c = b.c, s: Skin = b.skin, v0 = 0) => { const [X, Z] = at(x, z); this.box(X, b.y0 + y, Z, w, h, d, b.ry, c, s, b.lit, b.seed, v0); };
    const trim = '#' + new THREE.Color(b.c).multiplyScalar(.72).getHexString(), pod = b.fancy && b.h > 45 ? R.r(9, 18) : 0; let w = b.w, d = b.d, top = b.h, ox = 0;
    if (pod) { put(0, 0, 0, b.w * 1.35, pod, b.d * 1.3, trim, 'office'); w *= R.r(.82, 1); }
    if (b.fancy && b.h > 40 && R.chance(.55)) { // two volumes of different height, sliding past each other: how most real towers are put together
      const k = R.r(.42, .62), s = R.chance(.5) ? 1 : -1, h2 = b.h * R.r(.7, .92); put(s * w * (1 - k) / 2, 0, 0, w * k, b.h, d); put(-s * w * k / 2, 0, d * .06, w * (1 - k), h2, d * .9, R.chance(.5) ? trim : b.c); put(-s * w * k / 2, h2, 0, w * (1 - k) * .6, 3, d * .5, trim, 'plain'); ox = s * w * (1 - k) / 2; w *= k;
    } else if (b.fancy && b.h > 60 && R.chance(.5)) { const h1 = b.h * R.r(.72, .86); put(0, 0, 0, w, h1, d); w *= R.r(.6, .8); d *= R.r(.6, .85); put(0, h1, 0, w, b.h - h1, d, b.c, b.skin, h1); } else put(0, 0, 0, w, b.h, d);
    if (b.skin === 'flats') for (const s of [-1, 1]) { put(ox + s * w * .28, 0, d / 2 + .2, .5, top, 1.4, trim, 'plain'); }
    if (b.skin === 'office' && b.h > 25) for (const s of [-1, 0, 1]) put(ox + s * w * .46, 0, d / 2 + .15, .9, top, .7, trim, 'plain');
    // parapet as four thin walls, so a roof seen from above is a tray and not a lid
    if (this.lean) top += .2; else if (b.h < 60) { for (const s of [-1, 1]) { put(ox + s * (w / 2 - .15), top, 0, .3, 1, d, trim, 'plain'); put(ox, top, s * (d / 2 - .15), w, 1, .3, trim, 'plain'); } } else { put(ox, top, 0, w * .96, 1.6, d * .96, trim, 'plain'); top += 1; }
    const n = this.lean ? (b.h > 24 ? 1 : 0) : b.fancy ? 2 + R.i(3) : 1; for (let i = 0; i < n; i++) { const a = w * R.r(.14, .4), e = d * R.r(.16, .4), h = i ? R.r(1.4, 2.6) : R.r(2.6, b.h > 60 ? 7 : 3.6); put(ox + R.r(-.3, .3) * (w - a), top, R.r(-.3, .3) * (d - e), a, h, e, R.pick([trim, '#4a5058', '#6c7074']), 'plain'); }
    if (b.fancy && R.chance(.5)) { const h = R.r(5, b.h > 80 ? 24 : 8); put(ox + R.r(-.2, .2) * w, top, R.r(-.2, .2) * d, .35, h, .35, '#30343a', 'plain'); }
    return top;
  }
  build(sky: Sky, o: { warm: string; cool: string; power: number; /** Visibility, metres. */ haze: number; amb: string; ambI: number; street: string; streetI: number; ground: number }) {
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.P, 3], ['normal', this.N, 3], ['aT', this.T, 4], ['aQ', this.Q, 4], ['aC', this.C, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(this.I);
    const col = (h: string, k = 1) => ({ value: new THREE.Color(h).multiplyScalar(k) });
    const m = new THREE.ShaderMaterial({ uniforms: { ...sky.u, uNoise: U.uNoise, uW: col(o.warm, o.power), uC: col(o.cool, o.power), uAir: { value: 1 / o.haze }, uAmb: col(o.amb, o.ambI), uStr: col(o.street, o.streetI), uGr: { value: o.ground } }, vertexShader: `attribute vec4 aT,aQ; attribute vec3 aC; varying vec4 t,q; varying vec3 c,w,n; ${FAR_GLSL} void main(){ t=aT; q=aQ; c=aC; n=normal; w=position; gl_Position=farClip(w); }`, fragmentShader: `varying vec4 t,q; varying vec3 c,w,n; uniform sampler2D uNoise; uniform vec3 uW,uC,uAmb,uStr; uniform float uAir,uGr; ${SKY_GLSL}
float h(vec3 p){ p=fract(p*vec3(.1031,.1131,.0973)+q.y*.0137); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
// Share of a pixel w wide that falls in the slot lo..hi of a repeating unit: exact, so edges never crawl.
float slot(float x,float lo,float hi,float w){ w=max(w,1e-4); float a=x-w*.5,b=x+w*.5,k=hi-lo; return clamp(((floor(b)-floor(a))*k+clamp(fract(b)-lo,0.,k)-clamp(fract(a)-lo,0.,k))/w,0.,1.); }
void main(){ vec3 N=normalize(n),r=w-cameraPosition; float D=length(r); r/=D; float s=floor(q.x+.5),grime=texture2D(uNoise,t.xy*vec2(.03,.011)+q.y*.17).r; vec3 al=c*mix(.72,1.12,grime);
 float up=max(0.,w.y-uGr); vec2 gs=normalize(kSd.xz); float west=.5+.5*dot(N.xz,gs); vec3 amb=uAmb*(.5+.5*N.y)*.8+skyBase(normalize(vec3(N.x,.12,N.z)))*(.18+.3*west)+skyBase(vec3(0.,1.,0.))*max(0.,N.y)*1.3; vec3 col=al*(amb+uStr*exp(-up*.055)*(1.-max(0.,N.y)*.6));
 if(s>4.5){ // the ground: a lit road running downhill, footpaths, and dark yards and trees between the roofs
  float dx=w.x-(9.+(-w.z-27.)*.19),ax=abs(dx),px=length(fwidth(w.xz)),n1=texture2D(uNoise,w.xz*.021).r,n2=texture2D(uNoise,w.xz*.17).g; float on=step(w.z,-26.)*step(-930.,w.z),road=1.-smoothstep(5.4-px,5.4+px,ax),path=(1.-smoothstep(7.6-px,7.6+px,ax))-road; road*=on; path*=on;
  vec3 yard=mix(vec3(.03,.036,.034),vec3(.075,.078,.08),smoothstep(.42,.6,n1))*mix(.6,1.3,n2); vec3 a=mix(yard,vec3(.052,.054,.058)*mix(.75,1.25,n2),road); a=mix(a,vec3(.16,.155,.15),path); float dash=(1.-smoothstep(.07,.07+px,ax))*step(.5,fract(w.z/7.))*min(1.,.14/px); a=mix(a,vec3(.5),dash*on);
  float zz=(fract((w.z+40.)/27.+.5)-.5)*27.,xx=ax-5.; float pool=exp(-(xx*xx+zz*zz)/34.)*on; col=a*(skyBase(vec3(0.,1.,0.))*1.2+uAmb*.5+uStr*(1.1+pool*16.)); }
 else if(s>3.5&&N.y>.5){ float a=1.-smoothstep(.02,.12,length(fwidth(w.xz))); vec2 m=abs(fract(w.xz/vec2(1.,6.)+q.y*.3)-.5); float g1=texture2D(uNoise,w.xz*.07+q.y*.1).r,wetr=smoothstep(.52,.66,g1); col*=mix(1.,.72+.28*smoothstep(.0,.03,.5-max(m.x,m.y))*1.2,a); col*=mix(.75,1.3,texture2D(uNoise,w.xz*.6).g); vec3 R=reflect(r,vec3(0.,1.,0.)); col=mix(col,skyBase(R)*.5,wetr*.55*(.15+.85*pow(1.-max(0.,-r.y),4.))); }
 if(s<3.5&&N.y<.5){ // storeys of 3.5 m (flats 2.9), bays by type, a plinth left blank for the shops
  float F=s==2.?2.9:s==3.?3.8:3.6,B=s==0.?1.5:s==1.?2.4:s==2.?3.6:2.1; float nb=max(1.,floor(t.z/B)); vec2 u=vec2(t.x/t.z*nb,t.y/F),a=fwidth(u); vec2 i=floor(u); float top=step(t.y,t.w-.9);
  vec4 b=s==0.?vec4(.05,.95,.13,.97):s==1.?vec4(.10,.90,.30,.78):s==2.?vec4(.10,.84,.06,.80):vec4(.26,.74,.24,.78); float gl=slot(u.x,b.x,b.y,a.x)*slot(u.y,b.z,b.w,a.y)*top; float far=smoothstep(.45,1.1,max(a.x,a.y)),near=1.-smoothstep(.05,.22,max(a.x,a.y));
  float fl=h(vec3(i.y,3.,1.)),zone=h(vec3(floor(i.x/6.),i.y,7.)),one=h(vec3(i,2.)),lum=h(vec3(i,9.)); float on,lev,k3=h(vec3(floor(i.x/6.),i.y,4.)); vec3 tint;
  if(s<1.5){ on=step(1.-q.z*.42,zone)*step(.3,one); lev=.2+.75*lum*lum; if(fl>.955){ on=step(.06,one); lev=.34+.2*zone; } else if(one>.985){ on=1.; lev=.5; } tint=k3<.5?uW:k3<.8?mix(uC,uW,.45):uC; } // offices: mostly gone home; a tenancy here, a cleaner's whole floor there
  else { on=step(1.-q.z*.6,h(vec3(floor(i.x*.5),i.y,2.))); lev=.16+.75*lum*lum; tint=mix(uW,mix(uC,uW,.4),step(.82,h(vec3(floor(i.x*.5),i.y,5.)))); }
  float mean=q.z*(s<1.5?.15:.17); vec3 lit=mix(tint*lev*on,(uW*.65+uC*.35)*mean,far); vec2 f=fract(u);
  if(near>0.){ float bl=h(vec3(i,12.)); float shade=step(1.-bl*.6,f.y)*step(.4,bl); float ceil_=smoothstep(.2,.9,f.y),jam=.75+.25*sin(f.x*6.28*2.+bl*9.); lit*=mix(1.,mix(.55+.65*ceil_,.5,shade)*jam,near); }
  vec3 R=reflect(r,N); R.y=abs(R.y)+.02; float fr=.05+.95*pow(1.-max(0.,-dot(r,N)),5.); vec3 pane=vec3(.012,.018,.026)+skyBase(normalize(R+vec3(0.,(one-.5)*.05,0.)*(1.-far)))*(s==0.?.34:.16)*(.4+.6*fr+.25*west)+lit;
  if(s==0.){ float mul=slot(u.x,0.,.05,a.x); col=mix(col*.8,pane,gl); col*=1.-.25*mul; } else if(s==2.){ float slab=slot(u.y,0.,.075,a.y),rail=slot(u.y,.075,.36,a.y); col=mix(col,pane*.92,gl); col=mix(col,al*amb*1.25+uStr*.02,slab*.85); col=mix(col,col*.6+skyBase(R)*.05,rail*slot(u.x,.1,.84,a.x)*.6); col*=1.-.35*slot(u.y,.8,1.,a.y); } else { col=mix(col,pane,gl); col*=1.-.3*slot(u.y,b.w,b.w+.05,a.y); }
 }
 float low=exp(-up*.03); float air=1.-exp(-D*uAir*(.75+.6*low)); vec3 hz=skyBase(normalize(vec3(r.x,max(.01,r.y*.5),r.z)))+uStr*.10*low; gl_FragColor=vec4(mix(col+c*q.w,hz,air),1.); ${OUT_GLSL} }` });
    const root = new THREE.Group(); for (const q of wedges(g)) { const M = new THREE.Mesh(q, m); M.renderOrder = -4; root.add(M); } return root;
  }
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
