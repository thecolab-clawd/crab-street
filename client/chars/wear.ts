// What a look puts on: catalogue ids to pack parts. Ids whose own model does not exist (yet) fall back to the nearest thing that does.
import type { Appearance } from '../../shared/types.ts';
import { hasPart } from './pack.ts';

const FALL: Record<string, string> = {
  'hair-fade': 'hair-buzzfade', 'hair-skinline': 'hair-buzzfade', 'hair-undercut': 'hair-slick',
};
const pick = (n: string): string => { for (let k = 0; k < 5 && !hasPart(n); k++) { const f = FALL[n] ?? (n.startsWith('shoe-') && n !== 'shoe-boot' ? 'shoe-boot' : ''); if (!f) return n; n = f; } return n; };
const LONG = /^(longsleeve|hoodie|crophoodie|bomber|track|puffer|hivis|swanny|tails)$/;
/** Everything worn, inside out. */
export function partsFor(l: Appearance): string[] {
  if (l.species === 'crab') return ['crab', 'shoe-crab'];
  // Nobody sees how high a sock goes inside long trousers, and a thick one would come through them.
  const legs = pick('bottom-' + l.bottom), sock = /^bottom-(track|joggers|jeans|cargo|leggings)$/.test(legs) && (l.socks !== 'none' && l.socks !== 'ankle') ? 'crew' : l.socks;
  const out = ['hair-' + l.hair, 'beard-' + l.beard]; if (sock !== 'none') out.push('sock-' + sock);
  out.push('bottom-' + l.bottom, 'top-' + l.top); if (l.shoes !== 'barefoot') out.push('shoe-' + l.shoes); out.push('wrist-' + (/^band/.test(l.wrist) && hasPart('top-' + l.top) && LONG.test(l.top) ? 'none' : l.wrist) /* a sweatband goes under a cuff, not through it */, 'neck-' + l.neck, 'glasses-' + l.glasses, 'mask-' + l.mask); if (l.hat !== 'none') out.push('hat-' + l.hat);
  return [...new Set(out.map(pick))].filter(hasPart);
}
