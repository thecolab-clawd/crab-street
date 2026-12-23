// The look: one filmic curve and grade shared by the post chain and, on low, three's own custom tone mapping slot.
import * as THREE from 'three';
import { Effect, EffectAttribute } from 'postprocessing';
import type { CourtView } from '../../shared/types.ts';

// ACES-shaped shoulder per channel, blended with a hue-preserving version so neon goes to white slowly instead of turning into flat paint.
const CURVE = /* glsl */`
vec3 csF(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 csTone(vec3 c){ c=max(c,0.)*.72; float p=max(max(c.r,c.g),max(c.b,1e-4)); vec3 h=c/p*csF(vec3(p)).r; return mix(csF(c),h,.28); }`;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, `${CURVE}\nvec3 CustomToneMapping( vec3 color ) { return csTone(color*toneMappingExposure); }`);

const FRAG = /* glsl */`
uniform float exposure, sat, vig, grain, blur; uniform vec3 lift, gam, gain; uniform vec4 flashC; uniform mat4 reproj;
${CURVE}
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
  vec3 c=inputColor.rgb;
  if(blur>0.){ vec4 q=reproj*vec4(vec3(uv,depth)*2.-1.,1.); vec2 v=(uv-(q.xy/q.w*.5+.5))*blur; v*=min(1.,.03/max(1e-5,length(v))); float j=h1(uv*resolution)-.5; for(int i=1;i<7;i++) c+=texture2D(inputBuffer,uv-v*((float(i)+j)/6.)).rgb; c/=7.; }
  // Darkened as light, before the curve, like a lens does it: a sun in the corner stays white, not putty.
  vec2 d=(uv-.5)*vec2(1.,.82); c*=pow(1.-vig*smoothstep(.12,.62,dot(d,d)*2.),1.9);
  c=csTone(c*exposure+flashC.rgb*flashC.a);
  c=pow(c,vec3(1./2.2)); c=pow(max(vec3(0.),c*gain+lift*(1.-c)),1./gam); float l=dot(c,vec3(.25,.65,.1)); c=mix(vec3(l),c,sat);
  c+=(h1(uv*resolution+fract(time)*61.)-.5)*grain*(1.15-l);
  outputColor=vec4(pow(clamp(c,0.,1.),vec3(2.2)),inputColor.a);
}`;
export class GradeEffect extends Effect {
  constructor() {
    super('CrabGrade', FRAG, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>(Object.entries({ exposure: 1, sat: 1, vig: .34, grain: .022, blur: 0, lift: new THREE.Vector3(), gam: new THREE.Vector3(1, 1, 1), gain: new THREE.Vector3(1, 1, 1), flashC: new THREE.Vector4(1, 1, 1, 0), reproj: new THREE.Matrix4() }).map(([k, v]) => [k, new THREE.Uniform(v)])),
    });
  }
  set(look: CourtView['look']) {
    const u = this.uniforms, g = look.grade; u.get('exposure')!.value = look.exposure; u.get('sat')!.value = g.saturation;
    u.get('lift')!.value.set(...g.lift); u.get('gam')!.value.set(...g.gamma); u.get('gain')!.value.set(...g.gain);
  }
}
