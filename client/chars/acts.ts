// One performance per Act that is not a kick or a trick: defending, falling, keeping goal. Times are sim ticks, so contact frames land exactly on the sim's.
import { Act, BTN, type PlayerState } from '../../shared/types.ts';
import { PK, add, clamp, hump, keys, lerp, set, ss, wrapPi, type Clip } from './pose.ts';
import { butler, carry, clip, coil, face, hand, jockey, keeperReady, stretch, touchAt, type Motion } from './motion.ts';
import { skill } from './skillanim.ts';
import { firstTime, fullSend, header, kick, windup, type Memo } from './strikes.ts';
import { celebrate, dejected, emote, victoryRun } from './plays.ts';

const two = (m: Motion, key: string, a: Partial<Record<'x' | 'y' | 'z' | 'pitch' | 'yaw' | 'roll', number>>, b: typeof a, ease = 0.1, plant = 0) => { m.feet.put(0, key, a, ease, plant); m.feet.put(1, key, { ...b, x: b.x ?? -(a.x ?? 0) }, ease, plant); };
/** The floor in the character's own frame while he is off it. */
const floor = (m: Motion) => -m.airborne;

/* ---- winning it */
const TACKLE: Clip = { hipY: [0, -0.1, 2, -0.17, 5, -0.36, 10, -0.36, 15, -0.2, 22, -0.05], hipZ: [0, -0.04, 5, 0.17, 10, 0.17, 22, 0], hipRX: [0, 0.26, 5, 0.2, 10, 0.18, 22, 0.05], hipRY: [0, -0.2, 2, -0.25, 5, 0.5, 11, 0.48, 22, 0], spRX: [0, 0.2, 5, 0.34, 11, 0.28, 22, 0.03], chRY: [0, 0.2, 5, -0.52, 11, -0.46, 22, 0], hdRX: [0, -0.2, 5, -0.08, 22, 0], armFL: [0, -0.3, 5, 1.05, 11, 0.9, 22, 0.1], armAL: [0, 0.7, 5, 0.95, 11, 0.9, 22, 0.25], armFR: [0, 0.5, 5, -0.9, 11, -0.75, 22, 0], armAR: [0, 0.6, 5, 0.95, 11, 0.9, 22, 0.25], armEL: [0, 1.0, 6, 0.35, 22, 0.6], armER: [0, 1.0, 6, 0.4, 22, 0.6], gripL: [0, 0.2, 5, 0.05, 22, 0.3], gripR: [0, 0.2, 5, 0.05, 22, 0.3] };
function tackle(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, R = s.foot ? 1 : 0, sg = R ? -1 : 1, near = m.bd < 1.25 && m.bz > 0.15; carry(m); clip(m.p, TACKLE, t, R); face(m.p, 'effort', 0.9);
  if (t < 14) {
    const f = near ? touchAt(m, R, 'inside', [m.bx, m.by, m.bz], -0.1, 1.0) : { x: 0.06 * sg, y: 0.03, z: 0.78, pitch: -0.28, yaw: 0.7, roll: 0 }, w = ss(0, 4, t); f.x = clamp(f.x, -0.42, 0.42); f.z = clamp(f.z, 0.3, 0.92);
    m.feet.put(R, 'tackle', { ...f, z: lerp(0.15, f.z, w), y: f.y + 0.08 * hump(0, 2, 5, t), pitch: lerp(0.4, f.pitch, w) }, 0.05); stretch(m, R, f, w); m.feet.plantAt(1 - R, -0.13 * sg, -0.12, 0.5, 0.06, keys(t, [0, 0.2, 5, 1.1, 14, 0.9]), 'push');
  } else if (!M.handed) { M.handed = true; m.feet.landNext(1 - R, 0.45); }
}
const SLIDE: Clip = { // hip and thigh on the floor, tackling leg long and low, the other folded under, one hand back to steer
  rootY: [0, -0.14, 3, -0.5, 6, -0.74, 40, -0.74], rootZ: [0, 0, 6, -0.16, 40, -0.12], hipRX: [0, -0.15, 5, -0.8, 14, -0.92, 30, -0.78, 40, -0.6], hipRZ: [0, 0, 6, -0.36, 30, -0.3, 40, -0.2], hipRY: [0, 0.1, 6, 0.42, 40, 0.34], spRX: [0, 0.24, 7, 0.2, 14, 0.3, 40, 0.36], spRZ: [0, 0, 7, 0.24, 40, 0.16], chRX: [0, 0.1, 8, 0.24, 40, 0.28], chRY: [0, 0, 7, -0.34, 40, -0.24], hdRX: [0, 0, 8, 0.26, 40, 0.16], hdRZ: [0, 0, 8, 0.14, 40, 0.06],
  armFL: [0, 0.1, 5, -0.8, 40, -0.8], armAL: [0, 0.6, 5, 0.8, 40, 0.7], armEL: [0, 0.5, 6, 0.25, 40, 0.3], armFR: [0, 0.6, 5, 1.35, 14, 1.2, 40, 0.8], armAR: [0, 0.6, 6, 0.95, 40, 0.75], armER: [0, 0.8, 6, 0.4, 40, 0.6], armHL: [0, 0, 6, -1.0, 40, -1.0], gripL: [0, 0.1, 40, 0.0], gripR: [0, 0.2, 6, 0.05, 40, 0.1],
};
function slide(m: Motion, s: PlayerState) {
  const t = s.actT, R = s.foot ? 1 : 0, sg = R ? -1 : 1, on = m.bd < 1.3 && m.bz > 0.3 ? 1 : 0; carry(m); clip(m.p, SLIDE, t, R); face(m.p, 'effort'); const j = Math.abs(Math.sin(t * 1.9)) * 0.01 * ss(26, 8, t) * ss(4, 8, t);
  m.feet.put(R, 'slide', { x: lerp(0.07 * sg, clamp(m.bx, -0.3, 0.3), 0.7 * on), y: 0.07 + j + 0.1 * hump(2, 7, 16, t), z: keys(t, [0, 0.25, 4, 0.8, 30, 0.78, 40, 0.62]), pitch: -0.95, yaw: 0.12 }, 0.05);
  m.feet.put(1 - R, 'slide', { x: 0.02 * sg, y: 0.05 + j, z: keys(t, [0, -0.1, 5, 0.12, 30, 0.14, 40, 0.1]), pitch: 0.2, yaw: 1.0, roll: 0.6 }, 0.06); m.p[R ? PK.kneeL : PK.kneeR] = 0.85;
  hand(m.p, R ? 'L' : 'R', -0.42 * sg, 0.05 + j, -0.5, ss(3, 7, t));
}
function shove(m: Motion, s: PlayerState) {
  const t = s.actT, R = s.foot ? 1 : 0; carry(m); face(m.p, 'effort', hump(-2, 5, 16, t));
  clip(m.p, { hipRY: [0, -0.35, 2, -0.4, 5, 0.6, 9, 0.6, 16, 0], chRY: [0, -0.35, 5, 0.42, 9, 0.4, 16, 0], hipZ: [0, -0.08, 2, -0.1, 5, 0.2, 9, 0.18, 16, 0], hipRZ: [0, 0, 5, 0.2, 9, 0.18, 16, 0], hipRX: [0, 0.05, 5, 0.26, 16, 0.02], spRX: [0, 0.1, 5, 0.08, 16, 0], hipY: [0, -0.12, 2, -0.17, 5, -0.12, 16, -0.04], armFR: [0, 0.3, 5, 0.6, 16, 0.1], armAR: [0, 0.4, 5, 1.05, 9, 1.0, 16, 0.3], armER: [0, 1.7, 5, 1.95, 16, 0.6], armTR: [0, 0.3, 5, 0.6, 16, 0], gripR: [0, 1, 16, 0.4], armFL: [0, 0.4, 5, -0.5, 16, 0], armAL: [0, 0.5, 5, 0.75, 16, 0.3], armEL: [0, 1, 16, 0.6], hdRY: [0, 0.2, 5, -0.7, 16, 0], hdRZ: [0, 0, 5, -0.15, 16, 0] }, t, R);
}

