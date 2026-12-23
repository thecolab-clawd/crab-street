// Footwork for the skill moves. Each foot has a timetable: pinned, touching the ball with a named surface, stepping to a spot, or in the air.
// Written for a move to the right: feet are A (right) and B (left), "a" is ahead and "r" is to the right, both in the frame the move started in.
import { SKILLS } from '../../shared/content/skills.ts';
import type { PlayerState } from '../../shared/types.ts';
import { PK, add, clamp, hump, keys, lerp, ss, wrapPi, type Clip } from './pose.ts';
import { carry, clip, face, stretch, touchAt, type Face, type Motion } from './motion.ts';
import type { Memo } from './strikes.ts';
import type { Surface } from './contact.ts';

type N = number | ((t: number) => number);
/** hold: stand on it. gait: run on. on: that surface is against the ball for as long as this lasts; over = lift on the way there. air: path round the ball (or from the body with free). step: fly to a spot and stay. */
type Seg = { to: number } & ({ hold: 1 } | { gait: 1 } | { on: Surface; pitch?: N; yaw?: N; roll?: N; ease?: number; over?: number } | { step: [number, number]; lift?: number } | { air: [N, N, N]; free?: 1; pitch?: N; yaw?: N; roll?: N; ease?: number });
interface Show { A: Seg[]; B: Seg[]; body?: Clip; mood?: Face; gaze?: N }
const v = (n: N | undefined, t: number, d = 0) => (n === undefined ? d : typeof n === 'number' ? n : n(t)), k = (...a: number[]) => (t: number) => keys(t, a);
const RUN: Seg = { to: 1.1, gait: 1 };
/** Arms out for balance with the elbows soft, one ahead and one behind. Straight out at the shoulder is a scarecrow. */
const wide: Clip = { armFL: [0, 0.1, 0.35, 0.3, 0.75, -0.1, 1, 0.1], armFR: [0, 0.1, 0.35, -0.2, 0.75, 0.3, 1, 0.1], armAL: [0, 0.4, 0.35, 0.82, 0.75, 0.6, 1, 0.3], armAR: [0, 0.4, 0.35, 0.62, 0.75, 0.85, 1, 0.3], armEL: [0, 0.9, 0.4, 0.75, 1, 1.0], armER: [0, 0.9, 0.4, 0.75, 1, 1.0], armHL: [0, 0, 0.4, -0.3, 1, 0], armHR: [0, 0, 0.4, -0.3, 1, 0], gripL: [0, 0.2, 0.4, 0.05, 1, 0.2], gripR: [0, 0.2, 0.4, 0.05, 1, 0.2] };

