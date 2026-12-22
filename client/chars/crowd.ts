// Instanced spectators, posed and animated in the vertex shader. One draw call however many turn up.
// They sit, sway, clap, get to their feet and jump, each at a slightly different provocation.
import * as THREE from 'three';
export interface CrowdSpot { x: number; y: number; z: number; yaw: number; seated?: boolean; }
export interface CrowdOpts { seed?: number; shadows?: boolean; colors?: string[]; }
export interface Crowd { mesh: THREE.Object3D; update(dt: number, time: number, excitement: number): void; dispose(): void; }

type V = [number, number, number];
const SKIN = 0, TOP = 1, LEG = 2, HAIR = 3, SHOE = 4, EYE = 5, HAT = 6;
/** Seated bodies fold at the hip and knee; everything above the hip just comes down with it. */
const DROP = 0.43;
/** A seated spot gives the height of the seat itself; the feet belong this far below it. */
const SEAT = 0.41;
interface Bag { pos: number[]; sit: number[]; nor: number[]; info: number[]; idx: number[] }
interface Ring { p: V; q?: V; rx: number; rz: number }

/** Skin a stack of elliptical rings. info = (role, hair style or -1, arm side, occlusion). */
function loft(b: Bag, rings: Ring[], seg: number, role: number, style = -1, arm = 0, ao: (v: V) => number = () => 1) {
  const at = b.pos.length / 3, n = rings.length;
  rings.forEach((r, i) => {
    const a = rings[Math.max(0, i - 1)], c = rings[Math.min(n - 1, i + 1)], dy = Math.hypot(c.p[1] - a.p[1], c.p[2] - a.p[2]) || 1, slope = ((a.rx + a.rz) - (c.rx + c.rz)) / 2 / dy * Math.sign(c.p[1] - a.p[1] || 1);
    for (let k = 0; k < seg; k++) {
      const t = (k / seg) * Math.PI * 2, x = Math.sin(t), z = Math.cos(t), v: V = [r.p[0] + x * r.rx, r.p[1], r.p[2] + z * r.rz], q = r.q ?? [r.p[0], r.p[1] - DROP, r.p[2]], flat = r.q && Math.abs(q[2]) > 0.1 && q[1] > 0.3, l = Math.hypot(1, slope);
      b.pos.push(...v); b.sit.push(q[0] + x * r.rx, q[1] + (flat ? z * r.rz : 0), q[2] + (flat ? 0 : z * r.rz)); b.nor.push(x / l, slope / l, z / l); b.info.push(role, style, arm, ao(v));
    }
  });
  const up = rings[n - 1].p[1] > rings[0].p[1];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const p = at + i * seg + k, q = at + i * seg + (k + 1) % seg, r = p + seg, s = q + seg; if (up) b.idx.push(p, q, s, p, s, r); else b.idx.push(p, s, q, p, r, s); }
}
/** Ellipsoid, or the part of one between two latitudes (0 = crown, 1 = underside). */
function ball(b: Bag, c: V, r: V, seg: number, rows: number, role: number, style = -1, arm = 0, from = 0, to = 1, q?: V, ao = 1) {
  const rings: Ring[] = []; for (let i = 0; i <= rows; i++) { const t = Math.PI * (to + (from - to) * (i / rows)), s = Math.max(0.02, Math.sin(t)), y = Math.cos(t) * r[1]; rings.push({ p: [c[0], c[1] + y, c[2]], q: q && [q[0], q[1] + y, q[2]], rx: r[0] * s, rz: r[2] * s }); }
  loft(b, rings, seg, role, style, arm, v => ao * (0.8 + 0.2 * Math.min(1, Math.max(0, (v[1] - c[1]) / r[1] + 1))));
}
function person(): THREE.BufferGeometry {
  const b: Bag = { pos: [], sit: [], nor: [], info: [], idx: [] };
  for (const s of [1, -1]) {
    loft(b, [{ p: [0.095 * s, 0.07, -0.01], q: [0.115 * s, 0.07, 0.4], rx: 0.052, rz: 0.055 }, { p: [0.1 * s, 0.48, 0.015], q: [0.12 * s, 0.47, 0.42], rx: 0.064, rz: 0.066 }, { p: [0.09 * s, 0.9, 0], q: [0.095 * s, 0.49, 0.02], rx: 0.074, rz: 0.092 }], 6, LEG, -1, 0, v => 0.6 + 0.4 * Math.min(1, Math.abs(v[0]) / 0.12));
    ball(b, [0.1 * s, 0.045, 0.045], [0.055, 0.052, 0.125], 6, 3, SHOE, -1, 0, 0, 1, [0.118 * s, 0.045, 0.455]);
    // Arms hang straight here; the shader bends them.
    loft(b, [{ p: [0.235 * s, 1.1, 0], rx: 0.044, rz: 0.046 }, { p: [0.222 * s, 1.27, 0], rx: 0.054, rz: 0.058 }, { p: [0.18 * s, 1.43, 0], rx: 0.05, rz: 0.062 }], 6, TOP, -1, s, v => 0.72 + 0.28 * Math.min(1, Math.max(0, (Math.abs(v[0]) - 0.17) / 0.08)));
    loft(b, [{ p: [0.247 * s, 0.86, 0.01], rx: 0.029, rz: 0.03 }, { p: [0.236 * s, 1.12, 0], rx: 0.036, rz: 0.038 }], 5, SKIN, -1, s); ball(b, [0.249 * s, 0.82, 0.015], [0.032, 0.062, 0.046], 5, 3, SKIN, -1, s);
    ball(b, [0.038 * s, 1.655, 0.1], [0.014, 0.019, 0.01], 4, 2, EYE);
  }
  loft(b, [{ p: [0, 0.83, 0], rx: 0.18, rz: 0.13 }, { p: [0, 1.0, 0], rx: 0.166, rz: 0.12 }, { p: [0, 1.22, 0.008], rx: 0.182, rz: 0.13 }, { p: [0, 1.38, -0.005], rx: 0.182, rz: 0.108 }, { p: [0, 1.455, -0.012], rx: 0.085, rz: 0.07 }], 9, TOP, -1, 0, v => 0.72 + 0.28 * Math.min(1, Math.max(0, (v[1] - 0.8) / 0.3)));
  loft(b, [{ p: [0, 1.4, -0.01], rx: 0.055, rz: 0.055 }, { p: [0, 1.56, 0.005], rx: 0.05, rz: 0.052 }], 6, SKIN, -1, 0, () => 0.62);
  loft(b, [{ p: [0, 1.515, 0.03], rx: 0.03, rz: 0.036 }, { p: [0, 1.54, 0.025], rx: 0.064, rz: 0.072 }, { p: [0, 1.6, 0.012], rx: 0.088, rz: 0.098 }, { p: [0, 1.67, 0.004], rx: 0.097, rz: 0.104 }, { p: [0, 1.74, -0.004], rx: 0.085, rz: 0.093 }, { p: [0, 1.785, -0.008], rx: 0.03, rz: 0.035 }], 8, SKIN, -1, 0, v => 0.75 + 0.25 * Math.min(1, Math.max(0, (v[1] - 1.5) / 0.1)));
  ball(b, [0, 1.625, 0.112], [0.014, 0.026, 0.018], 4, 2, SKIN);
  // Five heads of hair or hats; each person keeps one and folds the rest away.
  ball(b, [0, 1.69, -0.022], [0.108, 0.112, 0.112], 8, 3, HAIR, 0, 0, 0, 0.56);
  ball(b, [0, 1.71, -0.03], [0.165, 0.158, 0.155], 8, 4, HAIR, 1, 0, 0, 0.72);
  loft(b, [{ p: [0, 1.4, -0.075], rx: 0.1, rz: 0.045 }, { p: [0, 1.6, -0.045], rx: 0.122, rz: 0.085 }, { p: [0, 1.74, -0.018], rx: 0.106, rz: 0.108 }, { p: [0, 1.81, -0.015], rx: 0.03, rz: 0.03 }], 8, HAIR, 2);
  ball(b, [0, 1.7, -0.012], [0.112, 0.118, 0.116], 8, 3, HAT, 3, 0, 0, 0.5); ball(b, [0, 1.705, 0.125], [0.075, 0.012, 0.075], 6, 2, HAT, 3);
  ball(b, [0, 1.695, -0.012], [0.114, 0.145, 0.118], 8, 3, HAT, 4, 0, 0, 0.54); ball(b, [0, 1.85, -0.012], [0.032, 0.032, 0.032], 5, 2, HAT, 4);
  const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(b.pos, 3)); g.setAttribute('normal', f(b.nor, 3)); g.setAttribute('aSit', f(b.sit, 3)); g.setAttribute('aInfo', f(b.info, 4)); g.setIndex(b.idx); return g;
}
const VERT = /* glsl */`
uniform float uTime, uExcite; attribute vec3 aSit; attribute vec4 aInfo; attribute vec4 iA; attribute vec3 iSkin, iTop, iLeg, iHair; varying vec3 vCol; varying float vRough;
void turnX(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); }
void turnY(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); }
void turnZ(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
void pose(inout vec3 p, inout vec3 n) {
  float ph = iA.x * 6.283, keen = clamp(uExcite * 1.5 - iA.w * .5, 0., 1.), up = smoothstep(.45, .72, keen), sit = iA.z * (1. - up), beat = uTime * (6.2 + iA.w) + ph;
  if (aInfo.y > -.5 && abs(aInfo.y - iA.y) > .5) { p = vec3(0., 1.68, -.01); }
  bool upper = aInfo.x != 2. && aInfo.x != 4.; vec3 seated = aSit;
  if (aInfo.z != 0.) { // arms: at the side, on the knees, clapping, or in the air
    float sd = aInfo.z, bend = smoothstep(1.16, 1.06, p.y), clap = smoothstep(.12, .3, keen) * (1. - up) * step(.25, fract(iA.x * 7.)), wave = up * (iA.w > .72 && sd < 0. ? .45 : 1.), hit = abs(sin(beat));
    vec3 e = vec3(.228 * sd, 1.11, 0.); float fore = .22 + .75 * sit + clap * 1.35 + wave * (.35 + .3 * sin(beat + sd)), lift = .06 * sin(uTime * 1.3 + ph) + .38 * sit + clap * .5 + wave * (2.45 + .22 * sin(beat));
    p -= e; vec3 pf = p, nf = n; turnX(pf, -fore); turnX(nf, -fore); float inw = -sd * (.95 * clap * (.7 + .3 * hit) + .3 * sit); turnY(pf, inw); turnY(nf, inw); p = mix(p, pf, bend) + e; n = mix(n, nf, bend);
    vec3 sh = vec3(.185 * sd, 1.4, 0.); p -= sh; float splay = sd * (.07 - .36 * wave); turnX(p, -lift); turnX(n, -lift); turnZ(p, splay); turnZ(n, splay); p += sh;
  }
  if (aInfo.x == 0. && aInfo.z == 0. || aInfo.x == 3. || aInfo.x > 4.5) { // heads follow the play, more or less together
    float k = smoothstep(1.46, 1.56, p.y), a = k * (.42 * sin(uTime * .37) + .25 * sin(uTime * .83 + ph)); turnY(p, a); turnY(n, a); }
  if (upper) { float lean = (.05 + .16 * sit * keen) + .03 * sin(uTime * .9 + ph); vec3 o = vec3(0., .9, 0.); p -= o; turnX(p, lean); turnX(n, lean); float sway = .035 * sin(uTime * 1.1 + ph) + .09 * up * sin(beat * .5); turnZ(p, sway); turnZ(n, sway); p += o; p.y -= sit * ${DROP.toFixed(2)}; }
  else { p = mix(p, aSit, sit); if (sit > .5 && aInfo.x == 2. && aSit.y > .3) n = n.xzy; }
  p.z += .34 * iA.z * up; p.y += up * .24 * pow(abs(sin(beat * .5)), 1.5) * (.35 + .65 * keen);
}
`;
const COLOUR = /* glsl */`
vec3 cTop = iTop; float hs = fract(iA.x * 13.7); if (hs > .72) cTop = mix(cTop, vec3(.86, .84, .78), step(.5, fract(position.y * (hs > .86 ? 9. : 4.5) + .1)));
vCol = aInfo.x < .5 ? iSkin : aInfo.x < 1.5 ? cTop : aInfo.x < 2.5 ? iLeg : aInfo.x < 3.5 ? iHair : aInfo.x < 4.5 ? mix(vec3(.05), vec3(.8), step(.5, fract(iA.x * 5.3))) : aInfo.x < 5.5 ? vec3(.012) : mix(iTop.zxy, vec3(dot(iTop, vec3(.33))), .6) * .8 + .03;
if (aInfo.x == 0. && aInfo.z != 0. && fract(iA.x * 3.1) > .45 && position.y > .9) vCol = cTop; // long sleeves on some
vCol *= aInfo.w; vRough = aInfo.x < .5 ? .55 : aInfo.x > 4.5 && aInfo.x < 5.5 ? .12 : .85;
`;
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SKINS = ['#f0c4a4', '#e2a77f', '#c98a5e', '#a8683f', '#7c4a2c', '#53301d', '#dba27c', '#f5d2bb'], HAIRS = ['#17120f', '#2a1b13', '#4d2f1c', '#8a5a2b', '#c9a15a', '#9b9890', '#a8401f', '#17120f'], LEGS = ['#1f2a44', '#23252a', '#4a4d52', '#6d5b43', '#2b3a2f', '#7a7f86'];

