// One surface shader for the whole character. Each vertex carries a material id; palettes give that id its colour and response.
import * as THREE from 'three';
import type { Appearance, Kit, Quality } from '../../shared/types.ts';
import { MAT, NMAT, NX, type MatName, FX } from './rig.ts';
import { atlasTexture, detailTexture } from './textures.ts';
import { COIL, FUR, HAIR, HAIR_GLOBALS, HAIR_LIGHT, HAIR_PARS, VERT_DIR } from './hairshade.ts';
import { CLIPPED, EYEBALL, EYE_K, LASH, MOUTH, TEETH, SKIN, SKIN_PARS, VERT_FX_NOR, VERT_FX_PARS, VERT_FX_POS } from './skin.ts';
import { FOLD_PARS, foldTexture } from './folds.ts';
import { scalpOf, browOf, beardOf } from './heads.ts';
import { sexOf, slots, type Person } from './people.ts';

export const KIND = { plain: 0, skin: 1, hair: 2, eye: 3, knit: 4, rib: 5, denim: 6, wool: 7, leather: 8, nylon: 9, rubber: 10, chunky: 11, shell: 12, mouth: 13, lid: 14, reflect: 15, coil: 16, mesh: 17, fleece: 18, lash: 19, fur: 20 } as const;
const PATTERN_ID: Record<string, number> = { plain: 0, hoops: 1, stripes: 2, sash: 3, halves: 4, checks: 5, fade: 6, splat: 7 };
const TATTOO_ID: Record<string, number> = { none: 0, bars: 1, bolt: 2, dots: 3, tris: 4, circuit: 5, checker: 6 };
const col = new THREE.Color();
export class Look {
  readonly a = new Float32Array(NMAT * 4); readonly b = new Float32Array(NMAT * 4);
  readonly u = {
    uPalA: { value: this.a }, uPalB: { value: this.b }, uHair: { value: new THREE.Color() }, uTip: { value: new THREE.Color() }, uScalp: { value: new THREE.Vector4() }, uIris: { value: new THREE.Color() },
    uPat: { value: new THREE.Vector4() }, uPatCol: { value: new THREE.Color() }, uPatCol2: { value: new THREE.Color() }, uNum: { value: new THREE.Vector4() }, uInk: { value: new THREE.Vector4() }, uZinc: { value: new THREE.Vector4() }, uFace: { value: new THREE.Vector4() },
    uDetail: { value: detailTexture() }, uAtlas: { value: atlasTexture() }, uFlash: { value: 0 }, uBare: { value: 0 }, uFar: { value: 0 }, uLip: { value: new THREE.Color() }, uSleeve: { value: 0.18 }, /* skin that is under cloth: see VERT_UNDER */
    uBrow: { value: new THREE.Vector4(1, 0, 1, 0) }, uBrowCol: { value: new THREE.Color() }, uBeard: { value: new THREE.Vector4() }, uEyeK: { value: new THREE.Vector4(...EYE_K) }, uLid: { value: new THREE.Vector4(0, 0, 0.5, 0.4) },
    uFxTex: { value: null as THREE.Texture | null }, uFx: { value: new Float32Array(NX) }, uFxK: { value: new THREE.Vector3(1, 1, 0) }, uEyeC: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uFolds: { value: foldTexture() }, uPullA: { value: new THREE.Vector4() }, uPullL: { value: new THREE.Vector4() }, uPullB: { value: new THREE.Vector4(0, 0, 0, 1) }, uHeadY: { value: 1 }, uFoldK: { value: new THREE.Vector2(0.022, 0.02) }, /* how deep a shirt creases, and the legs */
  };
  /** The face this look is drawn on. */
  wear(p: Person | null) { if (!p) { this.u.uFx.value.fill(0); return; } const t = slots(); this.u.uFxTex.value = t.tex; this.u.uFxK.value.set(p.k, t.rows, 0); this.u.uEyeC.value = p.eyes; this.u.uHeadY.value = p.eyes[0].y / 1.6946; }
  private set(m: MatName, hex: string, rough: number, kind: number, metal = 0, sheen = 0, mul = 1) { const i = MAT[m] * 4; col.set(hex).multiplyScalar(mul); this.a.set([col.r, col.g, col.b, 1], i); this.b.set([rough, metal, sheen, kind], i); }
  apply(l: Appearance, kit: Kit | null) {
    const K = KIND, keeper = l.species === 'dave', use = l.useKit && !!kit && !keeper /* a goalkeeper wears his own colour; the trim says whose he is */, top = use ? kit!.primary : l.topColor, top2 = use ? kit!.secondary : keeper && kit ? kit.primary : l.topColor2, accent = use ? kit!.accent : top2, sock = use ? kit!.primary : l.sockColor, bottom = use ? kit!.secondary : l.bottomColor, hatC = use ? kit!.accent : l.topColor2;
    for (let i = 0; i < NMAT; i++) { this.a.set([0.5, 0.5, 0.5, 1], i * 4); this.b.set([0.7, 0, 0, 0], i * 4); }
    this.set('skin', l.skin, 0.5, K.skin); this.set('lid', l.skin, 0.46, K.lid); this.set('nail', l.skin, 0.3, K.plain); this.set('mouth', '#4a1414', 0.4, K.mouth); this.set('teeth', '#e9e2d3', 0.2, K.plain); this.set('lash', '#120d0a', 0.5, K.lash); this.set('eye', '#efeae2', 0.07, K.eye);
    this.set('hair', l.hairColor, 0.5, K.hair, 0, 0.3); this.set('strand', l.hairColor, 0.7, K.fur, 0, 0.25); this.set('beard', l.hairColor, 0.7, K.fur, 0, 0.2, 1.1); this.set('coil', l.hairColor, 0.92, K.coil, 0, 1); this.set('brow', l.hairColor, 0.75, K.plain, 0, 0.1, 0.62);
    const fab: Record<string, [number, number, number]> = { tee: [K.knit, 0.9, 0.25], oversize: [K.knit, 0.93, 0.25], jersey: [K.mesh, 0.64, 0.4], longsleeve: [K.mesh, 0.64, 0.4], singlet: [K.mesh, 0.64, 0.36], hoodie: [K.fleece, 0.95, 0.5], crophoodie: [K.fleece, 0.95, 0.5], bomber: [K.nylon, 0.6, 0.3], puffer: [K.nylon, 0.46, 0.2], swanny: [K.wool, 0.95, 0.7], track: [K.nylon, 0.74, 0.5], hivis: [K.mesh, 0.7, 0.15] };
    const [tk, tr, ts] = fab[l.top] ?? fab.tee; this.set('top', top, tr, tk, 0, ts); this.set('sleeve', l.top === 'hivis' || l.top === 'puffer' ? '#4b525c' : top, l.top === 'puffer' || l.top === 'hivis' ? 0.9 : tr, l.top === 'hivis' || l.top === 'puffer' ? K.fleece : tk, 0, ts);
    this.set('top2', top2, tr, tk, 0, ts); this.set('topRib', l.top === 'bomber' || l.top === 'jersey' || l.top === 'longsleeve' || l.top === 'track' ? top2 : top, 0.88, K.rib, 0, 0.4, l.top === 'jersey' || l.top === 'longsleeve' || l.top === 'bomber' || l.top === 'track' ? 1 : 0.86); this.set('topTrim', accent, 0.7, K.nylon, 0, 0.2); this.set('inner', l.top === 'bomber' ? '#e8641c' : top, 0.85, K.nylon, 0, 0.2, l.top === 'bomber' ? 1 : 0.72); this.set('string', '#efe9da', 0.8, K.rib); this.set('metal', '#c9ccd0', 0.24, K.plain, 1); this.set('zip', '#8d9095', 0.32, K.plain, 0.9);
    const bf: Record<string, [number, number]> = { jeans: [K.denim, 0.88], cargo: [K.denim, 0.9], joggers: [K.fleece, 0.94], track: [K.nylon, 0.74], stubbies: [K.denim, 0.85], shorts: [K.nylon, 0.6], longshorts: [K.mesh, 0.74], leggings: [K.knit, 0.62] }, [bk, br] = bf[l.bottom] ?? bf.shorts;
    this.set('bottom', bottom, br, bk, 0, 0.3); this.set('bottomRib', bottom, 0.9, l.bottom === 'jeans' ? K.denim : K.rib, 0, 0.3, l.bottom === 'jeans' ? 1.7 : 0.82); // turned-up denim shows its pale side
    this.set('bottomTrim', use ? kit!.accent : l.topColor2, 0.7, K.nylon, 0, 0.2); this.set('legging', '#22242a', 0.55, K.knit, 0, 0.35);
    this.set('sock', sock, 0.9, K.rib, 0, 0.4); this.set('sock2', use || keeper ? accent : l.shoeColor2, 0.9, K.rib, 0, 0.4);
    const rub = l.shoes === 'gumboot' || l.shoes === 'jandal', lea = l.shoes === 'workboot' || l.shoes === 'hitop';
    this.set('shoe', l.shoeColor, rub ? 0.3 : lea ? 0.46 : 0.62, rub ? K.rubber : lea ? K.leather : K.nylon, 0, 0.1); this.set('shoe2', l.shoeColor2, rub ? 0.4 : 0.42, rub ? K.rubber : K.leather, 0, 0.1);
    this.set('sole', l.shoes === 'futsal' ? '#b9824a' : l.shoes === 'workboot' ? '#2a2521' : l.shoes === 'gumboot' ? l.shoeColor2 : '#ece8dd', 0.7, K.rubber); this.set('sole2', l.shoes === 'jandal' ? l.shoeColor : l.shoeColor2, 0.6, K.rubber); this.set('lace', l.shoes === 'workboot' ? '#d8b04a' : '#f4f0e6', 0.85, K.rib);
    const hk = l.hat === 'beanie' || l.hat === 'pompom' ? K.chunky : l.hat === 'flatcap' ? K.wool : l.hat === 'headband' ? K.rib : l.hat === 'headphones' || l.hat === 'roadcone' ? K.plain : K.denim;
    this.set('hat', l.hat === 'roadcone' ? '#ff5a14' : l.hat === 'flatcap' ? '#6d6251' : l.hat === 'headphones' ? '#23252a' : hatC, l.hat === 'roadcone' ? 0.42 : l.hat === 'headphones' ? 0.35 : 0.88, hk, 0, 0.4); this.set('hat2', l.hat === 'roadcone' ? '#f5f5f0' : use ? kit!.primary : l.topColor, l.hat === 'roadcone' ? 0.5 : 0.85, l.hat === 'roadcone' || l.hat === 'headphones' ? K.plain : hk, 0, 0.4);
    this.set('frame', l.glasses === 'round' ? '#b98a3c' : l.glasses === 'goggles' ? l.shoeColor2 : '#1a1b1f', l.glasses === 'round' ? 0.25 : 0.28, K.plain, l.glasses === 'round' ? 1 : 0); this.set('lens', l.glasses === 'wrap' ? '#e0651c' : l.glasses === 'goggles' ? '#6fa8bd' : l.glasses === 'shades' ? '#101216' : '#c8d6dc', 0.05, K.plain, l.glasses === 'wrap' ? 0.85 : 0.1);
    this.set('mask', l.mask === 'bandana' ? accent : '#7fb2c8', 0.88, K.knit, 0, 0.3); this.set('wrist', l.wrist === 'watch' ? '#1c1e22' : l.wrist === 'beads' ? '#7a4a24' : l.wrist === 'tape' ? '#f2efe6' : accent, l.wrist === 'watch' ? 0.35 : 0.85, l.wrist === 'watch' || l.wrist === 'beads' ? K.plain : l.wrist === 'tape' ? K.knit : K.rib, 0, 0.3);
    this.set('neck', l.neck === 'chain' ? '#e2b04a' : l.neck === 'whistle' ? '#c9ccd0' : l.neck === 'scarf' ? '#c23b2e' : '#3a2a1c', l.neck === 'scarf' ? 0.95 : l.neck === 'cord' ? 0.8 : 0.22, l.neck === 'scarf' ? K.chunky : K.plain, l.neck === 'chain' || l.neck === 'whistle' ? 1 : 0, l.neck === 'scarf' ? 0.5 : 0);
    this.set('black', '#17181c', l.top === 'tails' ? 0.66 : 0.8, K.knit, 0, 0.35); this.set('white', '#f3f0e8', 0.72, K.knit, 0, 0.2); this.set('glove', '#f1ede2', 0.6, K.leather); this.set('china', '#fbfaf5', 0.12, K.plain); this.set('tea', '#8a4a1c', 0.1, K.plain); this.set('reflect', '#cfd3d6', 0.35, K.reflect, 0.3);
    if (l.species === 'crab') { this.set('top2', kit?.primary ?? '#19a7a0', 0.85, K.rib, 0, 0.4); this.set('black', '#2b1512', 0.5, K.plain); this.set('shell', l.skin, 0.34, K.shell, 0, 0.12); this.set('shell2', '#ffc58f', 0.42, K.shell, 0, 0.15); this.set('eye', '#f6f3ee', 0.06, K.eye); }
    const u = this.u, crab = l.species === 'crab', sex = sexOf(l); u.uBare.value = crab ? 1 : 0; u.uLip.value.set(l.skin); u.uLip.value.setRGB(u.uLip.value.r * 0.6, u.uLip.value.g * 0.32, u.uLip.value.b * 0.32); u.uSleeve.value = l.top === 'singlet' ? -1 : l.top === 'tee' || l.top === 'jersey' ? 0.18 : l.top === 'oversize' ? 0.25 : 0.5; if (crab) u.uEyeK.value.set(0.6, 0.27, 0, 1); else u.uEyeK.value.set(...EYE_K);
    u.uFoldK.value.set(({ jersey: 0.04, longsleeve: 0.038, singlet: 0.034, tee: 0.03, puffer: 0, swanny: 0.016, bomber: 0.022 } as Record<string, number>)[l.top] ?? 0.026, l.bottom === 'shorts' || l.bottom === 'longshorts' ? 0.036 : l.bottom === 'jeans' ? 0.018 : 0.024); u.uHair.value.set(l.hairColor); u.uTip.value.set(l.hairTip); u.uIris.value.set(l.eyeColor ?? '#4a2c17');
    u.uScalp.value.set(...scalpOf(l)); u.uBrow.value.set(...browOf(l, sex)); u.uBeard.value.set(...beardOf(l, sex)); u.uBrowCol.value.set(l.hairColor).lerp(col.set('#1c120c'), 0.45).multiplyScalar(0.8);
    u.uPat.value.set(PATTERN_ID[use ? kit!.pattern : l.topPattern] ?? 0, l.top === 'swanny' ? 1 : 0, TATTOO_ID[l.tattoo] ?? 0, l.bottom === 'track' ? 1 : 0); u.uPatCol.value.set(top2); u.uPatCol2.value.set(accent);
    const numbered = ['jersey', 'longsleeve', 'singlet'].includes(l.top) || use && (l.top === 'tee' || l.top === 'oversize'), y = l.number > 9 ? 1 : 0;
    u.uNum.value.set(l.number % 10, Math.floor(l.number / 10) % 10, y, numbered ? 1 : 0); const kitted = l.top === 'jersey' || l.top === 'longsleeve' || l.top === 'singlet'; u.uInk.value.set((use ? kit!.crest : l.number) % 8, kitted ? 1 : 0, 0, u.uPat.value.x > 0 ? 1 : 0);
    // Numbers must be readable on any shirt: use whichever ink contrasts more with the base.
    const lum = (c: THREE.Color) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, base = lum(col.set(top)), alt = lum(u.uPatCol.value); u.uInk.value.z = u.uPat.value.x > 0 ? (Math.max(alt, base) > 0.4 ? 1 : 2) : Math.abs(alt - base) > 0.16 ? 0 : base > 0.3 ? 1 : 2;
    col.set(l.skin); const sl = 0.3 * col.r + 0.59 * col.g + 0.11 * col.b; u.uFace.value.set(l.freckles ?? 0, l.age ?? 0, sex === 'f' ? 1 : 0, THREE.MathUtils.smoothstep(sl, 0.08, 0.5));
    u.uZinc.value.set(l.mask === 'zinc' ? 1 : 0, 0, 0, 0);
  }
}

