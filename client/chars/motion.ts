// What every piece of animation is given, plus the base layer: standing, running, dribbling, jockeying, keeping goal.
import type { Vector3 } from 'three';
import { Feet, type FootPose, type Gait } from './feet.ts';
import { PK, TAU, add, clamp, hump, lerp, playClip, mirrorClip, set, ss, type Clip, type Pose } from './pose.ts';
import type { Style } from './style.ts';
import { onBall, type Shoe, type Surface } from './contact.ts';
import type { Trunk } from './reach.ts';

export interface Motion {
  p: Pose; feet: Feet; dt: number; time: number; seed: number;
  /** Own-frame velocity and turn rate (+x left, +z ahead). */
  vx: number; vz: number; turn: number; speed: number;
  /** Lean, radians: what the legs push against. Comes up fast, goes slowly. */
  lx: number; lz: number;
  /** Ball in the character's own frame, character units. */
  bx: number; by: number; bz: number; bd: number; has: boolean; airborne: number;
  /** Where the ball will be, own frame, this many ticks from now. */
  ahead(ticks: number): [number, number, number];
  /** 0..1, eased: on the ball; ready for it; down in the jockey. coil: pelvis held back by a planted foot, radians. face: the heading everything here is measured in. */
  hold: number; ready: number; guard: number; coil: number; face: number;
  gait: Gait; look: Vector3 | null; stamina: number; dave: boolean; crab: boolean; S: Style; shoe: Shoe; R: number; h: number; trunk: Trunk;
  /** Legs: hip joint height, half hip width, length to the ankle. */
  hipH: number; hipW: number; leg: number;
  /** Friends close by who are also celebrating: direction in own frame, distance, and whether we came to them. */
  mate: { x: number; z: number; d: number; host: boolean } | null;
  /** True once this body has played football: no juggling a second ball in front of the crowd. */
  live: boolean;
  /** A ball to pose with, own frame; `tip` balances it on that hand's finger instead. */
  prop: { x: number; y: number; z: number; spin: number; roll?: number; tip?: 'L' | 'R' } | null;
  /** Seconds into a cup of tea, or -1. */
  tea: number;
  /** Above 1 the arms snap to their marks instead of following through. */
  crisp: number;
}
export type Face = 'neutral' | 'effort' | 'joy' | 'gutted' | 'cheeky' | 'focus' | 'shock' | 'haughty';
const FACES: Record<Face, Partial<Record<'jaw' | 'smile' | 'browUp' | 'browAng' | 'squint' | 'pout', number>>> = {
  neutral: { jaw: 0, smile: 0.12, browUp: 0, browAng: 0, squint: 0, pout: 0 }, focus: { jaw: 0.02, smile: -0.05, browUp: -0.15, browAng: 0.35, squint: 0.25, pout: 0.15 },
  effort: { jaw: 0.34, smile: 0.35, browUp: -0.4, browAng: 0.8, squint: 0.75, pout: 0 }, joy: { jaw: 0.62, smile: 1, browUp: 0.8, browAng: -0.15, squint: 0.35, pout: 0 },
  gutted: { jaw: 0.1, smile: -0.85, browUp: 0.35, browAng: -0.9, squint: 0.3, pout: 0.2 }, cheeky: { jaw: 0.04, smile: 0.75, browUp: 0.55, browAng: 0.15, squint: 0.3, pout: 0 },
  shock: { jaw: 0.7, smile: -0.2, browUp: 1, browAng: -0.4, squint: -0.5, pout: 0.3 }, haughty: { jaw: 0, smile: -0.25, browUp: 0.6, browAng: 0.1, squint: 0.55, pout: 0.25 },
};
export const face = (p: Pose, f: Face, w = 1) => set(p, FACES[f], w);
/** Clips are written for a right-footer. side 0 = left foot. */
export const clip = (p: Pose, c: Clip, t: number, side = 1, w = 1) => playClip(p, side ? c : mirrorClip(c), t, w);

