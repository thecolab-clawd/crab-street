// Where each foot is, always. A planted foot is pinned to the world; a swinging one flies to where the body will need it.
// Acts may take a foot over at any time; every hand-over starts from the foot's present position, so nothing ever jumps.
import { PK, TAU, clamp, hump, keys, lerp, ss, wrapPi, type Pose } from './pose.ts';

export interface FootPose { x: number; y: number; z: number; pitch: number; yaw: number; roll: number }
const zero = (): FootPose => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 });
const F = ['x', 'y', 'z', 'pitch', 'yaw', 'roll'] as const;
interface Foot { planted: boolean; auto: boolean; key: string; wx: number; wz: number; wyaw: number; cur: FootPose; from: FootPose; u0: number; off: FootPose; ot: number; od: number; w: number; hop: boolean; near: number; stepT: number; stepping: boolean }
export interface Gait {
  vx: number; vz: number;          // own-frame velocity (+x left, +z ahead), character units per second
  width: number;                   // half stance width at rest
  stagger: number;                 // one foot ahead of the other at rest
  touch?: { t: number; foot: number; every: number; since: number; last: number; x: number; y: number; z: number };
}
export class Feet {
  readonly f: [Foot, Foot] = [0, 1].map(() => ({ planted: true, auto: true, key: '', wx: 0, wz: 0, wyaw: 0, cur: zero(), from: zero(), u0: 0, off: zero(), ot: 1, od: 0.1, w: 1, hop: false, near: 0, stepT: 0, stepping: false })) as unknown as [Foot, Foot];
  /** Left foot's place in the stride, 0..1; the right is half a stride on. */
  phase = 0; stance = 0.6; moving = false; speed = 0; run = 0;
  private px = 0; private pz = 0; private c = 1; private s = 0; private yaw = 0; private h = 1; private dt = 0; private used = [false, false]; private fresh = true; private bx = 0; private bz = 0;

  /** Tell the feet where the body is this frame. yaw is the model's own (0 looks along world +z). */
  begin(px: number, pz: number, yaw: number, h: number, dt: number) {
    if (Math.hypot(px - this.px, pz - this.pz) > 0.7 + 14 * dt) this.fresh = true;   // teleported: a new kick-off or a netcode snap
    const ux = dt > 0 ? (px - this.px) / dt : 0, uz = dt > 0 ? (pz - this.pz) / dt : 0; this.c = Math.cos(yaw); this.s = Math.sin(yaw); if (dt > 0) { this.bx = this.fresh ? 0 : (ux * this.c - uz * this.s) / h; this.bz = this.fresh ? 0 : (ux * this.s + uz * this.c) / h; }
    this.px = px; this.pz = pz; this.yaw = yaw; this.h = h; this.dt = dt; this.used[0] = this.used[1] = false;
    if (this.fresh) { this.fresh = false; for (const i of [0, 1]) { const f = this.f[i]; f.cur = { ...zero(), x: i ? -0.135 : 0.135, z: 0.09 }; f.key = ''; f.ot = f.od; f.stepping = false; this.pin(f); } }
  }
  reset() { this.fresh = true; }
  private pin(f: Foot) { const x = f.cur.x * this.h, z = f.cur.z * this.h; f.wx = this.px + x * this.c + z * this.s; f.wz = this.pz - x * this.s + z * this.c; f.planted = true; f.auto = true; }
  private lx(f: Foot) { const dx = f.wx - this.px, dz = f.wz - this.pz; return (dx * this.c - dz * this.s) / this.h; }
  private lz(f: Foot) { const dx = f.wx - this.px, dz = f.wz - this.pz; return (dx * this.s + dz * this.c) / this.h; }
  private show(i: number, t: FootPose, plant: number) {
    const f = this.f[i]; f.ot += this.dt; const k = f.ot >= f.od ? 0 : 1 - ss(0, 1, f.ot / f.od); for (const n of F) f.cur[n] = t[n] + f.off[n] * k;
    if (f.hop) { const q = Math.sin(Math.PI * clamp(f.ot / f.od)); f.cur.y += 0.085 * q; f.cur.pitch += 0.45 * q; if (k === 0) f.hop = false; else plant = 0; }
    f.w += clamp(plant - f.w, -this.dt * 14, this.dt * 14); this.used[i] = true;
  }
  private take(f: Foot, key: string, t: FootPose, ease: number) { if (f.key === key) return; f.key = key; for (const n of F) f.off[n] = f.cur[n] - t[n]; f.off.yaw = clamp(wrapPi(f.off.yaw), -1.5, 1.5); f.ot = 0; f.od = Math.max(0.001, ease); f.hop = false; }
  /** A held foot the body has run away from skips forward to catch up, rather than dragging the hips into the splits. */
  private skip(f: Foot, i: number) {
    const x = this.lx(f), z = this.lz(f), v = Math.hypot(this.bx, this.bz); if (f.hop || v < 0.8 || Math.hypot(x, z - 0.05) < 0.46 || x * this.bx + z * this.bz > 0) return;
    const a = Math.min(0.3, v * 0.09), keep = { ...f.cur }; f.cur = { ...f.cur, x: (i ? -0.12 : 0.12) + (this.bx / v) * a, z: 0.04 + (this.bz / v) * a }; this.pin(f); for (const n of ['x', 'z'] as const) f.off[n] = keep[n] - f.cur[n]; f.off.y = keep.y; f.off.pitch = f.off.yaw = f.off.roll = 0; f.cur = keep; f.ot = 0; f.od = 0.12; f.hop = true;
  }

