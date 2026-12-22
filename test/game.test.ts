// The runtime parts that need no screen: does the camera keep the right things in view, and do replays return what was recorded?
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { Cameras, sending } from '../client/game/cameras.ts';
import { Recorder, readClip } from '../client/game/recorder.ts';
import { apart, pickKits, shirt } from '../client/game/kits.ts';
import { CREWS } from '../client/ui/content/teams.ts';
import { TimeFeel } from '../client/game/feel.ts';
import { Excitement } from '../client/game/excitement.ts';
import { cloneState, createBrain, createLocalSession, think, type Brain } from '../shared/sim/index.ts';
import { makeConfig, type HumanOpts } from '../shared/setup.ts';
import { Phase, type MatchState, type Settings } from '../shared/types.ts';

const settings = { camera: 'tele', camZoom: 1, shake: 1, reducedMotion: false } as Settings;
function watch(humans: HumanOpts[], camera: Settings['camera'], ticks: number, aspect = 16 / 9, seed = 21) {
  const c = makeConfig({ seed, humans, mode: 'timed', seconds: 600 }), slots = c.controllers.map(d => d.slot), ss = createLocalSession(c, slots), cams = new Cameras(), cam = new THREE.PerspectiveCamera(37, aspect, .1, 200), brains: Brain[] = [], v = new THREE.Vector3(), last = new THREE.Vector3(), vel = new THREE.Vector3(), pv = new THREE.Vector3(), set = { ...settings, camera };
  const r = { frames: 0, ballOut: 0, meOut: 0, speed: 0, jerk: 0, maxDist: 0, switches: 0, switchJerk: 0, ballOutSuper: 0 }; let bodies = '', since = 99, push = 0;
  for (let i = 0; i < ticks; i++) {
    ss.update(1 / 60, slot => { const s = ss.state, b = s.controls.find(k => k.slot === slot)!.body; return think(s, c, b, brains[b] ??= createBrain(c, b)); }); const s = ss.view(); ss.drain(); push += ((sending(s) ? 1 : 0) - push) * .08;
    const q = cams.update({ state: s, dt: 1 / 60, local: slots, defs: c.controllers, settings: set, aspect, push }); cams.apply(cam, q, 1 / 60, { ...set, shake: 0 }); cam.updateMatrixWorld(); const key = s.controls.map(k => k.body).join(); if (key !== bodies) { bodies = key; since = 0; r.switches++; } else since++;
    if (s.phase !== Phase.Play || s.clock < 90) { last.copy(cam.position); pv.set(0, 0, 0); continue; } r.frames++;
    const out = (x: number, y: number, z: number) => { v.set(x, y, z).project(cam); return Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1; }; if (out(s.ball.x, s.ball.y, s.ball.z)) { if (s.ball.superT > 0) r.ballOutSuper++; else r.ballOut++; } if (s.controls.some(k => out(s.players[k.body].x, .9, s.players[k.body].z))) r.meOut++;
    vel.copy(cam.position).sub(last).multiplyScalar(60); const jerk = vel.distanceTo(pv) * 60; last.copy(cam.position); r.speed = Math.max(r.speed, vel.length()); if (since < 30) r.switchJerk = Math.max(r.switchJerk, jerk); else r.jerk = Math.max(r.jerk, jerk); pv.copy(vel); r.maxDist = Math.max(r.maxDist, cam.position.distanceTo(q.t));
  }
  return r;
}
/** One match says little: whether a player strays off screen depends on how that match happens to go. Averages over several do not flip whenever the sim is tuned. */
function many(humans: HumanOpts[], camera: Settings['camera'], aspect?: number, n = 5) {
  const R = Array.from({ length: n }, (_, i) => 21 + i).map(seed => watch(humans, camera, 5000, aspect, seed)), frames = R.reduce((n, r) => n + r.frames, 0), share = (k: 'ballOut' | 'meOut') => R.reduce((n, r) => n + r[k], 0) / frames;
  return { frames, ball: share('ballOut'), me: share('meOut'), speed: Math.max(...R.map(r => r.speed)), switchJerk: Math.max(...R.map(r => r.switchJerk)), jerk: Math.max(...R.map(r => r.jerk)) };
}
for (const [name, humans] of [['one human', [{}]], ['two humans, a team each', [{ team: 0 }, { team: 1 }]], ['co-op', [{}, {}]]] as [string, HumanOpts[]][]) for (const cam of ['tele', 'street'] as const) test(`${cam}: ${name} always see the ball and themselves`, () => {
  const r = many(humans, cam); console.log('   ', name, cam, JSON.stringify(r)); assert.ok(r.frames > 10000); assert.ok(r.ball < .004, 'ball out of frame ' + r.ball); assert.ok(r.me < (cam === 'tele' ? .015 : .03), 'player out of frame ' + r.me); assert.ok(r.speed < 30, 'camera speed ' + r.speed); assert.ok(r.switchJerk <= r.jerk * 1.35 + 5, 'switch jolt ' + r.switchJerk);
});
test('chase keeps the player in view and falls back to tele for two', () => { const r = many([{ scope: 'player' }], 'chase', undefined, 10); console.log('    chase', JSON.stringify(r)); assert.ok(r.me < .015, String(r.me)); assert.equal(new Cameras().mode({ ...settings, camera: 'chase' }, 2), 'tele'); });
test('narrow screens still fit everyone', () => { const r = many([{ team: 0 }, { team: 1 }], 'tele', 4 / 3); assert.ok(r.me < .015, String(r.me)); });

