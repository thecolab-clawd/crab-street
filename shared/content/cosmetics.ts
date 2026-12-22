// The full cosmetic catalogue and the only gate untrusted looks pass through.
// The server imports this file: no DOM, no three.
import type { Appearance, CosmeticItem, CosmeticSlot, Kit } from '../types.ts';
import { BALLS } from './balls.ts';
import { SUPERS } from './powerups.ts';

type Row = [id: string, name: string, price: number, rarity: 0 | 1 | 2 | 3, blurb?: string];
const slot = (s: CosmeticSlot, rows: Row[], colors?: string[]): CosmeticItem[] =>
  rows.map(([id, name, price, rarity, blurb]) => ({ id, name, slot: s, price, rarity, ...(blurb ? { blurb } : {}), ...(colors ? { colors } : {}) }));

export const SKIN_TONES = ['#f6d3bd', '#efc1a2', '#e0a985', '#cf9468', '#b97c50', '#a0643c', '#85502f', '#6b3e26', '#51301f', '#3b241a'];
export const HAIR_COLORS = ['#17130f', '#2c1d14', '#4a2f1d', '#6e4526', '#94602f', '#b98a48', '#dcc07c', '#8e3b1c', '#c2562a', '#8f8b86', '#d9d6cf', '#ff4fa0', '#27c4b5', '#3f6bff', '#7bd13c', '#8a4fff'];
export const EYE_COLORS = ['#4a2c17', '#6b4423', '#8a6a35', '#5d7a3f', '#3f7f86', '#4a7fb5', '#7d8a93', '#b0762a'];
export const CLOTH_COLORS = ['#f3efe4', '#1d1f24', '#53565c', '#9c9a92', '#e2472e', '#ff8a1f', '#f4c22b', '#3c9a4e', '#1f5b45', '#19a7a0', '#2c6fd1', '#1f2f5c', '#6a3fa8', '#e85a9b', '#7a2331', '#8a6240', '#c9ae82', '#c8f23c'];

