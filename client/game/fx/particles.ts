// Every particle in the game in one instanced draw. The CPU writes a particle once, when it is born;
// the vertex shader works out where it is from its age. That also makes slow motion and pausing free: just move uTime.
import * as THREE from 'three';
import { atlas, Spr } from './atlas.ts';
import { rng } from '../util.ts';

export interface Emit {
  n: number; x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number; spread?: number; up?: number; // spread: random velocity in every direction; up: extra random upward
  box?: number; boxY?: number;                 // random start offset
  life: number; vary?: number;                 // vary: 0..1 randomness of life, size and speed
  size: number; size2?: number;                // start and end size, metres
  color: THREE.Color; color2?: THREE.Color; gain?: number; alpha?: number;
  spr: Spr; add?: number;                      // add: 0 solid, 1 additive
  grav?: number; drag?: number; spin?: number; stretch?: number;
  /** Metres to sit further from the lens than it really is: a burst with this lights up the edges of a body instead of covering it. */ behind?: number;
}
const STRIDE = 24;
const vert = /* glsl */`
attribute vec4 a0, a1, a2, a3, a4, a5;
uniform float uTime; uniform vec3 uBall; uniform float uGuard;
varying vec2 vUv; varying vec4 vCol; varying float vAdd;
void main() {
  float t = uTime - a0.w, k = t / a1.w;
  if (t < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float d = max(a3.w, .001), e = exp(-d * t), f = (1. - e) / d;
  vec3 p = a0.xyz + a1.xyz * f; p.y -= a3.z * (t - f) / d;
  vec3 vel = a1.xyz * e; vel.y -= a3.z * f;
  float spr = floor(a4.x + .5), paper = step(abs(spr - 4.), .1), feather = step(abs(spr - 6.), .1), rot = a4.y + a4.z * t;
  float flutter = max(paper, feather); p.xz += flutter * vec2(sin(t * 3.1 + a4.y * 5.), cos(t * 2.3 + a4.y * 9.)) * .22 * min(t, 1.);
  float landed = step(p.y, .03); p.y = max(p.y, .03);
  float size = mix(a3.x, a3.y, 1. - (1. - k) * (1. - k));
  vec4 mv = viewMatrix * vec4(p, 1.); vec2 q = position.xy;
  if (a4.w > 0.) {
    vec3 vv = (viewMatrix * vec4(vel, 0.)).xyz; float sp = length(vv.xy); vec2 ax = sp > .001 ? vv.xy / sp : vec2(1., 0.);
    mv.xy += (ax * q.x * (1. + a4.w * sp) + vec2(-ax.y, ax.x) * q.y) * size;
  } else {
    float shade = 1.; if (paper > .5) { float fl = landed > .5 ? .35 : cos(rot * 1.7 + a4.y * 3.); q.x *= fl; }
    float c = cos(rot), s = sin(rot); mv.xy += mat2(c, s, -s, c) * q * size;
  }
  if (a4.w < 0.) { vec4 far = projectionMatrix * vec4(mv.xy, mv.z + a4.w, 1.); gl_Position = projectionMatrix * mv; gl_Position.z = far.z / far.w * gl_Position.w; } else gl_Position = projectionMatrix * mv;
  float col = mod(spr, 4.), row = floor(spr / 4.);
  vUv = vec2((col + uv.x * .98 + .01) / 4., 1. - (row + 1. - (uv.y * .98 + .01)) / 4.);
  float a = a5.w * smoothstep(0., .06, k + step(a1.w, .2)) * (1. - smoothstep(.55, 1., k)) * smoothstep(.5, 1.8, -mv.z);
  // The ball wins every argument: anything drawn between it and the lens thins out around it.
  vec3 b = (viewMatrix * vec4(uBall, 1.)).xyz; float off = length(mv.xy / mv.z - b.xy / b.z) * -b.z - size * .35;
  a *= mix(1., mix(.18, 1., smoothstep(.12, .75, off)), uGuard * step(b.z, mv.z + .1) * (1. - a2.w * .5));
  vCol = vec4(mix(a2.rgb, a5.rgb, k), a); vAdd = a2.w;
  if (paper > .5) vCol.rgb *= .72 + .4 * abs(cos(rot * 1.7 + a4.y * 3.));
}`;
const frag = /* glsl */`
uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol; varying float vAdd;
void main() {
  vec4 t = texture2D(uTex, vUv); float a = t.a * vCol.a; if (a < .004) discard;
  gl_FragColor = vec4(vCol.rgb * t.r, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1. - vAdd));
}`;

