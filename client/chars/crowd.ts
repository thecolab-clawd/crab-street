// Instanced spectators, posed and animated in the vertex shader. One draw call however many turn up.
// They sit, sway, clap, get to their feet and jump, each at a slightly different provocation.
import * as THREE from 'three';
import { getPart, hasPart } from './pack.ts';
export interface CrowdSpot { x: number; y: number; z: number; yaw: number; seated?: boolean; }
export interface CrowdOpts { seed?: number; shadows?: boolean; colors?: string[]; }
export interface Crowd { mesh: THREE.Object3D; update(dt: number, time: number, excitement: number): void; dispose(): void; }

// Roles: 0 skin, 1 top, 2 legs, 3 hair, 4 shoes, 5 eyes, 6 hat.
/** Seated bodies fold at the hip and knee; everything above the hip just comes down with it. */
const DROP = 0.43;
/** A seated spot gives the height of the seat itself; the feet belong this far below it. */
const SEAT = 0.41;
/** The spectator the bake cut from the players' own body (tools/bake/part_crowd.ts): standing, sitting, and what each corner belongs to. */
function person(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), f = (a: ArrayLike<number>, n: number) => new THREE.Float32BufferAttribute(a as number[], n), p = hasPart('crowd') ? getPart('crowd') : null, n = p?.n ?? 0, info = new Float32Array(n * 4);
  // info = (role, hair style or -1, arm side, occlusion)
  if (p) for (let i = 0; i < n; i++) info.set([p.mat[i], Math.round((p.paint[i * 4] / 255) * 5) - 1, p.paint[i * 4 + 1] > 127 ? Math.sign(p.pos[i * 3]) : 0, p.ao[i] / 255], i * 4);
  g.setAttribute('position', f(p?.pos ?? [], 3)); g.setAttribute('normal', f(p?.nor ?? [], 3)); g.setAttribute('aSit', f(p?.rest ?? [], 3)); g.setAttribute('aInfo', f(info, 4)); g.setIndex(p ? [...p.lods[0]] : []); return g;
}
const VERT = /* glsl */`
uniform float uTime, uExcite; attribute vec3 aSit; attribute vec4 aInfo; attribute vec4 iA; attribute vec3 iSkin, iTop, iLeg, iHair; varying vec3 vCol, vBand; varying float vRough;
void turnX(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); }
void turnY(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); }
void turnZ(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
void pose(inout vec3 p, inout vec3 n) {
  float ph = iA.x * 6.283, keen = clamp(uExcite * 1.5 - iA.w * .5, 0., 1.), up = smoothstep(.45, .72, keen), sit = iA.z * (1. - up), beat = uTime * (6.2 + iA.w) + ph;
  if (aInfo.y > -.5 && abs(aInfo.y - iA.y) > .5) { p = vec3(0., 1.68, -.01); }
  bool upper = aInfo.x != 2. && aInfo.x != 4.; vec3 seated = aSit;
  if (aInfo.z != 0.) { // arms: at the side, on the knees, clapping, or in the air
    float sd = aInfo.z, bend = smoothstep(1.21, 1.12, p.y), clap = smoothstep(.12, .3, keen) * (1. - up) * step(.25, fract(iA.x * 7.)), wave = up * (iA.w > .72 && sd < 0. ? .45 : 1.), hit = abs(sin(beat));
    vec3 e = vec3(.21 * sd, 1.163, .018); float fore = .22 + .75 * sit + clap * 1.35 + wave * (.35 + .3 * sin(beat + sd)), lift = .06 * sin(uTime * 1.3 + ph) + .38 * sit + clap * .5 + wave * (2.45 + .22 * sin(beat));
    p -= e; vec3 pf = p, nf = n; turnX(pf, -fore); turnX(nf, -fore); float inw = -sd * (.95 * clap * (.7 + .3 * hit) + .3 * sit); turnY(pf, inw); turnY(nf, inw); p = mix(p, pf, bend) + e; n = mix(n, nf, bend);
    vec3 sh = vec3(.193 * sd, 1.442, .018); p -= sh; float splay = sd * (.07 - .36 * wave); turnX(p, -lift); turnX(n, -lift); turnZ(p, splay); turnZ(n, splay); p += sh;
  }
  if (aInfo.x == 0. && aInfo.z == 0. || aInfo.x == 3. || aInfo.x > 4.5) { // heads follow the play, more or less together
    float k = smoothstep(1.46, 1.56, p.y), a = k * (.42 * sin(uTime * .37) + .25 * sin(uTime * .83 + ph)); turnY(p, a); turnY(n, a); }
  if (upper) { float lean = (.05 + .16 * sit * keen) + .03 * sin(uTime * .9 + ph); vec3 o = vec3(0., .9, 0.); p -= o; turnX(p, lean); turnX(n, lean); float sway = .035 * sin(uTime * 1.1 + ph) + .09 * up * sin(beat * .5); turnZ(p, sway); turnZ(n, sway); p += o; p.y -= sit * ${DROP.toFixed(2)}; }
  else { p = mix(p, aSit, sit); if (sit > .5 && aInfo.x == 2. && aSit.y > .3) n = n.xzy; }
  p.z += .34 * iA.z * up; p.y += up * .24 * pow(abs(sin(beat * .5)), 1.5) * (.35 + .65 * keen);
}
`;
const COLOUR = /* glsl */`
vec3 cTop = iTop; float hs = fract(iA.x * 13.7); vBand = vec3(position.y * (hs > .86 ? 9. : 4.5) + .1, 0., aInfo.w);
vCol = aInfo.x < .5 ? iSkin : aInfo.x < 1.5 ? cTop : aInfo.x < 2.5 ? iLeg : aInfo.x < 3.5 ? iHair : aInfo.x < 4.5 ? mix(vec3(.05), vec3(.8), step(.5, fract(iA.x * 5.3))) : aInfo.x < 5.5 ? vec3(.012) : mix(iTop.zxy, vec3(dot(iTop, vec3(.33))), .6) * .8 + .03;
if (aInfo.x == 0. && aInfo.z != 0. && fract(iA.x * 3.1) > .45 && position.y > .9) vCol = cTop; // long sleeves on some
if (hs > .72 && (aInfo.x == 1.)) vBand.y = 1.; // hoops, drawn in the fragment
vCol *= aInfo.w; vRough = aInfo.x < .5 ? .55 : aInfo.x > 4.5 && aInfo.x < 5.5 ? .12 : .85;
`;
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SKINS = ['#f0c4a4', '#e2a77f', '#c98a5e', '#a8683f', '#7c4a2c', '#53301d', '#dba27c', '#f5d2bb'], HAIRS = ['#17120f', '#2a1b13', '#4d2f1c', '#8a5a2b', '#c9a15a', '#9b9890', '#a8401f', '#17120f'], LEGS = ['#1f2a44', '#23252a', '#4a4d52', '#6d5b43', '#2b3a2f', '#7a7f86'];

export function createCrowd(spots: CrowdSpot[], opts: CrowdOpts = {}): Crowd {
  const g = person(), n = spots.length, r = rng(opts.seed ?? 1), pal = opts.colors ?? ['#e2472e', '#f4c22b', '#2c6fd1', '#1f5b45', '#f3efe4', '#6a3fa8', '#19a7a0', '#33373f', '#b8bcc0', '#8b2338'], c = new THREE.Color(), pick = (a: string[]) => a[Math.floor(r() * a.length)];
  const inst = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k), iA = inst(4), cols = [inst(3), inst(3), inst(3), inst(3)], uTime = { value: 0 }, uExcite = { value: 0 };
  const patch = (lit: boolean) => (s: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }) => {
    Object.assign(s.uniforms, { uTime, uExcite }); s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position, posedN = normal; pose(transformed, posedN);\n${COLOUR}`);
    if (lit) { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, posedP = position; pose(posedP, objectNormal);'); s.fragmentShader = 'varying vec3 vCol, vBand; varying float vRough;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vCol, vec3(.86, .84, .78) * vBand.z, step(.5, vBand.y) * step(.5, fract(vBand.x)));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;'); }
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
