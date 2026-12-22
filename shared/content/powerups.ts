// Pickups. Order is the wire format: append only.
export interface PowerDef { id: string; name: string; dur: number; color: string; blurb: string; }
export const POWERUPS: PowerDef[] = [
  { id: 'flatwhite', name: 'Flat White', dur: 420, color: '#e8c9a0', blurb: 'Double shot. Faster, and you never tire.' },
  { id: 'gumboot', name: 'Gumboot', dur: 480, color: '#ff5a36', blurb: 'Your next shot hits like a freight train.' },
  { id: 'magnet', name: 'Number 8 Wire', dur: 480, color: '#7fd4ff', blurb: 'The ball is wired to your feet. Loose balls bend towards you.' },
  { id: 'jandal', name: 'Jandal', dur: 0, color: '#3ddc84', blurb: 'Throw it. Trips the first person it meets.' },
  { id: 'pavlova', name: 'Pavlova', dur: 0, color: '#ffb3d1', blurb: 'Drop a slippery pudding behind you.' },
  { id: 'teabreak', name: 'Tea Break', dur: 300, color: '#c79bff', blurb: 'The other Dave stops for a cuppa. Shoot now.' },
  { id: 'sheep', name: 'Sheep', dur: 360, color: '#f4f1e6', blurb: 'Release three sheep. They have no plan.' },
  { id: 'hightops', name: 'Moon Boots', dur: 420, color: '#ffe14d', blurb: 'Jump higher, volley from orbit.' },
];
export const powerIndex = (id: string) => POWERUPS.findIndex(p => p.id === id);
/** FULL SEND styles: how a super shot flies and looks. All equal in strength, different in path. */
export interface SuperDef { id: string; name: string; path: 'straight' | 'curl' | 'corkscrew' | 'dip' | 'zigzag' | 'split'; color: string; color2: string; blurb: string; }
export const SUPERS: SuperDef[] = [
  { id: 'comet', name: 'Southern Comet', path: 'straight', color: '#ffb02e', color2: '#ff3d2e', blurb: 'Dead straight and on fire.' },
  { id: 'taniwha', name: 'Undertow', path: 'corkscrew', color: '#2ee6c8', color2: '#0b6cff', blurb: 'Corkscrews in on a wave of water.' },
  { id: 'fantail', name: 'Fantail', path: 'zigzag', color: '#ffe9c2', color2: '#c58b4a', blurb: 'Darts about. Nobody knows, including the ball.' },
  { id: 'silver', name: 'Long White Cloud', path: 'dip', color: '#ffffff', color2: '#9fd2ff', blurb: 'Goes up into the weather and comes down angry.' },
  { id: 'neon', name: 'Last Orders', path: 'curl', color: '#ff2e9a', color2: '#7a2eff', blurb: 'Bends like the road home at 3am.' },
  { id: 'yarn', name: 'Unraveller', path: 'split', color: '#ff5c5c', color2: '#ffd35c', blurb: 'Three balls of wool, one real football.' },
];
