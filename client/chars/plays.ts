// Things done for show: goal celebrations, sulking, emotes and the idles behind the menus. Times in seconds; all of them loop.
import { PK, TAU, add, clamp, hump, keys, lerp, set, ss, type Clip } from './pose.ts';
import { butler, carry, clip, face, type Motion } from './motion.ts';
import { tea } from './acts.ts';

type P = Partial<Record<keyof typeof PK, number>>;
const arms = (F: number, A: number, E: number, o: { T?: number; W?: number; H?: number; g?: number; C?: number } = {}): P => { const r: Record<string, number> = {}; for (const s of ['L', 'R']) { r['armF' + s] = F; r['armA' + s] = A; r['armE' + s] = E; r['armT' + s] = o.T ?? 0; r['armW' + s] = o.W ?? 0; r['armH' + s] = o.H ?? 0; r['grip' + s] = o.g ?? 0.2; r['armC' + s] = o.C ?? 0; } return r as P; };
const feet = (m: Motion, key: string, w: number, z: number, o: { y?: number; pitch?: number; yaw?: number; dz?: number } = {}, ease = 0.18) => { for (const i of [0, 1]) m.feet.put(i, key, { x: i ? -w : w, y: o.y ?? 0, z: z + (i ? -(o.dz ?? 0) : o.dz ?? 0), pitch: o.pitch ?? 0, yaw: o.yaw ?? 0.15 }, ease, (o.y ?? 0) > 0.02 ? 0 : 1); };
const still = (m: Motion) => { m.vx = m.vz = 0; carry(m); };

const FLIP: Clip = { rootRX: [0, 0, 0.45, 0, 0.62, -0.7, 0.8, -2.7, 0.98, -5.2, 1.08, -TAU, 2.6, -TAU], rootY: [0, 0, 0.42, 0, 0.6, 0.4, 0.78, 0.72, 0.95, 0.36, 1.08, 0, 2.6, 0], hipY: [0, -0.02, 0.3, -0.34, 0.48, -0.02, 1.06, -0.05, 1.2, -0.3, 1.5, -0.04, 2.6, -0.02], spRX: [0, 0, 0.3, 0.35, 0.5, -0.2, 0.75, 0.6, 1.0, 0.4, 1.2, 0.35, 1.5, -0.05, 2.6, -0.05], armFL: [0, 0, 0.28, -1, 0.5, 2.9, 0.75, 1.0, 1.1, 1.0, 1.5, 0.2, 2.6, 0.2], armFR: [0, 0, 0.28, -1, 0.5, 2.9, 0.75, 1.0, 1.1, 1.0, 1.5, 0.2, 2.6, 0.2], armAL: [0, 0.3, 1.1, 0.5, 1.6, 1.6, 2.2, 1.6, 2.6, 0.3], armAR: [0, 0.3, 1.1, 0.5, 1.6, 1.6, 2.2, 1.6, 2.6, 0.3], legSpace: [0, 0, 0.5, 0, 0.58, 1, 1.0, 1, 1.08, 0, 2.6, 0], look: [0, 0.6, 0.5, 0, 1.3, 0, 1.6, 0.8, 2.6, 0.8] };