/* ---- going down and getting up */
const DOWN_F: Clip = { // hands first, then chest, then the legs fold over behind and drop
  rootRX: [0, 0.25, 5, 0.75, 9, 1.25, 13, 1.56, 17, 1.68, 23, 1.52, 46, 1.52], rootY: [0, 0, 5, -0.1, 9, -0.48, 13, -0.79, 17, -0.7, 22, -0.8, 46, -0.8], spRX: [0, 0.3, 6, 0.1, 12, -0.1, 16, -0.34, 23, -0.04, 36, 0, 42, -0.2, 46, -0.26], chRX: [0, 0.1, 13, -0.2, 17, -0.3, 23, -0.06, 38, -0.04, 46, -0.25], hdRX: [0, -0.5, 9, -0.75, 14, -0.5, 18, -0.8, 24, 0.1, 34, 0.12, 40, -0.3, 46, -0.5], hdRY: [0, 0, 18, 0, 25, 0.75, 34, 0.7, 41, -0.2, 46, 0],
  armFL: [0, 1.3, 7, 1.8, 14, 2.3, 24, 2.5, 46, 2.0], armFR: [0, 1.1, 7, 1.6, 14, 2.1, 24, 2.7, 46, 2.0], armAL: [0, 0.8, 14, 0.7, 24, 0.9, 46, 0.7], armAR: [0, 0.9, 14, 0.9, 24, 0.6, 46, 0.7], armEL: [0, 0.4, 9, 0.35, 14, 1.2, 24, 0.7, 46, 1.6], armER: [0, 0.4, 9, 0.35, 14, 1.1, 24, 1.0, 46, 1.6], gripL: [0, 0, 14, 0, 26, 0.35, 40, 0.1], gripR: [0, 0, 14, 0, 26, 0.35, 40, 0.1], legSpace: [0, 0.4, 5, 1, 46, 1], look: [0, 0.3, 6, 0, 46, 0] };
const DOWN_B: Clip = { // feet gone from under him: seat, back, head, and the heels last
  rootRX: [0, -0.2, 6, -0.85, 10, -1.2, 14, -1.55, 18, -1.72, 24, -1.5, 36, -1.48, 46, -1.15], rootY: [0, 0.02, 5, -0.1, 10, -0.8, 14, -0.76, 17, -0.8, 46, -0.8], spRX: [0, 0.35, 9, 0.6, 14, 0.15, 18, 0.3, 26, 0.02, 38, 0.1, 46, 0.35], chRX: [0, 0.15, 9, 0.45, 14, 0, 26, 0, 40, 0.15, 46, 0.3], hdRX: [0, 0.4, 9, 0.7, 14, 0.2, 18, 0.45, 25, -0.05, 36, 0, 42, 0.45, 46, 0.3], hdRY: [0, 0, 24, -0.4, 38, 0.3, 46, 0],
  armFL: [0, 1.2, 5, 0.9, 11, -0.5, 46, -0.6], armFR: [0, 1.4, 5, 1.0, 11, -0.4, 30, 0.1, 40, 0.8, 46, -0.4], armAL: [0, 1.2, 14, 1.2, 46, 0.7], armAR: [0, 1.3, 14, 1.3, 46, 0.7], armEL: [0, 0.4, 14, 0.2, 38, 0.5, 46, 1.3], armER: [0, 0.4, 14, 0.2, 38, 1.2, 46, 1.3], gripL: [0, 0, 46, 0.1], gripR: [0, 0, 46, 0.1], legSpace: [0, 0.3, 5, 1, 46, 1], look: [0, 0, 46, 0] };