export const COSMETICS: CosmeticItem[] = [
  ...slot('hair', [
    ['shaved', 'Shaved', 0, 0, 'Aerodynamic. Cold.'], ['buzz', 'Buzz Cut', 0, 0, 'Number two all over, done in the garage.'],
    ['crop', 'Textured Crop', 0, 0, 'Every second bloke at the bus stop.'], ['fade', 'Skin Fade', 0, 0, 'Fresh on Friday, gone by Tuesday.'],
    ['skinline', 'Skin Fade and Line', 250, 1, 'One line. Ruler not included.'], ['sidepart', 'Side Part', 0, 0, 'Has a mortgage.'],
    ['quiff', 'Quiff', 200, 1, 'Structural. Consented by council.'], ['spikes', 'Short and Spiky', 200, 1, 'Bleached tips, if you are brave.'],
    ['curls', 'Taper and Curls', 0, 0, 'They do what they like.'], ['afro', 'Afro', 250, 1, 'Counts as headgear in some weather.'],
    ['hightop', 'High-top', 350, 1, 'Adds eleven centimetres on paper.'], ['locs', 'Locs, Tied Up', 300, 1, 'Years of work. Do not touch them.'],
    ['cornrows', 'Cornrows', 300, 1, 'Four hours at Aunty\'s kitchen table.'], ['boxbraids', 'Box Braids, Tied Back', 350, 1, 'Swing on a turn like nothing else.'],
    ['longbraids', 'Long Braids', 300, 1, 'Two, to the waist, tied tight.'], ['mullet', 'Mullet', 400, 2, 'Business up front. Ute out the back.'],
    ['bun', 'Low Bun', 0, 0, 'Practical since forever.'], ['topknot', 'Top-knot', 200, 1, 'Undercut below, ideas above.'],
    ['ponytail', 'High Ponytail', 0, 0, 'High, tight, fast.'], ['pigtails', 'Pigtails', 200, 1, 'Underestimate them. Go on.'],
    ['bob', 'Bob', 0, 0, 'Sharper than the tackle.'], ['undercut', 'Slicked Undercut', 200, 1, 'Combed on Friday. Still combed.'], ['middlepart', 'Middle Part', 0, 0, 'Curtains. Open.'], ['twists', 'Short Twists', 250, 1, 'Every one done by hand.'],
    ['mohawk', 'Mohawk Fade', 500, 2, 'Will not fit in the car.'], ['long', 'Long and Straight', 0, 0, 'Takes a while to dry.'],
    ['waves', 'Long Waves', 250, 1, 'Salt water, no product.'],
  ], HAIR_COLORS),
  ...slot('beard', [
    ['none', 'Clean', 0, 0], ['stubble', 'Stubble', 0, 0, 'Missed two mornings.'], ['moustache', 'Moustache', 150, 0, 'Started for charity. Stayed.'],
    ['goatee', 'Goatee', 150, 0, 'It was 1998 when he last checked.'], ['short', 'Short Beard', 150, 0, 'Tidy.'], ['full', 'Full Beard', 250, 1, 'Keeps the soup.'],
    ['big', 'Big Bushy One', 450, 2, 'Something lives in there.'], ['handlebar', 'Handlebar', 400, 2, 'Waxed. By appointment.'], ['chops', 'Chops', 300, 1, 'Runs in the family, down the cheeks.'],
  ], HAIR_COLORS),
  ...slot('hat', [
    ['none', 'No Hat', 0, 0], ['cap', 'Cap', 150, 0, 'Curved peak, honest work.'], ['capback', 'Backwards Cap', 150, 0, 'Same cap. More opinions.'],
    ['beanie', 'Beanie', 150, 0, 'Knitted locally, by someone called Dave.'], ['pompom', 'Pom-pom Beanie', 300, 1, 'The pom-pom is load bearing.'],
    ['bucket', 'Bucket Hat', 250, 1, 'Fits a whole bucket.'], ['flatcap', 'Flat Cap', 300, 1, 'Smells faintly of dog.'],
    ['headband', 'Sweatband', 100, 0, 'Sweat stays in the hair.'], ['visor', 'Visor', 200, 1, 'All peak, no commitment.'],
    ['headphones', 'Headphones', 500, 2, 'Cannot hear you calling for it.'], ['roadcone', 'Road Cone', 1500, 3, 'Property of the council. Expect delays.'],
  ], CLOTH_COLORS),
  ...slot('glasses', [
    ['none', 'No Glasses', 0, 0], ['round', 'Round Specs', 150, 0, 'Reads the game. Also books.'], ['square', 'Square Frames', 150, 0, 'Two for one at the mall.'],
    ['shades', 'Shades', 300, 1, 'At night? At night.'], ['wrap', 'Servo Wraparounds', 350, 1, 'Nineteen dollars at the petrol station.'], ['goggles', 'Sports Goggles', 400, 2, 'Mum insisted.'],
  ]),
  ...slot('mask', [
    ['none', 'No Mask', 0, 0], ['cloth', 'Cloth Mask', 150, 0, 'Nobody can see you smile.'], ['bandana', 'Bandana', 250, 1, 'Dusty out.'], ['zinc', 'Zinc Stripe', 100, 0, 'Burn time: nine minutes.'],
  ], CLOTH_COLORS),
  ...slot('top', [
    ['tee', 'Tee', 0, 0, 'It is a T-shirt.'], ['oversize', 'Oversized Tee', 100, 0, 'Room for a friend.'], ['jersey', 'Football Jersey', 0, 0, 'Proper collar, proper numbers.'],
    ['longsleeve', 'Long Sleeve', 0, 0, 'For the shady side of the street.'], ['singlet', 'Singlet', 100, 0, 'Sun\'s out.'], ['hoodie', 'Hoodie', 250, 1, 'Drawstrings survive most washes.'],
    ['crophoodie', 'Crop Hoodie', 300, 1, 'Half the hoodie, same price.'], ['bomber', 'Bomber', 500, 2, 'Orange inside. Nobody will know.'],
    ['puffer', 'Puffer Vest', 450, 2, 'Arms cold. Core extremely warm.'], ['swanny', 'Checked Wool Shirt', 600, 2, 'Weighs four kilos wet. Never comes off.'],
    ['track', 'Track Jacket', 350, 1, 'Zip goes all the way up.'], ['hivis', 'Hi-vis Vest', 400, 2, 'You may now stand anywhere.'], ['tails', 'Tailcoat', 1200, 3, 'Dave kept goal in it for years. It has been cleaned.'],
  ], CLOTH_COLORS),
  ...slot('bottom', [
    ['shorts', 'Shorts', 0, 0], ['stubbies', 'Stubbies', 200, 1, 'Brief, and to the point.'], ['longshorts', 'Long Shorts', 0, 0, 'Below the knee, above the law.'],
    ['joggers', 'Joggers', 100, 0, 'Have never jogged.'], ['cargo', 'Cargo Pants', 250, 1, 'Pockets: six. Contents: one receipt.'], ['jeans', 'Jeans', 200, 0, 'Bold choice for football.'],
    ['leggings', 'Leggings and Shorts', 150, 0, 'Warm and quick.'], ['track', 'Track Pants', 200, 1, 'Swish.'],
  ], CLOTH_COLORS),
  ...slot('socks', [
    ['none', 'No Socks', 0, 0], ['ankle', 'Ankle Socks', 0, 0], ['crew', 'Crew Socks', 0, 0], ['knee', 'Long Socks', 100, 0, 'Pulled right up.'],
    ['hooped', 'Hooped Socks', 200, 1, 'Two hoops faster.'], ['slouch', 'Slouch Socks', 150, 0, 'Given up, stylishly.'],
  ], CLOTH_COLORS),
  ...slot('shoes', [
    ['boot', 'Turf Boots', 0, 0, 'Moulded studs. No promises.'], ['runner', 'Runners', 0, 0, 'Done some kilometres.'], ['futsal', 'Flat Soles', 0, 0, 'Gum sole, clean touch.'], ['hitop', 'Hi-tops', 300, 1, 'Ankles by appointment only.'],
    ['chunky', 'Chunky Dads', 350, 1, 'Four soles in one.'], ['slipon', 'Slip-ons', 150, 0, 'No laces, no worries.'], ['workboot', 'Work Boots', 350, 1, 'Steel cap. Shins beware.'],
    ['jandal', 'Jandals', 200, 1, 'Formal ones.'], ['gumboot', 'Gumboots', 600, 2, 'Paddock not included.'], ['moon', 'Moon Runners', 900, 3, 'Air in the sole, ideas in the head.'], ['barefoot', 'Bare Feet', 0, 0, 'Supermarket approved.'],
  ], CLOTH_COLORS),
  ...slot('wrist', [
    ['none', 'Nothing', 0, 0], ['band', 'Sweatband', 50, 0], ['bands', 'Two Sweatbands', 100, 0, 'Symmetry.'], ['watch', 'Digital Watch', 200, 1, 'Beeps on the hour, every hour.'],
    ['tape', 'Wrist Tape', 100, 0, 'Nothing is injured.'], ['beads', 'Beads', 100, 0, 'From the market.'], ['gloves', 'Keeper Gloves', 400, 1, 'Nobody will pass to you. Good.'],
  ], CLOTH_COLORS),
  ...slot('neck', [
    ['none', 'Nothing', 0, 0], ['chain', 'Chain', 400, 2, 'Real, according to Tony.'], ['cord', 'Cord and Bead', 100, 0], ['scarf', 'Wool Scarf', 300, 1, 'A Dave original.'], ['whistle', 'Whistle', 200, 1, 'Has never been the referee.'],
  ], CLOTH_COLORS),
  ...slot('tattoo', [
    ['none', 'None', 0, 0], ['bars', 'Bars', 150, 0, 'Two lines. No story.'], ['bolt', 'Zigzag', 200, 1, 'Seemed quick at the time.'], ['dots', 'Dot Grid', 200, 1, 'Graph paper.'],
    ['tris', 'Triangles', 250, 1, 'Geometry teacher approved.'], ['circuit', 'Circuit', 400, 2, 'Do not get wet.'], ['checker', 'Checkerboard', 300, 1, 'Knight to elbow four.'],
  ]),
  ...slot('eyes', [['almond', 'Almond', 0, 0], ['round', 'Round', 0, 0], ['hooded', 'Hooded', 0, 0], ['sharp', 'Sharp', 0, 0], ['sleepy', 'Sleepy', 0, 0], ['wide', 'Wide Awake', 0, 0], ['mono', 'Single Lid', 0, 0]], EYE_COLORS),
  ...slot('brows', [['natural', 'Natural', 0, 0], ['thick', 'Thick', 0, 0], ['thin', 'Thin', 0, 0], ['arched', 'Arched', 0, 0], ['flat', 'Flat', 0, 0], ['slit', 'Slit', 100, 1], ['bushy', 'Bushy', 0, 0]]),
  ...slot('nose', [['straight', 'Straight', 0, 0], ['button', 'Button', 0, 0], ['broad', 'Broad', 0, 0], ['long', 'Long', 0, 0], ['hooked', 'Roman', 0, 0], ['snub', 'Snub', 0, 0], ['broken', 'Twice Broken', 100, 1]]),
  ...slot('mouth', [['neutral', 'Neutral', 0, 0], ['full', 'Full', 0, 0], ['thin', 'Thin', 0, 0], ['wide', 'Wide', 0, 0], ['smirk', 'Smirk', 0, 0], ['pout', 'Pout', 0, 0]]),
  ...slot('celebration', [
    ['kneeslide', 'Knee Slide', 0, 0, 'On concrete. Think about it.'], ['aeroplane', 'Aeroplane', 0, 0, 'Domestic flights only.'], ['robot', 'The Robot', 250, 1, 'Firmware from 1983.'],
    ['backflip', 'Backflip', 600, 2, 'Insurance void.'], ['shrug', 'Big Shrug', 200, 1, 'Dunno. Just happened.'], ['worm', 'The Worm', 500, 2, 'After rain.'],
    ['fistpump', 'Fist Pumps', 0, 0, 'Three is polite.'], ['floss', 'Hip Swinger', 300, 1, 'Learned from a nephew.'], ['bow', 'Take a Bow', 200, 1, 'You are too kind. So is he.'],
    ['sheepshear', 'Sheep Shearer', 700, 3, 'Forty-four seconds, clean.'], ['teatime', 'Tea Time', 700, 3, 'Milk in last.'], ['crabwalk', 'Sideways', 900, 3, 'The only correct direction.'],
  ]),
  ...BALLS.map((b): CosmeticItem => ({ id: b.id, name: b.name, slot: 'ball', price: b.price, rarity: b.rarity, blurb: b.blurb })),
  ...SUPERS.map((s, i): CosmeticItem => ({ id: s.id, name: s.name, slot: 'super', price: i ? 500 + i * 100 : 0, rarity: i ? 2 : 0, blurb: s.blurb, colors: [s.color, s.color2] })),
];

