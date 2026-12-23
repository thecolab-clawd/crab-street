// The film unit: every authored shot. A shot is a pure function of its own time and the state it is filming, so replays can be scrubbed.
import * as THREE from 'three';
import type { CourtView, MatchState } from '../../shared/types.ts';
import { OUTFIELD, PITCH, TEAM_SIZE, attackDir, teamOf } from '../../shared/constants.ts';
import { clamp, lerp, smooth, smoother } from './util.ts';
import type { Pose } from './cameras.ts';
import type { Clip } from './recorder.ts';

export type Shot = (t: number, dur: number, s: MatchState, o: Pose) => void;
const V = (v: THREE.Vector3, x: number, y: number, z: number) => v.set(x, y, z);
const scratch = new THREE.PerspectiveCamera(), fwd = new THREE.Vector3();

export const flyby = (court: CourtView, a = 0, b = 1): Shot => (t, d, _s, o) => {
  scratch.fov = 45; court.flyby(lerp(a, b, clamp(t / d)), scratch); scratch.updateMatrixWorld(); o.p.copy(scratch.position); scratch.getWorldDirection(fwd); o.t.copy(scratch.position).addScaledVector(fwd, 10); o.fov = scratch.fov; o.roll = 0;
};
/** How badly bodies block the view from (x, y, z) to a target at chest height. 0 = clear. */
export function blocked(s: MatchState, x: number, z: number, tx: number, tz: number, skip: number): number {
  let n = 0; const dx = tx - x, dz = tz - z, L = dx * dx + dz * dz || 1; s.players.forEach((p, i) => { if (i === skip) return; const k = ((p.x - x) * dx + (p.z - z) * dz) / L; if (k < -.1 || k > .97) return; const d = Math.hypot(x + dx * k - p.x, z + dz * k - p.z); n += Math.max(0, .85 - d) * (1.4 - k); }); return n;
}
/** Low dolly along one side's line-up, wherever the sim has stood them. */
export const lineup = (team: 0 | 1): Shot => (t, d, s, o) => {
  let x = 0, z = 0, zMin = 1e9, zMax = -1e9; for (let i = team * TEAM_SIZE; i < (team + 1) * TEAM_SIZE; i++) { const p = s.players[i]; x += p.x / TEAM_SIZE; z += p.z / TEAM_SIZE; zMin = Math.min(zMin, p.z); zMax = Math.max(zMax, p.z); }
  const k = t / d, dir = attackDir(team), spread = Math.max(2.5, zMax - zMin); V(o.p, x + dir * (spread * .62 + 3), 1.05 + .25 * k, z + lerp(-1, 1, k) * dir * 1.1); V(o.t, x, 1.12, z + lerp(-.35, .35, k) * dir); o.fov = 40; o.roll = dir * .02;
};
/** Ahead of the scorer as he runs at it, tracking backwards; when he stops it keeps drifting in and round. `run` is how long he runs for. */
export const celebrate = (body: number, dir: number, side: number, run: number): Shot => (t, d, s, o) => {
  const p = s.players[body] ?? s.players[0], k = smooth(t / d), u = clamp((t - run) / Math.max(.1, d - run)), a = dir + side * lerp(.34, .1, k) + side * -.22 * u, r = lerp(5, 3.5, smooth(t / (run + .5)));
  V(o.p, p.x + Math.cos(a) * r, lerp(.95, 1.3, k), p.z + Math.sin(a) * r); inside(o); V(o.t, p.x - Math.cos(dir) * .2, lerp(1.12, 1.02, k), p.z - Math.sin(dir) * .2); o.fov = lerp(42, 38, k); o.roll = side * lerp(.03, .012, k);
};
const inside = (o: Pose) => { o.p.x = clamp(o.p.x, -PITCH.halfL + .35, PITCH.halfL - .35); o.p.z = clamp(o.p.z, -PITCH.halfW + .35, PITCH.halfW - .35); };

