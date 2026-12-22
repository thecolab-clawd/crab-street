// People being themselves: how each one waits in a menu or a line-up, waves, winds you up, and sulks. Times in seconds; everything loops.
import { PK, TAU, add, clamp, hump, keys, lerp, set, ss, type PoseKey } from './pose.ts';
import { butler, carry, face, hand, type Motion } from './motion.ts';
import { tea } from './acts.ts';
import { CEL, friendly } from './celebrate.ts';

export type P = Partial<Record<PoseKey, number>>;
/** Both arms alike. */
export const arms = (F: number, A: number, E: number, o: { T?: number; W?: number; H?: number; g?: number; C?: number } = {}): P => { const r: Record<string, number> = {}; for (const s of ['L', 'R']) { r['armF' + s] = F; r['armA' + s] = A; r['armE' + s] = E; r['armT' + s] = o.T ?? 0; r['armW' + s] = o.W ?? 0; r['armH' + s] = o.H ?? 0; r['grip' + s] = o.g ?? 0.2; r['armC' + s] = o.C ?? 0; } return r as P; };
export const arm = (s: 'L' | 'R', F: number, A: number, E: number, o: { T?: number; W?: number; H?: number; g?: number; C?: number; P?: number } = {}): P => ({ ['armF' + s]: F, ['armA' + s]: A, ['armE' + s]: E, ['armT' + s]: o.T ?? 0, ['armW' + s]: o.W ?? 0, ['armH' + s]: o.H ?? 0, ['grip' + s]: o.g ?? 0.2, ['armC' + s]: o.C ?? 0, ['point' + s]: o.P ?? 0 }) as P;
export const stand = (m: Motion) => { m.vx = m.vz = 0; m.ready = 0; carry(m); };
/** Feet at chosen spots: [x, z, yaw, heel lift], left then right. */
export const feet = (m: Motion, key: string, L: readonly number[], R: readonly number[], ease = 0.16) => { m.feet.put(0, key, { x: L[0], z: L[1], y: 0, yaw: L[2] ?? 0.15, pitch: L[3] ?? 0 }, ease, 1); m.feet.put(1, key, { x: -R[0], z: R[1], y: 0, yaw: R[2] ?? 0.15, pitch: R[3] ?? 0 }, ease, 1); };
/** A hand laid on the body rather than in space: it goes where the trunk goes. Coordinates as if he stood straight. */
export function onto(m: Motion, s: 'L' | 'R', x: number, y: number, z: number, w = 1) {
  const { p } = m, up = ss(0.98, 1.14, y), a = p[PK.hipRX] + (p[PK.spRX] + p[PK.chRX]) * up, b = p[PK.hipRY] + (p[PK.spRY] + p[PK.chRY]) * up, c = p[PK.hipRZ] + (p[PK.spRZ] + p[PK.chRZ]) * up, Y = y - 0.95, x1 = x * Math.cos(c) - Y * Math.sin(c), y1 = x * Math.sin(c) + Y * Math.cos(c), y2 = y1 * Math.cos(a) - z * Math.sin(a), z2 = y1 * Math.sin(a) + z * Math.cos(a);
  hand(p, s, p[PK.hipX] + p[PK.rootX] + x1 * Math.cos(b) + z2 * Math.sin(b), 0.95 + p[PK.hipY] + p[PK.rootY] + y2, p[PK.hipZ] + p[PK.rootZ] - x1 * Math.sin(b) + z2 * Math.cos(b), w);
}
const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** A wandering value that moves briskly and then stays put, as attention does. -1..1 */
const wander = (t: number, every: number, seed: number, quick = 0.32) => { const u = t / every, n = Math.floor(u), k = ss(0, quick / every, u - n); return lerp(rnd(n - 1 + seed * 91), rnd(n + seed * 91), k) * 2 - 1; };
/** All the weight on one leg: that hip up and out, the shoulders answer the other way, the free knee goes soft. s: 1 left leg, -1 right. */
export function contra(m: Motion, s: number, k = 1, late = s) {
  add(m.p, { hipX: 0.074 * s * k, hipRZ: 0.14 * s * k, hipRY: 0.09 * s * k, hipY: -0.012 * k, spRZ: -0.11 * late * k, chRZ: -0.075 * late * k, chRY: -0.1 * late * k, hdRZ: 0.05 * late * k, hdRY: 0.05 * late * k }); const free = s > 0 ? 1 : 0;
  m.gait.width = 0.115; m.gait.stagger = 0; m.gait.yawL = free ? 0.12 : 0.42; m.gait.yawR = free ? 0.42 : 0.12;
}
/** Which leg, changing now and then with a proper transfer: hips first, shoulders after. */
const legs = (m: Motion, t: number, every = 6.5) => { const f = (q: number) => (Math.floor(q / every + m.seed) % 2 ? 1 : -1) * lerp(-1, 1, ss(0, 0.62, ((q / every + m.seed) % 1) * every)); return [f(t + 1e-6), f(t - 0.16 < 0 ? t : t - 0.16)] as const; };
const lean = (m: Motion, t: number, k = 1, every = 6.5) => { const [a, b] = legs(m, t, every); contra(m, a, k, b); return a; };
const look = (m: Motion, t: number, a = 0.45) => { const y = wander(t, 2.9, m.seed) * a; m.p[PK.hdRY] += y * 0.75; m.p[PK.gazeX] += y * 0.28; m.p[PK.hdRX] += wander(t, 3.7, m.seed + 0.3) * 0.06; };

