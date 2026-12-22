import type { CourtId, CourtView } from '../../shared/types.ts';
import type { Stage } from '../render/stage.ts';
import { createCrowd } from '../chars/crowd.ts';
import { Batch } from '../render/uber.ts';
import { toView } from './common.ts';
import { krd } from './krd.ts';
import { bluff } from './bluff.ts';
import { mill } from './mill.ts';

/** Builds a court. Each one is a single merged set plus a few moving parts; expect a second or so of texture painting. */
export async function createCourt(id: CourtId, time: 'default' | 'alt', stage: Stage): Promise<CourtView> {
  // Murals and signs are painted with the game's display face, so wait for it, but never for long.
  await Promise.race([Promise.all(['League Gothic', 'Covered By Your Grace'].map(f => document.fonts?.load(`40px "${f}"`))), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  Batch.lean = stage.preset.detail === 0;
  const alt = time === 'alt', b = id === 'krd' ? krd(alt, stage) : id === 'bluff' ? bluff(alt, stage) : mill(alt, stage);
  const spots = stage.preset.detail ? b.spots : b.spots.filter((_, i) => i % 2 === 0);
  if (spots.length) {
    const crowd = createCrowd(spots.map(s => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, seated: s.sit })), { seed: 7, shadows: false }), tick = b.tick, kill = b.dispose; crowd.mesh.name = 'crowd'; b.root.add(crowd.mesh);
    b.tick = (dt, t, ex) => { tick?.(dt, t, ex); crowd.update(dt, t, ex); }; b.dispose = () => { crowd.dispose(); kill(); };
  }
  return toView(b, stage);
}
