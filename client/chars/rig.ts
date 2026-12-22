// The skeleton, shared by the bake (skin weights) and the runtime (posing).
// The positions below are Clawd's. Each human build brings its own joints in the pack (see people.ts); names, order and axes are the same for all.
// Model space: y up, facing +z, the character's own left is +x. Every bone's bind rotation is identity,
// so a bone's local rotation reads directly as "rotate about model axes".
export type V3 = [number, number, number];
interface BoneDef { name: string; parent: number; pos: V3 }

const defs: [string, string, number, number, number][] = [
  ['hips', '', 0, 0.93, 0],
  ['spine', 'hips', 0, 1.03, -0.005],
  ['chest', 'spine', 0, 1.17, -0.01],
  ['neck', 'chest', 0, 1.43, -0.022],
  ['head', 'neck', 0, 1.525, -0.012],
];
const side = (s: 1 | -1, t: 'L' | 'R') => {
  // Arms hang 45 degrees down in the bind pose: halfway between down and out keeps armpits and shoulders clean both ways.
  const at = (x: number, y: number, z: number): V3 => [x * s, y, z];
  const add = (n: string, p: string, v: V3) => defs.push([n + t, p === 'chest' || p === 'hips' ? p : p + t, ...v]);
  add('clav', 'chest', at(0.03, 1.385, 0.0));
  add('uarm', 'clav', at(0.178, 1.372, -0.018));
  add('farm', 'uarm', at(0.362, 1.188, -0.024));
  add('hand', 'farm', at(0.53, 1.02, -0.004));
  add('idx1', 'hand', at(0.598, 0.948, 0.03));
  add('idx2', 'idx1', at(0.628, 0.914, 0.034));
  add('fin1', 'hand', at(0.6, 0.95, -0.006));
  add('fin2', 'fin1', at(0.632, 0.914, -0.004));
  add('thumb', 'hand', at(0.55, 0.985, 0.036));
  add('thigh', 'hips', at(0.092, 0.905, 0));
  add('shin', 'thigh', at(0.106, 0.5, 0.012));
  add('foot', 'shin', at(0.114, 0.105, -0.022));
  add('toe', 'foot', at(0.128, 0.034, 0.098));
};
side(1, 'L'); side(-1, 'R');
/** Where the face lives. Eyes are spheres; lids are shells that turn about the same centres. */
export const EYE: V3 = [0.044, 1.646, 0.0635];
export const EYE_R = 0.0335;
const face = (n: string, x: number, y: number, z: number) => defs.push([n, 'head', x, y, z]);
face('jaw', 0, 1.6, 0.012);
for (const [s, t] of [[1, 'L'], [-1, 'R']] as const) {
  face('mouth' + t, 0.031 * s, 1.5735, 0.098); face('brow' + t, 0.046 * s, 1.693, 0.1);
  face('lidU' + t, EYE[0] * s, EYE[1], EYE[2]); face('lidD' + t, EYE[0] * s, EYE[1], EYE[2]); face('eye' + t, EYE[0] * s, EYE[1], EYE[2]);
}
face('lipU', 0, 1.578, 0.112); face('lipD', 0, 1.564, 0.11);
// Secondary motion. Springs drive these; with springs off they simply follow their parent.
defs.push(['hairB1', 'head', 0, 1.64, -0.11], ['hairB2', 'hairB1', 0, 1.5, -0.13], ['hairB3', 'hairB2', 0, 1.36, -0.14], ['hairL', 'head', 0.105, 1.66, 0], ['hairR', 'head', -0.105, 1.66, 0], ['hairT', 'head', 0, 1.78, -0.01],
  ['strL', 'chest', 0.035, 1.4, 0.115], ['strR', 'chest', -0.035, 1.4, 0.115], ['tailL', 'hips', 0.08, 0.98, -0.12], ['tailR', 'hips', -0.08, 0.98, -0.12], ['hem', 'hips', 0, 1.0, 0], ['pend', 'chest', 0, 1.37, 0.1]);

// Bones turned half way between their neighbours: they carry the skin where a limb folds or twists. solve.ts sets them last.
for (const s of ['L', 'R']) for (const [n, p, at] of [['dlt', 'clav', 'uarm'], ['elb', 'uarm', 'farm'], ['ftw', 'farm', 'farm'], ['grn', 'hips', 'thigh'], ['kne', 'thigh', 'shin']]) { const d = defs.find(q => q[0] === at + s)!; defs.push([n + s, p === 'hips' ? p : p + s, d[2], d[3], d[4]]); }

const names = defs.map(d => d[0]);
export const BONES: BoneDef[] = defs.map(([name, p, x, y, z]) => ({ name, parent: p ? names.indexOf(p) : -1, pos: [x, y, z] }));
export const B: Record<string, number> = Object.fromEntries(names.map((n, i) => [n, i]));
export const NB = BONES.length;

/** Clawd borrows the skeleton with these joints moved: shoulders out on the shell's rim, eyes up on stalks. */
export const CRAB_EYE: V3 = [0.1, 1.588, 0.1];
export const CRAB_EYE_R = 0.0915;
const crab: Record<string, V3> = { neck: [0, 1.36, 0.05], head: [0, 1.4, 0.05] };
for (const [s, t] of [[1, 'L'], [-1, 'R']] as const) {
  const a = (n: string, x: number, y: number, z: number) => { crab[n + t] = [x * s, y, z]; };
  a('clav', 0.2, 1.24, 0.04); a('uarm', 0.315, 1.235, 0.05); a('farm', 0.455, 1.095, 0.06); a('hand', 0.575, 0.975, 0.075); for (const n of ['idx1', 'idx2', 'fin1', 'fin2']) a(n, 0.625, 0.95, 0.08); a('thumb', 0.62, 0.92, 0.08);
  for (const n of ['lidU', 'lidD', 'eye']) a(n, ...CRAB_EYE); a('brow', 0.1, 1.69, 0.155);
  a('str', 0.27, 1.02, -0.05); a('tail', 0.24, 0.98, -0.12); // the four spare legs
}
export const CRAB_JOINTS = crab;

/** Vertex material ids. The runtime maps each to a colour and a surface response for the current look. */
export const MAT = {
  skin: 0, hair: 1, eye: 2, teeth: 3, mouth: 4, nail: 5, brow: 6, beard: 7,
  top: 8, top2: 9, topRib: 10, topTrim: 11, inner: 12, string: 13, metal: 14, zip: 15,
  bottom: 16, bottomRib: 17, bottomTrim: 18, legging: 19, sock: 20, sock2: 21,
  shoe: 22, shoe2: 23, sole: 24, sole2: 25, lace: 26,
  hat: 27, hat2: 28, frame: 29, lens: 30, mask: 31, wrist: 32, neck: 33,
  shell: 34, shell2: 35, black: 36, white: 37, glove: 38, china: 39, reflect: 40, tea: 41, sleeve: 42, lid: 43, coil: 44, lash: 45, strand: 46,
} as const;
export type MatName = keyof typeof MAT;
export const NMAT = 47;
/** What a human face can do: small moves of the skin, blended on the GPU. The bake writes them in this order (part_human.ts). */
export const EXPR = ['blinkL', 'blinkR', 'wide', 'squint', 'browUpL', 'browUpR', 'browSad', 'browDown', 'smileL', 'smileR', 'frown', 'open', 'purse', 'press', 'snarl', 'stretch', 'part', 'nose'] as const;
export const NX = EXPR.length;
export const FX = Object.fromEntries(EXPR.map((n, i) => [n, i])) as Record<(typeof EXPR)[number], number>;
