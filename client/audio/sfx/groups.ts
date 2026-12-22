import type { CourtId } from '../../../shared/types.ts';
/** Sets that load separately: a court's surface and place are only held while playing there. */
export type SfxGroup = 'ui' | 'match' | CourtId;
export function groupOf(n: string): SfxGroup { if (n.startsWith('ui')) return 'ui'; if (/^(touch|bounce|slide|step)C$|^(amCity|amRain|stepWet|busby|siren)$/.test(n)) return 'krd'; if (/^(touch|bounce|slide|step)T$|^(amSea|gull|horn|creak)$/.test(n)) return 'bluff'; if (/^(touch|bounce|slide|step)B$|^(amMill|loomOne)$/.test(n)) return 'mill'; return 'match'; }
