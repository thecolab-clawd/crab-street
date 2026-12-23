// Everything that hits the ball. Time is in ticks from contact: 0 is the last picture before the ball leaves, so that is where the foot must be on it.
import { Act, BTN, type PlayerState } from '../../shared/types.ts';
import { CONTACT } from '../../shared/sim/tune.ts';
import { PK, add, clamp, hump, keys, lerp, mirrorClip, over, playClip, set, snap, ss, wrapPi, type Clip } from './pose.ts';
import { carry, clip, coil, face, hand, stretch, touchAt, type Motion } from './motion.ts';
import type { Surface } from './contact.ts';
import type { FootPose } from './feet.ts';

/** Memory that outlives a frame but not an act. */
export interface Memo { act: Act; skill: number; start: number; at: [number, number, number]; con: FootPose | null; struck: boolean; back: boolean; handed: boolean; side: number; pick: number; kind: string; charge: number; root: number; seen: number; roll: number; foot: number; plan: string; /** Ticks into a dive, and which dive, for as long as nothing else has happened since. */ dived: number; dive: Act }
export const newMemo = (): Memo => ({ act: Act.Run, skill: -1, start: 0, at: [0, 0.13, 0.5], con: null, struck: false, back: false, handed: false, side: 1, pick: 0, kind: '', charge: 0, root: 0, seen: 0, roll: 0, foot: 0, plan: '', dived: 0, dive: Act.KeeperDiveL });