const VERT_PARS = /* glsl */`
attribute vec3 aBind; attribute vec4 aAO; attribute vec4 aMat;
uniform vec4 uPalA[${NMAT}]; uniform vec4 uPalB[${NMAT}];
varying vec3 vBind, vRest; varying vec4 vPaint; varying vec3 vBN; flat varying vec4 vPalA; flat varying vec4 vPalB; flat varying float vMat; varying vec3 vStrand, vGrow, vRound; varying vec4 vHead;
${VERT_FX_PARS(NX)}${VERT_DIR}uniform float uBare, uSleeve, uFar, uHeadY;
`;
const VERT = /* glsl */`
int mid = int(aMat.x + .5); vPalA = uPalA[mid]; vPalB = uPalB[mid]; vMat = aMat.x; vBind = aBind; vRest = position; vPaint = vec4(aMat.yzw / 248., clamp(aAO.w * 1.03, 0., 1.)); vBN = normal; vStrand = vec3(0., 1., 0.); vGrow = vec3(0., -1., 0.); if (aFx.y > .5) vGrow = strandDir(aFx.y); vRound = vec3(0., 1., 0.); vHead = vec4(0.);
`;
/** Whatever is worn beneath a shirt or a trouser hem is drawn a little further away, so a swinging hem never lets it through. */
const VERT_UNDER = /* glsl */`
#ifndef CRAB_FLAT
  float back = aMat.x > ${MAT.bottom - 0.5} && aMat.x < ${MAT.sock2 + 0.5} && aMat.w > .5 ? .055 * aMat.w / 248. : 0.;
  if ((abs(aMat.x - ${MAT.sleeve}.) < .5 || abs(aMat.x - ${MAT.black}.) < .5) && aMat.w > .5 && uBare < .5) back = .03 * aMat.w / 248.;
  if (aMat.x < .5 && aFx.y < .5 && uBare < .5) { float X = abs(aBind.x), a = (X - .212) * .6616 - (aBind.y - 1.4419) * .7498; if (aBind.y > .64 && aBind.y < .95 && X < .27 || a < uSleeve && aBind.y > 1.1 && aBind.y < 1.54 && X > .085) back = max(.022, .06 * smoothstep(uSleeve - .03, uSleeve - .08, a)); if (uFar > 1.5 && aBind.y > 1.2 && aBind.y < 1.5) back = .035; } // coarse skin and coarse cloth cross without it
  if (aMat.x > ${MAT.mouth - 0.5} && aMat.x < ${MAT.mouth + 0.5}) back = .007; // the bag of the mouth never shows through a stretched cheek
  if (back > 0.) { float zv = mvPosition.z - back; gl_Position.z = (projectionMatrix[2][2] * zv + projectionMatrix[3][2]) / -zv * gl_Position.w; }
#endif
`;
/** Which way hair runs; it has to turn with the head. */
const VERT_STRAND = /* glsl */`
#ifdef USE_SKINNING
  if (aFx.y > .5) { vStrand = normalMatrix * (mat3(skinMatrix) * strandDir(aFx.y)); vec3 hc = (bindMatrix * vec4(position, 1.)).xyz - vec3(0., 1.69 * uHeadY, .02); vRound = normalMatrix * (mat3(skinMatrix) * hc); vHead = vec4(hc, smoothstep(.165, .135, length(hc)) * smoothstep(-.11, -.06, hc.y)); }
#endif
`;
const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uDetail; uniform sampler2D uAtlas; uniform vec3 uLip, uHair, uTip, uIris, uPatCol, uPatCol2; uniform vec4 uScalp, uPat, uNum, uInk, uZinc; uniform float uFlash; uniform float uFx[${NX}];
/** Between resting lips there is only shadow. */
float mouthGap() { return clamp((uFx[${FX.open}] + uFx[${FX.snarl}] + uFx[${FX.stretch}] + uFx[${FX.part}] + .5 * uFx[${FX.smileL}]) * 5. - .25, .03, 1.); }

