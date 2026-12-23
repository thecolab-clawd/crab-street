// Tension folds. Cloth hangs from where it is held and creases towards where it is pulled: shoulder, waist, crotch, elbow.
// Each map holds four sets of creases drawn by hand as strokes on the flat pattern, one set a colour channel; the pose decides how much of each there is.
import * as THREE from 'three';
import { B, MAT } from './rig.ts';

/** A crease: start, bend and end on the pattern in metres, half width there, height. The first side falls away steeply, the other gently. */
type Stroke = [x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, w: number, h: number];
interface Sheet { box: [number, number, number, number]; sets: Stroke[][] }
const N = 192, both = (s: Stroke[]): Stroke[] => [...s, ...s.map(([a, b, c, d, e, f, w, h], i): Stroke => [-a * (1 + 0.05 * (i % 3)), b - 0.03 * (i % 2) + 0.012, -c * 0.9, d + 0.022 - 0.03 * (i % 3), -e * 0.7, f + 0.012, w, h * (0.7 + 0.15 * (i % 3))])];
/** Torso: x round the body (0 the middle, +-0.26 the side seams), y height. Sets: at rest / left arm up (mirrored for the right) / shoulders turned left (mirrored) / bent at the waist. */
const TORSO: Sheet['box'] = [-0.26, 0.84, 0.52, 0.72];
export const SHEETS: Sheet[] = [
  { box: TORSO, sets: [ // front
    [...both([[0.225, 1.385, 0.165, 1.352, 0.105, 1.285, 0.0085, 0.85], [0.235, 1.335, 0.18, 1.29, 0.135, 1.2, 0.01, 0.7], [0.1, 1.31, 0.128, 1.14, 0.085, 0.95, 0.017, 0.5], [0.24, 1.1, 0.15, 1.045, 0.045, 1.062, 0.0095, 0.8], [0.235, 1.045, 0.13, 0.985, 0.03, 1.01, 0.011, 0.72], [0.24, 0.985, 0.17, 0.95, 0.095, 0.965, 0.009, 0.5]]), [-0.03, 1.2, 0.012, 1.09, -0.015, 0.97, 0.014, 0.42], [0.05, 1.12, 0.03, 1.02, 0.06, 0.93, 0.011, 0.4]],
    [[0.235, 0.93, 0.235, 1.13, 0.175, 1.4, 0.013, 1], [0.165, 0.92, 0.19, 1.15, 0.158, 1.41, 0.012, 0.95], [0.08, 0.93, 0.14, 1.16, 0.142, 1.42, 0.013, 0.85], [-0.02, 1.0, 0.075, 1.2, 0.128, 1.425, 0.012, 0.7], [-0.09, 1.16, 0.02, 1.3, 0.12, 1.435, 0.011, 0.5]],
    [[-0.24, 0.93, -0.08, 1.0, 0.05, 1.14, 0.012, 0.95], [-0.245, 1.01, -0.09, 1.08, 0.08, 1.23, 0.013, 1], [-0.235, 1.1, -0.08, 1.17, 0.13, 1.33, 0.012, 0.9], [-0.1, 0.92, 0.04, 1.0, 0.17, 1.13, 0.012, 0.8], [-0.2, 1.21, -0.05, 1.27, 0.09, 1.4, 0.01, 0.6], [0.05, 0.93, 0.15, 0.99, 0.23, 1.07, 0.01, 0.6]],
    [[-0.2, 1.155, -0.02, 1.115, 0.19, 1.17, 0.01, 0.8], [-0.22, 1.095, 0.02, 1.05, 0.21, 1.1, 0.012, 1], [-0.17, 1.03, 0.0, 0.995, 0.22, 1.045, 0.011, 0.95], [-0.21, 0.98, -0.05, 0.955, 0.1, 0.975, 0.009, 0.6], [-0.1, 1.22, 0.03, 1.19, 0.13, 1.225, 0.009, 0.5]],
  ] },
  { box: TORSO, sets: [ // back: hangs off the shoulder blades and gathers in the small of it
    [...both([[0.225, 1.37, 0.17, 1.33, 0.12, 1.25, 0.009, 0.75], [0.11, 1.3, 0.095, 1.17, 0.06, 1.04, 0.017, 0.55], [0.24, 1.12, 0.14, 1.06, 0.03, 1.085, 0.0105, 0.85], [0.235, 1.06, 0.13, 1.01, 0.02, 1.035, 0.0115, 0.85], [0.19, 1.0, 0.16, 0.95, 0.15, 0.9, 0.012, 0.45]]), [-0.05, 1.0, -0.035, 0.95, -0.045, 0.88, 0.011, 0.4]],
    [[0.235, 0.94, 0.225, 1.15, 0.165, 1.39, 0.013, 1], [0.15, 0.94, 0.175, 1.16, 0.15, 1.4, 0.013, 0.9], [0.05, 0.98, 0.12, 1.2, 0.135, 1.41, 0.013, 0.8], [-0.06, 1.12, 0.05, 1.28, 0.12, 1.42, 0.012, 0.6]],
    [[0.24, 0.94, 0.08, 1.02, -0.06, 1.16, 0.012, 0.95], [0.245, 1.03, 0.09, 1.1, -0.1, 1.26, 0.013, 1], [0.23, 1.13, 0.08, 1.2, -0.12, 1.36, 0.012, 0.8], [0.08, 0.92, -0.06, 1.02, -0.19, 1.15, 0.012, 0.7]],
    [[-0.13, 1.38, -0.1, 1.2, -0.12, 1.02, 0.018, 0.5], [0.13, 1.38, 0.1, 1.2, 0.125, 1.02, 0.018, 0.5]],
  ] },
  { box: [-0.13, -0.08, 0.26, 0.64], sets: [ // sleeve: x round it (0 along the front and back, + the outside), y down the arm. At rest / arm up / elbow bent / pushed up the forearm
    [[-0.12, 0.05, -0.03, 0.085, 0.05, 0.16, 0.009, 0.9], [-0.12, 0.1, -0.05, 0.14, 0.02, 0.2, 0.0095, 0.8], [0.0, 0.02, 0.05, 0.08, 0.075, 0.17, 0.012, 0.5], [-0.11, 0.3, -0.02, 0.33, 0.06, 0.32, 0.009, 0.6], [-0.1, 0.4, -0.01, 0.41, 0.08, 0.44, 0.009, 0.55], [-0.12, 0.47, 0.0, 0.49, 0.1, 0.475, 0.0075, 0.7]],
    [[0.12, 0.0, 0.02, 0.018, -0.07, 0.0, 0.009, 1], [0.12, 0.035, 0.01, 0.055, -0.08, 0.03, 0.01, 0.9], [0.11, 0.075, 0.03, 0.09, -0.04, 0.08, 0.009, 0.6]],
    [[-0.12, 0.262, -0.02, 0.235, 0.07, 0.16, 0.01, 0.9], [-0.12, 0.268, -0.03, 0.27, 0.075, 0.265, 0.01, 1], [-0.12, 0.275, -0.02, 0.305, 0.06, 0.37, 0.01, 0.9], [-0.12, 0.25, -0.05, 0.2, 0.0, 0.12, 0.009, 0.7], [-0.12, 0.285, -0.05, 0.34, 0.01, 0.42, 0.009, 0.7]],
    [[-0.11, 0.44, 0.0, 0.452, 0.11, 0.436, 0.0075, 0.9], [-0.1, 0.475, 0.0, 0.485, 0.12, 0.47, 0.0075, 0.9], [-0.12, 0.505, 0.0, 0.51, 0.09, 0.5, 0.0065, 0.8]],
  ] },
  { box: [-0.13, 0.56, 0.26, 0.46], sets: [ // legwear, front and back alike: x from the inside of the leg to the outside, y height. Hanging / thigh lifted / legs apart / seat
    [[-0.045, 0.88, -0.035, 0.76, -0.055, 0.63, 0.013, 0.7], [0.02, 0.9, 0.03, 0.78, 0.012, 0.63, 0.014, 0.75], [0.075, 0.9, 0.085, 0.77, 0.07, 0.635, 0.012, 0.6], [-0.12, 0.85, -0.07, 0.872, 0.0, 0.915, 0.008, 0.6]],
    [[-0.12, 0.862, -0.02, 0.9, 0.1, 0.905, 0.01, 1], [-0.12, 0.85, -0.01, 0.862, 0.11, 0.845, 0.012, 1], [-0.12, 0.84, -0.02, 0.82, 0.1, 0.78, 0.012, 0.85], [-0.11, 0.825, -0.03, 0.775, 0.06, 0.71, 0.012, 0.65], [-0.08, 0.935, 0.0, 0.945, 0.09, 0.935, 0.008, 0.6]],
    [[-0.12, 0.85, -0.04, 0.81, 0.09, 0.66, 0.012, 0.9], [-0.12, 0.86, -0.02, 0.85, 0.11, 0.76, 0.012, 0.95], [-0.12, 0.835, -0.08, 0.76, 0.0, 0.64, 0.012, 0.8], [-0.12, 0.87, -0.02, 0.9, 0.09, 0.95, 0.01, 0.7]],
    [[-0.11, 0.8, -0.01, 0.785, 0.1, 0.81, 0.011, 0.8], [-0.1, 0.74, 0.0, 0.725, 0.09, 0.75, 0.011, 0.6]],
  ] },
];
/** Height of one crease at e half-widths to one side: a rounded crest, a sharp side with a trough under it, a slow side. */
const crest = (e: number) => (e > 0 ? Math.exp(-e * e * 1.9) - 0.42 * Math.exp(-((e - 1.45) ** 2) * 2.4) : Math.exp(-e * e * 0.42) - 0.16 * Math.exp(-((e + 2.9) ** 2) * 0.6));
let made: THREE.DataArrayTexture | null = null;
export function foldTexture() {
  if (made) return made; const data = new Uint8Array(N * N * 4 * SHEETS.length), sum = new Float32Array(N * N);
  SHEETS.forEach(({ box: [bx, by, bw, bh], sets }, l) => sets.forEach((set, c) => {
    sum.fill(0);
    set.forEach(([x0, y0, x1, y1, x2, y2, w, h], n) => {
      const M = 14, px: number[] = [], py: number[] = []; for (let i = 0; i <= M; i++) { const t = i / M, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), d = t * t; px.push(x0 * a + x1 * b + x2 * d); py.push(y0 * a + y1 * b + y2 * d); }
      const pad = w * 5, X0 = Math.max(0, Math.floor(((Math.min(...px) - pad - bx) / bw) * N)), X1 = Math.min(N - 1, Math.ceil(((Math.max(...px) + pad - bx) / bw) * N)), Y0 = Math.max(0, Math.floor(((Math.min(...py) - pad - by) / bh) * N)), Y1 = Math.min(N - 1, Math.ceil(((Math.max(...py) + pad - by) / bh) * N)), turn = n % 2 ? 1 : -1;
      for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) {
        const x = bx + ((i + 0.5) / N) * bw, y = by + ((j + 0.5) / N) * bh; let best = 9, at = 0, side = 1;
        for (let k = 0; k < M; k++) { const dx = px[k + 1] - px[k], dy = py[k + 1] - py[k], L = dx * dx + dy * dy || 1e-9, t = Math.min(1, Math.max(0, ((x - px[k]) * dx + (y - py[k]) * dy) / L)), ex = x - px[k] - dx * t, ey = y - py[k] - dy * t, d = Math.hypot(ex, ey); if (d < best) { best = d; at = (k + t) / M; side = dx * ey - dy * ex > 0 ? 1 : -1; } }
        const run = Math.sin(Math.PI * Math.min(1, Math.max(0, at * 0.92 + 0.06))) ** 0.7; sum[j * N + i] += crest((side * turn * best) / (w * (0.6 + 0.4 * run))) * h * run;
      }
    });
    // The side seams and the ends of the map carry nothing, so that front meets back.
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = (i + 0.5) / N, v = (j + 0.5) / N, e = Math.min(1, Math.min(u, 1 - u) / 0.05) * Math.min(1, Math.min(v, 1 - v) / 0.03); data[(l * N * N + j * N + i) * 4 + c] = Math.max(0, Math.min(255, Math.round(128 + sum[j * N + i] * e * 72))); }
  }));
  made = new THREE.DataArrayTexture(data, N, N, SHEETS.length); made.format = THREE.RGBAFormat; made.minFilter = THREE.LinearMipmapLinearFilter; made.magFilter = THREE.LinearFilter; made.generateMipmaps = true; made.anisotropy = 4; made.needsUpdate = true; return made;
}