const bySlot = new Map<CosmeticSlot, Map<string, CosmeticItem>>();
for (const c of COSMETICS) { let m = bySlot.get(c.slot); if (!m) bySlot.set(c.slot, m = new Map()); m.set(c.id, c); }
export const cosmetic = (s: CosmeticSlot, id: string) => bySlot.get(s)?.get(id);
export const cosmeticsFor = (s: CosmeticSlot) => [...(bySlot.get(s)?.values() ?? [])];

export const BODIES: Appearance['body'][] = ['slim', 'athletic', 'stocky', 'tall', 'curvy'];
/** Face shapes, in the order of FACES_LIB in tools/bake/builds.ts. The first eight keep the numbers old saves use. */
export const HEAD_SHAPES = ['Oval', 'Square', 'Round', 'Long', 'Heart', 'Heavy Jaw', 'Diamond', 'Weathered', 'Lean', 'Broad', 'Chiselled', 'Soft', 'High Cheek', 'Sharp', 'Rugged', 'Narrow'];
export const PATTERNS: Kit['pattern'][] = ['plain', 'hoops', 'stripes', 'sash', 'halves', 'checks', 'fade', 'splat'];
const MOODS: NonNullable<Appearance['mood']>[] = ['easy', 'cocky', 'sleepy', 'focused', 'delighted', 'warm', 'gruff', 'wry', 'fierce', 'weary'];
const SPECIES: Appearance['species'][] = ['human', 'crab', 'dave'];

