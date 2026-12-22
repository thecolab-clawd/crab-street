// One surface shader for the whole character. Each vertex carries a material id; palettes give that id its colour and response.
import * as THREE from 'three';
import type { Appearance, Kit, Quality } from '../../shared/types.ts';
import { MAT, NMAT, EYE, EYE_R, CRAB_EYE, CRAB_EYE_R, type MatName } from './rig.ts';
import { EYES, HEADS } from './warp.ts';
import { atlasTexture, detailTexture } from './textures.ts';
import { COIL, EYEBALL, HAIR, HAIR_GLOBALS, HAIR_LIGHT, HEAD_PARS, SCALP as SCALP_SKIN, SKIN, STRANDS } from './headshade.ts';

export const KIND = { plain: 0, skin: 1, hair: 2, eye: 3, knit: 4, rib: 5, denim: 6, wool: 7, leather: 8, nylon: 9, rubber: 10, chunky: 11, shell: 12, mouth: 13, lid: 14, reflect: 15, coil: 16, mesh: 17, fleece: 18 } as const;
const PATTERN_ID: Record<string, number> = { plain: 0, hoops: 1, stripes: 2, sash: 3, halves: 4, checks: 5, fade: 6, splat: 7 };
const TATTOO_ID: Record<string, number> = { none: 0, bars: 1, bolt: 2, dots: 3, tris: 4, circuit: 5, checker: 6 };
/** Stubble under a cut: [top, sides, line]. Hair meshes sit on top of this, so short cuts have no hard edge. */
const SCALP: Record<string, [number, number, number]> = { shaved: [0.2, 0.2, 0], buzz: [0.96, 0.86, 0], fade: [1, 0.69, 0], skinline: [1, 0.62, 1], afro: [1, 1, 0], hightop: [1, 0.65, 0], locs: [0.9, 0.9, 0], cornrows: [0.78, 0.78, 0], boxbraids: [0.65, 0.65, 0], longbraids: [1, 1, 0], mohawk: [0.75, 0.55, 0], undercut: [1, 0.69, 0], topknot: [1, 0.69, 0], crop: [1, 0.72, 0] };