const S: Record<string, Show> = {
  stepover: { // the foot goes right round the front of the ball, the shoulder sells it, the other foot takes it away
    A: [{ to: 0.5, air: [k(0, -0.12, 0.1, -0.02, 0.22, 0.27, 0.36, 0.3, 0.5, 0.02), k(0, 0.02, 0.1, -0.16, 0.22, -0.14, 0.36, 0.2, 0.5, 0.42), k(0, 0.0, 0.1, 0.2, 0.24, 0.22, 0.38, 0.13, 0.5, -0.13)], yaw: k(0, 0, 0.2, -0.3, 0.42, 0.5), pitch: k(0, 0.5, 0.25, 0.3, 0.5, 0), ease: 0.05 }, { to: 0.88, hold: 1 }, RUN], B: [{ to: 0.6, hold: 1 }, { to: 0.92, on: 'inside', yaw: 0.6, ease: 0.07 }, RUN],
    body: { hipY: [0, -0.07, 0.28, -0.07, 0.5, -0.2, 0.62, -0.2, 0.85, -0.08, 1, -0.05], hipX: [0, 0, 0.2, 0.05, 0.5, -0.17, 0.62, -0.15, 0.85, 0.08, 1, 0], hipRZ: [0, 0, 0.5, 0.3, 0.62, 0.26, 0.85, -0.16, 1, 0], chRZ: [0, 0, 0.5, 0.22, 0.85, -0.08, 1, 0], chRY: [0, 0, 0.22, 0.4, 0.5, -0.5, 0.62, -0.45, 0.85, 0.2, 1, 0], hdRY: [0, 0, 0.5, -0.35, 0.62, -0.3, 0.8, 0.3, 1, 0], ...wide }, mood: 'cheeky' },
  roll: { // sole on top, the ball dragged across under the body, the other leg hops out of its way
    B: [{ to: 0.76, on: 'sole', pitch: k(0, -0.15, 0.4, 0.12, 0.76, 0.3), yaw: -0.15, ease: 0.05 }, RUN], A: [{ to: 0.16, hold: 1 }, { to: 0.56, step: [0.05, 0.52], lift: 0.12 }, { to: 0.8, hold: 1 }, RUN],
    body: { hipY: [0, -0.09, 0.3, -0.06, 0.6, -0.15, 1, -0.05], hipRZ: [0, 0, 0.25, -0.12, 0.6, 0.2, 1, 0], chRY: [0, 0, 0.35, 0.42, 0.7, -0.1, 1, 0], hipRX: [0, 0.05, 0.4, -0.04, 1, 0.05], hdRX: [0, 0.05, 0.4, 0.2, 1, 0], ...wide } },
  dragback: { // studs on, haul it back through, spin after it
    A: [{ to: 0.52, on: 'sole', pitch: k(0, -0.32, 0.3, 0.1, 0.52, 0.62), yaw: 0.0, ease: 0.05 }, RUN], B: [{ to: 0.6, hold: 1 }, RUN],
    body: { hipY: [0, -0.06, 0.25, -0.17, 0.6, -0.16, 1, -0.05], hipRX: [0, 0, 0.22, -0.18, 0.6, 0.18, 1, 0.05], hipZ: [0, 0, 0.25, -0.08, 0.7, 0, 1, 0], spRX: [0, 0.1, 0.35, 0.36, 0.7, 0.2, 1, 0.05], hdRX: [0, 0.1, 0.4, 0.2, 1, 0], chRY: [0, 0, 0.3, 0.2, 0.62, -0.55, 1, 0], hdRY: [0, 0, 0.35, 0, 0.6, -0.7, 1, 0], ...wide } },
  panna: { // eyes one way, toe the other, gone round the far side
    A: [{ to: 0.13, air: [k(0, -0.3, 0.13, -0.36), 0.04, k(0, 0.02, 0.13, 0.05)], pitch: k(0, 0.4, 0.13, 0.75), ease: 0.03 }, { to: 0.29, on: 'toe', pitch: k(0.13, 0.35, 0.25, -0.05), ease: 0.025 }, { to: 0.45, free: 1, air: [k(0.29, 0.62, 0.36, 0.72, 0.45, 0.5), 0.12, k(0.29, 0.08, 0.36, 0.15, 0.45, 0.06)], pitch: k(0.29, -0.1, 0.36, -0.25, 0.45, 0), ease: 0.04 }, RUN], B: [{ to: 0.4, hold: 1 }, RUN],
    body: { hipY: [0, -0.12, 0.28, -0.15, 0.6, -0.08, 1, -0.05], hipX: [0, 0.08, 0.25, 0.06, 0.6, -0.14, 1, 0], hipRZ: [0, -0.16, 0.25, -0.1, 0.55, 0.26, 1, 0], chRZ: [0, -0.12, 0.25, -0.06, 0.55, 0.15, 1, 0], spRX: [0, 0.14, 0.28, 0.02, 1, 0.08], chRY: [0, 0.35, 0.28, 0.2, 0.55, -0.35, 1, 0], hdRY: [0, 0.6, 0.28, 0.5, 0.5, -0.2, 1, 0], ...wide }, mood: 'cheeky', gaze: k(0, 0.1, 0.4, 0.3, 0.7, 0.9) },
  elastico: { // outside, then the same foot snaps round and brings it back inside without ever letting go
    B: [{ to: 0.4, on: 'outside', yaw: k(0, -0.1, 0.4, -0.45), roll: k(0, 0, 0.36, 0.3), pitch: k(0, 0.15, 0.4, 0.3), ease: 0.05 }, { to: 0.88, on: 'inside', yaw: k(0.4, 0.3, 0.55, 0.9, 0.88, 0.55), pitch: 0.12, ease: 0.055, over: 0.11 }, RUN], A: [{ to: 0.42, hold: 1 }, { to: 0.72, step: [0.06, 0.42], lift: 0.09 }, { to: 0.88, hold: 1 }, RUN],
    body: { hipY: [0, -0.08, 0.34, -0.2, 0.46, -0.2, 0.75, -0.13, 1, -0.05], hipX: [0, 0, 0.34, 0.2, 0.46, 0.17, 0.72, -0.18, 1, 0], hipRZ: [0, 0, 0.34, -0.3, 0.46, -0.26, 0.72, 0.3, 1, 0], chRZ: [0, 0, 0.34, -0.16, 0.7, 0.16, 1, 0], chRY: [0, 0, 0.34, 0.42, 0.7, -0.5, 1, 0], hdRY: [0, 0, 0.32, 0.35, 0.7, -0.35, 1, 0], ...wide }, mood: 'cheeky' },
  rainbow: { // rolled up the back of the standing leg by one foot, heeled over the head by the other
    A: [{ to: 0.1, on: 'sole', pitch: k(0, -0.1, 0.1, 0.4), ease: 0.04 }, { to: 0.25, on: 'laces', pitch: k(0.1, 0.45, 0.25, 0.15), yaw: 0.1, ease: 0.04 }, { to: 0.42, step: [0.1, 0.14], lift: 0.04 }, { to: 0.62, hold: 1 }, RUN],
    B: [{ to: 0.12, step: [0.22, -0.1], lift: 0.05 }, { to: 0.33, on: 'heel', pitch: k(0.12, 0.3, 0.22, 0.75, 0.33, 1.75), ease: 0.045 }, { to: 0.5, free: 1, air: [k(0.33, -0.46, 0.4, -0.5, 0.5, -0.36), -0.12, k(0.33, 0.62, 0.4, 0.66, 0.5, 0.34)], pitch: k(0.33, 1.85, 0.5, 1.2), ease: 0.04 }, RUN],
    body: { hipY: [0, -0.06, 0.16, -0.19, 0.24, -0.16, 0.34, 0.0, 0.6, -0.03, 1, -0.05], hipRX: [0, 0.1, 0.16, 0.24, 0.32, 0.62, 0.42, 0.5, 0.6, -0.04, 0.85, 0.02, 1, 0.08], spRX: [0, 0.1, 0.2, 0.3, 0.34, 0.22, 0.55, -0.22, 0.8, -0.16, 1, 0.05], hdRX: [0, 0.1, 0.2, 0.2, 0.34, -0.2, 0.55, -0.62, 0.8, -0.5, 1, 0], hdRY: [0, 0, 0.18, 0.4, 0.3, 0.3, 0.45, 0, 1, 0], rootY: [0, 0, 0.32, 0, 0.42, 0.08, 0.52, 0, 1, 0], armFL: [0, 0.1, 0.2, 0.3, 0.33, 1.0, 0.45, -0.7, 0.7, -0.2, 1, 0], armFR: [0, 0.1, 0.2, 0.3, 0.33, 1.0, 0.45, -0.7, 0.7, -0.2, 1, 0], armAL: [0, 0.6, 0.3, 0.9, 0.6, 0.8, 1, 0.4], armAR: [0, 0.6, 0.3, 0.9, 0.6, 0.8, 1, 0.4], armEL: [0, 0.8, 0.33, 0.7, 0.5, 0.4, 1, 0.8], armER: [0, 0.8, 0.33, 0.7, 0.5, 0.4, 1, 0.8] }, mood: 'cheeky' },
  roulette: { // stamp, back to the defender, swap soles in the air, roll out the other side
    A: [{ to: 0.36, on: 'sole', pitch: k(0, -0.2, 0.2, 0.1, 0.36, 0.35), ease: 0.05 }, { to: 0.54, step: [0.06, 0.16], lift: 0.16 }, { to: 0.86, hold: 1 }, RUN], B: [{ to: 0.32, hold: 1 }, { to: 0.8, on: 'sole', pitch: k(0.32, 0.1, 0.8, 0.45), ease: 0.09, over: 0.1 }, RUN],
    body: { hipY: [0, -0.06, 0.18, -0.16, 0.36, -0.05, 0.56, -0.17, 0.8, -0.13, 1, -0.05], hipRX: [0, 0.05, 0.4, -0.08, 0.8, 0.1, 1, 0.08], chRY: [0, 0, 0.12, 0.35, 0.3, -0.55, 0.6, -0.45, 0.9, 0.1, 1, 0], hdRY: [0, 0, 0.18, 0.7, 0.38, 0.8, 0.48, -0.8, 0.75, -0.6, 1, 0], hipRZ: [0, 0, 0.4, 0.22, 0.8, 0.1, 1, 0], rootY: [0, 0, 0.3, 0, 0.42, 0.06, 0.52, 0, 1, 0], ...wide, armFL: [0, 0, 0.3, 0.9, 0.6, 0.2, 1, 0], armFR: [0, 0, 0.3, -0.7, 0.6, 0.5, 1, 0] }, mood: 'focus', gaze: k(0, 0.9, 0.12, 0.2, 0.7, 0.2, 1, 0.9) },
  croqueta: { // inside to inside, in one skip
    B: [{ to: 0.42, on: 'inside', yaw: k(0, 0.95, 0.42, 0.75), ease: 0.045 }, { to: 0.74, step: [-0.02, 0.12], lift: 0.07 }, RUN], A: [{ to: 0.18, hold: 1 }, { to: 0.56, air: [k(0.18, -0.06, 0.56, -0.04), k(0.18, 0.42, 0.56, 0.22), k(0.18, -0.1, 0.36, 0.06, 0.56, -0.08)], yaw: 0.7, ease: 0.06 }, { to: 0.96, on: 'inside', yaw: k(0.56, 0.95, 0.96, 0.5), ease: 0.04 }, RUN],
    body: { hipY: [0, -0.11, 0.42, -0.07, 0.62, -0.17, 1, -0.05], hipX: [0, 0.08, 0.36, 0.02, 0.66, -0.1, 1, 0], hipRZ: [0, -0.18, 0.4, 0.08, 0.66, 0.26, 1, 0], chRZ: [0, 0.1, 0.5, -0.12, 1, 0], chRY: [0, -0.2, 0.5, 0.25, 1, 0], ...wide }, mood: 'focus' },
  sombrero: { // toe under it, scoop, look up, chase
    A: [{ to: 0.15, on: 'toe', pitch: k(0, -0.05, 0.15, -0.5), ease: 0.035 }, { to: 0.4, free: 1, air: [k(0.15, 0.6, 0.23, 0.72, 0.4, 0.5), 0.09, k(0.15, 0.3, 0.23, 0.72, 0.32, 0.6, 0.4, 0.2)], pitch: k(0.15, -0.45, 0.24, -0.5, 0.4, 0.1), ease: 0.04 }, RUN], B: [{ to: 0.4, hold: 1 }, RUN],
    body: { hipY: [0, -0.14, 0.12, -0.13, 0.26, 0.0, 0.5, -0.04, 1, -0.05], hipRX: [0, 0.16, 0.12, 0.08, 0.26, -0.3, 0.5, -0.05, 1, 0.08], spRX: [0, 0.2, 0.12, 0.14, 0.26, -0.12, 0.6, -0.1, 1, 0.05], hdRX: [0, 0.1, 0.14, 0.1, 0.3, -0.4, 0.6, -0.62, 1, -0.1], armFL: [0, 0.4, 0.12, 0.2, 0.26, -0.7, 0.6, -0.1, 1, 0], armFR: [0, 0.4, 0.12, 0.2, 0.26, -0.7, 0.6, -0.1, 1, 0], ...wide }, mood: 'cheeky' },
  hocus: { // out with the sole, wrapped behind the standing leg, flicked away the other side
    A: [{ to: 0.26, on: 'sole', pitch: 0.12, ease: 0.05 }, { to: 0.7, on: 'inside', pitch: k(0.26, 0.2, 0.7, 0.5), yaw: k(0.26, 0.5, 0.45, 0.85, 0.7, 0.35), ease: 0.06, over: 0.05 }, RUN], B: [{ to: 0.24, hold: 1 }, { to: 0.4, step: [0.16, -0.06], lift: 0.07 }, { to: 0.72, hold: 1 }, { to: 0.92, on: 'outside', yaw: -0.3, pitch: 0.2, ease: 0.07 }, RUN],
    body: { hipY: [0, -0.09, 0.3, -0.1, 0.52, -0.23, 0.75, -0.14, 1, -0.05], hipRY: [0, 0, 0.28, -0.35, 0.55, 0.5, 0.8, 0.2, 1, 0], chRY: [0, 0, 0.28, 0.4, 0.55, -0.6, 0.85, 0.1, 1, 0], hipRZ: [0, 0, 0.28, 0.12, 0.6, -0.26, 1, 0], spRX: [0, 0.05, 0.5, 0.25, 1, 0.05], hdRX: [0, 0.1, 0.5, 0.25, 1, 0], hdRY: [0, 0, 0.3, -0.3, 0.6, 0.4, 1, 0], ...wide }, mood: 'cheeky' },
  atw: { // flick, circle it, catch it on the laces, one more for the balcony
    A: [{ to: 0.12, on: 'laces', pitch: k(0, 0.1, 0.12, -0.1), ease: 0.05 }, { to: 0.62, air: [(t: number) => -0.29 * Math.cos(ss(0.1, 0.6, t) * 6.28), (t: number) => 0.31 * Math.sin(ss(0.1, 0.6, t) * 6.28), k(0.12, -0.2, 0.22, -0.02, 0.36, 0.2, 0.48, 0.1, 0.62, -0.24)], pitch: k(0.12, 0.1, 0.35, 0.6, 0.62, 0.15), yaw: k(0.12, 0.1, 0.25, 0.6, 0.45, -0.1, 0.62, 0.1), ease: 0.04 }, { to: 0.8, on: 'laces', pitch: 0.12, ease: 0.06 }, { to: 0.93, air: [-0.06, 0, k(0.8, -0.2, 0.88, -0.4, 0.93, -0.28)], pitch: 0.1, ease: 0.04 }, { to: 1.1, on: 'laces', pitch: 0.1, ease: 0.05 }],
    B: [{ to: 1.1, hold: 1 }], body: { hipY: [0, -0.07, 0.12, -0.02, 0.36, 0.0, 0.65, -0.05, 0.78, -0.08, 1, -0.05], hipX: [0, 0, 0.1, 0.1, 0.9, 0.1, 1, 0.03], hipRZ: [0, 0, 0.3, -0.32, 0.5, -0.24, 0.75, -0.1, 1, 0], spRZ: [0, 0, 0.3, 0.22, 0.6, 0.12, 1, 0], hipRX: [0, 0, 0.35, -0.26, 0.7, -0.08, 1, 0], spRX: [0, 0.1, 0.35, 0.3, 1, 0.12], hdRX: [0, 0.1, 0.4, 0.05, 1, 0.12], armAL: [0, 0.5, 0.3, 1.05, 0.6, 0.85, 1, 0.55], armAR: [0, 0.5, 0.3, 0.8, 0.6, 1.0, 1, 0.55], armEL: [0, 0.7, 0.4, 0.65, 1, 0.8], armER: [0, 0.7, 0.4, 0.7, 1, 0.8], armHL: [0, 0, 0.4, -0.6, 1, -0.3], armHR: [0, 0, 0.4, -0.6, 1, -0.3], gripL: [0, 0.05, 1, 0.05], gripR: [0, 0.05, 1, 0.05] }, mood: 'cheeky', gaze: k(0, 0.95, 1, 0.95) },
  heelflick: { // stride past the ball, chop it back behind the standing leg
    A: [{ to: 0.18, air: [k(0, 0, 0.18, 0.28), 0.03, k(0, 0.16, 0.18, 0.06)], pitch: 0.2, ease: 0.035 }, { to: 0.46, on: 'heel', pitch: k(0.18, 0.05, 0.46, 0.75), yaw: 0.35, ease: 0.035 }, { to: 0.64, free: 1, air: [k(0.46, -0.2, 0.64, -0.05), 0.02, k(0.46, 0.26, 0.64, 0.05)], pitch: k(0.46, 1.0, 0.64, 0.4), ease: 0.05 }, RUN], B: [{ to: 0.62, hold: 1 }, RUN],
    body: { hipY: [0, -0.05, 0.2, -0.04, 0.42, -0.2, 0.7, -0.12, 1, -0.05], hipRX: [0, 0.1, 0.35, -0.22, 0.7, 0.05, 1, 0.05], spRX: [0, 0.05, 0.4, 0.3, 1, 0.05], hipRZ: [0, 0, 0.4, 0.15, 0.7, 0.2, 1, 0], chRY: [0, 0, 0.32, 0.45, 0.72, -0.6, 1, 0], hdRY: [0, 0, 0.4, -0.5, 0.8, -0.2, 1, 0], ...wide } },
  fakeshot: { // everything a shot has, except the shot
    A: [{ to: 0.42, free: 1, air: [k(0, -0.1, 0.24, -0.62, 0.42, -0.5), 0.17, k(0, 0.1, 0.24, 0.6, 0.42, 0.52)], pitch: k(0, 0.8, 0.24, 1.9, 0.42, 1.7), ease: 0.05 }, { to: 0.62, on: 'sole', pitch: k(0.42, 0.3, 0.62, -0.1), ease: 0.05 }, { to: 0.92, on: 'inside', yaw: 0.6, pitch: 0.1, ease: 0.05 }, RUN], B: [{ to: 0.66, hold: 1 }, RUN],
    body: { hipY: [0, -0.06, 0.36, -0.1, 0.62, -0.21, 1, -0.05], hipRY: [0, 0, 0.32, -0.7, 0.44, -0.6, 0.62, 0.12, 1, 0], chRY: [0, 0, 0.32, 0.62, 0.44, 0.55, 0.64, -0.25, 1, 0], spRX: [0, 0, 0.32, -0.26, 0.62, 0.24, 1, 0.05], hipRZ: [0, 0, 0.36, -0.2, 0.7, 0.1, 1, 0], armAL: [0, 0.4, 0.32, 1.2, 0.44, 1.15, 0.7, 0.6, 1, 0.3], armFL: [0, 0, 0.32, -0.3, 0.6, 0.6, 1, 0], armAR: [0, 0.4, 0.35, 0.5, 0.62, 0.9, 1, 0.4], armFR: [0, 0, 0.32, 0.4, 0.62, -0.3, 1, 0], armEL: [0, 0.5, 0.32, 0.2, 1, 0.8], hdRY: [0, 0, 0.35, 0.3, 0.7, 0, 1, 0] }, mood: 'effort' },
};
const LIST = SKILLS.map(d => ({ show: S[d.id] ?? S[d.id.replace(/[LR]$/, '')] ?? S.stepover, side: d.mirror ? (d.id.endsWith('L') ? -1 : 1) : 0 }));

