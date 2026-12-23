// Everything painted on the ground (player rings, charge arcs, shockwaves, pickup pads) in one instanced draw, rebuilt each frame.
import * as THREE from 'three';

export const enum Dec { Ring = 0, Next, Target, Charge, Aura, Shade, Shock, Pad, BallRing, Puddle, Aim, Kit, Sweet, Flood }
const MAX = 80, S = 12;
export class Decals {
  readonly mesh: THREE.Mesh; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial; private n = 0;
  constructor() {
    const q = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), g = this.geo; g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * S), S); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 3; i++) g.setAttribute('d' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `attribute vec4 d0,d1,d2; varying vec2 vP; varying vec4 vC; varying vec3 vS; varying vec2 vW;
        void main(){ float c=cos(d1.x),s=sin(d1.x); vP=vec2(position.x,position.z); vec2 r=vec2(c*vP.x-s*vP.y,s*vP.x+c*vP.y)*d0.w; vC=vec4(d2.rgb,d1.w); vS=vec3(d1.y,d1.z,d0.w); vW=d0.xz+r; gl_Position=projectionMatrix*viewMatrix*vec4(d0.x+r.x,d0.y,d0.z+r.y,1.); }`,
      fragmentShader: /* glsl */`
        uniform float uTime; varying vec2 vP; varying vec2 vW; varying vec4 vC; varying vec3 vS;
        // Edges are softened in screen space so rings stay crisp close up and never shimmer far away.
        float ln(float d,float w){ float f=fwidth(d)*1.1; return 1.-smoothstep(w-f,w+f,abs(d)); }
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float r=length(vP), an=atan(vP.y,vP.x), st=vS.x, k=vS.y, a=0., add=0.; vec3 c=vC.rgb;
          if (st<.5) { // human ring: colour band on a dark keyline, nose pointing where the body faces
            float band=ln(r-.7,.1), key=ln(r-.7,.16); float nose=step(vP.x,.98)*step(.8,vP.x)*step(abs(vP.y),(.98-vP.x)*.95); float nk=step(vP.x,1.)*step(.74,vP.x)*step(abs(vP.y),(1.05-vP.x)*1.05);
            a=max(max(band,key*.75),max(nose,nk*.75)); c=mix(vec3(.01),c,max(band,nose)); }
          else if (st<1.5) { float dash=step(.45,fract(an*1.2732+uTime*.35)); a=max(ln(r-.7,.07)*dash,ln(r-.7,.12)*dash*.45); c=mix(vec3(.01),c,ln(r-.7,.07)); }
          else if (st<2.5) { float q=abs(abs(an)-1.5708); a=ln(r-.78+.06*sin(uTime*9.),.08)*step(.55,abs(sin(an*2.))); }
          else if (st<3.5) { float t=(an+3.14159)/6.28318; float bg=ln(r-.88,.08); a=bg*(step(t,k)*1.+.35*step(k,t)); c=mix(vec3(.02),mix(c,vec3(1.6,.35,.08),smoothstep(.55,1.,k)),step(t,k)); if(k>.985) c+=.8*step(.5,fract(uTime*9.)); }
          else if (st<4.5) { float sw=n(vec2(an*1.6+uTime*2.4,r*4.-uTime*3.)); a=smoothstep(1.,.35,r)*smoothstep(.05,.5,r)*(.35+.8*sw); add=.85; c*=1.5; }
          else if (st<5.5) { a=pow(1.-min(r,1.),1.4); c=vec3(0.); }
          else if (st<6.5) { float w=.13*(1.-k); a=ln(r-(.15+.8*k),w)*(1.-k)*(1.-k); add=.7; c*=1.8; }
          else if (st<7.5) { vec2 g=vP*5.; g.x+=.5*mod(floor(g.y),2.); float dt=length(fract(g)-.5); a=max(step(dt,.42*(1.-r)*(.75+.25*sin(uTime*4.)))*step(r,1.),ln(r-.9,.045)); add=.55; c*=1.3; }
          else if (st<8.5) { a=max(ln(r-.8,.09),ln(r-.8,.16)*.5); c=mix(vec3(.01),c,ln(r-.8,.09)); }
          else if (st<9.5) { float e=.72+.2*n(vec2(an*2.,k*9.))+.06*sin(an*5.+k); float in1=smoothstep(e,e-.06,r); float sw=n(vP*5.+k); float hl=smoothstep(.62,.75,n(vP*3.+vec2(uTime*.2,k))); a=in1*.96; c=mix(c*.82,vec3(1.),sw*.55)+hl*.35; c=mix(c*.6,c,smoothstep(e,e-.2,r)); }
          else if (st<10.5) { float w=.12+.1*(1.-vP.x); float body=step(0.,vP.x)*step(abs(vP.y),w)*step(vP.x,.95); float ch=step(.5,fract(vP.x*5.-abs(vP.y)*3.-uTime*2.5)); a=body*(.3+.7*ch)*smoothstep(0.,.35,vP.x)*k; add=.4; }
          else if (st<11.5) { // team ring: open, so the floor and the shadow of whoever stands in it come through. k = this one is yours, and has a thin wash inside
            float w=.065+.02*k, lip=ln(r-.8,w), key=ln(r-.8,w+.05), in1=1.-smoothstep(.72,.82,r); a=max(max(lip*(.7+.2*k),key*.3),in1*(.07+.27*k)); c=mix(vec3(.012),c,max(lip,in1*step(r,.78))); }
          else if (st>12.5) { float e=(r-k)*3.2, w=e>0.?exp(-e*e*22.):exp(-e*e*1.6); a=w*(1.-k)*(1.-k)*.55*step(abs(vW.x),15.)*step(abs(vW.y),8.5); add=.9; c*=1.7; }
          else { float w=.1*(1.-k); a=ln(r-(.25+.7*k),w)*(1.-k); add=.85; c*=2.2; }
          a*=vC.a; if(a<.004) discard; gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add));
        }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.name = 'fx-decals';
  }
  begin() { this.n = 0; }
  add(st: Dec, x: number, z: number, r: number, yaw: number, c: THREE.Color, alpha: number, k = 0, y = .015) {
    if (this.n >= MAX || alpha <= .004) return; const a = this.buf.array as Float32Array, i = this.n++ * S;
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = r; a[i + 4] = yaw; a[i + 5] = st; a[i + 6] = k; a[i + 7] = alpha; a[i + 8] = c.r; a[i + 9] = c.g; a[i + 10] = c.b;
  }
  end(dt: number) { this.mat.uniforms.uTime.value += dt; this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; this.buf.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
