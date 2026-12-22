import type { CourtId } from '../types.ts';
export interface CourtDef { id: CourtId; name: string; place: string; blurb: string; alt: string; surface: 'concrete' | 'timber' | 'boards'; }
export const COURTS: CourtDef[] = [
  { id: 'krd', name: 'The Rooftop', place: 'Karangahape Road, Auckland', blurb: 'Neon, washing lines and a long way down.', alt: 'Rain', surface: 'concrete' },
  { id: 'bluff', name: 'The Wharf', place: 'Bluff, Southland', blurb: 'Last pitch before Antarctica. Mind the gulls.', alt: 'Night', surface: 'timber' },
  { id: 'mill', name: 'The Mill', place: "Dave's Knitting Factory", blurb: 'Warm lights, loud looms, two Daves.', alt: 'Blackout', surface: 'boards' },
];
