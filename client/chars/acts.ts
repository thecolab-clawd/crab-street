// One performance per Act. Times are sim ticks (60 a second), so contact frames land exactly on the sim's.
import { Act, BTN, type PlayerState } from '../../shared/types.ts';
import { PK, TAU, add, clamp, hump, keys, lerp, set, ss, wrapPi, type Clip } from './pose.ts';
import { butler, carry, clip, coil, face, keeperReady, type Motion } from './motion.ts';
import { skill } from './skillanim.ts';
import { celebrate, dejected, emote } from './plays.ts';

/** Memory that outlives a frame but not an act. */
export interface Memo { act: Act; skill: number; start: number; cx: number; cy: number; cz: number; struck: boolean; back: boolean; handed: boolean; side: number; pick: number }
export const newMemo = (): Memo => ({ act: Act.Run, skill: -1, start: 0, cx: 0, cy: 0.13, cz: 0.5, struck: false, back: false, handed: false, side: 1, pick: 0 });

/* ---- kicks: written for the right foot, x is to the left */
interface Kick { hit: number; back: [number, number, number]; thru: [number, number, number]; high: [number, number, number]; pitch: number[]; yaw: number; roll?: number; plant: [number, number]; done: number; body: Clip }
const SHOT: Kick = {
  hit: 5, back: [-0.05, 0.34, -0.55], thru: [0.03, 0.28, 0.5], high: [0.1, 0.72, 0.62], pitch: [0, 0.9, 2.2, 1.45, 5, 0.8, 8, 0.45, 13, -0.15, 22, 0.1], yaw: 0.12, plant: [0.2, -0.06], done: 14,
  body: {
    hipRY: [0, -0.25, 2.5, -0.5, 5, 0.05, 9, 0.45, 15, 0.38, 24, 0], spRY: [0, 0.05, 5, 0.05, 10, -0.2, 24, 0], chRY: [0, 0.25, 2.5, 0.45, 6, -0.1, 11, -0.45, 24, 0], hipRX: [0, 0.02, 3, 0.12, 6, -0.05, 11, -0.24, 24, 0.03], spRX: [0, -0.1, 3, -0.18, 6, 0.24, 11, 0.32, 24, 0.03], chRX: [0, -0.1, 3, -0.12, 7, 0.26, 12, 0.2, 24, 0], hipRZ: [0, -0.12, 5, -0.2, 11, -0.12, 24, 0],
    hipY: [0, -0.06, 4, -0.075, 9, -0.02, 13, 0.0, 24, -0.03], hipX: [0, 0.05, 5, 0.09, 12, 0.07, 24, 0], hdRX: [0, 0.18, 6, 0.12, 12, -0.25, 24, 0],
    armFL: [0, 0.1, 3, -0.35, 7, 0.6, 12, 1.0, 24, 0.1], armAL: [0, 1.0, 3, 1.35, 7, 0.95, 12, 0.45, 24, 0.25], armEL: [0, 0.35, 5, 0.3, 12, 0.9, 24, 0.5], armFR: [0, -0.1, 3, 0.35, 7, -0.6, 12, -0.95, 24, 0], armAR: [0, 0.5, 4, 0.55, 10, 0.75, 24, 0.25], armER: [0, 0.7, 5, 0.5, 12, 0.35, 24, 0.5], armTL: [0, 0.4, 24, 0.1], gripL: [0, 0.1, 12, 0.1, 24, 0.3], gripR: [0, 0.6, 12, 0.5, 24, 0.3],
  },
};
const soft = (c: Clip, k: number): Clip => Object.fromEntries(Object.entries(c).map(([n, v]) => [n, v!.map((q, i) => (i & 1 ? q * k : q))])) as Clip;
const retime = (c: Clip, k: number): Clip => Object.fromEntries(Object.entries(c).map(([n, v]) => [n, v!.map((q, i) => (i & 1 ? q : q * k))])) as Clip;
const PASS: Kick = { hit: 2, back: [-0.04, 0.12, -0.34], thru: [0.05, 0.1, 0.28], high: [0.09, 0.24, 0.42], pitch: [0, 0.35, 2, 0.02, 6, -0.12, 14, 0], yaw: 1.2, roll: 0, plant: [0.2, -0.04], done: 8, body: { ...retime(soft(SHOT.body, 0.42), 0.55), hipY: [0, -0.07, 4, -0.06, 14, -0.04], hipRX: [0, 0.08, 14, 0.05] } };
const LOB: Kick = { hit: 3, back: [-0.05, 0.22, -0.45], thru: [0.03, 0.4, 0.4], high: [0.06, 0.66, 0.5], pitch: [0, 0.8, 1.4, 0.7, 3, -0.25, 7, -0.55, 11, -0.3, 18, 0], yaw: 0.35, plant: [0.2, -0.1], done: 11, body: { ...retime(soft(SHOT.body, 0.75), 0.75), spRX: [0, 0, 3, -0.16, 8, -0.24, 18, 0.02], chRX: [0, 0, 3, -0.14, 8, -0.16, 18, 0], hipRX: [0, 0.05, 3, -0.12, 9, -0.22, 18, 0.03] } };

