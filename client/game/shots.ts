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
/** Low dolly along one side's line-up, wherever the sim has stood them. */
export const lineup = (team: 0 | 1): Shot => (t, d, s, o) => {
  let x = 0, z = 0, zMin = 1e9, zMax = -1e9; for (let i = team * TEAM_SIZE; i < (team + 1) * TEAM_SIZE; i++) { const p = s.players[i]; x += p.x / TEAM_SIZE; z += p.z / TEAM_SIZE; zMin = Math.min(zMin, p.z); zMax = Math.max(zMax, p.z); }
  const k = t / d, dir = attackDir(team), spread = Math.max(2.5, zMax - zMin); V(o.p, x + dir * (spread * .62 + 2.9), 1.05 + .25 * k, z + lerp(-1, 1, k) * dir * 1.1); V(o.t, x, 1.12, z + lerp(-.35, .35, k) * dir); o.fov = 40; o.roll = dir * .02;
};
/** Scorer from the front, drifting round and closing in. Stays inside the cage so nothing gets between them and the lens. */
export const celebrate = (body: number, side: number): Shot => (t, d, s, o) => {
  const p = s.players[body] ?? s.players[0], k = smooth(t / d), a = p.face + side * lerp(.95, .25, k), r = lerp(5.4, 3.3, k);
  V(o.p, clamp(p.x + Math.cos(a) * r, -PITCH.halfL + .4, PITCH.halfL - .4), lerp(1.9, 1.15, k), clamp(p.z + Math.sin(a) * r, -PITCH.halfW + .4, PITCH.halfW - .4)); V(o.t, p.x, 1.05 + p.y * .6, p.z); o.fov = lerp(48, 40, k); o.roll = side * .035;
};
/** Straight after the ball crosses the line: hold on the net for a breath. */
export const netHold = (team: number): Shot => (t, d, s, o) => {
  const g = attackDir(team) * PITCH.halfL, k = t / d; V(o.p, g - attackDir(team) * lerp(6.4, 5.6, k), 1.5, s.ball.z * .3 + 3.4); V(o.t, g + attackDir(team) * .3, .95, clamp(s.ball.z, -1.6, 1.6) * .6); o.fov = 46; o.roll = 0;
};
const inside = (o: Pose) => { o.p.x = clamp(o.p.x, -PITCH.halfL + .35, PITCH.halfL - .35); o.p.z = clamp(o.p.z, -PITCH.halfW + .35, PITCH.halfW - .35); };

/** Replay angles. Clip metadata says where the strike and the finish happened. */
export function replayAngles(c: Clip, read: (t: number) => MatchState): { shot: Shot; name: string }[] {
  const dir = attackDir(c.team), at = read(c.strike), bx = at.ball.x, bz = at.ball.z, end = read(c.goal), gz = clamp(end.ball.z, -1.8, 1.8), side = bz > .5 ? -1 : bz < -.5 ? 1 : (c.scorer % 2 ? 1 : -1), who = c.scorer;
  return [
    { name: 'strike', shot: (t, d, s, o) => { // at the hip of the striker, swinging round to watch it go
      const p = s.players[who] ?? s.players[0], k = smoother(t / d), a = Math.atan2(gz - bz, dir * PITCH.halfL - bx) + Math.PI + side * lerp(1.15, .5, k), r = lerp(3.2, 3.9, k), fx = lerp(p.x, s.ball.x, .35 + .25 * k), fz = lerp(p.z, s.ball.z, .35 + .25 * k);
      V(o.p, lerp(bx, p.x, .5) + Math.cos(a) * r, lerp(.75, 1.25, k), lerp(bz, p.z, .5) + Math.sin(a) * r); inside(o); V(o.t, fx, lerp(.85, .95, k), fz); o.fov = lerp(44, 50, k); o.roll = side * .04; } },
    { name: 'goal', shot: (t, d, s, o) => { // from behind the net, everything coming at you
      const k = smooth(t / d); V(o.p, dir * (PITCH.halfL + PITCH.goalD + lerp(2.1, 1.5, k)), lerp(1.7, 1.35, k), gz * .35 - side * lerp(1.7, 1.1, k)); V(o.t, lerp(dir * 9, s.ball.x, .55), .8 + s.ball.y * .3, s.ball.z * .7); o.fov = 48; o.roll = 0; } },
    { name: 'rail', shot: (t, d, s, o) => { // riding a rail beside the ball
      const lag = 2.2; V(o.p, s.ball.x - dir * lag, .62 + s.ball.y * .35, s.ball.z + side * 2.7); inside(o); V(o.t, s.ball.x + dir * 1.8, .55 + s.ball.y * .5, s.ball.z * .9); o.fov = lerp(56, 50, t / d); o.roll = -side * .05; } },
    { name: 'high', shot: (t, d, s, o) => { const k = t / d; V(o.p, dir * lerp(4, 6, k), 7.8, -side * 5.5); V(o.t, lerp(dir * 10, s.ball.x, .6), .5, s.ball.z * .8); o.fov = 42; o.roll = 0; } },
  ];
}
/** Behind the results: winners, one at a time, never still. */
export const winners = (team: number, n: number): Shot => (t, d, s, o) => {
  const i = team * TEAM_SIZE + (n % TEAM_SIZE), p = s.players[i], a = p.face + (n % 2 ? 1 : -1) * lerp(.6, .1, t / d); V(o.p, p.x + Math.cos(a) * 3.6, 1.35, p.z + Math.sin(a) * 3.6); inside(o); V(o.t, p.x, 1.02 + p.y * .5, p.z); o.fov = 42; o.roll = 0;
};
export const group = (team: number): Shot => (t, d, s, o) => { let x = 0, z = 0; for (let i = 0; i < OUTFIELD; i++) if (teamOf(i) === team) { x += s.players[i].x / TEAM_SIZE; z += s.players[i].z / TEAM_SIZE; } const a = .9 + t / d * .7; V(o.p, x + Math.cos(a) * 7.5, 2.4, z + Math.sin(a) * 7.5); inside(o); V(o.t, x, .95, z); o.fov = 44; o.roll = 0; };
