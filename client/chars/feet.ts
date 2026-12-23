// Where each foot is, always. A planted foot is pinned to the world; a swinging one flies to where the body will need it.
// Acts may take a foot over at any time; every hand-over starts from the foot's present place and speed, so nothing ever jumps.
import { PK, TAU, clamp, hump, keys, lerp, ss, wrapPi, type Pose } from './pose.ts';

export interface FootPose { x: number; y: number; z: number; pitch: number; yaw: number; roll: number }
const zero = (): FootPose => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 });
const F = ['x', 'y', 'z', 'pitch', 'yaw', 'roll'] as const, FAST = { x: 14, y: 12, z: 16, pitch: 25, yaw: 12, roll: 12 };
interface Foot {
  planted: boolean; auto: boolean; key: string; wx: number; wz: number; wyaw: number; cur: FootPose; vel: FootPose; from: FootPose; v: number;
  off: FootPose; ov: FootPose; ot: number; od: number;               // what is left of the motion this foot was taken from
  w: number; hop: boolean; near: number; stepping: boolean; air: number; full: number; early: boolean; // full: how much of a proper stride there is time for
}
export interface Touch {
  foot: number; tau: number; every: number;                         // which foot meets the ball next, in how many seconds; ticks between touches
  pose: FootPose;                                                   // where that foot must be at that moment
  last: number; since: number; done: FootPose | null; gx: number; gz: number; // the touch before: foot, seconds ago, its pose, and the way the ball went
}
export interface Gait {
  vx: number; vz: number;          // own-frame velocity (+x left, +z ahead), character units per second
  width: number;                   // half stance width at rest
  stagger: number;                 // one foot ahead of the other at rest
  lx: number; lz: number;          // lean, radians: feet land on the far side of it so the body can push
  toes: number; lift: number; cadence: number; wide: number;         // personal habits
  yawL?: number; yawR?: number;    // feet turned out at rest, when posing
  touch?: Touch;
}
/** A stride as an animator would key it: leave, heel up behind, passing, knee through, reach, claw back, land. Rows: how far along (−1 behind, 1 ahead), height, heel pitch. */
const U = [0, 0.12, 0.3, 0.5, 0.7, 0.86, 1], row = (v: number[]) => v.flatMap((q, i) => [U[i], q]);
const SWING = [
  { sp: 1.2, a: row([-1, -1.02, -0.6, 0.05, 0.72, 1.02, 1]), y: row([0, 0.06, 0.09, 0.065, 0.055, 0.05, 0]), p: row([0.75, 0.85, 0.6, 0.2, -0.12, -0.28, -0.26]) },
  { sp: 3.2, a: row([-1, -1.14, -0.8, -0.05, 0.74, 1.08, 1]), y: row([0, 0.14, 0.26, 0.24, 0.17, 0.08, 0]), p: row([0.95, 1.2, 1.15, 0.7, 0.1, -0.16, -0.16]) },
  { sp: 5.3, a: row([-1, -1.2, -0.84, -0.04, 0.76, 1.14, 1]), y: row([0, 0.18, 0.38, 0.38, 0.29, 0.13, 0]), p: row([1.05, 1.42, 1.5, 0.98, 0.24, -0.06, -0.07]) },
  { sp: 7.6, a: row([-1, -1.22, -0.84, 0, 0.82, 1.2, 1]), y: row([0, 0.2, 0.47, 0.49, 0.39, 0.19, 0]), p: row([1.12, 1.55, 1.8, 1.3, 0.36, 0.04, 0.04]) },
];
const HZ = [0, 0.95, 1.2, 1.0, 2.5, 1.32, 4, 1.5, 5.3, 1.64, 7.6, 2.12], STANCE = [0, 0.64, 1.5, 0.6, 2.6, 0.45, 4, 0.36, 5.3, 0.3, 7.6, 0.25];

