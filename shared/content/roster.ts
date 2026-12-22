// The cast. All fictional: names, faces and lives. Stats always total 390, so nobody is simply better.
import type { Appearance, RosterEntry, Stats } from '../types.ts';
import { defaultLook } from './cosmetics.ts';

const look = (o: Partial<Appearance>): Appearance => ({ ...defaultLook(), ...o });
const st = (pace: number, shot: number, pass: number, skill: number, tackle: number, body: number): Stats => ({ pace, shot, pass, skill, tackle, body });

export const ROSTER: RosterEntry[] = [
  {
    id: 'mele', name: 'Mele Fonokalafi', nick: 'Freight', from: 'Otara', price: 0, superId: 'comet', celebration: 'fistpump',
    bio: 'Moves pianos for a living. Moves defenders for free.', stats: st(52, 78, 58, 46, 68, 88),
    look: look({ sex: 'f', body: 'stocky', height: 1.0, skin: '#a0643c', head: 9, eyes: 'almond', mood: 'focused', eyeColor: '#4a2c17', brows: 'thick', nose: 'broad', mouth: 'full', hair: 'bun', hairColor: '#17130f', hairTip: '#17130f', hat: 'headband', topColor: '#e85a9b', topColor2: '#f3efe4', bottomColor: '#1d1f24', sockColor: '#f3efe4', wrist: 'tape', number: 8, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#f3efe4', shoeColor2: '#e85a9b' }),
  },
  {
    id: 'zeke', name: 'Zeke Adeyinka-Bell', nick: 'Upstairs', from: 'Mangere Bridge', price: 0, superId: 'fantail', celebration: 'robot',
    bio: 'One metre ninety, more with the hair. Wins every header, including some that were not his.', stats: st(66, 70, 60, 66, 58, 70),
    look: look({ sex: 'm', body: 'tall', height: 1.03, skin: '#51301f', head: 8, eyes: 'almond', mood: 'cocky', eyeColor: '#4a2c17', brows: 'natural', nose: 'straight', mouth: 'full', hair: 'twists', hairColor: '#17130f', hairTip: '#17130f', beard: 'stubble', topColor: '#ff8a1f', topColor2: '#1d1f24', bottomColor: '#1d1f24', sockColor: '#ff8a1f', number: 9, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#1d1f24', shoeColor2: '#ff8a1f' }),
  },
  {
    id: 'priya', name: 'Priya Venkataswami', nick: 'Two Minutes', from: 'Sandringham', price: 0, superId: 'neon', celebration: 'floss',
    bio: 'Always two minutes away. Has never once been two minutes away. On the pitch, somehow, early.', stats: st(80, 54, 70, 84, 50, 52),
    look: look({ sex: 'f', body: 'slim', height: 0.98, skin: '#b97c50', head: 0, eyes: 'round', mood: 'easy', eyeColor: '#4a2c17', brows: 'arched', nose: 'straight', mouth: 'neutral', hair: 'ponytail', hairColor: '#17130f', hairTip: '#2c1d14', topColor: '#6a3fa8', topColor2: '#f4c22b', bottomColor: '#1f2f5c', sockColor: '#6a3fa8', wrist: 'band', number: 7, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#f4c22b', shoeColor2: '#6a3fa8' }),
  },
  {
    id: 'callum', name: 'Callum Pymble', nick: 'Pivot Table', from: 'Karori', price: 0, superId: 'silver', celebration: 'bow',
    bio: 'Accountant. Has a spreadsheet of your weak foot. Shares it freely.', stats: st(54, 64, 90, 60, 66, 56),
    look: look({ sex: 'm', body: 'curvy', height: 1.0, skin: '#f6d3bd', head: 3, eyes: 'almond', mood: 'wry', freckles: 0.35, eyeColor: '#7d8a93', brows: 'natural', nose: 'long', mouth: 'thin', hair: 'sidepart', hairColor: '#94602f', hairTip: '#94602f', beard: 'stubble', topColor: '#2c6fd1', topColor2: '#f3efe4', topPattern: 'hoops', bottomColor: '#f3efe4', sockColor: '#f3efe4', number: 6, top: 'longsleeve', bottom: 'shorts', socks: 'hooped', shoes: 'boot', shoeColor: '#f3efe4', shoeColor2: '#2c6fd1' }),
  },
  {
    id: 'bex', name: 'Bex Harkerson', nick: 'Live Wire', from: 'Invercargill', price: 0, superId: 'comet', celebration: 'aeroplane',
    bio: 'Apprentice sparky. Will tell you your wiring is illegal while going past you.', stats: st(74, 62, 60, 56, 78, 60),
    look: look({ sex: 'f', body: 'athletic', height: 1.0, skin: '#f6d3bd', head: 11, eyes: 'almond', mood: 'focused', freckles: 1, eyeColor: '#5d7a3f', brows: 'flat', nose: 'snub', mouth: 'neutral', hair: 'longbraids', hairColor: '#c2562a', hairTip: '#c2562a', topColor: '#1f5b45', topColor2: '#c8f23c', bottomColor: '#1f2f5c', sockColor: '#c8f23c', wrist: 'tape', number: 4, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#1d1f24', shoeColor2: '#c8f23c' }),
  },
  {
    id: 'tama', name: 'Tama Rewiti-Cole', nick: 'Loose Metal', from: 'Ruatoria', price: 0, superId: 'taniwha', celebration: 'kneeslide',
    bio: 'Grew up forty minutes from the nearest pitch. Ran it. Still running it.', stats: st(76, 72, 58, 64, 68, 52),
    look: look({ sex: 'm', body: 'slim', height: 1.0, skin: '#a0643c', head: 14, eyes: 'almond', mood: 'easy', eyeColor: '#6b4423', brows: 'thick', nose: 'broad', mouth: 'full', hair: 'curls', hairColor: '#17130f', hairTip: '#17130f', beard: 'moustache', topColor: '#1d1f24', topColor2: '#e2472e', topPattern: 'sash', bottomColor: '#1d1f24', sockColor: '#1d1f24', number: 11, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#e2472e', shoeColor2: '#f3efe4' }),
  },
  {
    id: 'sol', name: 'Soledad Quintrell', nick: 'Overtime', from: 'Newtown', price: 300, superId: 'fantail', celebration: 'aeroplane',
    bio: 'Night-shift nurse. This is her breakfast.', stats: st(70, 60, 78, 64, 72, 46),
    look: look({ sex: 'f', body: 'curvy', height: 0.98, skin: '#e0a985', head: 2, eyes: 'round', mood: 'warm', freckles: 0.4, eyeColor: '#6b4423', brows: 'thick', nose: 'button', mouth: 'full', hair: 'bob', hairColor: '#2c1d14', hairTip: '#4a2f1d', hat: 'headband', topColor: '#f4c22b', topColor2: '#e2472e', bottomColor: '#7a2331', sockColor: '#f3efe4', number: 5, top: 'jersey', bottom: 'shorts', socks: 'crew', shoes: 'boot', shoeColor: '#e2472e', shoeColor2: '#f4c22b' }),
  },
  {
    id: 'faisal', name: 'Faisal Noorzadeh', nick: 'The Meter', from: 'Mount Roskill', price: 400, superId: 'yarn', celebration: 'shrug',
    bio: 'Drives taxis nights. Knows every back road to goal and will explain them.', stats: st(56, 76, 80, 68, 54, 56),
    look: look({ sex: 'm', body: 'athletic', height: 0.99, skin: '#cf9468', head: 10, eyes: 'hooded', mood: 'warm', age: 0.18, eyeColor: '#6b4423', brows: 'bushy', nose: 'hooked', mouth: 'neutral', hair: 'shaved', hairColor: '#2c1d14', hairTip: '#2c1d14', beard: 'full', topColor: '#7a2331', topColor2: '#c9ae82', bottomColor: '#7a2331', sockColor: '#c9ae82', number: 10, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#f3efe4', shoeColor2: '#7a2331' }),
  },
  {
    id: 'jun', name: 'Jun Hasegai', nick: 'Decimal', from: 'Albany', price: 500, superId: 'fantail', celebration: 'robot',
    bio: 'Speedrunner. Considers the first half a tutorial.', stats: st(72, 58, 72, 92, 44, 52),
    look: look({ sex: 'm', body: 'slim', height: 0.98, skin: '#efc1a2', head: 4, eyes: 'mono', mood: 'focused', eyeColor: '#4a2c17', brows: 'flat', nose: 'straight', mouth: 'neutral', hair: 'spikes', hairColor: '#2c1d14', hairTip: '#dcc07c', topColor: '#53565c', topColor2: '#c8f23c', bottomColor: '#1d1f24', sockColor: '#1d1f24', wrist: 'bands', number: 99, top: 'longsleeve', bottom: 'shorts', socks: 'crew', shoes: 'boot', shoeColor: '#c8f23c', shoeColor2: '#1d1f24' }),
  },
  {
    id: 'odette', name: 'Odette Kasongira', nick: 'Interest Free', from: 'Palmerston North', price: 600, superId: 'taniwha', celebration: 'backflip',
    bio: 'Buys time on the ball. Never seems to pay it back.', stats: st(82, 68, 60, 74, 48, 58),
    look: look({ sex: 'f', body: 'tall', height: 1.0, skin: '#6b3e26', head: 6, eyes: 'sharp', mood: 'cocky', eyeColor: '#4a2c17', brows: 'arched', nose: 'straight', mouth: 'full', hair: 'boxbraids', hairColor: '#17130f', hairTip: '#27c4b5', topColor: '#1f5b45', topColor2: '#ff8a1f', bottomColor: '#1d1f24', sockColor: '#ff8a1f', number: 0, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#19a7a0', shoeColor2: '#f3efe4' }),
  },
  {
    id: 'kahu', name: 'Kahu Rangihuna-Lowe', nick: 'High Tide', from: 'Raglan', price: 600, superId: 'taniwha', celebration: 'worm',
    bio: 'Turns up when the surf is flat. Boots borrowed. Has been for three seasons.', stats: st(78, 56, 66, 86, 46, 58),
    look: look({ sex: 'm', body: 'athletic', height: 1.02, skin: '#85502f', head: 5, eyes: 'almond', mood: 'easy', eyeColor: '#6b4423', brows: 'natural', nose: 'broad', mouth: 'wide', hair: 'locs', hairColor: '#2c1d14', hairTip: '#94602f', beard: 'short', topColor: '#f3efe4', topColor2: '#19a7a0', topPattern: 'fade', bottomColor: '#19a7a0', sockColor: '#f3efe4', wrist: 'tape', number: 17, top: 'jersey', bottom: 'shorts', socks: 'crew', shoes: 'boot', shoeColor: '#19a7a0', shoeColor2: '#f3efe4' }),
  },
  {
    id: 'roxy', name: 'Roxy Caldera', nick: 'Feedback', from: 'Karangahape Road', price: 700, superId: 'neon', celebration: 'kneeslide',
    bio: 'Bass player. Three bands, two of them speaking. Plays football at the same volume.', stats: st(76, 74, 48, 76, 66, 50),
    look: look({ sex: 'f', body: 'slim', height: 1.02, skin: '#efc1a2', head: 13, eyes: 'sharp', mood: 'fierce', eyeColor: '#5d7a3f', brows: 'slit', nose: 'straight', mouth: 'neutral', hair: 'buzz', hairColor: '#ff4fa0', hairTip: '#ff4fa0', topColor: '#1d1f24', topColor2: '#ff4fa0', topPattern: 'splat', bottomColor: '#1d1f24', sockColor: '#ff4fa0', tattoo: 'tris', number: 13, top: 'jersey', bottom: 'shorts', socks: 'hooped', shoes: 'boot', shoeColor: '#1d1f24', shoeColor2: '#ff4fa0' }),
  },
  {
    id: 'niko', name: 'Niko Tavendale', nick: 'Speed Camera', from: 'Naenae', price: 700, superId: 'neon', celebration: 'floss',
    bio: 'Fined twice on foot. Appealed once, on the grounds of being past already.', stats: st(90, 66, 56, 74, 48, 56),
    look: look({ sex: 'm', body: 'athletic', height: 0.97, skin: '#6b3e26', head: 13, eyes: 'almond', mood: 'focused', eyeColor: '#4a2c17', brows: 'slit', nose: 'broad', mouth: 'full', hair: 'cornrows', hairColor: '#17130f', hairTip: '#17130f', beard: 'goatee', topColor: '#e2472e', topColor2: '#f3efe4', topPattern: 'halves', bottomColor: '#f3efe4', sockColor: '#e2472e', number: 2, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#f3efe4', shoeColor2: '#e2472e' }),
  },
  {
    id: 'shane', name: 'Shane Twizelton', nick: 'Ute', from: 'Huntly', price: 800, superId: 'comet', celebration: 'kneeslide',
    bio: 'Mullet older than two of his team-mates. Will give you a lift. Will not turn the music down.', stats: st(60, 86, 46, 50, 74, 74),
    look: look({ sex: 'm', body: 'stocky', height: 1.02, skin: '#efc1a2', head: 1, eyes: 'hooded', mood: 'cocky', age: 0.15, freckles: 0.2, eyeColor: '#3f7f86', brows: 'thick', nose: 'broken', mouth: 'neutral', hair: 'mullet', hairColor: '#94602f', hairTip: '#b98a48', beard: 'moustache', topColor: '#1f2f5c', topColor2: '#f4c22b', topPattern: 'stripes', bottomColor: '#f3efe4', sockColor: '#1f2f5c', wrist: 'band', number: 44, top: 'jersey', bottom: 'shorts', socks: 'knee', shoes: 'boot', shoeColor: '#1d1f24', shoeColor2: '#f4c22b' }),
  },
  /* Novelties: not footballers, or not lately. */
  {
    id: 'gordon', name: 'Gordon McAuslane', nick: 'Gumboot', from: 'Tuatapere', price: 1500, superId: 'silver', celebration: 'sheepshear',
    bio: 'Sixty-three. Has not stretched since 1986 and sees no reason to start.', stats: st(48, 82, 62, 42, 80, 76),
    look: look({ sex: 'm', body: 'tall', height: 1.02, skin: '#efc1a2', head: 7, eyes: 'hooded', mood: 'gruff', age: 0.9, freckles: 0.25, eyeColor: '#4a7fb5', brows: 'bushy', nose: 'hooked', mouth: 'thin', hair: 'sidepart', hairColor: '#d9d6cf', hairTip: '#d9d6cf', beard: 'chops', hat: 'flatcap', top: 'longsleeve', topColor: '#1f5b45', topColor2: '#1d1f24', topPattern: 'checks', bottom: 'shorts', bottomColor: '#1f2f5c', socks: 'knee', sockColor: '#9c9a92', shoes: 'gumboot', shoeColor: '#1d1f24', shoeColor2: '#e2472e', useKit: false, number: 63 }),
  },
  {
    id: 'ingrid', name: 'Ingrid Vestergren', nick: 'Nana', from: 'Dannevirke', price: 1500, superId: 'yarn', celebration: 'teatime',
    bio: 'Seventy-one. Knits the socks, bakes the slice, takes the ankles.', stats: st(44, 60, 86, 72, 82, 46),
    look: look({ sex: 'f', body: 'curvy', height: 0.93, skin: '#efc1a2', head: 11, eyes: 'round', mood: 'warm', age: 1, eyeColor: '#4a7fb5', brows: 'thin', nose: 'button', mouth: 'thin', hair: 'bun', hairColor: '#d9d6cf', hairTip: '#d9d6cf', glasses: 'round', top: 'longsleeve', topColor: '#19a7a0', topColor2: '#e85a9b', bottom: 'track', bottomColor: '#19a7a0', socks: 'crew', sockColor: '#e85a9b', shoes: 'runner', shoeColor: '#f3efe4', shoeColor2: '#e85a9b', neck: 'scarf', useKit: false, number: 71 }),
  },
  {
    id: 'clawd', name: 'Clawd', nick: 'Sideways', from: 'Under the wharf, Bluff', price: 2500, superId: 'taniwha', celebration: 'crabwalk',
    bio: 'A crab. Delighted to be here. Has read the rules and found nothing about claws.', stats: st(64, 62, 72, 78, 62, 52),
    look: look({ species: 'crab', body: 'athletic', height: 0.95, skin: '#e8582c', hair: 'shaved', shoes: 'runner', shoeColor: '#f3efe4', shoeColor2: '#19a7a0', number: 1 }),
  },
];
export const rosterById = (id: string) => ROSTER.find(r => r.id === id);
for (const r of ROSTER) { const s = r.stats, t = s.pace + s.shot + s.pass + s.skill + s.tackle + s.body; if (t !== 390) throw new Error(`${r.id} stats total ${t}`); }
/** The goalkeeper. Not selectable, never consulted. His jersey is his own colour whoever he plays for; the team shows in the trim. */
export const DAVE_LOOK: Appearance = look({ species: 'dave', sex: 'm', body: 'tall', height: 1.03, skin: '#efc1a2', head: 3, eyes: 'hooded', eyeColor: '#6b4423', brows: 'arched', nose: 'long', mood: 'weary', age: 0.3, hair: 'sidepart', hairColor: '#2b2a2c', hairTip: '#2b2a2c', beard: 'handlebar', top: 'longsleeve', topColor: '#3d434d', topColor2: '#f4c22b', bottom: 'shorts', bottomColor: '#23262c', socks: 'knee', sockColor: '#3d434d', shoes: 'boot', shoeColor: '#1d1f24', shoeColor2: '#f3efe4', wrist: 'gloves', number: 1 });
