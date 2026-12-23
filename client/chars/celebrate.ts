// Goal celebrations: twelve short routines with a beginning, a middle and a look at the camera, and what friends do when they turn up. Seconds from the start; all loop.
import { PK, TAU, add, clamp, hump, keys, lerp, over, set, ss, type Clip, type Pose } from './pose.ts';
import { butler, carry, clip, face, hand, type Motion } from './motion.ts';
import { tea } from './acts.ts';
import { arm, arms, contra, feet, onto, stand } from './plays.ts';

const frac = (v: number) => v - Math.floor(v), beat = (t: number, bpm: number) => (t * bpm) / 60;
const each = (f: (s: 'L' | 'R', g: number, i: number) => void) => { f('L', 1, 0); f('R', -1, 1); };
/** On the spot, r in half steps. */
const jog = (m: Motion, r: number, h: number, w = 0.11) => { for (const i of [0, 1]) { const u = Math.sin(r + i * Math.PI); m.feet.put(i, 'spot', { x: i ? -w : w, y: Math.max(0, u) * h, z: 0.08 - Math.max(0, u) * 0.1, pitch: Math.max(0, u) * 1.0, yaw: 0.1 }, 0.12, u > 0 ? 0 : 1); } };
/** A two-footed hop: returns height; feet follow. */
const hop = (m: Motion, key: string, y: number, w: number, z = 0.07, yaw = 0.2) => { for (const i of [0, 1]) m.feet.put(i, key, { x: i ? -w : w, y: Math.max(0, y), z, pitch: clamp(y * 5, 0, 0.85), yaw }, 0.08, y > 0.01 ? 0 : 1); m.p[PK.rootY] += Math.max(0, y); };