/* arms with something to do */
const akimbo = (m: Motion, s: 'L' | 'R', w = 1) => { const g = s === 'L' ? 1 : -1; set(m.p, arm(s, -0.42, 0.85, 1.75, { T: -0.7, W: 0.5, H: 0.5, g: 0.32 }), w); onto(m, s, g * (m.trunk[0] + 0.052), 1.0, 0.012, w); };
const folded = (m: Motion, w = 1, high = 0) => { const d = m.trunk[3] + 0.062; set(m.p, { ...arm('L', 0.45, 0.42, 1.9, { T: -0.5, W: 0.2, g: 0.35, C: 0.04 }), ...arm('R', 0.5, 0.42, 1.9, { T: -0.5, W: 0.2, g: 0.4, C: 0.04 }) }, w); onto(m, 'L', -0.075, 1.165 + high, d + 0.02, w); onto(m, 'R', 0.085, 1.215 + high, d + 0.062, w); };
const pocket = (m: Motion, s: 'L' | 'R', w = 1) => { const g = s === 'L' ? 1 : -1; set(m.p, arm(s, -0.28, 0.42, 0.7, { T: -0.2, g: 0.45, H: 0 }), w); onto(m, s, g * (m.trunk[0] + 0.045), 0.935, 0.035, w); };
const loose = (m: Motion, s: 'L' | 'R', t: number) => set(m.p, arm(s, 0.02 + 0.03 * Math.sin(t * 0.9), 0.17 + m.S.out * 0.4, 0.34, { g: 0.42, T: 0.1, W: 0.1 }));