type P3 = [number, number, number];
/** Written for the right foot; x is to the left. thru is measured from the ball along the way it is going. back and high are measured from the kicking hip in leg lengths ([across, down, ahead]), so a long leg swings long: 1 is a straight leg. */
interface Kick { s: Surface; back: P3; thru: P3; high: P3; pitch: number[]; yaw: number; roll?: number; plant: [number, number]; from: number; done: number; body: Clip; air?: number; lean?: number }
const T = (c: Clip, k: number, by = 1): Clip => Object.fromEntries(Object.entries(c).map(([n, v]) => [n, v!.map((q, i) => (i & 1 ? q * k : q * by))])) as Clip;
/** Laces through it. Hip leads, thigh, then the shin whips; the far arm goes back with the leg and comes across as it goes through. */
const POWER: Clip = {
  hipRY: [-7, -0.2, -3, -0.62, -1.2, -0.42, 0, -0.02, 3, 0.52, 7, 0.62, 13, 0.42, 20, 0], spRY: [-7, 0.05, -2, 0.2, 0, 0.1, 5, -0.26, 13, -0.15, 20, 0], chRY: [-7, 0.2, -2, 0.56, 0, 0.2, 4, -0.5, 9, -0.52, 20, 0], hipRX: [-7, 0.12, -3, 0.24, 0, 0.08, 3, -0.08, 8, -0.16, 14, -0.04, 20, 0.04], spRX: [-7, 0, -2.5, -0.2, 0, 0.16, 3, 0.36, 8, 0.36, 14, 0.18, 20, 0.04], chRX: [-7, 0, -2.5, -0.2, 0, 0.14, 4, 0.34, 9, 0.24, 20, 0],
  hipRZ: [-7, 0, -2, -0.16, 0, -0.26, 5, -0.2, 12, -0.08, 20, 0], hipY: [-7, -0.05, -2, -0.12, 0, -0.13, 4, -0.05, 8, 0.0, 14, -0.07, 20, -0.04], hipX: [-7, 0, -1, 0.06, 5, 0.05, 20, 0], hipZ: [-7, -0.02, -2, -0.05, 0, 0.02, 5, 0.09, 20, 0], hdRX: [-7, 0.1, 0, 0.26, 3, 0.2, 9, -0.2, 20, 0],
  armFL: [-7, 0.1, -2.5, -0.45, 0, 0.1, 3, 0.95, 8, 1.2, 14, 0.6, 20, 0.1], armAL: [-7, 0.6, -2.5, 1.25, 0, 1.05, 4, 0.55, 9, 0.2, 20, 0.25], armEL: [-7, 0.6, -2, 0.25, 1, 0.3, 6, 1.0, 20, 0.6], armTL: [-7, 0.3, -2, 0.3, 6, -0.5, 20, 0], armFR: [-7, 0, -3, 0.35, 0, -0.25, 3, -0.9, 9, -1.05, 20, 0], armAR: [-7, 0.4, -2, 0.5, 4, 0.7, 10, 0.75, 20, 0.25], armER: [-7, 0.9, -2, 0.9, 3, 0.35, 10, 0.3, 20, 0.5], gripL: [-7, 0.1, 10, 0.05, 20, 0.3], gripR: [-7, 0.6, 12, 0.5, 20, 0.3], armCL: [-3, 0.1, 6, 0, 20, 0],
};
/** Opened right up, wrapped round it, leaning away: the leg finishes high across the body and stays there to be admired. */
const CURL: Clip = {
  hipRY: [-7, -0.3, -2.5, -0.75, 0, -0.42, 4, 0.2, 9, 0.42, 14, 0.3, 21, 0], chRY: [-7, 0.2, -2, 0.62, 0, 0.42, 5, -0.3, 11, -0.42, 21, 0], spRY: [-7, 0, 0, 0.14, 7, -0.14, 21, 0], hipRX: [-7, 0.1, 0, -0.06, 6, -0.22, 13, -0.14, 21, 0.04], spRX: [-7, 0, -2, -0.12, 2, 0.02, 9, 0.12, 21, 0.04], chRX: [-7, 0, 0, -0.06, 21, 0], hipRZ: [-7, 0, 0, -0.36, 7, -0.4, 13, -0.2, 21, 0], spRZ: [-7, 0, 0, 0.14, 8, 0.2, 21, 0], hipY: [-7, -0.05, 0, -0.09, 8, 0.0, 14, -0.04, 21, -0.04], hipX: [-7, 0, 0, 0.12, 9, 0.13, 21, 0], hdRX: [-7, 0.1, 0, 0.2, 6, -0.05, 21, 0], hdRZ: [-7, 0, 0, 0.12, 9, 0.18, 21, 0],
  armFL: [-7, 0.2, -2, -0.15, 4, 0.5, 12, 0.45, 21, 0.1], armAL: [-7, 0.7, -1, 1.25, 5, 1.1, 12, 0.9, 21, 0.25], armEL: [-7, 0.5, 0, 0.2, 12, 0.3, 21, 0.6], armHL: [-7, 0, 0, -0.5, 12, -0.6, 21, 0], armFR: [-7, 0, 0, -0.2, 6, -0.6, 12, -0.55, 21, 0], armAR: [-7, 0.4, 0, 0.6, 6, 0.95, 13, 0.85, 21, 0.25], armER: [-7, 0.7, 5, 0.3, 21, 0.5], gripL: [-7, 0.1, 21, 0.2], gripR: [-7, 0.2, 21, 0.25],
};
const STAB: Clip = { hipRY: [-3, -0.15, 0, 0.25, 4, 0.3, 10, 0], chRY: [-3, 0.2, 0, -0.1, 5, -0.25, 10, 0], hipY: [-3, -0.12, 0, -0.12, 10, -0.04], hipRX: [-3, 0.16, 0, -0.04, 5, -0.05, 10, 0.03], spRX: [-3, 0.1, 0, 0.2, 10, 0.04], armAL: [-3, 0.6, 1, 0.9, 10, 0.3], armFL: [-3, -0.2, 1, 0.5, 10, 0.05], armAR: [-3, 0.5, 1, 0.6, 10, 0.3], armFR: [-3, 0.2, 1, -0.5, 10, 0], armEL: [-3, 0.6, 10, 0.6], armER: [-3, 0.8, 10, 0.6] };
const PUSH: Clip = { hipRY: [-4, -0.3, -1, -0.46, 0, -0.3, 3, 0.06, 8, 0.12, 13, 0], chRY: [-4, 0.2, -1, 0.42, 0, 0.3, 4, -0.16, 9, -0.12, 13, 0], hipRX: [-4, 0.1, 0, 0.06, 4, -0.08, 13, 0.04], spRX: [-4, 0.08, 0, 0.12, 5, 0.18, 13, 0.04], hipRZ: [-4, 0, 0, -0.14, 5, -0.13, 13, 0], hipY: [-4, -0.05, 0, -0.095, 6, -0.05, 13, -0.04], hipX: [-4, 0, 0, 0.05, 8, 0.04, 13, 0], hdRX: [-4, 0.1, 0, 0.18, 4, 0, 13, 0], armFL: [-4, 0.1, -1, -0.1, 3, 0.55, 8, 0.45, 13, 0.1], armAL: [-4, 0.5, 0, 0.95, 6, 0.6, 13, 0.25], armEL: [-4, 0.7, 0, 0.45, 13, 0.6], armFR: [-4, 0.1, 0, -0.1, 4, -0.55, 13, 0], armAR: [-4, 0.4, 4, 0.55, 13, 0.25], armER: [-4, 0.9, 4, 0.55, 13, 0.6], gripL: [-4, 0.15, 13, 0.25] };
const CHIP: Clip = { ...T(POWER, 0.7, 0.85), spRX: [-5, 0, -1, -0.16, 1, -0.1, 7, -0.28, 17, 0.02], chRX: [-5, 0, 0, -0.14, 7, -0.2, 17, 0], hipRX: [-5, 0.05, 0, -0.16, 6, -0.26, 17, 0.03], hdRX: [-5, 0.1, 0, 0.3, 7, -0.05, 17, 0] };

