// Karangahape Road looks down over the city from its ridge: roofs and side streets first, the towers a kilometre on, then the
// harbour, the shore opposite and one round volcano. All at true size, so the eye gets the distance for nothing.
import * as THREE from 'three';
import type { Stage } from '../render/stage.ts';
import { City, type Skin } from '../render/city.ts';
import { createSky, type SkyOpts } from '../render/sky.ts';
import { createSea } from '../render/sea.ts';
import { createLand } from '../render/land.ts';
import type { Halo } from '../render/air.ts';
import { FAR_GLSL } from '../render/far.ts';
import { LAYER_NOENV, LAYER_NOMIRROR, OUT_GLSL, U, lerp, rng, smooth } from '../render/util.ts';

const HARBOUR = -78;
/** Height of the ground: flat along the ridge, then downhill to the water. */
export const street = (x: number, z: number) => { const d = Math.max(0, -z - 32), side = Math.max(0, Math.abs(x) - 60), back = Math.max(0, z - 40); return -13.35 - 62 * (1 - Math.exp(-d / 620)) - 14 * (1 - Math.exp(-side / 300)) - 18 * (1 - Math.exp(-back / 300)); };
/** The side street that runs down through the gap in the far fronts: centre line x at a given z. */
export const lane = (z: number) => 9 + (-z - 27) * .19;