varying vec3 vBind, vRest; varying vec4 vPaint; varying vec3 vBN; flat varying vec4 vPalA; flat varying vec4 vPalB; flat varying float vMat;
float gSSS = 0., gFuzz = 0., gHair = 0., gDark = 1.; vec3 gStrand = vec3(0.); ${HAIR_GLOBALS}varying vec3 vGrow, vRound; varying vec4 vHead;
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
  if (m > ${MAT.sleeve - 0.5} && m < ${MAT.sleeve + 0.5}) { vec3 q = vec3(X, b.yz) - vec3(.388, 1.242, .018), D = vec3(.5024, -.4807, .7192); float s = dot(q, D); if (s > 0. && X > .3) return vec2(atan(dot(q, vec3(-.690, -.723, 0.)), abs(dot(q, vec3(.520, -.496, -.695))) + .002) * .06, .266 + s);
    vec2 p = vec2(X - .212, b.y - 1.4419); return vec2(atan(dot(p, vec2(-.7498, -.6616)), abs(b.z - .012) + .002) * .078, dot(p, vec2(.6616, -.7498))); }
  if (m > ${MAT.bottom - 0.5} && m < ${MAT.sock2 + 0.5} && b.y < .93) return vec2(atan(X - mix(.2, .104, smoothstep(.15, .95, b.y)), abs(b.z - .012)) * .08, b.y);
  return vec2(atan(b.x, abs(b.z - .022) + .002) * .165, b.y - .8 * abs(b.z - .022) * smoothstep(1.2, 1.45, b.y));
}
float det(vec2 uv, float layer) { return texture(uDetail, vec3(uv, layer)).r; }
/** Bump from a tiling height layer; returns the height for tinting. A weave finer than about two pixels a thread is only shimmer, so it settles to its own average first. */
float bumpBy(inout vec3 n, vec2 uv, float layer, float amt, float threads) {
  vec2 dx = dFdx(uv), dy = dFdy(uv); float seen = 1. - smoothstep(.16, .42, max(length(dx), length(dy)) * threads), flat0 = textureLod(uDetail, vec3(uv, layer), 7.).r; if (seen <= 0.) return flat0; float h0 = textureGrad(uDetail, vec3(uv, layer), dx, dy).r;
#ifdef DETAIL_BUMP
  float hx = textureGrad(uDetail, vec3(uv + dx, layer), dx, dy).r - h0, hy = textureGrad(uDetail, vec3(uv + dy, layer), dx, dy).r - h0;
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px); float d = dot(px, r1) * faceDirectionG;
  vec3 g = sign(d) * (hx * r1 + hy * r2) * amt * seen, m = abs(d) * n - g; float l = dot(m, m); if (l > 1e-30) n = m * inversesqrt(l);
