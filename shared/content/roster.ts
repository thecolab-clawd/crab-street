// The cast. All fictional. Stats always total 390, so nobody is simply better.
import type { Appearance, RosterEntry, Stats } from '../types.ts';
import { defaultLook } from './cosmetics.ts';

const look = (o: Partial<Appearance>): Appearance => ({ ...defaultLook(), ...o });
const st = (pace: number, shot: number, pass: number, skill: number, tackle: number, body: number): Stats => ({ pace, shot, pass, skill, tackle, body });

export const ROSTER: RosterEntry[] = [
  {
    id: 'mele', name: 'Mele Fonokalafi', nick: 'Freight', from: 'Otara', price: 0, superId: 'comet', celebration: 'fistpump',
    bio: 'Moves pianos for a living. Moves defenders for free.', stats: st(52, 78, 58, 46, 68, 88),
    look: look({ body: 'stocky', height: 1.0, skin: '#a0643c', head: 2, eyes: 'almond', mood: 'warm', eyeColor: '#4a2c17', brows: 'thick', nose: 'broad', mouth: 'full', hair: 'topknot', hairColor: '#17130f', hairTip: '#17130f', top: 'tee', topColor: '#e85a9b', topColor2: '#f3efe4', bottom: 'longshorts', bottomColor: '#1d1f24', socks: 'crew', sockColor: '#f3efe4', shoes: 'hitop', shoeColor: '#e85a9b', shoeColor2: '#f3efe4', wrist: 'bands', number: 8 }),
  },
  {
    id: 'gordon', name: 'Gordon McAuslane', nick: 'Gumboot', from: 'Tuatapere', price: 0, superId: 'silver', celebration: 'sheepshear',
    bio: 'Sixty-three. Has not stretched since 1986 and sees no reason to start.', stats: st(48, 82, 62, 42, 80, 76),
    look: look({ body: 'tall', height: 1.05, skin: '#efc1a2', head: 7, eyes: 'hooded', mood: 'gruff', age: 0.9, freckles: 0.25, eyeColor: '#4a7fb5', brows: 'bushy', nose: 'hooked', mouth: 'thin', hair: 'sidepart', hairColor: '#d9d6cf', hairTip: '#d9d6cf', beard: 'chops', hat: 'flatcap', top: 'swanny', topColor: '#1f5b45', topColor2: '#1d1f24', topPattern: 'checks', bottom: 'stubbies', bottomColor: '#1f2f5c', socks: 'knee', sockColor: '#9c9a92', shoes: 'gumboot', shoeColor: '#1d1f24', shoeColor2: '#e2472e', useKit: false, number: 63 }),
  },
  {
    id: 'priya', name: 'Priya Venkataswami', nick: 'Two Minutes', from: 'Sandringham', price: 0, superId: 'neon', celebration: 'floss',
    bio: 'Always two minutes away. Has never once been two minutes away. On the pitch, somehow, early.', stats: st(80, 54, 70, 84, 50, 52),
    look: look({ body: 'slim', height: 0.95, skin: '#b97c50', head: 4, eyes: 'round', mood: 'delighted', eyeColor: '#4a2c17', brows: 'arched', nose: 'straight', mouth: 'wide', hair: 'ponytail', hairColor: '#17130f', hairTip: '#8a4fff', top: 'jersey', topColor: '#6a3fa8', topColor2: '#f4c22b', bottom: 'leggings', bottomColor: '#1f2f5c', socks: 'ankle', shoes: 'futsal', shoeColor: '#f4c22b', shoeColor2: '#6a3fa8', wrist: 'watch', number: 2 }),
  },
  {
    id: 'zeke', name: 'Zeke Adeyinka-Bell', nick: 'Upstairs', from: 'Mangere Bridge', price: 0, superId: 'fantail', celebration: 'robot',
    bio: 'One metre ninety, two metres ten with the hair. Wins every header, including some that were not his.', stats: st(66, 70, 60, 66, 58, 70),
    look: look({ body: 'tall', height: 1.07, skin: '#51301f', head: 3, eyes: 'almond', mood: 'cocky', eyeColor: '#4a2c17', brows: 'natural', nose: 'broad', mouth: 'full', hair: 'hightop', hairColor: '#17130f', hairTip: '#17130f', beard: 'goatee', top: 'singlet', topColor: '#ff8a1f', topColor2: '#1d1f24', bottom: 'longshorts', bottomColor: '#ff8a1f', socks: 'knee', sockColor: '#f3efe4', shoes: 'hitop', shoeColor: '#1d1f24', shoeColor2: '#ff8a1f', wrist: 'band', neck: 'chain', number: 23 }),
  },
  {
    id: 'bex', name: 'Bex Harkerson', nick: 'Live Wire', from: 'Invercargill', price: 0, superId: 'comet', celebration: 'aeroplane',
    bio: 'Apprentice sparky. Will tell you your wiring is illegal while going past you.', stats: st(74, 62, 60, 56, 78, 60),
    look: look({ body: 'athletic', height: 0.98, skin: '#f6d3bd', head: 0, eyes: 'wide', mood: 'wry', freckles: 1, eyeColor: '#5d7a3f', brows: 'flat', nose: 'snub', mouth: 'smirk', hair: 'longbraids', hairColor: '#c2562a', hairTip: '#c2562a', hat: 'beanie', top: 'hivis', topColor: '#ff8a1f', topColor2: '#c8f23c', bottom: 'cargo', bottomColor: '#1f2f5c', socks: 'crew', sockColor: '#53565c', shoes: 'workboot', shoeColor: '#8a6240', shoeColor2: '#1d1f24', useKit: false, number: 4 }),
  },
  {
    id: 'callum', name: 'Callum Pymble', nick: 'Pivot Table', from: 'Karori', price: 0, superId: 'silver', celebration: 'bow',
    bio: 'Accountant. Has a spreadsheet of your weak foot. Shares it freely.', stats: st(54, 64, 90, 60, 66, 56),
    look: look({ body: 'slim', height: 1.04, skin: '#f6d3bd', head: 3, eyes: 'sleepy', mood: 'wry', freckles: 0.35, eyeColor: '#7d8a93', brows: 'thin', nose: 'long', mouth: 'thin', hair: 'sidepart', hairColor: '#94602f', hairTip: '#94602f', glasses: 'square', top: 'longsleeve', topColor: '#2c6fd1', topColor2: '#f3efe4', topPattern: 'hoops', bottom: 'shorts', bottomColor: '#c9ae82', socks: 'knee', sockColor: '#f3efe4', shoes: 'chunky', shoeColor: '#f3efe4', shoeColor2: '#2c6fd1', wrist: 'watch', number: 15 }),
  },
  {
    id: 'ingrid', name: 'Ingrid Vestergren', nick: 'Nana', from: 'Dannevirke', price: 400, superId: 'yarn', celebration: 'teatime',
    bio: 'Seventy-one. Knits the socks, bakes the slice, takes the ankles.', stats: st(44, 60, 86, 72, 82, 46),
    look: look({ body: 'curvy', height: 0.92, skin: '#efc1a2', head: 2, eyes: 'round', mood: 'warm', age: 1, eyeColor: '#4a7fb5', brows: 'thin', nose: 'button', mouth: 'thin', hair: 'bun', hairColor: '#d9d6cf', hairTip: '#d9d6cf', glasses: 'round', top: 'track', topColor: '#19a7a0', topColor2: '#e85a9b', bottom: 'track', bottomColor: '#19a7a0', socks: 'slouch', sockColor: '#e85a9b', shoes: 'chunky', shoeColor: '#f3efe4', shoeColor2: '#e85a9b', neck: 'scarf', useKit: false, number: 71 }),
  },
  {
    id: 'roxy', name: 'Roxy Caldera', nick: 'Feedback', from: 'Karangahape Road', price: 500, superId: 'neon', celebration: 'kneeslide',
    bio: 'Bass player. Three bands, two of them speaking. Plays football at the same volume.', stats: st(76, 74, 48, 76, 66, 50),
    look: look({ body: 'slim', height: 0.99, skin: '#f6d3bd', head: 6, eyes: 'sharp', mood: 'fierce', eyeColor: '#5d7a3f', brows: 'slit', nose: 'straight', mouth: 'pout', hair: 'mohawk', hairColor: '#ff4fa0', hairTip: '#ffd35c', top: 'singlet', topColor: '#1d1f24', topColor2: '#ff4fa0', topPattern: 'splat', bottom: 'jeans', bottomColor: '#53565c', socks: 'crew', sockColor: '#1d1f24', shoes: 'workboot', shoeColor: '#1d1f24', shoeColor2: '#ff4fa0', wrist: 'beads', neck: 'chain', tattoo: 'tris', useKit: false, number: 13 }),
  },
  {
    id: 'faisal', name: 'Faisal Noorzadeh', nick: 'The Meter', from: 'Mount Roskill', price: 500, superId: 'yarn', celebration: 'shrug',
    bio: 'Drove taxis for nineteen years. Knows every back road to goal and will explain them.', stats: st(56, 76, 80, 68, 54, 56),
    look: look({ body: 'stocky', height: 0.97, skin: '#cf9468', head: 5, eyes: 'hooded', mood: 'warm', age: 0.45, eyeColor: '#6b4423', brows: 'bushy', nose: 'hooked', mouth: 'neutral', hair: 'buzz', hairColor: '#2c1d14', hairTip: '#2c1d14', beard: 'full', hat: 'bucket', top: 'track', topColor: '#7a2331', topColor2: '#c9ae82', bottom: 'track', bottomColor: '#7a2331', socks: 'ankle', shoes: 'slipon', shoeColor: '#1d1f24', shoeColor2: '#f3efe4', neck: 'chain', useKit: false, number: 19 }),
  },
  {
    id: 'odette', name: 'Odette Kasongira', nick: 'Interest Free', from: 'Palmerston North', price: 600, superId: 'taniwha', celebration: 'backflip',
    bio: 'Buys time on the ball. Never seems to pay it back.', stats: st(82, 68, 60, 74, 48, 58),
    look: look({ body: 'athletic', height: 1.02, skin: '#6b3e26', head: 6, eyes: 'sharp', mood: 'cocky', eyeColor: '#4a2c17', brows: 'arched', nose: 'broad', mouth: 'full', hair: 'boxbraids', hairColor: '#17130f', hairTip: '#27c4b5', top: 'bomber', topColor: '#1f5b45', topColor2: '#ff8a1f', bottom: 'joggers', bottomColor: '#1d1f24', socks: 'crew', sockColor: '#f3efe4', shoes: 'moon', shoeColor: '#f3efe4', shoeColor2: '#19a7a0', neck: 'cord', useKit: false, number: 0 }),
  },
  {
    id: 'kahu', name: 'Kahu Rangihuna-Lowe', nick: 'High Tide', from: 'Raglan', price: 600, superId: 'taniwha', celebration: 'worm',
    bio: 'Turns up when the surf is flat. Plays barefoot in case it is not.', stats: st(78, 56, 66, 86, 46, 58),
    look: look({ body: 'athletic', height: 1.0, skin: '#a0643c', head: 1, eyes: 'sleepy', mood: 'sleepy', freckles: 0.3, eyeColor: '#6b4423', brows: 'natural', nose: 'broad', mouth: 'smirk', hair: 'waves', hairColor: '#4a2f1d', hairTip: '#dcc07c', beard: 'stubble', mask: 'zinc', top: 'oversize', topColor: '#f3efe4', topColor2: '#19a7a0', topPattern: 'fade', bottom: 'longshorts', bottomColor: '#19a7a0', socks: 'none', shoes: 'barefoot', neck: 'cord', wrist: 'beads', number: 7 }),
  },
  {
    id: 'sol', name: 'Soledad Quintrell', nick: 'Overtime', from: 'Newtown', price: 700, superId: 'fantail', celebration: 'aeroplane',
    bio: 'Night-shift nurse. This is her breakfast.', stats: st(70, 60, 78, 64, 72, 46),
    look: look({ body: 'curvy', height: 0.94, skin: '#e0a985', head: 0, eyes: 'round', mood: 'easy', freckles: 0.4, eyeColor: '#6b4423', brows: 'thick', nose: 'button', mouth: 'full', hair: 'curls', hairColor: '#2c1d14', hairTip: '#8e3b1c', hat: 'headband', top: 'crophoodie', topColor: '#f4c22b', topColor2: '#e2472e', bottom: 'leggings', bottomColor: '#7a2331', socks: 'slouch', sockColor: '#f3efe4', shoes: 'runner', shoeColor: '#e2472e', shoeColor2: '#f4c22b', number: 24 }),
  },
  {
    id: 'jun', name: 'Jun Hasegai', nick: 'Decimal', from: 'Albany', price: 800, superId: 'fantail', celebration: 'robot',
    bio: 'Speedrunner. Considers the first half a tutorial.', stats: st(72, 58, 72, 92, 44, 52),
    look: look({ body: 'slim', height: 0.98, skin: '#efc1a2', head: 4, eyes: 'mono', mood: 'focused', eyeColor: '#4a2c17', brows: 'flat', nose: 'straight', mouth: 'neutral', hair: 'spikes', hairColor: '#17130f', hairTip: '#3f6bff', hat: 'headphones', top: 'hoodie', topColor: '#53565c', topColor2: '#c8f23c', bottom: 'joggers', bottomColor: '#1d1f24', socks: 'crew', sockColor: '#c8f23c', shoes: 'moon', shoeColor: '#1d1f24', shoeColor2: '#c8f23c', useKit: false, number: 99 }),
  },
  {
    id: 'shane', name: 'Shane Twizelton', nick: 'Ute', from: 'Huntly', price: 800, superId: 'comet', celebration: 'kneeslide',
    bio: 'Mullet older than two of his team-mates. Will give you a lift. Will not turn the music down.', stats: st(60, 86, 46, 50, 74, 74),
    look: look({ body: 'stocky', height: 1.03, skin: '#efc1a2', head: 1, eyes: 'hooded', mood: 'cocky', age: 0.35, eyeColor: '#3f7f86', brows: 'thick', nose: 'broken', mouth: 'wide', hair: 'mullet', hairColor: '#b98a48', hairTip: '#dcc07c', beard: 'handlebar', glasses: 'wrap', top: 'singlet', topColor: '#1d1f24', topColor2: '#f3efe4', bottom: 'stubbies', bottomColor: '#2c6fd1', socks: 'hooped', sockColor: '#f3efe4', shoes: 'jandal', shoeColor: '#1d1f24', shoeColor2: '#e2472e', tattoo: 'bolt', useKit: false, number: 44 }),
  },
  {
    id: 'clawd', name: 'Clawd', nick: 'Sideways', from: 'Under the wharf, Bluff', price: 2500, superId: 'taniwha', celebration: 'crabwalk',
    bio: 'A crab. Delighted to be here. Has read the rules and found nothing about claws.', stats: st(64, 62, 72, 78, 62, 52),
    look: look({ species: 'crab', body: 'athletic', height: 0.95, skin: '#e8582c', hair: 'shaved', shoes: 'runner', shoeColor: '#f3efe4', shoeColor2: '#19a7a0', number: 1 }),
  },
];
export const rosterById = (id: string) => ROSTER.find(r => r.id === id);
for (const r of ROSTER) { const s = r.stats, t = s.pace + s.shot + s.pass + s.skill + s.tackle + s.body; if (t !== 390) throw new Error(`${r.id} stats total ${t}`); }
/** The goalkeeper. Not selectable, never consulted. */
export const DAVE_LOOK: Appearance = look({ species: 'dave', body: 'tall', height: 1.04, skin: '#efc1a2', head: 3, eyes: 'hooded', eyeColor: '#6b4423', brows: 'arched', nose: 'long', mood: 'weary', age: 0.4, hair: 'sidepart', hairColor: '#2b2a2c', hairTip: '#2b2a2c', beard: 'handlebar', top: 'longsleeve', number: 1 });