/** How they wait. Each has a stance, somewhere for the hands, and a bit of business every few seconds. */
const IDLE: Record<string, (m: Motion, t: number) => void> = {
  hip(m, t) { const s = lean(m, t); look(m, t); const q = ss(-0.2, 0.2, s); akimbo(m, 'L', q); akimbo(m, 'R', 1 - q); if (q < 1) set(m.p, arm('L', 0.04, 0.16, 0.36, { g: 0.4 }), 1 - q); if (q > 0) set(m.p, arm('R', 0.04, 0.16, 0.36, { g: 0.4 }), q); face(m.p, 'cheeky', 0.7); },
  folded(m, t) { lean(m, t, 0.75, 8); look(m, t, 0.35); folded(m); const u = t % 7.5, n = hump(2.2, 2.5, 2.75, u) + hump(2.75, 3.0, 3.4, u); add(m.p, { chRX: -0.07, hdRX: -0.07 + 0.16 * n, hipRX: -0.03 }); const chin = hump(4.6, 5.0, 6.4, u); add(m.p, { hdRX: -0.14 * chin, hdRZ: 0.1 * chin }); face(m.p, 'cheeky', 0.35); m.p[PK.browAng] += 0.3; },
  foot(m, t) { // one boot on the ball, rolled about without looking
    const u = t % 8, roll = 0.045 * Math.sin(t * 1.5) * (1 - hump(5, 5.6, 7, u)) + 0.02, bz = 0.31 + roll; contra(m, 1, 0.85); add(m.p, { hipZ: -0.03, hipRX: -0.03, chRX: -0.04 }); look(m, t); akimbo(m, 'L'); if (m.S.damp > 0.9) akimbo(m, 'R'); else set(m.p, arm('R', 0.12 + 0.05 * Math.sin(t), 0.2, 0.55, { g: 0.4 }));
    m.feet.put(0, 'post', { x: 0.075, z: 0.05, yaw: 0.22 }, 0.18, 1); m.prop = m.live ? null : { x: -0.17, y: m.R, z: bz, spin: 0, roll: roll / m.R }; if (m.prop) m.feet.put(1, 'onball', { x: -0.17, y: m.R * 2 - 0.004 - 0.045, z: bz + 0.035, pitch: -0.16 + roll, yaw: 0.2 }, 0.2); face(m.p, 'cheeky', 0.8);
  },
  watch(m, t) { // where is everybody
    const u = t % 7, w = ss(0.5, 0.95, u) * (1 - ss(2.7, 3.2, u)), tap = Math.max(0, Math.sin(u * 15)) * ss(3.4, 3.7, u) * (1 - ss(5.8, 6.1, u)); contra(m, -1, 0.9); akimbo(m, 'R'); set(m.p, arm('L', lerp(0.05, 0.62, w), lerp(0.18, 0.34, w), lerp(0.4, 1.75, w), { T: lerp(0.1, -0.35, w), W: -0.5 * w, g: 0.5 })); if (w > 0) onto(m, 'L', 0.1, 1.2, m.trunk[3] + 0.18, w);
    add(m.p, { hdRX: 0.34 * w, hdRY: 0.12 * w }); m.p[PK.look] *= 1 - w; if (w < 0.5) look(m, t, 0.6); m.feet.put(0, 'tap', { x: 0.15, z: 0.17, yaw: 0.42, pitch: -0.32 * tap }, 0.2, 1); m.feet.put(1, 'post', { x: -0.085, z: 0.06, yaw: 0.12 }, 0.2, 1); face(m.p, 'cheeky', 0.4); m.p[PK.browUp] += 0.5 * w + 0.6 * hump(3.2, 3.6, 5.5, u); m.p[PK.pout] += 0.4 * tap;
  },
  spin(m, t) { // a ball on one finger, topped up with the other hand
    const u = t % 5, slap = hump(3.7, 3.95, 4.2, u), s = 0.4; contra(m, 1, 0.85); if (m.live) { look(m, t); akimbo(m, 'L'); loose(m, 'R', t); face(m.p, 'cheeky'); return; }
    set(m.p, { ...arm('R', 1.0, 0.35, 1.9, { T: 0.3, W: 0.4, g: 1, P: 1, H: 0.1 }) }); hand(m.p, 'R', -0.27 + 0.01 * Math.sin(t * 2.1), 1.32 + 0.012 * Math.sin(t * 2.7), 0.27, 1); if (slap > 0) { set(m.p, arm('L', 1.3, 0.2, 1.2, { W: 0.8, g: 0 }), slap); hand(m.p, 'L', lerp(0.0, -0.1, slap), 1.5, 0.36, slap); } else akimbo(m, 'L', 1 - ss(3.45, 3.7, u) + ss(4.2, 4.6, u));
    add(m.p, { hdRY: -0.34, hdRX: -0.12, hdRZ: 0.08, chRY: -0.06 }); m.p[PK.look] = 0; m.prop = { x: 0, y: 0, z: 0, spin: 17, tip: 'R' }; face(m.p, 'joy', s); m.p[PK.jaw] = 0.06;
  },
  crack(m, t) { // knuckles, then the neck, then a bounce
    const u = t % 7.5, k = ss(0.4, 0.8, u) * (1 - ss(2.6, 3.0, u)), push = hump(1.1, 1.5, 2.4, u), n = ss(3.2, 3.6, u) * (1 - ss(5.0, 5.4, u)), b = ss(5.4, 5.7, u) * (1 - ss(7.2, 7.5, u)), hop = Math.abs(Math.sin(u * 9)) * 0.022 * b; stand(m); add(m.p, { hipY: -0.05 + hop, hipRX: 0.05, spRX: 0.05 }); m.gait.width = 0.17; m.gait.stagger = 0.05;
    set(m.p, arms(0.3, 0.32, 1.5, { g: 0.95, T: 0.2 })); for (const s of ['L', 'R'] as const) { const g = s === 'L' ? 1 : -1; hand(m.p, s, g * 0.05, lerp(1.13, 1.2, push), lerp(0.24, 0.42, push), k); } set(m.p, arms(1.05, 0.2, 2.0, { g: 1, T: 0.1 }), b); add(m.p, { hdRZ: 0.38 * Math.sin((u - 3.2) * 3.5) * n, hdRY: 0.2 * Math.cos((u - 3.2) * 3.5) * n, armCL: 0.1 * n, armCR: 0.1 * n, chRY: 0.14 * Math.sin(u * 9) * b, armFL: 0.3 * Math.sin(u * 9) * b, armFR: -0.3 * Math.sin(u * 9) * b }); m.p[PK.look] = 1 - n * 0.8; face(m.p, 'focus'); m.p[PK.smile] = 0.45;
  },
  specs(m, t) { // glasses up, back to the clipboard in his head
    const u = t % 6.5, w = ss(1.6, 1.9, u) * (1 - ss(2.5, 2.9, u)), e = hump(3.4, 3.7, 6, u); contra(m, 1, 0.45); set(m.p, arm('L', 0.5, 0.2, 1.95, { T: -0.5, g: 0.35 })); onto(m, 'L', -0.09, 1.12, m.trunk[3] + 0.06); set(m.p, arm('R', lerp(0.35, 1.15, w), lerp(0.18, 0.35, w), lerp(1.8, 2.2, w), { T: -0.2, g: 0.75, P: 1, W: 0.4 })); onto(m, 'R', lerp(-0.13, -0.035, w), lerp(1.4, 1.565, w), lerp(0.2, 0.225, w)); add(m.p, { chRX: -0.05, hdRX: 0.09 - 0.12 * w, hdRZ: 0.06 * e }); if (w < 0.1) look(m, t, 0.35); face(m.p, 'haughty', 0.5); m.p[PK.smile] = 0.25;
  },
  tea(m, t) { tea(m, t + 0.4); add(m.p, { hipRX: 0.03, chRX: 0.16, hdRX: 0.02 }); m.p[PK.smile] = 0.55; m.p[PK.browUp] = 0.35; m.gait.width = 0.1; },
  slouch(m, t) { // hands in pockets, kicking at nothing
    const u = t % 6, k = hump(3.0, 3.35, 3.9, u), s = 1; contra(m, s, 1.1); add(m.p, { chRX: 0.12, spRX: 0.05, hipRX: -0.07, hipZ: 0.035, hdRX: 0.06, armCL: 0.07, armCR: 0.07 }); pocket(m, 'L'); pocket(m, 'R'); if (k < 0.1) look(m, t, 0.55); add(m.p, { hdRX: 0.25 * k }); m.feet.put(0, 'post', { x: 0.08, z: 0.06, yaw: 0.2 }, 0.2, 1); m.feet.put(1, 'scuff', { x: -0.15, y: 0.02 * k, z: 0.12 + 0.13 * k, yaw: 0.4, pitch: lerp(0, 0.35, hump(2.7, 3.1, 3.3, u)) }, 0.2, 1 - k); face(m.p, 'cheeky', 0.55); m.p[PK.squint] = 0.4;
  },
  explain(m, t) { // tactics, at length
    const u = t % 6, c = Math.sin(u * 5.2), on = ss(0.2, 0.6, u) * (1 - ss(4.4, 5.0, u)); lean(m, t, 0.6, 7); onto(m, 'L', 0.06, 1.05, m.trunk[1] + 0.075); set(m.p, arm('L', 0.3, 0.45, 1.5, { g: 0.12 })); set(m.p, arm('R', 0.55, 0.42 + 0.12 * Math.sin(u * 2.6), 1.35 + 0.25 * c, { T: 0.45, W: 1.5, g: 0.1 }), on); set(m.p, arm('R', 0.05, 0.22, 0.45, { g: 0.35 }), 1 - on); add(m.p, { hdRX: 0.06 * c * on, hdRZ: 0.1 * Math.sin(u * 1.7) * on, chRX: -0.08, hipRX: -0.03, chRY: -0.1 * on }); look(m, t, 0.3); face(m.p, 'joy', 0.35 + 0.15 * on); m.p[PK.jaw] = Math.max(0, 0.05 + 0.13 * Math.sin(u * 17) * Math.sin(u * 5.1)) * on; m.p[PK.browUp] = 0.5 * on;
  },
  ballhip(m, t) { // ball tucked between wrist and hip
    contra(m, -1, 1); look(m, t, 0.5); if (m.live) { akimbo(m, 'L'); loose(m, 'R', t); face(m.p, 'cheeky', 0.6); return; }
    const p = m.p, x = p[PK.hipX] + m.trunk[0] + m.R + 0.012, y = 1.055 + p[PK.hipY], z = 0.02; m.prop = { x, y, z, spin: 0 }; set(p, arm('L', -0.05, 0.75, 1.3, { T: 0.2, W: 0.9, g: 0.18, H: 0.75 })); hand(p, 'L', x + m.R * 0.8, y + 0.02, z + m.R * 0.45); set(p, arm('R', 0.05 + 0.03 * Math.sin(t), 0.17, 0.42, { g: 0.4 })); const u = t % 8, h = ss(3, 3.4, u) * (1 - ss(5, 5.5, u)); if (h > 0) { set(p, arm('R', 1.6, 0.8, 2.2, { g: 0.2, W: 0.3 }), h); onto(m, 'R', -0.1, 1.67, -0.02, h); add(p, { hdRZ: 0.1 * h, hdRX: -0.05 * h }); } face(p, 'cheeky', 0.6); // pushes the hair back
  },
  behind(m, t) { // fingers laced behind the head, nowhere to be
    const s = lean(m, t, 1.1, 5.5); set(m.p, arms(1.0, 1.55, 2.3, { T: 0.7, g: 0.25 })); add(m.p, { hdRX: -0.1, chRX: -0.09, spRX: -0.04 }); for (const q of ['L', 'R'] as const) onto(m, q, (q === 'L' ? 1 : -1) * 0.1, 1.6, -0.135); add(m.p, { chRZ: -0.03 * s }); look(m, t, 0.3); face(m.p, 'joy', 0.45); m.p[PK.jaw] = 0; m.p[PK.squint] = 0.5;
  },
  stretch(m, t) { // cannot stand still
    const u = t % 8, a = ss(0.3, 0.8, u) * (1 - ss(3.1, 3.5, u)), b = ss(4.0, 4.4, u) * (1 - ss(7.3, 7.8, u)), beat = u * 11; stand(m); m.gait.width = 0.16; add(m.p, { hipY: -0.03 }); set(m.p, arms(0.15, 0.28, 0.9, { g: 0.35 })); // elbow across the chest, then a skip on the spot
    if (a) { set(m.p, { ...arm('L', 1.35, -0.45, 0.35, { g: 0.2 }), ...arm('R', 0.95, 0.3, 1.9, { g: 0.35 }) }, a); onto(m, 'L', -0.3, 1.31, 0.3, a); onto(m, 'R', 0.05, 1.27, 0.36, a); add(m.p, { chRY: -0.32 * a, hdRY: 0.4 * a, chRZ: 0.06 * a, hipX: 0.04 * a, hipRZ: 0.06 * a }); }
    if (b) { const s = Math.sin(beat); add(m.p, { hipY: 0.03 * Math.abs(Math.cos(beat)) * b, chRY: -0.16 * s * b, hipRY: 0.1 * s * b, hipX: 0.02 * s * b, hdRZ: 0.05 * s * b }); set(m.p, { armFL: 0.35 - 0.5 * s, armFR: 0.35 + 0.5 * s, armEL: 1.6, armER: 1.6 }, b); for (const i of [0, 1]) { const q = Math.max(0, i ? s : -s) * b; m.feet.put(i, 'skip', { x: i ? -0.13 : 0.13, y: 0.09 * q, z: 0.07 + 0.03 * q, pitch: 0.75 * q, yaw: 0.12 }, 0.14, q > 0.02 ? 0 : 1); } } if (!a) look(m, t); face(m.p, 'joy', 0.5); m.p[PK.jaw] = 0.05;
  },
  nod(m, t) { // headphones people: everything on the beat, nothing wasted
    const b = t * 1.9, k = Math.pow(Math.abs(Math.sin(b * Math.PI)), 3), bar = Math.floor(b / 8) % 2; contra(m, bar ? 1 : -1, 0.55); add(m.p, { hdRX: 0.13 * k, chRX: 0.025 * k, hipY: -0.012 * k }); folded(m, bar ? 1 : 0); if (!bar) { pocket(m, 'L'); set(m.p, arm('R', 0.35, 0.2, 1.35 + 0.18 * k, { g: 0.55, P: 1, W: 0.6 })); } m.p[PK.look] = 0.9; face(m.p, 'neutral'); m.p[PK.squint] = 0.15;
  },
  thumbs(m, t) { // thumbs in the waistband, chest first
    const r = Math.sin(t * 1.5), u = t % 7, n = hump(4.2, 4.6, 5.4, u); stand(m); m.gait.width = 0.2; m.gait.yawL = m.gait.yawR = 0.42; add(m.p, { chRX: -0.15, spRX: -0.03, hipZ: 0.025 * r + 0.02, hipRX: -0.05, hipY: 0.006 * r, hipX: 0.03 * Math.sin(t * 0.8), hdRX: -0.06, hdRZ: 0.08 * Math.sin(t * 0.8) }); set(m.p, arms(-0.25, 0.9, 1.6, { T: -0.35, g: 0.6, C: 0.03 })); for (const s of ['L', 'R'] as const) onto(m, s, (s === 'L' ? 1 : -1) * (m.trunk[0] + 0.05), 0.965, m.trunk[1] * 0.55); add(m.p, { hdRX: -0.14 * n }); look(m, t, 0.4); face(m.p, 'cheeky'); m.p[PK.squint] = 0.7; for (const i of [0, 1]) m.feet.put(i, 'rock', { x: i ? -0.2 : 0.2, z: 0.06, yaw: 0.42, pitch: 0.16 * Math.max(0, r) }, 0.2, 1); },
  crab(m, t) { // both claws at the ready, never across the grin; a sideways shuffle when bored
    const u = t % 5, w = ss(3.0, 3.15, u) * (1 - ss(4.4, 4.55, u)), a = Math.sin((u - 3) * 9), snap = Math.pow(Math.max(0, Math.sin(t * 5.1)), 6) * (u < 2.4 ? 1 : 0.2); stand(m); add(m.p, { hipY: -0.045 - 0.05 * w, hipX: 0.06 * Math.sin(t * 1.1) + 0.05 * a * w, hipRZ: 0.05 * Math.sin(t * 1.1 + 0.6) }); set(m.p, { ...arm('L', 0.22 + 0.1 * Math.sin(t * 1.3), 0.42, 1.4 + 0.2 * w, { g: 0.55 * snap }), ...arm('R', 0.3, 0.5, 1.5 + 0.12 * Math.sin(t * 1.7), { g: 0.4 * (1 - snap) }) }); look(m, t, 0.4); if (w) for (const i of [0, 1]) m.feet.put(i, 'sh', { x: (i ? -0.2 : 0.2) + 0.03 * a, y: 0.05 * Math.max(0, i ? a : -a), z: 0.07, yaw: 0.5 }, 0.14, 1); face(m.p, 'joy', 0.7); },
  butler(m, t) { // inspects the horizon, then the state of his glove
    const u = t % 9, w = ss(4.4, 4.9, u) * (1 - ss(6.9, 7.4, u)); butler(m); set(m.p, arm('R', 0.62, 0.2, 1.75, { T: -0.35, W: 1.4, g: 0.12, H: -0.4 }), w); add(m.p, { hdRX: 0.24 * w, hdRY: -0.18 * w, hdRZ: -0.06 * w }); m.p[PK.look] = 0.8 * (1 - w); if (!w) look(m, t, 0.35); const up = hump(2, 2.5, 3.4, u); add(m.p, { hipY: 0.03 * up }); for (const i of [0, 1]) m.feet.put(i, 'heels', { x: i ? -0.105 : 0.105, z: 0.08, yaw: 0.4, pitch: 0.32 * up }, 0.2, 1); },
};
/** Their own way of waiting, wherever they are asked to. */
function menu(m: Motion, t: number) { stand(m); (IDLE[m.S.idle] ?? IDLE.hip)(m, t); }