export function skyline(rain: boolean, stage: Stage, halos: Halo[]) {
  const p = stage.preset, low = p.detail === 0, root = new THREE.Group(), R = rng(88), C = new City(low);
  const sun = new THREE.Vector3(-.62, .012, -.78), o: SkyOpts = rain
    ? { zenith: '#0b121d', mid: '#1a2636', horizon: '#4a4650', away: '#232c3a', ground: '#0a0e15', sun, sunColor: '#ff9a70', sunI: 0, glow: '#c0604a', glowI: .1, stars: 0, aurora: 0, cloud: { cover: .86, cirrus: 0, lit: '#5a4c50', dark: '#141c28', base: 1, seed: 5.2 } }
    : { zenith: '#0a1c42', mid: '#3f638c', horizon: '#ffb060', away: '#5d6a88', ground: '#0a1020', sun, sunColor: '#ffb080', sunI: 0, glow: '#ff8a3c', glowI: .42, stars: 0, aurora: 0, cloud: { cover: .5, cirrus: .32, lit: '#f59a6a', dark: '#35425e', base: 2.2, seed: 2.2 } };
  const sky = createSky(o, stage.renderer, p.detail > 1 ? 4096 : p.detail ? 2048 : 1024); root.add(sky.mesh);
  let id = 1; const used: [number, number, number][] = [], fits = (x: number, z: number, r: number) => used.every(([a, b, q]) => Math.hypot(a - x, b - z) > (q + r) * .82), add = (x: number, z: number, w: number, d: number, h: number, ry: number, skin: Skin, c: string, lit: number, fancy = true) => { const y0 = Math.min(street(x - w / 2, z - d / 2), street(x + w / 2, z + d / 2)) - 1; used.push([x, z, Math.max(w, d) / 2]); C.add({ x, z, w, d, h: h + 1, y0, ry, c, skin, lit, seed: id++, fancy }); return y0 + h + 1; };
  const BRICK = ['#7a4436', '#8a5a44', '#6a4a42'], PAINT = ['#b9ae98', '#a7a69c', '#8f9a98', '#c2b08c'], CON = ['#7e838a', '#8f8d88', '#6c747e', '#a09a90'], GLASS = ['#2c3b4a', '#24323c', '#39434c', '#2a3a46'];
  // ---- roofs just behind the street fronts. Tops stay under the eye so the city opens above them. Against the sunset these are cut-outs, so the nearest rows need the lights on.
  for (let j = 0; j < 7; j++) for (let i = -9; i <= 9; i++) { const z = -47 - j * 19 + R.r(-2, 2), x = i * 17 + R.r(-2, 2) + (-z - 27) * .19, w = R.r(12, 16), d = R.r(12, 17); if (Math.abs(x - lane(z)) < w / 2 + 5.5) continue; const g = street(x, z), eye = -1.5 - j * 1.1, h = Math.max(6, Math.min(eye - g, R.r(7, 13) + j * 1.4) + (R.chance(.12) ? R.r(3, 9) : 0)), k = R(); add(x, z, w, d, h, -.19, k < .5 ? 'old' : k < .8 ? 'office' : 'flats', R.pick(k < .3 ? BRICK : k < .5 ? PAINT : CON), j < 3 ? R.r(.55, .95) : R.r(.25, .55)); }
  // ---- the slope down to the centre
  for (let i = 0; i < (low ? 120 : 330); i++) { const a = R.r(-1.25, 1.25), r = R.r(185, 860), x = Math.sin(a) * r, z = -Math.cos(a) * r, w = R.r(14, 30), d = R.r(14, 28), city = Math.exp(-((a - .22) ** 2) / .16) * smooth(200, 800, r); if (Math.abs(x - lane(z)) < w / 2 + 6 || !fits(x, z, Math.max(w, d) / 2)) continue; const h = R.r(8, 20) + city * R.r(5, 60), k = R(); add(x, z, w, d, h, -.19 + (R.chance(.2) ? .3 : 0), h > 30 ? (k < .4 ? 'flats' : k < .7 ? 'office' : 'glass') : k < .4 ? 'old' : k < .7 ? 'office' : 'flats', R.pick(k < .2 ? BRICK : k < .5 ? PAINT : CON), R.r(.18, .45), r < 420); }
  // ---- the centre: a clump with a shape, tall in the middle and stepping down to the water
  for (let i = 0; i < 150; i++) { const x = 60 + (R() + R() + R() - 1.5) * 760, z = -1060 - R.r(0, 760), w = R.r(24, 42), d = R.r(22, 38); if (Math.hypot(x - 545, z + 1790) < 46 || !fits(x, z, Math.max(w, d) / 2)) continue; const m = Math.exp(-((x - 170) ** 2) / 110000), h = R.r(28, 62) + m * Math.pow(R(), 1.3) * 125, k = R(); add(x, z, w, d, h, -.19 + R.pick([0, 0, .12, -.25]), k < .5 ? 'glass' : k < .78 ? 'office' : 'flats', R.pick(k < .5 ? GLASS : CON), R.r(.22, .55)); }
  // ---- the rest of the ridge, for the fly-by
  for (let i = 0; i < (low ? 60 : 190); i++) { const a = R.r(1.05, 5.23), r = R.r(54, 420), x = Math.sin(a) * r, z = -Math.cos(a) * r + 8, w = R.r(13, 24), d = R.r(12, 22); if ((Math.abs(x) < 44 && z < 44) || Math.abs(z + 20.8) < d / 2 + 8 || !fits(x, z, Math.max(w, d) / 2)) continue; const k = R(), h = R.r(7, 15) + (r > 130 && R.chance(.16) ? R.r(8, 26) : 0); add(x, z, w, d, h, R.pick([0, 0, .1]), k < .5 ? 'old' : k < .8 ? 'office' : 'flats', R.pick(k < .3 ? BRICK : k < .5 ? PAINT : CON), R.r(.2, .45)); }
  // ---- needle tower: tapered shaft, stacked pod, mast. Lathed by hand into the same buffers.
  { const X = 545, Z = -1790, y0 = street(X, Z), prof: [number, number, number][] = [[11, 0, 0], [7.4, 18, 0], [6, 60, 0], [5.6, 182, 0], [9, 186, 0], [14.6, 192, .5], [15.2, 197, .1], [15.2, 201, 1.1], [13, 203, .1], [13, 207, .8], [16.6, 210, .1], [16.6, 214, 1.2], [9.5, 219, .1], [9.5, 224, .5], [5.2, 228, 0], [4.6, 252, 0], [2.4, 254, 0], [2, 290, 0], [.9, 292, 0], [.6, 327, 0]], n = low ? 12 : 24, c = new THREE.Color('#a9b0b8'); for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const [r0, a0, g0] = prof[j], [r1, a1] = prof[j + 1], o0 = C.P.length / 3; for (const [q, r, a] of [[i, r0, a0], [i + 1, r0, a0], [i + 1, r1, a1], [i, r1, a1]]) { const t = q / n * 6.2832; C.P.push(X + Math.cos(t) * r, y0 + a, Z - Math.sin(t) * r); C.N.push(Math.cos(t), 0, -Math.sin(t)); C.T.push(0, 0, 1, 1); C.Q.push(4, 1, 0, g0); C.C.push(c.r, c.g, c.b); } C.I.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3); }
    halos.push({ p: [X, y0 + 327, Z], c: '#ff3020', s: 14, i: .8, ch: 2 }, { p: [X, y0 + 203, Z + 18], c: rain ? '#ffd0a0' : '#ffe0b8', s: 62, i: .16 }); }
  // ---- ground: dark, with the streets glowing on it
  { const n = low ? 24 : 54, o0 = C.P.length / 3, c = new THREE.Color('#1b1e24'), f = (v: number) => Math.sign(v) * (Math.abs(v) * 90 + Math.pow(Math.abs(v), 3) * 2400); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = f(i / n * 2 - 1), z = lerp(420, -2150, j / n); C.P.push(x, street(x, z), z); C.N.push(0, 1, 0); C.T.push(x, z, 1, 1); C.Q.push(5, 1, 0, 0); C.C.push(c.r, c.g, c.b); if (i < n && j < n) { const q = o0 + j * (n + 1) + i; C.I.push(q, q + n + 2, q + n + 1, q, q + 1, q + n + 2); } } }
  root.add(C.build(sky, { warm: '#ffb86a', cool: '#cfe2ff', power: rain ? 1.15 : 1.05, haze: rain ? 1500 : 7200, amb: rain ? '#26344a' : '#3a5488', ambI: rain ? .5 : .55, street: '#ff9a4c', streetI: rain ? .3 : .24, ground: -16 }));
  // ---- street lamps down the lane and across the slope: strings of light are what make a hillside read as streets
  for (let z = -40; z > -900; z -= 27) for (const s of [-1, 1]) { const x = lane(z) + s * 5; halos.push({ p: [x, street(x, z) + 7.4, z], c: '#ffb35c', s: 1.5 + -z * .0042, i: .75 }); }
  for (let k = 0; k < 9; k++) for (let i = 0; i < 26; i++) { const z = -150 - k * 88 - R.r(0, 6), x = (i - 13) * 31 + R.r(-3, 3) - z * .19; halos.push({ p: [x, street(x, z) + 7, z], c: R.chance(.7) ? '#ffb35c' : '#e6ecff', s: 1.4 + -z * .004, i: R.r(.35, .7) }); }
  // ---- water, the far shore and its lights, the volcano, and hills under the last of the sun
  const land = createLand(sky, { sea: HARBOUR, low, haze: rain ? 2600 : 15000, grass: '#4a5244', bushC: '#1c2a24', rock: '#3c4048', sunCol: '#ff9a60', sunI: .25, amb: '#4a66a0', ambI: .55, ranges: [
    { az: [-112, -26], r: [15000, 23000], h: [[0, 260], [.2, 380], [.45, 470], [.7, 360], [1, 90]], rough: .35, seed: 8, bush: .8, cols: 320, rows: 12 },
    { az: [-24, 78], r: [4300, 7600], h: [[0, 30], [.2, 62], [.32, 40], [.52, 78], [.7, 46], [1, 60]], rough: .5, seed: 9, bush: .6, cols: 420, rows: 14 },
    { az: [26, 62], r: [12000, 17000], h: [[0, 6], [.22, 46], [.38, 150], [.465, 262], [.5, 250], [.535, 262], [.62, 150], [.78, 46], [1, 6]], rough: .06, seed: 5, bush: .9, cols: 220, rows: 16 },
  ] }); root.add(land.root); land.root.children.forEach(q => q.layers.set(LAYER_NOMIRROR));
  for (let i = 0; i < (low ? 60 : 200); i++) { const a = R.r(-.4, 1.3), r = R.r(4350, 4900), x = Math.sin(a) * r, z = -Math.cos(a) * r; halos.push({ p: [x, HARBOUR + R.r(6, 46), z], c: R.chance(.7) ? '#ffbd74' : '#dce6ff', s: R.r(11, 20), i: R.r(.25, .7) }); }
  const sea = createSea(sky, { y: HARBOUR, deep: '#04101c', shallow: '#0a2230', wind: .1, swell: 0, seg: low ? 24 : 48, haze: rain ? 2600 : 14000, mirror: 0 }); root.add(sea.mesh); sea.mesh.layers.set(LAYER_NOMIRROR);
  return { root, sky, traffic: traffic(low ? 40 : 110), dispose() { sky.dispose(); sea.dispose(); land.dispose(); } };
}
/** Pairs of headlights and tail lights on the road below and down the lane. Two small lamps each, not one big blob. */
function traffic(n: number) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 8 }, (_, i) => { const k = i >> 3, j = i & 7; return [(k * .618034) % 1, k % 4, j >> 2 ? 1 : -1, k % 5 < 3 ? 0 : 1][j & 3]; }), 4)); g.instanceCount = n * 2;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime }, vertexShader: `attribute vec4 iA; uniform float uTime; varying vec2 q; varying vec3 c; ${FAR_GLSL} void main(){ q=position.xy; float s=iA.y<1.5?1.:-1.,o=mod(iA.y,2.)*3.2+1.8,t=fract(iA.x+uTime*.0045*(6.+iA.y)); vec3 p; if(iA.w<.5) p=vec3((t-.5)*s*170.,-12.65,-20.8+s*o*.8+iA.z*.62); else { float z=-30.-(s>0.?t:1.-t)*620.,d=-z-32.; p=vec3(9.+(-z-27.)*.19+s*2.4+iA.z*.62,-12.7-62.*(1.-exp(-max(0.,d)/620.)),z); }
 bool head=iA.w<.5?s>0.:s<0.; c=head?vec3(1.,.9,.74)*1.5:vec3(1.,.04,.015)*1.3; float D=distance(cameraPosition,p),S=(head?.42:.3)*(1.+D*.004); vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); gl_Position=farClip(p+(X*position.x+Y*position.y)*S); }`, fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float a=max(0.,1.-length(q)); gl_FragColor=vec4(c*(a*a*a*.8+3.*pow(a,9.)),1.); ${OUT_GLSL} }` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 6; M.layers.set(LAYER_NOENV); return M;
}