  /** Pin a foot where it stands (or where it would come down). */
  hold(i: number, pitch = 0) {
    const f = this.f[i], side = i ? -1 : 1; if (f.key !== 'hold') { f.wyaw = this.yaw + clamp(f.cur.yaw, -0.6, 1.2) * side; this.pin(f); f.key = 'hold'; for (const n of F) f.off[n] = 0; f.off.y = f.cur.y; f.off.pitch = f.cur.pitch - pitch; f.off.roll = f.cur.roll; f.ot = 0; f.od = 0.07; f.hop = false; }
    this.skip(f, i);
    let yw = wrapPi(f.wyaw - this.yaw) * side; if (yw > 1.1 || yw < -0.7) { yw = clamp(yw, -0.7, 1.1); f.wyaw = this.yaw + yw * side; } // swivel on the ball of the foot
    this.show(i, { x: this.lx(f), y: 0, z: this.lz(f), pitch, yaw: yw, roll: 0 }, 1);
  }
  /** Put a planted foot down at a chosen spot, then pin it there. */
  plantAt(i: number, x: number, z: number, yaw = 0.1, ease = 0.07) {
    const f = this.f[i]; if (f.key !== 'at') { const keep = { ...f.cur }; f.cur = { ...zero(), x, z, yaw }; f.wyaw = this.yaw + yaw * (i ? -1 : 1); this.pin(f); f.cur = keep; this.take(f, 'at', { ...zero(), x, z, yaw }, ease); f.key = 'at'; }
    this.skip(f, i);
    this.show(i, { ...zero(), x: this.lx(f), z: this.lz(f), yaw: clamp(wrapPi(f.wyaw - this.yaw) * (i ? -1 : 1), -0.7, 1.1) }, 1);
  }
  /** Drive a foot directly. A new key means a new intention: the change is eased over `ease` seconds. */
  put(i: number, key: string, t: Partial<FootPose>, ease = 0.08, plant = 0) { const f = this.f[i], v = { ...zero(), ...t }; this.take(f, key, v, ease); f.planted = false; f.auto = false; this.show(i, v, plant); }
  /** World-locked distance from the hip: beyond this the leg cannot follow. */
  far(i: number) { const f = this.f[i]; return Math.hypot(f.cur.x, f.cur.z); }
  /** Make foot i the next to land. */
  landNext(i: number, u = 0.7) { this.phase = this.stance + u * (1 - this.stance) - i * 0.5; this.phase -= Math.floor(this.phase); this.moving = true; }

