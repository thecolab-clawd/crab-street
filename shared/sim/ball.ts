// Ball flight: gravity, bounce, roll, spin, walls with rounded corners, cage, goal frames and nets.
import { BALL_R, DT, GRAVITY, OUTFIELD, PITCH, attackDir, teamOf } from '../constants.ts';
import type { BallState } from '../types.ts';
import { clamp, hyp } from './math.ts';
import { BALL, SHOT } from './tune.ts';

const { halfL, halfW, wallH, cageH, cornerR, goalHalfW, goalH, goalD, postR } = PITCH;
/** Bits describing what was hit, plus the strongest impact, for events. */
export const HIT = { ground: 1, wall: 2, cage: 4, post: 8, net: 16 } as const;
export const hit = { bits: 0, v: 0 };
const note = (bit: number, v: number) => { hit.bits |= bit; if (v > hit.v) hit.v = v; };

export const inGoal = (b: { x: number }) => Math.abs(b.x) > halfL + BALL_R;

function reflect(b: BallState, nx: number, ny: number, nz: number, e: number, grip: number): number {
  const vn = b.vx * nx + b.vy * ny + b.vz * nz; if (vn >= 0) return 0;
  const j = -(1 + e) * vn; b.vx += j * nx; b.vy += j * ny; b.vz += j * nz;
  // lose a little along the surface too
  const k = 1 - grip, v2 = b.vx * nx + b.vy * ny + b.vz * nz;
  b.vx = v2 * nx + (b.vx - v2 * nx) * k; b.vy = v2 * ny + (b.vy - v2 * ny) * k; b.vz = v2 * nz + (b.vz - v2 * nz) * k;
  return -vn;
}
function side(b: BallState, nx: number, nz: number) {
  const low = b.y < wallH, v = reflect(b, nx, 0, nz, low ? BALL.wall : BALL.cage, low ? .04 : .2);
  if (v > .4) { note(low ? HIT.wall : HIT.cage, v); b.wall = 0; b.sy *= .4; }
}
/** Ball against a capsule axis point. */
function post(b: BallState, cx: number, cy: number, cz: number) {
  const dx = b.x - cx, dy = b.y - cy, dz = b.z - cz, d2 = dx * dx + dy * dy + dz * dz, r = postR + BALL_R;
  if (d2 >= r * r || d2 < 1e-12) return;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d;
  b.x = cx + nx * r; b.y = cy + ny * r; b.z = cz + nz * r;
  const v = reflect(b, nx, ny, nz, BALL.post, .02); if (v > .3) note(HIT.post, v);
}

/** Push the ball out of everything solid. Safe to call from any position. */
export function collide(b: BallState): void {
  const sx = b.x < 0 ? -1 : 1, sz = b.z < 0 ? -1 : 1, ax = b.x * sx, az = b.z * sz;
  if (ax > halfL - .5 && az < goalHalfW + .4 && b.y < goalH + .4) {
    post(b, sx * halfL, clamp(b.y, 0, goalH), sz * goalHalfW);
    post(b, sx * halfL, goalH, clamp(b.z, -goalHalfW, goalHalfW));
  }
  const x = b.x * sx, z = b.z * sz;
  if (x > halfL && z < goalHalfW && b.y < goalH) {           // inside the goal: the net swallows the pace
    const r = BALL_R; let v = 0;
    if (x > halfL + goalD - r) { b.x = sx * (halfL + goalD - r); v = Math.max(v, reflect(b, -sx, 0, 0, .06, .55)); }
    if (z > goalHalfW - r) { b.z = sz * (goalHalfW - r); v = Math.max(v, reflect(b, 0, 0, -sz, .06, .3)); }
    if (b.y > goalH - r) { b.y = goalH - r; v = Math.max(v, reflect(b, 0, -1, 0, .1, .3)); }
    if (v > .5) note(HIT.net, v);
  } else if (x > halfL - cornerR && z > halfW - cornerR) {
    const cx = halfL - cornerR, cz = halfW - cornerR, dx = x - cx, dz = z - cz, d = hyp(dx, dz), r = cornerR - BALL_R;
    if (d > r) { const nx = dx / d, nz = dz / d; b.x = sx * (cx + nx * r); b.z = sz * (cz + nz * r); side(b, -nx * sx, -nz * sz); }
  } else {
    if (z > halfW - BALL_R) { b.z = sz * (halfW - BALL_R); side(b, 0, -sz); }
    if (x > halfL - BALL_R && !(z < goalHalfW && b.y < goalH)) { b.x = sx * (halfL - BALL_R); side(b, -sx, 0); }
  }
  if (b.y > cageH - BALL_R) { b.y = cageH - BALL_R; const v = reflect(b, 0, -1, 0, BALL.cage, .15); if (v > .4) note(HIT.cage, v); }
  if (b.y < BALL_R) {
    b.y = BALL_R;
    if (b.vy < 0) {
      const v = -b.vy;
      if (v < BALL.settle) b.vy = 0;
      else {
        b.vy = v * BALL.bounce; note(HIT.ground, v);
        // the bounce trades some spin for pace, so topspin kicks on and backspin checks
        b.vx += (-b.sz * BALL_R - b.vx) * .08; b.vz += (b.sx * BALL_R - b.vz) * .08;
      }
    }
  }
}

