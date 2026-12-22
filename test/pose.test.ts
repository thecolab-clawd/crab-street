import test from 'node:test'; import assert from 'node:assert/strict';
import { friendly } from '../client/chars/plays.ts'; import { PK, restPose, type Pose } from '../client/chars/pose.ts';
const N = Object.keys(PK).length;
test('no celebration holds one straight arm up and out', () => {
  for (const s of ['L', 'R'] as const) for (const [F, A] of [[1.9, .2], [2.3, .1], [.2, 2.1], [1.4, 1.2]]) { const p: Pose = new Float32Array(N); restPose(p); const o = PK[`armF${s}`]; p[o] = F; p[o + 1] = A; p[o + 3] = .2; friendly(p); assert.ok(p[o + 3] > 1.2 && p[o + 7] > .7, `${s} ${F} ${A}: elbow ${p[o + 3]}`); }
});
test('both arms up, or one straight to the sky, are left alone', () => { const p: Pose = new Float32Array(N); restPose(p); p[PK.armFL] = p[PK.armFR] = 2.3; p[PK.armEL] = p[PK.armER] = .2; friendly(p); assert.ok(p[PK.armEL] < .21); const q: Pose = new Float32Array(N); restPose(q); q[PK.armFR] = 3.05; q[PK.armAR] = 0; q[PK.armER] = .1; friendly(q); assert.ok(q[PK.armER] < .11); });
