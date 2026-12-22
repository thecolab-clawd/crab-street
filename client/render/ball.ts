// Builds a BallView: the sphere with its skin, optional fur shells and trimmings, and honest rolling.
import * as THREE from 'three';
import type { BallState, BallView } from '../../shared/types.ts';
import { BALL_R } from '../../shared/constants.ts';
import { BALL_GLSL, RETRO, SKINS, WOOL, type Skin } from './ballSkins.ts';
import { U } from './util.ts';
import type { Stage } from './stage.ts';

const exp = (s: string) => s.replace(/WOOL/g, WOOL).replace(/RETRO/g, RETRO);
/** Displace on the GPU for shapes that change the silhouette; everything else is relief in the normal. */
const VERT: Record<string, string> = {
  1: 'transformed*=1.+(H(normalize(position))-.07)*.8;',
  2: 'vec3 d0=normalize(position); float f0=floor(uTime*9.),b0=h31(vec3(floor(d0.y*5.+.5),f0,7.)); transformed.xz+=step(.8,b0)*(vec2(h31(vec3(f0,1.,floor(d0.y*5.+.5))),h31(vec3(f0,2.,3.)))-.5)*.05; transformed=mix(transformed,floor(transformed*46.+.5)/46.,step(.86,h31(vec3(f0,3.,3.))));',
};
function skinMaterial(id: string, k: Skin, fancy: boolean) {
  const rich = fancy && !!k.physical, m = rich ? new THREE.MeshPhysicalMaterial(k.physical as THREE.MeshPhysicalMaterialParameters) : new THREE.MeshStandardMaterial(); m.envMapIntensity = k.env ?? 1.15;
  const rim = new THREE.Color(k.rim ?? '#ffffff').multiplyScalar(k.rimI ?? (k.rim ? .55 : .12));
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime, uRim: { value: rim }, uLift: { value: k.lift ?? .05 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vD; varying mat3 vNM; ${k.vertex ? `${BALL_GLSL}\nfloat H(vec3 d){ ${exp(k.H)} }` : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvD=position; vNM=normalMatrix; ${k.vertex ? VERT[k.vertex] : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vD; varying mat3 vNM; uniform vec3 uRim; uniform float uLift; ${BALL_GLSL}
vec3 objN(vec3 o){ return normalize(vNM*o); } float H(vec3 d){ ${exp(k.H)} }
void S(vec3 d,vec3 V,inout vec3 N,inout vec3 c,inout float r,inout float m,inout vec3 e){ ${exp(k.S)} } float bR=.5,bM=0.; vec3 bE=vec3(0.),bN;`)
      .replace('#include <map_fragment>', `{ vec3 d=normalize(vD); float px=length(fwidth(d)); vec3 t=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(d,t); float E=max(.004,px*.6),h0=H(d); bN=normalize(d-(t*(H(normalize(d+t*E))-h0)+b*(H(normalize(d+b*E))-h0))/E*smoothstep(.16,.02,px)); bN=normalize(vNM*bN); vec3 V=normalize(vViewPosition),c=vec3(.5); S(d,V,bN,c,bR,bM,bE); diffuseColor.rgb=c; bE+=c*uLift+uRim*pow(1.-saturate(dot(bN,V)),3.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(bR,.03,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=bM;').replace('#include <normal_fragment_maps>', 'normal=bN;').replace('#include <clearcoat_normal_fragment_maps>', '').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=bE;');
  };
  m.customProgramCacheKey = () => `cs-ball-${id}-${rich}`; return m;
}
/** Shell fur: the same sphere a few times over, each copy keeping fewer hairs. */
function furMaterial(id: string, k: Skin) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying float vL;').replace('#include <begin_vertex>', `vec3 transformed=position; vD=position; vL=float(gl_InstanceID+1)/${k.fur![0]}.; transformed*=1.+vL*${k.fur![1].toFixed(3)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vD; varying float vL; ${BALL_GLSL} void S(vec3 d,vec3 V,inout vec3 N,inout vec3 c,inout float r,inout float m,inout vec3 e){ ${exp(k.S)} }`)
      .replace('#include <map_fragment>', `vec3 d=normalize(vD),n0=d,c=vec3(.5),e=vec3(0.); float r=1.,mm=0.; S(d,d,n0,c,r,mm,e); float hair=vn(d*62.+vec3(0.,vL*2.,0.))*.65+vn(d*31.)*.35; float a=smoothstep(.36+vL*.34,.52+vL*.34,hair)*(1.-vL*.72)*step(.6,r); if(a<.03) discard; diffuseColor=vec4(c*(.8+vL*1.1),a*.6);`);
  };
  m.customProgramCacheKey = () => 'cs-fur-' + id; return m;
}
export function createBall(id: string, stage: Stage): BallView {
  const k = SKINS[id] ?? SKINS.classic, p = stage.preset, root = new THREE.Group(), spin = new THREE.Group(), junk: (THREE.BufferGeometry | THREE.Material)[] = []; root.add(spin); root.name = 'ball';
  const geo = new THREE.IcosahedronGeometry(BALL_R, p.detail ? 20 : 8), mat = skinMaterial(id, k, p.detail > 0), body = new THREE.Mesh(geo, mat); body.castShadow = true; body.receiveShadow = false; if (k.squash) body.scale.y = k.squash; spin.add(body); junk.push(geo, mat);
  if (k.fur && p.detail) { const f = furMaterial(id, k), I = new THREE.InstancedMesh(geo, f, k.fur[0]), M = new THREE.Matrix4(); for (let i = 0; i < k.fur[0]; i++) I.setMatrixAt(i, M); I.frustumCulled = false; if (k.squash) I.scale.y = k.squash; spin.add(I); junk.push(f); }
  const add = (g: THREE.BufferGeometry, color: string, r: number) => { const m = new THREE.MeshStandardMaterial({ color, roughness: r }), M = new THREE.Mesh(g, m); M.castShadow = true; spin.add(M); junk.push(g, m); };
  const curve = (pts: number[][], r: number, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q as [number, number, number]).multiplyScalar(BALL_R))), seg, r * BALL_R, 6);
  if (k.extras === 'yarnTail') add(curve([[.2, .98, 0], [.55, 1.02, .25], [.85, .8, .45], [.98, .45, .62], [1.02, .1, .55], [1.12, -.1, .3]], .045), '#ff4a3c', .95);
  if (k.extras === 'stalk') add(new THREE.CylinderGeometry(.09 * BALL_R, .15 * BALL_R, .12 * BALL_R, 8).translate(0, -.97 * BALL_R, 0), '#2b1608', .9);
  if (k.extras === 'laces') { for (let i = 0; i < 6; i++) { const z = (i - 2.5) * .11, y = Math.sqrt(1 - z * z); add(curve([[-.15, y * .985, z - .025], [-.07, y * 1.045, z], [.07, y * 1.045, z], [.15, y * .985, z + .025]], .03, 8), '#e9d6ae', .8); } }
  const w = new THREE.Vector3(), q = new THREE.Quaternion(), ax = new THREE.Vector3(), air = new THREE.Vector3(); let px = 0, pz = 0, first = true;
  return {
    root,
    update(b: BallState, dt: number) {
      root.position.set(b.x, b.y, b.z); const dx = b.x - px, dz = b.z - pz, moved = Math.hypot(dx, dz); px = b.x; pz = b.z; if (first || moved > 1.5) { first = false; return; } if (dt <= 0) return;
      // On the deck it must roll without slipping whatever the sim says about spin; that is what the eye checks. In the air, spin rules.
      if (b.y < BALL_R + .035) { w.set(dz / dt / BALL_R, b.sy, -dx / dt / BALL_R); air.copy(w); }
      else { ax.set(b.sx, b.sy, b.sz); if (ax.lengthSq() > .5) w.copy(ax); else w.copy(air.multiplyScalar(Math.exp(-dt * .5))); }
      // Past about half a turn a frame, rolling aliases into a slow backwards crawl. Cap it below that.
      const a = Math.min(w.length() * dt, 1.9); if (a > 1e-5) { q.setFromAxisAngle(ax.copy(w).normalize(), a); spin.quaternion.premultiply(q).normalize(); }
    },
    dispose() { root.removeFromParent(); junk.forEach(j => j.dispose()); },
  };
}
