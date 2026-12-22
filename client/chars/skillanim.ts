// Footwork for the skill moves. Each foot has a timetable: pinned, on the ball (relative to where the ball really is), or stepping to a spot.
// Written for a move to the right: feet are A (right) and B (left), "a" is ahead and "r" is to the right, both in the frame the move started in.
import { SKILLS } from '../../shared/content/skills.ts';
import type { PlayerState } from '../../shared/types.ts';
import { PK, add, clamp, hump, keys, lerp, ss, wrapPi, type Clip } from './pose.ts';
import { carry, clip, face, type Motion } from './motion.ts';
import type { Memo } from './acts.ts';

type N = number | ((t: number) => number);
/** hold: stand on it. gait: run on. ball: offset from the ball's centre [ahead, right, up]. step: fly to a body-relative spot and stay. air: body-relative path. */
type Seg = { to: number; hold: 1 } | { to: number; gait: 1 } | { to: number; ball: [N, N, N]; pitch?: N; yaw?: N; roll?: N; ease?: number } | { to: number; step: [number, number]; lift?: number } | { to: number; air: [N, N, N]; pitch?: N; yaw?: N; ease?: number };
interface Show { A: Seg[]; B: Seg[]; body?: Clip; mood?: 'cheeky' | 'focus' }
const v = (n: N | undefined, t: number, d = 0) => (n === undefined ? d : typeof n === 'number' ? n : n(t));
const SOLE = 0.135, R = 0.17;
const k = (...a: number[]) => (t: number) => keys(t, a);
const wide: Clip = { armAL: [0, 0.6, 0.4, 0.95, 1, 0.5], armAR: [0, 0.6, 0.4, 0.95, 1, 0.5], armEL: [0, 0.7, 1, 0.7], armER: [0, 0.7, 1, 0.7] };