#endif
  return mix(flat0, h0, seen);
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
  float sw = (fwidth(b.x) + fwidth(b.y)) * .5 + 1e-5; // the sash changes sides at the seam, so its own fwidth would jump there
  if (id < 3.5) return sleeve ? c : mix(c, uPatCol, smoothstep(-sw, sw, .052 - abs((b.x * (b.z > 0. ? 1. : -1.) + (b.y - 1.2) * .78) * .79)));
  if (id < 4.5) return mix(c, uPatCol, aastep(0., b.x));
  if (id < 5.5) { vec2 q = fl / .13; float e = band(q.x, .5), g = band(q.y + .25, .5); return mix(c, uPatCol, abs(e - g)); }
  if (id < 6.5) { float t = sleeve ? smoothstep(-.72, -.5, a) : 1. - smoothstep(.98, 1.28, b.y); vec2 q = fl * 62.; q = mat2(.7071, .7071, -.7071, .7071) * q; float r = length(fract(q) - .5); return mix(c, uPatCol, aastep(0., t * .78 - r)); }
  float s = vn2((fl + vec2(b.z < 0. ? 3.1 : 0., 0.)) * 15.) * .72 + vn2(fl * 42.) * .28; c = mix(c, uPatCol, aastep(.56, s)); return mix(c, uPatCol2, aastep(.7, s));
}
float lumOf(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
vec3 printed(vec3 c, vec3 b, vec3 n) {
  bool back = b.z < .02;
  if (uNum.w > .5 && abs(b.x) < .19) {
    // As on a real kit: twenty-two centimetres on the back from just under the shoulder blades' top, ten in the middle of the chest.
    vec3 ink = uInk.z < .5 ? uPatCol : uInk.z < 1.5 ? vec3(.012) : vec3(.88), edge = lumOf(ink) > .25 ? vec3(.012) : vec3(.88); float hh = back ? .232 : .108;
    vec2 p = back ? vec2(-b.x, 1.402 - b.y) : vec2(b.x, 1.338 - b.y); p /= vec2(hh * .667, hh); vec4 d = uNum.z > .5 ? digit(uNum.y, p + vec2(.92, 0.)) + digit(uNum.x, p + vec2(.08, 0.)) : digit(uNum.x, p + vec2(.5, 0.));
    c = mix(c, edge, clamp(d.g, 0., 1.) * uInk.w); c = mix(c, ink, clamp(d.r, 0., 1.));
  }
  if (uInk.y > .5 && !back) {
    vec2 p = vec2(b.x - .084, 1.392 - b.y) / .074 + .5; // crest over the heart: a dark or pale border, the field, and the badge in whichever ink shows on it
    if (p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) { vec2 q = vec2((uInk.x + p.x) * .125, .75 + p.y * .25); vec4 d = textureGrad(uAtlas, q, dFdx(p) * vec2(.125, .25), dFdy(p) * vec2(.125, .25)); float lc = lumOf(c), lf = lumOf(uPatCol2); vec3 field = abs(lf - lc) > .07 ? uPatCol2 : lc > .25 ? vec3(.02, .03, .06) : vec3(.8, .77, .68), ink = lumOf(field) > .22 ? vec3(.015, .02, .035) : vec3(.86, .83, .74); c = mix(c, ink, d.b); c = mix(c, field, d.g); c = mix(c, ink, d.r); }
    vec2 m = vec2(b.x + .084, 1.392 - b.y) / vec2(.034, .051) + .5; vec3 mk = uInk.z < .5 ? uPatCol : uInk.z < 1.5 ? vec3(.012) : vec3(.88); c = mix(c, mk, clamp(digit(10., m).r, 0., 1.)); // maker's mark
  }
  return c;
}
${FOLD_PARS}uniform vec2 uFoldK;
${SKIN_PARS}${HAIR_PARS}
float tattoo(vec3 b) {
  float X = abs(b.x); if (X < .2 || b.y > 1.42 || b.y < 1.05 || uPat.z < .5) return 0.;
  // Down the arm from the shoulder, round the bend of the elbow, and round the limb.
  vec3 q0 = vec3(X, b.yz) - vec3(.388, 1.242, .018), D = vec3(.502, -.479, .720), v1 = vec3(-.690, -.723, 0.); float s = dot(q0, D), up = dot(q0, vec3(.6616, -.7498, 0.)); bool fore = s > 0.; if (s > .27) return 0.;
  float a = fore ? .23 + s * .87 : .23 + min(up, 0.) * .87, w = fore ? atan(dot(q0, cross(D, v1)), dot(q0, v1)) * .045 : atan(q0.z, dot(q0, vec3(-.7498, -.6616, 0.))) * .045, id = uPat.z; bool left = b.x > 0.;
  if (id < 1.5) return left ? max(aastep(.0, .009 - abs(a - .33)), aastep(0., .0045 - abs(a - .355))) : 0.;
  if (id < 2.5) return left ? 0. : aastep(0., .006 - abs(a - .36 - .02 * (abs(fract(w * 24.) - .5) * 4. - 1.))) + aastep(0., .003 - abs(a - .395 - .02 * (abs(fract(w * 24.) - .5) * 4. - 1.)));
  if (id < 3.5) { vec2 q = vec2(w, a) * 85.; return left && a > .28 && a < .45 ? aastep(0., mix(.42, .12, (a - .28) / .17) - length(fract(q) - .5)) : 0.; }
  if (id < 4.5) { float r = (a - .1) / .04; if (a < .1 || a > .46) return 0.; float t = fract(r), e = abs(fract(w * 21. + floor(r) * .5) - .5) * 2.; return left ? aastep(0., (1. - t) * .9 - e) * aastep(.12, t + .2) : 0.; }
  if (id < 5.5) { vec2 q = vec2(w, a) * 55., i = floor(q), g = fract(q) - .5; if (a < .08 || a > .46 || left) return 0.; float k = h21(i), l = k < .4 ? abs(g.x) : k < .75 ? abs(g.y) : length(g) - .22; return aastep(0., .09 - abs(l)); }
  vec2 q = vec2(w * 40., a * 40.); return a > .2 && a < .325 && !left ? abs(step(.5, fract(q.x)) - step(.5, fract(q.y))) : 0.;
}
`.replaceAll('faceDirectionG', '1.');
const FRAG_SURFACE = /* glsl */`
vec3 alb = vPalA.rgb; float kind = vPalB.w, ao = clamp(vPaint.w, 0., 1.), rgh = vPalB.x, mtl = vPalB.y, gloss = 0.; gFuzz = vPalB.z;
vec3 bnrm = normalize(vBN + vec3(0., 0., 1e-6)); vec2 suv = surfUV(vBind, bnrm); bool isSleeve = vMat > ${MAT.sleeve - 0.5} && vMat < ${MAT.sleeve + 0.5};
if (kind < 1.5 && kind > .5 || kind > 13.5 && kind < 14.5) {
${SKIN}${CLIPPED}  float tt = clamp(tattoo(b), 0., 1.); alb = mix(alb, mix(vec3(.02, .035, .05), alb, .14), tt * .9);
} else if (kind < 2.5 && kind > 1.5) { // hair: paint = (clump shade, along, across)
${HAIR}} else if (kind < 3.5 && kind > 2.5) {
${EYEBALL}} else if (kind > 12.5 && kind < 13.5) {${MOUTH}float gap = mouthGap(); alb = mix(uLip, alb, smoothstep(.03, .2, gap)); gDark = mix(.55, gDark, smoothstep(.03, .2, gap)); gEmit = alb * .2 * vPaint.x * mouthGap();} else if (kind > 18.5 && kind < 19.5) {${LASH}} else if (kind > 19.5) {${FUR}}
else if (vMat > ${MAT.teeth - 0.5} && vMat < ${MAT.teeth + 0.5}) { ${TEETH} float gap = mouthGap(); ao *= gap; alb *= gap; gEmit = alb * .08 * ao; }
else if (kind > 15.5 && kind < 16.5) {${COIL}}
else {
  float h = .5; bool cloth = kind > 3.5 && kind < 7.5 || kind > 8.5 && kind < 9.5 || kind > 16.5, shoe = vMat > ${MAT.shoe - 0.5} && vMat < ${MAT.lace + 0.5}; if (cloth && !shoe) suv = clothUV(vBind, vMat);
  bool shirt = vMat > ${MAT.top - 0.5} && vMat < ${MAT.top2 + 0.5} || isSleeve, legs = vMat > ${MAT.bottom - 0.5} && vMat < ${MAT.bottom + 0.5}; float cr = 0.;
  if (cloth && (shirt || legs)) { float keep = smoothstep(.004, .03, vPaint.x * .062); cr = folds(normal, shirt && !isSleeve ? vec2(suv.x, vBind.y) : suv, vMat, vBind, (legs ? uFoldK.y : uFoldK.x) * mix(.35, 1., keep)); }
  if (kind > 3.5 && kind < 4.5) h = bumpBy(normal, suv * 34., 0., .0003, 18.); else if (kind > 4.5 && kind < 5.5) h = bumpBy(normal, suv * vec2(46., 46.), 1., .00042, 8.); else if (kind > 5.5 && kind < 6.5) h = bumpBy(normal, suv * 22., 2., .0006, 24.);
  else if (kind > 6.5 && kind < 7.5) h = bumpBy(normal, suv * 13., 3., .0022, 14.); else if (kind > 7.5 && kind < 8.5) h = bumpBy(normal, suv * 17., 4., .0005, 18.); else if (kind > 8.5 && kind < 9.5) h = bumpBy(normal, suv * 9., 6., .00028, 10.); else if (kind > 10.5 && kind < 11.5) h = bumpBy(normal, suv * 13., 8., .0042, 6.); else if (kind > 17.5) h = bumpBy(normal, suv * 15., 12., .0011, 26.); else if (kind > 16.5) h = bumpBy(normal, suv * 62., 11., .00006, 9.);
  else if (kind > 11.5 && kind < 12.5) h = bumpBy(normal, suv * 9., 9., .00042, 9.);
  if (vMat > ${MAT.top - 0.5} && vMat < ${MAT.top + 0.5} || isSleeve) { alb = patterned(alb, vBind, isSleeve, suv); if (!isSleeve) alb = printed(alb, vBind, bnrm); }
  if (kind > 5.5 && kind < 6.5) alb *= .74 + .5 * h; else if (kind > 6.5 && kind < 7.5) alb *= .8 + .4 * h; else if (kind > 10.5 && kind < 11.5) alb *= .6 + .6 * h; else if (kind > 4.5 && kind < 5.5) alb *= .84 + .22 * h; else if (kind > 3.5 && kind < 4.5) alb *= .92 + .13 * h;
  if (kind > 11.5 && kind < 12.5) { alb = mix(alb, alb * vec3(.62, .3, .22), vPaint.x * .8); alb = mix(alb, vec3(1., .74, .5), vPaint.y * .75); alb = mix(alb, vec3(.95, .13, .12), .55 * exp(-pow(length(vec2(abs(vBind.x) - .19, (vBind.y - 1.215) * 1.35)) / .036, 2.)) * step(.05, vBind.z)); alb *= .94 + .1 * h; gSSS = .35; float cave = smoothstep(.35, .75, vPaint.z); alb *= 1. - cave; gDark = 1. - .96 * cave; }
  if (kind > 16.5 && kind < 17.5) alb *= .92 + .085 * h; else if (kind > 17.5) alb *= .86 + .24 * h;
  if (vMat > ${MAT.top - 0.5} && vMat < ${MAT.top2 + 0.5} || isSleeve || vMat > ${MAT.bottom - 0.5} && vMat < ${MAT.bottom + 0.5}) {
    // Seams and hems, from the distances baked into the cloth: a pressed line, and thread beside it.
    float ed = vPaint.x * .062, sd = vPaint.y * .031, w = min(fwidth(suv.x) + fwidth(suv.y), .004), nearby = 1. - smoothstep(.0012, .003, w), jean = step(5.5, kind) * step(kind, 6.5), run = abs(dFdx(sd)) + abs(dFdy(sd)) + 1e-6;
    float dash = smoothstep(.2, .35, abs(fract((suv.x + suv.y) * 230.) - .5) + .12), t = 0.;
    t = max(t, 1. - smoothstep(.0004, .0004 + max(w, .0005), abs(ed - .0135))); t = max(t, 1. - smoothstep(.0004, .0004 + max(w, .0005), abs(sd - .0035))); if (jean > .5) t = max(t, 1. - smoothstep(.0004, .0004 + max(w, .0005), abs(sd - .0085)));
    float press = (1. - smoothstep(.0006, .0016 + w, sd)) * step(run, .02); alb *= 1. - .2 * press;
    alb = mix(alb, jean > .5 ? vec3(.62, .3, .09) : alb * .62 + .035, t * dash * nearby * (jean > .5 ? .85 : .6));
    if (jean > .5 && vMat > ${MAT.bottom - 0.5}) { float fade = smoothstep(.0, .07, vBind.z) * smoothstep(.36, .5, vBind.y) * smoothstep(.88, .72, vBind.y) * (.75 + .5 * vn2(vBind.xy * vec2(22., 60.))); alb = mix(alb, alb * 1.5 + .03, fade * .55); }
  }
  if (kind > 14.5 && kind < 15.5) gloss = .35;
  // Light does not get into a crease, and thin cloth glows a little along its crest.
  alb *= 1. + clamp(cr, -1., 1.) * (cr < 0. ? .46 : .12); ao *= 1. - .3 * clamp(-cr, 0., 1.);
  rgh = clamp(rgh + (h - .5) * .08, .04, 1.);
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
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <uv_vertex>', '#include <uv_vertex>\n' + VERT).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + VERT_FX_NOR(NX)).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_FX_POS(NX, MAT.lash)).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_UNDER).replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n' + VERT_STRAND);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', /* glsl */`
        // Light bleeding past the terminator, red furthest: cheap subsurface.
        float wrapNL = dot( geometryNormal, directLight.direction ); vec3 wr = vec3( .42, .25, .19 ) * gSSS * ( .5 + 1.1 * material.diffuseColor.g ) + .5 * gCoil + .22 * gHair;
        vec3 soft = clamp( ( wrapNL + wr ) / ( 1. + wr ), 0., 1. ); soft = mix( vec3( dotNL ), soft * soft * ( 3. - 2. * soft ) * .35 + soft * .65, step( .01, gSSS + gCoil + gHair ) );
        reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF * ( 1.0 - F );
${HAIR_LIGHT}`))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 1.;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <normal_fragment_maps>', FRAG_SURFACE + `roughnessFactor = rgh; metalnessFactor = mtl; gStrand = normalize(vStrand + 1e-5);`)
      .replace('#include <aomap_fragment>', /* glsl */`
        { vec3 aoc = gSSS > .5 ? pow( vec3( ao ), vec3( .82, 1.08, 1.14 ) ) : vec3( ao ); reflectedLight.indirectDiffuse *= aoc; float nv = saturate( dot( normal, geometryViewDir ) ); reflectedLight.indirectSpecular *= mix( ao * ao, 1., .15 ) * gSpec; reflectedLight.directSpecular *= gHair > .5 ? 1. : gSpec;
          // Fibre fuzz and skin down catch light at grazing angles.
          float rim = pow( 1. - nv, 3. ); reflectedLight.indirectDiffuse += rim * gFuzz * ( reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .6 ) * 1.6; if ( gSSS > .5 ) reflectedLight.indirectDiffuse *= 1.28 + rim * vec3( .55, .2, .12 ); }`)
      .replace('#include <opaque_fragment>', `outgoingLight = outgoingLight * gDark + gloss * diffuseColor.rgb * .5 + gEmit; if ( gSSS > .5 ) { // skin keeps its shape in strong light: the brightest third is folded down, hue and all, and the shine with it
          float top = max( max( outgoingLight.r, outgoingLight.g ), outgoingLight.b ), knee = .5; if ( top > knee ) outgoingLight *= ( knee + ( 1. - exp( - ( top - knee ) * 1.15 ) ) * .52 ) / top; }
        outgoingLight = mix(outgoingLight, vec3(1.), uFlash);
#include <opaque_fragment>`);
  };
  return m;
}