const heads = (m: Motion, k: number) => { set(m.p, arms(1.7, 0.95, 2.25, { T: 0.15, C: 0.12, g: 0.2, W: 0.3 }), k); for (const q of ['L', 'R'] as const) onto(m, q, (q === 'L' ? 1 : -1) * 0.105, 1.735, -0.01, k); };
export function dejected(m: Motion, t: number, walk = false) {
  carry(m); const v = m.dave ? 0 : Math.floor(m.seed * 997) % 4, n = Math.sin(t * 1.1), w = ss(0.1, 0.55, t), sigh = hump(0.2, 0.9, 1.0, (t * 0.21) % 1), { p } = m; face(p, 'gutted'); p[PK.look] = 0;
  if (walk) { add(p, { hdRX: 0.4, spRX: 0.14, chRX: 0.14, armCL: -0.05, armCR: -0.05, hdRY: 0.18 * Math.sin(t * 1.3) }); set(p, { armEL: 0.25, armER: 0.25, gripL: 0.3, gripR: 0.3 }, 0.8); p[PK.armFL] *= 0.4; p[PK.armFR] *= 0.4; return; } // the walk back
  if (m.dave) { // a hand over the eyes, a long breath, then dignity
    const u = t % 8, k = ss(0.5, 1.0, u) * (1 - ss(3.4, 4.0, u)), hang = 1 - ss(5, 5.8, u) * (1 - ss(7.4, 8, u)); butler(m); add(p, { hdRX: 0.42 * hang, chRX: 0.14 * hang - 0.06 * sigh, armCR: -0.03 }); set(p, arm('R', 1.2, 0.35, 2.2, { g: 0.12, T: -0.2, W: 0.3 }), k); onto(m, 'R', -0.03, 1.6, 0.2, k); add(p, { hdRY: 0.22 * Math.sin(u * 2.4) * k }); p[PK.look] = 0; face(p, 'gutted', 0.6 * hang); p[PK.squint] += 1.1 * k; return;
  }
  if (m.crab) { set(p, { ...arms(0.35, -0.2, 0.1, { T: -0.2, g: 0.3 }), hipY: -0.13, spRX: 0.22, hipRZ: 0.05 * n }); return; } // everything droops, eyes last
  if (v === 0) { heads(m, w); add(p, { hipRX: 0.02, chRX: -0.1 + 0.05 * sigh, hdRX: -0.3 * w, hipX: 0.04 * n, hipRZ: 0.05 * n, spRZ: -0.05 * n }); face(p, 'gutted'); p[PK.jaw] = 0.3; }
  else if (v === 1) { // bent double, hands on knees, looks up once, wishes he had not
    const up = hump(3, 3.5, 5, t % 7); set(p, { hipY: -0.13, hipRX: 0.72, spRX: 0.3, hipZ: -0.12, hdRX: 0.3 - 0.75 * up, chRX: 0.1 + 0.05 * n, ...arms(0.98, 0.3, 0.3, { T: 0.3, W: 0.8, H: -0.45, g: 0.4 }) }, w); for (const q of ['L', 'R'] as const) hand(p, q, (q === 'L' ? 1 : -1) * 0.2, 0.565, 0.2, w); feet(m, 'sulk', [0.18, 0.06, 0.3], [0.18, 0.06, 0.3]); }
  else if (v === 2) { contra(m, 1, 1.1 * w); akimbo(m, 'L', w); akimbo(m, 'R', w); add(p, { hdRX: 0.42 * w, chRX: 0.1 - 0.08 * sigh, hdRY: 0.3 * Math.sin(t * 2.3) * hump(1, 1.8, 3.6, t % 6) }); }
  else { // sits down where he is
    const k = ss(0.15, 0.85, t); set(p, { rootY: -0.79 * k, rootZ: -0.2 * k, hipRX: lerp(0.5 * hump(0, 0.4, 0.9, t), -0.18, k), spRX: 0.42 * k, chRX: 0.24 * k + 0.05 * sigh, hdRX: 0.42 * k, ...arms(0.8, 0.35, 0.8, { g: 0.4 }) }); for (const q of ['L', 'R'] as const) hand(p, q, (q === 'L' ? 1 : -1) * 0.13, 0.5 + 0.2 * (1 - k), 0.3, k); for (const i of [0, 1]) m.feet.put(i, 'sat', { x: i ? -0.17 : 0.17, z: 0.24, y: 0, yaw: 0.25 }, 0.22); }
}