function fall(m: Motion, s: PlayerState, M: Memo) {
  const t = Math.min(s.actT, 46), b = M.back, y0 = floor(m), fly = ss(0.02, 0.35, m.airborne); carry(m); clip(m.p, b ? DOWN_B : DOWN_F, t); face(m.p, t < 14 ? 'shock' : 'gutted'); m.p[PK.rootRZ] = (M.side * (b ? 0.12 : 0.18)) * hump(4, 16, 34, t); m.p[PK.rootY] = lerp(m.p[PK.rootY], Math.max(m.p[PK.rootY], -0.42), fly);
  if (b) { m.feet.put(0, 'fall', { x: 0.17, y: keys(t, [0, 0.25, 7, 0.55, 14, 0.62, 20, 0.12, 23, 0.16, 27, 0.06, 40, 0.08, 46, 0.3]), z: keys(t, [0, 0.4, 7, 0.68, 14, 0.42, 20, 0.2, 40, 0.22, 46, 0.42]), pitch: keys(t, [0, -0.3, 14, 0.2, 24, 0.5, 46, 0.1]), yaw: 0.35 }, 0.1); m.feet.put(1, 'fall', { x: -0.17, y: keys(t, [0, 0.2, 7, 0.65, 16, 0.75, 23, 0.36, 38, 0.38, 46, 0.4]), z: keys(t, [0, 0.35, 7, 0.6, 16, 0.4, 23, 0.36, 46, 0.45]), pitch: keys(t, [0, -0.3, 16, 0.2, 24, 0.05, 46, 0.05]), yaw: 0.25 }, 0.1); }
  else {
    m.feet.put(0, 'fall', { x: 0.13, y: keys(t, [0, 0.12, 8, 0.2, 14, 0.42, 18, 0.62, 24, 0.12, 27, 0.02, 46, 0.0]), z: keys(t, [0, -0.25, 8, -0.35, 14, -0.42, 18, -0.36, 24, -0.2, 46, -0.12]), pitch: 1.2, yaw: 0.25 }, 0.1); m.feet.put(1, 'fall', { x: -0.17, y: keys(t, [0, 0.05, 8, 0.14, 14, 0.3, 19, 0.42, 26, 0.03, 46, 0.0]), z: keys(t, [0, -0.1, 8, -0.25, 14, -0.32, 19, -0.3, 26, -0.1, 46, -0.05]), pitch: 1.1, yaw: 0.35 }, 0.1);
    const w = ss(5, 9, t) * (1 - fly * 0.7), k = ss(20, 27, t) * (1 - ss(38, 44, t)); hand(m.p, 'L', lerp(0.3, 0.4, k), y0 + 0.05, lerp(0.5, 0.66, k), w); hand(m.p, 'R', lerp(-0.32, -0.22, k), y0 + 0.05, lerp(0.46, 0.7, k), w);
  }
}
/** Up again, always by way of a hand on the floor: push, one foot through, stand. */
function getUp(m: Motion, s: PlayerState, M: Memo) {
  if (M.pick === 3) { carry(m); if (m.airborne > 0.03) for (const i of [0, 1]) m.feet.put(i, 'kj', { x: i ? -0.14 : 0.14, y: 0, z: 0.05, pitch: 0.6 }, 0.1); return; } // he only jumped
  const u = clamp(s.actT / Math.max(1, s.actDur)), from = M.pick === 1 ? 'slide' : M.pick === 2 ? 'side' : M.back ? 'back' : 'front', p = m.p, sg = M.side, L = sg > 0; carry(m); face(p, 'effort', 0.7 * (1 - u)); const y0 = floor(m), rise = keys(u, [0, 0, 0.18, 0.06, 0.5, 0.5, 0.78, 0.92, 1, 1]), low = -0.8 * (1 - rise);
  const push = 1 - ss(0.42, 0.7, u), tip = 1 - ss(0.05, 0.6, u), one = L ? 'L' : 'R', far = L ? 'R' : 'L', a = L ? 0 : 1;
  if (from === 'front') {
    set(p, { rootRX: 1.5 * (1 - ss(0.08, 0.62, u)), rootY: low, hipRX: 0.55 * hump(0.1, 0.5, 1, u), spRX: 0.4 * hump(0.15, 0.55, 1, u), chRX: 0, hdRX: -0.55 * tip - 0.1, legSpace: 1 - ss(0.12, 0.42, u), hipRZ: 0.12 * sg * hump(0.2, 0.5, 0.9, u), look: ss(0.5, 1, u) * 0.8 });
    hand(p, 'L', 0.26, y0 + 0.05, 0.46, push); hand(p, 'R', -0.26, y0 + 0.05, 0.46, push); if (u < 0.88) { m.feet.put(a, 'up', { x: 0.13 * sg, y: 0.05 * hump(0.15, 0.35, 0.55, u), z: lerp(-0.4, 0.3, ss(0.12, 0.5, u)), pitch: lerp(1.1, 0, ss(0.15, 0.5, u)), yaw: 0.2 }, 0.1, ss(0.4, 0.6, u)); m.feet.put(1 - a, 'up', { x: -0.14 * sg, y: 0, z: lerp(-0.5, -0.14, ss(0.1, 0.7, u)), pitch: lerp(1.2, 0.55, ss(0.4, 0.9, u)), yaw: 0.25 }, 0.1, ss(0.35, 0.6, u)); }
  } else {
    // From the seat, the back or the side: roll onto one hand, tuck a shin, swing up over it.
    const rx = from === 'back' ? -1.15 : from === 'side' ? 0 : -0.1; set(p, { rootRX: rx * (1 - ss(0, 0.42, u)), rootRZ: from === 'side' ? -1.45 * sg * (1 - ss(0, 0.5, u)) : -0.38 * sg * hump(0, 0.35, 0.75, u), rootY: low, rootZ: -0.12 * tip, hipRX: lerp(from === 'slide' ? -0.6 : -0.1, 0.5, ss(0.05, 0.5, u)) * (1 - ss(0.6, 1, u)), spRX: 0.42 * hump(0, 0.45, 1, u) + 0.2 * tip, chRY: 0.35 * sg * push, hdRX: -0.2 * hump(0.1, 0.5, 1, u), legSpace: from === 'slide' ? 0 : 1 - ss(0.02, from === 'side' ? 0.55 : 0.35, u), look: ss(0.35, 0.8, u) * 0.85, [`armF${far}`]: 0.9, [`armA${far}`]: 0.5, [`armE${far}`]: 1.1 } as never);
    hand(p, one, 0.44 * sg, y0 + 0.05, -0.3 + 0.2 * u, push); if (u < 0.88) { m.feet.put(1 - a, 'up', { x: -0.16 * sg, y: 0.03 * hump(0, 0.2, 0.4, u), z: lerp(0.5, 0.2, ss(0, 0.6, u)), pitch: lerp(-0.4, 0, ss(0, 0.3, u)), yaw: 0.2 }, from === 'side' ? 0.2 : 0.1, ss(0.25, 0.5, u)); m.feet.put(a, 'up', { x: 0.13 * sg, y: 0.02, z: lerp(0.12, -0.2, ss(0.2, 0.7, u)), pitch: lerp(0.6, 0.75, u), yaw: 0.35 }, from === 'side' ? 0.2 : 0.1, ss(0.35, 0.6, u)); }
  }
}
/** Sent the wrong way. A knock is a stagger; being properly done costs him his ankles, a hand on the floor and some dignity. */
function stumble(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, D = Math.max(1, s.actDur), u = clamp(t / D), done = ss(20, 26, D), w = hump(-0.12, 0.22, 1.12, u), rel = wrapPi(s.actA - m.face), dx = done ? -Math.sin(rel) : M.side * 0.8, dz = done ? Math.cos(rel) : 0.4, sg = dx >= 0 ? 1 : -1, a = t * 0.5 + m.seed * 6, { p } = m; carry(m); face(p, 'shock', ss(0, 0.12, u) * (1 - ss(0.75, 1, u)));
  const dip = hump(0.08, 0.42, 0.95, u) * done; add(p, { hipY: -0.1 * w - 0.3 * dip, hipX: dx * (0.1 * w + 0.16 * dip), hipZ: dz * 0.1 * w - 0.06 * dip, hipRX: 0.16 * w + 0.22 * dip, spRX: 0.2 * w + 0.2 * dip, hipRZ: -dx * (0.18 * w + 0.4 * dip), spRZ: -dx * 0.2 * w + dx * 0.1 * dip, chRY: -sg * 0.35 * dip + 0.25 * Math.cos(a) * w * (1 - done), hdRX: -0.3 * w - 0.2 * dip, hdRZ: dx * 0.3 * dip });
  const o = sg > 0 ? 'L' : 'R', f = sg > 0 ? 'R' : 'L', wheel = Math.sin(a * 1.5); set(p, { [`armA${f}`]: 1.5 + 0.35 * wheel, [`armF${f}`]: -0.5 * wheel, [`armE${f}`]: 0.35, [`armA${o}`]: 1.1 - 0.4 * wheel * (1 - done), [`armF${o}`]: 0.5 * Math.cos(a * 1.5), [`armE${o}`]: 0.4, gripL: 0, gripR: 0 } as never, w);
  hand(p, o, sg * 0.56, floor(m) + 0.05, 0.22 + 0.1 * dz, hump(0.14, 0.42, 0.8, u) * done); m.gait.width = 0.24; m.gait.wide = 0.08 * w;
  if (done && u < 0.62) { m.feet.plantAt(sg > 0 ? 0 : 1, sg * 0.4, 0.12 + 0.12 * dz, 0.5, 0.09, 0, 'lurch'); m.feet.put(sg > 0 ? 1 : 0, 'drag', { x: -sg * lerp(0.2, 0.34, ss(0, 0.4, u)), y: 0.0, z: -0.12 - 0.1 * dip, pitch: 0.7 + 0.3 * dip, yaw: 0.5, roll: -0.5 * dip }, 0.1, 0.8); } // the ankle that went
}

