// Street crews to pick from. Names and crests are ours; `crest` indexes CRESTS in ui/art.ts.
import type { Kit, TeamInfo } from '../../../shared/types.ts';
const t = (name: string, short: string, primary: string, secondary: string, accent: string, pattern: Kit['pattern'], crest: number): TeamInfo & { id: string } =>
  ({ id: short.toLowerCase(), name, short, kit: { primary, secondary, accent, pattern, crest } });
export const CREWS = [
  t('K Road Nightshift', 'KRD', '#e8412a', '#1d1f24', '#f3efe4', 'sash', 0),
  t('Bluff Deckhands', 'BLF', '#14807c', '#f3efe4', '#ffb02e', 'hoops', 1),
  t('Mill Street Knitters', 'MIL', '#f2c230', '#1f2f5c', '#e8412a', 'checks', 2),
  t('Dairy Owners United', 'DAI', '#f3efe4', '#2c6fd1', '#e8412a', 'stripes', 3),
  t('Southside Sparkies', 'SSP', '#c8f23c', '#1d1f24', '#ff8a1f', 'halves', 4),
  t('West Coast Rain', 'RAN', '#2f4f7f', '#9fd2ff', '#f3efe4', 'fade', 5),
  t('Paddock Rovers', 'PAD', '#1f5b45', '#c9ae82', '#f3efe4', 'plain', 6),
  t('Tin Shed Athletic', 'TIN', '#1d1f24', '#ff8a1f', '#f3efe4', 'splat', 7),
] as const;
export const crewById = (id: string) => CREWS.find(c => c.id === id) ?? CREWS[0];
export const crewInfo = (c: TeamInfo): TeamInfo => ({ name: c.name, short: c.short, kit: { ...c.kit } });

const lum = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const colorGap = (a: string, b: string) => { const x = lum(a), y = lum(b); return Math.hypot((x[0] - y[0]) * .9, (x[1] - y[1]) * 1.2, (x[2] - y[2]) * .7); };
/** The change shirt: colours the other way round, and patterns that look the same reversed (hoops, stripes, checks, halves) go plain with trim. */
export const awayKit = (k: Kit): Kit => ({ ...k, primary: k.secondary, secondary: k.primary, ...(/hoops|stripes|checks|halves/.test(k.pattern) ? { pattern: 'plain' as const, accent: k.primary } : {}) });
/** Second team changes shirts when the two would look alike from a camera thirty metres up. */
export function settleKits(a: TeamInfo, b: TeamInfo): [TeamInfo, TeamInfo] {
  if (colorGap(a.kit.primary, b.kit.primary) > 110) return [a, b];
  const swap = awayKit(b.kit);
  if (colorGap(a.kit.primary, swap.primary) > 110) return [a, { ...b, kit: swap }];
  const spare = ['#f3efe4', '#1d1f24', '#ff8a1f', '#14807c'].sort((x, y) => colorGap(a.kit.primary, y) - colorGap(a.kit.primary, x))[0];
  return [a, { ...b, kit: { ...b.kit, primary: spare } }];
}