const S: Record<string, Show> = {
  stepover: { // the foot goes right round the front of the ball, the shoulder sells it, the other foot takes it away
    A: [{ to: 0.52, ball: [k(0, -0.2, 0.14, -0.12, 0.26, 0.2, 0.4, 0.24, 0.52, -0.05), k(0, 0.02, 0.12, -0.2, 0.26, -0.12, 0.4, 0.22, 0.52, 0.32), k(0, -0.08, 0.14, 0.12, 0.3, 0.14, 0.42, 0.02, 0.52, -0.13)], yaw: 0.3, pitch: k(0, 0.4, 0.25, 0.2, 0.52, 0) }, { to: 0.86, hold: 1 }, { to: 1.1, gait: 1 }],
    B: [{ to: 0.58, hold: 1 }, { to: 0.9, ball: [-0.1, -0.17, -0.1], yaw: -0.2, pitch: 0.2 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.07, 0.4, -0.13, 1, -0.05], hipX: [0, 0, 0.45, -0.11, 0.75, 0.06, 1, 0], hipRZ: [0, 0, 0.45, 0.2, 0.8, -0.12, 1, 0], chRZ: [0, 0, 0.45, 0.16, 1, 0], chRY: [0, 0, 0.3, 0.35, 0.55, -0.35, 1, 0], hdRY: [0, 0, 0.45, -0.3, 1, 0] }, mood: 'cheeky' },
  roll: { // sole on top, the ball dragged under the body
    B: [{ to: 0.74, ball: [0, k(0, 0.04, 0.7, -0.06), SOLE], pitch: k(0, -0.1, 0.4, 0.15, 0.74, 0.2), yaw: -0.2 }, { to: 1.1, gait: 1 }],
    A: [{ to: 0.22, hold: 1 }, { to: 0.62, step: [0.02, 0.4], lift: 0.09 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.08, 0.4, -0.11, 1, -0.05], hipRZ: [0, 0, 0.4, 0.16, 1, 0], chRY: [0, 0, 0.35, 0.3, 1, 0], hdRX: [0, 0, 0.3, 0.15, 1, 0] } },
  dragback: { // studs on, haul it back through, spin after it
    A: [{ to: 0.6, ball: [0.02, 0, SOLE], pitch: k(0, -0.25, 0.3, 0.1, 0.6, 0.55), yaw: 0.05 }, { to: 1.1, gait: 1 }], B: [{ to: 0.66, hold: 1 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.07, 0.35, -0.13, 0.7, -0.1, 1, -0.05], hipRX: [0, 0, 0.25, -0.1, 0.6, 0.12, 1, 0.05], spRX: [0, 0.1, 0.4, 0.28, 1, 0.05], hdRX: [0, 0.1, 0.4, 0.25, 1, 0], chRY: [0, 0, 0.6, -0.4, 1, 0] } },
  panna: { // a cheeky toe-poke, then gone round the other side
    A: [{ to: 0.16, ball: [-0.32, 0.03, 0.02], pitch: 0.7, ease: 0.04 }, { to: 0.42, air: [k(0.16, 0.2, 0.3, 0.58, 0.42, 0.4), 0.1, k(0.16, 0.05, 0.3, 0.12, 0.42, 0.06)], pitch: k(0.16, 0.3, 0.3, -0.15, 0.42, 0), ease: 0.04 }, { to: 1.1, gait: 1 }], B: [{ to: 0.38, hold: 1 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.08, 0.3, -0.1, 1, -0.05], spRX: [0, 0.12, 0.3, 0.05, 1, 0.08] }, mood: 'cheeky' },
  elastico: { // outside, then the same foot snaps round and brings it back inside
    B: [{ to: 0.86, ball: [k(0, -0.1, 0.42, 0.0, 0.52, -0.02, 0.86, -0.06), k(0, 0.16, 0.3, 0.17, 0.4, 0.09, 0.5, -0.17, 0.86, -0.17), k(0, -0.1, 0.3, -0.1, 0.42, 0.05, 0.52, -0.09, 0.86, -0.1)], yaw: k(0, -0.35, 0.36, -0.4, 0.52, 0.75, 0.86, 0.6), roll: k(0, 0.3, 0.38, 0.35, 0.52, -0.25, 0.86, 0), pitch: 0.12, ease: 0.05 }, { to: 1.1, gait: 1 }],
    A: [{ to: 0.4, hold: 1 }, { to: 0.72, step: [0.05, 0.3], lift: 0.08 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.07, 0.45, -0.14, 1, -0.05], hipX: [0, 0, 0.36, 0.12, 0.7, -0.12, 1, 0], hipRZ: [0, 0, 0.36, -0.2, 0.7, 0.2, 1, 0], chRZ: [0, 0, 0.36, -0.12, 0.7, 0.12, 1, 0], chRY: [0, 0, 0.36, 0.3, 0.7, -0.35, 1, 0] }, mood: 'cheeky' },
  rainbow: { // trapped between the feet, rolled up the calf, heeled over the head
    A: [{ to: 0.22, ball: [k(0, 0.12, 0.22, -0.16), 0.0, 0.0], yaw: 0.5, pitch: 0.35, ease: 0.05 }, { to: 0.42, step: [0.16, 0.06], lift: 0.02 }, { to: 0.6, hold: 1 }, { to: 1.1, gait: 1 }],
    B: [{ to: 0.2, ball: [k(0, 0.18, 0.2, 0.17), -0.02, -0.12], yaw: 0.1, pitch: 0.2, ease: 0.05 }, { to: 0.42, air: [k(0.2, -0.05, 0.3, -0.42, 0.42, -0.5), -0.06, k(0.2, 0.04, 0.3, 0.42, 0.42, 0.52)], pitch: k(0.2, 0.7, 0.32, 1.75, 0.42, 1.7), ease: 0.04 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.06, 0.2, -0.14, 0.36, -0.03, 1, -0.05], hipRX: [0, 0.1, 0.32, 0.42, 0.6, 0.05, 1, 0.08], spRX: [0, 0.1, 0.25, 0.28, 0.5, -0.12, 1, 0.05], hdRX: [0, 0.1, 0.25, 0.25, 0.5, -0.45, 0.8, -0.3, 1, 0], armFL: [0, 0.1, 0.32, 0.7, 0.6, 0.2, 1, 0], armFR: [0, 0.1, 0.32, 0.7, 0.6, 0.2, 1, 0] }, mood: 'cheeky' },
  roulette: { // stamp, spin, swap soles, roll out
    A: [{ to: 0.36, ball: [0, 0, SOLE], pitch: 0.05, ease: 0.06 }, { to: 0.56, step: [0.08, 0.2], lift: 0.14 }, { to: 0.86, hold: 1 }, { to: 1.1, gait: 1 }],
    B: [{ to: 0.3, hold: 1 }, { to: 0.8, ball: [0, 0, SOLE], pitch: k(0.3, 0, 0.8, 0.3), ease: 0.1 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.08, 0.3, -0.12, 0.7, -0.11, 1, -0.05], hipRX: [0, 0.05, 0.4, -0.08, 1, 0.08], chRY: [0, 0, 0.2, -0.45, 0.6, -0.4, 0.9, 0.1, 1, 0], hdRY: [0, 0, 0.2, -0.75, 0.42, -0.5, 0.5, 0.7, 0.75, 0.5, 1, 0], hipRZ: [0, 0, 0.4, 0.14, 1, 0], ...wide } },
  croqueta: { // inside to inside, in one skip
    B: [{ to: 0.42, ball: [-0.03, -R, -0.11], yaw: 0.85, pitch: 0.05, ease: 0.05 }, { to: 0.72, step: [-0.05, 0.02], lift: 0.05 }, { to: 1.1, gait: 1 }],
    A: [{ to: 0.2, hold: 1 }, { to: 0.94, ball: [k(0.2, -0.08, 0.6, -0.03), k(0.2, 0.3, 0.62, 0.17), k(0.2, -0.04, 0.62, -0.11)], yaw: 0.85, pitch: 0.05, ease: 0.07 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.09, 0.45, -0.12, 1, -0.05], hipX: [0, 0.05, 0.6, -0.06, 1, 0], hipRZ: [0, -0.1, 0.45, 0.17, 1, 0] }, mood: 'focus' },
  sombrero: { // toe under it, scoop, chase
    A: [{ to: 0.1, ball: [-0.17, 0, -0.13], pitch: -0.1, ease: 0.04 }, { to: 0.34, air: [k(0.1, 0.42, 0.2, 0.6, 0.34, 0.52), 0.06, k(0.1, 0.05, 0.2, 0.45, 0.34, 0.36)], pitch: k(0.1, -0.2, 0.2, -0.75, 0.34, -0.3), ease: 0.05 }, { to: 1.1, gait: 1 }], B: [{ to: 0.36, hold: 1 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.09, 0.2, -0.05, 1, -0.05], hipRX: [0, 0.05, 0.22, -0.16, 0.5, 0.05, 1, 0.08], spRX: [0, 0.1, 0.22, -0.1, 1, 0.05], hdRX: [0, 0, 0.3, -0.35, 0.6, -0.5, 1, -0.1] }, mood: 'cheeky' },
  hocus: { // out with the sole, behind the standing leg, flicked away the other side
    A: [{ to: 0.3, ball: [0, -0.02, SOLE], pitch: 0.1, ease: 0.06 }, { to: 0.82, ball: [k(0.3, 0.08, 0.5, 0.05, 0.7, -0.17, 0.82, -0.17), k(0.3, 0.13, 0.5, 0.16, 0.7, 0.1, 0.82, 0.05), k(0.3, 0.02, 0.45, -0.09, 0.82, -0.09)], yaw: k(0.3, 0.5, 0.55, 0.9, 0.82, 0.2), pitch: 0.35, ease: 0.08 }, { to: 1.1, gait: 1 }],
    B: [{ to: 0.26, hold: 1 }, { to: 0.44, step: [0.12, -0.1], lift: 0.06 }, { to: 0.86, hold: 1 }, { to: 1.1, gait: 1 }],
    body: { hipY: [0, -0.08, 0.5, -0.15, 1, -0.05], hipRY: [0, 0, 0.3, -0.25, 0.6, 0.4, 1, 0], chRY: [0, 0, 0.3, 0.3, 0.6, -0.45, 1, 0], hipRZ: [0, 0, 0.5, -0.14, 1, 0], hdRX: [0, 0.1, 0.5, 0.3, 1, 0], ...wide }, mood: 'focus' },
  atw: { // flick, circle it, catch it on the laces
    A: [{ to: 0.12, ball: [-0.06, 0, -0.14], pitch: -0.15, ease: 0.05 },
      { to: 0.64, ball: [(t: number) => -0.27 * Math.cos(ss(0.12, 0.6, t) * 6.28) * 1, (t: number) => 0.27 * Math.sin(ss(0.12, 0.6, t) * 6.28), k(0.12, -0.14, 0.24, 0.0, 0.38, 0.08, 0.5, -0.05, 0.64, -0.16)], pitch: k(0.12, 0, 0.35, 0.35, 0.64, 0), yaw: 0.2, ease: 0.04 }, { to: 1.1, ball: [-0.05, 0, -0.145], pitch: -0.12, ease: 0.05 }],
    B: [{ to: 1.1, hold: 1 }], body: { hipY: [0, -0.05, 0.3, -0.02, 1, -0.05], hipX: [0, 0, 0.12, 0.08, 0.9, 0.08, 1, 0.03], hipRZ: [0, 0, 0.3, -0.2, 0.7, -0.15, 1, 0], hipRX: [0, 0, 0.35, -0.15, 1, 0], spRX: [0, 0.1, 0.35, 0.2, 1, 0.1], hdRX: [0, 0.15, 1, 0.15], armAL: [0, 0.7, 0.4, 1.3, 1, 0.7], armAR: [0, 0.7, 0.4, 1.15, 1, 0.7], armEL: [0, 0.5, 1, 0.5], armER: [0, 0.5, 1, 0.5] }, mood: 'cheeky' },
  heelflick: { // past the ball, chop it back behind the standing leg
    A: [{ to: 0.2, ball: [k(0, 0.0, 0.2, 0.19), 0.02, k(0, 0.1, 0.12, 0.14, 0.2, -0.06)], pitch: 0.1, yaw: 0.2, ease: 0.04 }, { to: 0.66, ball: [k(0.2, 0.17, 0.66, 0.06), k(0.2, 0, 0.66, -0.16), -0.09], pitch: k(0.2, 0.3, 0.6, 0.95), yaw: 0.6, ease: 0.04 }, { to: 1.1, gait: 1 }],
    B: [{ to: 0.6, hold: 1 }, { to: 1.1, gait: 1 }], body: { hipY: [0, -0.05, 0.4, -0.14, 1, -0.05], hipRX: [0, 0.1, 0.35, -0.14, 1, 0.05], spRX: [0, 0.05, 0.4, 0.25, 1, 0.05], chRY: [0, 0, 0.4, 0.3, 0.8, -0.4, 1, 0], ...wide } },
  fakeshot: { // everything a shot has, except the shot
    A: [{ to: 0.42, air: [k(0, -0.1, 0.25, -0.5, 0.42, -0.42), 0.14, k(0, 0.1, 0.25, 0.42, 0.42, 0.36)], pitch: k(0, 0.6, 0.25, 1.5, 0.42, 1.3), ease: 0.06 }, { to: 0.9, ball: [k(0.42, -0.1, 0.6, 0.0), k(0.42, -0.05, 0.6, -0.16, 0.9, -0.17), k(0.42, 0.05, 0.6, -0.05, 0.9, -0.1)], yaw: 0.5, pitch: 0.2, ease: 0.07 }, { to: 1.1, gait: 1 }],
    B: [{ to: 0.62, hold: 1 }, { to: 1.1, gait: 1 }], body: { hipY: [0, -0.06, 0.4, -0.08, 0.6, -0.14, 1, -0.05], hipRY: [0, 0, 0.35, -0.5, 0.6, 0.1, 1, 0], chRY: [0, 0, 0.35, 0.5, 0.65, -0.2, 1, 0], spRX: [0, 0, 0.35, -0.12, 0.6, 0.2, 1, 0.05], armAL: [0, 0.4, 0.35, 1.35, 0.7, 0.8, 1, 0.4], armFL: [0, 0, 0.35, 0.3, 1, 0], armAR: [0, 0.4, 0.35, 0.5, 1, 0.4], armFR: [0, 0, 0.35, -0.6, 1, 0], armEL: [0, 0.5, 1, 0.6] }, mood: 'effort' as never },
};
const LIST = SKILLS.map(d => ({ show: S[d.id] ?? S[d.id.replace(/[LR]$/, '')] ?? S.stepover, side: d.mirror ? (d.id.endsWith('L') ? -1 : 1) : 0 }));