/* ---- bringing it down */
/** Whatever part suits the height: sole, inside, thigh, chest. t counts from contact, negative before; w is how much of it to do. */
function cushion(m: Motion, M: Memo, t: number, foot: number) {
  const { p } = m; if (t <= 0 || !M.con) { M.at = m.ahead(Math.max(0, -t)); M.con = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 }; } const [x, y, z] = t > 0 ? [m.bx, m.by, m.bz] : M.at, w = ss(-8, 0, t) * (1 - ss(2, 9, t)) * ss(1.3, 0.95, Math.hypot(x, z)), side = foot ? -1 : 1; face(p, 'focus', w); p[PK.look] = lerp(p[PK.look], 1, w);
  // Settle on a part and stay with it: the forecast wobbles, he should not.
  // The chest only for what falls on it; a high ball in front or out to the side is picked out of the air with the foot.
  const own = (k: string) => (M.kind === k ? 0.12 : -0.04), r = Math.hypot(x, z), kind = y > 0.98 - own('chest') && (r < 0.5 + own('chest') || y > 1.5) ? 'chest' : y > 0.62 - own('thigh') && y < 1.05 && r < 0.5 + own('thigh') ? 'thigh' : 'foot'; M.kind = kind; M.plan = M.plan && 'take' + kind;
  if (kind === 'chest') { const give = ss(0, 4, t); add(p, { hipRX: -0.1 * w, spRX: (-0.34 + 0.3 * give) * w, chRX: (-0.32 + 0.34 * give) * w, hdRX: 0.35 * w, hipZ: clamp(z - m.R - 0.2, -0.3, 0.3) * w, hipX: clamp(x, -0.35, 0.35) * w, hipY: clamp(y - 1.3, -0.25, 0.1) * w, armAL: 0.9 * w, armAR: 0.9 * w, armFL: -0.3 * w, armFR: -0.3 * w }); return; }
  add(p, { hipY: -0.06 * w, spRX: 0.12 * w, hipRZ: 0.12 * side * w, armAL: 0.32 * w, armAR: 0.32 * w, armEL: 0.25 * w, armER: 0.25 * w, armFL: 0.15 * w, armFR: 0.15 * w, chRY: 0.15 * side * w }); if (t < -5 || t > 5 || Math.hypot(x, z) > 1.15) return;
  if (kind === 'thigh') { m.feet.put(foot, 'thigh', { x: clamp(x, -0.3, 0.3), y: clamp(y - 0.42, 0.2, 0.5), z: clamp(z - 0.1, -0.05, 0.3), pitch: 0.5, yaw: 0.05 }, 0.07); add(p, { hipX: clamp(x - side * 0.09, -0.25, 0.25) * 0.7 * w, hipZ: clamp(z - 0.38, -0.25, 0.3) * w }); return; }
  const high = ss(0.55, 1.15, y) * w; if (high > 0) add(p, { hipRX: -0.3 * high, spRX: -0.12 * high, hdRX: 0.3 * high, armAL: 0.35 * high, armAR: 0.35 * high, hipRY: -side * 0.2 * high });
  const slow = m.speed < 3.4 && y < 0.3, f = slow ? touchAt(m, foot, 'sole', [x, y, z], -0.42, 0.1) : touchAt(m, foot, 'inside', [x, y, z], -0.05, 1.0); m.feet.put(foot, slow ? 'sole' : 'inside', f, 0.075); stretch(m, foot, f, ss(-6, 0, t) * (1 - ss(1, 6, t)), high ? 0.02 : 0.08);
}

