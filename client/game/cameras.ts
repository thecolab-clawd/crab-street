// Gameplay cameras. One shared view for everyone on the sofa; it frames people, it never fights them.
import * as THREE from 'three';
import type { ControllerDef, MatchState, Settings } from '../../shared/types.ts';
import { Act, Phase } from '../../shared/types.ts';
import { PITCH, TEAM_SIZE, attackDir } from '../../shared/constants.ts';
import { ROOM } from '../render/room.ts';
import { Spring, clamp, damp, lerp, smooth, wrap } from './util.ts';

/** The two shared views: pitch (rad), lens (vertical degrees), working distance (m), and how much further back the floor of the frame sits. Mutable for tools that compare. */
export const RIG = { tele: { pitch: .37, fov: 39.5, dist: 14.7 }, street: { pitch: .28, fov: 47, dist: 9.6 } };
const LIMIT = 17; // m/s, for each of tracking and dolly
const RAD = Math.PI / 180, WIDEST = 78;
/** The smaller of two distances, rounded off where they meet: a lens running into a wall slows down, it does not stop dead. */
const softMin = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * .25; };
/** Same picture from closer in: the lens that shows, from `to` metres, what `fov` showed from `from`. `n` is how far in front of the target the outermost person stands. */
const widen = (fov: number, from: number, to: number, n: number) => from <= to + 1e-3 ? fov : Math.min(Math.max(fov, WIDEST), 2 * Math.atan(Math.tan(fov * RAD / 2) * Math.max(1, (from - n) / Math.max(4, to - n))) / RAD);
export interface Pose { p: THREE.Vector3; t: THREE.Vector3; fov: number; roll: number; }
export const pose = (): Pose => ({ p: new THREE.Vector3(0, 9, 19), t: new THREE.Vector3(0, .6, 0), fov: 37, roll: 0 });
export const copyPose = (a: Pose, b: Pose) => { a.p.copy(b.p); a.t.copy(b.t); a.fov = b.fov; a.roll = b.roll; return a; };
export interface CamCtx { state: MatchState; dt: number; local: readonly number[]; defs: ControllerDef[]; settings: Settings; aspect: number; /** 0..1 cinematic push-in while a FULL SEND winds up or flies */ push: number; }