const CEL: Record<string, (m: Motion, t: number) => void> = {
  /** Slide in on the knees, arms wide, roar at the sky. */
  kneeslide(m, t) {
    still(m); const u = ss(0, 0.45, t), breathe = Math.sin(t * 7) * 0.02; set(m.p, { ...arms(0.15, 1.35 + breathe, 0.35, { g: 0, H: -0.3 }), rootY: -0.42 * u, hipRX: -0.32 * u, spRX: -0.16 * u, chRX: -0.2 * u + breathe, hdRX: -0.4 * u, hipZ: 0.05, look: 0 }); face(m.p, 'joy');
    for (const i of [0, 1]) m.feet.put(i, 'kneel', { x: (i ? -1 : 1) * 0.17, y: 0.02, z: lerp(0.05, -0.38, u), pitch: 1.5 * u, yaw: 0.05 }, 0.2); m.p[PK.kneeL] = m.p[PK.kneeR] = 0.1;
  },
  aeroplane(m, t) { still(m); const b = Math.sin(t * 2.4), r = t * 9; set(m.p, { ...arms(0, 1.5, 0.05, { g: 0 }), hipRZ: b * 0.16, spRZ: b * 0.2, chRZ: b * 0.14, hipRX: 0.2, spRX: 0.1, hdRX: -0.25, hipY: -0.05 + Math.abs(Math.sin(r)) * 0.03, hipX: -b * 0.09 }); face(m.p, 'joy'); jogOnSpot(m, r, 0.16); },
  robot(m, t) {
    still(m); const q = Math.floor(t * 2.6), h = (n: number) => ((Math.sin((q + n) * 127.1) * 43758.5) % 1 + 1) % 1, s = ss(0, 0.28, (t * 2.6) % 1), H = (n: number) => { const a = ((Math.sin((q - 1 + n) * 127.1) * 43758.5) % 1 + 1) % 1; return lerp(a, h(n), s); };
    set(m.p, { armFL: H(1) > 0.5 ? 1.45 : 0.1, armAL: 0.35, armEL: 1.57, armTL: 0, armFR: lerp(0.1, 1.45, H(3)), armAR: 0.35, armER: 1.57, gripL: 0, gripR: 0, chRY: (H(5) - 0.5) * 1.1, spRX: H(6) * 0.25, hdRY: (H(7) - 0.5) * 1.2, hipRY: (H(8) - 0.5) * 0.3, look: 0 }); m.p[PK.armFL] = lerp(0.1, 1.45, H(1)); face(m.p, 'neutral'); m.p[PK.smile] = 0;
  },
  backflip(m, t) {
    const T = t % 3.4; still(m); clip(m.p, FLIP, Math.min(T, 2.6)); face(m.p, T > 1 ? 'joy' : 'effort');
    if (T < 0.52 || T > 1.06) feet(m, T < 0.52 ? 'fa' : 'fb', 0.16, 0.09, { yaw: 0.2 }, 0.06); else for (const i of [0, 1]) m.feet.put(i, 'tuck', { x: i ? -0.1 : 0.1, y: keys(T, [0.52, 0, 0.75, 0.46, 0.95, 0.35, 1.06, 0.05]), z: keys(T, [0.52, 0.05, 0.75, 0.34, 1.06, 0.12]), pitch: 0.7 }, 0.08);
  },
  shrug(m, t) { still(m); const w = 0.75 + 0.25 * Math.sin(t * 3.2), n = Math.sin(t * 1.6); set(m.p, { ...arms(0.35, 0.42, 1.25, { T: 1.0, W: 1.5, g: 0.08, C: 0.24 * w }), hdRZ: 0.2 * n, hdRY: 0.3 * Math.sin(t * 0.9), spRX: -0.05, hipX: 0.03 * n, hipRZ: -0.06 * n }); face(m.p, 'cheeky'); m.p[PK.browUp] = 0.9; },
  worm(m, t) {
    still(m); const u = ss(0, 0.7, t), w = t * 5.4, a = (k: number) => Math.sin(w - k); set(m.p, { rootRX: 1.5 * u, rootY: -0.76 * u + 0.07 * u * a(1.2), hipRX: 0.24 * a(1.4) * u, spRX: -0.3 * a(0.7) * u, chRX: -0.34 * a(0) * u, hdRX: -0.5 * u - 0.25 * a(-0.5) * u, legSpace: u, ...arms(1.55 + 0.35 * a(0.3), 0.5, 1.3 - 0.5 * a(0.3), { H: -0.9 }), look: 0 }); face(m.p, 'joy');
    for (const i of [0, 1]) m.feet.put(i, 'worm', { x: i ? -0.09 : 0.09, y: 0.02 + 0.06 * (1 + a(3)), z: -0.03 - 0.16 * (1 + a(2.8)), pitch: 1.2 }, 0.3);
  },
  fistpump(m, t) { still(m); const b = (t * 1.7) % 1, h = hump(0, 0.28, 0.75, b); set(m.p, { armFR: lerp(1.0, 2.5, h), armAR: 0.25, armER: lerp(2.1, 0.9, h), gripR: 1, armFL: -0.2, armAL: 0.35, armEL: 1.5, gripL: 1, hipY: -0.1 + 0.08 * h, spRX: 0.14 - 0.26 * h, hipRY: 0.2, chRY: -0.1 - 0.3 * h, hdRX: -0.1 - 0.2 * h, rootY: 0 }); face(m.p, 'joy'); feet(m, 'pump', 0.2, 0.08, { dz: 0.12 }); },
  floss(m, t) { still(m); const w = t * 7.6, a = Math.sin(w), front = Math.sin(w / 2) > 0 ? 1 : -1; for (const [s, g] of [['L', 1], ['R', -1]] as const) set(m.p, { [`armF${s}`]: 0.42 * front * (a * g > 0 ? 1 : -0.6), [`armA${s}`]: 0.32 + 0.55 * a * g, [`armE${s}`]: 0.08, [`grip${s}`]: 1 } as P); add(m.p, { hipX: -0.1 * a, hipRZ: 0.16 * a, spRZ: -0.2 * a, hipY: -0.05, hdRZ: 0.08 * a }); face(m.p, 'focus'); feet(m, 'floss', 0.15, 0.08); },
  bow(m, t) {
    const T = t % 4.6, w = ss(0.3, 1.0, T) * (1 - ss(2.1, 2.9, T)); if (m.dave) butler(m); else still(m); set(m.p, { hipRX: 0.85 * w, spRX: 0.35 * w, hipZ: -0.13 * w, hdRX: 0.25 * w, armFR: 0.75 * w, armAR: lerp(0.15, -0.1, w), armTR: -0.9 * w, armER: lerp(0.3, 1.75, w), gripR: 0.1, armFL: -0.35 * w, armAL: 0.2 + 1.15 * w, armEL: 0.25, gripL: 0.05, look: 1 - w }); face(m.p, m.dave ? 'haughty' : 'cheeky'); if (w > 0.6) m.p[PK.squint] = 1.4; feet(m, 'bow', 0.09, 0.08, { dz: 0.07 * w });
  },
  /** One knee on the back of an imaginary ewe, long blows down the flank. */
  sheepshear(m, t) { still(m); const b = (t * 0.75) % 1, s = ss(0.05, 0.7, b) - ss(0.75, 1, b); set(m.p, { hipY: -0.24, hipRX: 0.62, spRX: 0.42, chRX: 0.16, chRY: lerp(0.45, -0.4, s), hdRX: -0.1, armFR: lerp(1.15, 0.45, s), armAR: lerp(-0.1, 0.65, s), armER: lerp(1.1, 0.35, s), gripR: 1, armTR: -0.3, armHR: -0.2, armFL: 0.95, armAL: 0.4, armEL: 0.75, gripL: 0.6, armTL: 0.2, look: 0 }); add(m.p, { armFR: Math.sin(t * 60) * 0.008 }); face(m.p, 'focus'); feet(m, 'shear', 0.24, 0.05, { dz: 0.12, yaw: 0.35 }); },
  teatime(m, t) { tea(m, t); if (!m.dave) { m.p[PK.smile] = 0.4; m.p[PK.pout] = 0.3; } },
  crabwalk(m, t) { still(m); const w = t * 5.2, a = Math.sin(w * 0.5), snap = Math.max(0, Math.sin(w * 2)); set(m.p, { hipY: -0.26, hipRX: 0.2, spRX: 0.05, hipX: 0.16 * a, hipRZ: 0.12 * Math.cos(w), ...arms(0.45, 1.25, 1.75, { T: 1.4, W: 0.6 }), gripL: 0.95 * snap, gripR: 0.95 * Math.max(0, -Math.sin(w * 2)), hdRZ: -0.12 * a, look: 0.4 }); face(m.p, 'cheeky'); for (const i of [0, 1]) { const s = i ? -1 : 1; m.feet.put(i, 'crab', { x: 0.29 * s + 0.12 * a, y: 0.07 * Math.max(0, Math.sin(w + (i ? Math.PI : 0))), z: 0.04, yaw: 0.65 }, 0.2, 1); } },
};
/** Light jog in place; r is the step phase. */
function jogOnSpot(m: Motion, r: number, h: number) { for (const i of [0, 1]) { const u = Math.sin(r + i * Math.PI); m.feet.put(i, 'spot', { x: i ? -0.11 : 0.11, y: Math.max(0, u) * h, z: 0.08 - Math.max(0, u) * 0.1, pitch: Math.max(0, u) * 0.8, yaw: 0.1 }, 0.15, u > 0 ? 0 : 1); } }