export function defaultLook(): Appearance {
  return {
    species: 'human', body: 'athletic', height: 1, skin: '#cf9468', head: 0, eyes: 'almond', eyeColor: '#4a2c17', brows: 'natural', nose: 'straight', mouth: 'neutral',
    hair: 'crop', hairColor: '#2c1d14', hairTip: '#2c1d14', beard: 'none', hat: 'none', glasses: 'none', mask: 'none',
    top: 'jersey', topColor: '#e2472e', topColor2: '#f3efe4', topPattern: 'plain', bottom: 'shorts', bottomColor: '#1d1f24', socks: 'knee', sockColor: '#f3efe4',
    shoes: 'boot', shoeColor: '#f3efe4', shoeColor2: '#e2472e', wrist: 'none', neck: 'none', tattoo: 'none', useKit: true, number: 10,
  };
}

/** Appearance keys whose value is an id in the catalogue slot of the same name. */
const ID_KEYS = ['eyes', 'brows', 'nose', 'mouth', 'hair', 'beard', 'hat', 'glasses', 'mask', 'top', 'bottom', 'socks', 'shoes', 'wrist', 'neck', 'tattoo'] as const;
const COLOR_KEYS = ['skin', 'eyeColor', 'hairColor', 'hairTip', 'topColor', 'topColor2', 'bottomColor', 'sockColor', 'shoeColor', 'shoeColor2'] as const;