export class Particles {
  readonly mesh: THREE.Mesh; time = 0;
  private buf: THREE.InstancedInterleavedBuffer; private geo: THREE.InstancedBufferGeometry; private mat: THREE.ShaderMaterial;
  private head = 0; private high = 0; private busyUntil = 0; private rand = rng(99); private lo = 1e9; private hi = -1;
  constructor(readonly max: number) {
    const g = this.geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * STRIDE), STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 6; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime: { value: 0 }, uTex: { value: atlas() }, uBall: { value: new THREE.Vector3() }, uGuard: { value: 1 } } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.name = 'fx-particles';
  }
  emit(o: Emit) {
    const a = this.buf.array as Float32Array, r = this.rand, vary = o.vary ?? .35, sp = o.spread ?? 0, c2 = o.color2 ?? o.color, gain = o.gain ?? 1;
    for (let n = 0; n < o.n; n++) {
      if (this.head >= this.max) this.head = 0;
      const i = this.head++ * STRIDE; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i + STRIDE); this.high = Math.max(this.high, this.head);
      const th = r() * Math.PI * 2, u = r() * 2 - 1, s = Math.sqrt(1 - u * u), m = sp * (1 - vary + vary * 2 * r()), bx = o.box ?? 0, by = o.boxY ?? bx;
      const life = o.life * (1 - vary * r()), sz = 1 - vary + 2 * vary * r();
      a[i] = o.x + (r() - .5) * 2 * bx; a[i + 1] = o.y + (r() - .5) * 2 * by; a[i + 2] = o.z + (r() - .5) * 2 * bx; a[i + 3] = this.time;
      a[i + 4] = (o.vx ?? 0) + Math.cos(th) * s * m; a[i + 5] = (o.vy ?? 0) + u * m + r() * (o.up ?? 0); a[i + 6] = (o.vz ?? 0) + Math.sin(th) * s * m; a[i + 7] = life;
      a[i + 8] = o.color.r * gain; a[i + 9] = o.color.g * gain; a[i + 10] = o.color.b * gain; a[i + 11] = o.add ?? 0;
      a[i + 12] = o.size * sz; a[i + 13] = (o.size2 ?? o.size) * sz; a[i + 14] = o.grav ?? 0; a[i + 15] = o.drag ?? 0;
      a[i + 16] = o.spr; a[i + 17] = r() * 6.28; a[i + 18] = (o.spin ?? 0) * (r() * 2 - 1); a[i + 19] = o.behind ? -o.behind : o.stretch ?? 0;
      a[i + 20] = c2.r * gain; a[i + 21] = c2.g * gain; a[i + 22] = c2.b * gain; a[i + 23] = o.alpha ?? 1;
      this.busyUntil = Math.max(this.busyUntil, this.time + life);
    }
  }
  update(dt: number, ball: { x: number; y: number; z: number }) {
    this.time += dt; this.mat.uniforms.uTime.value = this.time; this.mat.uniforms.uBall.value.set(ball.x, ball.y, ball.z);
    if (this.time > this.busyUntil) { this.head = this.high = 0; }
    this.geo.instanceCount = this.high; this.mesh.visible = this.high > 0;
    if (this.hi > 0) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(this.lo, this.hi - this.lo); this.buf.needsUpdate = true; this.lo = 1e9; this.hi = -1; }
  }
  clear() { (this.buf.array as Float32Array).fill(0); this.buf.clearUpdateRanges(); this.buf.needsUpdate = true; this.head = this.high = 0; this.busyUntil = 0; this.lo = 1e9; this.hi = -1; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
