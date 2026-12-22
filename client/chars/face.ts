// The face: turns the pose's few expression numbers, a resting mood and the blink into bones. Runs after Skeleton.solve.
import * as THREE from 'three';
import type { Mood } from '../../shared/types.ts';
import { B } from './rig.ts';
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
/** The mouth is sculpted a hair open; this much jaw presses the lips together. */
const SHUT = -0.027;
/** Lid travel from open to shut: margins sit 0.56 above and 0.4 below the eye's centre line. */
const SPAN = 0.86;

export function poseFace(rig: Skeleton, p: Pose, mood: Mood, lids: { open: number; low: number }, blink: number, side: number) {
  const b = rig.bones, J = rig.joints, R = MOODS[mood] ?? MOODS.easy, H = B.head;
  const act = clamp(Math.abs(p[PK.smile] - 0.12) * 1.6 + p[PK.jaw] * 1.5 + Math.abs(p[PK.browAng]) + Math.abs(p[PK.browUp]) * 0.8), calm = 1 - act * 0.85; // strong acting drowns the resting mood
  const smile = clamp(p[PK.smile] - 0.12 * calm + R.smile * calm, -1, 1), bu = p[PK.browUp] + R.up * calm, ba = p[PK.browAng] + R.ang * calm - 0.22 * ss(0.45, 1, p[PK.smile]) * ss(0.05, 0.3, p[PK.jaw]) * (1 - ss(0.3, 0.6, p[PK.browAng])), sq = p[PK.squint], pout = p[PK.pout] + R.pout * calm;
  const grin = Math.max(0, smile), sad = Math.max(0, -smile);
  // Straining: the jaw stays nearly shut and the lips peel back off the teeth.
  const grit = ss(0.35, 0.75, p[PK.browAng]) * ss(0.12, 0.3, p[PK.smile]), jaw = clamp(p[PK.jaw], 0, 1.1) * (1 - 0.72 * grit), open = ss(0.05, 0.22, jaw + grit), show = Math.max(grit, ss(0.55, 1, grin) * ss(0.1, 0.45, jaw));
  const rot = SHUT * (1 - open) + jaw * 0.36; b[B.jaw].quaternion.setFromAxisAngle(X, rot);
  const off = (n: string, x: number, y: number, z: number) => { const i = B[n]; b[i].position.set(J[i * 3] - J[H * 3] + x, J[i * 3 + 1] - J[H * 3 + 1] + y, J[i * 3 + 2] - J[H * 3 + 2] + z); };
  // The lower lip rides the jaw exactly, then acts on top of it.
  const ly = J[B.lipD * 3 + 1] - J[B.jaw * 3 + 1], lz = J[B.lipD * 3 + 2] - J[B.jaw * 3 + 2], c = Math.cos(rot), s = Math.sin(rot), dy = ly * c - lz * s - ly, dz = ly * s + lz * c - lz; b[B.lipD].quaternion.setFromAxisAngle(X, rot);
  off('lipU', 0, 0.0042 * show + 0.0012 * jaw - 0.0006 * (1 - open), pout * 0.004 - 0.001 * grin); off('lipD', 0, dy - 0.0052 * show + 0.0012 * sad + 0.001 * pout, dz + pout * 0.0045 - 0.001 * grin);
  for (const t of ['L', 'R'] as const) {
    const m = t === 'L' ? 1 : -1, k = m === side ? 1 : -0.35, sm = smile + R.skew * calm * k * 0.75, g = Math.max(0, sm), d = Math.max(0, -sm), cock = R.cock * calm * (m === side ? 1 : -0.3);
    off('mouth' + t, m * (0.0125 * g + 0.002 * d - pout * 0.006 - jaw * 0.004 + grit * 0.004), 0.0135 * g - 0.0095 * d - jaw * (0.0125 - 0.006 * g) - 0.0012 * grit, -0.0075 * g - 0.001 * d + pout * 0.002 - jaw * 0.002);
    off('brow' + t, -m * 0.0024 * Math.max(0, ba), 0.0078 * bu - 0.0042 * Math.max(0, ba) + 0.0062 * cock, 0.0012 * Math.max(0, ba)); b[B['brow' + t]].quaternion.setFromAxisAngle(Z, m * (ba * 0.3 + cock * 0.06));
    b[B['eye' + t]].quaternion.setFromAxisAngle(Y, rig.gx - m * 0.04).multiply(q.setFromAxisAngle(X, rig.gy));
    // Lids follow the gaze, surprise lifts them, smiling pushes the lower one up. A blink is nearly all upper lid.
    const rest = clamp(lids.open + R.lid * calm + rig.gy * 0.6 + sq * 0.2 - Math.max(0, bu) * 0.07 + 0.05 * sad - 0.06 * cock, -0.2, 0.62), low = lids.low + R.low * calm + sq * 0.17 + grin * 0.16 - rig.gy * 0.3, w = clamp(blink);
    b[B['lidU' + t]].quaternion.setFromAxisAngle(X, rest + (SPAN - low * (1 - w) - 0.06 - rest) * w); b[B['lidD' + t]].quaternion.setFromAxisAngle(X, -(low + (0.05 - low * 0.3) * w));
  }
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
