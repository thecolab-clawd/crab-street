// Two sides with kits you can tell apart at a glance, light against dark so colour-blind players can too.
import type { TeamInfo } from '../shared/types.ts';
import { randomInt } from 'node:crypto';
const t = (name: string, short: string, primary: string, secondary: string, accent: string, pattern: TeamInfo['kit']['pattern'], crest: number): TeamInfo => ({ name, short, kit: { primary, secondary, accent, pattern, crest } });
const LIGHT = [
  t('Ponsonby Parking', 'PON', '#f4c22b', '#1d1f24', '#f3efe4', 'sash', 0), t('Flat White FC', 'FLT', '#f3efe4', '#8a6240', '#e2472e', 'hoops', 1),
  t('Bluff Oyster Club', 'BLF', '#c9ae82', '#1f2f5c', '#f3efe4', 'halves', 2), t('Hi-Vis United', 'HVU', '#c8f23c', '#53565c', '#ff8a1f', 'plain', 3),
];
const DARK = [
  t('Gumboot Rovers', 'GUM', '#1f5b45', '#f4c22b', '#f3efe4', 'stripes', 4), t('K Road Nights', 'KRD', '#6a3fa8', '#e85a9b', '#f3efe4', 'fade', 5),
  t('Mill Lane', 'MIL', '#7a2331', '#f3efe4', '#c9ae82', 'checks', 6), t('Last Ferry', 'LFY', '#1f2f5c', '#19a7a0', '#f3efe4', 'splat', 7),
];
export function pickTeams(): [TeamInfo, TeamInfo] {
  const a = LIGHT[randomInt(LIGHT.length)], b = DARK[randomInt(DARK.length)]; return randomInt(2) ? [a, b] : [b, a];
}