const K: Record<string, Kick> = {
  power: { s: 'laces', back: [-0.02, 0.44, -0.6], thru: [0.03, 0.14, 0.58], high: [0.2, 0.1, 1.16], pitch: [-5, 1.0, -2.2, 1.9, 0, 0.72, 2, 0.5, 6, -0.45, 11, -0.3, 17, 0.2], yaw: 0.06, plant: [0.23, -0.05], from: -4, done: 11, body: POWER, air: 0.09 },
  driven: { s: 'laces', back: [-0.02, 0.5, -0.58], thru: [0.03, 0.08, 0.56], high: [0.12, 0.42, 1.02], pitch: [-5, 1.0, -2.2, 1.8, 0, 0.8, 2, 0.65, 7, 0.0, 12, 0.1], yaw: 0.05, plant: [0.22, 0.02], from: -4, done: 10, body: { ...POWER, spRX: [-7, 0, -2, -0.08, 0, 0.3, 4, 0.5, 9, 0.42, 20, 0.04], hipRX: [-7, 0.12, 0, 0.16, 5, 0.02, 20, 0.04], hipY: [-7, -0.05, 0, -0.13, 6, -0.1, 20, -0.04] } },
  finesse: { s: 'inside', back: [-0.26, 0.52, -0.5], thru: [0.16, 0.18, 0.5], high: [0.44, 0.28, 1.0], pitch: [-5, 0.7, -2, 1.1, 0, 0.12, 4, 0.05, 12, 0.1], yaw: 0.8, roll: -0.12, plant: [0.24, -0.08], from: -4, done: 12, body: CURL },
  poke: { s: 'toe', back: [0, 0.82, -0.16], thru: [0, 0.1, 0.18], high: [0, 0.76, 0.58], pitch: [-4, 0.5, -1.5, 0.75, 0, -0.08, 3, -0.18, 8, 0], yaw: 0, plant: [0.19, -0.16], from: -3, done: 6, body: STAB },
  pass: { s: 'inside', back: [-0.1, 0.72, -0.4], thru: [0.05, 0.08, 0.28], high: [0.14, 0.64, 0.84], pitch: [-4, 0.4, -1, 0.35, 0, 0.0, 5, -0.12, 11, 0], yaw: 1.15, plant: [0.22, -0.05], from: -3, done: 8, body: PUSH },
  zip: { s: 'inside', back: [-0.12, 0.58, -0.52], thru: [0.08, 0.1, 0.48], high: [0.24, 0.48, 0.98], pitch: [-4, 0.6, -1, 0.7, 0, 0.0, 5, -0.12, 11, 0], yaw: 1.05, plant: [0.22, -0.05], from: -3, done: 10, body: T(PUSH, 1.45) },
  chip: { s: 'toe', back: [-0.04, 0.58, -0.46], thru: [0.02, 0.2, 0.42], high: [0.06, 0.5, 0.96], pitch: [-4, 0.9, -1.4, 0.9, 0, -0.18, 3, -0.6, 8, -0.45, 14, 0], yaw: 0.22, plant: [0.22, -0.12], from: -3, done: 12, body: CHIP },
};
/** What the player is really doing with that button. */
function shape(m: Motion, s: PlayerState, M: Memo): string {
  if (s.act === Act.Pass) return M.charge > 0.55 ? 'zip' : 'pass'; if (s.act === Act.Lob) return 'chip';
  if (s.input.buttons & BTN.CLOSE) return 'finesse'; if (s.input.buttons & BTN.SPRINT) return 'driven'; return M.charge < 0.09 && m.speed < 3 ? 'poke' : 'power';
}
/** One kick, t ticks from contact, with foot i. Follows the ball until it is struck. */
function swing(m: Motion, s: PlayerState, M: Memo, k: Kick, t: number, i: number, force = 1) {
  const { feet, p } = m, L = 1 - i, sg = i ? 1 : -1, rel = clamp(wrapPi(s.actA - m.face), -1.1, 1.1);
  if (t <= 0 || !M.con) { M.at = m.ahead(Math.max(0, -t)); const [x, y, z] = M.at, v = k === K.power && y > 0.36 ? ss(0.4, 1.0, y) : 0; M.roll = v; M.con = touchAt(m, i, k.s, [clamp(x, -0.75, 0.75), clamp(y, m.R, 1.45), clamp(z, 0.02, 0.98)], lerp(keys(0, k.pitch), 0.3, v), lerp(k.yaw - rel * sg * 0.35, 1.25, v), lerp(k.roll ?? 0, 1.15, v)); }
  const c = M.con, v = M.roll, dx = -Math.sin(rel), dz = Math.cos(rel), D = k.done, from = (x: number, z: number, o: P3, y: number): P3 => [x + dz * o[0] * sg + dx * o[2], y, z + dz * o[2] - dx * o[0] * sg], up = c.y, leg = (o: P3): P3 => { const q: P3 = [o[0] * m.leg, o[1] * m.leg, o[2] * m.leg]; return from(-m.hipW * sg, 0, q, m.hipH - 0.08 - q[1] - 0.05); };
  const B = leg([k.back[0] - v * 0.35, k.back[1], k.back[2]]), G = from(c.x, c.z, k.thru, up * 0.9 + k.thru[1] * force), H = leg([k.high[0], lerp(0.95, k.high[1], force), k.high[2]]), pos = [c.x, c.y, c.z], rest = [-0.12 * sg, 0.09, -0.12], tr = (n: number) => keys(t, [-7, rest[n], -2.1, B[n], 0, pos[n], 1.7, G[n], D * 0.5, H[n], D * 0.62, H[n], D + 3, n === 1 ? 0.12 : lerp(H[n], n === 2 ? 0.22 : -0.1 * sg, 0.6)]);
  B[1] = Math.max(B[1], up * 0.75); H[1] = Math.max(H[1], up * 0.85);
  playClip(p, i ? k.body : mirrorClip(k.body), t, 1); face(p, 'effort', hump(-5, 0, D + 6, t) * force); if (v) add(p, { hipRZ: -0.5 * sg * v * hump(-6, 1, 12, t), spRZ: -0.06 * sg * v * hump(-6, 1, 12, t), hipX: -0.05 * sg * v * hump(-6, 1, 12, t) });
  if (k.air) p[PK.rootY] += k.air * force * hump(3, 7, D, t) * (M.charge > 0.4 ? 1 : 0.3);
  if (t <= -8) return; // too soon to lift a leg: he gathers himself, on both feet
  if (t < D - 1 && m.airborne < 0.2) feet.plantAt(L, lerp(clamp(c.x + k.plant[0] * sg, -0.46, 0.46), 0.12 * sg, v), lerp(clamp(M.at[2] + k.plant[1], -0.08, 0.72), 0.06, v), 0.12 + 0.5 * v, t < -1 ? 0.07 : 0.05, t > 2 && k.air ? 0.5 * hump(2, 7, D + 3, t) : 0, 'plant');
  if (t < D + 1 || (m.speed < 1 && t < D + 4)) feet.put(i, 'kick', { x: tr(0), y: Math.max(0, tr(1)), z: tr(2), pitch: t < -5 ? 1 : lerp(keys(t, k.pitch), lerp(0.7, 0.3, ss(-3, 0, t)), v * ss(8, 0, Math.abs(t))), yaw: lerp(k.yaw * 0.5, c.yaw, ss(-3, 0, t)) * (1 - ss(2, D, t) * 0.7), roll: c.roll * ss(-3, 0, t) * (1 - ss(1, 6, t)) }, -t > 2 ? 0.055 : 0.02); else if (!M.handed) { M.handed = true; feet.landNext(i, 0.72); }
  const go = ss(-4, 0, t) * (1 - ss(0, 7, t)); stretch(m, i, c, go); if (v) p[PK.hipZ] += clamp(M.at[2] - 0.72, 0, 0.3) * 0.7 * v * go; // hung in the air there is nothing to sink into: lean the hip after it
}
export function kick(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT - ((CONTACT[s.act] ?? CONTACT[Act.Shoot]) - 1); carry(m); M.kind ||= shape(m, s, M); swing(m, s, M, K[M.kind] ?? K.power, t, s.foot, M.charge < 0.2 && M.kind === 'power' ? 0.8 : 1);
}

