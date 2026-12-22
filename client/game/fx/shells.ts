// What the ball turns into during a FULL SEND. Six outlines you could tell apart as black shapes: a fireball with a tail, a corkscrew of
// water, a bird, a storm cloud, a neon gyroscope and a runaway ball of wool. All built once; only one is ever visible.
import * as THREE from 'three';

const C = (h: string) => new THREE.Color(h);
const glow = (color: string, k = 1, o = 1) => new THREE.MeshBasicMaterial({ color: C(color).multiplyScalar(k), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
const paint = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
/** Colour a geometry by position, in place. */
function dye(g: THREE.BufferGeometry, f: (x: number, y: number, z: number, i: number) => THREE.Color) { const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i), i).toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const flat = (pts: number[][]) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return new THREE.ShapeGeometry(s); };

interface Shell { root: THREE.Group; move(t: number, dt: number): void }
export class Shells {
  readonly group = new THREE.Group(); private all: Record<string, Shell> = {}; private on: Shell | null = null; private t = 0; private junk: (THREE.BufferGeometry | THREE.Material)[] = [];
  constructor() { this.group.name = 'fx-shells'; this.group.visible = false; for (const [k, f] of Object.entries({ comet: this.comet, taniwha: this.water, fantail: this.bird, silver: this.cloud, neon: this.neon, yarn: this.wool })) { const s = this.all[k] = f.call(this); s.root.visible = false; this.group.add(s.root); } this.group.rotation.order = 'YZX'; }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D, order = 0) { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.frustumCulled = false; into.add(o); this.junk.push(g, m); return o; }
  private comet(): Shell { // +x is the way it flies
    const root = new THREE.Group(), lick = (r: number, L: number, c: string, k: number, o: number, n: number) => { const g = new THREE.SphereGeometry(r, 14, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r; if (x < 0) { const q = -x, w = (1 - q * .85); p.setX(i, -L * q); p.setY(i, p.getY(i) * w * (1 + .25 * Math.sin(q * 9 + n))); p.setZ(i, p.getZ(i) * w); } } return this.mesh(g, glow(c, k, o), root, 19); };
    const a = lick(.34, 1.75, '#ff3d12', 1.2, .55, 0), b = lick(.25, 1.15, '#ff9a1f', 1.6, .7, 2), c = lick(.17, .6, '#fff0b0', 2.2, .9, 4); return { root, move(t) { a.scale.set(1 + .12 * Math.sin(t * 47), 1 + .1 * Math.sin(t * 61), 1 + .1 * Math.cos(t * 53)); b.scale.set(1 + .2 * Math.sin(t * 71), 1, 1); c.scale.setScalar(1 + .1 * Math.sin(t * 90)); a.rotation.x = t * 14; b.rotation.x = -t * 19; } };
  }
  private water(): Shell {
    const root = new THREE.Group(), spin = new THREE.Group(); root.add(spin); this.mesh(new THREE.SphereGeometry(.22, 18, 12), new THREE.MeshStandardMaterial({ color: '#12c9d0', emissive: '#064a66', roughness: .06, metalness: .1, transparent: true, opacity: .62, depthWrite: false }), root, 17);
    // Three breaking waves wrapped round the ball, foam along the lip.
    for (let k = 0; k < 3; k++) { const P: number[] = [], K: number[] = [], I: number[] = [], N = 18, foam = C('#f4fffd'), deep = C('#0b86c9'), mid = C('#25dcc6'); for (let i = 0; i <= N; i++) { const u = i / N, a = k * 2.094 + u * 2.5, r0 = .15 + .08 * u, r1 = r0 + .34 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** .7, x = .22 - u * .95; for (const [r, c, lean] of [[r0, deep, 0], [(r0 + r1) / 2, mid, .1], [r1, foam, .32]] as const) { P.push(x, Math.cos(a + lean) * r, Math.sin(a + lean) * r); c.toArray(K, K.length); } if (i < N) for (const j of [0, 1]) { const q = i * 3 + j; I.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); const m = paint(); m.roughness = .15; m.emissive = C('#0a3a44'); this.mesh(g, m, spin); }
    return { root, move(t) { spin.rotation.x = t * 21; } };
  }
  private bird(): Shell {
    const root = new THREE.Group(), body = this.mesh(dye(new THREE.SphereGeometry(.17, 14, 10).scale(1.5, 1, 1), (_x, y) => C(y > 0 ? '#5a3c22' : '#ffd9a0')), paint(), root), wings: THREE.Object3D[] = []; void body; this.mesh(new THREE.ConeGeometry(.045, .16, 6).rotateZ(-Math.PI / 2).translate(.32, .03, 0), new THREE.MeshStandardMaterial({ color: '#17120e', roughness: .5 }), root);
    const feather = (L: number, w: number) => dye(new THREE.ShapeGeometry(new THREE.Shape([[0, -w * .3], [L * .7, -w], [L, 0], [L * .7, w], [0, w * .3]].map(q => new THREE.Vector2(q[0], q[1])))), x => C(x > L * .6 ? '#fff6e2' : '#6b4526'));
    for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(.06, .05, s * .1); for (let i = 0; i < 4; i++) { const f = this.mesh(feather(.62 - i * .07, .09), paint(), w); f.rotation.set(-Math.PI / 2, 0, 0); f.rotation.order = 'YXZ'; f.rotation.y = -s * (Math.PI / 2 + i * .27); } root.add(w); wings.push(w); }
    const tail = new THREE.Group(); tail.position.x = -.2; root.add(tail); const fan: THREE.Mesh[] = []; for (let i = 0; i < 7; i++) { const f = this.mesh(feather(.62, .075), paint(), tail); fan.push(f); }
    return { root, move(t) { const flap = Math.sin(t * 34); wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * flap * .95; }); const open = .16 + .1 * Math.sin(t * 13); fan.forEach((f, i) => { f.rotation.set(0, 0, Math.PI + (i - 3) * open + .1); }); tail.rotation.x = .5 * Math.sin(t * 9); } };
  }
  private cloud(): Shell {
    const root = new THREE.Group(), puffs: THREE.Mesh[] = [], m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: '#5a6a86', emissiveIntensity: .35 }); for (const [x, y, z, r] of [[.1, .06, 0, .34], [-.24, .02, .2, .28], [-.28, .05, -.2, .27], [-.05, .24, .08, .28], [.3, -.02, .12, .23], [-.56, 0, 0, .23], [.06, -.03, -.28, .24], [-.3, .22, 0, .24]]) puffs.push(this.mesh(dye(new THREE.IcosahedronGeometry(r, 2).translate(x, y, z), (_a, b) => C('#4b587a').lerp(C('#ffffff'), Math.min(1, Math.max(0, (b + .2) / .38)))), m, root));
    return { root, move(t) { puffs.forEach((p, i) => { p.scale.setScalar(1 + .07 * Math.sin(t * 15 + i * 1.9)); }); m.emissiveIntensity = Math.sin(t * 43) > .72 ? 2.4 : .35; } };
  }
  private neon(): Shell {
    const root = new THREE.Group(), hoops = (['#ff2e9a', '#2ef2ff', '#8a3bff'] as const).map((c, i) => { const h = new THREE.Group(); this.mesh(new THREE.TorusGeometry(.5 - i * .1, .032, 6, 32), glow(c, 2.6, 1), h, 19); this.mesh(new THREE.TorusGeometry(.5 - i * .1, .085, 6, 32), glow(c, .7, .4), h, 18); root.add(h); return h; });
    return { root, move(t) { hoops[0].rotation.set(t * 9, 1.2, 0); hoops[1].rotation.set(.5, t * 11, .8); hoops[2].rotation.set(t * -13, 0, t * 6); } };
  }
  private wool(): Shell {
    const root = new THREE.Group(), balls = (['#ff5c5c', '#ffd35c', '#4fb7c9'] as const).map((c, i) => { const g = new THREE.Group(), r = i ? .2 : .3, dark = C(c).multiplyScalar(.45), lit = C(c); this.mesh(dye(new THREE.SphereGeometry(r, 26, 18), (x, y, z) => { const n = Math.abs(x) > Math.abs(z) ? Math.sin((y + z * .5) / r * 13) : Math.sin((x + y * .6) / r * 13); return dark.clone().lerp(lit, .5 + .5 * n); }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), g); const ring = new THREE.Mesh(new THREE.TorusGeometry(r * .98, r * .1, 5, 26), new THREE.MeshStandardMaterial({ color: c, roughness: .95 })); ring.rotation.x = .8; g.add(ring); this.junk.push(ring.geometry, ring.material); root.add(g); return g; });
    return { root, move(t) { balls[0].rotation.set(0, 0, -t * 15); for (const i of [1, 2]) { const s = i === 1 ? 1 : -1, o = Math.sin(Math.min(1, t * 1.9) * Math.PI) * 1.15; balls[i].position.set(0, Math.max(-.05, Math.sin(t * 9 + i * 3) * .3 * o), o * s); balls[i].rotation.set(t * 8 * s, 0, -t * 19); } } };
  }
  show(id: string) { this.hide(); this.on = this.all[id] ?? this.all.comet; this.on.root.visible = this.group.visible = true; this.t = 0; }
  hide() { if (this.on) this.on.root.visible = false; this.on = null; this.group.visible = false; }
  update(dt: number, b: { x: number; y: number; z: number; vx: number; vy: number; vz: number }) {
    if (!this.on) return; this.t += dt; const g = this.group, k = Math.min(1, .45 + this.t * 7), sp = Math.hypot(b.vx, b.vz); g.position.set(b.x, Math.max(b.y, .16), b.z); g.scale.setScalar(k); g.rotation.set(0, Math.atan2(-b.vz, b.vx), Math.atan2(b.vy, sp || 1) * .8); this.on.move(this.t, dt);
  }
  /** All of them on stage for a moment, so their programs are compiled with everything else. */
  warm(on: boolean) { this.group.visible = on; for (const s of Object.values(this.all)) s.root.visible = on; if (on) this.group.position.set(0, .5, 0); }
  dispose() { this.group.removeFromParent(); this.junk.forEach(j => j.dispose()); }
}