export class Feet {
  readonly f: [Foot, Foot] = [0, 1].map(() => ({ planted: true, auto: true, key: '', wx: 0, wz: 0, wyaw: 0, cur: zero(), vel: zero(), from: zero(), v: 0, off: zero(), ov: zero(), ot: 9, od: 0.1, w: 1, hop: false, near: 0, stepping: false, air: 0, full: 1, early: false })) as unknown as [Foot, Foot];
  /** Left foot's place in the stride, 0..1; the right follows by half a stride (less when shuffling). */
  phase = 0; stance = 0.6; moving = false; speed = 0; hz = 1; leg = 0.8;
  /** Eased: how much of a run it is, how much of a shuffle, and which way it goes. A flick of the shoulders does not change a gait. */
  run = 0; odd = 0; fwd = 1; lat = 0;
  private px = 0; private pz = 0; private c = 1; private s = 0; private yaw = 0; private h = 1; private dt = 0; private used = [false, false]; private fresh = true; private bx = 0; private bz = 0;

  /** Tell the feet where the body is this frame. yaw is the model's own (0 looks along world +z). */
  begin(px: number, pz: number, yaw: number, h: number, dt: number) {
    if (Math.hypot(px - this.px, pz - this.pz) > 0.7 + 14 * dt) this.fresh = true;   // teleported: a new kick-off or a netcode snap
    const ux = dt > 0 ? (px - this.px) / dt : 0, uz = dt > 0 ? (pz - this.pz) / dt : 0; this.c = Math.cos(yaw); this.s = Math.sin(yaw); if (dt > 0) { this.bx = this.fresh ? 0 : (ux * this.c - uz * this.s) / h; this.bz = this.fresh ? 0 : (ux * this.s + uz * this.c) / h; }
    this.px = px; this.pz = pz; this.yaw = yaw; this.h = h; this.dt = dt; this.used[0] = this.used[1] = false;
    if (this.fresh) { this.fresh = false; for (const i of [0, 1]) { const f = this.f[i]; f.cur = { ...zero(), x: i ? -0.135 : 0.135, z: 0.09, yaw: 0.17 }; f.vel = zero(); f.key = ''; f.ot = 9; f.stepping = false; f.near = 0; f.hop = false; f.wyaw = this.yaw + 0.17 * (i ? -1 : 1); this.pin(f); } }
  }
  reset() { this.fresh = true; }
  private pin(f: Foot) { const x = f.cur.x * this.h, z = f.cur.z * this.h; f.wx = this.px + x * this.c + z * this.s; f.wz = this.pz - x * this.s + z * this.c; f.planted = true; f.auto = true; }
  private lx(f: Foot) { const dx = f.wx - this.px, dz = f.wz - this.pz; return (dx * this.c - dz * this.s) / this.h; }
  private lz(f: Foot) { const dx = f.wx - this.px, dz = f.wz - this.pz; return (dx * this.s + dz * this.c) / this.h; }
  private left(f: Foot, n: (typeof F)[number]) { if (f.ot > f.od * 1.6) return 0; const w = 5.5 / f.od; return (f.off[n] + (f.ov[n] + w * f.off[n]) * f.ot) * Math.exp(-w * f.ot); }
  private show(i: number, t: FootPose, plant: number) {
    const f = this.f[i], idt = this.dt > 0 ? 1 / this.dt : 0; f.ot += this.dt; let up = 0, tip = 0;
    if (f.hop) { const q = Math.sin(Math.PI * clamp(f.ot / f.od)); up = 0.085 * q; tip = 0.45 * q; if (f.ot >= f.od) f.hop = false; else plant = 0; }
    for (const n of F) { const was = f.cur[n]; let v = t[n] + (f.hop && n === 'x' || f.hop && n === 'z' ? f.off[n] * (1 - ss(0, 1, f.ot / f.od)) : this.left(f, n)); if (n === 'y') v = Math.max(t.y < 0 ? t.y : 0, v + up); if (n === 'pitch') v += tip; f.cur[n] = v; if (idt) f.vel[n] = clamp((v - was) * idt, -FAST[n], FAST[n]); }
    f.w += clamp(plant - f.w, -this.dt * 11, this.dt * 14); this.used[i] = true;
  }
  /** Start a new intention for a foot from where it is and how it is moving; (vx, vz) is how the new target moves. */
  private take(f: Foot, t: FootPose, ease: number, vx = 0, vz = 0) {
    for (const n of F) { f.off[n] = f.cur[n] - t[n]; f.ov[n] = ease > 0.045 ? f.vel[n] * 0.8 : 0; } if (ease > 0.045) { f.ov.x -= vx; f.ov.z -= vz; } f.off.yaw = clamp(wrapPi(f.off.yaw), -1.5, 1.5); f.ot = 0; f.od = Math.max(0.012, ease); f.hop = false;
  }
  /** A held foot the body has run away from skips forward to catch up, rather than dragging the hips into the splits. */
  private skip(f: Foot, i: number) {
    const x = this.lx(f), z = this.lz(f), v = Math.hypot(this.bx, this.bz); if (f.hop || v < 0.8 || Math.hypot(x, z - 0.05) < 0.4 || x * this.bx + z * this.bz > 0) return;
    const a = Math.min(0.32, v * 0.09), keep = { ...f.cur }; f.cur = { ...f.cur, x: (i ? -0.12 : 0.12) + (this.bx / v) * a, z: 0.04 + (this.bz / v) * a }; this.pin(f); for (const n of F) { f.off[n] = 0; f.ov[n] = 0; } f.off.x = keep.x - f.cur.x; f.off.z = keep.z - f.cur.z; f.cur = keep; f.ot = 0; f.od = 0.13; f.hop = true;
  }