/* ---- in the air */
const HEAD: Clip = { // the whole body is a bow; the neck locks as it goes through
  spRX: [-9, 0, -3, -0.38, -1.4, -0.3, 0, 0.26, 3, 0.34, 8, 0.22, 18, 0.05], chRX: [-9, 0, -3, -0.36, -1.4, -0.28, 0, 0.24, 3, 0.26, 9, 0.12, 18, 0], hdRX: [-9, 0, -3, -0.35, -1.2, -0.3, 0, 0.26, 3, 0.18, 8, -0.1, 18, 0], hipRX: [-9, 0.05, -3, 0.26, 0, 0.06, 4, -0.2, 10, 0.02, 18, 0.05], armFL: [-9, 0.2, -3, 0.62, 0, -0.1, 3, -0.8, 9, -0.35, 18, 0], armFR: [-9, 0.2, -3, 0.5, 0, -0.15, 3, -0.75, 9, -0.35, 18, 0], armAL: [-9, 0.4, -3, 0.8, 4, 0.75, 18, 0.25], armAR: [-9, 0.4, -3, 0.85, 4, 0.75, 18, 0.25], armEL: [-9, 0.8, -3, 1.1, 2, 1.7, 10, 1.1, 18, 0.5], armER: [-9, 0.8, -3, 1.0, 2, 1.7, 10, 1.1, 18, 0.5], look: [-9, 0.8, -2, 0.35, 10, 0.3, 18, 0.85],
};
export function header(m: Motion, M: Memo, t: number, headY: number) {
  const { p } = m; carry(m); playClip(p, HEAD, t, ss(-9, -5, t)); face(p, 'effort', 0.8 * ss(-6, -1, t)); if (t <= 0 || !M.con) { M.at = m.ahead(Math.max(0, -t)); M.con = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 }; }
  // Bring the forehead to the ball: from the hips sideways and forward, from the knees or the jump up and down.
