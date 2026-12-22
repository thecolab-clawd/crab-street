// Track names for menus, kept apart from the scores so that listing them costs nothing.
import type { CourtId } from '../../shared/types.ts';
export type TrackId = 'menu' | 'krd' | 'bluff' | 'mill' | 'dnb' | 'dairy' | 'party' | 'golden';
export interface TrackInfo { id: TrackId; title: string; blurb: string; bpm: number; }
export const TRACKS: TrackInfo[] = [
  { id: 'menu', title: "Dave's Fault", blurb: 'Breakbeat and brass. Takes no responsibility.', bpm: 112 },
  { id: 'krd', title: 'Washing Line', blurb: 'Two-step for a rooftop. Mind the pegs.', bpm: 132 },
  { id: 'bluff', title: 'Low Tide Dub', blurb: 'Melodica, spring reverb, wet boots.', bpm: 76 },
  { id: 'mill', title: 'Two Daves, One Loom', blurb: 'The machines have found the beat.', bpm: 134 },
  { id: 'dnb', title: 'Southerly Change', blurb: 'Temperature drops. Drums do not.', bpm: 174 },
  { id: 'dairy', title: 'Dollar Mixture', blurb: 'Dusty keys from behind the counter.', bpm: 88 },
  { id: 'party', title: 'Bring a Plate', blurb: 'House party. Shoes off at the door.', bpm: 128 },
  { id: 'golden', title: 'Next Goal Wins', blurb: 'Nobody breathe.', bpm: 120 },
];
/** First entry is the court's own tune; rematches move down the list. */
export const COURT_TRACKS: Record<CourtId, TrackId[]> = {
  krd: ['krd', 'party', 'dnb'], bluff: ['bluff', 'dairy', 'party'], mill: ['mill', 'dnb', 'dairy'],
};
