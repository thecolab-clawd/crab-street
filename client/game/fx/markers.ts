// "Which one am I?" answered in under a tenth of a second, for every human on the screen.
import * as THREE from 'three';
import type { ControllerDef, MatchState, Settings } from '../../../shared/types.ts';
import { OUTFIELD, PLAYER_H, attackDir, teamOf } from '../../../shared/constants.ts';
import { clamp, smooth, damp, lerp } from '../util.ts';
import { Dec, type Decals } from './decals.ts';
import { Spr } from './atlas.ts';
import type { Particles } from './particles.ts';

interface Mark { slot: number; body: number; from: THREE.Vector3; at: THREE.Vector3; t: number; color: THREE.Color; charge: number; /** Seconds since the ring arrived. */ land: number; }
const MOVE = .2;
export class Markers {
  readonly mesh: THREE.InstancedMesh; readonly back: THREE.InstancedMesh; private marks: Mark[] = []; private o = new THREE.Object3D(); private c = new THREE.Color(); private time = 0;
  private kits: THREE.Color[] = [new THREE.Color(), new THREE.Color()];
  constructor() {
    const sh = new THREE.Shape(); sh.moveTo(0, -.2); sh.lineTo(.23, .13); sh.lineTo(.08, .1); sh.lineTo(0, .13); sh.lineTo(-.08, .1); sh.lineTo(-.23, .13); sh.closePath();
    const g = new THREE.ShapeGeometry(sh), big = new THREE.Shape(); big.moveTo(0, -.285); big.lineTo(.32, .19); big.lineTo(-.32, .19); big.closePath(); const gb = new THREE.ShapeGeometry(big);
    // Depth test off: an arrow you cannot see is no use to anyone.
    const mk = (geo: THREE.BufferGeometry, order: number, color: string) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false }), 6); m.frustumCulled = false; m.renderOrder = order; m.count = 0; m.setColorAt(0, this.c); m.name = 'fx-arrows'; return m; };
    this.back = mk(gb, 30, '#0b0a0c'); this.mesh = mk(g, 31, '#ffffff');
  }
  setKits(a: THREE.Color, b: THREE.Color) { this.kits[0].copy(a); this.kits[1].copy(b); }
  reset() { this.marks.length = 0; }
  update(dt: number, s: MatchState, defs: ControllerDef[], local: readonly number[], set: Settings, cam: THREE.Camera, dec: Decals, parts: Particles, quiet: boolean) {
    this.time += dt; let n = 0;
    // Whose side: every outfielder stands on solid team colour, always, whatever the marker setting says. People on this sofa stand on a bigger, louder one.
    if (!quiet) for (let i = 0; i < OUTFIELD && i < s.players.length; i++) { const p = s.players[i], me = s.controls.some(k => k.body === i && local.includes(k.slot)); dec.add(Dec.Kit, p.x, p.z, (me ? .74 : .62) / (1 + p.y * .25), 0, this.kits[teamOf(i)], 1 / (1 + p.y * .5), me ? 1 : 0, .012); }
    if (!quiet) for (const ctl of s.controls) {
      const def = defs.find(d => d.slot === ctl.slot), p = s.players[ctl.body]; if (!def || !p) continue; const mine = local.includes(ctl.slot);
      if (!mine && set.playerMarkers === 'mine') continue; // the ring colour matters for people on this sofa first
      let m = this.marks.find(k => k.slot === ctl.slot);
      if (!m) this.marks.push(m = { slot: ctl.slot, body: ctl.body, from: new THREE.Vector3(p.x, 0, p.z), at: new THREE.Vector3(p.x, 0, p.z), t: 1, color: new THREE.Color(def.color), charge: 0, land: 1 });
      m.color.set(def.color);
      if (m.body !== ctl.body) { m.from.copy(m.at); m.body = ctl.body; m.t = 0; }
      const was = m.t; m.t = Math.min(1, m.t + dt / MOVE); const e = smooth(m.t); m.at.set(lerp(m.from.x, p.x, e), p.y * e, lerp(m.from.z, p.z, e));
      if (m.t < 1 && mine) parts.emit({ n: 1, x: m.at.x, y: .25, z: m.at.z, life: .16, size: .2, size2: .02, color: m.color, gain: 1, add: 1, spr: Spr.Glow });
      m.land = was < 1 && m.t >= 1 ? 0 : m.land + dt; if (m.land < .2 && mine) dec.add(Dec.Shock, p.x, p.z, 1.5, 0, m.color, .7, .55 + m.land * 2.2);
      const r = (mine ? 1.02 : .86) * (1 + .55 * (1 - smooth(m.t)));
      dec.add(Dec.Ring, m.at.x, m.at.z, r, p.face, m.color, mine ? 1 : .55);
      if (mine) {
        m.charge = lerp(m.charge, p.charge, damp(p.charge > m.charge ? 60 : 14, dt));
        if (m.charge > .03) { const aim = Math.hypot(p.input.mx, p.input.mz) > .2 ? Math.atan2(p.input.mz, p.input.mx) : p.face; dec.add(Dec.Charge, m.at.x, m.at.z, 1.12, aim, m.color, 1, m.charge); dec.add(Dec.Aim, m.at.x, m.at.z, 1.7 + m.charge * 1.6, aim, m.color, .7, clamp(m.charge * 2)); }
        if (ctl.next >= 0 && ctl.next !== ctl.body && s.players[ctl.next]) { const q = s.players[ctl.next]; dec.add(Dec.Next, q.x, q.z, .72, 0, m.color, .62); }
        // Who a pass would find: only while on the ball and actually pointing somewhere.
        if (s.ball.owner === ctl.body && Math.hypot(p.input.mx, p.input.mz) > .35) { const t = this.receiver(s, ctl.body, Math.atan2(p.input.mz, p.input.mx)); if (t >= 0 && t !== ctl.next) dec.add(Dec.Target, s.players[t].x, s.players[t].z, .72, 0, m.color, .8); }
        else if (s.ball.target >= 0 && s.ball.last === ctl.body && s.ball.owner < 0) { const q = s.players[s.ball.target]; if (q) dec.add(Dec.Target, q.x, q.z, .72, 0, m.color, .9); }
        if (n < 6 && m.t < 1) { // the HUD hangs a name tag over whoever is active; this arrow is what carries your eye there
          const dist = cam.position.distanceTo(m.at), k = clamp(dist / 17, .55, 1.5) * (1 + .5 * (1 - smooth(m.t)));
          this.o.position.set(m.at.x, m.at.y + PLAYER_H + .52 + Math.sin(this.time * 5) * .05 + Math.sin(e * Math.PI) * .7, m.at.z); this.o.quaternion.copy(cam.quaternion); this.o.scale.setScalar(k); this.o.updateMatrix();
          this.mesh.setMatrixAt(n, this.o.matrix); this.back.setMatrixAt(n, this.o.matrix); this.mesh.setColorAt(n, m.color); this.back.setColorAt(n, this.c.set('#ffffff')); n++;
        }
      }
    }
    this.mesh.count = this.back.count = n; this.mesh.visible = this.back.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = this.back.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = this.back.instanceColor!.needsUpdate = true; }
  }
  /** A hint, not the rule: the sim makes the real choice, this mirrors its obvious cases (angle first, distance second). */
  private receiver(s: MatchState, i: number, aim: number) {
    const p = s.players[i], t = teamOf(i); let best = -1, score = .55;
    for (let j = 0; j < OUTFIELD; j++) { if (j === i || teamOf(j) !== t) continue; const q = s.players[j], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, c = (dx * Math.cos(aim) + dz * Math.sin(aim)) / d - d * .012 + (dx * attackDir(t) > 0 ? .02 : 0); if (c > score) { score = c; best = j; } }
    return best;
  }
  dispose() { for (const m of [this.mesh, this.back]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }
}
