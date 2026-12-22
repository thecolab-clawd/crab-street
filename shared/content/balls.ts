export interface BallDef { id: string; name: string; price: number; rarity: 0 | 1 | 2 | 3; blurb: string; }
// Looks only: every ball plays the same.
export const BALLS: BallDef[] = [
  { id: 'classic', name: 'Corner Dairy', price: 0, rarity: 0, blurb: 'Black, white, $12.99 behind the counter.' },
  { id: 'concrete', name: 'Scuffed Futsal', price: 0, rarity: 0, blurb: 'Has seen some car parks.' },
  { id: 'neon', name: 'After Dark', price: 400, rarity: 1, blurb: 'Glows. So will you.' },
  { id: 'paua', name: 'Paua', price: 900, rarity: 2, blurb: 'Every blue there is.' },
  { id: 'wool', name: 'Ball of Wool', price: 500, rarity: 1, blurb: 'Do not pull the loose end.' },
  { id: 'gold', name: 'Trophy Cabinet', price: 1800, rarity: 3, blurb: 'Heavier in the mind.' },
  { id: 'kiwifruit', name: 'Kiwifruit', price: 600, rarity: 1, blurb: 'Fuzzy. Do not refrigerate.' },
  { id: 'disco', name: 'Mirror Ball', price: 1200, rarity: 2, blurb: 'Pairs well with a Full Send.' },
  { id: 'magma', name: 'Rangitoto', price: 1500, rarity: 3, blurb: 'Technically dormant.' },
  { id: 'retro', name: 'Leather Case', price: 300, rarity: 0, blurb: 'Laces up. Header at own risk.' },
  { id: 'glitch', name: 'Bad Merge', price: 1000, rarity: 2, blurb: 'Works on my machine.' },
  { id: 'jaffa', name: 'Orange Lolly', price: 350, rarity: 0, blurb: 'Best rolled down a steep street.' },
];
