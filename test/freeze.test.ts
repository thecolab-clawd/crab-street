// A goal all but stops time for a moment. A body changing what it is doing just then must not take the sliver of time for speed.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Inertia, NP, PK } from '../client/chars/pose.ts';
test('changing motion while time is nearly stopped does not throw the body', () => {
  for (const sliver of [1 / 60, 1 / 600, 1 / 6000]) {
    const e = new Inertia(), pose = (y: number) => { const p = new Float32Array(NP); p[PK.hipY] = y; return p; }; let low = 9, high = -9;
    for (let i = 0; i < 10; i++) e.apply(pose(-.14), 1 / 60);
    e.kick(.6); for (let i = 0; i < 90; i++) { const p = pose(-.14 + Math.min(.02, i * .02)); e.apply(p, i < 12 ? sliver : 1 / 60); low = Math.min(low, p[PK.hipY]); high = Math.max(high, p[PK.hipY]); }
    assert.ok(low > -.2 && high < .06, `at ${sliver}: hips between ${low} and ${high}`);
  }
});
