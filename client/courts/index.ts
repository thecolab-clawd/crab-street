import * as THREE from 'three';
import type { CourtId, CourtView } from '../../shared/types.ts';
import type { Stage } from '../render/stage.ts';
import { createCrowd } from '../chars/crowd.ts';
import { Batch } from '../render/uber.ts';
import { toView } from './common.ts';
import { krd } from './krd.ts';
import { bluff } from './bluff.ts';
import { mill } from './mill.ts';

/** Shirts with the red, teal and white taken out: those belong to the pitch. */
const TOPS = ['#7c5a50', '#8a7a4c', '#4c5f80', '#40584e', '#8d8a80', '#5f5474', '#4f6b6c', '#3a3d44', '#75787c', '#5f3c44'];
/** Light and colour the crowd keeps, so the eye stays on the players. Works on whatever material the crowd comes with. */
function hush(o: THREE.Object3D, light: number, colour: number) {
  o.traverse(q => { const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (!m?.isMeshStandardMaterial) return; const was = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = function (this: THREE.Material, s, r) { was.call(this, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight=mix(vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),outgoingLight,${colour.toFixed(2)})*${light.toFixed(2)}; outgoingLight/=1.+.35*max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => `${key}-hush-${light}-${colour}`; });
}

/** Builds a court. Each one is a single merged set plus a few moving parts; expect a second or so of texture painting. */
export async function createCourt(id: CourtId, time: 'default' | 'alt', stage: Stage): Promise<CourtView> {
  // Murals and signs are painted with the game's display face, so wait for it, but never for long.
  await Promise.race([Promise.all(['League Gothic', 'Covered By Your Grace'].map(f => document.fonts?.load(`40px "${f}"`))), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  Batch.lean = stage.preset.detail === 0;
  const alt = time === 'alt', b = id === 'krd' ? krd(alt, stage) : id === 'bluff' ? bluff(alt, stage) : mill(alt, stage);
  const spots = stage.preset.detail ? b.spots : b.spots.filter((_, i) => i % 3 === 0);
  if (spots.length) {
    const crowd = createCrowd(spots.map(s => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, seated: s.sit })), { seed: 7, shadows: false, colors: TOPS }), tick = b.tick, kill = b.dispose; crowd.mesh.name = 'crowd'; hush(crowd.mesh, id === 'mill' ? .5 : .6, .75); b.root.add(crowd.mesh);
    b.tick = (dt, t, ex) => { tick?.(dt, t, ex); crowd.update(dt, t, ex); }; b.dispose = () => { crowd.dispose(); kill(); };
  }
  return toView(b, stage);
}