const w = ss(-7, 0, t) * (1 - ss(1, 9, t)), [x, y, z] = M.at, R = m.R + 0.13, tall = headY - m.hipH, ty = y - 0.07, tz = z - R;
  // The bend is whatever puts the forehead there: hips as near as they can come, then trunk and neck as one lever.
  const hz = clamp(tz - 0.3, -0.3, 0.34), a = Math.asin(clamp((tz - hz) / (tall * 0.96), -0.5, 0.95)), more = (a - 0.46) * w; add(p, { hipX: clamp(x, -0.4, 0.4) * w, hipZ: hz * w, hipY: clamp(ty - tall * 0.96 * Math.cos(a) - m.hipH, -0.42, 0.3) * w, hipRZ: -clamp(x, -0.4, 0.4) * 0.3 * w, hipRX: more * 0.55, spRX: more * 0.3, chRX: more * 0.2, hdRX: -more * 0.5 });
  // Legs hang from wherever the hips have gone, never tucked up under them: heels back while he is a bow, through under him as it lets go.
  if (m.airborne > 0.03) { const k = ss(0, 0.25, m.airborne), d = ss(4, 11, t), f = ss(-2, 4, t), low = -m.airborne, hy = p[PK.hipY], hz2 = p[PK.hipZ], foot = (i: number, y: number, z: number, thru: number, land: number) => m.feet.put(i, 'jump', { x: i ? -0.12 : 0.12, y: Math.max(low, lerp(hy + lerp(0.06, y, k), Math.max(low, -0.05), d)), z: lerp(hz2 + lerp(z * k, thru, f), land, d), pitch: lerp(1.15, 0.7, d), yaw: 0.08 }, 0.1); foot(0, 0.16, -0.42, 0.05, 0.07); foot(1, 0.28, -0.5, 0.16, 0.14); } // then the toes reach for the floor
}
const BIKE: Clip = { // turned over backwards; the free knee throws the body up, the kicking leg whips past it
  rootRX: [-10, 0, -7, -0.35, -3, -1.15, 0, -1.72, 4, -1.98, 9, -1.85, 14, -1.62, 17, -1.75, 21, -1.2, 26, -0.4, 31, 0.05, 38, 0], hipRX: [-10, 0, 20, 0, 27, 0.5, 33, 0.35, 39, 0], spRX: [-10, -0.1, -5, 0.1, 0, 0.32, 6, 0.45, 13, 0.3, 18, 0.6, 26, 0.5, 35, 0.05], chRX: [-10, 0, 0, 0.15, 6, 0.3, 14, 0.12, 20, 0.4, 35, 0], hdRX: [-10, -0.5, -5, -0.3, 0, 0.1, 6, 0.5, 14, 0.62, 22, 0.5, 35, 0],
  armFL: [-10, 0.6, -5, 1.3, 0, 0.2, 6, -0.6, 12, -0.75, 20, -0.2, 28, 1.0, 35, 0.1], armAL: [-10, 0.6, -4, 1.0, 0, 1.35, 12, 1.15, 20, 1.0, 35, 0.3], armFR: [-10, 0.6, -5, 1.0, 0, 0.4, 6, -0.5, 12, -0.7, 20, -0.3, 28, 1.0, 35, 0.1], armAR: [-10, 0.6, -4, 1.1, 0, 1.45, 12, 1.05, 20, 1.0, 35, 0.3], armEL: [-10, 0.8, 0, 0.35, 12, 0.25, 22, 0.7, 35, 0.5], armER: [-10, 0.8, 0, 0.3, 12, 0.3, 22, 0.7, 35, 0.5], gripL: [-10, 0.1, 35, 0.2], gripR: [-10, 0.1, 35, 0.2], look: [-10, 1, -2, 0.7, 2, 0, 26, 0, 35, 0.8], legSpace: [-10, 0, -6, 1, 21, 1, 26, 0],
};
export function bicycle(m: Motion, s: PlayerState, M: Memo, t: number, foot: number) {
  const { p } = m, sg = foot ? -1 : 1; carry(m); playClip(p, BIKE, t); face(p, t < 14 ? 'effort' : t < 30 ? 'cheeky' : 'joy'); const th = p[PK.rootRX], c = Math.cos(th), n = Math.sin(th), hips = m.hipH + 0.025;
  if (t <= 0 || !M.con) { M.at = m.ahead(Math.max(0, -t)); const [x, y, z] = M.at, f = touchAt(m, foot, 'laces', [clamp(x, -0.4, 0.4), y, clamp(z, -0.3, 0.75)], -1.72 + 0.42, 0, 0); M.con = { ...f, y: f.y + Math.sin(1.3) * m.shoe.heel /* upside down there is no floor for the heel to rock on */ }; }
  // Pelvis: hung a leg's length from the ball at contact, on the floor a moment after, whatever the sim's jump is doing underneath.
  const a = M.con, reach = m.leg + 0.02, cc = Math.cos(-1.72), sn = Math.sin(-1.72), hy = a.y + m.shoe.sole - (0.06 * cc - reach * sn), hz = a.z - (0.06 * sn + reach * cc), w = ss(-9, 0, t), g = m.airborne, floor = 0.15;
  const y = t <= 0 ? lerp(hips, hy, w) : keys(t, [0, hy, 4, hy - 0.06, 12, floor, 18, floor + 0.01, 23, 0.25, 28, hips * 0.48, 33, hips * 0.78, 39, hips]) - g * ss(1, 9, t), z = (t <= 0 ? hz * w : hz * (1 - ss(4, 28, t))); p[PK.rootY] = y - hips; p[PK.rootZ] = z; p[PK.rootX] = (a.x - m.hipW * sg) * w * (1 - ss(4, 26, t)); p[PK.hipY] = 0; p[PK.hipZ] = 0; p[PK.hipX] = 0; if (t < 20) p[PK.hipRX] = 0;
  hand(p, foot ? 'L' : 'R', 0.42 * -sg, 0.05 - g, -0.24, hump(15, 21, 32, t)); // up over one hand
  if (t > 23) { m.feet.put(foot, 'land', { x: 0.17 * sg, y: 0.07 * hump(23, 26, 31, t), z: 0.24, yaw: 0.25 }, 0.12, ss(23, 29, t)); m.feet.put(1 - foot, 'land', { x: -0.16 * sg, y: 0.07 * hump(23, 27, 33, t), z: lerp(0.12, -0.06, ss(25, 33, t)), pitch: 0.5 * ss(25, 33, t), yaw: 0.3 }, 0.12, ss(23, 29, t)); return; }
  // Absolute foot -> the leaning body's own frame, since the legs ride with it.
  const own = (yy: number, zz: number): [number, number] => { const dy = yy - y, dz = zz - z; return [dy * c + dz * n + hips, -dy * n + dz * c]; }, [ky, kz] = own(a.y + m.shoe.sole, a.z), hit = ss(-3.4, 0, t);
  if (t > -8) {
    m.feet.put(foot, 'bike', { x: lerp(-0.1 * -sg, a.x - p[PK.rootX], hit), y: t <= 0 ? lerp(0.16, ky - m.shoe.sole, hit) : keys(t, [0, ky - m.shoe.sole, 3, hips + 0.42, 8, hips + 0.2, 14, 0.75, 17, 0.95, 21, 0.5, 24, 0.2]), z: t <= 0 ? lerp(0.02, kz, hit) : keys(t, [0, kz, 3, 0.74, 8, 0.55, 14, 0.42, 18, 0.5, 23, 0.5, 27, 0.2]), pitch: t <= 0 ? lerp(1.2, 0.42, hit) : 0.5 }, 0.05);
    m.feet.put(1 - foot, 'bike', { x: 0.1 * -sg, y: keys(t, [-9, 0.1, -4, 0.98, -2, 1.0, 1, 0.42, 6, 0.4, 14, 0.42, 17, 0.9, 21, 0.45, 24, 0.12]), z: keys(t, [-9, 0.2, -4, 0.55, -2, 0.5, 1, 0.36, 6, 0.42, 14, 0.3, 18, 0.45, 23, 0.45, 27, 0.15]), pitch: keys(t, [-9, 0.6, -3, 0.7, 2, 0.9, 14, 0.5, 27, 0.1]) }, 0.05);
  }
}
/** A volley, header or overhead is wound up for before the sim calls it anything: this body means to hit the ball that is on its way. Returns false if there is nothing to do yet. */
export function windup(m: Motion, s: PlayerState, M: Memo, headY: number, dir: number): boolean {
  const kickBit = s.chargeBtn === BTN.SHOOT || (s.bufT > 0 && (s.buf & (BTN.SHOOT | BTN.PASS | BTN.LOB)) !== 0); if (!kickBit || s.meetT <= 0 || s.meetT > 10) return false; const t = 1 - s.meetT, h = s.meetY, shoot = s.chargeBtn === BTN.SHOOT || (s.buf & BTN.SHOOT) !== 0;
  M.charge = Math.max(0.5, s.charge, s.bufC); M.plan = 'wind'; if (shoot && h > 0.85 && dir && Math.cos(m.face) * dir < -0.15) { M.kind = 'bike'; bicycle(m, s, M, t, s.meetFoot === 1 ? 1 : 0); } else if (h > 1.35) { M.kind = 'head'; header(m, M, t, headY); } else { M.kind = shoot ? 'power' : 'zip'; carry(m); const q = m.ahead(-t), i = -q[0] > 0 ? 1 : 0; M.side = i; swing(m, s, M, K[M.kind], t, i); }
  M.plan += M.kind; return true;
}
export function firstTime(m: Motion, s: PlayerState, M: Memo, headY: number) { const t = s.actT - (CONTACT[Act.Shoot] - 1); if (s.act === Act.Bicycle) bicycle(m, s, M, t, s.foot); else if (s.act === Act.Header) header(m, M, t, headY); else { carry(m); M.kind ||= 'power'; swing(m, s, M, K[M.kind] ?? K.power, t, s.foot); } }