const col = new THREE.Color();
export class Look {
  readonly a = new Float32Array(NMAT * 4); readonly b = new Float32Array(NMAT * 4);
  readonly u = {
    uPalA: { value: this.a }, uPalB: { value: this.b }, uHair: { value: new THREE.Color() }, uTip: { value: new THREE.Color() }, uScalp: { value: new THREE.Vector4() }, uIris: { value: new THREE.Color() },
    uPat: { value: new THREE.Vector4() }, uPatCol: { value: new THREE.Color() }, uPatCol2: { value: new THREE.Color() }, uNum: { value: new THREE.Vector4() }, uInk: { value: new THREE.Vector4() }, uZinc: { value: new THREE.Vector4() }, uFace: { value: new THREE.Vector4() },
    uDetail: { value: detailTexture() }, uAtlas: { value: atlasTexture() }, uFlash: { value: 0 }, uEye: { value: new THREE.Vector4() },
  };
  private set(m: MatName, hex: string, rough: number, kind: number, metal = 0, sheen = 0, mul = 1) { const i = MAT[m] * 4; col.set(hex).multiplyScalar(mul); this.a.set([col.r, col.g, col.b, 1], i); this.b.set([rough, metal, sheen, kind], i); }
  apply(l: Appearance, kit: Kit | null) {
    const K = KIND, use = l.useKit && !!kit, top = use ? kit!.primary : l.topColor, top2 = use ? kit!.secondary : l.topColor2, accent = use ? kit!.accent : l.topColor2, sock = use ? kit!.primary : l.sockColor, bottom = use ? kit!.secondary : l.bottomColor, hatC = use ? kit!.accent : l.topColor2;
    for (let i = 0; i < NMAT; i++) { this.a.set([0.5, 0.5, 0.5, 1], i * 4); this.b.set([0.7, 0, 0, 0], i * 4); }
    this.set('skin', l.skin, 0.5, K.skin); this.set('lid', l.skin, 0.46, K.lid); this.set('nail', l.skin, 0.3, K.plain); this.set('mouth', '#4a1414', 0.4, K.mouth); this.set('teeth', '#f1ebdd', 0.22, K.plain); this.set('eye', '#efeae2', 0.07, K.eye);
    this.set('hair', l.hairColor, 0.5, K.hair, 0, 0.3); this.set('beard', l.hairColor, 0.62, K.hair, 0, 0.25, 0.92); this.set('coil', l.hairColor, 0.92, K.coil, 0, 1); this.set('brow', l.hairColor, 0.75, K.plain, 0, 0.1, 0.62);
    const fab: Record<string, [number, number, number]> = { tee: [K.knit, 0.9, 0.25], oversize: [K.knit, 0.93, 0.25], jersey: [K.mesh, 0.68, 0.25], longsleeve: [K.knit, 0.9, 0.25], singlet: [K.mesh, 0.7, 0.2], hoodie: [K.fleece, 0.95, 0.5], crophoodie: [K.fleece, 0.95, 0.5], bomber: [K.nylon, 0.6, 0.3], puffer: [K.nylon, 0.46, 0.2], swanny: [K.wool, 0.95, 0.7], track: [K.nylon, 0.74, 0.5], hivis: [K.mesh, 0.7, 0.15] };
    const [tk, tr, ts] = fab[l.top] ?? fab.tee; this.set('top', top, tr, tk, 0, ts); this.set('sleeve', l.top === 'hivis' || l.top === 'puffer' ? '#4b525c' : top, l.top === 'puffer' || l.top === 'hivis' ? 0.9 : tr, l.top === 'hivis' || l.top === 'puffer' ? K.fleece : tk, 0, ts);
    this.set('top2', top2, tr, tk, 0, ts); this.set('topRib', l.top === 'bomber' || l.top === 'jersey' || l.top === 'track' ? top2 : top, 0.88, K.rib, 0, 0.4, l.top === 'jersey' || l.top === 'bomber' || l.top === 'track' ? 1 : 0.86); this.set('topTrim', accent, 0.7, K.nylon, 0, 0.2); this.set('inner', l.top === 'bomber' ? '#e8641c' : top, 0.85, K.nylon, 0, 0.2, l.top === 'bomber' ? 1 : 0.45); this.set('string', '#efe9da', 0.8, K.rib); this.set('metal', '#c9ccd0', 0.24, K.plain, 1); this.set('zip', '#8d9095', 0.32, K.plain, 0.9);
    const bf: Record<string, [number, number]> = { jeans: [K.denim, 0.88], cargo: [K.denim, 0.9], joggers: [K.fleece, 0.94], track: [K.nylon, 0.74], stubbies: [K.denim, 0.85], shorts: [K.nylon, 0.74], longshorts: [K.mesh, 0.74], leggings: [K.knit, 0.62] }, [bk, br] = bf[l.bottom] ?? bf.shorts;
    this.set('bottom', bottom, br, bk, 0, 0.3); this.set('bottomRib', bottom, 0.9, K.rib, 0, 0.3, 0.82); this.set('bottomTrim', use ? kit!.accent : l.topColor2, 0.7, K.nylon, 0, 0.2); this.set('legging', '#22242a', 0.55, K.knit, 0, 0.35);
    this.set('sock', sock, 0.9, K.rib, 0, 0.4); this.set('sock2', use ? kit!.accent : l.shoeColor2, 0.9, K.rib, 0, 0.4);
    const rub = l.shoes === 'gumboot' || l.shoes === 'jandal', lea = l.shoes === 'workboot' || l.shoes === 'hitop';
    this.set('shoe', l.shoeColor, rub ? 0.3 : lea ? 0.46 : 0.62, rub ? K.rubber : lea ? K.leather : K.nylon, 0, 0.1); this.set('shoe2', l.shoeColor2, rub ? 0.4 : 0.42, rub ? K.rubber : K.leather, 0, 0.1);
    this.set('sole', l.shoes === 'futsal' ? '#b9824a' : l.shoes === 'workboot' ? '#2a2521' : l.shoes === 'gumboot' ? l.shoeColor2 : '#ece8dd', 0.7, K.rubber); this.set('sole2', l.shoes === 'jandal' ? l.shoeColor : l.shoeColor2, 0.6, K.rubber); this.set('lace', l.shoes === 'workboot' ? '#d8b04a' : '#f4f0e6', 0.85, K.rib);
    const hk = l.hat === 'beanie' || l.hat === 'pompom' ? K.chunky : l.hat === 'flatcap' ? K.wool : l.hat === 'headband' ? K.rib : l.hat === 'headphones' || l.hat === 'roadcone' ? K.plain : K.denim;
    this.set('hat', l.hat === 'roadcone' ? '#ff5a14' : l.hat === 'flatcap' ? '#6d6251' : l.hat === 'headphones' ? '#23252a' : hatC, l.hat === 'roadcone' ? 0.42 : l.hat === 'headphones' ? 0.35 : 0.88, hk, 0, 0.4); this.set('hat2', l.hat === 'roadcone' ? '#f5f5f0' : use ? kit!.primary : l.topColor, l.hat === 'roadcone' ? 0.5 : 0.85, l.hat === 'roadcone' || l.hat === 'headphones' ? K.plain : hk, 0, 0.4);
    this.set('frame', l.glasses === 'round' ? '#b98a3c' : l.glasses === 'goggles' ? l.shoeColor2 : '#1a1b1f', l.glasses === 'round' ? 0.25 : 0.28, K.plain, l.glasses === 'round' ? 1 : 0); this.set('lens', l.glasses === 'wrap' ? '#e0651c' : l.glasses === 'goggles' ? '#6fa8bd' : l.glasses === 'shades' ? '#101216' : '#c8d6dc', 0.05, K.plain, l.glasses === 'wrap' ? 0.85 : 0.1);
    this.set('mask', l.mask === 'bandana' ? accent : '#7fb2c8', 0.88, K.knit, 0, 0.3); this.set('wrist', l.wrist === 'watch' ? '#1c1e22' : l.wrist === 'beads' ? '#7a4a24' : l.wrist === 'tape' ? '#f2efe6' : accent, l.wrist === 'watch' ? 0.35 : 0.85, l.wrist === 'watch' || l.wrist === 'beads' ? K.plain : l.wrist === 'tape' ? K.knit : K.rib, 0, 0.3);
    this.set('neck', l.neck === 'chain' ? '#e2b04a' : l.neck === 'whistle' ? '#c9ccd0' : l.neck === 'scarf' ? '#c23b2e' : '#3a2a1c', l.neck === 'scarf' ? 0.95 : l.neck === 'cord' ? 0.8 : 0.22, l.neck === 'scarf' ? K.chunky : K.plain, l.neck === 'chain' || l.neck === 'whistle' ? 1 : 0, l.neck === 'scarf' ? 0.5 : 0);
    this.set('black', '#17181c', 0.62, K.wool, 0, 0.35); this.set('white', '#f3f0e8', 0.72, K.knit, 0, 0.2); this.set('glove', '#f1ede2', 0.6, K.leather); this.set('china', '#fbfaf5', 0.12, K.plain); this.set('tea', '#8a4a1c', 0.1, K.plain); this.set('reflect', '#cfd3d6', 0.35, K.reflect, 0.3);
    if (l.species === 'crab') { this.set('top2', kit?.primary ?? '#19a7a0', 0.85, K.rib, 0, 0.4); this.set('black', '#2b1512', 0.5, K.plain); this.set('shell', l.skin, 0.34, K.shell, 0, 0.12); this.set('shell2', '#ffc58f', 0.42, K.shell, 0, 0.15); this.set('eye', '#f6f3ee', 0.06, K.eye); }
    if (l.species === 'dave') { const t = kit?.primary ?? '#7a2331'; this.set('black', '#15161b', 0.74, K.denim, 0, 0.45); this.set('top2', t, 0.55, K.nylon, 0, 0.5); this.set('topTrim', t, 0.5, K.nylon, 0, 0.5); this.set('topRib', '#0f1014', 0.3, K.nylon, 0, 0.3); this.set('top', '#f4f1e8', 0.7, K.knit, 0, 0.2); this.set('glove', '#f3f0e6', 0.7, K.leather); this.set('shoe', '#0f1013', 0.14, K.plain); this.set('sole', '#1a1512', 0.6, K.rubber); this.set('lace', '#17181c', 0.6, K.rib); this.set('bottom', '#3a3c43', 0.85, K.wool, 0, 0.3); this.set('metal', '#d9a940', 0.25, K.plain, 1); }
    this.u.uEye.value.set(...(l.species === 'crab' ? CRAB_EYE : EYE), l.species === 'crab' ? CRAB_EYE_R : EYE_R);
    const u = this.u, s = SCALP[l.hair] ?? [1, 1, 0];
    u.uHair.value.set(l.hairColor); u.uTip.value.set(l.hairTip); u.uIris.value.set(l.eyeColor ?? '#4a2c17');
    const stub: Record<string, number> = { none: 0, stubble: 0.55, short: 0.8, full: 0.9, big: 0.9, goatee: 0.2, handlebar: 0.22, moustache: 0.12, chops: 0.25 };
    u.uScalp.value.set(l.hat === 'none' ? s[0] : Math.max(0.85 * s[0], s[0]), s[1], s[2], l.species === 'human' ? stub[l.beard] ?? 0 : 0.08);
    u.uPat.value.set(PATTERN_ID[use ? kit!.pattern : l.topPattern] ?? 0, l.top === 'swanny' ? 1 : 0, TATTOO_ID[l.tattoo] ?? 0, l.bottom === 'track' ? 1 : 0); u.uPatCol.value.set(top2); u.uPatCol2.value.set(accent);
    const numbered = ['tee', 'oversize', 'jersey', 'longsleeve', 'singlet'].includes(l.top), y = l.number > 9 ? 1 : 0;
    u.uNum.value.set(l.number % 10, Math.floor(l.number / 10) % 10, y, numbered && (use || l.top === 'jersey' || l.top === 'singlet') ? 1 : 0); u.uInk.value.set(use ? kit!.crest % 8 : 0, use || l.top === 'jersey' ? 1 : 0, 0, 0);
    // Numbers must be readable on any shirt: use whichever ink contrasts more with the base.
    const lum = (c: THREE.Color) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, base = lum(col.set(top)), alt = lum(u.uPatCol.value); u.uInk.value.z = u.uPat.value.x > 0 ? (Math.max(alt, base) > 0.4 ? 1 : 2) : Math.abs(alt - base) > 0.16 ? 0 : base > 0.3 ? 1 : 2;
    col.set(l.skin); const sl = 0.3 * col.r + 0.59 * col.g + 0.11 * col.b, eyes = EYES[l.eyes] ?? EYES.almond; u.uFace.value.set(l.freckles ?? 0, Math.max(l.age ?? 0, HEADS[l.head]?.age ?? 0), eyes.lash ? 1 : 0.15, THREE.MathUtils.smoothstep(sl, 0.08, 0.5));
    u.uZinc.value.set(l.mask === 'zinc' ? 1 : 0, 0, 0, 0);
  }
}