  /** Pin a foot where it stands (or where it would come down). */
  hold(i: number, pitch = 0) {
    const f = this.f[i], side = i ? -1 : 1; if (f.key !== 'hold') { f.wyaw = this.yaw + clamp(f.cur.yaw, -0.6, 1.2) * side; const flew = !f.planted; if (flew) this.pin(f); f.key = 'hold'; f.auto = true; f.planted = true; this.take(f, { x: this.lx(f), y: 0, z: this.lz(f), pitch, yaw: clamp(f.cur.yaw, -0.6, 1.2), roll: 0 }, 0.08, -this.bx, -this.bz); f.off.x = f.off.z = f.ov.x = f.ov.z = 0; }
    this.skip(f, i);
    let yw = wrapPi(f.wyaw - this.yaw) * side; if (yw > 1.1 || yw < -0.7) { yw = clamp(yw, -0.7, 1.1); f.wyaw = this.yaw + yw * side; } // swivel on the ball of the foot
    this.show(i, { x: this.lx(f), y: 0, z: this.lz(f), pitch, yaw: yw, roll: 0 }, 1);
  }
  /** Put a planted foot down at a chosen spot, then pin it there. `id` names the plant: a new one is a new step. */
  plantAt(i: number, x: number, z: number, yaw = 0.1, ease = 0.07, pitch = 0, id = 'at') {
    const f = this.f[i]; if (f.key !== id) {
      const d = Math.hypot(x - f.cur.x, z - f.cur.z);
      if (f.planted && f.cur.y < 0.01 && d < 0.2) { f.wyaw = this.yaw + clamp(f.cur.yaw, -0.6, 1) * (i ? -1 : 1); this.take(f, { ...zero(), x: this.lx(f), z: this.lz(f), yaw: f.cur.yaw, pitch }, ease); f.off.x = f.off.z = f.ov.x = f.ov.z = 0; } // near enough: a real foot stays down
      else { const keep = { ...f.cur }; f.cur = { ...zero(), x, z, yaw }; f.wyaw = this.yaw + yaw * (i ? -1 : 1); this.pin(f); f.cur = keep; this.take(f, { ...zero(), x, z, yaw, pitch }, Math.max(ease, Math.min(0.1, d * 0.2)), -this.bx, -this.bz); }
      f.key = id;
    }
    this.skip(f, i); f.planted = true; f.auto = true;
    const far = Math.min(0.3, Math.hypot(f.off.x, f.off.z)), k = far < 0.03 ? 1 : clamp((f.ot + this.dt) / f.od), arc = f.hop ? 0 : 0.28 * far * Math.sin(Math.PI * Math.sqrt(k)); this.show(i, { ...zero(), y: arc, x: this.lx(f), z: this.lz(f), pitch, yaw: clamp(wrapPi(f.wyaw - this.yaw) * (i ? -1 : 1), -0.7, 1.1) }, ss(0.3, 0.9, k));
  }
  /** Drive a foot directly. A new key means a new intention: the change is eased over `ease` seconds. */
  put(i: number, key: string, t: Partial<FootPose>, ease = 0.08, plant = 0) { const f = this.f[i], v = { ...zero(), ...t }; if (f.key !== key) { f.key = key; this.take(f, v, ease); } f.planted = false; f.auto = false; f.v = 0; this.show(i, v, plant); }
  /** World-locked distance from the hip: beyond this the leg cannot follow. */
  far(i: number) { const f = this.f[i]; return Math.hypot(f.cur.x, f.cur.z); }
  /** Which foot plays the ball next, tau seconds from now, given that foot `last` played it before: the one that will be swinging through at that moment with the least hurry. At pace that is often the same one again. */
  partner(last: number, tau: number, cadence: number) {
    if (this.speed < 1.4 || !this.moving) return last; const nat = keys(this.speed, HZ) * cadence, cost = (i: number) => {
      let need = this.stance + 0.76 * (1 - this.stance) - this.phase - i * 0.5, best = 9; need -= Math.floor(need);
      for (let k = 0; k < 3; k++) { const e = Math.log(Math.max(0.02, need + k) / Math.max(tau, 0.05) / nat); best = Math.min(best, e < 0 ? -2.5 * e : e); } return best; // quick feet are football, slow ones are floating
    }; return cost(1 - last) <= cost(last) + 0.08 ? 1 - last : last;
  }
  /** Make foot i the next to land. */
  landNext(i: number, u = 0.7) { this.phase = this.stance + u * (1 - this.stance) - i * 0.5; this.phase -= Math.floor(this.phase); this.moving = true; }
  /** Along the way we are going, how far the left foot is ahead of the right, about -1..1. */
  get scissor() { const v = Math.hypot(this.bx, this.bz), dx = v > 0.3 ? this.bx / v : 0, dz = v > 0.3 ? this.bz / v : 1, a = this.f[0].cur, b = this.f[1].cur; return ((a.x - b.x - 0.2 * Math.abs(dx)) * dx + (a.z - b.z) * dz) / 0.95; }

