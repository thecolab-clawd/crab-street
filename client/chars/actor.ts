// The mind behind one body: turns raw sim state into what an animator needs (weight, intent, where the ball will be) and keeps every change of mind smooth.
import * as THREE from 'three';
import { Act, BTN, type BallState, type Kit, type PlayerState } from '../../shared/types.ts';
import { DT, GRAVITY } from '../../shared/constants.ts';
import { DRIB } from '../../shared/sim/tune.ts';
import type { Built } from './assemble.ts';
import { Follow, Inertia, NP, PK, add, clamp, hump, lerp, restPose, ss, wrapPi, type Pose } from './pose.ts';
import { Feet, type Touch } from './feet.ts';
import { measure, type Surface } from './contact.ts';
import { stretch, touchAt, type Motion } from './motion.ts';
import { newMemo } from './strikes.ts';
import { perform } from './acts.ts';
import { CELEBRATIONS, emote } from './plays.ts';
import { clutch, embrace, glad } from './celebrate.ts';
import { styleOf } from './style.ts';
import { B } from './rig.ts';
import { WATCH } from './watch.ts';
import type { Skeleton } from './solve.ts';
import type { Appearance } from '../../shared/types.ts';

/** Seconds until nothing of the old motion is left. Strikes must be quick or the contact is lost; moods take their time. */
const EASE: Partial<Record<Act, number>> = { [Act.Pass]: 0.09, [Act.Lob]: 0.1, [Act.Shoot]: 0.11, [Act.FullSend]: 0.2, [Act.Volley]: 0.07, [Act.Header]: 0.07, [Act.Bicycle]: 0.07, [Act.Tackle]: 0.14, [Act.Slide]: 0.18, [Act.Skill]: 0.14, [Act.Stumble]: 0.2, [Act.Fall]: 0.24, [Act.Trap]: 0.12, [Act.Shove]: 0.12, [Act.KeeperDiveL]: 0.16, [Act.KeeperDiveR]: 0.16, [Act.KeeperJump]: 0.16, [Act.KeeperCatch]: 0.24, [Act.KeeperThrow]: 0.2, [Act.KeeperTea]: 0.7, [Act.Celebrate]: 0.5, [Act.Dejected]: 0.8, [Act.Emote]: 0.4, [Act.GetUp]: 0.3, [Act.WallRun]: 0.16 };
/** Fatness of the trunk by build: half width and depth, hips then chest. */
const TRUNK: Record<Appearance['body'], [number, number, number, number]> = { slim: [0.135, 0.095, 0.135, 0.1], athletic: [0.145, 0.105, 0.155, 0.115], stocky: [0.175, 0.145, 0.18, 0.15], tall: [0.142, 0.105, 0.15, 0.112], curvy: [0.155, 0.115, 0.14, 0.12] };
const STRIKE = new Set<Act>([Act.Pass, Act.Lob, Act.Shoot, Act.Volley, Act.Header, Act.Bicycle, Act.FullSend]), w = new THREE.Vector3();
/** Everyone on stage, so friends can celebrate together. */
const cast = new Set<Actor>();
/** What the stage gives the two who come running when somebody scores; and the routines that keep him on the floor. */
const JOIN = new Set(['fistpump', 'taunt', 'shrug']), LOW = new Set(['kneeslide', 'worm', 'sheepshear', 'bow']);

