// Distant trees that survive a zoom. Each kind is grown leaf by leaf on the CPU, once, into a small picture that stores which way every
// leaf faces and how deep in the crown it sits, not its colour. The shader then lights the picture with the court's own sun, so a tree
// has a lit side, a shaded side, a bright rim against the light and the same air in front of it as the hill it stands on.
import * as THREE from 'three';
import { clamp, lerp, rng, smooth, type Rng } from './util.ts';

/** Columns and rows of the picture. */
const COLS = 8, ROWS = 2;
export type TreeKind = 'cypress' | 'pine' | 'norfolk' | 'belt' | 'bush' | 'cabbage' | 'scrub';
interface Cell { kind: TreeKind; /** Metres tall, from and to; width against height; tint against the bush colour. */ h: [number, number]; w: number; tint: [number, number, number] }
export const CELLS: Cell[] = [
  { kind: 'cypress', h: [9, 14], w: 1.35, tint: [1, 1, .9] }, { kind: 'cypress', h: [8, 13], w: 1.35, tint: [1.05, 1, .85] }, { kind: 'cypress', h: [10, 15], w: 1.35, tint: [.92, .95, .9] }, { kind: 'pine', h: [14, 21], w: .8, tint: [.85, 1, .85] }, { kind: 'pine', h: [13, 19], w: .8, tint: [.9, 1, .8] }, { kind: 'norfolk', h: [16, 23], w: .62, tint: [.75, .95, .85] }, { kind: 'belt', h: [7, 10], w: 2.3, tint: [.9, 1, .85] }, { kind: 'belt', h: [6, 9], w: 2.3, tint: [.95, 1, .9] },
  { kind: 'bush', h: [4.5, 8], w: 1.9, tint: [1.25, 1.35, .95] }, { kind: 'bush', h: [4, 7], w: 1.9, tint: [1.4, 1.4, .9] }, { kind: 'bush', h: [5, 9], w: 1.7, tint: [1.1, 1.3, 1] }, { kind: 'cabbage', h: [5, 8], w: .95, tint: [1.5, 1.6, 1.1] }, { kind: 'cabbage', h: [5, 7.5], w: .95, tint: [1.45, 1.6, 1.05] }, { kind: 'scrub', h: [1.6, 3], w: 3.6, tint: [1.7, 1.5, .85] }, { kind: 'scrub', h: [1.4, 2.6], w: 3.6, tint: [1.9, 1.55, .8] }, { kind: 'scrub', h: [2, 3.4], w: 3.2, tint: [1.3, 1.35, .9] },
];
export const cellsOf = (...k: TreeKind[]) => CELLS.flatMap((c, i) => (k.includes(c.kind) ? [i] : []));