/** How hard each part of the kit is being pulled about, with the lag that cloth has. */
export class Pull {
  readonly arm = new THREE.Vector4(); readonly leg = new THREE.Vector4(); readonly body = new THREE.Vector4();
  private a = new THREE.Vector4(); private l = new THREE.Vector4(); private b = new THREE.Vector4(); private v = new THREE.Vector3(); private q = new THREE.Quaternion();
  /** arm: left up, right up, left elbow, right elbow. leg: left thigh forward, right, legs apart, -. body: turned left, turned right, bent over, slack. */
  read(bones: THREE.Bone[], joints: Float32Array, dt: number) {
    const J = (n: string) => this.v.set(joints[B[n] * 3], joints[B[n] * 3 + 1], joints[B[n] * 3 + 2]), to = (a: string, b: string) => { const o = J(b), x = o.x, y = o.y, z = o.z; J(a); return this.v.set(x - this.v.x, y - this.v.y, z - this.v.z).normalize(); }, s = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const up = (k: 'L' | 'R') => s(-0.55, 0.75, to('uarm' + k, 'farm' + k).applyQuaternion(this.q.copy(bones[B['clav' + k]].quaternion).multiply(bones[B['uarm' + k]].quaternion)).y), bend = (k: 'L' | 'R') => s(0.35, 1.7, 2 * Math.acos(Math.min(1, Math.abs(bones[B['farm' + k]].quaternion.w))));
    this.a.set(up('L'), up('R'), bend('L'), bend('R'));
    const fwd = (k: 'L' | 'R') => s(0.12, 0.85, to('thigh' + k, 'shin' + k).applyQuaternion(bones[B['thigh' + k]].quaternion).z), out = (k: 'L' | 'R', m: number) => to('thigh' + k, 'shin' + k).applyQuaternion(bones[B['thigh' + k]].quaternion).x * m; this.l.set(fwd('L'), fwd('R'), s(0.24, 0.8, out('L', 1) + out('R', -1)), 0);
    const q = this.q.copy(bones[B.spine].quaternion).multiply(bones[B.chest].quaternion), yaw = 2 * Math.atan2(q.y, q.w), fold = 2 * Math.atan2(q.x, q.w), side = 2 * Math.atan2(q.z, q.w); this.b.set(s(0.05, 0.5, yaw + side * 0.8), s(0.05, 0.5, -yaw - side * 0.8), s(0.12, 0.7, fold), 1);
    const k = dt > 0 ? 1 - Math.exp(-dt * 13) : 1; this.arm.lerp(this.a, k); this.leg.lerp(this.l, k); this.body.lerp(this.b, k);
  }
}