/** Builds a fresh, fully valid look from anything at all. Never throws and never keeps unknown keys. */
export function validateLook(x: unknown): Appearance {
  const out = defaultLook(), o = out as unknown as Record<string, unknown>;
  if (!x || typeof x !== 'object') return out;
  // Own properties only, read once each, so neither prototypes nor getters can surprise us.
  const src: Record<string, unknown> = {};
  try { for (const k of [...Object.keys(out), 'sex', 'mood', 'age', 'freckles']) if (Object.prototype.hasOwnProperty.call(x, k)) src[k] = (x as Record<string, unknown>)[k]; } catch { return out; }
  const pick = <T>(v: unknown, list: readonly T[], d: T) => (list.includes(v as T) ? (v as T) : d);
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  out.species = pick(src.species, SPECIES, out.species);
  out.body = pick(src.body, BODIES, out.body);
  out.height = Math.round(num(src.height, 0.9, 1.1, 1) * 1000) / 1000;
  out.head = Math.floor(num(src.head, 0, HEAD_SHAPES.length - 1, 0));
  out.topPattern = pick(src.topPattern, PATTERNS, out.topPattern);
  out.number = Math.floor(num(src.number, 0, 99, 10));
  // Optional face details: only present when given and sane.
  if (MOODS.includes(src.mood as NonNullable<Appearance['mood']>)) out.mood = src.mood as Appearance['mood'];
  for (const k of ['age', 'freckles'] as const) if (typeof src[k] === 'number') { const v = Math.round(num(src[k], 0, 1, 0) * 100) / 100; if (v > 0) out[k] = v; }
  if (src.sex === 'm' || src.sex === 'f') out.sex = src.sex;
  if (typeof src.useKit === 'boolean') out.useKit = src.useKit;
  for (const k of ID_KEYS) { const v = src[k]; if (typeof v === 'string' && bySlot.get(k)!.has(v)) o[k] = v; }
  for (const k of COLOR_KEYS) { const v = src[k]; if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) o[k] = v.toLowerCase(); }
  return out;
}

/** A plausible person, not a fruit salad: rarer pieces turn up less often and shoes tend to match the top. */
export function randomLook(rng: () => number): Appearance {
  const any = <T>(a: readonly T[]) => a[Math.min(a.length - 1, Math.floor(rng() * a.length))];
  const id = (s: CosmeticSlot, bare = 0) => {
    if (rng() < bare) return 'none';
    const items = cosmeticsFor(s), w = items.map(i => (i.id === 'none' ? 0 : [6, 3, 1.2, 0.3][i.rarity]));
    let r = rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) if ((r -= w[i]) <= 0 && w[i]) return items[i].id;
    return items[0].id;
  };
  const sex = rng() < 0.5 ? 'f' as const : 'm' as const, skinI = Math.floor(rng() * SKIN_TONES.length), natural = HAIR_COLORS.slice(0, skinI > 5 ? 3 : 9);
  const hairColor = rng() < 0.12 ? any(HAIR_COLORS.slice(9)) : any(natural), top = any(CLOTH_COLORS), accent = any(CLOTH_COLORS);
  return validateLook({
    ...defaultLook(), sex, body: any(BODIES), height: 0.95 + rng() * 0.09, skin: SKIN_TONES[skinI], head: Math.floor(rng() * HEAD_SHAPES.length),
    eyes: id('eyes'), eyeColor: any(skinI > 4 ? EYE_COLORS.slice(0, 3) : EYE_COLORS), brows: id('brows'), nose: id('nose'), mouth: id('mouth'),
    hair: id('hair'), hairColor, hairTip: rng() < 0.15 ? any(HAIR_COLORS) : hairColor, beard: sex === 'f' ? 'none' : id('beard', 0.55), hat: id('hat', 0.85), glasses: id('glasses', 0.92), mask: id('mask', 0.95), mood: any(MOODS), freckles: rng() < 0.2 && skinI < 6 ? 0.8 : 0,
    top: rng() < 0.75 ? 'jersey' : 'longsleeve', topColor: top, topColor2: accent, topPattern: any(PATTERNS), bottom: 'shorts', bottomColor: any(CLOTH_COLORS), socks: any(['knee', 'knee', 'hooped', 'crew']), sockColor: any([CLOTH_COLORS[0], CLOTH_COLORS[1], top]),
    shoes: 'boot', shoeColor: any(CLOTH_COLORS), shoeColor2: accent, wrist: id('wrist', 0.6), neck: id('neck', 0.75), tattoo: id('tattoo', 0.7), number: 1 + Math.floor(rng() * 98),
  });
}