  /** Walk, jog, sprint, shuffle, backpedal, stand: whichever feet no act has claimed this frame. */
  gait(g: Gait) {
    const dt = this.dt, sp = Math.hypot(g.vx, g.vz), dx = sp > 0.05 ? g.vx / sp : 0, dz = sp > 0.05 ? g.vz / sp : 1, k = this.dt > 0 ? 1 - Math.exp(-dt * 13) : 1; if (sp > 0.05) { this.lat += (dx - this.lat) * k; this.fwd += (dz - this.fwd) * k; } const side = ss(0.35, 0.9, Math.abs(this.lat)), back = ss(0.2, 0.8, -this.fwd), odd = this.odd = Math.max(side, back), effort = clamp(Math.hypot(g.lx, g.lz) / 0.35);
    this.speed = sp; this.run += (ss(1.8, 4.6, sp) * (1 - odd) - this.run) * k;
    let hz = lerp(keys(sp, HZ) * g.cadence, lerp(keys(sp, [0, 1.5, 1, 2.3, 2, 3.0, 3, 3.5, 6, 3.7]), keys(sp, [0, 1.2, 2, 1.8, 4, 2.4, 6, 2.8]), back * (1 - side)), odd) * (1 + lerp(0.3, 0.12, odd) * effort * (sp > 1 ? 1 : 0)); hz = Math.min(hz, lerp(3.4, 3.7, odd));
    const go = this.moving ? sp > 0.35 : sp > 0.55, T = g.touch;
    if (go && !this.moving) { // the trailing foot leaves first
      const a = this.f[0].cur, b = this.f[1].cur, second = a.x * dx + a.z * dz < b.x * dx + b.z * dz ? 0 : 1; this.phase = this.stance + 0.02 - second * 0.5; this.phase -= Math.floor(this.phase);
    }
    this.moving = go;
    if (go) {
      this.stance = lerp(keys(sp, STANCE), lerp(keys(sp, [0, 0.6, 1.5, 0.46, 3, 0.4, 4, 0.34]), keys(sp, [0, 0.62, 2, 0.5, 4, 0.4]), back * (1 - side)), odd);
      if (T && T.every > 0 && T.tau < 0.5) { // steps fall in with the touches: the foot that plays the ball is coming through as it does
const st = this.stance, nat = clamp(hz, 1.4, 3.2), need = st + 0.76 * (1 - st) - this.phase - T.foot * 0.5, n = Math.round(nat * T.tau - need); hz = clamp((need + n) / Math.max(T.tau, 0.05), nat * 0.85, Math.max(nat * 1.45, 3)); // whole strides are added or dropped before the rhythm is bent
      }
      this.stance = clamp(Math.min(this.stance, (0.98 * this.leg * hz) / Math.max(sp, 0.01)), 0.16, 0.66); this.phase = (this.phase + hz * dt) % 1; this.hz = hz;
    }
    const st = this.stance, travel = (sp * st) / hz, wide = lerp(lerp(0.112, 0.068, this.run) + g.wide, 0.29 * side + 0.15 * (1 - side), odd), A = travel * 0.47 * (1 - side) + Math.min(travel * 0.5, wide - 0.115) * side, tier = SWING.findIndex(q => q.sp > sp), hi = tier < 0 ? 3 : Math.max(1, tier), lo = hi - 1, mix = clamp((sp - SWING[lo].sp) / (SWING[hi].sp - SWING[lo].sp));
    const at = (k: 'a' | 'y' | 'p', u: number) => lerp(keys(u, SWING[lo][k]), keys(u, SWING[hi][k]), mix);
    for (const i of [0, 1]) {
      if (this.used[i]) continue; const f = this.f[i], sd = i ? -1 : 1;
      if (!f.auto || (!go && !f.planted && !f.stepping)) { f.auto = true; f.planted = false; f.from = { ...f.cur }; f.key = ''; f.ot = 9; f.v = 0; f.stepping = !go; f.air = 0; f.full = this.f[1 - i].planted ? 1 : 0; }
      if (f.key) f.key = '';
      if (go) {
        f.stepping = false; const fr = (this.phase + i * 0.5) % 1, u = (fr - st) / (1 - st), mine = T && T.foot === i && T.tau < 0.11, rx = this.lx(f) - 0.09 * sd, rz = this.lz(f), left = -(rx * dx + rz * dz), wound = wrapPi(f.wyaw - this.yaw) * sd;
        if (f.planted && ((u >= 0 && u < 0.55) || mine || left > 0.47 * (this.leg / 0.8) || (left > 0 && Math.hypot(rx, rz) > 0.56) || ((wound > 1.05 || wound < -0.7) && this.f[1 - i].planted))) { f.planted = false; f.from = { ...f.cur }; f.v = 0; f.air = 0; f.early = u < 0; }
        if (!f.planted) {
          // Time left in the air decides the pace, so an early touch or a change of rhythm never makes the foot leap.
          if (u >= 0) f.early = false; let rem = u >= 0 ? ((1 - u) * (1 - st)) / Math.max(hz, 1.5) : f.early ? (1 - fr) / Math.max(hz, 1.5) : 0.035; if (sp < 2.4 && !this.f[1 - i].planted) rem = Math.min(rem, 0.09 * (1 - f.v) + 0.01); // no flight at a walk
          if (f.air === 0) f.full = clamp((rem * hz) / (0.85 * (1 - st)), 0.25); f.air += dt; f.v = Math.min(1, f.v + Math.min(dt / 0.085, (dt * (1 - f.v)) / Math.max(rem, dt))); if (f.v > 0.985) f.v = 1;
          const v = f.v, a = f.from, lead = { x: wide * sd - g.lx * 0.36, z: 0.045 - 0.07 * this.run - g.lz * 0.34 }, fwd = 1 - odd, C = (q: number) => lerp(keys(q, [0, -1, 0.5, -0.05, 0.85, 1.02, 1, 1]), at('a', q), fwd) * A, k = 1 - ss(0, 0.72, v);
          const c0 = C(0), cv = C(v), H = f.full * lerp(1, 0.75, odd) * g.lift * (T ? 0.72 : 1) * (1 - 0.35 * effort * (g.lz < 0 ? 1 : 0)), yk = lerp(0.075 * hump(0, 0.45, 1, v), at('y', v), fwd) * H, land = lerp(lerp(0.05, 0.3, back), at('p', 1), fwd) - (g.lz < -0.08 ? 0.22 : 0);
          const pt = lerp(0.3 * hump(0, 0.35, 0.9, v) + land * ss(0.6, 1, v), at('p', v) * lerp(1, f.full, 1 - ss(0.75, 1, v)), fwd);
          const t: FootPose = { x: lead.x + dx * cv + (a.x - (lead.x + dx * c0)) * k + sd * 0.025 * hump(0.15, 0.45, 0.8, v), y: Math.max(a.y * (1 - ss(0, 0.6, v)) + yk, 0.024 * ss(0, 0.12, v) * (v >= 1 && !(T && f.near > 0.12) ? 0 : 1)), z: lead.z + dz * cv + (a.z - (lead.z + dz * c0)) * k, pitch: lerp(a.pitch, pt, ss(0, 0.22, v)), yaw: lerp(a.yaw, 0.06 + g.toes * 0.6 + 0.2 * side, ss(0, 0.6, v)), roll: a.roll * (1 - v) };
          t.x += sd * Math.max(0, 0.16 - (t.x - (this.f[1 - i].planted ? this.lx(this.f[1 - i]) : this.f[1 - i].cur.x)) * sd) * side * ss(0, 0.3, v); // sidestepping, the feet close up but keep a shoe's width between the heels, which the turned-out toes bring closer
          if (T) this.meet(t, i, T); this.show(i, t, ss(0.6, 0.97, v) * (T ? 1 - f.near : 1)); // a foot out at the ball bears no weight
          if (v >= 1 && !(T && f.near > (this.f[1 - i].planted ? 0.12 : 0.5))) { f.wyaw = this.yaw + f.cur.yaw * sd; this.pin(f); f.off = { ...zero(), y: f.cur.y, pitch: 0, roll: f.cur.roll }; f.ov = zero(); f.ot = 0; f.od = 0.05; f.from = { ...f.cur }; f.air = 0; }
          continue;
        }
        const q = u >= 0.5 ? 0 : clamp(u >= 0 ? 1 : fr / st), push = lerp(lerp(0.72, 1.08, this.run), 0.3 * (1 - back), odd); let yw = wrapPi(f.wyaw - this.yaw) * sd; yw = clamp(yw, -0.85, 1.2);
        const t: FootPose = { x: this.lx(f), y: 0, z: this.lz(f), pitch: f.from.pitch * (1 - ss(0, 0.2, q)) + push * Math.pow(ss(0.38, 1.02, q), 1.25), yaw: yw, roll: 0 }; if (T) this.meet(t, i, T); this.show(i, t, 1 - f.near * (T ? 1 : 0)); continue;
      }
      // Standing: take a small step whenever the foot has been left somewhere uncomfortable, one foot at a time.
      const rest = { x: g.width * sd, z: 0.085 + g.stagger * sd, yaw: (i ? g.yawR : g.yawL) ?? 0.15 + g.toes }, other = this.f[1 - i];
      if (f.planted) {
        const ex = this.lx(f) - rest.x, ez = this.lz(f) - rest.z, yw = wrapPi(f.wyaw - this.yaw) * sd, bad = Math.hypot(ex, ez) / 0.12 + Math.abs(yw - rest.yaw) / 0.6;
        if (bad > 1 && other.planted && !other.stepping) { f.planted = false; f.stepping = true; f.v = 0; f.full = 1; f.from = { ...f.cur }; }
        else { const t: FootPose = { x: this.lx(f), y: 0, z: this.lz(f), pitch: f.from.pitch > 0 ? 0 : f.from.pitch * (1 - ss(0, 0.05, f.ot)), yaw: clamp(yw, -0.6, 1), roll: 0 }; if (T) this.meet(t, i, T); this.show(i, t, 1 - f.near * (T ? 1 : 0)); continue; }
      }
      // Stopped with both feet in the air: the lower one goes straight down, or he hangs there.
      f.v = Math.min(1, f.v + dt / (!other.planted && f.near < 0.3 && (f.cur.y <= other.cur.y || other.near >= 0.3) ? 0.07 : 0.19)); const v = f.v, e = ss(0, 0.92, v), a = f.from, dist = Math.hypot(rest.x - a.x, rest.z - a.z);
      const t: FootPose = { x: lerp(a.x, rest.x, e) + g.vx * 0.06, y: a.y * (1 - e) + f.full * hump(0, 0.42, 1, v) * Math.min(0.11, 0.035 + dist * 0.14), z: lerp(a.z, rest.z, e) + g.vz * 0.06, pitch: lerp(a.pitch, 0, e) + 0.35 * hump(0, 0.3, 0.85, v), yaw: lerp(a.yaw, rest.yaw, e), roll: a.roll * (1 - e) }; if (T) this.meet(t, i, T);
      this.show(i, t, e); if (v >= 1 && f.near < 0.02) { f.stepping = false; f.wyaw = this.yaw + f.cur.yaw * sd; this.pin(f); f.from = { ...f.cur, pitch: 0 }; }
    }
  }
  /** Bend a stride so the foot is on the ball at the touch, goes a little way with it, and leaves cleanly. */
  private meet(t: FootPose, i: number, T: Touch) {
    const f = this.f[i], o = this.f[1 - i], brisk = 1 - 0.42 * ss(3.5, 7, this.speed) /* at pace the ball gets a dab, and the leg goes back to running */, before = T.foot === i ? ss(0.15 * brisk, 0.004, T.tau) : 0, after = T.last === i && T.done ? ss(0.12 * brisk, 0.0, T.since) : 0, stand = this.speed < 2.2 && (o.near > 0.02 || !(o.planted || o.v > 0.55)) /* at this pace nobody leaves the floor: one foot plays, the other carries him */, want = stand ? 0 : Math.max(before, after), most = this.dt * (this.speed < 2.2 ? 11 : 26); f.near += clamp(want - f.near, -most, most); const k = f.near; if (k <= 0.001) return;
    const d = after > before && T.done ? T.done : T.pose, s = after > before ? T.since : 0; for (const n of F) t[n] = lerp(t[n], d[n], k); t.x += T.gx * s * k; t.z += T.gz * s * k; t.y = Math.max(t.y, 0) + (s > 0 ? 0.05 * ss(0, 0.06, s) * k : 0);
  }
  write(p: Pose) { for (const i of [0, 1]) { const o = i ? PK.ftXR : PK.ftXL, c = this.f[i].cur; p[o] = c.x; p[o + 1] = c.y; p[o + 2] = c.z; p[o + 3] = c.pitch; p[o + 4] = c.yaw; p[o + 5] = c.roll; p[o + 7] = this.f[i].w; } }
  /** How far the standing leg is wound up against the body's turn, + when the foot still points to his left. */
  get wind() { let a = 0, n = 0; for (const f of this.f) if (f.planted && f.auto) { a += clamp(wrapPi(f.wyaw - this.yaw), -1.2, 1.2) * f.w; n += f.w; } return n > 0.2 ? a / n : 0; }
  get beat() { return this.phase * TAU; }
}
