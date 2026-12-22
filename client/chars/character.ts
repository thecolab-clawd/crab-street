// One footballer: reads the sim, decides what to perform, and keeps every change of mind smooth.
import * as THREE from 'three';
import { Act, BTN, type Appearance, type BallState, type CharacterView, type Kit, type PlayerState, type Quality } from '../../shared/types.ts';
import { build, partsFor, prop, release, type Built } from './assemble.ts';
import { characterMaterial, Look } from './material.ts';
import { Inertia, NP, PK, clamp, restPose, ss, wrapPi, type Pose } from './pose.ts';
import { Skeleton } from './solve.ts';
import { B, BONES } from './rig.ts';
import { EYES } from './warp.ts';
import { Feet } from './feet.ts';
import { Springs } from './springs.ts';
import { newMemo, perform, sip } from './acts.ts';
import { emote } from './plays.ts';
import type { Motion } from './motion.ts';

const ANCHOR = { head: 'head', footL: 'footL', footR: 'footR', handL: 'handL', handR: 'handR', chest: 'chest' } as const;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 9973) / 9973; };
/** How long a change into each act is smoothed over, seconds. Strikes must be quick or the contact is lost. */
const EASE: Partial<Record<Act, number>> = { [Act.Pass]: 0.05, [Act.Lob]: 0.06, [Act.Shoot]: 0.07, [Act.Volley]: 0.08, [Act.Header]: 0.1, [Act.Bicycle]: 0.1, [Act.Tackle]: 0.09, [Act.Slide]: 0.12, [Act.Skill]: 0.1, [Act.Fall]: 0.12, [Act.Trap]: 0.08, [Act.KeeperDiveL]: 0.1, [Act.KeeperDiveR]: 0.1, [Act.KeeperJump]: 0.1, [Act.KeeperTea]: 0.4, [Act.Celebrate]: 0.35, [Act.Dejected]: 0.45, [Act.Emote]: 0.25, [Act.GetUp]: 0.12 };
const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), w = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export class Character implements CharacterView {
  readonly root = new THREE.Group(); readonly rig = new Skeleton(); readonly pose: Pose = new Float32Array(NP); readonly feet = new Feet();
  readonly surface = new Look(); private mesh: THREE.SkinnedMesh; private built!: Built; private mat: THREE.MeshStandardMaterial; look!: Appearance; private lod: 0 | 1 | 2 = 0;
  private springs = new Springs(this.rig); private ease = new Inertia(); private memo = newMemo(); private mode = ''; private seed = 0; private gaze = new THREE.Vector3(0, 1.4, 3); private cup: THREE.Mesh[] | null = null;
  private px = 0; private pz = 0; private pvx = 0; private pvz = 0; private ax = 0; private az = 0; private pface = 0; private turn = 0; private every = 12; private lastTouch = 0; private since = 1; private blinkAt = 1; private blinkT = 1; private dart = { x: 0, y: 0, at: 0 }; private clock = 0;
  private m: Motion;
  constructor(look: Appearance, kit: Kit | null, readonly quality: Quality, public celebration = 'fistpump') {
    this.mat = characterMaterial(this.surface, quality); this.mesh = new THREE.SkinnedMesh(undefined, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'character';
    this.root.add(this.mesh); this.mesh.add(this.rig.root);
    this.m = { p: this.pose, feet: this.feet, dt: 0, time: 0, seed: 0, vx: 0, vz: 0, ax: 0, az: 0, turn: 0, speed: 0, bx: 0, by: 0.13, bz: 3, bd: 3, has: false, airborne: 0, gait: { vx: 0, vz: 0, width: 0.135, stagger: 0.02 }, look: null, ready: 0, stamina: 1, dave: false, crab: false };
    this.setLook(look, kit); this.idle();
  }
  private idle() { restPose(this.pose); this.feet.begin(0, 0, 0, 1, 0); this.feet.gait(this.m.gait); this.feet.write(this.pose); this.solve(null, 0); }
  private solve(target: THREE.Vector3 | null, blink: number) { const e = this.look.species === 'crab' ? EYES.round : EYES[this.look.eyes] ?? EYES.almond; this.rig.solve(this.pose, target, blink, e.open, e.low); }
  setLook(look: Appearance, kit: Kit | null) {
    this.look = look; this.surface.apply(look, kit); const old = this.built; this.built = build(look); if (old) release(old); this.seed = hash(look.hair + look.skin + look.top + look.number + look.body + look.head); this.m.seed = this.seed; this.m.dave = look.species === 'dave'; this.m.crab = look.species === 'crab';
    if (old !== this.built) { this.rig.fit(this.built.warp, this.built.inverses); this.setLod(this.lod); this.mesh.bind(this.rig.skeleton, new THREE.Matrix4()); this.springs.fit(partsFor(look)); }
    this.mesh.scale.setScalar(look.height);
  }
  setLod(level: 0 | 1 | 2) { this.lod = level; this.mesh.geometry = this.built.lods[level]; }
  get info() { return { tris: this.built.tris, verts: this.built.verts }; }

  update(p: PlayerState, b: BallState, dt: number, time: number) {
    const m = this.m, h = this.look.height, c = Math.cos(p.face), s = Math.sin(p.face), M = this.memo, jump = Math.hypot(p.x - this.px, p.z - this.pz) > 0.7 + 14 * dt;
    this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = Math.PI / 2 - p.face;
    // Paused, or a second draw of the same instant: hold the pose.
    if (dt <= 0 && this.mode.startsWith('sim') && !jump) return;
    const loc = (x: number, z: number): [number, number] => [(x * s - z * c) / h, (x * c + z * s) / h];
    if (jump) { this.ease.reset(); this.springs.jump(); this.pvx = p.vx; this.pvz = p.vz; this.pface = p.face; this.ax = this.az = this.turn = 0; }
    const k = dt > 0 ? 1 - Math.exp(-dt * 13) : 0, idt = dt > 0 ? 1 / dt : 0; this.ax += ((p.vx - this.pvx) * idt - this.ax) * k; this.az += ((p.vz - this.pvz) * idt - this.az) * k; this.turn += (clamp(wrapPi(p.face - this.pface) * idt, -14, 14) - this.turn) * k; this.pvx = p.vx; this.pvz = p.vz; this.pface = p.face; this.px = p.x; this.pz = p.z;
    [m.vx, m.vz] = loc(p.vx, p.vz); [m.ax, m.az] = loc(this.ax, this.az); m.turn = -this.turn; m.speed = Math.hypot(m.vx, m.vz); [m.bx, m.bz] = loc(b.x - p.x, b.z - p.z); m.by = (b.y - p.y) / h; m.bd = Math.hypot(m.bx, m.bz); m.airborne = p.y; m.dt = dt; m.time = time; m.stamina = p.stamina;
    // Does he have the ball? The state does not say who we are, so ask whether it is behaving like ours.
    if (p.touch > 0 && p.touch > this.lastTouch) { this.every = Math.max(5, Math.ceil(p.touch)); this.since = 0; } else this.since += dt; this.lastTouch = p.touch;
    m.has = b.owner >= 0 && m.bd < 1.5 && b.y < 1.2 && this.since < 0.6 && p.noBall === 0 && p.act !== Act.Stumble; m.ready += ((p.act === Act.Run && m.bd < 9 ? ss(9, 4, m.bd) : 0) - m.ready) * k * 0.5;
    const act = p.act === Act.Skill && p.skill < 0 ? Act.Run : p.act, mode = 'sim' + act + ':' + (act === Act.Skill ? p.skill : ''), again = act === M.act && act !== Act.Run && p.actT + 2 < M.start;
    if (mode !== this.mode || again) {
      const was = M.act, tumble = was === Act.Fall; Object.assign(M, { struck: false, handed: false, act, skill: p.skill, pick: was === Act.Slide ? 1 : 0 }); if (act === Act.Fall) M.back = m.vz < -0.4; else if (act === Act.GetUp && !tumble && was !== Act.Slide) M.back = true;
      this.ease.kick(EASE[act] ?? (was === Act.Celebrate || was === Act.Dejected ? 0.4 : 0.16)); this.mode = mode;
    }
    M.start = act === Act.Celebrate ? 0 : p.actT;
    m.gait.vx = m.vx; m.gait.vz = m.vz; m.gait.touch = m.has && act === Act.Run && m.speed > 1 ? { t: Math.max(0, p.touch) / 60, foot: p.foot ? 0 : 1, every: this.every, since: this.since, last: p.foot, x: m.bx, y: m.by, z: m.bz } : undefined;
    // Eyes on the ball, unless there is a reason not to be.
    w.set(m.bx, Math.max(0.1, m.by), m.bz); if (act === Act.Celebrate) w.set(0, 1.55, 4); if (m.has && m.speed > 2.5) w.set(m.bx * 0.4, 0.75, 3.2); this.gaze.lerp(w, dt > 0 ? 1 - Math.exp(-dt * 11) : 1); m.look = this.gaze;
    this.rig.ground = -p.y / h; this.feet.begin(p.x, p.z, this.root.rotation.y, h, dt); restPose(this.pose); perform(m, p, M, this.celebration); this.finish(dt, time, act === Act.KeeperTea && m.speed <= 0.5 || act === Act.Celebrate && this.celebration === 'teatime' ? (p.actT / 60) : -1);
  }
  play(name: string, dt: number, time: number) {
    const m = this.m, mode = 'play' + name; if (mode !== this.mode) { if (!this.mode.startsWith('play')) { this.feet.reset(); this.ease.reset(); } this.ease.kick(0.3); this.mode = mode; this.clock = 0; } this.clock += dt;
    Object.assign(m, { vx: 0, vz: 0, ax: 0, az: 0, turn: 0, speed: 0, bx: 0, by: 1.5, bz: 5, bd: 5, has: false, airborne: 0, ready: 0, stamina: 1, dt, time }); m.gait.vx = m.gait.vz = 0; m.gait.touch = undefined;
    this.gaze.set(0.35 * Math.sin(time * 0.4 + this.seed * 9) * (name === 'menu' || name === 'idle' ? 1 : 0), 1.52, 4); m.look = this.gaze; this.rig.ground = 0; this.feet.begin(0, 0, 0, this.look.height, dt); restPose(this.pose); emote(m, name, this.clock); this.finish(dt, time, name === 'teatime' ? this.clock : -1);
  }
  private finish(dt: number, time: number, teaT: number) {
    const p = this.pose, m = this.m; this.feet.gait(m.gait); this.ease.apply(p, dt); this.feet.write(p); if (m.crab) this.crab(p, time);
    // Blinks come in ones and twos; the eyes dart a little so they never look painted on.
    if (time > this.blinkAt || this.blinkAt > time + 9) { this.blinkT = 0; const r = Math.sin(time * 91.7 + this.seed * 50) * 0.5 + 0.5; this.blinkAt = time + (r < 0.18 ? 0.24 : 1.4 + r * 3.6); } this.blinkT += dt; const blink = this.blinkT < 0.17 ? Math.sin((this.blinkT / 0.17) * Math.PI) : 0;
    if (time > this.dart.at || this.dart.at > time + 5) { const r = Math.sin(time * 57 + this.seed * 31); this.dart = { x: r * 0.05, y: Math.sin(time * 33) * 0.025, at: time + 0.5 + Math.abs(r) * 1.6 }; } p[PK.gazeX] += this.dart.x; p[PK.gazeY] += this.dart.y;
    this.solve(m.look, blink); const rich = this.quality !== 'low' && this.lod < 2;
    if (rich) { this.root.updateWorldMatrix(true, false); this.mesh.updateMatrix(); this.mesh.matrixWorld.multiplyMatrices(this.root.matrixWorld, this.mesh.matrix); this.rig.root.updateMatrixWorld(true); if (!m.crab) this.springs.step(dt); } else if (!m.crab) this.springs.rest();
    this.tea(teaT);
  }
  /** Shell-shaped people hold their arms out, and the spare legs paddle along. */
  private crab(p: Pose, time: number) {
    for (const o of [PK.armFL, PK.armFR]) { p[o + 1] = Math.max(p[o + 1], 0.1) + 0.42; p[o + 3] = Math.min(p[o + 3] * 0.85 + 0.25, 1.7); p[o + 2] += 0.35; p[o + 7] = 0; } p[PK.spRY] *= 0.4; p[PK.chRY] *= 0.55; p[PK.spRX] *= 0.7; p[PK.look] *= 0.8; p[PK.chRZ] += p[PK.hipX] * 0.5;
    const a = this.feet.moving ? this.feet.beat * 2 : time * 2.2, k = this.feet.moving ? 0.34 : 0.09; (['strL', 'tailL', 'strR', 'tailR'] as const).forEach((n, i) => { const sd = i < 2 ? 1 : -1; this.rig.bones[B[n]].rotation.set(Math.sin(a + i * 1.7) * k, 0, sd * (0.05 + Math.cos(a + i * 1.7) * k * 0.6)); });
  }
  private tea(t: number) {
    if (t < 0) { if (this.cup) for (const c of this.cup) c.visible = false; return; }
    if (!this.cup) { const g = prop(); if (!g) return; this.cup = g.map(x => { const o = new THREE.Mesh(x, this.mat); o.castShadow = true; o.matrixAutoUpdate = false; this.mesh.add(o); return o; }); }
    // Both hands are placed by the pose; the china simply stays level in them.
    this.mesh.updateWorldMatrix(true, true); const inv = m4.copy(this.mesh.matrixWorld).invert(), b = this.rig.bones, palm = (s: 'L' | 'R', out: THREE.Vector3) => { const f = BONES[B['fin1' + s]].pos, hd = BONES[B['hand' + s]].pos, n = s === 'L' ? 1 : -1; return out.set((f[0] - hd[0]) * 1.05 - 0.02 * n, (f[1] - hd[1]) * 1.05 - 0.02, 0.012).applyMatrix4(b[B['hand' + s]].matrixWorld).applyMatrix4(inv); };
    const k = sip(t), [saucer, cup] = this.cup; saucer.visible = cup.visible = true; palm('L', v); v.y += 0.012; qa.setFromAxisAngle(Y, -0.3); saucer.matrix.compose(v, qa, one); palm('R', w); w.x += 0.05; w.y -= 0.035; w.lerp(v, 1 - ss(0, 0.25, k)); qa.multiply(qb.setFromAxisAngle(X, -0.6 * ss(0.75, 1, k))); cup.matrix.compose(w, qa, one);
  }
  anchor(name: keyof typeof ANCHOR, out: THREE.Vector3) { const b = this.rig.bones[B[ANCHOR[name]]]; b.updateWorldMatrix(true, false); return out.setFromMatrixPosition(b.matrixWorld); }
  dispose() { release(this.built); this.mat.dispose(); this.rig.skeleton.dispose(); this.root.removeFromParent(); }
}
void BTN;