export class Actor {
  readonly pose: Pose = new Float32Array(NP); readonly feet = new Feet(); readonly m: Motion; blink = 0; seed = 0;
  private ease = new Inertia(); private follow = new Follow(); private M = newMemo(); private mode = ''; private gaze = new THREE.Vector3(0, 1.4, 4);
  private px = 0; private pz = 0; private pvx = 0; private pvz = 0; private pface = 0; private jx = 0; private jz = 0; private turn = 0; private lastT = 0; private spin = 0; private fell = 0; private drop = 0; private thud = 9;
  private touch: Touch = { foot: 0, tau: 1, every: 18, pose: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 }, last: 0, since: 9, done: null, gx: 0, gz: 0 }; private lastTouch = 0; private plan0 = '';
  private blinkAt = 2; private blinkT = 1; private dart = { x: 0, y: 0, at: 0 }; private clock = 0; private headY = 1.64; private dir = 0; private alarm = 0;
  private wx = 0; private wz = 0; private wyaw = 0; private team = ''; private party = 0; private stamp = -9; private hug = 0;
  private join: { x: number; z: number; yaw: number; vx: number; vz: number; side: number; near: number } | null = null;
  /** How far the drawing stands from where the game put him: x and z in his own frame, and turn. */
  readonly shift = new THREE.Vector3(); private ax = 0; private az = 0; private solo = false;
  constructor(private rig: Skeleton) {
    this.m = { p: this.pose, feet: this.feet, dt: 0, time: 0, seed: 0, vx: 0, vz: 0, turn: 0, speed: 0, lx: 0, lz: 0, bx: 0, by: 0.13, bz: 3, bd: 3, has: false, airborne: 0, ahead: () => [0, 0.13, 3], hold: 0, ready: 0, guard: 0, coil: 0, face: 0, gait: { vx: 0, vz: 0, width: 0.135, stagger: 0.02, lx: 0, lz: 0, toes: 0, lift: 1, cadence: 1, wide: 0 }, look: null, stamina: 1, dave: false, crab: false, live: false, S: null!, shoe: null!, R: 0.13, h: 1, trunk: TRUNK.athletic, hipH: 0.905, hipW: 0.092, leg: 0.8, mate: null, prop: null, tea: -1, crisp: 1 };
  }
  fit(look: Appearance, kit: Kit | null, built: Built, seed: number) {
    const m = this.m, j = built.joints, y = (n: string) => j[B[n] * 3 + 1]; this.seed = m.seed = seed; m.dave = look.species === 'dave'; m.crab = look.species === 'crab'; m.S = styleOf(look, seed); m.h = look.height; m.R = 0.13 / look.height; m.shoe = measure(built.lods[0], built.inverses); this.rig.sole = m.shoe.sole; this.rig.heel = m.shoe.heel; m.trunk = built.person?.girth ?? TRUNK[look.body] ?? TRUNK.athletic; this.rig.trunk = m.crab ? null : m.trunk;
    m.hipH = y('thighL'); m.hipW = j[B.thighL * 3]; m.leg = this.rig.legLength; this.feet.leg = m.leg; this.headY = y('eyeL'); this.team = kit ? kit.primary + kit.secondary : ''; this.idle();
  }
  private idle() { restPose(this.pose); this.feet.begin(0, 0, 0, this.m.h, 0); this.feet.gait(this.m.gait); this.feet.write(this.pose); }
  dispose() { cast.delete(this); }

  /** Which part of the boot, and where that puts the foot, for a dribble touch that sends the ball along (gx, gz). */
  private plan(foot: number, at: [number, number, number], gx: number, gz: number, close: boolean): Touch['pose'] {
    const m = this.m, g = Math.hypot(gx, gz), out = g > 0.4 ? (gx / g) * (foot ? -1 : 1) : 0, on = g > 0.4 ? gz / g : 1; let s: Surface = 'laces', pitch = 0.62, yaw = 0.08, roll = 0;
    if (g < 0.9) { s = 'sole'; pitch = -0.3; yaw = 0.05; } else if (on < -0.45) { s = 'sole'; pitch = -0.18; yaw = 0.1; } else if (out > 0.42) { s = 'outside'; pitch = 0.3; yaw = -0.35 + 0.3 * clamp(on); roll = 0.05; } else if (out < -0.36) { s = 'inside'; pitch = 0.12; yaw = lerp(0.35, 0.95, clamp(on)); } else if (close) { const side = at[0] * (foot ? -1 : 1); s = side < 0.02 ? 'outside' : 'inside'; pitch = 0.22; yaw = s === 'outside' ? -0.5 : 0.95; }
    return touchAt(m, foot, s, [clamp(at[0], -0.62, 0.62), Math.min(at[1], 0.55), clamp(at[2], -0.35, 0.98)], pitch, yaw, roll);
  }
  private nearer(x: number, z: number) { const [a, b] = this.feet.f; return Math.hypot(a.cur.x - x, a.cur.z - z) < Math.hypot(b.cur.x - x, b.cur.z - z) ? 0 : 1; }
  /** Friends near enough to share it with. */
  /** Whoever this one is running to: the man whose party started first. */
  private scorer(x: number, z: number): Actor | null { for (const o of cast) if (o !== this && o.team === this.team && o.mode.startsWith('play') && !o.join && !o.m.dave && Math.abs(o.stamp - this.stamp) < 0.3 && (this.join || o.clock > this.clock + 0.1) && o.clock < 6 && Math.hypot(o.wx - x, o.wz - z) < 2.3) return o; return null; }
  /** Where one of his bones is, seen from here, in this body's own measure. */
  private see(o: Actor, bone: number) { const out = new THREE.Vector3().setFromMatrixPosition(o.rig.bones[bone].matrixWorld), dx = out.x - this.wx, dz = out.z - this.wz, c = Math.cos(this.wyaw), s = Math.sin(this.wyaw), h = this.m.h; return out.set((dx * c - dz * s) / h, out.y / h, (dx * s + dz * c) / h); }
  /** Runs the last few steps to the scorer and gets hold of him. The stage parks us a stride away; the rest is ours, and drawn only. */
  private huddle(o: Actor, dt: number, time: number, at: { x: number; z: number; yaw: number }) {
    const m = this.m, hc = Math.cos(o.wyaw), hs = Math.sin(o.wyaw); let j = this.join; if (!j) { const lat = (at.x - o.wx) * hc - (at.z - o.wz) * hs; j = this.join = { x: at.x, z: at.z, yaw: at.yaw, vx: 3.6 * Math.sin(at.yaw), vz: 3.6 * Math.cos(at.yaw), side: lat < 0 ? -1 : 1, near: 0 }; this.clock = 0; this.ease.kick(0.3); this.mode = 'playhuddle'; }
    const low = LOW.has(o.mode.slice(4)), wait = o.mode === 'playbackflip' && o.clock < 1.15, gap = (wait ? 1.3 : low ? 0.6 : 0.56) * j.side, back = wait ? -0.4 : low ? -0.15 : 0.07, dx = o.wx + hc * gap + hs * back - j.x, dz = o.wz - hs * gap + hc * back - j.z, d = Math.hypot(dx, dz), v = Math.min(4, d * 6.5) / Math.max(d, 1e-3), k = 1 - Math.exp(-dt * 13);
    j.vx += (dx * v - j.vx) * k; j.vz += (dz * v - j.vz) * k; j.x += j.vx * dt; j.z += j.vz * dt; j.yaw += wrapPi(o.wyaw - j.side * 0.5 - j.yaw) * (1 - Math.exp(-dt * 8)); this.clock += dt;
    this.wx = j.x; this.wz = j.z; this.wyaw = j.yaw; const c = Math.cos(j.yaw), s = Math.sin(j.yaw), ac = Math.cos(at.yaw), as = Math.sin(at.yaw); this.shift.set((j.x - at.x) * ac - (j.z - at.z) * as, (j.x - at.x) * as + (j.z - at.z) * ac, j.yaw - at.yaw);
    m.vx = (j.vx * c - j.vz * s) / m.h; m.vz = (j.vx * s + j.vz * c) / m.h; m.speed = Math.hypot(m.vx, m.vz); m.gait.vx = m.vx; m.gait.vz = m.vz; j.near += ((wait ? 0 : ss(0.75, 0.2, d)) - j.near) * (1 - Math.exp(-dt * 11)); this.party = 0.5; m.mate = null;
    this.rig.ground = 0; this.feet.begin(j.x, j.z, j.yaw, m.h, dt); restPose(this.pose); this.gaze.copy(this.see(o, B.head)); this.gaze.y += 0.06; m.look = this.gaze; const L = j.side > 0;
    embrace(m, { near: this.see(o, L ? B.uarmL : B.uarmR), far: this.see(o, L ? B.uarmR : B.uarmL), chest: this.see(o, B.chest), head: this.see(o, B.head), side: j.side, w: j.near, t: this.clock }); this.finish(dt, time);
  }
  /** And he, with friends hanging off him, stops performing and holds on to them. */
  private held(dt: number) {
    const on = [...cast].filter(o => o !== this && o.join && o.team === this.team && Math.abs(o.stamp - this.stamp) < 0.3 && Math.hypot(o.wx - this.wx, o.wz - this.wz) < 0.95); this.hug += (on.reduce((a, o) => Math.max(a, o.join!.near), 0) - this.hug) * (1 - Math.exp(-dt * 6)); if (this.hug < 0.01 || LOW.has(this.mode.slice(4)) || this.m.crab) return;
    const w0 = ss(0.4, 0.9, this.hug); glad(this.m, w0); for (const o of on) { const L = o.join!.side > 0; clutch(this.m, L ? 'L' : 'R', this.see(o, L ? B.uarmR : B.uarmL), this.see(o, L ? B.uarmL : B.uarmR), w0 * o.join!.near, 0.32); }
  }
  private friends() {
    this.m.mate = null; if (!this.team || !this.party) return; const c = Math.cos(this.wyaw), s = Math.sin(this.wyaw); let best = 2.7;
    for (const o of cast) { if (o === this || o.team !== this.team || !o.party || Math.abs(o.stamp - this.stamp) > 0.3) continue; const dx = o.wx - this.wx, dz = o.wz - this.wz, d = Math.hypot(dx, dz); if (d < best && d > 0.4) { best = d; this.m.mate = { x: (dx * c - dz * s) / d, z: (dx * s + dz * c) / d, d, host: this.party > o.party || (this.party === o.party && this.seed > o.seed) }; } }
  }

  /** The sim turns on a coin; a body has some swing to it. Called before anything else each tick, and everything after is worked out in this heading. */
  heading(p: PlayerState, dt: number): number {
    const m = this.m, jump = Math.hypot(p.x - this.px, p.z - this.pz) > 0.7 + 14 * dt; if (jump || !this.mode.startsWith('sim')) { m.face = p.face; this.spin = 0; } else if (dt > 0) {
      const w = 46, h = dt / 2; for (let i = 0; i < 2; i++) { this.spin += (w * w * wrapPi(p.face - m.face) - 2 * w * this.spin) * h / (1 + w * h); this.spin = clamp(this.spin, -22, 22); m.face = wrapPi(m.face + this.spin * h); }
    }
    return Math.PI / 2 - m.face;
  }
  /** One tick of the real thing. yaw is the model's own. */
  sim(p: PlayerState, b: BallState, dt: number, time: number, yaw: number, celebration: string): boolean {
    this.join = null; this.hug = 0; this.shift.set(0, 0, 0); WATCH.x = b.x; WATCH.y = b.y; WATCH.z = b.z; WATCH.stamp++;
    const m = this.m, h = m.h, c = Math.cos(m.face), s = Math.sin(m.face), M = this.M, jump = Math.hypot(p.x - this.px, p.z - this.pz) > 0.7 + 14 * dt; if (dt <= 0 && this.mode.startsWith('sim') && !jump) return false;
    const loc = (x: number, z: number): [number, number] => [(x * s - z * c) / h, (x * c + z * s) / h];
    if (!this.mode.startsWith('sim')) { this.feet.reset(); this.ease.reset(); this.follow.reset(); this.rest(time); }
    if (jump) { this.ease.reset(); this.follow.reset(); this.pvx = p.vx; this.pvz = p.vz; this.pface = m.face; this.jx = this.jz = this.turn = m.lx = m.lz = 0; this.touch.done = null; this.touch.since = 9; if (Math.abs(p.x) > 0.5 && p.act === Act.Run) this.dir = -Math.sign(p.x); }
    if (p.act === Act.Shoot && Math.abs(Math.cos(p.actA)) > 0.3) this.dir = Math.sign(Math.cos(p.actA));
    // Lean is the angle that keeps feet and weight in line while the legs push: quick to arrive, slower to go.
    const idt = dt > 0 ? 1 / dt : 0, k = 1 - Math.exp(-dt * 24); this.jx += (clamp((p.vx - this.pvx) * idt, -45, 45) - this.jx) * k; this.jz += (clamp((p.vz - this.pvz) * idt, -45, 45) - this.jz) * k; this.turn += (clamp(wrapPi(m.face - this.pface) * idt, -14, 14) - this.turn) * (1 - Math.exp(-dt * 14)); this.pvx = p.vx; this.pvz = p.vz; this.pface = m.face; this.px = p.x; this.pz = p.z;
    const [ax, az] = loc(this.jx, this.jz), tx = clamp(Math.atan(ax * h / 27), -0.5, 0.5), tz = clamp(Math.atan(az * h / 27), -0.36, 0.44), rate = (a: number, t: number) => 1 - Math.exp(-dt * (Math.abs(t) > Math.abs(a) || a * t < 0 ? 17 : 6.5)); m.lx += (tx - m.lx) * rate(m.lx, tx); m.lz += (tz - m.lz) * rate(m.lz, tz);
    [m.vx, m.vz] = loc(p.vx, p.vz); m.turn = -this.turn; m.speed = Math.hypot(m.vx, m.vz); m.gait.vx = m.vx; m.gait.vz = m.vz; [m.bx, m.bz] = loc(b.x - p.x, b.z - p.z); m.by = (b.y - p.y) / h; m.bd = Math.hypot(m.bx, m.bz); m.airborne = p.y / h; m.dt = dt; m.time = time; m.stamina = p.stamina; m.live = true; m.prop = null; m.tea = -1; m.crisp = 1;
    // The state does not say who we are. Contact is only planned for the owner while the ball is owned, which says it for us.
    const act = p.act === Act.Skill && p.skill < 0 ? Act.Run : p.act, has = b.owner >= 0 && m.bd < 2.3 && b.y < 1.3 && act !== Act.Stumble && (p.meetT > 0 || (p.touch > 0 && p.noBall === 0)) && (act === Act.Run || act === Act.Trap), sprint = (p.input.buttons & BTN.SPRINT) !== 0 && Math.hypot(p.vx, p.vz) > 5.4;
    m.guard += ((p.input.buttons & BTN.CLOSE && !has && act === Act.Run ? 1 : 0) - m.guard) * (1 - Math.exp(-dt * 12)); m.has = has; m.hold += ((has ? 1 : 0) - m.hold) * (1 - Math.exp(-dt * 11)); m.ready += ((act === Act.Run && !has && m.bd < 9 ? ss(9, 4, m.bd) : 0) - m.ready) * (1 - Math.exp(-dt * 6));
    m.ahead = n => {
      let x = b.x, y = b.y, z = b.z; const t = n * DT;
      if (has || (b.owner >= 0 && STRIKE.has(act))) { const q = Math.exp(-(sprint ? DRIB.dragSprint : DRIB.drag) * DT), sum = q >= 1 ? n : (q * (1 - Math.pow(q, n))) / (1 - q); x += b.vx * DT * sum; z += b.vz * DT * sum; if (y > 0.14) y = Math.max(0.13, y + b.vy * t - 0.5 * GRAVITY * t * t); }
      else { x += b.vx * t; z += b.vz * t; if (y > 0.14 || b.vy > 0) { y = y + b.vy * t - 0.5 * GRAVITY * t * t; if (y < 0.13) y = p.meetT > 0 && Math.abs(p.meetT - 1 - n) < 1.5 ? p.meetY : 0.13; } }
      const up = p.y > 0 || p.vy > 0 ? Math.max(0, p.y + p.vy * t - 0.5 * GRAVITY * t * t) : p.y, [X, Z] = loc(x - p.x - p.vx * t, z - p.z - p.vz * t); return [X, (y - up) / h, Z];
    };
    const T = this.touch, early = this.lastTouch, fired = p.touch > this.lastTouch && has; T.since += dt;
    if (fired) { const [gx, gz] = loc(b.vx, b.vz); T.every = Math.max(5, p.touch); T.last = early > 2 && T.tau > 0.05 ? this.nearer(m.bx, m.bz) : T.foot; T.since = 0; T.done = this.plan(T.last, [m.bx - (gx - m.vx) * dt, m.by, m.bz - (gz - m.vz) * dt], gx, gz, (p.input.buttons & BTN.CLOSE) !== 0); T.gx = (gx - m.vx) * 0.6; T.gz = (gz - m.vz) * 0.6; } this.lastTouch = p.touch;
    if (has && act === Act.Run) {
      const im = Math.hypot(p.input.mx, p.input.mz), v = im > 0.2 ? Math.max(1.5, Math.hypot(p.vx, p.vz)) : 0, [gx, gz] = im > 0.2 ? loc((p.input.mx / im) * v, (p.input.mz / im) * v) : [m.vx * 0.3, m.vz * 0.3]; // Asked to turn, the sim reaches out a foot as soon as the last touch is five ticks old: be on the way already.
      const bs = Math.hypot(b.vx, b.vz), turned = im > 0.2 ? bs > 1.2 && (b.vx * p.input.mx + b.vz * p.input.mz) / (bs * im) < 0.8 : bs > 2.5 && m.speed * h < 5.5, n = Math.max(0, (turned ? Math.min(p.touch, Math.max(1, p.touch - T.every + 5)) : p.touch) - 1); if (T.since < dt * 1.5 || fired) T.foot = this.feet.partner(T.last, n / 60, m.S.cadence); T.tau = n / 60; // on the spot the same foot minds the ball
      T.pose = this.plan(T.foot, m.ahead(n), gx, gz, (p.input.buttons & BTN.CLOSE) !== 0);
      m.gait.touch = T;
    } else m.gait.touch = undefined;

    const mode = 'sim' + act + ':' + (act === Act.Skill ? p.skill : ''), hop = act === M.act && act !== Act.Run && this.lastT !== p.actT && (p.actT < this.lastT || p.actT > this.lastT + 4 + dt * 90), was = M.act;
    if (mode !== this.mode || hop) {
      const flow = (act === Act.Volley || act === Act.Bicycle || act === Act.Header || act === Act.Shoot || act === Act.Pass) && p.actT >= 4 && M.con !== null && was === Act.Run, tumble = was === Act.Fall;
      if (mode !== this.mode) { // what he was doing decides how he gets up
        if (act === Act.GetUp) { M.pick = was === Act.Slide ? 1 : was === Act.KeeperDiveL || was === Act.KeeperDiveR ? 2 : was === Act.KeeperJump ? 3 : 0; if (M.pick) M.side = was === Act.KeeperDiveR ? -1 : was === Act.KeeperDiveL ? 1 : p.foot ? 1 : -1; else if (!tumble) M.back = false; } else M.pick = act === Act.KeeperCatch && m.by < 0.6 ? 2 : 0;
        if (act === Act.Fall) { M.back = m.vz < -0.4 || was === Act.Skill || was === Act.FullSend; M.side = m.vx > 0 ? 1 : -1; } if (act === Act.Stumble) M.side = m.vx >= 0 ? 1 : -1;
        if (act >= Act.KeeperReady && act <= Act.KeeperTea) M.charge = Math.hypot(b.vx, b.vy, b.vz); else if (STRIKE.has(act) && !flow) M.charge = Math.max(p.charge, p.bufC, M.root);
      }
      Object.assign(M, { struck: false, handed: false, act, skill: p.skill, start: 0 }); if (!flow) { M.con = null; M.kind = ''; M.roll = 0; } if (!(flow && this.plan0.startsWith('wind'))) this.ease.kick(hop ? 0.18 : act === Act.Bicycle && !flow ? 0.13 : EASE[act] ?? (was === Act.Celebrate || was === Act.Dejected ? 0.6 : STRIKE.has(was) ? 0.26 : 0.24)); this.mode = mode;
    }
    this.lastT = p.actT;
    const danger = act === Act.KeeperReady && p.react > 0 && p.react < 70 ? 1 : 0; this.alarm += (danger - this.alarm) * (1 - Math.exp(-dt * 22)); M.root = act === Act.KeeperReady ? this.alarm : p.chargeBtn ? p.charge : M.root * Math.exp(-dt * 8);
    this.stamp = time; this.wx = p.x; this.wz = p.z; this.wyaw = yaw; this.party = act === Act.Celebrate ? (p.hit || m.speed < 1.2 ? p.actT + 1 : 1) : 0; this.friends();

    // Eyes: on the ball when it matters, up and about when it is under control.
    const glance = has ? ss(0.2, 0.02, T.tau) : 0, near = STRIKE.has(act) ? 1 : has ? 0.25 + 0.6 * glance : 1; w.set(m.bx, Math.max(0.1, m.by), m.bz); if (act === Act.Celebrate || act === Act.Dejected) w.set(m.mate ? m.mate.x * 3 : 0, 1.55, m.mate ? m.mate.z * 3 : 4); else if (near < 1) { const l = 1 - near; w.x = lerp(w.x, m.vx * 0.5 + Math.sin(time * 0.9 + this.seed * 9) * 1.2, l); w.y = lerp(w.y, 1.25, l); w.z = lerp(Math.max(0.35, w.z), 4.5, l); }
    this.gaze.lerp(w, 1 - Math.exp(-dt * (STRIKE.has(act) || act === Act.KeeperDiveL || act === Act.KeeperDiveR ? 26 : 12))); m.look = this.gaze; if (STRIKE.has(act) && p.actT < 12) this.blinkAt = Math.max(this.blinkAt, time + 0.25);
    this.rig.ground = -p.y / h; this.feet.begin(p.x, p.z, yaw, h, dt); restPose(this.pose); perform(m, p, M, celebration, this.headY, this.dir);
    // Coming down off anything: knees and back take it, hands drop a beat later.
    if (m.airborne > 0.05) this.fell = Math.max(this.fell, m.airborne); else if (this.fell > 0) { this.thud = 0; this.drop = Math.min(1, this.fell * 1.6); this.fell = 0; } this.thud += dt; if (this.thud < 0.4 && (act === Act.Run || act === Act.Header || act === Act.Volley || act === Act.Shoot || act === Act.KeeperCatch || act === Act.KeeperReady || (act === Act.GetUp && M.pick === 3))) { const q = this.drop * hump(0, 0.075, 0.4, this.thud), o = this.pose; o[PK.hipY] -= 0.2 * q; o[PK.hipRX] += 0.3 * q; o[PK.spRX] += 0.22 * q; o[PK.hdRX] -= 0.3 * q; o[PK.hipZ] -= 0.06 * q; o[PK.armAL] += 0.35 * q; o[PK.armAR] += 0.35 * q; }
    // A plan that came out of nowhere, or was dropped, still starts from where the body is.
    if (M.plan !== this.plan0) { if (act === Act.Run) this.ease.kick(M.plan ? 0.15 : 0.24); else if (this.plan0 && M.plan && (act === Act.Dejected || act === Act.Celebrate)) this.ease.kick(0.6); this.plan0 = M.plan; } if (fired && early > 2) this.ease.kick(0.14);
    if (m.gait.touch) stretch(m, T.foot, T.pose, ss(0.15, 0.0, T.tau), 0.1); if (has && T.done && T.since < 0.17) stretch(m, T.last, T.done, ss(0.17, 0.0, T.since), 0.1);
    this.finish(dt, time); return true;
  }
  /** Nothing of the match left in him. */
  private still(dt: number, time: number) {
    const m = this.m; Object.assign(m, { vx: 0, vz: 0, turn: 0, speed: 0, lx: 0, lz: 0, bx: 0, by: 1.5, bz: 5, bd: 12, has: false, hold: 0, airborne: 0, ready: 0, guard: 0, coil: 0, stamina: 1, dt, time, prop: null, tea: -1, crisp: 1 }); m.gait.vx = m.gait.vz = 0; m.gait.touch = undefined; m.ahead = () => [0, 1.5, 5];
  }
  /** Menus and set pieces: a named performance on the spot. */
  show(name: string, dt: number, time: number, at: { x: number; z: number; yaw: number }) {
    // Moved while performing: that is a new scene, the podium after the party, and nobody runs in from the last one.
    const jump = this.mode.startsWith('play') && Math.hypot(at.x - this.ax, at.z - this.az) > 0.5; this.ax = at.x; this.az = at.z; if (!this.mode.startsWith('play')) this.solo = false; if (jump) { this.solo = true; this.join = null; this.hug = 0; this.mode = 'play'; }
    this.stamp = time; const friend = !this.solo && JOIN.has(name) && !this.m.crab && !this.m.dave ? this.scorer(at.x, at.z) : null;
    if (friend) { this.still(dt, time); return this.huddle(friend, dt, time, at); } this.join = null; this.shift.set(0, 0, 0);
    const m = this.m, mode = 'play' + name; if (mode !== this.mode) { const first = !this.mode.startsWith('play'); if (first) { this.feet.reset(); this.ease.reset(); this.follow.reset(); m.live = this.mode.startsWith('sim'); } else this.ease.kick(0.5); this.mode = mode; this.clock = 0; this.rest(time); } this.clock += dt;
    this.still(dt, time);
    this.stamp = time; this.wx = at.x; this.wz = at.z; this.wyaw = at.yaw; this.party = CELEBRATIONS.includes(name) ? (name === 'fistpump' ? 1 : 2) + this.clock * 0.001 : 0; this.friends();
    this.gaze.set(0, 1.56, 4); m.look = this.gaze; this.rig.ground = 0; this.feet.begin(0, 0, 0, m.h, dt); restPose(this.pose); emote(m, name, this.clock); this.held(dt); this.finish(dt, time);
  }
  /** Eyes open at the start of anything. */
  private rest(time: number) { this.blinkAt = time + 1.6 + this.seed * 1.8; this.blinkT = 1; }
  private finish(dt: number, time: number) {
    this.rig.settle = dt > 0 ? 1 - Math.exp(-dt * 20) : 1;
    const p = this.pose, m = this.m; this.feet.gait(m.gait); const [fl, fr] = this.feet.f; if (m.gait.touch) add(p, { hipX: (fr.near - fl.near) * 0.055 * ss(2.6, 1.2, m.speed), hipRZ: (fr.near - fl.near) * -0.05 * ss(2.6, 1.2, m.speed) }); this.ease.apply(p, dt); // weight goes on to the foot that stays
    // Loose arms are character; arms that ring in time with the stride are a fault, so on the run the springs stiffen.
    const pace = ss(2, 5, m.speed); this.follow.apply(p, dt, lerp(m.S.loose, Math.max(m.S.loose, 5.6), pace) * m.crisp * (STRIKE.has(this.M.act) && this.mode.startsWith('sim') ? 1.5 : 1), m.crisp > 1.5 ? 1 : lerp(m.S.damp, Math.max(m.S.damp, 0.8), pace)); this.feet.write(p);
    // Blinks come in ones and twos; the eyes dart a little so they never look painted on.
    if (time > this.blinkAt || this.blinkAt > time + 9) { if (this.blinkAt > time + 9) this.rest(time); else { this.blinkT = 0; const r = Math.sin(time * 91.7 + this.seed * 50) * 0.5 + 0.5; this.blinkAt = time + (r < 0.18 ? 0.24 : 1.6 + r * 3.6); } } this.blinkT += dt; this.blink = this.blinkT < 0.16 ? Math.sin((this.blinkT / 0.16) * Math.PI) : 0;
    if (time > this.dart.at || this.dart.at > time + 5) { const r = Math.sin(time * 57 + this.seed * 31); this.dart = { x: r * 0.05, y: Math.sin(time * 33) * 0.025, at: time + 0.5 + Math.abs(r) * 1.6 }; } p[PK.gazeX] += this.dart.x; p[PK.gazeY] += this.dart.y; cast.add(this);
  }
}