/** One tick of free flight, sub-stepped so even a FULL SEND cannot pass through a post. */
export function flyBall(b: BallState): void {
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), n = clamp(Math.ceil(sp * DT / BALL.stepLen), 1, 16), h = DT / n;
  for (let i = 0; i < n; i++) {
    const grounded = b.y <= BALL_R + .004 && Math.abs(b.vy) < BALL.settle;
    if (grounded) {
      const v = hyp(b.vx, b.vz);
      if (v > 0) {
        const nv = Math.max(0, v - (BALL.roll0 + BALL.rollK * v) * h), k = nv / v, bend = b.sy * BALL.magnus * .45 * h;
        const vx = b.vx * k, vz = b.vz * k; b.vx = vx + vz * bend; b.vz = vz - vx * bend;
      }
      b.vy = 0; b.y = BALL_R;
      const f = Math.min(1, 12 * h); b.sz += (-b.vx / BALL_R - b.sz) * f; b.sx += (b.vz / BALL_R - b.sx) * f; b.sy -= b.sy * Math.min(1, BALL.spinRoll * h);
    } else {
      const m = BALL.magnus, d = 1 - BALL.air * h;
      const ax = m * (b.sy * b.vz - b.sz * b.vy), ay = m * (b.sz * b.vx - b.sx * b.vz) * .5, az = m * (b.sx * b.vy - b.sy * b.vx);
      b.vx = (b.vx + ax * h) * d; b.vy = (b.vy + (ay - GRAVITY) * h) * d; b.vz = (b.vz + az * h) * d;
      const k = 1 - BALL.spinAir * h; b.sx *= k; b.sy *= k; b.sz *= k;
    }
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    collide(b);
  }
}
/** A cross for someone in shooting range sits up as it gets there: time to see it, set yourself and hit it. Depends on the ball alone, so its flight can be foreseen. */
export function hang(b: BallState): void {
  if (b.kind !== 1 || b.target < 0 || b.target >= OUTFIELD || b.y < .9 || b.vy > 1.5 || attackDir(teamOf(b.target)) * b.tx < halfL - 9.5 || hyp(b.x - b.tx, b.z - b.tz) > SHOT.hangR) return;
  b.vy += GRAVITY * SHOT.hang * DT; const k = 1 - 1.6 * DT; b.vx *= k; b.vz *= k;
}
/** Keep a body inside the court (bodies never enter the goals). */
export function clampBody(p: { x: number; z: number; vx: number; vz: number }, r: number): boolean {
  const sx = p.x < 0 ? -1 : 1, sz = p.z < 0 ? -1 : 1, x = p.x * sx, z = p.z * sz, cx = halfL - cornerR, cz = halfW - cornerR;
  let nx = 0, nz = 0;
  if (x > cx && z > cz) {
    const dx = x - cx, dz = z - cz, d = hyp(dx, dz); if (d <= cornerR - r) return false;
    nx = dx / d; nz = dz / d; p.x = sx * (cx + nx * (cornerR - r)); p.z = sz * (cz + nz * (cornerR - r));
  } else {
    if (x > halfL - r) { p.x = sx * (halfL - r); nx = 1; }
    if (z > halfW - r) { p.z = sz * (halfW - r); nz = 1; }
    if (!nx && !nz) return false;
  }
  const vn = p.vx * nx * sx + p.vz * nz * sz; if (vn > 0) { p.vx -= vn * nx * sx; p.vz -= vn * nz * sz; }
  return true;
}