/* ---- FULL SEND. Points at where it is going, winds everything back, holds it, shakes, lets go with both feet off the floor. */
const SEND: Clip = {
  hipY: [-35, -0.03, -31, -0.13, -27, -0.02, -21, -0.05, -13, -0.13, -4, -0.17, -1.6, -0.15, 0, -0.1, 4, 0.02, 10, 0.0, 14, -0.15, 22, -0.04], hipRY: [-35, 0, -30, 0.2, -24, 0.1, -13, -0.75, -4, -0.98, -1.4, -0.5, 0, 0.0, 3, 0.66, 9, 0.82, 15, 0.5, 22, 0.08], spRY: [-35, 0, -14, 0.1, -3, 0.28, 0, 0.1, 5, -0.2, 22, 0], chRY: [-35, 0, -30, -0.35, -23, -0.2, -13, 0.42, -4, 0.62, -1, 0.35, 3, -0.5, 9, -0.68, 22, 0], hipRX: [-35, 0.05, -27, -0.04, -14, 0.16, -4, 0.22, 0, 0.0, 4, -0.3, 10, -0.34, 15, 0.1, 22, 0.02], spRX: [-35, 0.05, -26, -0.1, -13, -0.12, -4, -0.26, -1.2, -0.14, 0, 0.2, 4, 0.4, 10, 0.4, 22, 0.05], chRX: [-35, 0, -26, -0.1, -4, -0.22, 0, 0.16, 4, 0.34, 10, 0.2, 22, 0],
  hipRZ: [-35, 0, -13, -0.12, -4, -0.3, 0, -0.34, 8, -0.2, 22, 0], hipX: [-35, 0, -5, 0.12, 6, 0.1, 22, 0], hipZ: [-35, 0, -13, -0.08, -4, -0.12, 0, 0.02, 8, 0.12, 22, 0], hdRX: [-35, -0.1, -24, -0.12, -12, 0.12, 0, 0.26, 3, 0.2, 9, -0.3, 22, 0], hdRY: [-35, 0, -14, 0.35, -4, 0.45, 0, 0, 22, 0], rootY: [-1, 0, 5, 0.2, 10, 0.12, 13, 0, 22, 0],
  armFL: [-35, 0.2, -30, 1.35, -27, 1.62, -20, 1.58, -14, 0.8, -4, -0.2, -1.5, -0.4, 1, 0.5, 5, 1.5, 11, 1.7, 22, 0.2], armAL: [-35, 0.3, -30, 0.2, -20, 0.12, -13, 1.05, -4, 1.45, -1, 1.3, 3, 0.7, 9, 0.2, 22, 0.3], armEL: [-35, 0.8, -29, 0.12, -20, 0.1, -13, 0.5, -4, 0.2, 5, 0.7, 22, 0.5], pointL: [-35, 0, -29, 1, -19, 1, -15, 0, 22, 0], gripL: [-35, 0.3, -29, 0.95, -19, 0.95, -14, 0.05, 22, 0.25],
  armFR: [-35, 0, -28, -0.3, -13, -0.1, -4, 0.75, -1.5, 0.6, 1, -0.4, 5, -1.25, 11, -1.15, 22, 0], armAR: [-35, 0.3, -13, 0.8, -4, 1.0, 5, 0.9, 11, 1.1, 22, 0.25], armER: [-35, 0.9, -20, 1.5, -4, 1.6, 3, 0.4, 11, 0.3, 22, 0.5], gripR: [-35, 0.5, -24, 1, 4, 1, 22, 0.3], armCL: [-35, 0, -4, 0.18, 3, 0, 22, 0], armCR: [-35, 0, -4, 0.14, 3, 0, 22, 0],
};
export function fullSend(m: Motion, s: PlayerState, M: Memo) {
  const t = s.actT - (CONTACT[Act.FullSend] - 1), i = (M.kind ||= s.foot ? 'R' : 'L') === 'R' ? 1 : 0 /* the sim swaps feet with every little touch; a wind-up this long is made on one of them */, sg = i ? 1 : -1, { p, feet } = m; carry(m); clip(p, SEND, t, i); face(p, t < -14 ? 'cheeky' : 'effort', t < -14 ? 1 : ss(-14, -6, t)); if (t > 11) face(p, 'joy', ss(11, 16, t));
  const shake = ss(-13, -3, t) * (t < -1.5 ? 1 : 0); add(p, { chRZ: Math.sin(t * 2.9) * 0.018 * shake, hipX: Math.sin(t * 3.3) * 0.006 * shake, armAL: Math.sin(t * 3.1) * 0.05 * shake });
  if (t <= 0 || !M.con) { M.at = m.ahead(Math.max(0, Math.min(8, -t))); M.con = touchAt(m, i, 'laces', [clamp(M.at[0], -0.6, 0.6), M.at[1], clamp(M.at[2], 0.1, 0.95)], 0.8, 0.05); } const c = M.con;
  if (t < 9) feet.plantAt(1 - i, clamp(c.x + 0.24 * sg, -0.44, 0.44), clamp(M.at[2] - 0.06, 0.0, 0.62), 0.12, 0.13, t > 1 ? 0.85 * ss(1, 5, t) : 0, t < -8 ? 'set' : 'plant'); else feet.put(1 - i, 'fly', { x: 0.15 * sg, y: 0.02 * hump(8, 10, 13, t), z: 0.05, pitch: 0.4 * (1 - ss(10, 14, t)), yaw: 0.2 }, 0.1, ss(10, 13, t));
  if (t < -26) feet.hold(i); // he is only pointing
  else if (t < 18) { const l = m.leg, y = keys(t, [-26, 0, -21, 0.13, -17, 0.03, -11, 0.42 * l, -3, 0.6 * l, -1.7, 0.54 * l, 0, c.y, 1.7, c.y + 0.2, 5, m.hipH + 0.05, 9, m.hipH + 0.12, 14, 0.25, 18, 0]), z = keys(t, [-26, 0.05, -21, 0.3, -17, 0.0, -11, -0.48 * l, -3, -0.66 * l, -1.7, -0.58 * l, 0, c.z, 1.7, c.z + 0.6, 5, 1.12 * l, 9, 1.06 * l, 14, 0.4, 18, 0.24]), x = keys(t, [-26, -0.13 * sg, -11, -0.2 * sg, -3, -0.24 * sg, 0, c.x, 5, 0.14 * sg, 10, 0.2 * sg, 18, -0.12 * sg]); feet.put(i, 'send', { x, y, z, pitch: keys(t, [-26, 0, -21, -0.2, -17, 0.4, -11, 1.5, -3, 1.95, 0, 0.8, 3, 0.62, 9, 0.2, 18, 0]), yaw: 0.05 }, 0.09, ss(14, 18, t)); }
  stretch(m, i, c, ss(-4, 0, t) * (1 - ss(0, 6, t)));
}
void set; void over; void snap; void coil;