test('a clip plays back what was recorded, and scrubbing is repeatable', () => {
  const c = makeConfig({ seed: 5 }), ss = createLocalSession(c, []), rec = new Recorder(8), truth: MatchState[] = []; let first = 0;
  for (let i = 0; i < 900; i++) { ss.update(1 / 60, () => { throw new Error('no humans'); }); const s = ss.view(); rec.push(s, ss.drain(), 1 / 60); truth.push(cloneState(s)); } const clip = rec.clip(4, ss.view())!; assert.ok(clip); first = truth.length - clip.frames;
  for (const k of [10, 100, clip.frames - 2]) { const a = readClip(clip, clip.times[k], cloneState(ss.view())), b = truth[first + k]; assert.ok(Math.abs(a.ball.x - b.ball.x) < 1e-3 && Math.abs(a.players[3].z - b.players[3].z) < 1e-3 && a.players[2].act === b.players[2].act, 'frame ' + k); }
  readClip(clip, 3, clip.base); const x = clip.base.ball.x; readClip(clip, 1, clip.base); readClip(clip, 3, clip.base); assert.equal(clip.base.ball.x, x); assert.ok(clip.data.byteLength < 400_000);
});
test('online time is never bent', () => { const on = new TimeFeel(true), off = new TimeFeel(false); for (const f of [on, off]) { f.hit(.1); f.ramp(.3, .2, .2); } assert.equal(on.update(.016), 1); assert.ok(off.update(.016) < .1); });
test('excitement stays in range and rises for a goal', () => { const e = new Excitement(), c = makeConfig({ seed: 5 }), s = createLocalSession(c, []).view(); for (let i = 0; i < 60; i++) e.update(s, c, 1 / 60); const a = e.value; e.onEvent({ k: 'goal', tick: 0, p: 0, q: -1, x: 0, y: 0, z: 0, v: 1, id: 0 }); for (let i = 0; i < 60; i++) e.update(s, c, 1 / 60); assert.ok(e.value > a + .3 && e.value <= 1); });
test('the two shirts can always be told apart, from each other, from the keeper and from the floor', () => {
  const kits = [...new Map(CREWS.map(o => [JSON.stringify(o.kit), o.kit])).values()]; for (const court of ['krd', 'bluff', 'mill'] as const) for (const a of kits) for (const b of kits) {
    const [h, v] = pickKits([{ kit: a }, { kit: b }] as never, court), d = apart(shirt(h), shirt(v)); assert.ok(d > 45, `${court} ${a.primary} v ${b.primary}: ${d.toFixed(0)}`); }
});
test('two people close together get a closer picture than two far apart', () => {
  const c = makeConfig({ seed: 5, humans: [{ team: 0 }, { team: 1 }] }), s = createLocalSession(c, [0, 1]).view(); const far = (gap: number) => { const cams = new Cameras(); let d = 0; s.phase = Phase.Play; s.ball.owner = -1; Object.assign(s.ball, { x: 0, z: 0, y: .13, vx: 0, vz: 0 }); s.controls.forEach((k, i) => Object.assign(s.players[k.body], { x: (i ? 1 : -1) * gap / 2, z: 0, vx: 0, vz: 0 }));
    for (let i = 0; i < 400; i++) { const q = cams.update({ state: s, dt: 1 / 60, local: [0, 1], defs: c.controllers, settings, aspect: 16 / 9, push: 0 }); d = q.p.distanceTo(q.t); } return d; };
  assert.ok(far(3) < 14.5); assert.ok(far(16) > far(3) + 2);
});
