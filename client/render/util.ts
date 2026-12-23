// Small shared helpers: seeded randomness, canvas textures and the uniforms every stage shader reads.
import * as THREE from 'three';

/** Deterministic so every client (and every screenshot) sees the same set. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(f, {
    r: (lo: number, hi: number) => lo + f() * (hi - lo),
    i: (n: number) => (f() * n) | 0,
    pick: <T>(l: readonly T[]) => l[(f() * l.length) | 0],
    chance: (p: number) => f() < p,
  });
}
export type Rng = ReturnType<typeof rng>;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const DISPLAY = '"League Gothic", Impact, "Arial Narrow", sans-serif';

export type Ctx = CanvasRenderingContext2D;
export function canvas(w: number, h: number, draw?: (c: Ctx, w: number, h: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!; draw?.(x, w, h); return c;
}
export function texOf(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/** Height (red channel) to tangent-space normals, wrapping at the edges. */
export function normalPixels(c: HTMLCanvasElement, strength: number) {
  const w = c.width, h = c.height, s = c.getContext('2d')!.getImageData(0, 0, w, h).data, o = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = (x: number, y: number) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    const dx = (at(i - 1, j) - at(i + 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
    o[k] = (dx * l * .5 + .5) * 255; o[k + 1] = (dy * l * .5 + .5) * 255; o[k + 2] = (l * .5 + .5) * 255; o[k + 3] = s[k];
  }
  return o;
}
export const normalTex = (c: HTMLCanvasElement, strength: number) => texOf(canvas(c.width, c.height, x => x.putImageData(new ImageData(normalPixels(c, strength), c.width, c.height), 0, 0)), false);

/** Tileable value noise: R broad fbm, G fine fbm, B cellular-ish blotches, A white. Every shader's source of dirt. */
let noise: THREE.DataTexture | null = null;
export function noiseTex() {
  if (noise) return noise;
  const N = 256, r = rng(7), d = new Uint8Array(N * N * 4);
  const lat = (n: number) => { const g = Float32Array.from({ length: n * n }, () => r()); return (u: number, v: number) => { const x = u * n, y = v * n, i = x | 0, j = y | 0; let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (p: number, s: number) => g[(s % n) * n + (p % n)]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); }; };
  const oct = [4, 8, 16, 32, 64, 128].map(lat);
  const pts = Array.from({ length: 40 }, () => [r(), r()]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, k = (j * N + i) * 4; let m = 9;
    for (const [a, b] of pts) { const dx = Math.abs(a - u), dy = Math.abs(b - v); m = Math.min(m, Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy))); }
    d[k] = clamp((oct[0](u, v) * .5 + oct[1](u, v) * .27 + oct[2](u, v) * .15 + oct[3](u, v) * .08) * 1.5 - .25) * 255;
    d[k + 1] = clamp((oct[2](u, v) * .4 + oct[3](u, v) * .3 + oct[4](u, v) * .2 + oct[5](u, v) * .1) * 1.5 - .25) * 255;
    d[k + 2] = clamp(m * 7) * 255; d[k + 3] = r() * 255;
  }
  noise = new THREE.DataTexture(d, N, N); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.anisotropy = 4; noise.needsUpdate = true;
  return noise;
}

/** Uniforms shared by every stage shader. One object, so a change reaches all of them. */
/** Per footballer: how far the drawn body is from where the game has it, x then z. Written once a frame, read by painted shadows. */
export const DRIFT = new Float32Array(24);
export const U = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  /** xyz where, w when. Walls, cage and nets all ring from these. */
  uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, -99)) },
  uHitV: { value: new THREE.Vector4() },
  uBall: { value: new THREE.Vector4(0, -9, 0, 0) },
  /** Per-channel emissive multipliers: 0 steady, 1.. flicker, 7 goes wild on goals. */
  uFx: { value: new Float32Array(8).fill(1) },
  uMirror: { value: null as THREE.Texture | null },
  uMirrorM: { value: new THREE.Matrix4() },
  uMirrorK: { value: 0 },
  /** rgb fog colour, a density. three's own fog reads the same numbers through the scene. */
  uFog: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWet: { value: 0 },
};
/** Objects on this layer are skipped by the floor mirror and the environment capture. */
export const LAYER_NOMIRROR = 3;
export const LAYER_NOENV = 4;
/** Objects also on this layer show up in the sea. */
export const LAYER_SEA = 5;
let hitI = 0;
export function addHit(x: number, y: number, z: number, strength: number) {
  hitI = (hitI + 1) % 4; U.uHit.value[hitI].set(x, y, z, U.uTime.value);
  U.uHitV.value.setComponent(hitI, strength);
}
/** Shared displacement: a damped ring spreading from recent impacts. */
export const HIT_GLSL = /* glsl */`
uniform vec4 uHit[4]; uniform vec4 uHitV; uniform float uTime;
float hitWave(vec3 p){ float s=0.; for(int i=0;i<4;i++){ float a=uTime-uHit[i].w; if(a<0.||a>2.5) continue; float d=distance(p,uHit[i].xyz);
 s+=uHitV[i]*exp(-a*3.2)*exp(-d*.55)*sin(a*34.-d*3.4)*smoothstep(-.02,.05,a); } return s; }`;

export const FOG_GLSL = /* glsl */`
uniform vec4 uFog; vec3 csFog(vec3 c, float d){ float f=1.-exp(-uFog.a*uFog.a*d*d); return mix(c,uFog.rgb,f); }`;
/** ShaderMaterials render straight to screen on low, so they need the same output transform as built-in materials. */
export const OUT_GLSL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** One merged geometry as several that share its vertices, so the camera can skip what it is not facing. `zone` sorts triangles by centre. */
export function split(g: THREE.BufferGeometry, zone: (x: number, y: number, z: number) => number, sphere?: (zone: number) => THREE.Sphere) {
  const ix = g.index!.array, P = g.attributes.position.array, bins = new Map<number, number[]>();
  for (let t = 0; t < ix.length; t += 3) { const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, k = zone((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3); let q = bins.get(k); if (!q) bins.set(k, q = []); q.push(ix[t], ix[t + 1], ix[t + 2]); }
  return [...bins].map(([k, q]) => { const o = new THREE.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(q); if (sphere) o.boundingSphere = sphere(k); else { const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of q) b.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); o.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); o.boundingSphere.radius += .5; } return o; });
}
/** Scenery out to the horizon, cut into eight slices of compass. The far plane is much nearer than the hills, so each slice is judged by a stand-in ball inside it. */
export const wedges = (g: THREE.BufferGeometry) => split(g, (x, _y, z) => Math.floor((Math.atan2(x, -z) / (2 * Math.PI) + 1.0625) * 8) % 8, k => new THREE.Sphere(new THREE.Vector3(Math.sin(k * Math.PI / 4) * 400, 0, -Math.cos(k * Math.PI / 4) * 400), 290));