export const CELEBRATIONS = Object.keys(CEL);
export const celebrate = (m: Motion, name: string, t: number) => (CEL[name] ?? (m.dave ? CEL.bow : CEL.fistpump))(m, Math.max(0, t));
export function dejected(m: Motion, t: number) {
  carry(m); const v = m.dave ? 0 : m.seed, n = Math.sin(t * 1.1), sh = clamp(Math.sin(t * 0.8) * 2) * 0.16; face(m.p, 'gutted'); if (m.speed > 1) { add(m.p, { hdRX: 0.35, spRX: 0.12 }); return; }
  if (m.dave) { butler(m); set(m.p, { hdRX: 0.28, look: 0 }); face(m.p, 'gutted', 0.7); return; }
  if (m.crab) { set(m.p, { ...arms(0.35, -0.2, 0.1, { T: -0.2, g: 0.3 }), hipY: -0.13, spRX: 0.22, hipRZ: 0.05 * n, look: 0 }); return; }                                                    // everything droops, eyes last
  if (v < 0.34) { set(m.p, { ...arms(1.95, 0.42, 2.15, { T: -0.42, C: 0.2, g: 0.2, W: 0.3 }), hipRX: 0.12, spRX: 0.02, chRX: -0.1, hdRX: -0.28 + 0.05 * n, look: 0 }); }                                    // hands on head
  else if (v < 0.67) { set(m.p, { hipY: -0.11, hipRX: 0.66, spRX: 0.3, hipZ: -0.09, hdRX: 0.35 + 0.06 * n, ...arms(0.98, 0.16, 0.28, { T: 0.3, W: 0.8, H: -0.45, g: 0.4 }), look: 0 }); feet(m, 'sulk', 0.19, 0.08, { yaw: 0.25 }); }        // bent double, hands on knees
  else { set(m.p, { ...arms(-0.12, 0.72, 1.6, { T: -1.4, W: 0.4, g: 0.35 }), hipRZ: 0.06, spRX: 0.08, hdRX: 0.34, hdRY: sh * 2 - 0.16, look: 0 }); }                                     // hands on hips, slow shake of the head
}
const EMO: Record<string, (m: Motion, t: number) => void> = {
  wave(m, t) { still(m); const w = ss(0, 0.3, t); set(m.p, { armFR: 0.35, armAR: 2.3, armER: 0.7 + 0.42 * Math.sin(t * 9), armTR: 0.2, gripR: 0.02, armCR: 0.12, chRZ: 0.08, hdRZ: -0.1 }, w); face(m.p, 'joy', 0.7); m.p[PK.jaw] = 0.25; },
  /** Come and have a go. */
  taunt(m, t) { still(m); const b = Math.sin(t * 5.4) * 0.5 + 0.5, k = ss(0, 0.35, t); set(m.p, { armFR: 0.95, armAR: 0.14, armTR: -0.1, armER: 0.75 + 0.45 * b, armWR: 1.9, gripR: 0.1 + 0.55 * b, armFL: -0.12, armAL: 0.72, armEL: 1.6, armTL: -1.4, gripL: 0.35, hipRY: -0.25, chRY: -0.1, hdRY: 0.3, hdRZ: 0.12, hipX: 0.035, hipRZ: -0.09, spRX: -0.06 }, k); face(m.p, 'cheeky', k); },
  /** Relaxed with attitude: hip out, a glance about, a roll of the shoulders. */
  menu(m, t) {
    if (m.dave) { butler(m); add(m.p, { hdRY: 0.25 * Math.sin(t * 0.33) }); return; } still(m); const s = Math.sin(t * 0.45 + m.seed * 6), k = ss(-0.25, 0.25, s) * 2 - 1, g = Math.sin(t * 0.37 + m.seed * 9), r = hump(0, 0.5, 1, (t * 0.13 + m.seed) % 1 * 4), pose = m.seed;
    set(m.p, { hipX: 0.045 * k, hipRZ: -0.09 * k, spRZ: 0.09 * k, chRZ: 0.02 * k, hipY: -0.02, hdRY: 0.18 * g, hdRZ: 0.04 * k, armCL: 0.12 * r, armCR: 0.12 * r }); face(m.p, 'cheeky', 0.55);
    if (m.crab) { set(m.p, { armFL: 0.2, armAL: 0.4, armEL: 1.3, armTL: 0, gripL: 0.4, armFR: 0.3, armAR: 0.5, armER: 1.5 + 0.12 * s, armTR: 0, gripR: 0.2 }); face(m.p, 'joy', 0.7); return; } // both claws at the ready: never across the grin
    if (pose < 0.3) set(m.p, { armFL: 0.62, armAL: 0.08, armTL: -1.0, armEL: 1.78, gripL: 0.55, armFR: 0.55, armAR: 0.1, armTR: -1.05, armER: 1.72, gripR: 0.5, armHL: 0.1, chRX: -0.05 });     // arms folded
    else if (pose < 0.6) set(m.p, { armFR: -0.12, armAR: 0.72, armTR: -1.4, armER: 1.6, gripR: 0.35, armFL: 0.05, armAL: 0.16, armEL: 0.3 + 0.06 * s });                                    // one hand on the hip
    else set(m.p, { ...arms(0.08, 0.2, 0.42, { g: 0.45, T: 0.1 }), chRX: -0.04 });
  },
  idle(m) { still(m); },
  dejected(m, t) { m.vx = m.vz = 0; dejected(m, t); },
};
export const emote = (m: Motion, name: string, t: number) => (EMO[name] ?? CEL[name] ?? (m.dave ? butler : EMO.idle))(m, t);
export const PLAYS: string[] = ['idle', 'menu', 'wave', 'taunt', 'dejected', ...CELEBRATIONS];
void clamp;
