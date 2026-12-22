// Scores by id. Building one is cheap; nothing is rendered here.
import type { Song } from '../synth/song.ts';
import type { TrackId } from '../tracklist.ts';
import { LEVELS } from './levels.ts';
import { menu } from './menu.ts'; import { krd } from './krd.ts'; import { bluff } from './bluff.ts'; import { mill } from './mill.ts';
import { dnb } from './dnb.ts'; import { dairy } from './dairy.ts'; import { party } from './party.ts'; import { golden } from './golden.ts';
const SONGS: Record<TrackId, () => Song> = { menu, krd, bluff, mill, dnb, dairy, party, golden };
export function song(id: TrackId): Song { const s = SONGS[id](); s.levels = LEVELS[id] ?? {}; return s; }
export const SONG_IDS = Object.keys(SONGS) as TrackId[];