/** On the move or on the spot. Two thresholds, so a man drifting to a halt does not sit down and stand up again; each stop starts the performance afresh. */
function onMove(m: Motion, M: Memo, t: number, go: number, stop: number) {
  const walk = m.speed > (M.kind === 'walk' ? stop : go); if (!walk && M.kind === 'walk') M.start = t; M.kind = walk ? 'walk' : 'pose'; M.plan = M.kind; return walk;
}

/* ---- keeper */
const DIVE: Clip = { // to his right; the left version mirrors. Sink on to the near leg, drive off it, then one long line from the gloves to the boot that pushed; hands, shoulder and hip take the floor; he rolls up on to an elbow.
  rootRZ: [0, 0.08, 3, 0.4, 6, 0.86, 10, 1.22, 16, 1.4, 24, 1.52, 34, 1.44, 44, 1.28], hipY: [0, -0.2, 2, -0.24, 5, -0.04, 7, 0, 44, 0], spRZ: [0, -0.14, 3, 0.16, 7, 0.2, 13, 0.05, 20, -0.16, 27, -0.05, 36, -0.16, 44, -0.3], chRZ: [0, -0.1, 4, 0.14, 9, 0.14, 15, 0.02, 21, -0.14, 28, 0, 44, -0.16],
  hipRX: [0, 0.3, 6, 0.02, 14, -0.12, 24, 0.0, 34, 0.3, 44, 0.45], spRX: [0, 0.2, 7, -0.14, 14, -0.16, 24, 0.04, 34, 0.26, 44, 0.36], chRX: [0, 0.05, 7, -0.12, 14, -0.1, 28, 0.12, 44, 0.2], chRY: [0, 0, 6, 0.2, 14, 0.12, 30, 0, 44, -0.15], hipRY: [0, 0, 6, 0.24, 14, 0.12, 24, 0, 44, 0], hdRZ: [0, -0.1, 6, -0.3, 14, -0.38, 24, -0.34, 44, -0.3], legSpace: [0, 0, 5, 0.1, 9, 1, 44, 1], look: [0, 0.9, 20, 0.8, 44, 0.7],
  armFR: [0, 0.4, 3, 1.5, 6, 2.7, 9, 2.95, 24, 2.9, 32, 2.3, 44, 1.5], armFL: [0, 0.3, 3, 1.0, 7, 2.5, 10, 2.9, 24, 2.8, 32, 1.9, 44, 1.2], armAR: [0, 0.6, 6, 0.1, 24, 0.06, 44, 0.35], armAL: [0, 0.7, 7, 0.0, 24, 0.0, 44, 0.3], armER: [0, 1.2, 3, 0.7, 6, 0.1, 20, 0.08, 25, 0.35, 34, 1.0, 44, 1.6], armEL: [0, 1.2, 3, 0.9, 8, 0.12, 20, 0.12, 26, 0.5, 34, 1.1, 44, 1.4], armCL: [0, 0, 7, 0.3, 24, 0.2, 34, 0, 44, 0], armCR: [0, 0, 6, 0.35, 24, 0.2, 34, 0, 44, 0], armWL: [0, 0.6, 44, 0.6], armWR: [0, 0.6, 44, 0.6], gripL: [0, 0, 24, 0.05, 44, 0.2], gripR: [0, 0, 24, 0.05, 44, 0.2], armTL: [0, 0.3, 7, 0, 44, 0], armTR: [0, 0.3, 7, 0, 44, 0],
};
/** Gloves to the ball, wherever this body is pointing. fists: too hot to hold. */
function gloves(m: Motion, w: number, fists = false) { const { p } = m, d = Math.hypot(m.bx, m.by - 1.1, m.bz); if (d > 1.7) return 0; const k = w * ss(1.7, 1.15, d), g = m.R + (fists ? 0.1 : 0.045), l = Math.hypot(m.bx, m.bz) || 1; hand(p, 'L', m.bx + 0.1, m.by - (fists ? 0.02 : 0.05), m.bz - (m.bz / l) * g * 0.6 - 0.04, k); hand(p, 'R', m.bx - 0.1, m.by - (fists ? 0.02 : 0.05), m.bz - (m.bz / l) * g * 0.6 - 0.04, k); if (fists) set(p, { gripL: 1, gripR: 1 }, k); return k; }
/** He goes for the ball until he has touched it or it is past him; from then on the hands belong to him again. M.roll is the tick he let go. */
function chase(m: Motion, s: PlayerState, M: Memo, last: number) {
  if (s.actT < 2) M.roll = 0; if (!M.roll && (s.noBall > 0 || s.actT >= last || s.actT > 5 && (m.bz < 0.02 || Math.hypot(m.bx, m.by - 1.1, m.bz) > 2.3))) M.roll = Math.max(1, s.actT); return M.roll ? 1 - ss(0, 5, s.actT - M.roll) : 1;
}
function dive(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, R = s.act === Act.KeeperDiveR ? 1 : 0, sg = R ? -1 : 1, p = m.p, g = m.airborne; carry(m); clip(p, DIVE, t, R, 1); face(p, t < 18 ? 'effort' : 'haughty', 0.8);
  // Height of the pelvis over the floor: off the leg, along with the leap, then down on to the side of the hip, with a little give and a slide.
  const down = ss(9, 23, t) * (1 - ss(0.02, 0.4, g)), up = lerp(m.hipH, 0.6, ss(2, 11, t)) + g * lerp(1, 0.62, ss(4, 12, t)), lie = 0.165 + 0.03 * hump(23, 27, 32, t); p[PK.rootY] = lerp(up, lie, down) - m.hipH - g; p[PK.rootRZ] *= lerp(lerp(0.84, 1, clamp(s.actA)), 1, down);
  // The near boot stays where it is while he goes over it, and is the last thing to leave.
  if (t < 7) m.feet.plantAt(R, 0.3 * sg, 0.04, 0.6, 0.05, keys(t, [0, 0, 3, 0.3, 7, 1.15]), 'drive'); else m.feet.put(R, 'dive', { x: 0.09 * sg, y: keys(t, [7, 0.0, 12, 0.02, 24, 0.05, 32, 0.12, 44, 0.3]), z: keys(t, [7, -0.1, 13, -0.14, 24, -0.04, 34, 0.12, 44, 0.3]), pitch: keys(t, [7, 1.15, 16, 1.1, 28, 0.7, 44, 0.3]) }, 0.07);
  m.feet.put(1 - R, 'dive', { x: 0.11 * -sg, y: keys(t, [0, 0.03, 3, 0.14, 7, 0.36, 12, 0.3, 18, 0.1, 24, 0.12, 27, 0.2, 34, 0.14, 44, 0.32]), z: keys(t, [0, 0, 3, 0.1, 7, 0.32, 12, 0.24, 18, -0.02, 24, -0.04, 34, 0.2, 44, 0.42]), pitch: keys(t, [0, 0.4, 7, 0.7, 18, 1.05, 30, 0.7, 44, 0.3]) }, 0.07);
  const w = gloves(m, ss(2, 6, t) * chase(m, s, M, 26)), y0 = floor(m);
  // The floor, once he is on it: the lower arm along it, the upper hand slapping down in front of the face.
  const flat = down * ss(19, 24, t) * (1 - w); if (flat > 0) { const X = (k: number) => sg * k, tuck = ss(28, 42, t); hand(p, R ? 'R' : 'L', X(lerp(m.hipH * 1.12, 0.62, tuck)), y0 + 0.07, lerp(0.14, 0.34, tuck), flat); hand(p, R ? 'L' : 'R', X(lerp(m.hipH * 0.98, 0.5, tuck)), y0 + lerp(0.13, 0.06, tuck), lerp(0.2, 0.42, tuck), flat); }
}
function keeperJump(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, hot = M.charge > 16, up = ss(0, 5, t) * ss(25, 17, t), p = m.p, sg = m.bx < 0 ? -1 : 1, far = sg > 0 ? 'R' : 'L', reach = ss(0.15, 0.45, Math.abs(m.bx)) * up; carry(m); face(p, 'effort', 0.6);
  // Arms thrown from below, chest open, one knee up for height and one leg long; then down through the knees with the arms coming in.
  set(p, { armFL: keys(t, [0, -0.5, 2, 0.6, 5, 2.85, 16, 2.75, 22, 1.4, 26, 0.6]), armFR: keys(t, [0, -0.5, 2, 0.7, 5.5, 2.85, 16, 2.7, 22, 1.3, 26, 0.6]), armAL: 0.14, armAR: 0.14, armEL: keys(t, [0, 0.5, 5, 0.12, 15, 0.2, 21, 1.2, 26, 1.0]), armER: keys(t, [0, 0.5, 5, 0.12, 15, 0.25, 21, 1.3, 26, 1.0]), armCL: 0.3 * up, armCR: 0.3 * up, gripL: 0, gripR: 0 }, ss(0, 2, t) * ss(29, 24, t));
  add(p, { hipY: -0.12 * hump(-2, 0.5, 4, t) - 0.26 * hump(17, 21, 29, t) * (1 - ss(0, 0.2, m.airborne)), spRX: -0.18 * up + 0.3 * hump(16, 21, 28, t), chRX: -0.15 * up, hdRX: -0.4 * up, hipRX: 0.2 * hump(16, 21, 28, t), rootRZ: -0.24 * sg * reach, spRZ: -0.16 * sg * reach, chRY: 0.2 * sg * reach }); set(p, { [`armA${far}`]: 0.5, [`armE${far}`]: 0.6 } as never, reach * 0.4);
  if (m.airborne > 0.03) { const k = ss(18, 11, t), a = sg > 0 ? 1 : 0; m.feet.put(1 - a, 'kj', { x: 0.11 * (a ? 1 : -1), y: 0.02, z: -0.12 * k, pitch: 1.0 }, 0.06); m.feet.put(a, 'kj', { x: -0.13 * (a ? 1 : -1), y: 0.42 * k + 0.03, z: 0.3 * k, pitch: lerp(0.7, 0.45, k) }, 0.08); }
  gloves(m, up * chase(m, s, M, 22), hot);
}
function keeperCatch(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT, low = M.pick === 2 ? 1 : 0, give = hump(-1, 4, 15, t), sink = low * (1 - ss(5, 17, t)), p = m.p, scan = Math.sin((t - 16) * 0.1) * ss(16, 26, t), idle = ss(12, 24, t); carry(m); face(p, 'haughty');
  add(p, { spRX: 0.3 * give + 0.35 * sink + 0.05 * idle, chRX: 0.16 * give, hipRX: 0.12 * give + 0.4 * sink, hipY: -0.13 * give - 0.42 * sink - 0.035 * idle, hipX: 0.03 * scan, hipRZ: -0.04 * scan, chRY: 0.3 * scan, hdRY: 0.55 * scan, hdRX: 0.35 * give - 0.08 * idle }); set(p, { armFL: 0.25, armFR: 0.25, armAL: 0.42, armAR: 0.42, armTL: 0.3, armTR: 0.3, armEL: 1.6, armER: 1.6, armCL: 0.14 * give, armCR: 0.14 * give, armWL: 0.5, armWR: 0.5, gripL: 0.15, gripR: 0.15 }, 1); clasp(m, ss(-3, 2, t)); p[PK.look] = lerp(0.95, 0.15, ss(8, 18, t)); m.gait.width = lerp(0.17, 0.25, sink); m.gait.stagger = 0.06;
}
/** Both hands round it: heels of the hands behind and below, as taught. */
function clasp(m: Motion, w: number) { const r = m.R + 0.015; hand(m.p, 'L', m.bx + r * 0.86, m.by - 0.05, m.bz - 0.1, w); hand(m.p, 'R', m.bx - r * 0.86, m.by - 0.05, m.bz - 0.1, w); }
const THROW: Clip = { // the ball stays in the crook of the hands until the 7th tick; the body does the winding up
  hipRY: [0, 0, 3, -0.42, 5, -0.4, 8, 0.3, 14, 0.42, 24, 0], chRY: [0, 0, 3, -0.4, 5, -0.36, 8, 0.3, 14, 0.42, 24, 0], hipRX: [0, 0.05, 4, -0.08, 8, 0.24, 14, 0.34, 24, 0.03], hipY: [0, -0.02, 4, -0.1, 8, -0.13, 14, -0.18, 24, -0.02], spRX: [0, 0, 4, -0.12, 8, 0.2, 13, 0.26, 24, 0.03], hipZ: [0, 0, 4, -0.08, 9, 0.14, 16, 0.12, 24, 0], hdRY: [0, 0, 4, 0.7, 8, -0.4, 16, -0.4, 24, 0],
  armFR: [0, 0.3, 6, 0.8, 8, 1.6, 11, 1.75, 16, 0.9, 24, 0.1], armAR: [0, 0.2, 6, 0.4, 9, 0.1, 24, 0.2], armER: [0, 1.4, 6, 1.1, 8.5, 0.1, 13, 0.15, 24, 0.4], armWR: [0, 0.4, 9, 0.9, 24, 0], gripR: [0, 0.2, 7, 0, 24, 0.3], armFL: [0, 0.3, 5, 0.9, 9, 0.2, 13, -0.6, 24, 0], armAL: [0, 0.2, 8, 0.7, 14, 0.6, 24, 0.2], armEL: [0, 1.3, 8, 0.8, 24, 0.4] };
