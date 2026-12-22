// The parts every court shares, at the exact PITCH sizes: kerb wall, posts and rails, cage mesh, goals, nets.
// Everything that can be hit carries an outward direction so impacts ring through it, and so it can go see-through
// where the camera stands outside it.
import * as THREE from 'three';
import { PITCH } from '../../shared/constants.ts';
import { FOG_GLSL, HIT_GLSL, LAYER_NOENV, LAYER_NOMIRROR, OUT_GLSL, U, canvas, texOf } from '../render/util.ts';
import { Batch, bake, type BakeLight, type Surf, type UberSet } from '../render/uber.ts';
import type { Preset } from '../render/quality.ts';

const { halfL: HL, halfW: HW, wallH: WH, cageH: CH, cornerR: CR, goalHalfW: GW, goalH: GH, goalD: GD, postR: PR } = PITCH;
interface Pt { x: number; z: number; nx: number; nz: number; s: number; side: number }
/** The boundary as a clockwise walk from the far-left corner. side: 0 far, 1 right, 2 near, 3 left, 4-7 the corners after them. */
export function outline(step = 1.25, arc = 9): Pt[] {
  const o: Pt[] = []; let s = 0; const add = (x: number, z: number, nx: number, nz: number, side: number) => { const p = o[o.length - 1]; if (p) s += Math.hypot(x - p.x, z - p.z); o.push({ x, z, nx, nz, s, side }); };
  const line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, side: number, cuts: number[] = []) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / step), t = [...Array.from({ length: n + 1 }, (_, i) => i / n), ...cuts.map(c => c / L)].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1e-4); for (const k of t) add(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, nx, nz, side); };
  const corner = (cx: number, cz: number, a0: number, side: number) => { for (let i = 1; i < arc; i++) { const a = a0 + i / arc * Math.PI / 2; add(cx + Math.cos(a) * CR, cz + Math.sin(a) * CR, Math.cos(a), Math.sin(a), side); } };
  const ex = HL - CR, ez = HW - CR;
  const row = PERIMETER / ROWS; line(-ex, -HW, ex, -HW, 0, -1, 0, [row]); corner(ex, -ez, -Math.PI / 2, 4); line(HL, -ez, HL, ez, 1, 0, 1, [ez - GW, ez + GW]); corner(ex, ez, 0, 5);
  line(ex, HW, -ex, HW, 0, 1, 2, [row]); corner(-ex, ez, Math.PI / 2, 6); line(-HL, ez, -HL, -ez, -1, 0, 3, [ez - GW, ez + GW]); corner(-ex, -ez, Math.PI, 7);
  add(-ex, -HW, 0, -1, 0); return o;
}
export const PERIMETER = 2 * (2 * (HL - CR) + 2 * (HW - CR)) + 2 * Math.PI * CR;
/** Wall art is painted on one long strip, folded into rows of the court atlas. */
export const ROWS = 4;
export interface ShellOpts {
  cap: Surf; back: Surf; post: Surf; rail: Surf; goal: Surf; foot?: Surf; lights: BakeLight[];
  mesh: { kind: 'chain' | 'net'; color: string; alpha: number; cell: number; lit: string }; net: { color: string; cell: number };
  /** Where the wall strip lives in the atlas: v of the top row's top edge, height of one row. */ mural: { v1: number; rowH: number };
}
export function createShell(o: ShellOpts, mats: UberSet, p: Preset) {
  const b = new Batch(), fix = new Batch(), O = outline(), root = new THREE.Group(), T = .2, row = PERIMETER / ROWS; b.cast = true; fix.detail = true;
  const mouth = (a: Pt, c: Pt) => (a.side === 1 || a.side === 3) && Math.abs((a.z + c.z) / 2) < GW;
  const out = (a: Pt, c: Pt, w = 1) => { const nx = a.nx + c.nx, nz = a.nz + c.nz, l = Math.hypot(nx, nz), x = nx / l, z = nz / l; b.out = [x, z, ((a.x + c.x) / 2) * x + ((a.z + c.z) / 2) * z + T, w]; };
  const strip = (S: Surf, q: [number, number, number][], n: [number, number, number][], uv: number[]) => b.raw(S, q.flat(), n.flat(), uv, [0, 1, 2, 0, 2, 3], b.m);
  for (let i = 0; i < O.length - 1; i++) {
    const a = O[i], c = O[i + 1]; out(a, c, .04); if (mouth(a, c)) continue;
    const A: [number, number, number] = [-a.nx, 0, -a.nz], C: [number, number, number] = [-c.nx, 0, -c.nz], ax = a.x + a.nx * T, az = a.z + a.nz * T, cx = c.x + c.nx * T, cz = c.z + c.nz * T;
    let s0 = a.s, s1 = c.s; const r = Math.min(ROWS - 1, Math.floor((s0 + s1) / 2 / row)); s0 = (s0 / row - r); s1 = (s1 / row - r); const v1 = o.mural.v1 - r * o.mural.rowH, v0 = v1 - o.mural.rowH;
    strip({ ...o.back, l: 'atlas', c: '#ffffff', r: .72 }, [[a.x, 0, a.z], [c.x, 0, c.z], [c.x, WH - .06, c.z], [a.x, WH - .06, a.z]], [A, C, C, A], [s0, v0 + .002, s1, v0 + .002, s1, v1 - .002, s0, v1 - .002]);
    const k = o.back.s / 1.6; strip(o.back, [[cx, -.05, cz], [ax, -.05, az], [ax, WH, az], [cx, WH, cz]], [[c.nx, 0, c.nz], [a.nx, 0, a.nz], [a.nx, 0, a.nz], [c.nx, 0, c.nz]], [c.s * k, 0, a.s * k, 0, a.s * k, WH * k, c.s * k, WH * k]);
    // Cap: a rolled edge that overhangs both faces and catches the light.
    const cap = (o1: number, y1: number, o2: number, y2: number, n1: [number, number], n2: [number, number]) => strip(o.cap, [[a.x + a.nx * o1, y1, a.z + a.nz * o1], [c.x + c.nx * o1, y1, c.z + c.nz * o1], [c.x + c.nx * o2, y2, c.z + c.nz * o2], [a.x + a.nx * o2, y2, a.z + a.nz * o2]], [[a.nx * n1[0], n1[1], a.nz * n1[0]], [c.nx * n1[0], n1[1], c.nz * n1[0]], [c.nx * n2[0], n2[1], c.nz * n2[0]], [a.nx * n2[0], n2[1], a.nz * n2[0]]], [a.s, 0, c.s, 0, c.s, .1, a.s, .1]);
    cap(-.025, WH - .09, -.025, WH - .02, [-1, 0], [-.8, .6]); cap(-.025, WH - .02, .01, WH, [-.8, .6], [0, 1]); cap(.01, WH, T, WH, [0, 1], [0, 1]); cap(T, WH, T + .03, WH - .05, [0, 1], [1, 0]);
    cap(-.012, .07, 0, .09, [-1, .2], [-.6, .8]); cap(-.012, 0, -.012, .07, [-1, 0], [-1, .2]);
  }
  // Posts outside the mesh; rails follow the curve. Offsets keep them off the playing face.
  const po = .09; let last = -9;
  for (let i = 0; i < O.length - 1; i++) {
    const a = O[i], c = O[i + 1], hole = mouth(a, c), px = (q: Pt) => q.x + q.nx * po, pz = (q: Pt) => q.z + q.nz * po; out(a, c, 1); fix.out = b.out;
    for (const [y, r] of [[CH, .038], [WH + .05, .026], [3.35, .02]] as const) if (!(hole && y < GH)) b.bar(o.rail, r, [px(a), y, pz(a)], [px(c), y, pz(c)], p.detail ? 7 : 5);
    if (hole) b.bar(o.rail, .03, [px(a), GH + .1, pz(a)], [px(c), GH + .1, pz(c)], 6);
    if (a.s - last > 2.45 && !(Math.abs(a.z) < GW + .2 && a.side % 2)) { last = a.s; b.cyl(o.post, .046, .046, CH - WH + .5, px(a), WH - .5, pz(a), p.detail ? 9 : 6); if (p.detail) { b.ball(o.post, .062, px(a), CH + .03, pz(a), 8); b.box(o.post, .14, .02, .14, px(a), WH, pz(a), Math.atan2(a.nx, a.nz)); for (const y of [2.2, 3.35, 4.5]) b.cyl(o.rail, .056, .056, .05, px(a), y, pz(a), 8); } 
      // what holds the mesh on: a flat tension bar up the post and a wire tie every half metre, twisted off on the outside
      if (p.detail) { const tx = a.nz * .06, tz = -a.nx * .06; fix.bar(o.rail, .009, [a.x + a.nx * .055 + tx, WH + .05, a.z + a.nz * .055 + tz], [a.x + a.nx * .055 + tx, CH, a.z + a.nz * .055 + tz], 4); for (let y = WH + .32; y < CH; y += .56) { fix.torus(o.rail, .057, .005, px(a), y, pz(a), Math.PI / 2 + .16, 0, 4, 10); fix.bar(o.rail, .005, [px(a) + a.nx * .058, y, pz(a) + a.nz * .058], [px(a) + a.nx * .1 + tx, y - .03, pz(a) + a.nz * .1 + tz], 3); } } }
    if (p.detail && !hole) for (const [y, d] of [[WH + .13, .012], [CH - .12, .02]] as const) fix.bar(o.rail, .006, [a.x + a.nx * .05, y - d * (i % 2), a.z + a.nz * .05], [c.x + c.nx * .05, y - d * ((i + 1) % 2), c.z + c.nz * .05], 3);
  }
  // Goals: chunky round frame, back stanchions, ground bar. aOut.w gives the shake; no ghosting.
  for (const e of [-1, 1]) {
    b.out = [e * 1e-4, 0, 99, .1]; const x = e * (HL + PR), x2 = e * (HL + GD), r = PR, R = p.detail ? 14 : 8, bk = GH * .82;
    for (const z of [-GW - r, GW + r]) { b.cyl(o.goal, r, r, GH + r, x, 0, z, R); b.ball(o.goal, r, x, GH + r, z, R); b.bar(o.goal, r * .55, [x, GH + r, z], [x2, bk, z], 8); b.bar(o.goal, r * .55, [x2, 0, z], [x2, bk, z], 8); b.bar(o.goal, r * .5, [x, .03, z], [x2, .03, z], 8); b.cyl(o.cap, r * 1.9, r * 1.5, .05, x, 0, z, 12); }
    b.bar(o.goal, r, [x, GH + r, -GW - r], [x, GH + r, GW + r], R); b.bar(o.goal, r * .5, [x2, .03, -GW - r], [x2, .03, GW + r], 8); b.bar(o.goal, r * .5, [x2, bk, -GW - r], [x2, bk, GW + r], 8);
    // Side cheeks close the gap between wall and goal so it reads as built in, not cut out.
    for (const z of [-GW - .14, GW + .14]) { b.box(o.back, GD + .1, WH, .1, e * (HL + GD / 2 + .1), 0, z); }
    b.box(o.back, .12, .5, GW * 2 + .5, e * (HL + GD + .12), 0, 0);
  }
  b.out = [0, 0, 0, 0]; const shell = b.build(mats, o.lights, true); root.add(shell); if (p.detail) { root.add(fix.build(mats, o.lights, true)); } // too fine to ghost, shade or mirror

  // Cage mesh: one alpha-blended sheet. Mips average the wires down to a haze, so it never shimmers.
  const P: number[] = [], N: number[] = [], UVs: number[] = [], Ou: number[] = [], Ix: number[] = []; const rowsN = p.detail ? 9 : 4;
  for (let i = 0; i < O.length - 1; i++) {
    const a = O[i], c = O[i + 1], y0 = mouth(a, c) ? GH + .1 : WH; out(a, c); const k0 = P.length / 3, q = .06;
    for (let j = 0; j <= rowsN; j++) { const y = y0 + (CH - y0) * j / rowsN, w = Math.sin(Math.PI * j / rowsN) * .9 + .1; for (const t of [a, c]) { P.push(t.x + t.nx * q, y, t.z + t.nz * q); N.push(-t.nx, 0, -t.nz); UVs.push(t.s, y); Ou.push(b.out[0], b.out[1], b.out[2], w); } if (j < rowsN) { const k = k0 + j * 2; Ix.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
  }
  const cage = netMesh(P, N, UVs, Ou, Ix, { kind: o.mesh.kind, color: o.mesh.color, alpha: o.mesh.alpha, cell: o.mesh.cell, lit: o.mesh.lit, lights: o.lights, size: p.tex, goal: false }); cage.renderOrder = 3; cage.name = 'cage'; root.add(cage);

  // Goal nets: real sheets with enough vertices to bulge round the ball and swing after it.
  const G = { P: [] as number[], N: [] as number[], U: [] as number[], O: [] as number[], I: [] as number[] }, nz = p.detail ? 30 : 14, ny = p.detail ? 16 : 8;
  for (const e of [-1, 1]) {
    const sheet = (nu: number, nv: number, f: (u: number, v: number) => [number, number, number, number, number]) => { const k = G.P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, [x, y, z, s, t] = f(u, v), sag = Math.sin(Math.PI * u) * Math.sin(Math.PI * v), h = 1e-3, a = f(Math.min(1, u + h), v), b0 = f(Math.max(0, u - h), v), c = f(u, Math.min(1, v + h)), d = f(u, Math.max(0, v - h)); const n = new THREE.Vector3(a[0] - b0[0], a[1] - b0[1], a[2] - b0[2]).cross(new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).normalize(); const cx = e * (HL + GD * .4), dir = n.x * (x - cx) + n.y * (y - .8) + n.z * z < 0 ? -1 : 1; n.multiplyScalar(dir); G.P.push(x, y, z); G.N.push(n.x, n.y, n.z); G.U.push(s, t); G.O.push(0, 0, 0, sag); if (i < nu && j < nv) { const q = k + j * (nu + 1) + i; G.I.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); } } };
    const bk = GH * .82, X = e * (HL + PR), B = e * (HL + GD - .03);
    sheet(nz, ny, (u, v) => [B, .02 + bk * v, -GW + 2 * GW * u, 2 * GW * u, bk * v]);
    sheet(nz, 8, (u, v) => { const y = bk + (GH - bk) * (1 - v); return [X + (B - X) * v, y - Math.sin(Math.PI * v) * Math.sin(Math.PI * u) * .1, -GW + 2 * GW * u, 2 * GW * u, bk + 1.15 * (1 - v)]; });
    for (const z of [-GW, GW]) sheet(8, ny, (u, v) => { const x = X + (B - X) * u; return [x, .02 + (GH + (bk - GH) * u) * v, z, x, (GH + (bk - GH) * u) * v]; });
  }
  const nets = netMesh(G.P, G.N, G.U, G.O, G.I, { kind: 'net', color: o.net.color, alpha: .95, cell: o.net.cell, lit: o.mesh.lit, lights: o.lights, size: p.tex, goal: true }); nets.renderOrder = 4; root.add(nets);
  return { root, dispose() { root.traverse(m => (m as THREE.Mesh).geometry?.dispose()); for (const m of [cage, nets]) { (m.material as THREE.ShaderMaterial).uniforms.uT.value.dispose(); (m.material as THREE.Material).dispose(); } } };
}