/** Lay a surface of a foot on the ball where it will be. */
export const touchAt = (m: Motion, i: number, s: Surface, at: readonly number[], pitch = 0, yaw = 0, roll = 0) => onBall(m.shoe, i, s, at[0], at[1], at[2], m.R, pitch, yaw, roll);
/** Legs are only so long: sink and shift the hips until this foot can be where it must. */
export function stretch(m: Motion, i: number, f: { x: number; y: number; z: number; pitch: number }, w: number, sink = 0.17) {
  if (w <= 0.001) return; const { p } = m, side = i ? -1 : 1, hx = p[PK.hipX] + p[PK.rootX] + side * m.hipW, hy = m.hipH + p[PK.hipY] + p[PK.rootY], hz = p[PK.hipZ] + p[PK.rootZ], back = 0.128 * Math.cos(f.pitch), ay = f.y + 0.07 + 0.105 * Math.sin(Math.max(0, f.pitch)), dx = f.x - hx, dz = f.z - back - hz, r = Math.hypot(dx, dz) || 1e-3, L = m.leg * 0.985, dy = Math.max(0.1, hy - ay);
  const can = Math.sqrt(Math.max(0.01, L * L - dy * dy)), need = r - can; if (need <= 0) return; const drop = Math.min(sink, need * 0.75) * w, can2 = Math.sqrt(Math.max(0.01, L * L - (dy - drop) ** 2)), go = clamp(r - can2, 0, 0.34) * w;
  p[PK.hipY] -= drop; p[PK.hipX] += (dx / r) * go; p[PK.hipZ] += (dz / r) * go; p[PK.hipRY] -= side * 0.22 * w * clamp(need * 4) * (dz / r); p[PK.spRX] += 0.12 * w * clamp(need * 4);
}
/** Send a hand to a place in the character's own frame. */
export const hand = (p: Pose, s: 'L' | 'R', x: number, y: number, z: number, w = 1) => { const o = s === 'L' ? PK.hXL : PK.hXR, k = p[o + 3]; const q = k + (1 - k) * w; if (q <= 0) return; const r = k > 0 ? w : 1; p[o] += (x - p[o]) * r; p[o + 1] += (y - p[o + 1]) * r; p[o + 2] += (z - p[o + 2]) * r; p[o + 3] = q; };