export const CLOTH_UV = /* glsl */`
// Cloth is mapped on the pattern: round the limb and along it, folded over at the side seams so nothing jumps.
vec2 clothUV(vec3 b, float m) {
  float X = abs(b.x);
  if (m > ${MAT.sleeve - 0.5} && m < ${MAT.sleeve + 0.5}) { vec3 q = vec3(X, b.yz) - vec3(.388, 1.242, .018), D = vec3(.5024, -.4807, .7192); float s = dot(q, D); if (s > 0. && X > .3) return vec2(atan(dot(q, vec3(-.690, -.723, 0.)), abs(dot(q, vec3(.520, -.496, -.695))) + .002) * .06, .266 + s);
    vec2 p = vec2(X - .212, b.y - 1.4419); return vec2(atan(dot(p, vec2(-.7498, -.6616)), abs(b.z - .012) + .002) * .078, dot(p, vec2(.6616, -.7498))); }
  if (m > ${MAT.bottom - 0.5} && m < ${MAT.sock2 + 0.5} && b.y < .93) return vec2(atan(X - mix(.2, .104, smoothstep(.15, .95, b.y)), abs(b.z - .012)) * .08, b.y);
  return vec2(atan(b.x, abs(b.z - .022) + .002) * .165, b.y - .8 * abs(b.z - .022) * smoothstep(1.2, 1.45, b.y));
}
`;
export const FOLD_PARS = /* glsl */`
uniform sampler2DArray uFolds; uniform vec4 uPullA, uPullL, uPullB;
const vec4 F0 = vec4(${128 / 255});
/** Cloth height in crests, about -1 to 1. uv in metres as clothUV gives it. */
float foldAt(vec2 p, float m, vec3 b, vec2 dx, vec2 dy) {
  float left = step(0., b.x);
  if (m > 41.5) { vec2 S = 1. / vec2(.26, .64), q = (p - vec2(-.13, -.08)) * S; float up = mix(uPullA.y, uPullA.x, left), el = mix(uPullA.w, uPullA.z, left); return dot(textureGrad(uFolds, vec3(q, 2.), dx * S, dy * S) - F0, vec4(.8 - .5 * up, 1.1 * up, 1.1 * el, .75)); }
  if (m > 15.5) { vec2 S = 1. / vec2(.26, .46), q = (p - vec2(-.13, .56)) * S; float up = mix(uPullL.y, uPullL.x, left), fr = step(.012, b.z); return dot(textureGrad(uFolds, vec3(q, 3.), dx * S, dy * S) - F0, vec4(.95 - .6 * up, up * mix(.35, 1.15, fr), uPullL.z, up * (1. - fr))); }
  vec2 S = 1. / vec2(.52, .72), q = (p - vec2(-.26, .84)) * S; float back = step(b.z, .022); vec4 t = textureGrad(uFolds, vec3(q, back), dx * S, dy * S) - F0, u = textureGrad(uFolds, vec3(1. - q.x, q.y, back), dx * S * vec2(-1., 1.), dy * S * vec2(-1., 1.)) - F0;
  float busy = max(max(uPullA.x, uPullA.y), max(uPullB.x, uPullB.y)); return dot(t, vec4(1. - .45 * busy, uPullA.x, uPullB.x, uPullB.z)) + dot(u, vec4(0., uPullA.y, uPullB.y, 0.));
}
/** Bends the normal over the creases and returns their height, for the shade that gathers in them. */
float folds(inout vec3 n, vec2 p, float m, vec3 b, float amt) {
  vec2 dx = dFdx(p), dy = dFdy(p); float jump = step(.05, max(length(dx), length(dy))); if (jump > .5) return 0.; float h0 = foldAt(p, m, b, dx, dy), hx = foldAt(p + dx, m, b, dx, dy) - h0, hy = foldAt(p + dy, m, b, dx, dy) - h0;
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px); float d = dot(px, r1); vec3 g = sign(d) * (hx * r1 + hy * r2) * amt, w = abs(d) * n - g; float l = dot(w, w); if (l > 1e-30) n = w * inversesqrt(l); return h0 * 3.5;
}
`;