/** A person the camera must keep in view. On a switch the anchor glides to the new body, so changing player never lurches the shot. */
class Anchor { x = new Spring(); z = new Spring(); body = -1; ease = 1; constructor(public slot: number) {} }
export class Cameras {
  readonly out = pose(); private anchors: Anchor[] = []; private fx = new Spring(); private fz = new Spring(); private dist = new Spring(18); private lx = new Spring(); private lz = new Spring(); private yaw = new Spring(-Math.PI / 2); private cx = new Spring(); private cz = new Spring(); private cy = new Spring(3);
  private trauma = 0; private time = 0; private kind = ''; private first = true; private punch = 0; private gap = new Spring(8); private far = new Spring(0); private lead = new Spring(0);
  /** Direction the lens looks on the ground, same convention as PlayerState.face. Input uses this to turn sticks into world axes. */
  lookYaw = -Math.PI / 2;
  /** The camera actually in use: chase needs exactly one local human. */
  mode(s: Settings, humans: number) { return s.camera === 'chase' && humans !== 1 ? 'tele' : s.camera; }
  reset() { this.first = true; this.anchors.length = 0; this.trauma = 0; }
  shake(a: number) { this.trauma = Math.min(1, this.trauma + a); }
  kick(a: number) { this.punch = Math.max(this.punch, a); }
  update(c: CamCtx): Pose {
    this.time += c.dt; const m = this.mode(c.settings, c.local.length); if (m !== this.kind) { this.kind = m; this.first = true; }
    for (const slot of c.local) if (!this.anchors.some(a => a.slot === slot)) this.anchors.push(new Anchor(slot));
    this.anchors = this.anchors.filter(a => c.local.includes(a.slot));
    for (const a of this.anchors) {
      const ctl = c.state.controls.find(k => k.slot === a.slot), p = ctl && c.state.players[ctl.body]; if (!p) continue;
      if (a.body !== ctl.body) { if (a.body < 0 || this.first) { a.x.set(p.x); a.z.set(p.z); a.ease = 1; } else a.ease = 0; a.body = ctl.body; }
      a.ease = Math.min(1, a.ease + c.dt / .9); const tm = lerp(.75, .12, smooth(a.ease)); a.x.to(p.x, tm, c.dt); a.z.to(p.z, tm, c.dt);
    }
    if (m === 'chase') this.chase(c); else this.broadcast(c, m === 'street');
    this.first = false; return this.out;
  }
  private broadcast(c: CamCtx, street: boolean) {
    const b = c.state.ball, dt = c.dt, o = this.out, own = b.owner >= 0 ? c.state.players[b.owner] : null, vx = own ? own.vx : b.vx, vz = own ? own.vz : b.vz;
    // Look where play is going, from a heavily smoothed velocity: a bobbling ball must not wag the lens.
    const lx = this.lx.to(clamp(vx * (own ? .42 : .22), -3.2, 3.2), .8, dt), lz = this.lz.to(clamp(vz * .14, -1.2, 1.2), .8, dt);
    let x0 = b.x, x1 = b.x, z0 = b.z, z1 = b.z; for (const a of this.anchors) { x0 = Math.min(x0, a.x.x); x1 = Math.max(x1, a.x.x); z0 = Math.min(z0, a.z.x); z1 = Math.max(z1, a.z.x); }
    // A FULL SEND in the air is the only thing worth looking at: chase it to the goal line, harder than anything else may move this camera.
    const fly = b.superT > 0 && c.push > 0 ? 1 : 0, pull = fly ? .85 : this.anchors.length > 1 ? .3 : .55, wantX = clamp(lerp((x0 + x1) / 2, b.x + fly * Math.sign(b.vx) * 2, pull) + lx, -11.5, 11.5), wantZ = clamp(lerp((z0 + z1) / 2, b.z, pull) * (street ? .6 : .34) + lz, -4.5, street ? 4.5 : 3);
    const fx = this.first ? this.fx.set(wantX) : this.fx.to(wantX, fly ? (this.anchors.length > 1 ? .42 : .34) : street ? .5 : .6, dt), fz = this.first ? this.fz.set(wantZ) : this.fz.to(wantZ, .7, dt);
    const { pitch, fov, dist: near } = street ? RIG.street : RIG.tele, sp = Math.sin(pitch), cp = Math.cos(pitch), zoom = c.settings.camZoom || 1;
    const tv = Math.tan(fov * Math.PI / 360), th = tv * c.aspect, mh = th * (street && this.anchors.length > 1 ? .72 : .8), mv = tv * (street && this.anchors.length > 1 ? .7 : .76); /* the low lens magnifies every step towards it, so two people need more margin */ let need = 0, lead = 0;
    const see = (x: number, y: number, z: number) => { const rx = x - fx, ry = y - .6, rz = z - fz, f = -ry * sp - rz * cp, u = ry * cp - rz * sp, k = Math.max(Math.abs(rx) / mh, Math.abs(u) / mv) - f; if (k > need) { need = k; lead = -f; } };
    see(b.x, Math.min(b.y, 4), b.z); // and where a struck ball will be by the time the lens has moved
    if (!own) see(clamp(b.x + b.vx * .15, -PITCH.halfL, PITCH.halfL), .3, clamp(b.z + b.vz * .15, -PITCH.halfW, PITCH.halfW)); if (!fly) for (const a of this.anchors) { const p = c.state.players[a.body]; see(a.x.x, 0, a.z.x); see(a.x.x, 2.5, a.z.x); if (p && a.ease >= .3) see(p.x + p.vx * .5, 0, p.z + p.vz * .5); }
    const portrait = clamp(1.65 / c.aspect, 1, 1.7), apartness = this.anchors.length > 1 ? this.gap.to(Math.hypot(x1 - x0, (z1 - z0) * 1.3), 1.4, dt) : 0,
      // Two people on a sofa sit further from the screen than one at a desk: come in whenever they and the ball are together.
      many = this.anchors.length > 1 ? lerp(.94, 1.2, smooth((apartness - 5) / 9)) : 1, base = near * many * portrait / zoom, close = c.push * (street ? .24 : .3), D = clamp(Math.max(base * (1 - close), need), 7, street ? 27 : 36);
    // However far apart people get, the lens itself never moves faster than an eye likes to follow.
    this.fx.v = clamp(this.fx.v, -LIMIT, LIMIT); this.dist.v = clamp(this.dist.v, -LIMIT, LIMIT);
    // Out quickly (someone is about to leave the frame), in slowly (nobody notices a slow zoom).
    const d = this.first ? this.dist.set(D) : this.dist.to(D, D > this.dist.x ? .55 : c.push > .05 ? .5 : 1.7, dt);
    // The room ends somewhere behind the lens. Past that point a wider lens takes over from backing away.
    const n = this.first ? this.lead.set(clamp(lead, 0, 7)) : this.lead.to(clamp(lead, 0, 7), .6, dt), r = softMin(d, Math.min((ROOM.near - fz) / cp, (ROOM.top - .6) / sp), 2.5);
    o.fov = widen(fov - c.push * 3, d, r, n); o.t.set(fx, .6, fz); o.p.set(fx * (street ? .9 : .93), .6 + sp * r, fz + cp * r); o.roll = street ? clamp(-this.fx.v * .0035, -.02, .02) : 0; this.lookYaw = -Math.PI / 2;
  }
  private chase(c: CamCtx) {
    const a = this.anchors[0], s = c.state, o = this.out, dt = c.dt; if (!a) { this.broadcast(c, false); return; }
    const team = c.defs.find(d => d.slot === a.slot)?.team ?? 0, p = s.players[a.body], goalX = attackDir(team) * (PITCH.halfL + 3), has = s.ball.owner === a.body;
    const toGoal = Math.atan2(-a.z.x * .7, goalX - a.x.x), toBall = Math.atan2(s.ball.z - a.z.x, s.ball.x - a.x.x), bd = Math.hypot(s.ball.z - a.z.x, s.ball.x - a.x.x);
    // Off the ball, lean towards it, but never turn right round: directions on the stick must stay put.
    const want = toGoal + (has ? 0 : clamp(wrap(toBall - toGoal), -1.05, 1.05) * smooth(bd / 4) * .8), cur = this.yaw.x, y = this.first ? this.yaw.set(want) : this.yaw.to(cur + wrap(want - cur), 1.15, dt);
    // Far enough back to see the shape of the attack, high enough to see over your own head. Outside the cage is fine: the near mesh fades.
    const zoom = c.settings.camZoom || 1, back = (7.4 - c.push * 2) / zoom, cy = Math.cos(y), sy = Math.sin(y), fov = 50 - c.push * 5, ball = s.ball;
    // Whatever the ball does, step back until it fits. Eased, so a long clearance pulls the lens rather than snatching it.
    const tv = Math.tan(fov * Math.PI / 360), th = tv * c.aspect * .84, pitch = .36, sp = Math.sin(pitch), cp = Math.cos(pitch), ax = a.x.x + cy * 2.6, az = a.z.x + sy * 2.6; let need = 0;
    const see = (x: number, h: number, z: number, m = 1) => { const f = (x - ax) * cy + (z - az) * sy, r = (z - az) * cy - (x - ax) * sy, u = h - 1, d = f * cp - u * sp, v = u * cp + f * sp; need = Math.max(need, (Math.abs(r) / th - d) * m, (Math.abs(v) / (tv * (v < 0 ? .8 : .72)) - d) * m); };
    see(ball.x, Math.min(ball.y, 3), ball.z); see(a.x.x, 0, a.z.x); see(a.x.x, 2.1, a.z.x);
    for (let i = team * TEAM_SIZE; i < (team + 1) * TEAM_SIZE; i++) see(s.players[i].x, 0, s.players[i].z, .8); // mates as well, nearly: you cannot pass to somebody you cannot see
    const want2 = clamp(Math.max(back + 2.6, need), 8, 19), D = this.first ? this.far.set(want2) : this.far.to(want2, want2 > this.far.x ? .55 : 1.5, dt), px = ax - cy * cp * D, pz = az - sy * cp * D, h = 1 + sp * D + (p.act === Act.WallRun ? .4 : 0);
    if (this.first) { this.cx.set(px); this.cz.set(pz); this.cy.set(h); } else { this.cx.to(px, .14, dt); this.cz.to(pz, .14, dt); this.cy.to(h, .3, dt); }
    // Behind a goal the stands begin: stop short of them, rise a little instead and open the lens.
    const X = this.cx.x, Z = this.cz.x, qx = Math.sign(X) * softMin(Math.abs(X), ROOM.x, 2), qz = Z > 0 ? softMin(Z, ROOM.near, 2) : -softMin(-Z, ROOM.far, 1.5), lost = Math.hypot(X - qx, Z - qz), y1 = softMin(this.cy.x + lost * .35, ROOM.top, 1.5);
    o.p.set(qx, y1, qz); o.t.set(ax, 1, az); o.fov = widen(fov, Math.hypot(X - ax, this.cy.x - 1, Z - az), Math.hypot(qx - ax, y1 - 1, qz - az), 2.6); o.roll = clamp(-this.yaw.v * .015, -.02, .02); this.lookYaw = y;
  }
  /** Shake, punch and roll are added last, to whichever pose is on screen. Offsets are in lens space so far and near shots feel alike. */
  apply(cam: THREE.PerspectiveCamera, q: Pose, dt: number, settings: Settings) {
    const amt = settings.reducedMotion ? 0 : settings.shake; this.trauma = Math.max(0, this.trauma - dt * 1.7); this.punch *= Math.exp(-dt * 7);
    cam.position.copy(q.p); cam.up.set(0, 1, 0); cam.lookAt(q.t); if (q.roll) cam.rotateZ(q.roll);
    const k = this.trauma * this.trauma * amt, t = this.time * 31; this.time += k > 0 ? dt * .2 : 0;
    if (k > .0005) { cam.rotateX((Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1)) * .0075 * k); cam.rotateY((Math.sin(t * 1.3 + 2) + Math.sin(t * 1.9)) * .0075 * k); cam.rotateZ(Math.sin(t * 1.7 + 4) * .012 * k); }
    const fov = q.fov * (1 - this.punch * .055 * Math.min(1, amt)); if (Math.abs(cam.fov - fov) > .001) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}
/** How much danger the camera should smell: a body winding up or a FULL SEND in the air. */
export const sending = (s: MatchState) => s.phase === Phase.Play && (s.ball.superT > 0 || s.players.some(p => p.act === Act.FullSend && p.actT < 34));
export { damp };
