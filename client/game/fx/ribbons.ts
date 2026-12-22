// Camera-facing trails, all in one mesh. Rebuilt on the CPU each frame: a few hundred vertices, far cheaper than one draw call per trail.
import * as THREE from 'three';
import { atlas } from './atlas.ts';

export const enum Rib { Soft = 0, Neon, Water, Wool, Fire, Bolt }
const PTS = 40, VPP = 2, F = 11; // floats per vertex: pos3, uv2, colour3, alpha, style, fade-guard
class Ribbon {
  px = new Float32Array(PTS * 3); born = new Float32Array(PTS); w = new Float32Array(PTS); n = 0; head = 0;
  c1 = new THREE.Color(); c2 = new THREE.Color(); life = .4; style: Rib = Rib.Soft; alpha = 1; dist = 0; alive = false; until = 0; taper = 1;
}
export class Ribbons {
  readonly mesh: THREE.Mesh; time = 0; private rs: Ribbon[]; private geo = new THREE.BufferGeometry(); private buf: THREE.InterleavedBuffer; private mat: THREE.ShaderMaterial;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3();
  constructor(readonly count = 12) {
    this.rs = Array.from({ length: count }, () => new Ribbon());
    this.buf = new THREE.InterleavedBuffer(new Float32Array(count * PTS * VPP * F), F); this.buf.setUsage(THREE.DynamicDrawUsage);
    const add = (n: string, s: number, o: number) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, s, o));
    add('position', 3, 0); add('uv', 2, 3); add('col', 3, 5); add('aa', 3, 8);
    const idx: number[] = []; for (let r = 0; r < count; r++) for (let i = 0; i < PTS - 1; i++) { const v = (r * PTS + i) * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    this.geo.setIndex(idx); this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime: { value: 0 }, uTex: { value: atlas() } },
      vertexShader: `attribute vec3 col; attribute vec3 aa; varying vec2 vUv; varying vec3 vCol; varying vec3 vA; void main(){ vUv=uv; vCol=col; vA=aa; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */`
        uniform float uTime; varying vec2 vUv; varying vec3 vCol; varying vec3 vA;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float s=vA.y, e=abs(vUv.y), a=vA.x, add=1.; vec3 c=vCol;
          if (s<.5) { a*=pow(1.-e,1.5); }
          else if (s<1.5) { float core=smoothstep(.26,.08,e); a*=max(core,pow(1.-e,1.6)*.85); c=mix(c*2.1,c+vec3(1.1),core*.7); }
          else if (s<2.5) { float w=n(vec2(vUv.x*3.-uTime*7.,vUv.y*2.5)); float foam=smoothstep(.55,.8,w+e*.35); a*=smoothstep(1.,.6,e+w*.3)*.85; c=mix(c*(.7+w*.6),vec3(1.3),foam); add=.25; }
          else if (s<3.5) { float tw=fract(vUv.x*5.+vUv.y*.55); a*=smoothstep(1.,.85,e); c*=(.55+.6*smoothstep(0.,.35,tw)*smoothstep(1.,.65,tw))*(1.-.35*e*e); add=0.; }
          else if (s<4.5) { float w=n(vec2(vUv.x*2.2-uTime*9.,vUv.y*2.+3.)); a*=smoothstep(.15,.75,(1.-e)*(.55+w)); c=mix(c,vec3(2.4,1.9,1.),smoothstep(.55,.0,e)*vA.x*w); }
          else { float core=smoothstep(.4,.1,e); a*=max(core,(1.-e)*.35); c=mix(c*1.5,vec3(3.),core); }
          if (a<.004) discard;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add));
        }` });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 18; this.mesh.name = 'fx-ribbons';
  }
  /** Take ribbon `id` for a fresh trail. */
  begin(id: number, style: Rib, c1: THREE.Color, c2: THREE.Color, life: number, alpha = 1, taper = 1) {
    const r = this.rs[id]; r.n = 0; r.head = 0; r.c1.copy(c1); r.c2.copy(c2); r.life = life; r.style = style; r.alpha = alpha; r.dist = 0; r.alive = true; r.taper = taper;
  }
  tint(id: number, c1: THREE.Color, c2: THREE.Color, alpha: number) { const r = this.rs[id]; r.c1.copy(c1); r.c2.copy(c2); r.alpha = alpha; }
  push(id: number, x: number, y: number, z: number, w: number, minStep = .1) {
    const r = this.rs[id]; if (!r.alive) return;
    if (r.n > 1) { // Hold the newest point on the object and only lay a new one after a little distance, so slow balls do not fold the strip.
      const p = ((r.head - 2 + PTS) % PTS) * 3, d = Math.hypot(x - r.px[p], y - r.px[p + 1], z - r.px[p + 2]);
      if (d < minStep) { r.head = (r.head - 1 + PTS) % PTS; r.n--; }
    }
    const i = r.head * 3; r.px[i] = x; r.px[i + 1] = y; r.px[i + 2] = z; r.born[r.head] = this.time; r.w[r.head] = w; r.head = (r.head + 1) % PTS; r.n = Math.min(PTS, r.n + 1);
  }
  end(id: number) { this.rs[id].until = this.time + this.rs[id].life; }
  cut(id: number) { this.rs[id].n = 0; }
  /** A jagged line that is drawn once and fades: lightning. */
  bolt(id: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number, c: THREE.Color, rand: () => number, life = .16) {
    this.begin(id, Rib.Bolt, c, c, life, 1, 0); const N = 14;
    for (let i = 0; i <= N; i++) { const t = i / N, j = Math.sin(t * Math.PI) * .55; this.push(id, x0 + (x1 - x0) * t + (rand() - .5) * j, y0 + (y1 - y0) * t + (rand() - .5) * j * .4, z0 + (z1 - z0) * t + (rand() - .5) * j, w, 0); }
  }
  update(dt: number, cam: THREE.Camera) {
    this.time += dt; this.mat.uniforms.uTime.value = this.time;
    const o = this.buf.array as Float32Array, { a, b, c } = this; let any = false;
    for (let ri = 0; ri < this.count; ri++) {
      const r = this.rs[ri], base = ri * PTS * VPP * F; let live = 0;
      if (r.alive && r.n > 1) for (let k = 0; k < r.n; k++) { // k = 0 newest
        const j = (r.head - 1 - k + PTS * 2) % PTS, age = (this.time - r.born[j]) / r.life; if (age >= 1) break; live++;
        const j2 = k + 1 < r.n ? (j - 1 + PTS) % PTS : j, j1 = k > 0 ? (j + 1) % PTS : j;
        b.set(r.px[j1 * 3] - r.px[j2 * 3], r.px[j1 * 3 + 1] - r.px[j2 * 3 + 1], r.px[j1 * 3 + 2] - r.px[j2 * 3 + 2]);
        a.set(r.px[j * 3], r.px[j * 3 + 1], r.px[j * 3 + 2]); c.copy(cam.position).sub(a).cross(b); const l = c.length(); if (l > 1e-6) c.multiplyScalar(1 / l);
        const t = Math.max(age, k / (PTS - 1)), w = r.w[j] * .5 * (r.taper ? 1 - t * r.taper : 1), al = r.alpha * (1 - t) * (r.taper ? 1 - Math.pow(t, 3) : 1), u = (r.dist + j) * .25;
        for (let s = 0; s < 2; s++) { const q = base + (k * 2 + s) * F, sg = s ? 1 : -1; o[q] = a.x + c.x * w * sg; o[q + 1] = a.y + c.y * w * sg; o[q + 2] = a.z + c.z * w * sg; o[q + 3] = u; o[q + 4] = sg;
          o[q + 5] = r.c1.r + (r.c2.r - r.c1.r) * t; o[q + 6] = r.c1.g + (r.c2.g - r.c1.g) * t; o[q + 7] = r.c1.b + (r.c2.b - r.c1.b) * t; o[q + 8] = al; o[q + 9] = r.style; o[q + 10] = 0; }
      }
      // Collapse the unused tail onto the last live vertex.
      const lastQ = base + Math.max(0, live * 2 - 1) * F;
      for (let v = live * 2; v < PTS * 2; v++) { const q = base + v * F; if (live) { o[q] = o[lastQ]; o[q + 1] = o[lastQ + 1]; o[q + 2] = o[lastQ + 2]; } else o[q] = o[q + 1] = o[q + 2] = 0; o[q + 8] = 0; }
      if (live) any = true;
    }
    this.mesh.visible = any; if (any) this.buf.needsUpdate = true;
  }
  clear() { for (const r of this.rs) { r.n = 0; r.alive = false; } }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