const VERT_PARS = /* glsl */`
attribute vec3 aBind; attribute vec4 aAO; attribute vec4 aMat;
uniform vec4 uPalA[${NMAT}]; uniform vec4 uPalB[${NMAT}];
varying vec3 vBind, vRest; varying vec4 vPaint; varying vec3 vBN; flat varying vec4 vPalA; flat varying vec4 vPalB; flat varying float vMat; varying vec3 vStrand;
`;
const VERT = /* glsl */`
int mid = int(aMat.x + .5); vPalA = uPalA[mid]; vPalB = uPalB[mid]; vMat = aMat.x; vBind = aBind; vRest = position; vPaint = vec4(aMat.yzw / 248., clamp(aAO.w * 1.03, 0., 1.)); vBN = normal; vStrand = vec3(0., 1., 0.);
`;
/** Whatever is worn beneath a shirt or a trouser hem is drawn a little further away, so a swinging hem never lets it through. */
const VERT_UNDER = /* glsl */`
#ifndef CRAB_FLAT
  if ((aMat.x > ${MAT.bottom - 0.5} && aMat.x < ${MAT.sock2 + 0.5} || aMat.x < .5 && aBind.y < .75) && aMat.w > .5) { float zv = mvPosition.z - .055 * aMat.w / 248.; gl_Position.z = (projectionMatrix[2][2] * zv + projectionMatrix[3][2]) / -zv * gl_Position.w; }
#endif
`;
/** Hair keeps its strand direction where other surfaces keep their bind position; it has to turn with the head. */
const VERT_STRAND = /* glsl */`
#ifdef USE_SKINNING
  if (vPalB.w > 1.5 && vPalB.w < 2.5) vStrand = normalMatrix * (mat3(skinMatrix) * aBind);
#endif
`;
const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uDetail; uniform sampler2D uAtlas; uniform vec3 uHair, uTip, uIris, uPatCol, uPatCol2; uniform vec4 uScalp, uPat, uNum, uInk, uZinc; uniform float uFlash; uniform vec4 uEye;
varying vec3 vBind, vRest; varying vec4 vPaint; varying vec3 vBN; flat varying vec4 vPalA; flat varying vec4 vPalB; flat varying float vMat;
float gSSS = 0., gFuzz = 0., gHair = 0., gDark = 1.; vec3 gStrand = vec3(0.); ${HAIR_GLOBALS}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn2(vec2 p) { vec2 i = floor(p), q = fract(p); q = q * q * (3. - 2. * q); return mix(mix(h21(i), h21(i + vec2(1, 0)), q.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), q.x), q.y); }
float aastep(float e, float v) { float w = fwidth(v) * .7 + 1e-5; return smoothstep(e - w, e + w, v); }
float band(float v, float duty) { float t = abs(fract(v) - .5) * 2., w = fwidth(v) * 2. + 1e-5; return smoothstep(1. - duty - w, 1. - duty + w, t); }
// Bind-space coordinates for a dominant axis: arms use their own 45 degree frame.
vec2 surfUV(vec3 b, vec3 n) {
  float X = abs(b.x); vec3 a = abs(n);
  if (X > .23 && b.y > .78) { vec3 q = vec3((X - b.y) * .7071, -(X + b.y) * .7071, b.z); float c = abs(dot(vec2(X > 0. ? sign(b.x) * n.x : n.x, n.y), vec2(.7071))); return a.z > c ? vec2(q.y, q.x) : vec2(q.z, q.x); }
  return a.x > max(a.z, a.y) ? b.zy : a.y > a.z ? b.xz : b.xy;
}
// Cloth is mapped on the pattern: round the limb and along it, folded over at the side seams so nothing jumps.
vec2 clothUV(vec3 b, float m) {
  float X = abs(b.x);
  if (m > ${MAT.sleeve - 0.5} && m < ${MAT.sleeve + 0.5} || X > .25 && b.y > .78) { float p = X - .178, q = b.y - 1.372; return vec2(atan((p + q) * .7071, abs(b.z + .018)) * .075, (p - q) * .7071); }
  if (m > ${MAT.bottom - 0.5} && m < ${MAT.sock2 + 0.5} || b.y < .84 && !(m > ${MAT.top - 0.5} && m < ${MAT.zip + 0.5})) return vec2(atan(X - .1, abs(b.z)) * .085, b.y);
  return vec2(atan(b.x, abs(b.z + .015)) * .15, b.y);
}
float det(vec2 uv, float layer) { return texture(uDetail, vec3(uv, layer)).r; }
/** Bump from a tiling height layer; returns the height for tinting. */
float bumpBy(inout vec3 n, vec2 uv, float layer, float amt) {
  float h0 = det(uv, layer);
#ifdef DETAIL_BUMP
  vec2 dx = dFdx(uv), dy = dFdy(uv); float hx = det(uv + dx, layer) - h0, hy = det(uv + dy, layer) - h0;
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px); float d = dot(px, r1) * faceDirectionG;
  vec3 g = sign(d) * (hx * amt * r1 + hy * amt * r2); n = normalize(abs(d) * n - g);