function kick(m: Motion, s: PlayerState, M: Memo, K: Kick, scale = 1, from = 0) {
  const t = s.actT, R = s.foot ? 1 : 0, L = 1 - R, sg = R ? 1 : -1, { feet, p } = m; carry(m);
  if (t < K.hit && !s.hit) { M.cx = m.bx; M.cy = m.by; M.cz = m.bz; } else if (!M.struck) { M.struck = true; if (from) { M.cx = m.bx; M.cy = m.by; M.cz = m.bz; } }
  // The ball may be anywhere round the feet; keep the strike within what a leg can do.
  const cx = clamp(M.cx, -0.5, 0.5), cz = clamp(M.cz, 0.12, 0.7), cy = Math.max(0.13, M.cy), rel = clamp(wrapPi(s.actA - s.face), -1, 1), dx = -Math.sin(rel), dz = Math.cos(rel), at = (o: readonly [number, number, number], y0: number): [number, number, number] => [cx + dz * o[0] * sg + dx * o[2], y0 + o[1] * scale, cz + dz * o[2] - dx * o[0] * sg];
  const C: [number, number, number] = [cx - dx * 0.17, Math.max(0.015, cy - 0.12), cz - dz * 0.17], B = at([K.back[0], K.back[1], K.back[2] * scale], Math.max(0, cy - 0.3)), T = at(K.thru, cy * 0.7), H = at(K.high, Math.min(0.3, cy * 0.5)), h = K.hit, D = K.done;
  const track = (i: number) => keys(t, [h * 0.42, B[i], h, C[i], h + (D - h) * 0.38, T[i], D, H[i], D + 6, H[i] * (i === 1 ? 0.35 : 0.8)]);
  clip(p, K.body, t, R, 1); face(p, 'effort', hump(-3, h, D + 6, t) * scale);
  if (t < D && !(m.airborne > 0.25)) feet.plantAt(L, clamp(cx + K.plant[0] * sg, -0.34, 0.34), clamp(cz + K.plant[1], -0.05, 0.4), 0.05, 0.05); else if (!M.handed) { M.handed = true; feet.landNext(R, 0.72); }
  if (t < D + 1 || (m.speed < 1 && t < D + 5)) feet.put(R, 'kick', { x: track(0), y: track(1), z: track(2), pitch: keys(t, K.pitch), yaw: K.yaw * hump(-4, h, D + 2, t), roll: 0 }, h > 3 ? 0.05 : 0.035);
}
/* ---- full-body moves; the feet ride with the pelvis (legSpace 1) and are given in standing coordinates */
const two = (m: Motion, key: string, a: Partial<Record<'x' | 'y' | 'z' | 'pitch' | 'yaw' | 'roll', number>>, b: typeof a, ease = 0.1, plant = 0) => { m.feet.put(0, key, a, ease, plant); m.feet.put(1, key, { ...b, x: b.x ?? -(a.x ?? 0) }, ease, plant); };

const BIKE: Clip = {
  rootRX: [0, -0.9, 5, -1.75, 10, -2.35, 18, -3.5, 27, -5.1, 34, -TAU, 44, -TAU], rootY: [0, 0.25, 5, 0.5, 12, 0.62, 20, 0.52, 28, 0.2, 34, 0, 44, 0], hipY: [0, 0, 28, 0, 35, -0.3, 39, -0.22, 44, -0.04], spRX: [0, 0.2, 5, 0.5, 12, 0.35, 24, 0.6, 34, 0.35, 44, 0], chRX: [0, 0, 6, 0.35, 20, 0.3, 34, 0.2, 44, 0], hdRX: [0, 0.3, 8, 0.4, 26, 0.1, 44, 0],
  armFL: [0, 0.4, 6, -0.3, 20, 0.9, 34, 0.7, 44, 0.1], armAL: [0, 1.2, 8, 1.4, 22, 0.5, 34, 1.1, 44, 0.25], armFR: [0, 0.4, 6, -0.3, 20, 0.9, 34, 0.7, 44, 0.1], armAR: [0, 1.2, 8, 1.4, 22, 0.5, 34, 1.1, 44, 0.25], armEL: [0, 0.4, 20, 1.2, 44, 0.4], armER: [0, 0.4, 20, 1.2, 44, 0.4], legSpace: [0, 1, 29, 1, 34, 0, 44, 0], look: [0, 1, 6, 0.8, 12, 0, 34, 0, 44, 0.8],
};
function bicycle(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, R = s.foot ? 1 : 0, sg = R ? -1 : 1; carry(m); clip(m.p, BIKE, t); face(m.p, 'effort'); void M; m.p[PK.rootY] *= 0.6 * (1 - ss(0.1, 0.6, m.airborne)); // the sim jumps too
  if (t > 33) { two(m, 'land', { x: 0.17, z: 0.1, yaw: 0.2 }, { z: 0.1, yaw: 0.2 }, 0.05, 1); return; }
  const kx = 0.1 * sg; // scissor: the free leg drives up first, then the striking leg whips over it
  m.feet.put(R, 'bike', { x: kx, y: keys(t, [0, 0.3, 5, 0.86, 9, 1.05, 16, 0.45, 26, 0.42, 33, 0.1]), z: keys(t, [0, 0.1, 5, 0.82, 9, 0.45, 16, 0.32, 26, 0.25, 33, 0.12]), pitch: keys(t, [0, 0.9, 5, 0.5, 16, 0.7, 33, 0.1]) }, 0.03);
  m.feet.put(1 - R, 'bike', { x: -kx, y: keys(t, [0, 0.75, 5, 0.3, 12, 0.4, 26, 0.42, 33, 0.1]), z: keys(t, [0, 0.7, 5, 0.15, 12, 0.35, 26, 0.25, 33, 0.12]), pitch: keys(t, [0, 0.5, 10, 0.8, 33, 0.1]) }, 0.03);
}
const HEAD: Clip = { spRX: [0, -0.3, 4, -0.38, 6.5, 0.4, 10, 0.32, 20, 0.05], chRX: [0, -0.28, 4, -0.34, 7, 0.38, 11, 0.24, 20, 0], hdRX: [0, -0.35, 4, -0.42, 6.5, 0.45, 10, 0.2, 20, 0], hipRX: [0, 0.2, 5, 0.1, 8, -0.2, 20, 0.05], hipY: [0, 0, 10, 0, 16, -0.12, 24, -0.03], armFL: [0, 0.9, 4, 0.7, 8, -0.7, 14, -0.3, 24, 0], armFR: [0, 0.9, 4, 0.7, 8, -0.7, 14, -0.3, 24, 0], armAL: [0, 0.9, 6, 0.8, 24, 0.25], armAR: [0, 0.9, 6, 0.8, 24, 0.25], armEL: [0, 1.1, 8, 1.3, 24, 0.5], armER: [0, 1.1, 8, 1.3, 24, 0.5], look: [0, 0.3, 14, 0.3, 24, 0.85] };
function header(m: Motion, s: PlayerState) { carry(m); clip(m.p, HEAD, s.actT); face(m.p, 'effort', 0.8); if (m.airborne > 0.03) two(m, 'jump', { x: 0.11, y: 0.03, z: -0.12, pitch: 0.75 }, { y: 0.09, z: -0.02, pitch: 0.7 }, 0.08); }