/** One cell being drawn. x runs -1..1 across, y 0..1 up; depth decides which leaf is in front. */
class Pad {
  n: Float32Array; z: Float32Array; constructor(public S: number, public asp: number) { this.n = new Float32Array(S * S * 4); this.z = new Float32Array(S * S).fill(-1e9); }
  /** A leaf spray: a small tilted ellipse, radii in cell heights. */
  dab(x: number, y: number, z: number, nx: number, ny: number, ao: number, r: number, squash: number, turn: number) {
    const S = this.S, px = (x / this.asp + .5) * S, py = (1 - y) * S, a = r * S, X = a / this.asp, c = Math.cos(turn), s = Math.sin(turn), R = Math.ceil(a);
    for (let j = Math.max(0, Math.floor(py - R)); j <= Math.min(S - 1, py + R); j++) for (let i = Math.max(0, Math.floor(px - X - 1)); i <= Math.min(S - 1, px + X + 1); i++) { const u = (i + .5 - px) * this.asp / a, v = (j + .5 - py) / a, p = u * c + v * s, q = (v * c - u * s) / squash; if (p * p + q * q > 1) continue; const k = j * S + i; if (z < this.z[k]) continue; this.z[k] = z; const o = k * 4; this.n[o] = nx; this.n[o + 1] = ny; this.n[o + 2] = ao; this.n[o + 3] = 1; }
  }
  limb(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, z = -.05) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(.004, Math.min(r0, r1) * .6)); for (let i = 0; i <= n; i++) { const t = i / n, r = lerp(r0, r1, t); for (const e of [-.5, 0, .5]) this.dab(lerp(x0, x1, t) + e * r, lerp(y0, y1, t), z + .01 * (1 - Math.abs(e)), e * 1.6, .1, .34, r * .62, 1, 0); } }
  /** A clump of foliage: sprays over the skin of a flattened ball. `up` is how far down it stays bright. */
  clump(R: Rng, x: number, y: number, z: number, rx: number, ry: number, n: number, leaf: number, o: { cx?: number; cy?: number; cr?: number; droop?: number; squash?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const a = R.r(0, 6.2832), h = R.r(-1, 1), q = Math.sqrt(1 - h * h), rr = Math.pow(R(), .28) * R.r(.9, 1.12), nx = Math.cos(a) * q, nz = Math.sin(a) * q, X = x + nx * rx * rr, Y = y + h * ry * rr, Z = z + nz * rx * rr; if (Z < z - rx * .55) continue;
      // Direction out of the clump and out of the whole crown, roughened: neighbours in a spray never agree exactly.
      const ox = o.cr ? (X - (o.cx ?? 0)) / o.cr : 0, oy = o.cr ? (Y - (o.cy ?? .6)) / o.cr : 0, ao = clamp((.08 + .6 * smooth(-.75, .8, h) + .28 * smooth(.35, 1, rr) * (h * .5 + .5)) * lerp(.62, 1, clamp(Math.hypot(ox, oy) + (Z > 0 ? .25 : 0))) + R.r(-.1, .1), .05, 1);
      this.dab(X, Y, Z + R.r(-.01, .01), nx * .5 + ox * .75 + R.r(-.2, .2), h * .6 + oy * .4 + .08 + R.r(-.2, .2), ao, leaf * R.r(.6, 1.35), o.squash ?? .5, (o.droop ?? 0) * Math.sign(nx) + R.r(-.6, .6));
    }
  }
}
function grow(p: Pad, k: TreeKind, R: Rng, q: number) {
  const N = (n: number) => Math.ceil(n * q);
  if (k === 'cypress') { // a stout leaning bole, bare limbs fanning out, foliage in flat shelves that the wind has pushed one way
    const lean = R.r(.05, .16), top = .72; p.limb(-lean * .5, -.02, lean * .2, .4, .034, .024); const n = 14 + R.i(4); for (let i = 0; i < n; i++) { const t = i / (n - 1), y = lerp(.25, .87, Math.pow(t, .9)) + R.r(-.03, .03), wide = Math.sin(Math.PI * clamp(.2 + t * .75)) * .5, x = lean * y * 1.6 + R.r(-1, 1) * wide * .85, z = R.r(-.2, .22); if (i < 6) p.limb(lean * .1, .3 + t * .12, x, y - .03, .02, .008); p.clump(R, x, y, z, R.r(.15, .25) * (1.15 - t * .35), R.r(.055, .09), N(620), .014, { cx: lean, cy: .55, cr: .55, squash: .42 }); }
    p.clump(R, lean * .9, top, 0, .3, .13, N(900), .014, { cx: lean, cy: .5, cr: .5 });
  } else if (k === 'pine') { // radiata: ragged, heavy in the middle, gaps you can see sky through
    p.limb(0, -.02, R.r(-.02, .02), .93, .02, .006); const n = 26; for (let i = 0; i < n; i++) { const t = i / n, y = lerp(.13, .95, t), w = lerp(.29, .04, Math.pow(t, 1.25)) * R.r(.55, 1.15), s = i % 2 ? 1 : -1, x = s * w * R.r(.5, 1); p.limb(0, y - .03, x, y + .01, .007, .003); p.clump(R, x * .8, y, R.r(-.1, .12), w * .55 + .025, .034 + w * .11, N(230), .012, { cx: 0, cy: .5, cr: .36, squash: .4, droop: -.35 }); }
  } else if (k === 'norfolk') { // Norfolk pine: even tiers up a dead straight pole. Every seaside town here planted a row of them
    p.limb(0, -.02, 0, .985, .013, .004); const n = 17; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = lerp(.13, .955, t), w = lerp(.27, .018, Math.pow(t, .92)) * R.r(.88, 1.06); for (let j = 0; j < 7; j++) { const a = j / 7 * 6.283 + i * .5, x = Math.cos(a) * w, z = Math.sin(a) * w; for (let m = 0; m < N(44); m++) { const u = Math.sqrt(R()), X = x * u, Y = y - .012 + .035 * u * u * (1 - t * .5) + R.r(-.008, .008); p.dab(X, Y, z * u, Math.cos(a) * .55 + R.r(-.25, .25), .55 + R.r(-.25, .25), clamp(.35 + .55 * u + R.r(-.1, .1)), .0105 * R.r(.7, 1.3), .45, -Math.sign(x) * .35); } } }
  } else if (k === 'belt') { // a shelter belt: one long wall of macrocarpa, trimmed by the wind, dark at the foot
    for (let i = 0; i < 24; i++) { const x = lerp(-1.02, 1.02, (i + R.r(.1, .9)) / 24), top = R.r(.68, .9) * (1 - .5 * Math.pow(Math.abs(x) / 1.05, 6)); if (i % 3 === 0) p.limb(x, -.02, x, .3, .016, .012); for (let j = 0; j < 4; j++) p.clump(R, x + R.r(-.05, .05), lerp(.13, top, j / 3), R.r(-.08, .1), R.r(.1, .16), R.r(.1, .15), N(200), .0165, { cx: x, cy: .4, cr: .55, squash: .5 }); }
  } else if (k === 'bush') { for (let i = 0; i < 26; i++) { const x = R.r(-.82, .82), top = (.9 - .72 * Math.pow(Math.abs(x) / .95, 2.2)) * R.r(.6, 1); p.clump(R, x, top * .72, R.r(-.2, .2), R.r(.12, .22), top * R.r(.2, .32), N(330), .02, { cx: 0, cy: .15, cr: .85, squash: .62 }); } for (let i = 0; i < 9; i++) p.clump(R, lerp(-.74, .74, i / 8), .16, .12, .16, .15, N(330), .02, { cy: .3, cr: .9 }); }
  else if (k === 'cabbage') { // cabbage trees: bare forking stems, a burst of straps on each
    const heads: [number, number, number][] = [[0, .86, .02], [-.2, .72, 0], [.2, .76, .03], [.08, .62, .05]]; for (const [x, y, z] of heads) { p.limb(x * .1, -.02, x * .5, .38, .016, .013); p.limb(x * .5, .38, x, y, .013, .01); for (let i = 0; i < N(260); i++) { const a = R.r(-1.25, 4.39), l = R.r(.06, .15), nx = Math.cos(a), ny = Math.sin(a); for (let u = .15; u < 1; u += .14) p.dab(x + nx * l * u, y + ny * l * u - .05 * u * u, z + R.r(-.03, .03), nx * .6 + R.r(-.2, .2), .35 + ny * .5, clamp(.35 + .35 * (ny + 1) * u + R.r(-.08, .1)), .0085, .4, -a); } } }
  else { const ph = R.r(0, 6); for (let i = 0; i < N(2600); i++) { const x = R.r(-1, 1) * p.asp * .44, top = (.86 - .74 * Math.pow(Math.abs(x) / (p.asp * .47), 2.4)) * (.72 + .2 * Math.sin(x * 5.1 + ph) + .12 * Math.sin(x * 11.7 + ph * 3)), y = Math.sqrt(R()) * top, a = R.r(.6, 2.54); for (let u = 0; u < 1; u += .22) p.dab(x + Math.cos(a) * .16 * u, y * (.65 + .35 * u) + Math.sin(a) * .09 * u, R.r(-.2, .2), Math.cos(a) * .6 + R.r(-.2, .2), .4 + R.r(-.2, .2), clamp(.2 + .8 * y / Math.max(.2, top) + R.r(-.12, .12)), .02, .38, -a); } }
}
let cache: { size: number; t: THREE.DataTexture } | null = null;
/** R, G: direction across and up. B: light that reaches the leaf. A: cover. */
export function treeAtlas(size: number) {
  if (cache?.size === size) return cache.t; cache?.t.dispose(); const W = size * COLS, H = size * ROWS, d = new Uint8Array(W * H * 4), over = size > 128 ? 2 : 1, S = size * over;
  CELLS.forEach((c, i) => {
    const p = new Pad(S, c.w); grow(p, c.kind, rng(400 + i * 13), size > 128 ? 1 : .5); const ox = (i % COLS) * size, oy = (i / COLS | 0) * size; let mx = 0, my = 0, ma = 0, mn = 1e-6; for (let k = 0; k < S * S; k++) if (p.n[k * 4 + 3]) { mx += p.n[k * 4]; my += p.n[k * 4 + 1]; ma += p.n[k * 4 + 2]; mn++; }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let a = 0, b = 0, o = 0, n = 0; for (let v = 0; v < over; v++) for (let u = 0; u < over; u++) { const k = ((y * over + v) * S + x * over + u) * 4; if (p.n[k + 3]) { a += p.n[k]; b += p.n[k + 1]; o += p.n[k + 2]; n++; } }
      // Empty texels carry the tree's own average, so smaller copies do not gather a pale or dark fringe. Rows are stored bottom up.
      const e = ((H - 1 - (oy + y)) * W + ox + x) * 4, f = n || mn, edge = x < 2 || x > size - 3 || y < 2 ? 0 : 1; d[e] = clamp((n ? a : mx) / f * .5 + .5) * 255; d[e + 1] = clamp((n ? b : my) / f * .5 + .5) * 255; d[e + 2] = clamp((n ? o : ma) / f) * 255; d[e + 3] = n / (over * over) * 255 * edge; }
  });
  const t = new THREE.DataTexture(d, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; cache = { size, t }; return t;
}
export interface Tree { x: number; y: number; z: number; cell: number; h: number; shade: number; flip: boolean }
/** Every tree of a landscape in one draw. The viewer hardly moves against a kilometre, so they are sorted once, far to near, and blend properly. */
export function treeMesh(list: Tree[], size: number, u: Record<string, { value: unknown }>, glsl: { far: string; sky: string; lit: string; out: string }) {
  list.sort((a, b) => b.x * b.x + b.z * b.z - a.x * a.x - a.z * a.z); const A: number[] = [], B: number[] = [], C: number[] = [];
  for (const t of list) { const c = CELLS[t.cell]; A.push(t.x, t.y, t.z, t.h); B.push(t.cell, c.w * (t.flip ? -1 : 1), t.shade); C.push(...c.tint); }
  const q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), G = new THREE.InstancedBufferGeometry(); G.index = q.index; G.setAttribute('position', q.attributes.position); for (const [k, a, n] of [['iA', A, 4], ['iB', B, 3], ['iC', C, 3]] as const) G.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), n)); G.instanceCount = list.length;
  const M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, uT: { value: treeAtlas(size) } },
    vertexShader: `attribute vec4 iA; attribute vec3 iB,iC; varying vec2 q; varying vec3 w,X,tint; varying float k,fl,up; ${glsl.far} void main(){ vec2 d=normalize(iA.xz-cameraPosition.xz+1e-4); X=vec3(-d.y,0.,d.x); w=iA.xyz+X*position.x*iA.w*abs(iB.y)+vec3(0.,position.y*iA.w,0.); fl=sign(iB.y); float c=mod(iB.x,${COLS}.),r=floor(iB.x/${COLS}.); up=position.y; q=vec2((c+.5+position.x*fl*.985)/${COLS}.,1.-(r+1.-position.y*.985-.008)/${ROWS}.); k=iB.z; tint=iC; gl_Position=farClip(w); }`,
    fragmentShader: `varying vec2 q; varying vec3 w,X,tint; varying float k,fl,up; uniform sampler2D uT; uniform vec3 uBu; ${glsl.sky} ${glsl.lit}
void main(){ vec4 t=texture2D(uT,q); if(t.a<.02) discard; vec2 n=(t.rg-.5)*2.; n.x*=fl; vec3 v=normalize(cameraPosition-w),Z=normalize(vec3(v.x,0.,v.z)+1e-5),N=normalize(X*n.x+vec3(0.,n.y,0.)+Z*sqrt(max(.04,1.-dot(n,n)))); float ao=t.b;
 // Leaves pass light: a crown between the eye and the sun glows at its thin edges and stays deep in the middle.
 float sun=max(0.,dot(N,kSd)*.78+.22)*smoothstep(.12,.75,ao),thru=pow(max(0.,-dot(v,kSd)),5.)*(1.-smoothstep(.35,1.,t.a)*.72)*ao; vec3 al=uBu*tint*k*mix(.7,1.35,ao);
 vec3 c=al*(uSunC*(sun*1.4+thru*1.6)+uAmb*(.12+1.25*ao)*(.72+.28*N.y)); c*=mix(.62,1.,smoothstep(0.,.22,up)); gl_FragColor=vec4(air(c,w),smoothstep(.04,.62,t.a)); ${glsl.out} }` });
  const T = new THREE.Mesh(G, M); T.frustumCulled = false; T.renderOrder = -3; T.userData.treatAsOpaque = true; return T;
}