#endif
  return h0;
}
vec4 digit(float d, vec2 p) { if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return vec4(0); return textureGrad(uAtlas, vec2((mod(d, 8.) + p.x) * .125, (floor(d / 8.) + p.y) * .375), dFdx(p) * vec2(.125, .375), dFdy(p) * vec2(.125, .375)); }
vec3 patterned(vec3 base, vec3 b, bool sleeve, vec2 uv) {
  // Printed on the flat pattern piece, so nothing smears where the cloth turns the corner.
  vec2 fl = sleeve ? uv : vec2(uv.x, b.y);
  float X = abs(b.x), a = (X - b.y) * .7071, id = uPat.x; vec3 c = base;
  if (uPat.y > .5) { // wool check: two translucent band sets, darker where they cross
    vec2 q = fl; q = q / .062 + .25; float u = band(q.x, .5), v = band(q.y, .5), l = max(band(q.x + .5, .07), band(q.y + .5, .07));
    vec2 tw = fract(vec2(dot(fl, vec2(1, 1)) * 420.)); c = mix(c, uPatCol, u * .52); c = mix(c, uPatCol, v * .52); return mix(c, vec3(.75, .7, .55), l * .28);
  }
  if (id < .5) return c;
  if (id < 1.5) return mix(c, uPatCol, band((sleeve ? a : b.y) / .135 + .2, .5));
  if (id < 2.5) return mix(c, uPatCol, band(fl.x / .092 + (sleeve ? .2 : .5), .5));
  if (id < 3.5) return sleeve ? c : mix(c, uPatCol, aastep(-.052, -abs((b.x * (b.z > 0. ? 1. : -1.) + (b.y - 1.2) * .78) * .79)));
  if (id < 4.5) return mix(c, uPatCol, aastep(0., b.x));
  if (id < 5.5) { vec2 q = fl / .13; float e = band(q.x, .5), g = band(q.y + .25, .5); return mix(c, uPatCol, abs(e - g)); }
  if (id < 6.5) { float t = sleeve ? smoothstep(-.72, -.5, a) : 1. - smoothstep(.98, 1.28, b.y); vec2 q = fl * 62.; q = mat2(.7071, .7071, -.7071, .7071) * q; float r = length(fract(q) - .5); return mix(c, uPatCol, aastep(0., t * .78 - r)); }
  float s = vn2((fl + vec2(b.z < 0. ? 3.1 : 0., 0.)) * 15.) * .72 + vn2(fl * 42.) * .28; c = mix(c, uPatCol, aastep(.56, s)); return mix(c, uPatCol2, aastep(.7, s));
}
vec3 printed(vec3 c, vec3 b, vec3 n) {
  if (uNum.w > .5) {
    vec3 ink = uInk.z < .5 ? uPatCol : uInk.z < 1.5 ? vec3(.015) : vec3(.9), edge = dot(ink, vec3(.33)) > .3 ? vec3(.015) : vec3(.9);
    bool back = b.z < -.015; float hh = back ? .2 : .095; vec2 p = back ? vec2(-b.x, 1.345 - b.y) : vec2(b.x + .0, 1.235 - b.y); p /= vec2(hh * .62, hh); vec4 d = uNum.z > .5 ? digit(uNum.y, p + vec2(.98, 0.)) + digit(uNum.x, p + vec2(.02, 0.)) : digit(uNum.x, p + vec2(.5, 0.));
    if (abs(b.x) < .16) { c = mix(c, edge, clamp(d.g, 0., 1.)); c = mix(c, ink, clamp(d.r, 0., 1.)); }
  }
  if (uInk.y > .5 && b.z > 0.) { vec2 p = vec2(b.x - .078, 1.318 - b.y) / .052 + .5; if (p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) { vec4 d = texture2D(uAtlas, vec2((uInk.x + p.x) * .125, .75 + p.y * .25)); c = mix(c, uPatCol2, d.g); c = mix(c, vec3(.92, .9, .84), d.r); } }
  return c;
}
${HEAD_PARS}${STRANDS}
float hairline(vec3 b) { // height of the hair edge around the head
  float l = mix(1.746 - 1.8 * b.x * b.x, 1.672, smoothstep(.078, .036, b.z)); l = mix(l, 1.634, smoothstep(.036, .014, b.z) * smoothstep(-.006, .01, b.z)); return mix(l, 1.566, smoothstep(-.012, -.05, b.z));
}
float tattoo(vec3 b) {
  float X = abs(b.x); if (X < .2 || b.y > 1.36 || uPat.z < .5) return 0.;
  float a = ((X - .178) - (b.y - 1.372)) * .7071, w = atan(b.z + .02, (X - .178 + b.y - 1.372) * .7071) * .045, id = uPat.z; bool left = b.x > 0.;
  if (id < 1.5) return left ? max(aastep(.0, .009 - abs(a - .33)), aastep(0., .0045 - abs(a - .355))) : 0.;
  if (id < 2.5) return left ? 0. : aastep(0., .006 - abs(a - .36 - .02 * (abs(fract(w * 24.) - .5) * 4. - 1.))) + aastep(0., .003 - abs(a - .395 - .02 * (abs(fract(w * 24.) - .5) * 4. - 1.)));
  if (id < 3.5) { vec2 q = vec2(w, a) * 85.; return left && a > .28 && a < .45 ? aastep(0., mix(.42, .12, (a - .28) / .17) - length(fract(q) - .5)) : 0.; }
  if (id < 4.5) { float r = (a - .1) / .04; if (a < .1 || a > .46) return 0.; float t = fract(r), e = abs(fract(w * 21. + floor(r) * .5) - .5) * 2.; return left ? aastep(0., (1. - t) * .9 - e) * aastep(.12, t + .2) : 0.; }
  if (id < 5.5) { vec2 q = vec2(w, a) * 55., i = floor(q), g = fract(q) - .5; if (a < .08 || a > .46 || left) return 0.; float k = h21(i), l = k < .4 ? abs(g.x) : k < .75 ? abs(g.y) : length(g) - .22; return aastep(0., .09 - abs(l)); }
  vec2 q = vec2(w * 40., a * 40.); return a > .1 && a < .2 && !left ? abs(step(.5, fract(q.x)) - step(.5, fract(q.y))) : 0.;
}
`.replaceAll('faceDirectionG', '1.');
const FRAG_SURFACE = /* glsl */`
vec3 alb = vPalA.rgb; float kind = vPalB.w, ao = vPaint.w, rgh = vPalB.x, mtl = vPalB.y, gloss = 0.; gFuzz = vPalB.z;
vec3 bnrm = normalize(vBN); vec2 suv = surfUV(vBind, bnrm); bool isSleeve = vMat > ${MAT.sleeve - 0.5} && vMat < ${MAT.sleeve + 0.5};
if (kind < 1.5 && kind > .5 || kind > 13.5 && kind < 14.5) {
${SKIN}${SCALP_SKIN}  float tt = clamp(tattoo(b), 0., 1.); alb = mix(alb, mix(vec3(.02, .035, .05), alb, .14), tt * .9);
} else if (kind < 2.5 && kind > 1.5) { // hair: paint = (clump shade, along, across)
${HAIR}} else if (kind < 3.5 && kind > 2.5) {
${EYEBALL}} else if (kind > 12.5 && kind < 13.5) { alb = mix(alb, vec3(.62, .17, .17), vPaint.x) * mix(.5, 1., vPaint.x); ao *= .6; gDark = mix(.3, 1., vPaint.x); gEmit = alb * mix(.05, .16, vPaint.x); }
else if (vMat > ${MAT.teeth - 0.5} && vMat < ${MAT.teeth + 0.5}) { gEmit = alb * vec3(.24, .22, .2) * ao; }
else if (kind > 15.5 && kind < 16.5) {${COIL}}
else {
  float h = .5; bool cloth = kind > 3.5 && kind < 7.5 || kind > 8.5 && kind < 9.5 || kind > 16.5, shoe = vMat > ${MAT.shoe - 0.5} && vMat < ${MAT.lace + 0.5}; if (cloth && !shoe) suv = clothUV(vBind, vMat);
  if (kind > 3.5 && kind < 4.5) h = bumpBy(normal, suv * 26., 0., .00055); else if (kind > 4.5 && kind < 5.5) h = bumpBy(normal, suv * vec2(22., 22.), 1., .0013); else if (kind > 5.5 && kind < 6.5) h = bumpBy(normal, suv * 22., 2., .0006);
  else if (kind > 6.5 && kind < 7.5) h = bumpBy(normal, suv * 13., 3., .0022); else if (kind > 7.5 && kind < 8.5) h = bumpBy(normal, suv * 17., 4., .0005); else if (kind > 8.5 && kind < 9.5) h = bumpBy(normal, suv * 9., 6., .0007); else if (kind > 10.5 && kind < 11.5) h = bumpBy(normal, suv * 13., 8., .0042); else if (kind > 17.5) h = bumpBy(normal, suv * 15., 12., .0011); else if (kind > 16.5) h = bumpBy(normal, suv * 26., 11., .0008);
  else if (kind > 11.5 && kind < 12.5) h = bumpBy(normal, suv * 9., 9., .00042);
  if (vMat > ${MAT.top - 0.5} && vMat < ${MAT.top + 0.5} || isSleeve) { alb = patterned(alb, vBind, isSleeve, suv); if (!isSleeve) alb = printed(alb, vBind, bnrm); }
  if (kind > 5.5 && kind < 6.5) alb *= .74 + .5 * h; else if (kind > 6.5 && kind < 7.5) alb *= .8 + .4 * h; else if (kind > 10.5 && kind < 11.5) alb *= .6 + .6 * h; else if (kind > 4.5 && kind < 5.5) alb *= .74 + .36 * h; else if (kind > 3.5 && kind < 4.5) alb *= .88 + .2 * h;
  if (kind > 11.5 && kind < 12.5) { alb = mix(alb, alb * vec3(.62, .3, .22), vPaint.x * .8); alb = mix(alb, vec3(1., .74, .5), vPaint.y * .75); alb = mix(alb, vec3(.95, .13, .12), .55 * exp(-pow(length(vec2(abs(vBind.x) - .19, (vBind.y - 1.215) * 1.35)) / .036, 2.)) * step(.05, vBind.z)); alb *= .94 + .1 * h; gSSS = .35; float cave = smoothstep(.35, .75, vPaint.z); alb *= 1. - cave; gDark = 1. - .96 * cave; }
  if (kind > 16.5 && kind < 17.5) alb *= .66 + .36 * h; else if (kind > 17.5) alb *= .86 + .24 * h;
  if (vMat > ${MAT.top - 0.5} && vMat < ${MAT.top2 + 0.5} || isSleeve || vMat > ${MAT.bottom - 0.5} && vMat < ${MAT.bottom + 0.5}) {
    // Seams and hems, from the distances baked into the cloth: a pressed line, and thread beside it.
    float ed = vPaint.x * .062, sd = vPaint.y * .031, w = fwidth(suv.x) + fwidth(suv.y), nearby = 1. - smoothstep(.0012, .003, w), jean = step(5.5, kind) * step(kind, 6.5), run = abs(dFdx(sd)) + abs(dFdy(sd)) + 1e-6;
    float dash = smoothstep(.2, .35, abs(fract((suv.x + suv.y) * 230.) - .5) + .12), t = 0.;
    t = max(t, 1. - smoothstep(.0004, .0004 + max(w, .0005), abs(ed - .0135))); t = max(t, 1. - smoothstep(.0004, .0004 + max(w, .0005), abs(sd - .0035))); if (jean > .5) t = max(t, 1. - smoothstep(.0004, .0004 + max(w, .0005), abs(sd - .0085)));
    float press = (1. - smoothstep(.0006, .0016 + w, sd)) * step(run, .02); alb *= 1. - .32 * press;
    alb = mix(alb, jean > .5 ? vec3(.62, .3, .09) : alb * .62 + .035, t * dash * nearby * (jean > .5 ? .85 : .6));
    if (jean > .5 && vMat > ${MAT.bottom - 0.5}) { float fade = smoothstep(.0, .07, vBind.z) * smoothstep(.36, .5, vBind.y) * smoothstep(.88, .72, vBind.y) * (.75 + .5 * vn2(vBind.xy * vec2(22., 60.))); alb = mix(alb, alb * 1.5 + .03, fade * .55); }
  }
  if (kind > 14.5 && kind < 15.5) gloss = .35;
  rgh = clamp(rgh + (h - .5) * .12, .04, 1.);
}
alb *= mix(vec3(1.), gSSS > .5 ? pow(vec3(ao), vec3(.6, .85, .92)) : vec3(ao), .55);
diffuseColor.rgb = alb;
`;

export function characterMaterial(look: Look, quality: Quality): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), low = quality === 'low';
  if (!low) m.defines = { ...m.defines, DETAIL_BUMP: '' };
  m.customProgramCacheKey = () => 'crab-char-' + (low ? 'l' : 'h');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, look.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <uv_vertex>', '#include <uv_vertex>\n' + VERT).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_UNDER).replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n' + VERT_STRAND);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', /* glsl */`
        // Light bleeding past the terminator, red furthest: cheap subsurface.
        float wrapNL = dot( geometryNormal, directLight.direction ); vec3 wr = vec3( .5, .27, .19 ) * gSSS * ( .5 + 1.1 * material.diffuseColor.g ) + .5 * gCoil + .22 * gHair;
        vec3 soft = clamp( ( wrapNL + wr ) / ( 1. + wr ), 0., 1. ); soft = mix( vec3( dotNL ), soft * soft * ( 3. - 2. * soft ) * .35 + soft * .65, step( .01, gSSS + gCoil + gHair ) );
        reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF * ( 1.0 - F );