const SEND: Clip = {
  hipY: [0, -0.04, 8, -0.14, 20, -0.2, 30, -0.13, 36, -0.06, 41, 0.02, 50, -0.02, 58, -0.04], hipRY: [0, 0, 10, -0.45, 30, -0.85, 36, 0.05, 42, 0.75, 50, 0.6, 58, 0.1], spRY: [0, 0, 20, -0.1, 33, -0.12, 38, 0.1, 58, 0], chRY: [0, 0, 10, 0.3, 30, 0.25, 36, 0, 42, -0.55, 58, 0], hipRX: [0, 0.05, 20, 0.22, 32, 0.12, 38, -0.12, 44, -0.32, 58, 0], spRX: [0, 0.05, 14, -0.12, 30, -0.36, 37, 0.3, 44, 0.42, 58, 0.05], chRX: [0, 0, 14, -0.12, 30, -0.36, 37, 0.3, 44, 0.25, 58, 0], hipRZ: [0, 0, 30, -0.3, 38, -0.3, 46, -0.15, 58, 0], hipX: [0, 0, 30, 0.12, 40, 0.1, 58, 0], hdRX: [0, 0, 20, 0.2, 36, 0.2, 44, -0.3, 58, 0], hdRY: [0, 0, 28, 0.5, 38, 0, 58, 0],
  armFL: [0, 0.2, 14, 0.6, 30, 0.3, 37, 0.9, 43, 1.5, 58, 0.2], armAL: [0, 0.4, 14, 1.2, 30, 1.9, 37, 1.2, 43, 0.3, 58, 0.3], armFR: [0, 0, 14, -0.5, 30, -0.7, 38, -0.4, 44, -1.1, 58, 0], armAR: [0, 0.3, 14, 0.8, 30, 1.25, 38, 0.8, 44, 0.8, 58, 0.25], armEL: [0, 0.6, 30, 0.35, 42, 0.8, 58, 0.5], armER: [0, 0.9, 16, 1.4, 30, 0.7, 42, 0.3, 58, 0.5], gripL: [0, 0.3, 20, 0, 58, 0.3], gripR: [0, 0.5, 14, 1, 40, 1, 58, 0.3], armCL: [0, 0, 30, 0.15, 44, 0, 58, 0], rootY: [0, 0, 36, 0, 41, 0.13, 47, 0, 58, 0],
};
function fullSend(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, R = s.foot ? 1 : 0, sg = R ? 1 : -1, { p, feet } = m; carry(m); clip(p, SEND, t, R); face(p, 'effort', ss(4, 22, t)); if (t < 36) { M.cx = clamp(m.bx, -0.4, 0.4); M.cy = m.by; M.cz = clamp(m.bz, 0.2, 0.62); }
  const buzz = ss(16, 34, t) * (t < 34 ? 1 : 0); add(p, { chRZ: Math.sin(t * 2.9) * 0.012 * buzz, hipX: Math.sin(t * 3.3) * 0.004 * buzz });
  if (t < 46) feet.plantAt(1 - R, clamp(M.cx + 0.21 * sg, -0.36, 0.36), clamp(M.cz - 0.05, 0, 0.42), 0.02, 0.12);
  const x = [0, -0.12 * sg, 12, -0.16 * sg, 32, -0.2 * sg, 36, M.cx, 40, M.cx + 0.05 * sg, 44, 0.12 * sg, 54, -0.1 * sg], y = [0, 0.05, 12, 0.3, 32, 0.62, 36, Math.max(0.02, M.cy - 0.12), 39, 0.5, 44, 1.0, 54, 0.06], z = [0, 0.1, 12, -0.3, 32, -0.5, 36, M.cz - 0.17, 39, M.cz + 0.32, 44, 0.66, 54, 0.3];
  if (t < 54) feet.put(R, 'send', { x: keys(t, x), y: keys(t, y), z: keys(t, z), pitch: keys(t, [0, 0.4, 12, 1.2, 32, 1.75, 36, 0.8, 40, 0.3, 45, -0.3, 54, 0]), yaw: 0.1 }, 0.12);
}
const TACKLE: Clip = { hipY: [0, -0.12, 4, -0.3, 10, -0.3, 22, -0.05], hipZ: [0, 0, 5, 0.1, 22, 0], hipRX: [0, 0.2, 5, 0.08, 22, 0.05], hipRY: [0, 0.1, 5, 0.4, 12, 0.35, 22, 0], spRX: [0, 0.25, 5, 0.22, 22, 0.03], chRY: [0, -0.1, 5, -0.4, 22, 0], hdRX: [0, -0.2, 5, -0.1, 22, 0], armFL: [0, 0.4, 5, 0.9, 12, 0.7, 22, 0.1], armAL: [0, 0.8, 5, 0.9, 22, 0.25], armFR: [0, -0.2, 5, -0.8, 12, -0.5, 22, 0], armAR: [0, 0.8, 5, 0.9, 22, 0.25], armEL: [0, 0.7, 6, 0.4, 22, 0.5], armER: [0, 0.7, 6, 0.6, 22, 0.5] };
function tackle(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, R = s.foot ? 1 : 0, sg = R ? -1 : 1; carry(m); clip(m.p, TACKLE, t, R); face(m.p, 'effort', 0.9); const near = m.bd < 1.1 && m.bz > 0.2 ? 1 : 0, w = hump(1, 6, 15, t) * near;
  if (t < 15) { m.feet.put(R, 'tackle', { x: lerp(0.05 * sg, clamp(m.bx, -0.3, 0.3), w * 0.8), y: keys(t, [0, 0.1, 3, 0.07, 6, 0.04, 15, 0.02]), z: keys(t, [0, 0.25, 4, 0.72, 10, 0.74, 15, 0.45]), pitch: -0.3, yaw: 0.75 }, 0.05); m.feet.put(1 - R, 'drag', { x: -0.11 * sg, y: 0, z: keys(t, [0, -0.1, 5, -0.4, 10, -0.42, 15, -0.15]), pitch: keys(t, [0, 0.5, 6, 1.05, 15, 0.6]), yaw: 0.3 }, 0.06, 0.6); }
  else if (!M.handed) { M.handed = true; m.feet.landNext(1 - R, 0.5); }
}
const SLIDE: Clip = { rootY: [0, -0.2, 4, -0.58, 8, -0.7, 40, -0.7], rootZ: [0, 0, 6, -0.12, 40, -0.12], hipRX: [0, -0.2, 6, -0.75, 24, -0.82, 40, -0.7], hipRZ: [0, 0, 7, -0.24, 40, -0.2], hipRY: [0, 0.1, 7, 0.35, 40, 0.3], spRX: [0, 0.2, 8, 0.24, 40, 0.3], chRX: [0, 0.1, 8, 0.2, 40, 0.24], chRY: [0, 0, 8, -0.25, 40, -0.2], hdRX: [0, 0, 8, 0.28, 40, 0.2], armFL: [0, 0.2, 6, -0.75, 40, -0.7], armAL: [0, 0.6, 6, 0.75, 40, 0.7], armEL: [0, 0.5, 7, 0.28, 40, 0.35], armFR: [0, 0.4, 7, 1.2, 40, 1.0], armAR: [0, 0.6, 7, 0.75, 40, 0.6], armER: [0, 0.6, 40, 0.5], armHL: [0, 0, 7, -0.8, 40, -0.8] };
function slide(m: Motion, s: PlayerState) {
  const t = s.actT, R = s.foot ? 1 : 0, sg = R ? -1 : 1; carry(m); clip(m.p, SLIDE, t, R); face(m.p, 'effort'); const j = Math.sin(t * 1.9) * 0.008 * ss(30, 10, t);
  m.feet.put(R, 'slide', { x: lerp(0.06 * sg, clamp(m.bx, -0.25, 0.25), m.bd < 1.2 && m.bz > 0.3 ? 0.6 : 0), y: 0.08 + j + 0.06 * hump(2, 8, 20, t), z: keys(t, [0, 0.3, 5, 0.72, 40, 0.7]), pitch: -0.95, yaw: 0.15 }, 0.06);
  m.feet.put(1 - R, 'slide', { x: -0.05 * sg, y: 0.04 + j, z: keys(t, [0, 0.0, 6, 0.22, 40, 0.24]), pitch: -0.25, yaw: 0.9, roll: 0.5 }, 0.06); m.p[R ? PK.kneeL : PK.kneeR] = 0.7;
}
const DOWN_F: Clip = { rootRX: [0, 0.3, 8, 1.1, 14, 1.5, 46, 1.5], rootY: [0, 0, 6, -0.12, 13, -0.76, 16, -0.72, 20, -0.79, 46, -0.79], spRX: [0, 0.2, 10, -0.05, 15, -0.12, 20, 0, 46, 0], chRX: [0, 0, 13, -0.22, 20, -0.06, 46, -0.05], hdRX: [0, -0.4, 13, -0.75, 20, -0.35, 30, -0.1, 46, -0.35], hdRY: [0, 0, 22, 0.5, 46, 0.2], armFL: [0, 1.2, 9, 1.9, 14, 2.5, 22, 2.75, 46, 2.3], armFR: [0, 1.0, 9, 1.7, 14, 2.4, 22, 2.6, 46, 2.2], armAL: [0, 0.6, 14, 0.6, 46, 0.7], armAR: [0, 0.7, 14, 0.9, 46, 0.8], armEL: [0, 0.7, 14, 0.6, 22, 0.35, 46, 0.7], armER: [0, 0.6, 14, 0.7, 22, 0.5, 46, 0.8], legSpace: [0, 0.3, 6, 1, 46, 1], look: [0, 0, 46, 0] };
const DOWN_B: Clip = { rootRX: [0, -0.3, 8, -1.0, 14, -1.5, 46, -1.45], rootY: [0, 0, 6, -0.2, 12, -0.8, 15, -0.75, 19, -0.8, 46, -0.8], spRX: [0, 0.3, 10, 0.5, 15, 0.1, 19, 0.2, 28, 0.02, 46, 0.1], chRX: [0, 0.1, 10, 0.4, 15, 0, 46, 0.05], hdRX: [0, 0.4, 12, 0.6, 15, 0.1, 19, 0.3, 28, 0.02, 46, 0.25], hdRY: [0, 0, 24, -0.4, 40, 0.3, 46, 0], armFL: [0, 0.9, 10, 0.4, 15, -0.1, 46, 0.3], armFR: [0, 0.9, 10, 0.4, 15, -0.1, 34, 0.0, 46, 0.5], armAL: [0, 1.1, 15, 1.35, 46, 1.0], armAR: [0, 1.1, 15, 1.2, 46, 0.9], armEL: [0, 0.6, 15, 0.3, 46, 0.6], armER: [0, 0.6, 15, 0.4, 46, 1.0], legSpace: [0, 0.3, 6, 1, 46, 1], look: [0, 0, 46, 0] };
function fall(m: Motion, s: PlayerState, M: Memo) {
  const t = Math.min(s.actT, 46), b = M.back, k = Math.sin(t * 0.5) * 0.02 * ss(16, 24, t) * ss(46, 34, t); carry(m); clip(m.p, b ? DOWN_B : DOWN_F, t); face(m.p, t < 14 ? 'shock' : 'gutted');
  if (b) { const up = keys(t, [0, 0.2, 9, 0.5, 15, 0.42, 22, 0.05, 46, 0.12]); m.feet.put(0, 'fall', { x: 0.17, y: up + 0.02, z: keys(t, [0, 0.3, 9, 0.6, 15, 0.5, 22, 0.15, 46, 0.22]), pitch: 0.3, yaw: 0.3 }, 0.12); m.feet.put(1, 'fall', { x: -0.16, y: up * 1.3 + k, z: keys(t, [0, 0.2, 9, 0.55, 15, 0.4, 22, 0.28, 46, 0.3]), pitch: 0.35, yaw: 0.25 }, 0.12); }
  else { const up = keys(t, [0, 0.1, 10, 0.3, 14, 0.42, 20, 0.0, 26, -0.03, 46, -0.03]); m.feet.put(0, 'fall', { x: 0.14, y: up, z: keys(t, [0, -0.2, 10, -0.35, 14, -0.4, 20, -0.12, 46, -0.1]), pitch: 1.1, yaw: 0.2 }, 0.12); m.feet.put(1, 'fall', { x: -0.17, y: up * 0.7 + Math.abs(k), z: keys(t, [0, -0.1, 10, -0.2, 14, -0.25, 22, -0.08, 46, -0.06]), pitch: 1.1, yaw: 0.3 }, 0.12); }
}
function getUp(m: Motion, s: PlayerState, M: Memo) {
  const u = clamp(s.actT / Math.max(1, s.actDur)), low = M.pick === 1; carry(m); const p = m.p; face(p, 'effort', 0.6 * (1 - u));
  const start = low ? SLIDE_END : M.back ? BACK_END : FRONT_END, w = 1 - ss(0, 0.5, u); set(p, { rootRX: start.rx * (1 - ss(0, 0.55, u)), rootY: start.y * (1 - ss(0.12, 0.8, u)), hipRX: lerp(start.hrx, 0.5, ss(0, 0.45, u)) * (1 - ss(0.6, 1, u)), spRX: 0.45 * hump(0.05, 0.45, 1, u), hipY: -0.2 * hump(0.2, 0.6, 1, u), legSpace: start.sp * (1 - ss(0, 0.4, u)), armFL: lerp(0.1, start.back ? -0.9 : 1.2, w), armFR: lerp(0.1, start.back ? -0.7 : 1.3, w), armAL: 0.4 + 0.3 * w, armAR: 0.4 + 0.3 * w, armEL: 0.5, armER: 0.6 + 0.5 * w, hdRX: -0.3 * (1 - u) });
  const e = ss(0.1, 0.55, u), a = start.back ? 0.35 : -0.25; if (u < 0.86) { m.feet.put(0, 'up', { x: 0.17, y: 0.05 * (1 - e), z: lerp(a, 0.2, e), pitch: lerp(0.4, 0, e), yaw: 0.2 }, 0.14, e); m.feet.put(1, 'up', { x: -0.16, y: 0.1 * hump(0, 0.35, 0.7, u), z: lerp(a - 0.05, -0.12, ss(0.2, 0.75, u)), pitch: lerp(0.8, 0.35, u), yaw: 0.25 }, 0.14, e); }
}
const SLIDE_END = { rx: 0, y: -0.7, hrx: -0.7, sp: 0, back: true }, BACK_END = { rx: -1.45, y: -0.8, hrx: 0, sp: 1, back: true }, FRONT_END = { rx: 1.5, y: -0.79, hrx: 0, sp: 1, back: false };
function stumble(m: Motion, s: PlayerState) {
  const t = s.actT, w = hump(-6, Math.min(8, s.actDur * 0.4), s.actDur + 4, t), a = t * 0.42 + m.seed * 6; carry(m); face(m.p, 'shock', w);
  add(m.p, { hipY: -0.09 * w, hipRX: 0.22 * w, spRX: (0.3 + 0.12 * Math.sin(a * 0.8)) * w, spRZ: 0.28 * Math.sin(a) * w, hipRZ: -0.2 * Math.sin(a) * w, hdRX: -0.25 * w, chRY: 0.35 * Math.cos(a) * w }); set(m.p, { armAL: 1.25 + 0.4 * Math.sin(a * 1.6), armAR: 1.25 - 0.4 * Math.sin(a * 1.6), armFL: 0.9 * Math.cos(a * 1.6), armFR: -0.9 * Math.cos(a * 1.6), armEL: 0.5, armER: 0.5, gripL: 0, gripR: 0 }, w); m.gait.width = 0.24;
}
function shove(m: Motion, s: PlayerState) { const w = hump(-2, 6, 16, s.actT), R = s.foot ? 1 : 0; carry(m); face(m.p, 'effort', w); clip(m.p, { hipRY: [0, -0.2, 6, 0.55, 16, 0], chRY: [0, -0.3, 6, 0.4, 16, 0], hipZ: [0, -0.02, 6, 0.12, 16, 0], hipRX: [0, 0, 6, 0.24, 16, 0], spRX: [0, 0, 6, 0.12, 16, 0], hipY: [0, -0.08, 6, -0.1, 16, -0.04], armFR: [0, 0.5, 6, 0.55, 16, 0.1], armAR: [0, 0.6, 6, 0.95, 16, 0.3], armER: [0, 1.9, 6, 1.9, 16, 0.6], armTR: [0, 0.3, 6, 0.6, 16, 0], gripR: [0, 1, 16, 0.4], armFL: [0, 0, 6, -0.4, 16, 0], armAL: [0, 0.5, 16, 0.3], armEL: [0, 1, 16, 0.6], hdRY: [0, 0, 6, -0.6, 16, 0] }, s.actT, R); }
function trap(m: Motion, s: PlayerState) {
  carry(m); const w = hump(-3, 3, 10, s.actT), R = m.bx > 0 ? 0 : 1, sg = R ? -1 : 1; add(m.p, { hipY: -0.05 * w, spRX: 0.14 * w, hipRZ: 0.12 * sg * w, armAL: 0.55 * w, armAR: 0.55 * w, hdRX: 0.1 * w }); face(m.p, 'focus', w);
  if (m.by > 0.55) { add(m.p, { spRX: -0.35 * w, chRX: -0.2 * w }); return; }
  if (s.actT < 7 && m.bd < 0.95 && m.speed < 4.5) { m.feet.hold(1 - R); const d = m.bd || 1; m.feet.put(R, 'trap', { x: m.bx - (m.bx / d) * 0.13, y: m.by + 0.03, z: m.bz - (m.bz / d) * 0.13, pitch: -0.35, yaw: 0.25 }, 0.05); }
}
/* ---- keeper */
const DIVE: Clip = { // to his right; the left version mirrors
  rootRZ: [0, 0.15, 5, 0.75, 12, 1.42, 18, 1.52, 44, 1.5], rootX: [0, 0, 12, -0.1, 44, -0.12], hipY: [0, -0.18, 3, -0.2, 7, 0, 44, 0], spRZ: [0, 0.2, 8, 0.12, 14, -0.2, 20, -0.08, 44, 0.05], chRZ: [0, 0.1, 10, 0.1, 16, -0.14, 44, 0], hipRX: [0, 0.2, 8, 0, 44, 0.12], spRX: [0, 0.1, 10, -0.1, 24, 0.15, 44, 0.3], hdRZ: [0, -0.2, 14, -0.35, 44, -0.3], legSpace: [0, 0.1, 6, 1, 44, 1], look: [0, 0.8, 44, 0.6],
  armFR: [0, 0.6, 7, 2.6, 24, 2.7, 44, 1.6], armFL: [0, 0.6, 7, 2.5, 24, 2.55, 44, 1.3], armAR: [0, 0.6, 7, 0.25, 44, 0.3], armAL: [0, 0.4, 7, 0.1, 44, 0.2], armER: [0, 0.9, 6, 0.25, 20, 0.15, 44, 0.8], armEL: [0, 0.9, 6, 0.35, 20, 0.25, 44, 0.9], armWL: [0, 0.6, 44, 0.6], armWR: [0, 0.6, 44, 0.6], gripL: [0, 0, 44, 0.2], gripR: [0, 0, 44, 0.2], armTL: [0, 0, 44, 0], armTR: [0, 0, 44, 0],
};
function dive(m: Motion, s: PlayerState) {
  const t = s.actT, R = s.act === Act.KeeperDiveR ? 1 : 0, sg = R ? 1 : -1, reach = clamp(s.actA), low = 1 - ss(0.15, 0.5, m.airborne); carry(m); clip(m.p, DIVE, t, R, 1); face(m.p, 'haughty', 0.6);
  // On his side the hip is all that keeps the pelvis off the ground.
  const tip = Math.abs(m.p[PK.rootRZ]) / 1.5; m.p[PK.rootY] = -tip * 0.77 * lerp(1, low, ss(0, 10, t) * 0.4) + 0.05 * hump(2, 9, 18, t); m.p[PK.rootRZ] *= lerp(0.8, 1, reach);
  m.feet.put(R, 'dive', { x: -0.11 * sg, y: keys(t, [0, 0, 6, 0.12, 16, 0.22, 44, 0.16]), z: keys(t, [0, 0.1, 8, 0.12, 18, 0.22, 44, 0.2]), pitch: 0.4 }, 0.08); m.feet.put(1 - R, 'dive', { x: 0.14 * sg, y: keys(t, [0, 0, 5, 0.02, 12, 0.24, 20, 0.12, 44, 0.05]), z: keys(t, [0, 0.05, 6, -0.12, 14, 0.05, 44, 0.1]), pitch: 0.7 }, 0.08);
}
function keeperJump(m: Motion, s: PlayerState) { const t = s.actT, w = ss(0, 4, t) * ss(26, 18, t); carry(m); set(m.p, { armFL: 2.85, armFR: 2.85, armAL: 0.12, armAR: 0.12, armEL: 0.12, armER: 0.12, armCL: 0.25, armCR: 0.25, spRX: -0.12, chRX: -0.1, hdRX: -0.3, gripL: 0, gripR: 0, hipY: 0 }, w); m.p[PK.hipY] -= 0.2 * hump(16, 20, 26, t); face(m.p, 'effort', 0.5); if (m.airborne > 0.03) two(m, 'kj', { x: 0.11, y: 0.02, z: 0.0, pitch: 0.8 }, { y: 0.22, z: 0.14, pitch: 0.6 }, 0.07); }
/** Both gloves round the ball. The sim keeps it 0.38 m ahead at 1.1 m. */
const cradle = { armFL: 0.2, armFR: 0.2, armAL: -0.02, armAR: -0.02, armTL: -0.32, armTR: -0.32, armEL: 1.42, armER: 1.42, armWL: 0.5, armWR: 0.5, armHL: 0.05, armHR: 0.05, gripL: 0.18, gripR: 0.18 };
function keeperCatch(m: Motion, s: PlayerState) { const w = ss(0, 5, s.actT); carry(m); set(m.p, cradle, w); add(m.p, { spRX: 0.2 * hump(-1, 4, 16, s.actT), hipY: -0.07 * hump(-1, 5, 20, s.actT) }); face(m.p, 'haughty'); m.p[PK.look] = lerp(0.9, 0.25, ss(8, 20, s.actT)); }
const THROW: Clip = { hipRY: [0, 0, 4, -0.5, 8, 0.25, 14, 0.4, 24, 0], chRY: [0, 0, 4, -0.35, 8, 0.2, 14, 0.35, 24, 0], hipRX: [0, 0.05, 4, 0.05, 8, 0.28, 14, 0.3, 24, 0.03], hipY: [0, -0.02, 5, -0.05, 9, -0.17, 15, -0.14, 24, -0.02], spRX: [0, 0, 8, 0.18, 24, 0.03], armFR: [0, 0.2, 3, -0.3, 4.5, -0.75, 7, 0.75, 11, 1.7, 16, 1.5, 24, 0.1], armAR: [0, 0.05, 5, 0.35, 8, 0.15, 24, 0.2], armER: [0, 1.4, 4, 0.5, 7, 0.2, 12, 0.35, 24, 0.4], armTR: [0, -0.3, 5, 0, 24, 0], gripR: [0, 0.2, 7, 0, 24, 0.3], armFL: [0, 0.3, 4, 0.9, 9, 0.3, 14, -0.5, 24, 0], armAL: [0, 0, 5, 0.5, 14, 0.5, 24, 0.2], armEL: [0, 1.3, 5, 0.4, 24, 0.4], armTL: [0, -0.3, 5, 0, 24, 0] };
function keeperThrow(m: Motion, s: PlayerState) { carry(m); clip(m.p, THROW, s.actT); face(m.p, 'haughty'); if (s.actT < 18) { m.feet.put(0, 'lunge', { x: 0.12, y: 0.08 * hump(1, 4, 8, s.actT), z: keys(s.actT, [0, 0.1, 8, 0.42, 18, 0.4]) }, 0.08, 1); m.feet.put(1, 'lunge', { x: -0.13, y: 0, z: keys(s.actT, [0, 0, 8, -0.28, 18, -0.25]), pitch: keys(s.actT, [0, 0, 9, 0.8, 18, 0.7]) }, 0.08, 0.7); } }
/** Tea break: saucer at the breastbone, cup up for a sip every few seconds, eyes elsewhere. 0..1 = how high the cup is. */
export const sip = (t: number) => { const u = t % 4.2; return ss(1.0, 1.65, u) * (1 - ss(2.7, 3.35, u)); };
export function tea(m: Motion, t: number) {
  const k = sip(t); butler(m); set(m.p, { armFL: 0.42, armAL: 0.06, armTL: -0.42, armEL: 1.42, armWL: 1.6, armHL: -0.2, gripL: 0.12, armFR: lerp(0.5, 0.98, k), armAR: lerp(0.1, 0.32, k), armTR: lerp(-0.42, -0.3, k), armER: lerp(1.5, 2.2, k), armWR: 0.2, armHR: 0, gripR: 0.72, hdRX: lerp(-0.02, -0.2, k), look: 0.12 * (1 - k), gazeY: -0.05 }); face(m.p, 'haughty'); m.p[PK.squint] = lerp(0.55, 1.6, k); m.p[PK.pout] = 0.3 + 0.7 * k;
}

