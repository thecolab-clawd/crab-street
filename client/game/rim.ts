// What the runtime adds to a body in a match: an edge of light in the team's colour, and a way to fade someone who stands in front of a replay.
// It rides on top of whatever material the characters bring, so either side can change without the other.
import * as THREE from 'three';
import type { CharacterView } from '../../shared/types.ts';

export interface Rim { color: { value: THREE.Color }; power: { value: number }; seen: { value: number }; /** A soft light beside the lens, for close-ups on film. */ fill: { value: number } }
export function addRim(view: CharacterView): Rim {
  const rim: Rim = { color: { value: new THREE.Color('#ffffff') }, power: { value: 0 }, seen: { value: 1 }, fill: { value: 0 } }, done = new Set<THREE.Material>();
  view.root.traverse(o => {
    const list = (o as THREE.Mesh).material; for (const m of Array.isArray(list) ? list : list ? [list] : []) {
      if (done.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue; done.add(m); const old = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (s, r) => {
        old.call(m, s, r); Object.assign(s.uniforms, { uRimC: rim.color, uRimK: rim.power, uSeen: rim.seen, uFill: rim.fill });
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRimC; uniform float uRimK, uSeen, uFill;')
          // From above and behind only: a light all the way round flattens a body into a sticker.
          .replace('#include <opaque_fragment>', `if (uSeen < .99) { vec2 sp = floor(mod(gl_FragCoord.xy, 4.)); float th = fract(sp.x * .25 + sp.y * .5625 + mod(sp.x * sp.y, 3.) * .21); if (th >= uSeen) discard; }
            { float e = 1. - saturate(dot(normalize(vNormal), normalize(vViewPosition))); vec3 upV = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; float hi = saturate(dot(normalize(vNormal), upV) * .5 + .72); bool skin = gSSS > .5; float fair = skin ? smoothstep(.1, .5, dot(diffuseColor.rgb, vec3(.3, .6, .1))) : 0.; hi *= 1. - .68 * fair; /* pale skin is bright enough already: the same edge would wipe out the cheek */ outgoingLight += uRimC * (pow(e, 2.6) * hi * uRimK); float k = saturate(dot(normalize(vNormal), normalize(normalize(vViewPosition) + upV * .35 + vec3(.3, 0., 0.)))); outgoingLight += diffuseColor.rgb * vec3(1., .95, .9) * (k * k * uFill * (1. - .5 * fair) * mix(1.35, .22, saturate(dot(diffuseColor.rgb, vec3(.3, .6, .1)) * 1.6))); }\n#include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => key + '-rim'; m.needsUpdate = true;
    }
  });
  return rim;
}