${HAIR_LIGHT}`))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 1.;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <normal_fragment_maps>', FRAG_SURFACE + `roughnessFactor = rgh; metalnessFactor = mtl; gStrand = normalize(vStrand + 1e-5);`)
      .replace('#include <aomap_fragment>', /* glsl */`
        { vec3 aoc = gSSS > .5 ? pow( vec3( ao ), vec3( .82, 1.08, 1.14 ) ) : vec3( ao ); reflectedLight.indirectDiffuse *= aoc; float nv = saturate( dot( normal, geometryViewDir ) ); reflectedLight.indirectSpecular *= mix( ao * ao, 1., .15 ) * gSpec; reflectedLight.directSpecular *= gHair > .5 ? 1. : gSpec;
          // Fibre fuzz and skin down catch light at grazing angles.
          float rim = pow( 1. - nv, 3. ); reflectedLight.indirectDiffuse += rim * gFuzz * ( reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .6 ) * 1.6; if ( gSSS > .5 ) reflectedLight.indirectDiffuse *= 1.28 + rim * vec3( .55, .2, .12 ); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = outgoingLight * gDark + gloss * diffuseColor.rgb * .5 + gEmit; outgoingLight = mix(outgoingLight, vec3(1.), uFlash);\n#include <opaque_fragment>');
  };
  return m;
}