export function perform(m: Motion, s: PlayerState, M: Memo, name: string) {
  const { p } = m;
  switch (s.act) {
    case Act.Pass: return kick(m, s, M, PASS, 0.75 + 0.35 * s.charge);
    case Act.Lob: return kick(m, s, M, LOB);
    case Act.Shoot: return kick(m, s, M, SHOT, 1);
    case Act.Volley: kick(m, s, M, SHOT, 1, 1); { const w = hump(0, 7, 18, s.actT), g = s.foot ? 1 : -1; add(p, { hipRZ: -0.35 * g * w, spRZ: -0.15 * g * w }); } return;
    case Act.Header: return header(m, s);
    case Act.Bicycle: return bicycle(m, s, M);
    case Act.FullSend: return fullSend(m, s, M);
    case Act.Tackle: return tackle(m, s, M);
    case Act.Slide: return slide(m, s);
    case Act.Stumble: return stumble(m, s);
    case Act.Fall: return fall(m, s, M);
    case Act.GetUp: return getUp(m, s, M);
    case Act.Skill: return skill(m, s, M);
    case Act.Trap: return trap(m, s);
    case Act.Shove: return shove(m, s);
    case Act.KeeperReady: return keeperReady(m);
    case Act.KeeperDiveL: case Act.KeeperDiveR: return dive(m, s);
    case Act.KeeperJump: return keeperJump(m, s);
    case Act.KeeperCatch: return keeperCatch(m, s);
    case Act.KeeperThrow: return keeperThrow(m, s);
    case Act.KeeperTea: if (m.speed > 0.5) return butler(m); return tea(m, s.actT / 60);
    case Act.Celebrate: if (m.speed > 1.2) { carry(m); face(p, 'joy'); set(p, { armAL: 1.5, armAR: 1.5, armFL: 0, armFR: 0, armEL: 0.3, armER: 0.3, gripL: 0, gripR: 0 }); return; } return celebrate(m, name, (s.actT - M.start) / 60);
    case Act.Dejected: return dejected(m, s.actT / 60);
    case Act.Emote: return emote(m, m.seed > 0.66 ? 'wave' : m.seed > 0.33 ? 'taunt' : 'shrug', s.actT / 60);
    case Act.WallRun: carry(m); add(p, { rootRZ: (m.bx > 0 ? 1 : -1) * 0.5, legSpace: 1 }); return;
    default: carry(m); if (s.chargeBtn && m.has) coil(m, 0.25 + 0.75 * s.charge * (s.chargeBtn === BTN.SHOOT ? 1 : 0.5), s.foot, s.chargeBtn === BTN.LOB); else if (s.input.buttons & BTN.CLOSE && !m.has) { m.gait.width = 0.22; add(p, { hipY: -0.075, hipRX: 0.14, spRX: 0.08, hdRX: -0.15, armAL: 0.4, armAR: 0.4 }); }
  }
}
