// One broken number (0/0, a negative root, a zero-length normal) is one black dot. Bloom, occlusion and blur then smear that dot into
// a black block. Which chips produce them differs, so every shader's last word goes through this: not finite becomes nothing at all.
import * as THREE from 'three';
export const FINITE = /* glsl */`{ uvec4 nf=floatBitsToUint(gl_FragColor)&0x7f800000u; if(any(equal(nf,uvec4(0x7f800000u)))) gl_FragColor=vec4(0.); gl_FragColor.rgb=clamp(gl_FragColor.rgb,0.,600.); }`;
const C = THREE.ShaderChunk as Record<string, string>;
if (!C.colorspace_fragment.includes('floatBitsToUint')) C.colorspace_fragment += '\n' + FINITE + '\n';

type Quad = { material: THREE.ShaderMaterial } | undefined;
const VOID = /* glsl */`{ uvec4 nf=floatBitsToUint(gl_FragColor)&0x7f800000u; if(any(equal(nf,uvec4(0x7f800000u)))) gl_FragColor=vec4(1.,.5,1.,.5); }`;
/** The occlusion pass rebuilds normals from depth, and at some edges there is none to find. No normal means no occlusion there, not full occlusion. */
export function finiteAO(pass: object) {
  const p = pass as Record<string, Quad>; let n = 0;
  for (const [k, end] of [['effectShaderQuad', VOID], ['poissonBlurQuad', VOID], ['effectCompositerQuad', FINITE]] as const) {
    const m = p[k]?.material; if (!m || m.fragmentShader.includes('floatBitsToUint')) continue;
    const s = m.fragmentShader.replace(/return normalize\(cross\(dpdx, dpdy\)\);/g, '{ vec3 cN=cross(dpdx,dpdy); float cL=dot(cN,cN); return cL>1e-24?cN*inversesqrt(cL):vec3(0.,0.,1.); }'), at = s.lastIndexOf('}');
    m.fragmentShader = s.slice(0, at) + end + s.slice(at); m.needsUpdate = true; n++;
  }
  return n;
}
