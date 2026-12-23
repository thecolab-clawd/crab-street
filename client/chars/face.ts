// The face: turns the pose's few expression numbers, a resting mood and the blink into bones. Runs after Skeleton.solve.
import * as THREE from 'three';
import type { Mood } from '../../shared/types.ts';
import { B, FX } from './rig.ts';
import { PK, clamp, ss, type Pose } from './pose.ts';
import type { Skeleton } from './solve.ts';

/** How a face sits when nothing is going on. skew lifts one mouth corner, cock lifts one brow. */
interface Rest { smile: number; skew: number; up: number; ang: number; cock: number; lid: number; low: number; pout: number; tilt: number }
const r = (o: Partial<Rest>): Rest => ({ smile: 0.12, skew: 0, up: 0, ang: 0, cock: 0, lid: 0, low: 0, pout: 0, tilt: 0, ...o });
export const MOODS: Record<Mood, Rest> = {
  easy: r({ smile: 0.22, up: 0.05 }), cocky: r({ smile: 0.22, skew: 0.5, ang: 0.16, cock: 0.55, lid: 0.1, low: 0.06, tilt: 0.05 }), sleepy: r({ smile: 0.2, skew: 0.15, up: 0.25, ang: -0.1, lid: 0.16 }),
  focused: r({ smile: 0.04, ang: 0.38, up: -0.12, lid: 0.05, low: 0.1 }), delighted: r({ smile: 0.62, up: 0.5, lid: -0.04, low: 0.12 }), warm: r({ smile: 0.48, up: 0.2, ang: -0.12, low: 0.12, lid: 0.04 }),
  gruff: r({ smile: -0.08, ang: 0.42, up: -0.2, lid: 0.08, low: 0.05, skew: 0.2, pout: 0.1 }), wry: r({ smile: 0.1, skew: 0.42, cock: 0.45, up: 0.1, lid: 0.08 }), fierce: r({ smile: 0.02, ang: 0.55, lid: 0.06, low: 0.12, pout: 0.12, skew: 0.12 }),
  weary: r({ smile: -0.1, up: 0.4, ang: -0.28, lid: 0.2, pout: 0.05, cock: 0.2 }),
};
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
/** Drives the face morphs (order: EXPR in rig.ts) and turns the eyes. w is the material's weight list. */
export function poseFace(rig: Skeleton, p: Pose, mood: Mood, blink: number, side: number, w: Float32Array, lid: THREE.Vector4) {
  const b = rig.bones, R = MOODS[mood] ?? MOODS.easy;
  const act = clamp(Math.abs(p[PK.smile] - 0.12) * 1.6 + p[PK.jaw] * 1.5 + Math.abs(p[PK.browAng]) + Math.abs(p[PK.browUp]) * 0.8), calm = 1 - act * 0.85; // strong acting drowns the resting mood
  const raw = p[PK.smile] - 0.12, smile = clamp((raw > 0 ? 1.2 * raw ** 1.9 : raw * 1.1) + R.smile * calm * 0.42, -1, 1), bu = p[PK.browUp] * (p[PK.browUp] > 0 ? 0.35 + 0.65 * ss(0.2, 0.8, p[PK.browUp]) : 1) + R.up * calm * 0.5, ba = p[PK.browAng] + R.ang * calm * 0.7, sq = clamp(p[PK.squint] * (0.4 + 0.6 * ss(0.3, 0.9, p[PK.squint])) + R.low * calm * 0.8), pout = p[PK.pout] + R.pout * calm * 0.6;
  const grin = Math.max(0, smile - 0.12), sad = Math.max(0, -smile), jaw = clamp(p[PK.jaw], 0, 1.1), mad = Math.max(0, ba);
  const grit = ss(0.35, 0.75, ba) * ss(0.12, 0.3, p[PK.smile]), open = jaw * (1 - 0.65 * grit); // straining: teeth shut, lips peeled back
  w.fill(0); const set = (i: number, v: number) => { w[i] = clamp(v, 0, 1.15); };
  for (const [t, m] of [['L', 1], ['R', -1]] as const) {
    const near = m === side ? 1 : -0.35, cock = R.cock * calm * (m === side ? 1 : -0.2), sm = grin + R.skew * calm * near * 0.32;
    set(FX[`smile${t}`], sm * (1 - 0.7 * grit)); set(FX[`browUp${t}`], 0.85 * Math.max(0, bu) + 0.45 * cock);
    const gz = rig.gy, down = Math.max(0, gz); set(FX[`blink${t}`], clamp(0.05 + R.lid * calm * 0.8 + down * 1.05 + sad * 0.1, 0, 0.6) * (1 - blink) + blink);
    b[B['eye' + t]].quaternion.setFromAxisAngle(Y, rig.gx - m * 0.02).multiply(q.setFromAxisAngle(X, gz));
  }
  set(FX.browDown, 0.85 * mad + 0.6 * Math.max(0, -bu)); set(FX.browSad, 1.1 * Math.max(0, -ba) + 0.25 * sad); set(FX.nose, 0.5 * mad * ss(0.4, 0.9, mad) + 0.5 * grit);
  set(FX.squint, (sq * 0.6 + grin * 0.4 * ss(0.3, 1, grin) + mad * 0.28 + grit * 0.3) * (1 - blink)); set(FX.wide, (0.1 + Math.max(0, bu - 0.45) * 0.8 + Math.max(0, -rig.gy) * 1.1) * (1 - blink) * (1 - mad));
  set(FX.open, open * 0.95); set(FX.frown, sad * 0.85); set(FX.purse, pout * 0.8); set(FX.press, mad * 0.25 * (1 - ss(0.02, 0.2, jaw))); set(FX.snarl, grit * 0.7); set(FX.stretch, grit * 0.6); set(FX.part, 0.75 * ss(0.05, 0.5, grin) * ss(0.12, 0.5, jaw)); // a laugh lifts the top lip off the teeth
  lid.set(Math.sin(rig.gx), -Math.sin(rig.gy), 0.5 - 0.5 * blink + 0.2 * w[FX.wide], 0.42);
}