function keeperThrow(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT; carry(m); clip(m.p, THROW, t); face(m.p, 'haughty'); if (t < 7) clasp(m, 1); if (t < 18) { m.feet.put(0, 'lunge', { x: 0.13, y: 0.1 * hump(1, 4, 7.5, t), z: keys(t, [0, 0.1, 7, 0.46, 18, 0.44]), pitch: -0.25 * hump(3, 6, 9, t) }, 0.07, ss(5, 8, t)); m.feet.plantAt(1, -0.14, -0.16, 0.5, 0.07, keys(t, [0, 0, 6, 0.2, 10, 0.95, 18, 0.8]), 'back'); } void M;
}
/** Tea break: saucer at the breastbone, cup up for a sip every few seconds, eyes elsewhere. 0..1 = how high the cup is. */
export const sip = (t: number) => { const u = t % 4.2; return ss(1.0, 1.65, u) * (1 - ss(2.7, 3.35, u)); };
export function tea(m: Motion, t: number) {
  const k = sip(t), lap = Math.floor(t / 4.2), u = t % 4.2, { p } = m; m.tea = t; butler(m); set(p, { hIL: 0, armFL: 0.42, armAL: 0.06, armTL: -0.42, armEL: 1.42, armWL: 1.6, armHL: -0.2, gripL: 0.12, armFR: lerp(0.5, 0.98, k), armAR: lerp(0.1, 0.42, k), armTR: lerp(-0.42, -0.24, k), armER: lerp(1.5, 2.2, k), armWR: 0.2, armHR: 0, gripR: 0.72, pointR: 0.55 * k, hdRX: lerp(-0.02, -0.22, k), look: 0.12 * (1 - k), gazeY: -0.05 }); face(p, 'haughty'); p[PK.squint] = lerp(0.55, 1.6, k); p[PK.pout] = 0.3 + 0.7 * k;
  // Between sips: a satisfied rock on the heels, or a slow look at whoever is making that noise.
  const after = ss(3.35, 3.6, u) * (1 - ss(4.0, 4.2, u)) + ss(0.1, 0.3, u) * (1 - ss(0.7, 1.0, u)); add(p, { chRX: -0.07 * after, hipY: 0.012 * after }); if (lap % 2) { add(p, { hdRY: 0.7 * after, hdRX: 0.08 * after }); p[PK.look] = 0; } else { p[PK.smile] += 0.7 * after; add(p, { hdRZ: 0.12 * after }); }
}
function wallRun(m: Motion, s: PlayerState) {
  const t = s.actT, sg = s.foot ? -1 : 1, up = ss(1, 6, t) * (1 - ss(21, 28, t)), { p } = m; carry(m); face(p, 'joy', 0.8); add(p, { rootRZ: sg * 0.62 * up, spRZ: -sg * 0.22 * up, hdRZ: -sg * 0.3 * up, hipRX: 0.12 * up }); set(p, { armAL: 1.3, armAR: 1.3, armFL: 0.2, armFR: 0.2, armEL: 0.4, armER: 0.4, gripL: 0, gripR: 0 }, 0.9 * up);
  if (t < 23) for (const i of [0, 1]) { const w = (t - (i === s.foot ? 2 : 8)) / 12, u = w - Math.floor(w), on = u < 0.55, a = on ? u / 0.55 : (u - 0.55) / 0.45; m.feet.put(i, 'wall', { x: sg * lerp(0.1, i === s.foot ? 0.42 : 0.3, up), y: on ? 0.2 : 0.2 + 0.24 * Math.sin(Math.PI * a), z: on ? lerp(0.36, -0.36, a) : lerp(-0.36, 0.36, ss(0, 1, a)), pitch: on ? 0.7 * a : 0.9 * (1 - a), roll: 0.4 * up }, 0.09); }
}
/** Which way he means to go decides who is really being tackled; the rest is legs. */
export function perform(m: Motion, s: PlayerState, M: Memo, name: string, headY: number, dir: number) {
  M.plan = '';
  if (s.act === Act.KeeperDiveL || s.act === Act.KeeperDiveR) { M.dived = s.actT + 1; M.dive = s.act; }
  else if (M.dived && (s.act === Act.Dejected || s.act === Act.Celebrate)) { // the goal is given while he is still in the air: he lands and gets up before he has feelings about it
    const t = M.dived + s.actT; if (t < 44) return dive(m, { ...s, act: M.dive, actT: t, noBall: 1 }, M);
    if (t < 70) { M.pick = 2; M.side = M.dive === Act.KeeperDiveR ? -1 : 1; return getUp(m, { ...s, act: Act.GetUp, actT: t - 44, actDur: 26 }, M); } M.start = Math.max(M.start, 70 - M.dived);
  } else M.dived = 0;
  switch (s.act) {
    case Act.Pass: case Act.Lob: case Act.Shoot: return kick(m, s, M);
    case Act.Volley: case Act.Bicycle: return firstTime(m, s, M, headY);
    case Act.Header: return header(m, M, s.actT - 4, headY);
    case Act.FullSend: return fullSend(m, s, M);
    case Act.Tackle: return tackle(m, s, M);
    case Act.Slide: return slide(m, s);
    case Act.Stumble: return stumble(m, s, M);
    case Act.Fall: return fall(m, s, M);
    case Act.GetUp: return getUp(m, s, M);
    case Act.Skill: return skill(m, s, M);
    case Act.Trap: carry(m); return cushion(m, M, s.actT + 1, M.foot);
    case Act.Shove: return shove(m, s);
    case Act.KeeperReady: return keeperReady(m, M.root, s.react);
    case Act.KeeperDiveL: case Act.KeeperDiveR: return dive(m, s, M);
    case Act.KeeperJump: return keeperJump(m, s, M);
    case Act.KeeperCatch: return keeperCatch(m, s, M);
    case Act.KeeperThrow: return keeperThrow(m, s, M);
    case Act.KeeperTea: if (m.speed > 0.5) return butler(m); return tea(m, s.actT / 60);
    case Act.Celebrate: if (onMove(m, M, s.actT, 1.2, 0.9)) return victoryRun(m); return celebrate(m, name, (s.actT - M.start) / 60);
    case Act.Dejected: { const walk = onMove(m, M, s.actT, 0.35, 0.2); return dejected(m, (s.actT - M.start) / 60, walk); }
    case Act.Emote: return emote(m, m.seed > 0.66 ? 'wave' : m.seed > 0.33 ? 'taunt' : 'shrug', s.actT / 60);
    case Act.WallRun: return wallRun(m, s);
    default: {
      if (!m.has && windup(m, s, M, headY, dir)) return; carry(m);
      if (m.airborne > 0.07) { M.plan = 'air'; m.feet.put(0, 'fall', { x: 0.13, y: -Math.min(0.05, m.airborne * 0.4), z: 0.06, pitch: 0.75, yaw: 0.1 }, 0.12); m.feet.put(1, 'fall', { x: -0.13, y: 0, z: 0.13, pitch: 0.65, yaw: 0.1 }, 0.12); add(m.p, { armAL: 0.45, armAR: 0.45, armFL: 0.2, armFR: 0.2 }); return; } // coming down: toes feel for the floor if (!m.has) M.con = null;
      if (s.chargeBtn && m.has) { if (s.charge < 0.08) M.foot = s.foot; coil(m, 0.3 + 0.7 * s.charge, M.foot, s.chargeBtn === BTN.SHOOT); } else if (m.guard > 0.01) jockey(m, m.guard);
      if (!m.has && s.meetT > 0 && s.meetT <= 9 && m.hold < 0.5) { if (s.meetT > 6) M.foot = -m.ahead(s.meetT - 1)[0] > 0 ? 1 : 0; M.plan = 'take'; cushion(m, M, 1 - s.meetT, M.foot); } else M.kind = '';
    }
  }
}
