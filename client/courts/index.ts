import type { CourtId, CourtView } from '../../shared/types.ts';
import type { Stage } from '../render/stage.ts';
import { toView } from './common.ts';
import { basic } from './basic.ts';

export async function createCourt(id: CourtId, time: 'default' | 'alt', stage: Stage): Promise<CourtView> {
  return toView(basic(id, time === 'alt', stage), stage);
}
