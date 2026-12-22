import type { CourtId, CourtView } from '../../shared/types.ts';
import type { Stage } from '../render/stage.ts';
import { createCrowd } from '../chars/crowd.ts';
import { toView } from './common.ts';
import { basic } from './basic.ts';
import { krd } from './krd.ts';
import { bluff } from './bluff.ts';

/** Builds a court. Each one is a single merged set plus a few moving parts; expect a second or so of texture painting. */
export async function createCourt(id: CourtId, time: 'default' | 'alt', stage: Stage): Promise<CourtView> {
  // Murals and signs are painted with the game's display face, so wait for it, but never for long.
  await Promise.race([Promise.all(['League Gothic', 'Covered By Your Grace'].map(f => document.fonts?.load(`40px "${f}"`))), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  const alt = time === 'alt', b = id === 'krd' ? krd(alt, stage) : id === 'bluff' ? bluff(alt, stage) : basic(id, alt, stage);
  const spots = stage.preset.detail ? b.spots : b.spots.filter((_, i) => i % 2 === 0);
  if (spots.length) {
    const crowd = createCrowd(spots.map(s => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, seated: s.sit })), { seed: 7, shadows: false }), tick = b.tick, kill = b.dispose; b.root.add(crowd.mesh);
    b.tick = (dt, t, ex) => { tick?.(dt, t, ex); crowd.update(dt, t, ex); }; b.dispose = () => { crowd.dispose(); kill(); };
  }
  return toView(b, stage);
}
