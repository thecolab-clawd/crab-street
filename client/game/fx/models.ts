// Pickups and hazards, sculpted in code. Each is one merged, vertex-coloured geometry so it costs one draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../util.ts';

type G = THREE.BufferGeometry;
const V2 = (a: number[][]) => a.map(p => new THREE.Vector2(p[0], p[1]));
/** Paint a primitive and strip it to the attributes everything shares, so merges never disagree. */
function p(g: G, color: string, o: { at?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] | number; leg?: number; tint?: (x: number, y: number, z: number, c: THREE.Color) => void } = {}): G {
  let q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose();
  const s = o.scale ?? 1, m = new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
  q.applyMatrix4(m); const n = q.attributes.position.count, col = new Float32Array(n * 3), leg = new Float32Array(n).fill(o.leg ?? 0), c = new THREE.Color(), P = q.attributes.position;
  for (let i = 0; i < n; i++) { c.set(color); o.tint?.(P.getX(i), P.getY(i), P.getZ(i), c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', P); out.setAttribute('normal', q.attributes.normal); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('aLeg', new THREE.BufferAttribute(leg, 1)); return out;
}
const join = (a: G[]) => { const g = mergeGeometries(a)!; a.forEach(x => x.dispose()); g.computeBoundingSphere(); return g; };
const lathe = (pts: number[][], seg = 28) => new THREE.LatheGeometry(V2(pts), seg);
const ball = (r: number, d = 2) => new THREE.IcosahedronGeometry(r, d);
const tube = (pts: THREE.Vector3[], r: number, seg = 32, closed = false, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, rad, closed);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function cup(): G { // takeaway flat white
  return join([
    p(lathe([[0, 0], [.17, 0], [.185, .02], [.25, .5], [.245, .51], [0, .51]]), '#f4efe2'),
    p(lathe([[.198, .13], [.212, .13], [.243, .39], [.229, .39]]), '#a86f3e', { tint: (x, y, z, c) => { if (Math.sin(Math.atan2(z, x) * 22) > .2) c.multiplyScalar(.82); } }),
    p(lathe([[0, .60], [.13, .60], [.2, .585], [.222, .565], [.225, .52], [.268, .52], [.272, .49], [.25, .485]]), '#26221f'),
    p(new THREE.BoxGeometry(.07, .015, .03), '#0c0b0a', { at: [.15, .602, 0] }),
    p(new THREE.CylinderGeometry(.075, .075, .02, 20), '#ff5a36', { at: [.233, .27, 0], rot: [0, 0, Math.PI / 2 - .11] }),
  ]);
}
function footSole(len: number, wid: number, grow = 1): THREE.Shape {
  const s = new THREE.Shape(), L = len / 2, W = wid / 2 * grow; s.moveTo(-L, 0);
  s.bezierCurveTo(-L, W * .95, -L * .5, W * .8, -L * .1, W * .72); s.bezierCurveTo(L * .4, W * 1.05, L * .98, W * 1.15, L, W * .1);
  s.bezierCurveTo(L * 1.02, -W * .9, L * .45, -W * 1.1, -L * .1, -W * .75); s.bezierCurveTo(-L * .5, -W * .85, -L, -W * .95, -L, 0); return s;
}
const slab = (sh: THREE.Shape, h: number, bev = .02) => new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 18 }).rotateX(Math.PI / 2).translate(0, h, 0);
function gumboot(): G {
  const red = '#e8442a';
  return join([
    p(slab(footSole(.56, .25), .05, .012), '#f2e6cf', { at: [.07, 0, 0] }),
    p(new THREE.SphereGeometry(.16, 24, 16), red, { at: [.17, .13, 0], scale: [1.12, .78, .8] }),
    p(new THREE.CapsuleGeometry(.125, .14, 6, 20), red, { at: [.02, .15, 0], rot: [0, 0, Math.PI / 2 - .2], scale: [1, 1, .92] }),
    p(lathe([[.125, 0], [.13, .1], [.135, .28], [.155, .46], [.162, .47], [.162, .52], [.135, .52], [.128, .4], [.02, .3]]), red, { at: [-.085, .1, 0] }),
    p(new THREE.TorusGeometry(.158, .017, 8, 28), '#f2e6cf', { at: [-.085, .6, 0], rot: [Math.PI / 2, 0, 0] }),
    p(new THREE.BoxGeometry(.05, .11, .012), '#f2e6cf', { at: [-.085, .5, .16] }),
    p(new THREE.TorusGeometry(.045, .012, 6, 16), red, { at: [-.24, .56, 0], rot: [0, Math.PI / 2, 0] }),
  ]);
}
function wire(): G { // coil of number 8 with a tail that has plans
  const r = rng(4), parts: G[] = [];
  for (let i = 0; i < 6; i++) { const pts: THREE.Vector3[] = [], y = .08 + i * .036 + r() * .012, R = .235 + r() * .025; for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; pts.push(v(Math.cos(a) * R, y + Math.sin(a * 2 + i) * .012, Math.sin(a) * R)); } parts.push(p(tube(pts, .017, 44, true, 6), i % 2 ? '#b9d2e0' : '#8fb4c9')); }
  for (const a of [.4, 2.5, 4.6]) parts.push(p(new THREE.TorusGeometry(.13, .02, 8, 18), '#ff7a2e', { at: [Math.cos(a) * .245, .18, Math.sin(a) * .245], rot: [0, -a, 0], scale: [.5, 1, 1] }));
  const zap: THREE.Vector3[] = []; for (let i = 0; i <= 8; i++) zap.push(v(.24 - i * .015, .28 + i * .035, (i % 2 ? .05 : -.05))); parts.push(p(tube(zap, .015, 32, false, 6), '#e8f8ff'));
  return join(parts);
}
function jandal(): G {
  const sole = '#23b86a';
  return join([
    p(slab(footSole(.6, .27), .035, .012), '#f5f1e6'), p(slab(footSole(.585, .255), .03, .01), sole, { at: [0, .042, 0], tint: (x, _y, z, c) => { if (Math.sin(x * 90) * Math.sin(z * 90) > .55) c.multiplyScalar(.8); } }),
    p(tube([v(.17, .07, 0), v(.12, .15, .03), v(0, .16, .1), v(-.09, .07, .125)], .021, 22), '#ffd23c'), p(tube([v(.17, .07, 0), v(.12, .15, -.03), v(0, .16, -.1), v(-.09, .07, -.125)], .021, 22), '#ffd23c'),
    p(ball(.032, 1), '#ffd23c', { at: [.165, .1, 0] }),
  ]);
}
function pavlova(): G {
  const r = rng(12), parts = [
    p(new THREE.CylinderGeometry(.36, .3, .03, 32), '#dfe9ee', { at: [0, .015, 0] }),
    p(lathe([[0, .04], [.27, .03], [.31, .08], [.295, .16], [.27, .2], [.2, .215], [0, .2]], 36), '#f8e6cb', { tint: (x, y, z, c) => { const a = Math.atan2(z, x); c.multiplyScalar(.93 + .09 * Math.sin(a * 13 + y * 20)); } }),
  ];
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; parts.push(p(ball(.075, 2), '#fffdf8', { at: [Math.cos(a) * .185, .225, Math.sin(a) * .185], scale: [1, .75, 1] })); }
  parts.push(p(ball(.17, 2), '#fffdf8', { at: [0, .22, 0], scale: [1, .45, 1] }));
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + .2; parts.push(p(new THREE.CylinderGeometry(.06, .06, .018, 18), '#7dbb3a', { at: [Math.cos(a) * .12, .3, Math.sin(a) * .12], rot: [.5 * Math.sin(a), 0, -.5 * Math.cos(a)], tint: (x, _y, z, c) => { const d = Math.hypot(x - Math.cos(a) * .12, z - Math.sin(a) * .12); if (d < .02) c.set('#f3f4cf'); } })); }
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = r() * .2; parts.push(p(ball(.045, 1), '#e2263f', { at: [Math.cos(a) * d, .315 + (i === 0 ? .03 : 0), Math.sin(a) * d], scale: [1, 1.2, 1] })); }
  return join(parts);
}
function teacup(): G {
  const lil = '#c79bff', cream = '#fbf6ea';
  return join([
    p(lathe([[0, .02], [.14, .02], [.3, .055], [.32, .075], [.31, .08], [.14, .045], [0, .045]], 32), cream, { tint: (x, _y, z, c) => { if (Math.hypot(x, z) > .285) c.set(lil); } }),
    p(lathe([[0, .05], [.09, .05], [.1, .08], [.17, .15], [.215, .27], [.235, .36], [.222, .36], [.2, .27], [.16, .2]], 32), cream, { tint: (_x, y, _z, c) => { if (y > .33 || (y > .2 && y < .235)) c.set(lil); } }),
    p(new THREE.CircleGeometry(.217, 28), '#a8612c', { at: [0, .325, 0], rot: [-Math.PI / 2, 0, 0] }),
    p(new THREE.TorusGeometry(.082, .021, 8, 20), cream, { at: [.255, .23, 0], scale: [1, 1.1, 1] }),
    p(new THREE.BoxGeometry(.13, .035, .09), '#d9a35a', { at: [-.19, .1, .13], rot: [.1, .5, .25] }),
    p(tube([v(-.05, .33, .15), v(-.06, .37, .21), v(-.05, .25, .24)], .005, 10, false, 4), '#ffffff'), p(new THREE.BoxGeometry(.05, .06, .006), '#ff5a36', { at: [-.05, .22, .245] }),
  ]);
}
export function sheep(): G {
  const r = rng(31), wool = '#f6f2e6', dark = '#2a2422', parts: G[] = [p(ball(.27, 2), wool, { at: [0, .5, 0], scale: [1.35, .95, .95] })];
  for (let i = 0; i < 34; i++) { const u = 1 - 2 * (i + .5) / 34, a = i * 2.39996, s = Math.sqrt(1 - u * u); parts.push(p(ball(.085 + r() * .035, 1), wool, { at: [Math.cos(a) * s * .33, .5 + u * .22, Math.sin(a) * s * .235], tint: (_x, y, _z, c) => c.multiplyScalar(.72 + .36 * Math.min(1, Math.max(0, (y - .25) / .4))) })); }
  parts.push(p(new THREE.CapsuleGeometry(.085, .13, 5, 14), dark, { at: [.45, .58, 0], rot: [0, 0, -1.05] }));
  for (const s of [-1, 1]) {
    parts.push(p(ball(.06, 1), dark, { at: [.35, .65, s * .13], scale: [.55, .45, 1.35], rot: [s * .35, 0, 0] }));
    parts.push(p(ball(.036, 2), '#ffffff', { at: [.46, .655, s * .066] }), p(ball(.018, 1), '#0a0808', { at: [.487, .665, s * (.076 - .02)] })); // looking slightly past each other: no plan
    parts.push(p(ball(.075, 1), wool, { at: [.36, .72, s * .04] }));
  }
  for (const [x, z, ph] of [[.2, .12, 1], [.2, -.12, 2.6], [-.22, .12, 4.1], [-.22, -.12, 5.7]]) { parts.push(p(new THREE.CylinderGeometry(.036, .03, .3, 8), dark, { at: [x, .16, z], leg: ph })); }
  parts.push(p(ball(.075, 1), wool, { at: [-.42, .55, 0] }));
  return join(parts);
}
function moonboots(): G {
  const one = (z: number, yaw: number): G[] => {
    const a: G[] = [p(slab(footSole(.42, .23), .08, .02), '#ffffff'), p(slab(footSole(.4, .21), .03, .02), '#ff8a1f', { at: [0, .03, 0], scale: [1.06, 1, 1.1] }),
      p(new THREE.SphereGeometry(.12, 20, 14), '#ffe14d', { at: [.07, .15, 0], scale: [1.15, .75, .9] })];
    [.17, .255, .34].forEach((y, i) => a.push(p(new THREE.TorusGeometry(.085 + i * .008, .052, 10, 22), i % 2 ? '#ffe14d' : '#f7cf1f', { at: [-.055, y, 0], rot: [Math.PI / 2, 0, 0] })));
    a.push(p(new THREE.CylinderGeometry(.09, .09, .02, 18), '#3a3350', { at: [-.055, .385, 0] }));
    for (const s of [-1, 1]) a.push(p(new THREE.TorusGeometry(.03, .012, 6, 14), '#ff4d8d', { at: [-.05, .255, s * .145] }));
    a.forEach(g => { g.rotateY(yaw); g.translate(0, 0, z); }); return a;
  };
  return join([...one(-.14, .12), ...one(.14, -.12)]);
}
let models: G[] | null = null;
/** Index = POWERUPS order. Shared for the life of the page. */
export const powerModels = (): G[] => (models ??= [cup(), gumboot(), wire(), jandal(), pavlova(), teacup(), sheep(), moonboots()]);

/** One material for all of them; legs swing in the vertex shader, driven by uRun, so a flock is a single draw. */
export function modelMaterial(): THREE.MeshStandardMaterial & { userData: { uRun: { value: number }; uGlow: { value: number } } } {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .02 }) as THREE.MeshStandardMaterial & { userData: { uRun: { value: number }; uGlow: { value: number } } };
  m.userData.uRun = { value: 0 }; m.userData.uGlow = { value: .12 };
  m.onBeforeCompile = s => {
    s.uniforms.uRun = m.userData.uRun; s.uniforms.uGlow = m.userData.uGlow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLeg; uniform float uRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aLeg > 0.) transformed.x += sin(uRun * 22. + aLeg) * (.32 - position.y) * .9;');
    // A touch of self-light keeps pickups readable in the dark corners of every court.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;');
  };
  return m;
}
