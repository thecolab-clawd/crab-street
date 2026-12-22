// Where a free ball is going to be. Not an estimate: it runs the same flight code the ball itself does, so a foot sent to meet it finds it there.
import type { BallState } from '../types.ts';
import { flyBall, hang, hit } from './ball.ts';

export const LOOK = 40;
const ROOM = 160, K = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'sx', 'sy', 'sz', 'tx', 'tz', 'kind', 'target', 'wall'] as const, F = K.length;
const log = new Float64Array(ROOM * F); let at = 0, end = -1;          // rows at..end hold a flight; row `at` is the ball as last asked about
const q = {} as BallState;
const same = (b: BallState, row: number) => { for (let k = 0; k < 13; k++) if (log[row * F + k] !== b[K[k]]) return false; return true; };
const put = (b: BallState, row: number) => { for (let k = 0; k < F; k++) log[row * F + k] = b[K[k]]; };
/** The ball n ticks from now if nobody touches it: read flight.x, .y, .z after calling. A cache, never a state: the answer depends on the ball alone. */
export const flight = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
export function foresee(b: BallState, n: number): typeof flight {
  if (end < at || !same(b, at)) { if (end > at && same(b, at + 1)) at++; else { at = end = 0; put(b, 0); } }
  if (at + n >= ROOM) { log.copyWithin(0, at * F, (end + 1) * F); end -= at; at = 0; }
  if (end < at + n) {
    const bits = hit.bits, v = hit.v; for (let k = 0; k < F; k++) q[K[k]] = log[end * F + k];
    while (end < at + n) { hang(q); flyBall(q); end++; put(q, end); }
    hit.bits = bits; hit.v = v;                                          // what the real ball has hit this tick is not ours to change
  }
  const r = (at + n) * F; flight.x = log[r]; flight.y = log[r + 1]; flight.z = log[r + 2]; flight.vx = log[r + 3]; flight.vy = log[r + 4]; flight.vz = log[r + 5]; return flight;
}