/** Pelvis, spine and arms for whatever the feet are doing. */
export function carry(m: Motion) {
  const { p, feet, S } = m, sp = m.speed, amp = ss(0.2, 1.5, sp), run = feet.run, sprint = ss(5.4, 7.2, sp) * run, fwd = feet.fwd, odd = feet.odd, on = feet.moving ? amp : 0, still = 1 - on, ball = m.hold;
  const b = feet.beat, mid = Math.PI * feet.stance, cl = clamp(feet.scissor * lerp(1.5, 1, run), -1.1, 1.1), sl = Math.cos(b - mid), bob = -Math.cos(2 * (b - mid)), late = -Math.cos(2 * (b - mid) - 0.9), t = m.time + m.seed * 7, br = Math.sin(t * 1.75), sway = Math.sin(t * 0.63 + m.seed * 5), rd = m.ready;
  // Walking, the body is highest over the planted leg; running, it sinks onto it and is thrown up off it.
  const rise = lerp(-0.013, lerp(0.036, 0.034, sprint), run) * S.bounce, low = S.low + lerp(0.004 + 0.074 * rd, lerp(0.045, lerp(0.05, 0.062, sprint), run) + 0.075 * odd + 0.035 * ball, on);
  const hipYaw = -(lerp(0.14, 0.24, run) + 0.08 * sprint) * S.twist * cl * on * fwd, chest = (lerp(0.12, 0.27, run) + 0.1 * sprint) * S.twist * cl * on * fwd, drop = (0.05 + 0.055 * run) * S.sway * sl * on, tilt = on * (lerp(0.04, 0.13, run) + 0.13 * sprint + S.lean) * fwd + 0.09 * odd * on;
  set(p, {
    hipY: -low + on * bob * rise + still * br * 0.0025, hipX: on * sl * lerp(0.028, 0.016, run) * S.sway * (1 - odd) + still * sway * 0.024, hipZ: still * (0.012 + 0.02 * rd) + on * run * 0.02,
    hipRX: 0.03 + tilt * 0.6 + still * 0.13 * rd + 0.03 * ball * on, hipRY: hipYaw, hipRZ: drop - still * sway * 0.038,
    spRX: 0.02 + tilt * 0.35 + on * run * late * 0.03 * S.bounce + still * (0.12 * rd + br * 0.006) + 0.05 * ball, spRY: (chest - hipYaw) * 0.42, spRZ: -drop * 0.75 + still * sway * 0.032,
    chRX: -0.02 - S.chest * 1.2 + tilt * 0.28 + on * run * late * 0.045 * S.bounce + still * (0.07 * rd + br * 0.012), chRY: (chest - hipYaw) * 0.58, chRZ: -drop * 0.45 - on * sl * 0.055 * S.roll,
    hdRX: S.nod - tilt * 0.95 - on * run * late * 0.07 * S.bounce - still * 0.14 * rd, hdRY: -chest * 1.0, hdRZ: drop * 0.25 + on * sl * 0.04 * S.roll,
  });
  // Arms drive against the legs from bent elbows: closing in front, opening behind. On the ball they balance instead.
  const swing = on * lerp(0.42, lerp(0.68, 0.95, sprint), run) * (0.3 + 0.7 * Math.abs(fwd)) * lerp(1, 0.62, ball) * S.swing * (1 - 0.5 * odd), spread = Math.max(0.6 * odd * on, 0.5 * ball * on, rd * still * 0.32), bend = lerp(lerp(0.42, 1.05, rd), lerp(0.62, lerp(1.48, 1.6, sprint), run) + S.elbow, on);
  for (const s of [0, 1]) {
    const c = clamp((s ? cl : -cl) * 1.1, -1, 1), o = s ? PK.armFR : PK.armFL, front = Math.max(0, c), rear = Math.max(0, -c);
    p[o] = lerp(0.06 + 0.2 * rd, lerp(0.05, -0.02, run) + 0.2 * odd, on) + (front * 0.84 - rear * 0.94) * swing + still * br * 0.012; p[o + 1] = 0.13 + S.out * (0.4 + 0.6 * on) + 0.42 * spread + 0.04 * rear * run + 0.05 * run; p[o + 2] = lerp(0.12, -0.04 - 0.2 * front, run * on) + 0.32 * spread;
    p[o + 3] = Math.max(0.12, bend + on * run * (0.42 * front - 0.3 * rear) * S.swing - 0.35 * ball * on * run + 0.3 * odd * on); p[o + 4] = 0.2 * run * on + 0.5 * spread; p[o + 5] = -0.08 - 0.22 * spread - on * 0.16 * (front - rear); p[o + 6] = still * br * 0.012 + on * run * (0.05 + 0.05 * Math.abs(c)) + 0.03 * S.roll * (s ? -sl : sl) * on; p[o + 7] = lerp(0.26, lerp(0.6, 0.35, ball), run * on) * (1 - 0.7 * odd * on); p[o + 8] = 0.25 * ball;
  }
  // Knees go out over the toes, the more so the lower he sits: hips are narrower than a stance, and a knee pointed dead ahead falls inwards.
  p[PK.kneeL] = p[PK.kneeR] = still * (0.1 + 0.2 * rd) + 0.03 * on + 0.1 * odd * on;
  // Weight: the whole body tips into the push, feet stay on the far side of it. Braking sits down and back with the arms thrown out.
  const { lx, lz } = m, go = Math.max(0, lz), stop = Math.max(0, -lz), cut = Math.abs(lx);
  add(p, {
    hipRX: go * 0.62 - stop * 0.36, spRX: go * 0.34 + stop * 0.42, chRX: go * 0.12 + stop * 0.16, hdRX: -go * 0.75 - stop * 0.28, hipZ: -go * 0.16 - stop * 0.16, hipY: -go * 0.04 - stop * 0.2 - cut * 0.1,
    hipX: -lx * 0.12, hipRZ: -lx * 0.72, spRZ: -lx * 0.08, chRZ: lx * 0.16, hdRZ: lx * 0.42, chRY: clamp(m.turn * 0.035, -0.28, 0.28) + lx * 0.12, hdRY: clamp(m.turn * 0.05, -0.4, 0.4),
    armAL: Math.max(0, lx) * 0.5 + cut * 0.5 + stop * 1.1, armAR: Math.max(0, -lx) * 0.5 + cut * 0.5 + stop * 1.1, armFL: stop * 0.55, armFR: stop * 0.55, armEL: -(stop + cut) * 0.7, armER: -(stop + cut) * 0.7, gripL: -(stop + cut), gripR: -(stop + cut),
  });
  // Turning on a planted foot: the pelvis stays with the leg for a moment while the shoulders have already gone.
  m.coil += ((feet.moving ? clamp(feet.wind * 0.45, -0.42, 0.42) : 0) - m.coil) * (1 - Math.exp(-m.dt * 22)); add(p, { hipRY: m.coil, spRY: -m.coil * 0.55, chRY: -m.coil * 0.6 });
  p[PK.gripL] = Math.max(0.03, p[PK.gripL]); p[PK.gripR] = Math.max(0.03, p[PK.gripR]); p[PK.armEL] = Math.max(0.12, p[PK.armEL]); p[PK.armER] = Math.max(0.12, p[PK.armER]);
  Object.assign(m.gait, { width: lerp(0.14, 0.21, rd) + S.wide * 0.6, stagger: lerp(0.018, 0.06, rd) * (m.seed > 0.5 ? 1 : -1), lx, lz, toes: S.toes, lift: S.lift, cadence: S.cadence, wide: S.wide, yawL: 0.2 + 0.1 * rd + S.toes, yawR: 0.2 + 0.1 * rd + S.toes });
  p[PK.look] = 0.85; face(p, 'neutral'); if (rd > 0.3) face(p, 'focus', rd * 0.7); face(p, 'effort', on * (0.25 * run + 0.55 * sprint) * lerp(1.25, 0.8, m.stamina)); if (m.stamina < 0.25) { p[PK.jaw] += 0.2 + 0.12 * Math.sin(t * 9); p[PK.browAng] -= 0.6; }
}
/** Down in front of the man with the ball: hips low, back straight, hands out to feel for him. */
export function jockey(m: Motion, w: number) {
  const { p } = m, t = m.time * 3.1 + m.seed * 4, side = clamp(m.feet.lat * 1.4 + (m.seed > 0.5 ? 0.55 : -0.55), -1, 1), o = 0.34 * side * w; m.gait.width = lerp(m.gait.width, 0.26, w); m.gait.stagger = lerp(m.gait.stagger, -0.07 * side, w);
  // Half side-on: hips open the way he is being taken, chest and eyes stay on the ball.
  add(p, { hipY: -0.085 * w, hipRX: 0.2 * w, spRX: 0.08 * w, hdRX: -0.24 * w, hipZ: -0.05 * w, hipRY: o, spRY: -o * 0.3, chRY: -o * 0.35, hdRY: -o * 0.35, kneeL: 0.16 * w, kneeR: 0.16 * w }); for (const [s, g] of [['L', 1], ['R', -1]] as const) set(p, { [`armF${s}`]: 0.3 + 0.2 * g * side + 0.08 * Math.sin(t + g), [`armA${s}`]: 0.44 + 0.06 * Math.sin(t * 0.7 - g), [`armT${s}`]: 0.4, [`armE${s}`]: 1.0, [`armW${s}`]: 0.8, [`armH${s}`]: -0.3, [`grip${s}`]: 0.08 } as never, 0.85 * w); face(p, 'focus', w);
}
/** Kick building up while the button is held: the body coils round the kicking side. */
export function coil(m: Motion, w: number, foot: number, big: boolean) {
  const s = foot ? -1 : 1, q = foot ? 'R' : 'L', o = foot ? 'L' : 'R', k = big ? 1 : 0.6; if (w <= 0) return; w *= k;
  add(m.p, { hipRY: 0.26 * s * w, spRY: 0.2 * s * w, chRY: 0.36 * s * w, hdRY: -0.7 * s * w, hipY: -0.045 * w, spRX: 0.09 * w, hipRZ: -0.05 * s * w } as never); set(m.p, { [`armF${o}`]: 0.75, [`armA${o}`]: 1.0, [`armE${o}`]: 0.5, [`grip${o}`]: 0.08, [`armF${q}`]: -0.75, [`armA${q}`]: 0.6, [`armE${q}`]: 0.75, [`grip${q}`]: 0.7 } as never, 0.8 * w); face(m.p, 'effort', w * 0.6);
}
/** Dave between shots: knees soft, big gloves out, weight never still. alarm 0..1: it is coming. */
export function keeperReady(m: Motion, alarm = 0, since = 0) {
  const { p } = m, t = m.time * 5.2 + m.seed * 5, near = ss(14, 6, m.bd), alert = Math.max(near, alarm), pat = Math.max(0, Math.sin(t)) * 0.022 * near * (1 - alarm) * (m.speed < 1 ? 1 : 0); carry(m);
  // The set step: a small hop as the ball is struck, landing wide with the weight on the toes.
  const set0 = alarm * hump(0, 4, 9, since) * 0.05, sit = alarm * ss(4, 9, since);
  add(p, { hipY: -0.07 - 0.085 * alert - 0.05 * sit + pat, rootY: set0, hipRX: 0.14 + 0.16 * alert, spRX: 0.08 + 0.06 * alert, hdRX: -0.24 - 0.12 * alert, hipX: 0.03 * Math.sin(t * 0.5) * near * (1 - alarm) });
  for (const [s, g] of [['L', 1], ['R', -1]] as const) set(p, { [`armF${s}`]: lerp(0.3, 0.55, alert), [`armA${s}`]: lerp(0.3, 0.42, alert) + 0.06 * Math.sin(t * 0.5 + g), [`armT${s}`]: 0.6, [`armE${s}`]: lerp(0.85, 1.12, alert), [`armW${s}`]: 1.25, [`armH${s}`]: -0.4, [`grip${s}`]: 0.02 } as never);
  m.gait.width = lerp(0.17, 0.28, alert); m.gait.stagger = 0; p[PK.kneeL] = p[PK.kneeR] = 0.2 + 0.2 * alert; face(p, 'haughty', 0.8);
}
/** Butler at rest: heels together, one hand behind the back, chin up. */
export function butler(m: Motion) {
  const { p } = m, t = m.time, look = Math.sin(t * 0.31 + 1); carry(m); set(p, { hipY: -0.002 + 0.002 * Math.sin(t * 1.6), hipRX: 0, spRX: -0.06, chRX: -0.1 - 0.012 * Math.sin(t * 1.6), hdRX: -0.09, hdRZ: 0.03 * look, hipX: 0.012 * look, hipRZ: -0.02 * look, spRZ: 0, armFL: -0.42, armAL: 0.16, armTL: -0.9, armEL: 1.2, gripL: 0.4, armFR: 0.03, armAR: 0.12, armER: 0.22, gripR: 0.25 }); hand(p, 'L', -0.02, 1.02, -m.trunk[1] - 0.075);
  m.gait.width = 0.105; m.gait.stagger = 0; p[PK.kneeL] = p[PK.kneeR] = 0.08; m.gait.yawL = m.gait.yawR = 0.4; face(p, 'haughty');
}
export { TAU }; export type { FootPose };