const FLIP: Clip = {
  rootRX: [0, 0, 0.42, 0, 0.55, -0.35, 0.68, -1.6, 0.82, -3.7, 0.95, -5.5, 1.05, -TAU, 9, -TAU], rootY: [0, 0, 0.4, 0, 0.55, 0.36, 0.73, 0.66, 0.92, 0.38, 1.06, 0, 9, 0], hipY: [0, -0.02, 0.28, -0.34, 0.45, 0.0, 1.03, -0.04, 1.17, -0.33, 1.5, -0.03, 9, -0.02], hipRX: [0, 0, 0.28, 0.4, 0.45, -0.05, 1.05, 0.2, 1.18, 0.45, 1.5, -0.03, 9, 0], spRX: [0, 0, 0.28, 0.35, 0.47, -0.25, 0.68, 0.5, 0.88, 0.5, 1.18, 0.3, 1.5, -0.08, 9, -0.05],
  armFL: [0, 0.2, 0.26, -1.1, 0.46, 2.9, 0.66, 1.2, 0.95, 1.0, 1.15, 1.1, 1.45, 0.3, 9, 0.3], armFR: [0, 0.2, 0.26, -1.1, 0.46, 2.9, 0.66, 1.2, 0.95, 1.0, 1.15, 1.1, 1.45, 0.3, 9, 0.3], armAL: [0, 0.3, 1.1, 0.5, 1.5, 1.9, 2.5, 1.9, 2.9, 0.2, 9, 0.2], armAR: [0, 0.3, 1.1, 0.5, 1.5, 1.9, 2.5, 1.9, 2.9, 0.2, 9, 0.2], armEL: [0, 0.5, 0.46, 0.2, 0.7, 1.4, 1.05, 0.6, 1.5, 0.25, 2.5, 0.25, 9, 0.4], armER: [0, 0.5, 0.46, 0.2, 0.7, 1.4, 1.05, 0.6, 1.5, 0.25, 2.5, 0.25, 9, 0.4], legSpace: [0, 0, 0.47, 0, 0.54, 1, 0.98, 1, 1.04, 0, 9, 0], look: [0, 0.6, 0.45, 0, 1.2, 0, 1.5, 0.9, 9, 0.9],
};
export const CEL: Record<string, (m: Motion, t: number) => void> = {
  /** Down on both knees leaning back, arms wide; then the badge, then the sky. */
  kneeslide(m, t) {
    stand(m); const u = over(0, 0.42, t, 1.1), T = t < 1.5 ? t : 1.5 + ((t - 1.5) % 4.2), roar = 1 - ss(1.7, 1.95, T) + ss(5.2, 5.6, T), thump = ss(1.75, 1.95, T) * (1 - ss(3.2, 3.5, T)), sky = ss(3.4, 3.7, T) * (1 - ss(5.1, 5.5, T)), q = Math.pow(Math.abs(Math.sin((T - 1.8) * 6.6)), 0.7), sh = Math.sin(t * 8) * 0.03, { p } = m;
    set(p, { rootY: -0.43 * u, hipRX: lerp(-0.34, -0.12, thump) * u, spRX: lerp(-0.18, 0.04, thump) * u, chRX: -0.18 * u + sh, hdRX: lerp(-0.4, 0, thump) * u, hipZ: 0.06 * u, look: 0, ...arms(0.1, 1.42 + sh * 2, 0.32, { g: 0.02, H: -0.35, T: 0.2, W: 0.8 }) }); set(p, arm('R', 0.8, 0.35, 2.1, { g: 1 }), thump); onto(m, 'R', 0.05, lerp(1.24, 1.28, q), m.trunk[3] + 0.05 + 0.13 * q, thump); set(p, arms(2.5, 0.32, 0.18, { g: 0.95, C: 0.12 }), sky); set(p, { pointL: 1, pointR: 1, hdRX: -0.62, chRX: -0.2 }, sky); face(p, 'joy', roar > 0.5 ? 1 : 0.8); if (roar > 0.5) p[PK.jaw] = 0.9;
    for (const i of [0, 1]) m.feet.put(i, 'kneel', { x: (i ? -1 : 1) * 0.17, y: 0.02, z: lerp(0.05, -0.38, clamp(u)), pitch: 1.5 * clamp(u), yaw: 0.05 }, 0.16); p[PK.kneeL] = p[PK.kneeR] = 0.12;
  },
  /** Banks into every turn. */
  aeroplane(m, t) { stand(m); const a = t * 1.9, b = Math.sin(a), yaw = Math.cos(a), r = t * 11, { p } = m; set(p, { ...arms(0, 1.52, 0.06, { g: 0, H: -0.1 }), look: 0.4 }); add(p, { hipRZ: -b * 0.24, spRZ: -b * 0.16, chRZ: -b * 0.12, hipRX: 0.24, spRX: 0.1, hdRX: -0.32, hdRZ: b * 0.3, hipY: -0.06 + Math.abs(Math.sin(r)) * 0.045, hipX: b * 0.14, hipRY: yaw * 0.3, chRY: yaw * 0.16, hdRY: b * 0.25 }); p[PK.armFL] += 0.05 * Math.sin(r); p[PK.armFR] -= 0.05 * Math.sin(r); face(p, 'joy'); p[PK.pout] = 0.5; p[PK.jaw] = 0.25; jog(m, r, 0.2, 0.09); },
  /** Joints one at a time, each arriving with a clunk. */
  robot(m, t) {
    stand(m); m.crisp = 4; const q = beat(t, 150), n = Math.floor(q), s = over(0, 0.3, q - n, 2.2), h = (k: number, i: number) => { const v = Math.sin((Math.max(0, k) + i * 7.3) * 127.1) * 43758.5; return v - Math.floor(v); }, H = (i: number, div = 1) => { const k = Math.floor(n / div), on = n % div === 0 ? s : 1; return lerp(Math.round(h(k - 1, i) * 2) / 2, Math.round(h(k, i) * 2) / 2, on); }, { p } = m, slump = ss(5.6, 6.0, t % 7.2) * (1 - ss(6.8, 6.9, t % 7.2));
    set(p, { armFL: lerp(0, 1.5, H(1, 2)), armAL: 0.3, armEL: 1.57, armTL: 0, armFR: lerp(1.5, 0, H(3, 2)), armAR: 0.3, armER: 1.57, gripL: 0, gripR: 0, chRY: (H(5, 2) - 0.5) * 1.0, spRX: 0, chRX: 0, hdRY: (H(7) - 0.5) * 1.3, hdRX: 0, hipRY: 0, hipRZ: 0, hipX: 0, look: 0, hipY: -0.03 }); set(p, { spRX: 0.55, chRX: 0.3, hdRX: 0.5, armFL: 0.75 + 0.12 * Math.sin(t * 9), armFR: 0.75 - 0.12 * Math.sin(t * 9), armAL: 0.7, armAR: 0.7, hdRY: 0 }, slump); face(p, 'neutral'); p[PK.smile] = 0; p[PK.browUp] = 0.3; feet(m, 'robot', [0.13, 0.08, 0.1], [0.13, 0.08, 0.1]);
  },
  /** Crouch, throw, tuck, stick it, soak it up. */
  backflip(m, t) {
    const T = t % 5, { p } = m; stand(m); clip(p, FLIP, T); face(p, T > 1.3 ? 'joy' : 'effort');
    if (T < 0.47 || T > 1.04) feet(m, T < 0.47 ? 'fa' : 'fb', [0.15, 0.08, 0.15, T < 0.47 ? 0.9 * ss(0.34, 0.46, T) : 0], [0.15, 0.08, 0.15, T < 0.47 ? 0.9 * ss(0.34, 0.46, T) : 0], 0.05); else for (const i of [0, 1]) m.feet.put(i, 'tuck', { x: i ? -0.1 : 0.1, y: keys(T, [0.47, 0.02, 0.7, 0.5, 0.9, 0.4, 1.04, 0.02]), z: keys(T, [0.47, 0.05, 0.7, 0.36, 0.9, 0.3, 1.04, 0.09]), pitch: keys(T, [0.47, 1, 0.7, 0.5, 1.04, 0.1]) }, 0.06);
    const d = ss(2.9, 3.1, T) * (1 - ss(4.4, 4.8, T)); if (d) { set(p, arm('R', 0.7, 0.2, 2.2, { g: 0.05, T: -0.4 }), d); onto(m, 'R', 0.15 + 0.05 * Math.abs(Math.sin(T * 9)), 1.43, 0.09, d); add(p, { hdRY: 0.35 * d, hdRZ: 0.12 * d }); face(p, 'cheeky', d); } // dusts off a shoulder
  },
  /** What can I say. */
  shrug(m, t) { stand(m); const u = t % 3.6, w = over(0.05, 0.35, u, 1.8) * (1 - ss(1.9, 2.3, u)), n = Math.floor(t / 3.6) % 2 ? 1 : -1, { p } = m; contra(m, n, 0.9); set(p, arms(0.1, 0.2, 0.45, { g: 0.35 })); set(p, arms(0.38, 0.5, 1.4, { T: 1.0, W: 1.8, H: 0.35, g: 0.04, C: 0.34 }), clamp(w, 0, 1.15)); add(p, { hdRZ: 0.24 * n * w, hdRX: -0.06 * w, chRX: -0.03, hdRY: 0.5 * n * ss(2.2, 2.5, u) * (1 - ss(3.2, 3.6, u)) }); face(p, 'cheeky'); p[PK.browUp] = 0.3 + 0.9 * w; p[PK.pout] = 0.7 * w; p[PK.smile] = lerp(0.7, -0.2, clamp(w)); },
  /** A wave that starts at the chest and leaves by the toes. */
  worm(m, t) {
    stand(m); const u = ss(0, 0.65, t), w = t * 6.2, a = (k: number) => Math.sin(w - k), { p } = m; set(p, { rootRX: 1.5 * u, rootY: -0.74 * u + 0.1 * u * Math.max(0, a(1.5)), hipRX: 0.34 * a(1.7) * u, spRX: -0.32 * a(0.8) * u, chRX: -0.4 * a(0) * u, hdRX: -0.5 * u - 0.3 * a(-0.5) * u, legSpace: u, ...arms(1.5 + 0.4 * a(0.3), 0.55, 1.35 - 0.6 * a(0.3), { H: -0.9, g: 0 }), look: 0 }); face(p, 'joy'); each((s, g) => hand(p, s, g * 0.27, 0.05, 0.36, u * 0.9));
    for (const i of [0, 1]) m.feet.put(i, 'worm', { x: i ? -0.09 : 0.09, y: 0.02 + 0.1 * (1 + a(3.1)), z: -0.03 - 0.2 * (1 + a(2.9)), pitch: 1.2 }, 0.24);
  },
  /** Winds up from the floor, three big ones and a roar. */
  fistpump(m, t) {
    if (m.mate && !m.mate.host) return friend(m, t); stand(m); const T = t % 4.4, b = frac(beat(T, 128)), pump = T < 1.41, h = pump ? over(0.18, 0.5, b, 1.2) * (1 - ss(0.72, 1, b)) : 0, roar = ss(1.45, 1.7, T) * (1 - ss(3.7, 4.2, T)), sh = Math.sin(t * 34) * 0.012 * roar, { p } = m;
    set(p, { ...arm('R', lerp(0.5, 2.6, h), 0.3, lerp(2.2, 0.75, h), { g: 1 }), ...arm('L', -0.3, 0.45, 1.6, { g: 1 }) }); add(p, { hipY: -0.13 + 0.12 * h, spRX: 0.2 - 0.32 * h, hipRY: 0.25 - 0.1 * h, chRY: 0.12 - 0.5 * h, hdRX: -0.1 - 0.16 * h, chRZ: -0.08 * h }); set(p, { ...arms(0.35, 0.75, 1.65, { g: 1, T: -0.1, C: 0.1 }), hipY: -0.16, hipRX: 0.16, spRX: 0.12, chRX: -0.14 + sh, chRY: sh, hdRX: -0.22, hipRY: 0, chRZ: 0 }, roar); face(p, 'joy'); p[PK.jaw] = lerp(0.4, 1, Math.max(h, roar)); p[PK.browAng] = 0.5 * roar;
    feet(m, 'pump', [0.17, 0.2, 0.2], [0.17, -0.06, 0.35, 0.35 * h]);
  },
  floss(m, t) { stand(m); m.crisp = 1.8; const w = beat(t, 132) * Math.PI, a = Math.sin(w), k = Math.sign(a) * Math.pow(Math.abs(a), 0.6), bar = Math.floor(w / Math.PI + 0.5) % 4, front = bar < 2 ? 1 : -1, { p } = m; each((s, g) => set(p, arm(s, 0.4 * front * (k * g > 0 ? 1 : -1), 0.16 + 0.55 * k * g, 0.06, { g: 1 }))); add(p, { hipX: -0.12 * k, hipRZ: -0.16 * k, spRZ: 0.22 * k, hipY: -0.06, hdRZ: -0.06 * k }); face(p, 'focus'); p[PK.smile] = 0.35; feet(m, 'floss', [0.16, 0.08, 0.1], [0.16, 0.08, 0.1]); },
  /** To the stalls, to the circle, and a look up from under the brow. */
  bow(m, t) {
    const T = t % 5.4, n = Math.floor(t / 5.4) % 2 ? 1 : -1, w = ss(0.55, 1.15, T) * (1 - ss(2.6, 3.3, T)), fl = hump(0.1, 0.5, 1.0, T), kiss = ss(3.5, 3.8, T) * (1 - ss(4.8, 5.2, T)), th = ss(4.05, 4.3, T), { p } = m; if (m.dave) butler(m); else { stand(m); contra(m, 1, 0.5 * (1 - w)); }
    set(p, { hipRX: 0.95 * w, spRX: 0.34 * w, hipZ: -0.16 * w, chRY: 0.2 * n * w, hdRX: 0.2 * w - 0.5 * hump(1.7, 2.1, 2.6, T) }, 1); set(p, arm('L', -0.45 * w, 0.2 + 1.3 * w, 0.25, { g: 0.04, H: -0.3 * w })); set(p, arm('R', 0.5 + 1.2 * fl, 0.35 + 0.6 * fl, 1.0, { g: 0.05, W: 0.5 })); onto(m, 'R', 0.02, 1.08, m.trunk[1] + 0.07, w); if (kiss && !m.dave) { set(p, arm('R', lerp(1.1, 1.4, th), lerp(0.3, 0.8, th), lerp(2.2, 0.35, th), { g: 0.1, W: th }), kiss); onto(m, 'R', -0.02, 1.53, 0.19, kiss * (1 - th)); } p[PK.look] = (1 - w) * 0.9; face(p, m.dave ? 'haughty' : 'cheeky'); if (w > 0.6 && T < 1.7) p[PK.squint] = 1.4;
    feet(m, 'bow', [0.085, 0.08 + 0.1 * w, 0.2], [0.1, 0.06 - 0.16 * w, 0.5, 0.4 * w], 0.24);
  },
  /** One knee on the back of an imaginary ewe, long blows down the flank, then off she goes. */
  sheepshear(m, t) {
    stand(m); const T = t % 6.2, work = 1 - ss(4.6, 4.9, T) * (1 - ss(5.9, 6.2, T)), b = frac(T * 0.66), s = ss(0.05, 0.62, b) - ss(0.74, 1, b), { p } = m; set(p, { hipY: -0.26, hipRX: 0.66, spRX: 0.42, chRX: 0.16, chRY: lerp(0.4, -0.35, s), hipRZ: 0.06, hdRX: -0.05, hdRY: lerp(0.1, -0.2, s), ...arm('R', 0.9, 0.3, 0.6, { g: 0.9, T: -0.3, H: -0.2 }), ...arm('L', 0.95, 0.4, 0.8, { g: 0.55, T: 0.2 }), look: 0 }, work); hand(p, 'R', lerp(0.12, -0.36, s), lerp(0.72, 0.5, s) + Math.sin(t * 60) * 0.003 + 0.12 * hump(0.7, 0.85, 1, b), lerp(0.5, 0.44, s), work); hand(p, 'L', lerp(0.22, 0.05, s), 0.66, 0.42, work);
    const done = 1 - work; if (done) { set(p, arm('R', 1.9, 0.6, 2.2, { g: 0.2 }), done); onto(m, 'R', -0.02, 1.7, 0.13, done); akin(m, done); add(p, { chRX: -0.1 * done, hdRX: -0.1 * done }); } face(p, work > 0.5 ? 'focus' : 'joy'); feet(m, 'shear', [0.23, 0.14, 0.35], [0.24, -0.06, 0.45]); // wipes the brow
  },
  teatime(m, t) { tea(m, t); if (!m.dave) { contra(m, 1, 0.6); m.p[PK.smile] = Math.max(m.p[PK.smile], 0.4); m.p[PK.pout] = 0.3; } },
  /** Low, sideways, pincers going. Four one way, a look, four back. */
  crabwalk(m, t) {
    stand(m); m.crisp = 1.4; const q = beat(t, 200), phrase = Math.floor(q / 8) % 2 ? -1 : 1, u = q % 8, go = u < 6 ? 1 : 0, w = q * Math.PI, travel = phrase * lerp(-0.22, 0.22, ss(0, 6, u)), snap = (o: number) => Math.pow(Math.max(0, Math.sin(w + o)), 2), { p } = m; set(p, { ...arms(0.55, 1.2, 1.85, { T: 1.4, W: 0.6 }), gripL: snap(0), gripR: snap(Math.PI), look: 0.5 }); add(p, { hipY: -0.27 + 0.02 * Math.abs(Math.sin(w)) * go, hipRX: 0.22, hipX: travel, hipRZ: 0.07 * Math.cos(w) * go, spRZ: -0.06 * Math.cos(w) * go, hdRZ: -0.14 * phrase * (1 - go), hdRY: 0.35 * phrase * go });
    face(p, 'cheeky'); p[PK.browUp] = 1 - go; for (const i of [0, 1]) { const s = i ? -1 : 1, st = Math.sin(w + (i ? Math.PI : 0)); m.feet.put(i, 'crab', { x: 0.3 * s + travel + 0.05 * phrase * st * go, y: 0.09 * Math.max(0, st) * go, z: 0.04, yaw: 0.7, pitch: 0.3 * Math.max(0, st) * go }, 0.14, st > 0 && go ? 0 : 1); }
  },
};
const akin = (m: Motion, w: number) => { set(m.p, arm('L', -0.42, 0.85, 1.75, { T: -0.7, g: 0.3 }), w); onto(m, 'L', m.trunk[0] + 0.05, 1.0, 0.01, w); };

