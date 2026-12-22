// FULL SEND: six shots, six completely different kinds of weather.
import * as THREE from 'three';
import type { BallState } from '../../../shared/types.ts';
import { SUPERS, type SuperDef } from '../../../shared/content/powerups.ts';
import { rng, smooth } from '../util.ts';
import { Rib, type Ribbons } from './ribbons.ts';
import type { Particles } from './particles.ts';
import { Spr } from './atlas.ts';

const C = (h: string) => new THREE.Color(h), WHITE = C('#ffffff'), INK = C('#3a2a1c'), GREY = C('#6d7c96'), CYAN = C('#2ef2ff');
/** Ribbon ids this file may use; 0 and 1 belong to the everyday ball trail. */
const R0 = 2;
export class SuperFx {
  readonly group = new THREE.Group(); private def: SuperDef | null = null; private t = 0; private acc = 0; private rand = rng(5); private c1 = C('#fff'); private c2 = C('#fff');
  private wool: THREE.Mesh[] = []; private lastDir = 0; private bolt = 0; private px = 0; private py = 0; private pz = 0;
  flash: ((c: string, a: number) => void) | null = null;
  constructor(private rib: Ribbons, private parts: Particles, private dense: number) {
    const g = new THREE.SphereGeometry(.14, 16, 12), P = g.attributes.position, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const k = .62 + .38 * Math.sin(P.getX(i) * 95 + P.getY(i) * 60 * Math.sign(P.getZ(i))); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); m.visible = false; this.wool.push(m); this.group.add(m); }
  }
  get active() { return !!this.def; }
  get color() { return this.c1; }
  start(id: string, b: BallState) {
    const d = this.def = SUPERS.find(s => s.id === id) ?? SUPERS[0]; this.t = 0; this.acc = 0; this.bolt = 0; this.c1.set(d.color); this.c2.set(d.color2); this.px = b.x; this.py = b.y; this.pz = b.z; const { c1, c2, rib } = this;
    switch (d.id) {
      case 'comet': rib.begin(R0, Rib.Fire, c1, c2, .5, 1); rib.begin(R0 + 1, Rib.Soft, c2, c2, .8, .6); break;
      case 'taniwha': for (let i = 0; i < 3; i++) rib.begin(R0 + i, Rib.Water, i ? c1 : c2, c2, .62, .95, .7); break;
      case 'fantail': for (let i = 0; i < 5; i++) rib.begin(R0 + i, Rib.Soft, i % 2 ? c2 : c1, i % 2 ? INK : c2, .38, .75, .6); break;
      case 'silver': rib.begin(R0, Rib.Soft, WHITE, c2, .9, .7, .4); break;
      case 'neon': rib.begin(R0, Rib.Neon, c1, c1, .75, 1, .5); rib.begin(R0 + 1, Rib.Neon, c2, c2, .75, 1, .5); rib.begin(R0 + 2, Rib.Neon, CYAN, CYAN, .75, 1, .5); break;
      case 'yarn': rib.begin(R0, Rib.Wool, c1, c1, 1.1, 1, .15); rib.begin(R0 + 1, Rib.Wool, c2, c2, 1.1, 1, .15); rib.begin(R0 + 2, Rib.Wool, C('#4fb7c9'), C('#4fb7c9'), 1.1, 1, .15); (this.wool[0].material as THREE.MeshStandardMaterial).color.copy(c2); (this.wool[1].material as THREE.MeshStandardMaterial).color.set('#4fb7c9'); break;
    }
    this.launch(b);
  }
  private launch(b: BallState) {
    const { parts: p, c1, c2, dense: q } = this, a = Math.atan2(b.vz, b.vx), dx = Math.cos(a), dz = Math.sin(a);
    p.emit({ n: 1, x: b.x, y: .5, z: b.z, life: .3, size: .6, size2: 4.2, color: c1, gain: 1.3, add: .9, spr: Spr.Dots, alpha: .9 });
    p.emit({ n: 26 * q | 0, x: b.x, y: .3, z: b.z, vx: -dx * 4, vz: -dz * 4, spread: 5, up: 3, life: .55, size: .2, size2: .02, color: c1, color2: c2, gain: 2, add: 1, spr: Spr.Streak, stretch: .16, grav: 9, drag: 1.5 });
  }
  /** One frame of flight. Returns false once the shot is over. */
  update(dt: number, b: BallState, live: boolean) {
    const d = this.def; if (!d) return false;
    if (!live) { this.stop(); return false; }
    this.t += dt; const { t, c1, c2, parts: p, rib, dense: q } = this, sp = Math.hypot(b.vx, b.vz) || 1, dx = b.vx / sp, dz = b.vz / sp, nx = -dz, nz = dx;
    const moved = Math.hypot(b.x - this.px, b.y - this.py, b.z - this.pz), steps = Math.min(8, Math.max(1, Math.ceil(moved / .22)));
    this.acc += moved * 9 * q; const n = this.acc | 0; this.acc -= n;
    // Emit along the whole step, so a fast ball at 30 fps leaves a stream and not a dotted line.
    for (let s = 1; s <= steps; s++) {
      const k = s / steps, x = this.px + (b.x - this.px) * k, y = this.py + (b.y - this.py) * k, z = this.pz + (b.z - this.pz) * k, tt = t - dt * (1 - k), per = Math.max(1, Math.round(n / steps));
      if (d.id === 'comet') {
        rib.push(R0, x, y, z, .95, .2); rib.push(R0 + 1, x, y, z, 1.7, .2);
        p.emit({ n: per * 2, x, y, z, box: .1, vx: b.vx * .12, vy: .9, vz: b.vz * .12, spread: .9, life: .42, size: .5, size2: .08, color: c1, color2: c2, gain: 1.9, add: .9, spr: Spr.Flame, spin: 4, grav: -3, alpha: .8 });
        if (s % 2) p.emit({ n: 1, x, y, z, spread: 3, up: 2, life: .8, size: .07, size2: .02, color: c1, gain: 3, add: 1, spr: Spr.Streak, stretch: .25, grav: 7 }); if (s === 1) p.emit({ n: 1, x: x - dx * .5, y: y + .1, z: z - dz * .5, vy: .7, life: .9, size: .4, size2: 1.3, color: INK, alpha: .3, spr: Spr.Smoke, spin: 1 });
      } else if (d.id === 'taniwha') {
        for (let i = 0; i < 3; i++) { const a = tt * 17 + i * 2.094, R = .2 + .42 * smooth(tt * 3); const ox = nx * Math.cos(a) * R, oy = Math.sin(a) * R, oz = nz * Math.cos(a) * R; rib.push(R0 + i, x + ox, Math.max(.08, y + oy), z + oz, .4, .14); if (i === s % 3) p.emit({ n: per, x: x + ox, y: Math.max(.1, y + oy), z: z + oz, vx: ox * 6, vy: oy * 6 + 1, vz: oz * 6, spread: 1, life: .55, size: .1, size2: .05, color: c1, color2: WHITE, gain: 1.3, add: .3, spr: Spr.Drop, grav: 13, stretch: .1 }); }
        if (s % 2) p.emit({ n: 1, x, y: .08, z, vx: nx * (s % 4 < 2 ? 2.4 : -2.4), vy: 1.7, vz: nz * (s % 4 < 2 ? 2.4 : -2.4), life: .5, size: .22, size2: .7, color: WHITE, color2: c1, alpha: .5, spr: Spr.Smoke2, grav: 6, spin: 2 });
      } else if (d.id === 'fantail') {
        for (let i = 0; i < 5; i++) { const f = (i - 2) / 2, open = .28 + .16 * Math.sin(tt * 26); rib.push(R0 + i, x + nx * f * open - dx * .1, y + (1 - f * f) * .16, z + nz * f * open - dz * .1, .2, .14); }
        if (this.rand() < .5 * q) p.emit({ n: 1, x, y, z, box: .15, vx: b.vx * .1, vz: b.vz * .1, spread: 1.3, up: 1, life: 1.5, size: .26, size2: .22, color: c1, color2: c2, spr: Spr.Feather, spin: 5, grav: 1.4, drag: 1.6 });
      } else if (d.id === 'silver') {
        rib.push(R0, x, y, z, .8, .2); p.emit({ n: Math.max(1, per >> 1), x, y, z, box: .22, spread: .5, life: 1.1, size: .55, size2: 1.35, color: WHITE, color2: GREY, alpha: .55, gain: .95, spr: s % 2 ? Spr.Smoke : Spr.Smoke2, spin: .8, drag: 2 });
        if (s === 1) p.emit({ n: 2, x, y: y - .1, z, box: .4, boxY: .1, vy: -4, life: .5, size: .035, size2: .03, color: c2, gain: 1.4, add: .6, spr: Spr.Streak, stretch: .5, grav: 9 });
      } else if (d.id === 'neon') {
        for (let i = 0; i < 3; i++) { const o = (i - 1) * .26, w = Math.sin(tt * 13 + i * 2.1) * .1; rib.push(R0 + i, x + nx * o, Math.max(.06, y + w), z + nz * o, .24, .16); }
        if (this.rand() < .6 * q) p.emit({ n: 1, x, y, z, box: .3, spread: .7, life: .7, size: .13, size2: .02, color: s % 2 ? c1 : CYAN, gain: 2.2, add: 1, spr: s % 3 ? Spr.Square : Spr.Tri, spin: 5, drag: 1 });
      } else {
        const open = Math.sin(Math.min(1, tt * 1.9) * Math.PI) * 1.15; rib.push(R0, x, y + Math.sin(tt * 40) * .03, z, .1, .12);
        for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1, wx = x + nx * open * sg, wy = Math.max(.14, y + Math.sin(tt * 9 + i * 3) * .3 * open), wz = z + nz * open * sg; rib.push(R0 + 1 + i, wx, wy, wz, .1, .12); if (s === steps) { const w = this.wool[i]; w.visible = true; w.position.set(wx, wy, wz); w.rotation.set(tt * 15, tt * 11 * sg, 0); } }
        if (this.rand() < .3 * q) p.emit({ n: 1, x, y, z, spread: 1.2, life: 1.2, size: .2, size2: .3, color: s % 2 ? c1 : c2, spr: Spr.Fluff, spin: 3, drag: 2, grav: .8 });
      }
    }
    const dir = Math.atan2(b.vz, b.vx); if (d.id === 'fantail' && Math.abs(dir - this.lastDir) > .35 && t > .05) p.emit({ n: 7 * q | 0, x: b.x, y: b.y, z: b.z, spread: 2.4, up: 1, life: 1.4, size: .3, color: c1, color2: c2, spr: Spr.Feather, spin: 6, grav: 1.5, drag: 2 }); this.lastDir = dir;
    if (d.id === 'silver') { this.bolt -= dt; if (this.bolt <= 0) { this.bolt = .13 + this.rand() * .1; const i = R0 + 1 + ((this.rand() * 4) | 0), a = this.rand() * 6.28; rib.bolt(i, b.x, b.y, b.z, b.x + Math.cos(a) * 1.6, this.rand() < .55 ? .02 : b.y + 1.5, b.z + Math.sin(a) * 1.6, .16, C('#bfe0ff'), this.rand, .14); this.flash?.('#cfe4ff', .1); } }
    this.px = b.x; this.py = b.y; this.pz = b.z; return true;
  }
  /** Where it lands: a burst in the shot's own material. */
  impact(x: number, y: number, z: number) {
    const id = this.def?.id ?? 'comet', { parts: p, c1, c2, dense: q } = this, base = { x, y, z }, n = (k: number) => Math.max(1, (k * q) | 0);
    p.emit({ ...base, n: 1, life: .35, size: 1, size2: 6, color: c1, gain: 1.4, add: .9, spr: Spr.Dots }); p.emit({ ...base, n: 1, life: .22, size: .8, size2: 3.4, color: WHITE, gain: 1.7, add: 1, spr: Spr.Shard });
    if (id === 'comet') { p.emit({ ...base, n: n(34), spread: 5, up: 3, life: .8, size: 1, size2: .1, color: c1, color2: c2, gain: 2, add: .9, spr: Spr.Flame, spin: 4, drag: 2.4 }); p.emit({ ...base, n: n(14), spread: 3, life: 1.4, size: .7, size2: 2, color: INK, alpha: .4, spr: Spr.Smoke, spin: 1, drag: 2, grav: -1 }); }
    else if (id === 'taniwha') { p.emit({ ...base, n: n(70), spread: 6, up: 5, life: .9, size: .13, size2: .06, color: c1, color2: WHITE, gain: 1.4, add: .3, spr: Spr.Drop, grav: 13, stretch: .08 }); p.emit({ ...base, n: n(16), spread: 4, life: .8, size: .6, size2: 1.7, color: WHITE, color2: c1, alpha: .6, spr: Spr.Smoke2, drag: 3 }); }
    else if (id === 'fantail') p.emit({ ...base, n: n(46), spread: 5, up: 2, life: 2.4, size: .3, color: c1, color2: c2, spr: Spr.Feather, spin: 5, grav: 1.6, drag: 1.8 });
    else if (id === 'silver') { p.emit({ ...base, n: n(24), spread: 4, life: 1.3, size: .8, size2: 2.3, color: WHITE, color2: GREY, alpha: .6, spr: Spr.Smoke, drag: 3 }); for (let i = 0; i < 4; i++) { const a = i * 1.57 + this.rand(); this.rib.bolt(R0 + 1 + i, x, y, z, x + Math.cos(a) * 2.4, y + (i % 2 ? 2 : -.8), z + Math.sin(a) * 2.4, .2, C('#bfe0ff'), this.rand, .3); } }
    else if (id === 'neon') { for (const c of [c1, c2, CYAN]) p.emit({ ...base, n: n(16), spread: 6, life: .9, size: .22, size2: .02, color: c, gain: 2.4, add: 1, spr: Spr.Tri, spin: 7, drag: 2 }); for (let i = 0; i < 3; i++) p.emit({ ...base, n: 1, life: .5 + i * .12, vary: 0, size: .5, size2: 3 + i * 1.4, color: [c1, c2, CYAN][i], gain: 2, add: 1, spr: Spr.Ring }); }
    else for (const c of [c1, c2, C('#4fb7c9')]) p.emit({ ...base, n: n(14), spread: 5, up: 2, life: 1.5, size: .32, size2: .4, color: c, spr: Spr.Fluff, spin: 4, grav: 2, drag: 1.8 });
  }
  stop() { for (let i = 0; i < 5; i++) this.rib.end(R0 + i); this.wool.forEach(w => { w.visible = false; }); this.def = null; }
  dispose() { this.group.removeFromParent(); this.wool[0].geometry.dispose(); this.wool.forEach(w => (w.material as THREE.Material).dispose()); }
}