export function skill(m: Motion, s: PlayerState, M: Memo) {
  const e = LIST[s.skill]; carry(m); if (!e) return;
  const t = clamp(s.actT / Math.max(1, s.actDur)), sd = e.side || (s.foot ? 1 : -1), rel = wrapPi(s.actA - m.face), c = Math.cos(rel), q = Math.sin(rel);
  // Move frame (ahead, right) -> own frame (x left, z ahead): the body may have turned since the move began.
  const X = (a: number, r: number) => -(a * q + r * sd * c), Z = (a: number, r: number) => a * c - r * sd * q; M.side = sd;
  if (e.show.body) clip(m.p, e.show.body, t, sd > 0 ? 1 : 0, ss(-0.05, 0.1, t) * (1 - ss(0.86, 1, t) * 0.5)); add(m.p, { spRX: 0.05, hipRX: 0.03 }); face(m.p, e.show.mood ?? 'focus', 0.8); m.p[PK.look] = v(e.show.gaze, t, lerp(0.95, 0.5, ss(0.55, 1, t)));
  const reach = m.bd < 1.15 ? 1 : 0;
  for (const [n, segs] of [[sd > 0 ? 1 : 0, e.show.A], [sd > 0 ? 0 : 1, e.show.B]] as const) {
    let i = 0, t0 = 0; while (i < segs.length - 1 && t >= segs[i].to) t0 = segs[i++].to; const g = segs[i], key = 'sk' + s.skill + ':' + i, turned = -rel * (n ? 1 : -1), dur = Math.max(1, s.actDur);
    if ('gait' in g) continue;
    if ('hold' in g) { m.feet.hold(n, 0.12 * hump(0, 0.5, 1, t)); continue; }
    if ('step' in g) { const u = clamp((t - t0) / Math.max(0.01, g.to - t0)), [a, r] = g.step, y = (g.lift ?? 0.06) * hump(0, 0.45, 1, u); if (u < 0.92) m.feet.put(n, key, { x: X(a, r), y, z: Z(a, r), pitch: 0.4 * hump(0, 0.3, 0.8, u), yaw: 0.12 }, ((g.to - t0) * dur) / 60 * 0.85, ss(0.6, 1, u)); else m.feet.hold(n); continue; }
    if ('on' in g) {
      if (!reach || m.by > 1.35) continue; // it got away: chase it instead
      const f = touchAt(m, n, g.on, [m.bx, m.by, m.bz], v(g.pitch, t), clamp(v(g.yaw, t) + turned * 0.5, -0.9, 1.3), v(g.roll, t)), u = clamp((t - t0) / Math.max(0.01, g.to - t0)); f.y = Math.max(f.pitch < 0 ? -9 : 0, f.y) + (g.over ?? 0) * hump(0, 0.2, 0.55, u);
      stretch(m, n, f, ss(0, 0.12, t - t0 + (t0 ? 0.06 : 0))); m.feet.put(n, key, f, g.ease ?? 0.05); continue;
    }
    const a = v(g.air[0], t), r = v(g.air[1], t); let x = X(a, r), z = Z(a, r), h = v(g.air[2], t); if (!g.free) { if (!reach) continue; x += m.bx; z += m.bz; h += m.by - m.shoe.sole; }
    const d = Math.hypot(x, z), lim = h > 0.5 ? 0.66 : 0.8; if (d > lim) { x *= lim / d; z *= lim / d; } m.feet.put(n, key, { x, y: Math.max(0, h), z, pitch: v(g.pitch, t), yaw: clamp(v(g.yaw, t) + turned * 0.5, -0.9, 1.3), roll: v(g.roll, t) }, g.ease ?? 0.06);
  }
}
