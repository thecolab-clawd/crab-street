// What every piece of animation is given, plus the base layer: standing, running, dribbling, jockeying, keeping goal.
import type { Vector3 } from 'three';
import { Feet, type Gait } from './feet.ts';
import { PK, TAU, add, clamp, lerp, playClip, mirrorClip, set, ss, type Clip, type Pose } from './pose.ts';

export interface Motion {
  p: Pose; feet: Feet; dt: number; time: number; seed: number;
  /** Own-frame velocity, smoothed acceleration (m/s, +x left, +z ahead) and turn rate. */
  vx: number; vz: number; ax: number; az: number; turn: number; speed: number;
  /** Ball in the character's own frame, character units. */
  bx: number; by: number; bz: number; bd: number; has: boolean; airborne: number;
  gait: Gait; look: Vector3 | null; ready: number; stamina: number; dave: boolean; crab: boolean;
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

/** Pelvis, spine and arms for whatever the feet are doing. */
export function carry(m: Motion) {
  const { p, feet } = m, sp = m.speed, amp = ss(0.2, 1.6, sp), run = feet.run, sprint = ss(5.6, 7.3, sp) * run, fwd = sp > 0.1 ? m.vz / sp : 1, odd = 1 - ss(0.2, 0.75, fwd), on = feet.moving ? amp : 0;
  const b = feet.beat, cl = Math.cos(b), sl = Math.cos(b - Math.PI * feet.stance), bob = -Math.cos(2 * (b - Math.PI * feet.stance)), t = m.time + m.seed * 7, br = Math.sin(t * 1.7), sway = Math.sin(t * 0.63 + m.seed);
  const still = 1 - on, rd = m.ready, crouch = lerp(0.014 + 0.06 * rd, lerp(0.05, 0.045, run) + 0.05 * odd + (m.has ? 0.025 : 0), on);
  set(p, {
    hipY: -crouch + on * (bob * lerp(0.012, 0.031, run)) + still * br * 0.0025, hipX: on * sl * 0.02 + still * sway * 0.022, hipZ: still * (0.012 + 0.02 * rd),
    hipRX: 0.03 + on * (0.05 + 0.07 * sprint) * fwd + still * 0.1 * rd, hipRY: -0.19 * cl * on * lerp(0.5, 1, run) * fwd, hipRZ: on * sl * 0.055 - still * sway * 0.035,
    spRX: 0.02 + on * (0.05 + 0.08 * sprint) * fwd + still * (0.1 * rd + br * 0.006), spRY: 0.17 * cl * on * fwd, spRZ: -on * sl * 0.05 + still * sway * 0.03,
    chRX: -0.02 + on * (0.03 + 0.08 * sprint) * fwd + still * (0.06 * rd + br * 0.012), chRY: 0.3 * cl * on * lerp(0.6, 1, run) * fwd, chRZ: -on * sl * 0.02,
    hdRX: -on * (0.07 + 0.14 * sprint) - still * 0.12 * rd, hdRY: -0.24 * cl * on * lerp(0.6, 1, run) * fwd, hdRZ: on * sl * 0.02,
  });
  // Arms: opposite the legs, elbows tucked when running, spread for balance when shuffling or on the ball.
  const swing = on * lerp(0.36, lerp(0.72, 1.0, sprint), run) * (0.35 + 0.65 * Math.abs(fwd)) * (m.has ? 0.75 : 1), spread = Math.max(odd * on, m.has ? 0.55 : 0, rd * still * 0.55);
  for (const s of [0, 1]) {
    const L = s === 0, c = L ? -cl : cl, o = L ? PK.armFL : PK.armFR, e = lerp(lerp(0.3, 0.7, rd), lerp(0.55, lerp(1.35, 1.6, sprint), run), on);
    p[o] = lerp(0.02 + 0.22 * rd, 0.06, on) + c * swing + still * br * 0.012; p[o + 1] = 0.2 + 0.36 * spread - 0.03 * run; p[o + 2] = lerp(0.12, -0.22, run * on) + 0.25 * spread; p[o + 3] = e + c * on * 0.32 * run + 0.25 * spread * odd;
    p[o + 4] = 0.15 * run; p[o + 5] = -0.08 - 0.1 * spread; p[o + 6] = still * br * 0.012 + run * on * 0.05; p[o + 7] = lerp(0.24, 0.62, run * on); p[o + 8] = m.has ? 0.25 : 0;
  }
  // Weight: lean into what the legs are pushing against.
  const la = clamp(m.ax * 0.017, -0.36, 0.36), fa = clamp(m.az * 0.009, -0.3, 0.26);
  add(p, { hipX: la * 0.34, hipRZ: -la * 0.55, spRZ: -la * 0.22, chRZ: -la * 0.08, hdRZ: la * 0.5, hipY: -Math.abs(la) * 0.1 - Math.max(0, -fa) * 0.28, hipZ: fa * 0.16 - Math.max(0, -fa) * 0.1, hipRX: fa * 0.5, spRX: fa * 0.35, hdRX: -fa * 0.4, armAL: Math.max(0, la) * 0.5 + Math.max(0, -fa), armAR: Math.max(0, -la) * 0.5 + Math.max(0, -fa) });
  add(p, { chRY: clamp(m.turn * 0.03, -0.22, 0.22), hdRY: clamp(m.turn * 0.05, -0.35, 0.35) });
  m.gait.width = lerp(0.135, 0.2, rd); m.gait.stagger = lerp(0.02, 0.05, rd) * (m.seed > 0.5 ? 1 : -1);
  p[PK.look] = 0.85; face(p, 'neutral'); if (rd > 0.3) face(p, 'focus', rd * 0.7); face(p, 'effort', on * (0.25 * run + 0.55 * sprint) * lerp(1.25, 0.8, m.stamina)); if (m.stamina < 0.25) { p[PK.jaw] += 0.2 + 0.12 * Math.sin(t * 9); p[PK.browAng] -= 0.6; }
}
/** Shot building up while the button is held: the body coils round the kicking side. */
export function coil(m: Motion, w: number, foot: number, lofted: boolean) {
  const s = foot ? -1 : 1, q = foot ? 'R' : 'L', o = foot ? 'L' : 'R'; void lofted; if (w <= 0) return;
  add(m.p, { hipRY: 0.2 * s * w, spRY: 0.18 * s * w, chRY: 0.34 * s * w, hdRY: -0.55 * s * w, hipY: -0.035 * w, spRX: 0.1 * w, [`armF${o}`]: 0.35 * w, [`armA${o}`]: 0.75 * w, [`armA${q}`]: 0.35 * w, [`armF${q}`]: -0.45 * w } as never); face(m.p, 'effort', w * 0.6);
}
/** Dave between shots: knees soft, big gloves out, weight never still. */
export function keeperReady(m: Motion) {
  const { p } = m, t = m.time * 5.2 + m.seed * 5, alert = ss(13, 6, m.bd), hop = Math.abs(Math.sin(t)) * 0.02 * alert; carry(m);
  add(p, { hipY: -0.075 - 0.07 * alert + hop, hipRX: 0.12 + 0.12 * alert, spRX: 0.08, hdRX: -0.2 });
  for (const s of ['L', 'R']) set(p, { [`armF${s}`]: 0.42 + 0.1 * alert, [`armA${s}`]: 0.5 + 0.12 * Math.sin(t * 0.5), [`armT${s}`]: 0.55, [`armE${s}`]: 1.05, [`armW${s}`]: 1.1, [`armH${s}`]: -0.35, [`grip${s}`]: 0.05 } as never);
  m.gait.width = 0.21; m.gait.stagger = 0; face(p, 'haughty', 0.8);
}
/** Butler at rest: heels together, one hand behind the back, chin up. */
export function butler(m: Motion) {
  const { p } = m, t = m.time; carry(m); set(p, { hipY: -0.004 + 0.002 * Math.sin(t * 1.6), hipRX: 0, spRX: -0.05, chRX: -0.08, hdRX: -0.07, hipX: 0, hipRZ: 0, spRZ: 0, armFL: -0.42, armAL: 0.1, armTL: -0.9, armEL: 1.2, gripL: 0.4, armFR: 0.03, armAR: 0.1, armER: 0.22, gripR: 0.25 }); m.gait.width = 0.075; m.gait.stagger = 0; face(p, 'haughty');
}
export { TAU };