/** Replay angles. Clip metadata says where the strike and the finish happened. */
export function replayAngles(c: Clip, read: (t: number) => MatchState): { shot: Shot; name: string; bare?: boolean }[] {
  const dir = attackDir(c.team), at = read(c.strike), bx = at.ball.x, bz = at.ball.z, end = read(c.goal), gz = clamp(end.ball.z, -1.8, 1.8), who = c.scorer, aim = Math.atan2(gz - bz, dir * PITCH.halfL - bx);
  // Whichever side of the striker is clearer of other bodies and of the cage.
  const cost = (sd: number) => [2.7, 2.45, 2.2].reduce((n, a) => n + blocked(at, bx + Math.cos(aim + sd * a) * 3.6, bz + Math.sin(aim + sd * a) * 3.6, bx, bz, who), 0) + Math.max(0, Math.abs(bz + Math.sin(aim + sd * 2.45) * 3.6) - PITCH.halfW + .4) * .6, side = cost(1) <= cost(-1) ? 1 : -1;
  // The finish is watched from in front of the near post, on the side the ball did not go, so it crosses the frame into the net, unless that side is full of people.
  const gx = dir * PITCH.halfL, view = (p: number, l: number) => [.6, .45, .3, .2, .1, 0].reduce((n, b) => { const q = read(Math.max(0, c.goal - b)); return n + blocked(q, gx - dir * 4, p * l, q.ball.x, q.ball.z, -1); }, (p === (gz > 0 ? 1 : -1) ? .35 : 0) + (3.4 - l) * .12),
    seat = [[1, 3.4], [-1, 3.4], [1, 2.2], [-1, 2.2], [1, 4.8], [-1, 4.8]].map(([p, l]) => ({ p, l, n: view(p, l) })).reduce((a, b) => (b.n < a.n ? b : a)), post = seat.p, wide = seat.l / 3.4;
  const list: { shot: Shot; name: string; bare?: boolean }[] = [
    { name: 'strike', shot: (t, d, s, o) => { // over the shooter's shoulder: foot, ball and the goal it is going to, in one frame
      const k = smoother(t / d), p = s.players[who] ?? s.players[0], a = aim + side * lerp(2.5, 2.75, k), r = lerp(3.5, 3.9, k), hx = lerp(p.x, bx, .4), hz = lerp(p.z, bz, .4), m = clamp(.22 + .4 * k, 0, .6);
      V(o.p, hx + Math.cos(a) * r, lerp(1.05, 1.55, k), hz + Math.sin(a) * r); inside(o); V(o.t, lerp(hx, lerp(s.ball.x, gx, .25), m), lerp(.85, 1, k), lerp(hz, lerp(s.ball.z, gz, .25), m)); o.fov = lerp(44, 40, k); o.roll = side * .02; } },
    { name: 'goal', shot: (t, d, s, o) => { // beside the post: past the keeper and into the net
      const k = smooth(t / d); V(o.p, gx - dir * lerp(4.4, 3.7, k), lerp(1.15, 1.35, k), post * wide * lerp(3.6, 3.1, k)); inside(o); const f = clamp((s.ball.x * dir - (PITCH.halfL - 9)) / 9);
      V(o.t, lerp(gx - dir * 1.2, clamp(s.ball.x, -15.6, 15.6), .35 + .25 * f), .75 + s.ball.y * .2, lerp(gz * .5, s.ball.z, .5)); o.fov = 47; o.roll = 0; } },
    { name: 'face', bare: true, shot: (t, d, s, o) => { // from just above the crossbar, looking out: the shooter's face and the ball growing. Bar and net are behind the lens.
      const k = smooth(t / d), p = s.players[who] ?? s.players[0], mx = lerp(p.x, s.ball.x, .45), mz = lerp(p.z, s.ball.z, .45), cx = gx - dir * .25, cz = gz * .3 - post * .5, D = Math.max(3, Math.hypot(cx - mx, cz - mz)), gap = Math.hypot(p.x - s.ball.x, p.z - s.ball.z);
      V(o.p, cx, lerp(2.45, 2.3, k), cz); V(o.t, mx, .8 + s.ball.y * .3, mz); o.fov = clamp(2 * Math.atan(Math.max(2.1, gap * .42) / D) * 180 / Math.PI, 17, 50); o.roll = 0; } },
    { name: 'rail', shot: (t, d, s, o) => { // riding beside the ball
      V(o.p, s.ball.x - dir * 3, .8 + s.ball.y * .3, s.ball.z + side * 2.5); inside(o); V(o.t, s.ball.x + dir * 1.6, .6 + s.ball.y * .5, lerp(s.ball.z, gz, .3)); o.fov = lerp(50, 45, t / d); o.roll = 0; } },
  ];
  return list;
}
/** Behind the results: winners, one at a time, never still. */
export const winners = (team: number, n: number): Shot => (t, d, s, o) => {
  const i = team * TEAM_SIZE + (n % TEAM_SIZE), p = s.players[i], a = p.face + (n % 2 ? 1 : -1) * lerp(.5, .15, t / d); V(o.p, p.x + Math.cos(a) * 3.6, 1.35, p.z + Math.sin(a) * 3.6); inside(o); V(o.t, p.x, 1.02 + p.y * .5, p.z); o.fov = 42; o.roll = 0;
};
export const group = (team: number): Shot => (t, d, s, o) => { let x = 0, z = 0; for (let i = 0; i < OUTFIELD; i++) if (teamOf(i) === team) { x += s.players[i].x / TEAM_SIZE; z += s.players[i].z / TEAM_SIZE; } const a = lerp(-.3, .22, t / d), r = lerp(4.5, 3.8, smooth(t / d)); V(o.p, x + Math.cos(a) * r, lerp(1.25, 1.1, t / d), z + Math.sin(a) * r); inside(o); V(o.t, x, .92, z); o.fov = 40; o.roll = 0; };