/** Clawd acts with his eyes: the lids are cups that swivel round big eyeballs. Happy pushes the lower ones up, and the two sides never quite match. */
export function poseCrab(rig: Skeleton, p: Pose, blink: number) {
  const b = rig.bones, J = rig.joints, H = B.head, smile = clamp(p[PK.smile], -1, 1), bu = p[PK.browUp], ba = p[PK.browAng], sq = p[PK.squint], w = clamp(blink), grin = Math.max(0, smile), sad = Math.max(0, -smile);
  for (const t of ['L', 'R'] as const) {
    const m = t === 'L' ? 1 : -1, i = B['brow' + t], cock = m > 0 ? 0.35 : -0.1, bend = ba - 0.16 - 0.35 * sad; // brows sit high and hopeful
    b[i].position.set(J[i * 3] - J[H * 3] - m * 0.006 * Math.max(0, ba), J[i * 3 + 1] - J[H * 3 + 1] - 0.011 + 0.017 * (bu + cock) - 0.014 * Math.max(0, ba), J[i * 3 + 2] - J[H * 3 + 2]); b[i].quaternion.setFromAxisAngle(Z, m * bend * 0.42);
    b[B['eye' + t]].quaternion.setFromAxisAngle(Y, rig.gx * 1.15 - m * 0.075).multiply(q.setFromAxisAngle(X, rig.gy * 1.1));
    const up = clamp(-0.06 + rig.gy * 0.6 + sq * 0.3 + 0.35 * Math.max(0, ba) + 0.3 * sad - Math.max(0, bu) * 0.16 - 0.05 * cock, -0.35, 0.8), low = -0.1 + 0.3 * grin + sq * 0.25 - rig.gy * 0.35;
    b[B['lidU' + t]].quaternion.setFromAxisAngle(X, up + (1.32 - up) * w); b[B['lidD' + t]].quaternion.setFromAxisAngle(X, -(low + (0.2 - low) * w));
  }
}