export function createCrowd(spots: CrowdSpot[], opts: CrowdOpts = {}): Crowd {
  const g = person(), n = spots.length, r = rng(opts.seed ?? 1), pal = opts.colors ?? ['#e2472e', '#f4c22b', '#2c6fd1', '#1f5b45', '#f3efe4', '#6a3fa8', '#19a7a0', '#33373f', '#b8bcc0', '#8b2338'], c = new THREE.Color(), pick = (a: string[]) => a[Math.floor(r() * a.length)];
  const inst = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k), iA = inst(4), cols = [inst(3), inst(3), inst(3), inst(3)], uTime = { value: 0 }, uExcite = { value: 0 };
  const patch = (lit: boolean) => (s: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }) => {
    Object.assign(s.uniforms, { uTime, uExcite }); s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position, posedN = normal; pose(transformed, posedN);\n${COLOUR}`);
    if (lit) { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, posedP = position; pose(posedP, objectNormal);'); s.fragmentShader = 'varying vec3 vCol; varying float vRough;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vCol;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;'); }
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }); m.onBeforeCompile = patch(true); m.customProgramCacheKey = () => 'crab-crowd';
  const mesh = new THREE.InstancedMesh(g, m, n), o = new THREE.Object3D(); let depth: THREE.MeshDepthMaterial | null = null;
  spots.forEach((s, i) => {
    const k = 0.92 + r() * 0.16, wide = 0.94 + r() * 0.2; o.position.set(s.x, s.y - (s.seated ? SEAT * k : 0), s.z); o.rotation.y = s.yaw + (r() - 0.5) * 0.24; o.scale.set(k * wide, k, k * wide); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); iA.setXYZW(i, r(), Math.floor(r() * 5), s.seated ? 1 : 0, r());
    [pick(SKINS), pick(pal), pick(LEGS), pick(HAIRS)].forEach((h, j) => { c.set(h); cols[j].setXYZ(i, c.r, c.g, c.b); });
  });
  g.setAttribute('iA', iA); ['iSkin', 'iTop', 'iLeg', 'iHair'].forEach((k, j) => g.setAttribute(k, cols[j]));
  mesh.computeBoundingSphere(); if (mesh.boundingSphere) mesh.boundingSphere.radius += 1; mesh.receiveShadow = true;
  if (opts.shadows) { depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = patch(false); mesh.customDepthMaterial = depth; mesh.castShadow = true; }
  // Quick to its feet, slow to sit down again.
  return { mesh, update(dt, time, e) { uTime.value = time; const d = Math.min(1, Math.max(0, e)) - uExcite.value; uExcite.value += d * (1 - Math.exp(-Math.min(dt, 0.1) * (d > 0 ? 5 : 1.1))); }, dispose() { g.dispose(); m.dispose(); depth?.dispose(); mesh.dispose(); } };
}
