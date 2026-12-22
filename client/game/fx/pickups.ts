// Pickups on the court and the hazards they turn into. State in, pictures out.
import * as THREE from 'three';
import type { MatchState } from '../../../shared/types.ts';
import { POWERUPS } from '../../../shared/content/powerups.ts';
import { clamp, smooth } from '../util.ts';
import { powerModels, modelMaterial } from './models.ts';
import { Dec, type Decals } from './decals.ts';
import type { Particles } from './particles.ts';
import { Spr } from './atlas.ts';

const COL = POWERUPS.map(p => new THREE.Color(p.color)), WHITE = new THREE.Color('#ffffff'), PAV = new THREE.Color('#fff0f4');
const JANDAL = POWERUPS.findIndex(p => p.id === 'jandal'), PAVLOVA = POWERUPS.findIndex(p => p.id === 'pavlova'), SHEEP = POWERUPS.findIndex(p => p.id === 'sheep');
export class Pickups {
  readonly group = new THREE.Group(); private mat = modelMaterial(); private meshes: { m: THREE.Mesh; kind: number; born: number }[] = [];
  private jandals: THREE.Mesh[] = []; private flock: THREE.InstancedMesh; private o = new THREE.Object3D(); private time = 0; private puff = 0; private faces: number[] = [];
  constructor(private shadows: boolean) {
    this.flock = new THREE.InstancedMesh(powerModels()[SHEEP], this.mat, 12); this.flock.count = 0; this.flock.frustumCulled = false; this.flock.castShadow = shadows; this.group.add(this.flock); this.group.name = 'fx-pickups';
  }
  private take(list: THREE.Mesh[], i: number, geo: THREE.BufferGeometry) { let m = list[i]; if (!m) { m = new THREE.Mesh(geo, this.mat); m.castShadow = this.shadows; list.push(m); this.group.add(m); } m.geometry = geo; m.visible = true; return m; }
  update(dt: number, s: MatchState, dec: Decals, parts: Particles) {
    this.time += dt; const t = this.time, models = powerModels(); this.mat.userData.uRun.value = t; this.puff += dt; const puff = this.puff > .06; if (puff) this.puff = 0;
    s.pickups.forEach((pk, i) => {
      let e = this.meshes[i]; if (!e) { const m = new THREE.Mesh(models[0], this.mat); m.castShadow = this.shadows; this.group.add(m); this.meshes[i] = e = { m, kind: -1, born: 0 }; }
      if (pk.kind !== e.kind) {
        if (pk.kind >= 0) { e.born = t; e.m.geometry = models[pk.kind]; parts.emit({ n: 14, x: pk.x, y: .5, z: pk.z, spread: 2.2, up: 1.5, life: .5, size: .16, size2: 0, color: COL[pk.kind], gain: 1.6, add: 1, spr: Spr.Star, drag: 3 }); }
        e.kind = pk.kind;
      }
      e.m.visible = pk.kind >= 0; if (pk.kind < 0) return;
      const age = t - e.born, pop = age < .45 ? smooth(age / .3) * (1 + .25 * Math.sin(clamp(age / .45) * Math.PI)) : 1, drop = age < .4 ? (1 - smooth(age / .4)) * 2.5 : 0;
      const leaving = pk.t < 150 ? .45 + .55 * Math.abs(Math.sin(pk.t * .12)) : 1; // blink before it goes, so nobody sprints at thin air
      e.m.position.set(pk.x, .34 + Math.sin(t * 2.4 + i * 2) * .07 + drop, pk.z); e.m.rotation.set(.12, t * 1.5 + i, 0); e.m.scale.setScalar(1.35 * pop * (.8 + .2 * leaving));
      dec.add(Dec.Pad, pk.x, pk.z, .8, 0, COL[pk.kind], .85 * leaving); dec.add(Dec.Shade, pk.x, pk.z, .42, 0, WHITE, .5, 0, .012);
      if (puff && ((t * 16) | 0) % 5 === i % 5) parts.emit({ n: 1, x: pk.x, y: .15, z: pk.z, box: .4, boxY: .05, vy: .8, life: 1, size: .07, size2: .01, color: COL[pk.kind], gain: 1.8, add: 1, spr: Spr.Glow });
    });
    let nj = 0, ns = 0;
    for (const h of s.hazards) {
      if (h.kind === PAVLOVA) dec.add(Dec.Puddle, h.x, h.z, 1.02, 0, PAV, clamp(h.t / 40), h.x * 3.1 + h.z * 1.7);
      else if (h.kind === JANDAL) { const m = this.take(this.jandals, nj++, models[JANDAL]), a = Math.atan2(h.vz, h.vx); m.position.set(h.x, .55, h.z); m.rotation.set(.35, -t * 22, .2); m.scale.setScalar(1.25); if (puff) parts.emit({ n: 2, x: h.x, y: .55, z: h.z, vx: -Math.cos(a), vz: -Math.sin(a), life: .28, size: .3, size2: .05, color: COL[JANDAL], add: .8, spr: Spr.Streak, stretch: .3 }); }
      else if (h.kind === SHEEP && ns < 12) {
        const sp = Math.hypot(h.vx, h.vz), i = ns++, want = sp > .1 ? Math.atan2(h.vz, h.vx) : this.faces[i] ?? 0, hop = Math.abs(Math.sin(t * 11 + i * 2)); this.faces[i] = want;
        const pop = clamp(h.t / 20); this.o.position.set(h.x, hop * .16, h.z); this.o.rotation.set(0, -want, Math.sin(t * 11 + i * 2) * .16); this.o.scale.setScalar(1.05 * Math.max(.01, pop)); this.o.updateMatrix(); this.flock.setMatrixAt(i, this.o.matrix);
        dec.add(Dec.Shade, h.x, h.z, .5, 0, WHITE, .55, 0, .012); if (puff && hop < .3) parts.emit({ n: 1, x: h.x, y: .08, z: h.z, spread: .4, life: .5, size: .12, size2: .4, color: WHITE, alpha: .3, spr: Spr.Smoke, drag: 2 });
      }
    }
    for (let i = nj; i < this.jandals.length; i++) this.jandals[i].visible = false;
    this.flock.count = ns; this.flock.visible = ns > 0; if (ns) this.flock.instanceMatrix.needsUpdate = true;
  }
  clear() { for (const e of this.meshes) { if (e) { e.kind = -1; e.m.visible = false; } } }
  dispose() { this.group.removeFromParent(); this.flock.dispose(); this.mat.dispose(); }
}