  /** Walk, jog, sprint, shuffle, stand: whichever feet no act has claimed this frame. */
  gait(g: Gait) {
    const dt = this.dt, sp = Math.hypot(g.vx, g.vz), dx = sp > 0.05 ? g.vx / sp : 0, dz = sp > 0.05 ? g.vz / sp : 1, fwd = clamp(dz, 0, 1), odd = 1 - ss(0.2, 0.75, dz);
    this.speed = sp; const run = this.run = ss(2, 4.8, sp) * (1 - odd), sprint = ss(5.6, 7.3, sp) * (1 - odd);
    let hz = lerp(keys(sp, [0, 1, 1.2, 1.05, 2.5, 1.45, 5.3, 1.62, 7.6, 2.1]), keys(sp, [0, 1.3, 2, 1.8, 4, 2.45, 6, 2.8]), odd);
    const go = this.moving ? sp > 0.35 : sp > 0.6;
    if (go && !this.moving) { // the trailing foot leaves first
      const a = this.f[0].cur, b = this.f[1].cur, back = a.x * dx + a.z * dz < b.x * dx + b.z * dz ? 0 : 1; this.phase = this.stance + 0.02 - back * 0.5; this.phase -= Math.floor(this.phase);
    }
    this.moving = go; const T = g.touch;
    if (go) {
      if (T && T.every > 0) { // steps fall in with the touches
        hz = clamp(30 / T.every, 1.2, 3.4); const want = 0.78, fr = this.phase + T.foot * 0.5, st = this.stance, tgt = st + want * (1 - st); let e = fr + hz * T.t - tgt; e -= Math.round(e); hz = clamp(hz - e / Math.max(T.t, 0.09), hz * 0.55, hz * 1.7);
      }
      this.stance = clamp(Math.min(lerp(keys(sp, [0, 0.64, 1.5, 0.58, 3, 0.42, 5.3, 0.3, 7.6, 0.26]), 0.5, odd), (0.82 * hz) / Math.max(sp, 0.01)), 0.17, 0.66);
      this.phase = (this.phase + hz * dt) % 1;
    }
    const st = this.stance, travel = (sp * st) / hz;
    for (const i of [0, 1]) {
      if (this.used[i]) continue; const f = this.f[i], sd = i ? -1 : 1;
      if (!f.auto) { f.auto = true; f.planted = false; f.from = { ...f.cur }; f.key = ''; f.ot = f.od; f.stepT = 0; f.stepping = !go; f.u0 = -1; }
      if (f.key === 'hold' || f.key === 'at') { f.key = ''; }
      const rest = { x: g.width * sd, z: 0.085 + g.stagger * sd, yaw: 0.17 };
      if (go) {
        f.stepping = false; const fr = (this.phase + i * 0.5) % 1, wide = lerp(lerp(0.115, 0.07, run), 0.14, odd);
        if (f.planted && (fr >= st || Math.hypot(this.lx(f), this.lz(f) - 0.05) > lerp(0.5, 0.8, ss(0.8, 2.5, sp)))) { f.planted = false; f.from = { ...f.cur }; f.u0 = -1; }
        if (!f.planted) {
          let u = clamp((fr - st) / (1 - st)); if (fr < st) u = 1; if (f.u0 < 0) f.u0 = u >= 1 ? 0.999 : Math.min(u, 0.97);
          const v = clamp((u - f.u0) / (1 - f.u0)), e = lerp(v, ss(0, 1, v), 0.75), A = travel * 0.46, H = lerp(lerp(0.055, 0.2, run), 0.32, sprint) * lerp(1, 0.4, odd) * (T ? 0.62 : 1), a = f.from;
          const tx = wide * sd + dx * A, tz = 0.05 + dz * A, over = 0.1 * run * hump(0.45, 0.82, 1, v), y = a.y * (1 - ss(0, 0.6, v)) + keys(v, [0, 0, 0.36, H, 0.7, H * 0.55, 1, 0]);
          const pk = run > 0.4 ? keys(v, [0, 0.95, 0.3, 1.2, 0.62, 0.45, 0.88, -0.12, 1, -0.05]) : keys(v, [0, 0.5, 0.3, 0.55, 0.7, 0, 0.9, -0.2, 1, -0.2]), pt = lerp(pk, 0.18, odd);
          const t: FootPose = { x: lerp(a.x, tx, e) + dx * over, y, z: lerp(a.z, tz, e) + dz * over, pitch: lerp(a.pitch, pt, ss(0, 0.25, v)), yaw: lerp(a.yaw, 0.09, ss(0, 0.5, v)), roll: a.roll * (1 - v) };
          if (T) this.reach(t, i, T, v);
          this.show(i, t, v > 0.85 ? 1 : 0); f.from.pitch = a.pitch;
          if (u >= 1 && v >= 0.98) { f.wyaw = this.yaw + f.cur.yaw * sd; this.pin(f); f.off = { ...zero(), y: f.cur.y, pitch: f.cur.pitch, roll: f.cur.roll }; f.ot = 0; f.od = 0.05; }
          continue;
        }
        const q = clamp(fr / st), off = lerp(lerp(0.5, 0.95, run) * ss(0.5, 1, q), 0.12 * ss(0.5, 1, q), odd) - 0.05 * (1 - ss(0, 0.2, q)) * fwd; let yw = wrapPi(f.wyaw - this.yaw) * sd; yw = clamp(yw, -0.45, 0.8);
        const t: FootPose = { x: this.lx(f), y: 0, z: this.lz(f), pitch: off, yaw: yw, roll: 0 }; if (T) this.reach(t, i, T, 0); this.show(i, t, 1); continue;
      }
      // Standing: take a small step whenever the foot has been left somewhere uncomfortable, one foot at a time.
      const other = this.f[1 - i];
      if (f.planted) {
        const ex = this.lx(f) - rest.x, ez = this.lz(f) - rest.z, yw = wrapPi(f.wyaw - this.yaw) * sd, bad = Math.hypot(ex, ez) / 0.13 + Math.abs(yw - rest.yaw) / 0.6;
        if (bad > 1 && other.planted && !other.stepping) { f.planted = false; f.stepping = true; f.stepT = 0; f.from = { ...f.cur }; }
        else { this.show(i, { x: this.lx(f), y: 0, z: this.lz(f), pitch: 0, yaw: clamp(yw, -0.6, 1), roll: 0 }, 1); continue; }
      }
      f.stepT += dt / 0.2; const v = Math.min(1, f.stepT), e = ss(0, 1, v), a = f.from, dist = Math.hypot(rest.x - a.x, rest.z - a.z);
      this.show(i, { x: lerp(a.x, rest.x, e) + g.vx * 0.06, y: a.y * (1 - e) + hump(0, 0.45, 1, v) * Math.min(0.1, 0.03 + dist * 0.12), z: lerp(a.z, rest.z, e) + g.vz * 0.06, pitch: lerp(a.pitch, 0, e) + 0.35 * hump(0, 0.3, 0.9, v), yaw: lerp(a.yaw, rest.yaw, e), roll: a.roll * (1 - e) }, e);
      if (v >= 1) { f.stepping = false; f.wyaw = this.yaw + f.cur.yaw * sd; this.pin(f); }
    }
  }
  /** Bend a stride so the foot meets the ball at the touch and leaves it cleanly afterwards. */
  private reach(t: FootPose, i: number, T: NonNullable<Gait['touch']>, v: number) {
    const w = (T.foot === i ? ss(0.13, 0.015, T.t) : 0) + (T.last === i ? ss(0.09, 0, T.since) : 0); const f = this.f[i]; if (w <= 0.001 && f.near <= 0.001) return; void v;
    const d = Math.hypot(T.x, T.z) || 1, cx = T.x - (T.x / d) * 0.17 + (i ? -0.02 : 0.02), cz = T.z - (T.z / d) * 0.19, gap = Math.hypot(cx - t.x, cz - t.z), most = this.dt * 11, k = f.near += clamp((d > 1.05 ? 0 : clamp(w) * ss(0.75, 0.35, gap)) - f.near, -most, most);
    t.x = lerp(t.x, cx, k); t.z = lerp(t.z, cz, k); t.y = lerp(t.y, Math.max(0.025, T.y - 0.1), k); t.pitch = lerp(t.pitch, 0.22, k); t.yaw = lerp(t.yaw, 0.25, k);
  }
  write(p: Pose) { for (const i of [0, 1]) { const o = i ? PK.ftXR : PK.ftXL, c = this.f[i].cur; p[o] = c.x; p[o + 1] = c.y; p[o + 2] = c.z; p[o + 3] = c.pitch; p[o + 4] = c.yaw; p[o + 5] = c.roll; p[o + 7] = this.f[i].w; } }
  get beat() { return this.phase * TAU; }
}