interface NetO { kind: 'chain' | 'net'; color: string; alpha: number; cell: number; lit: string; lights: BakeLight[]; size: number; goal: boolean }
const REP = 4; // cells per texture repeat
/** R: shading, G: wire coverage. */
function wireTex(kind: 'chain' | 'net', size: number) {
  const S = Math.max(256, size), c = canvas(S, S, x => {
    x.fillStyle = '#800000'; x.fillRect(0, 0, S, S); const s = S / REP; x.lineCap = 'round';
    const line = (pts: [number, number][], w: number) => { for (const [lw, col] of [[w, '#50ff00'], [w * .55, '#b0ff00'], [w * .2, '#ffff00']] as const) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.stroke(); } };
    if (kind === 'chain') for (let i = -1; i <= REP; i++) { const pts: [number, number][] = []; for (let k = -2; k <= REP * 2 + 2; k++) { const right = (k + i) & 1, x = (i + (right ? 1.045 : -.045)) * s, y = k * s / 2; pts.push([x, y - s * .035], [x, y + s * .035]); } line(pts, S * .0165); }
    else { for (let i = -REP; i <= REP * 2; i++) { line([[i * s, 0], [i * s + S, S]], S * .017); line([[i * s, 0], [i * s - S, S]], S * .017); } x.fillStyle = '#d0ff00'; for (let j = 0; j <= REP * 2; j++) for (let i = 0; i <= REP * 2; i++) if ((i + j) % 2 === 0) { x.beginPath(); x.arc(i * s / 2, j * s / 2, S * .017, 0, 7); x.fill(); } }
  });
  const t = texOf(c, false); t.anisotropy = 8; return t;
}
function netMesh(P: number[], N: number[], T: number[], O: number[], I: number[], o: NetO) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(O, 4)); g.setIndex(I);
  const n = P.length / 3, G1 = new Float32Array(n * 3), G2 = new Float32Array(n * 3); bake(P, N, n, o.lights, G1); bake(P, N.map(v => -v), n, o.lights, G2); g.setAttribute('aGlow', new THREE.BufferAttribute(G1.map((v, i) => Math.max(v, G2[i])), 3));
  const rep = 1 / (o.cell * REP);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: wireTex(o.kind, o.size) }, uC: { value: new THREE.Color(o.color) }, uLit: { value: new THREE.Color(o.lit) }, uA: { value: o.alpha }, uAvg: { value: o.kind === 'chain' ? .2 : .17 }, uHit: U.uHit, uHitV: U.uHitV, uTime: U.uTime, uBall: U.uBall, uFog: U.uFog, uNoise: U.uNoise },
    vertexShader: `attribute vec4 aOut; attribute vec3 aGlow; varying vec2 q; varying vec3 l; varying float gh,D,gz; varying vec2 vR; uniform sampler2D uNoise; uniform vec4 uBall; ${HIT_GLSL} void main(){ vec3 p=position; q=uv*${rep.toFixed(4)}; ${o.goal ? `float k=hitWave(p)*.42; p+=normal*k*aOut.w; vec3 e=uBall.xyz-p; float d=length(e); p.y-=.03*aOut.w; p+=normal*aOut.w*.0; if(d<.75){ float push=max(0.,.2-dot(p-uBall.xyz,normal))*smoothstep(.75,.1,d); p+=normal*min(push,.42); } gh=0.;` : `p.xz+=aOut.xy*hitWave(p)*.32*aOut.w; gh=smoothstep(-.05,.45,dot(cameraPosition.xz,aOut.xy)-aOut.z);`} l=aGlow; gz=min(2.4,1./max(.1,abs(dot(normalize(cameraPosition-p),normal)))); vR=vec2(textureLod(uNoise,uv*vec2(.031,.09)+.13,0.).r*smoothstep(2.6,0.,uv.y-1.1)+textureLod(uNoise,uv*vec2(.013,.05),0.).g*.35,1.); vec4 v=viewMatrix*vec4(p,1.); D=-v.z; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform sampler2D uT; uniform vec3 uC,uLit; uniform float uA,uAvg; varying vec2 q; varying vec3 l; varying float gh,D,gz; varying vec2 vR; ${FOG_GLSL} void main(){ vec4 t=texture2D(uT,q); float w=max(fwidth(q.x),fwidth(q.y))*4.; float far=smoothstep(.07,.17,w); float a=mix(t.g,uAvg*mix(1.,gz,.6),far)*uA*vR.y*smoothstep(.35,1.7,D)*mix(1.,.05*smoothstep(3.,7.,D),gh); if(a<.004) discard; vec3 c=mix(uC,vec3(.34,.15,.07),${o.kind === 'chain' ? 'smoothstep(.52,.8,vR.x)*.75' : '0.'})*(uLit+l)*mix(mix(.45,1.5,smoothstep(.3,1.,t.r)),.9,far); gl_FragColor=vec4(csFog(c,D),a); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.layers.set(o.goal ? 0 : LAYER_NOMIRROR); if (!o.goal) M.layers.enable(LAYER_NOENV); return M;
}