const EMO: Record<string, (m: Motion, t: number) => void> = {
  wave(m, t) { // up it goes, three good ones, a point at somebody in the crowd
    menuBase(m, t); const u = t % 5.2, w = ss(0, 0.28, u) * (1 - ss(4.7, 5.2, u)), pt = ss(2.4, 2.65, u) * (1 - ss(3.7, 4.0, u)), s = Math.sin(u * 10.5); set(m.p, arm('R', 0.3, 2.0, 1.55 + 0.35 * s, { T: 0.2, g: 0.02, C: 0.12, W: 0.2 }), w); set(m.p, arm('R', 1.6, 0.3, 0.12, { g: 0.95, P: 1 }), pt); add(m.p, { chRZ: 0.1 * w, hdRZ: -0.12 * w + 0.12 * pt, chRY: 0.2 * pt, hipX: 0.03 * w, spRZ: 0.03 * s * w * (1 - pt) }); face(m.p, 'joy', 0.75); m.p[PK.jaw] = 0.22; m.p[PK.squint] += 0.5 * pt;
  },
  taunt(m, t) { // come and have a go: beckon, both arms, point at the floor
    menuBase(m, t); const u = (t + 0.45) % 6.4, b = Math.pow(Math.sin(u * 5.6) * 0.5 + 0.5, 1.6), k = ss(0.1, 0.4, u) * (1 - ss(2.5, 2.8, u)), o = ss(2.6, 2.85, u) * (1 - ss(4.3, 4.6, u)), f = ss(4.5, 4.7, u) * (1 - ss(5.9, 6.3, u)), jab = Math.pow(Math.max(0, Math.sin((u - 4.5) * 9)), 2);
    akimbo(m, 'L', 1 - o); set(m.p, arm('R', 1.05, 0.12, 0.75 + 0.55 * b, { T: -0.1, W: 1.9, g: 0.08 + 0.6 * b }), k); set(m.p, arms(0.28, 1.0, 0.75, { T: 0.7, W: 1.7, g: 0.05, C: 0.1 }), o); set(m.p, arm('R', 0.62 - 0.12 * jab, 0.22, 0.4, { g: 0.95, P: 1 }), f); add(m.p, { chRX: -0.1 * o + 0.06 * f, hdRX: -0.12 * o + 0.1 * k * b, hdRZ: 0.12 * k - 0.12 * o, hipZ: 0.03 * o, chRY: -0.12 * k }); face(m.p, 'cheeky'); m.p[PK.browUp] += 0.5 * o; m.p[PK.jaw] = 0.12 * o;
  },
  menu, idle(m, t) { stand(m); if (m.dave) { IDLE.butler(m, t); return; } if (m.crab) { IDLE.crab(m, t); return; } const calm = ['one', 'thumbs', 'slouch'].filter(k => k !== m.S.idle), k = calm[Math.floor(m.seed * 997) % calm.length]; if (k !== 'one') { IDLE[k](m, t); return; } lean(m, t, 0.9, 7); look(m, t, 0.4); akimbo(m, 'L', 1); loose(m, 'R', t + 2); }, // beside a louder friend: quiet, but nobody's shop dummy,
  dejected(m, t) { m.vx = m.vz = 0; m.speed = 0; dejected(m, t); },
};
const menuBase = (m: Motion, t: number) => { stand(m); if (m.dave) butler(m); else if (m.crab) IDLE.crab(m, t % 2.3); else { contra(m, 1, 0.9); loose(m, 'L', t); loose(m, 'R', t); } };

export const CELEBRATIONS = Object.keys(CEL);
export { celebrate, friendly, victoryRun } from './celebrate.ts';
export const emote = (m: Motion, name: string, t: number) => { (EMO[name] ?? CEL[name] ?? (m.dave ? IDLE.butler : EMO.idle))(m, t); friendly(m.p); };
export const PLAYS: string[] = ['idle', 'menu', 'wave', 'taunt', 'dejected', ...CELEBRATIONS];
void TAU; void keys; void clamp;