export function skill(m: Motion, s: PlayerState, M: Memo) {
  const e = LIST[s.skill]; carry(m); if (!e) return;
  const t = clamp(s.actT / Math.max(1, s.actDur)), sd = e.side || (s.foot ? 1 : -1), rel = wrapPi(s.actA - s.face), c = Math.cos(rel), q = Math.sin(rel);
  // Move frame (ahead, right) -> own frame (x left, z ahead): the body may have turned since the move began.
  const X = (a: number, r: number) => -(a * q + r * sd * c), Z = (a: number, r: number) => a * c - r * sd * q; M.side = sd;
  if (e.show.body) clip(m.p, e.show.body, t, sd > 0 ? 1 : 0, ss(0, 0.12, t) * (1 - ss(0.88, 1, t) * 0.5)); add(m.p, { spRX: 0.05, hipRX: 0.03 }); face(m.p, e.show.mood ?? 'focus', 0.8); m.p[PK.look] = lerp(0.95, 0.55, ss(0.55, 1, t));
  const reach = m.bd < 1.05 ? 1 : 0;
  for (const [n, segs] of [[sd > 0 ? 1 : 0, e.show.A], [sd > 0 ? 0 : 1, e.show.B]] as const) {
    let i = 0, t0 = 0; while (i < segs.length - 1 && t >= segs[i].to) t0 = segs[i++].to; const g = segs[i], key = 'sk' + s.skill + ':' + i, side = n ? -1 : 1, turned = rel * side;
    if ('gait' in g) continue;
    if ('hold' in g) { m.feet.hold(n, 0.12 * hump(0, 0.5, 1, t)); continue; }
    if ('step' in g) { const u = clamp((t - t0) / Math.max(0.01, g.to - t0)), [a, r] = g.step, y = (g.lift ?? 0.06) * hump(0, 0.45, 1, u); if (u < 0.92) m.feet.put(n, key, { x: X(a, r), y, z: Z(a, r), pitch: 0.3 * hump(0, 0.3, 0.8, u), yaw: 0.12 }, (g.to - t0) * s.actDur / 60 * 0.85, u); else m.feet.hold(n); continue; }
    if ('ball' in g && !reach) continue; // it got away: chase it instead
    const o = 'ball' in g ? g.ball : g.air, a = v(o[0], t), r = v(o[1], t), y = v(o[2], t); let x = X(a, r), z = Z(a, r), h = y; if ('ball' in g) { x += m.bx; z += m.bz; h += m.by; }
    const d = Math.hypot(x, z), lim = h > 0.5 ? 0.62 : 0.74; if (d > lim) { x *= lim / d; z *= lim / d; }
    m.feet.put(n, key, { x, y: Math.max(0, h), z, pitch: v(g.pitch, t), yaw: clamp(v(g.yaw, t) + turned * 0.6, -0.9, 1.2), roll: 'roll' in g ? v(g.roll, t) : 0 }, g.ease ?? 0.07);
  }
}