/** Friends arriving: they are pleased for him, each in their own way, and always facing the man himself. */
function friend(m: Motion, t: number) {
  const { p } = m, k = Math.floor(m.seed * 997) % 4, d = m.mate!, turn = Math.atan2(d.x, d.z); stand(m); face(p, 'joy'); add(p, { chRY: clamp(turn, -0.6, 0.6) * 0.5, hdRY: clamp(turn, -0.8, 0.8) * 0.4 });
  if (k === 0) { // we are not worthy
    const u = ss(0, 0.45, t), b = (1 - Math.cos(t * 4.2)) / 2; set(p, { rootY: -0.43 * u, hipRX: lerp(-0.05, 0.75, b) * u, spRX: lerp(-0.1, 0.35, b) * u, hdRX: lerp(-0.1, -0.2, b), hipZ: lerp(0, -0.16, b) * u, ...arms(lerp(2.75, 1.9, b), 0.2, 0.18, { g: 0.02, C: 0.1 }) }); for (const i of [0, 1]) m.feet.put(i, 'kneel', { x: (i ? -1 : 1) * 0.16, y: 0.02, z: lerp(0.05, -0.38, u), pitch: 1.5 * u, yaw: 0.05 }, 0.16);
  } else if (k === 1) { // shines his boots
    const u = ss(0, 0.4, t), b = Math.sin(t * 13); set(p, { hipY: -0.42 * u, hipRX: 0.5 * u, spRX: 0.4 * u, chRX: 0.1, hipZ: 0.06, chRY: 0.09 * b, hdRX: 0.1, ...arms(0.8, 0.3, 0.7, { g: 0.7 }), look: 0.3 }); each((s, g) => hand(p, s, g * 0.09 + 0.07 * b, 0.36, 0.62 - 0.05 * g * b, u)); feet(m, 'shine', [0.16, 0.22, 0.2], [0.15, -0.24, 0.3, 0.9 * u]);
  } else if (k === 2) { // jumps up and down, both arms at the man
    const q = beat(t, 150), b = frac(q), y = Math.max(0, Math.sin(b * Math.PI)) * 0.17, c = hump(0.82, 1, 1.2, b) + hump(-0.2, 0, 0.18, b); add(p, { hipY: -0.11 * c - 0.02, spRX: 0.12 * c }); set(p, arms(1.75 + 0.3 * Math.sin(q * TAU), 0.4, 0.45, { g: 0.03, W: 1 })); hop(m, 'jump', y, 0.12); p[PK.jaw] = 0.9;
  } else { // big slow claps over the head, and that one there: him
    const u = t % 4, cl = ss(0.1, 0.35, u) * (1 - ss(2.6, 2.9, u)), a = Math.pow(Math.abs(Math.sin(u * 6.2)), 0.6), pt = ss(2.7, 2.95, u) * (1 - ss(3.7, 4, u)); add(p, { hipY: -0.03 + 0.02 * a, chRX: -0.08 }); set(p, arms(2.35, 0.25, 0.7, { g: 0.04, W: 0.5 }), cl); each((s, g) => hand(p, s, g * lerp(0.035, 0.2, a), 1.8, 0.2, cl)); set(p, arms(1.35 + 0.12 * Math.sin(u * 14), 0.12, 0.2, { g: 0.9 }), pt); set(p, { pointL: 1, pointR: 1 }, pt); feet(m, 'clap', [0.15, 0.14, 0.2], [0.15, 0.0, 0.3]);
  }
}
/** Hold of the scorer. Places are seen from the one arriving; side is which side of the scorer he is on, w how close he has got. */
export interface Grip { near: V3; far: V3; chest: V3; head: V3; side: number; w: number; t: number }
type V3 = { x: number; y: number; z: number };
/** A hand laid on somebody's back or far shoulder: a goes to the near one, b the far one. */
export function clutch(m: Motion, s: 'L' | 'R', a: V3, b: V3, w: number, along = 0.5) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, g = s === 'L' ? 1 : -1, bx = (dz / l) * g, bz = (-dx / l) * g, k = Math.sign(bz) > 0 ? -1 : 1; hand(m.p, s, lerp(a.x, b.x, along) + bx * k * 0.1, lerp(a.y, b.y, along) + (along < 0.4 ? -0.08 - 0.9 * clamp(1.38 - a.y, 0, 0.3) : -0.01), lerp(a.z, b.z, along) + bz * k * 0.1, w); set(m.p, { [`grip${s}`]: 0.4, [`armH${s}`]: 0.5, [`armA${s}`]: along < 0.4 ? 0.55 : 0.9, [`armF${s}`]: along < 0.4 ? -0.5 : 0.5, [`armE${s}`]: 0.7 } as never, w); }
/** The three of them, up and down together. */
export function glad(m: Motion, w: number) { const { p } = m, q = Math.abs(Math.sin(beat(m.time, 150) * Math.PI)); set(p, { hipRX: 0.05, spRX: 0.06, chRX: -0.06, hipRY: 0, chRY: 0, chRZ: 0, hipRZ: 0, spRZ: 0, hipX: 0, hipZ: 0, hdRX: -0.06, rootY: 0, hipY: -0.035 - 0.04 * q, armAL: 0.7, armAR: 0.7 }, w); face(p, 'joy', w); p[PK.jaw] = lerp(p[PK.jaw], 0.45 + 0.2 * q, w); m.feet.put(0, 'glad', { x: 0.15, y: 0, z: 0.1, yaw: 0.2 }, 0.14, 1); m.feet.put(1, 'glad', { x: -0.15, y: 0, z: 0.04, yaw: 0.2 }, 0.14, 1); }
/** Arrives with his arms open, gets one round the man's shoulders, and with the other thumps his chest or makes a mess of his hair. */
export function embrace(m: Motion, g: Grip) {
  const { p } = m, s = g.near.x > 0 ? 'L' : 'R', o = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1, w = g.w, open = ss(0, 0.2, g.t) * (1 - w), low = clamp((1.12 - g.chest.y) * 1.6, 0, 1), q = Math.abs(Math.sin(beat(m.time, 150) * Math.PI)); carry(m); face(p, 'joy'); p[PK.jaw] = 0.45 + 0.2 * q * w; p[PK.look] = 1;
  set(p, { ...arms(0.75, 0.85, 0.5, { g: 0.02, W: 0.8 }) }, open); // here he comes
  add(p, { hipY: (-0.03 - 0.035 * q) * w - 0.16 * low * w, hipRX: (0.05 + 0.5 * low) * w, spRX: (0.06 + 0.3 * low) * w, chRZ: -sg * 0.1 * w, spRZ: -sg * 0.06 * w, hdRZ: -sg * 0.16 * w, hdRY: sg * 0.25 * w });
  clutch(m, s, g.near, g.far, w, 0.55);
  const f = g.chest, hx = g.head.x, hz = g.head.z; // the free hand
  if (g.side > 0 || g.head.y > 1.6) { const b = Math.pow(Math.abs(Math.sin(m.time * 11)), 0.7) * 0.06, l = Math.hypot(f.x, f.z) || 1; hand(p, o, f.x * (1 - (0.17 + b) / l) - sg * 0.02, f.y + 0.1, f.z * (1 - (0.17 + b) / l) + 0.12 + b, w); set(p, { [`grip${o}`]: 0.05 } as never, w); }
  else { const r = m.time * 15; hand(p, o, hx - sg * 0.07 + 0.03 * Math.sin(r), g.head.y + 0.17, hz + 0.05 + 0.025 * Math.cos(r), w); set(p, { [`grip${o}`]: 0.15, [`armA${o}`]: 0.9 } as never, w); }
  friendly(p);
}
/** The run to the corner: arms wide, or a finger to the crowd, or the ears. */
export function victoryRun(m: Motion) {
  carry(m); const { p } = m, k = Math.floor(m.seed * 613) % 3, t = m.time, w = ss(1.2, 3, m.speed); face(p, 'joy'); add(p, { hdRX: -0.12 * w, chRX: -0.1 * w });
  if (k === 0) set(p, arms(0.15, 1.35 + 0.08 * Math.sin(t * 9), 0.25, { g: 0.02, T: 0.2, H: -0.2 }), 0.9 * w); else if (k === 1) { set(p, arm('R', 2.5 + 0.12 * Math.sin(t * 8), 0.3, 0.25, { g: 0.95, P: 1, C: 0.12 }), w); } else { set(p, arm('R', 1.15, 0.95, 2.25, { g: 0.05, T: 0.2 }), w); onto(m, 'R', -0.16, 1.62, 0.02, w); add(p, { hdRY: 0.35 * Math.sin(t * 1.6) * w, hdRZ: -0.1 * w }); }
  friendly(p);
}
export function celebrate(m: Motion, name: string, t: number) {
  if (m.mate && !m.mate.host && !m.dave && !m.crab) { friend(m, Math.max(0, t)); return friendly(m.p); } (CEL[name] ?? (m.dave ? CEL.bow : CEL.fistpump))(m, Math.max(0, t)); friendly(m.p);
  if (m.mate && t > 1 && name !== 'worm' && name !== 'backflip') m.p[PK.hdRY] += clamp(Math.atan2(m.mate.x, m.mate.z), -0.8, 0.8) * 0.5 * hump(0, 0.5, 1, frac(t * 0.3)); // a look round at them
}
/** One straight arm held up and out on its own means something nobody here is saying. Whatever a routine asks for, that arm bends and the hand closes. */
export function friendly(p: Pose) {
  const up = (F: number, A: number) => Math.acos(clamp(Math.cos(F) * Math.cos(Math.min(A, Math.PI)), -1, 1)), O = PK.armFL, Q = PK.armFR, eL = up(p[O], p[O + 1]), eR = up(p[Q], p[Q + 1]);
  for (const [o, e, other, k] of [[O, eL, eR, PK.hXL + 3], [Q, eR, eL, PK.hXR + 3]]) { const w = ss(1.05, 1.3, e) * (1 - ss(2.75, 2.95, e)) * ss(0.35, 0.7, e - other) * (1 - clamp(p[k])); if (w > 0 && p[o + 3] < 1.35) { p[o + 3] = lerp(p[o + 3], 1.35, w); p[o + 7] = lerp(p[o + 7], Math.max(p[o + 7], 0.8), w); p[o + 8] *= 1 - w; } }
}
void carry;
