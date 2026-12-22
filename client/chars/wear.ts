// What a look puts on: catalogue ids to pack parts. Ids whose own model does not exist (yet) fall back to the nearest thing that does.
import type { Appearance } from '../../shared/types.ts';
import { hasPart } from './pack.ts';

const FALL: Record<string, string> = {
  'hair-fade': 'hair-buzzfade', 'hair-skinline': 'hair-buzzfade', 'hair-undercut': 'hair-slick',
  'top-tee': 'top-jersey', 'top-oversize': 'top-jersey', 'top-singlet': 'top-jersey', 'top-hoodie': 'top-longsleeve', 'top-crophoodie': 'top-longsleeve', 'top-bomber': 'top-longsleeve', 'top-puffer': 'top-jersey', 'top-swanny': 'top-longsleeve', 'top-track': 'top-longsleeve', 'top-hivis': 'top-jersey', 'top-longsleeve': 'top-jersey',
  'bottom-stubbies': 'bottom-shorts', 'bottom-longshorts': 'bottom-shorts', 'bottom-leggings': 'bottom-shorts', 'bottom-joggers': 'bottom-track', 'bottom-jeans': 'bottom-track', 'bottom-cargo': 'bottom-track', 'bottom-track': 'bottom-shorts',
  'sock-hooped': 'sock-knee', 'sock-slouch': 'sock-crew', 'sock-crew': 'sock-knee', 'sock-ankle': 'sock-crew',
};
const pick = (n: string): string => { for (let k = 0; k < 5 && !hasPart(n); k++) { const f = FALL[n] ?? (n.startsWith('shoe-') && n !== 'shoe-boot' ? 'shoe-boot' : ''); if (!f) return n; n = f; } return n; };
/** Everything worn, inside out. */
export function partsFor(l: Appearance): string[] {
  if (l.species === 'crab') return ['crab', 'shoe-crab'];
  // Nobody sees how high a sock goes inside long trousers, and a thick one would come through them.
  const legs = pick('bottom-' + l.bottom), sock = legs === 'bottom-track' && (l.socks === 'knee' || l.socks === 'hooped') ? 'crew' : l.socks;
  const out = ['hair-' + l.hair, 'beard-' + l.beard]; if (sock !== 'none') out.push('sock-' + sock);
  out.push('bottom-' + l.bottom, 'top-' + l.top); if (l.shoes !== 'barefoot') out.push('shoe-' + l.shoes); out.push('wrist-' + l.wrist, 'neck-' + l.neck, 'glasses-' + l.glasses, 'mask-' + l.mask); if (l.hat !== 'none') out.push('hat-' + l.hat);
  return [...new Set(out.map(pick))].filter(hasPart);
}
