// Owns the renderer, camera, post chain and quality. Courts and characters only ever add things to `scene`.
import * as THREE from 'three';
import { BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, FXAAEffect, RenderPass, SMAAEffect, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { CourtView, Quality, Settings } from '../../shared/types.ts';
import { PITCH } from '../../shared/constants.ts';
import { GradeEffect } from './grade.ts';
import { finiteAO } from './finite.ts';
import { FloorMirror } from './mirror.ts';
import { LAYER_NOENV, LAYER_NOMIRROR, OUT_GLSL, U, clamp, noiseTex } from './util.ts';
import { Governor } from './governor.ts';
import { OPEN, ROOM, type Room } from './room.ts';
import { PRESETS, gpuName, guess, isSoftware, type Preset } from './quality.ts';

type Look = CourtView['look'];
export interface Stage {
  readonly scene: THREE.Scene; readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  /** The preset in force right now (auto is resolved). */
  readonly quality: Quality; readonly preset: Preset;
  setCourt(view: CourtView | null, look?: Look): void;
  applySettings(s: Settings): void;
  resize(): void;
  render(dt: number): void;
  /** Full-screen flash added before tone mapping, fades by itself. */
  flash(color: string, amount: number): void;
  /** Metres to the focal plane; 0 turns depth of field and motion blur off. Meant for replays and menus. */
  setFocus(dist: number): void;
  onQuality(cb: (q: Quality) => void): () => void;
  /** The post chain, for tools that inspect its buffers. */ readonly composer: EffectComposer | null;
  /** Draw calls and triangles of the last frame, all passes included. */
  info(): { calls: number; triangles: number; scale: number };
  dispose(): void;
}
/** Extra hints a court may hang on its root for the stage. Optional, so any CourtView works. */
export interface CourtHints { mirror?: number; envAt?: [number, number, number]; envPower?: number; hideInMirror?: THREE.Object3D[]; ao?: number; vignette?: number; fogColor?: string;
  /** Where the match cameras may stand. */ room?: Room;
  /** Things to paint once per context (skies), and once per frame before the scene (water). */ prep?(r: THREE.WebGLRenderer): void; pre?(r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.PerspectiveCamera): void; }

export function createStage(cv: HTMLCanvasElement, settings: Settings): Stage {
  let set = settings, q: Quality = settings.quality === 'auto' ? 'high' : settings.quality;
  // The antialias flag is fixed for the life of a context, so decide it from a throwaway probe.
  if (settings.quality === 'auto') { const gl = document.createElement('canvas').getContext('webgl2'); if (gl) { q = guess(gpuName(gl)); gl.getExtension('WEBGL_lose_context')?.loseContext(); } else q = 'low'; }
  const contextAA = q === 'low', renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: contextAA, powerPreference: 'high-performance', stencil: false, alpha: false });
  const software = isSoftware(gpuName(renderer.getContext() as WebGL2RenderingContext));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false; renderer.setClearColor(0x05060a);
  U.uNoise.value = noiseTex();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(37, 16 / 9, .1, 600);
  camera.position.set(0, 8, 16); camera.lookAt(0, .4, -.6); camera.layers.enable(LAYER_NOMIRROR); camera.layers.enable(LAYER_NOENV);
  const mirror = new FloorMirror(), pmrem = new THREE.PMREMGenerator(renderer), listeners = new Set<(q: Quality) => void>();
  let preset = PRESETS[q], view: CourtView | null = null, look: Look | null = null, hints: CourtHints = {}, envRT: THREE.WebGLRenderTarget | THREE.WebGLCubeRenderTarget | null = null;
  let composer: EffectComposer | null = null, grade: GradeEffect | null = null, bloom: BloomEffect | null = null, dof: DepthOfFieldEffect | null = null, dofPass: EffectPass | null = null;
  const gov = new Governor(q, settings.quality === 'auto', settings.fpsCap || 60);
  let scale = 1, focus = 0, lost = false, W = 0, H = 0, calls = 0, tris = 0;
  const flashC = new THREE.Vector4(1, 1, 1, 0), prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4();

  // Low reached later (the governor, or the menu) finds a context without smoothing, so it draws into a four-sample buffer instead.
  let soft: THREE.WebGLRenderTarget | null = null; const softQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `uniform sampler2D t; varying vec2 q; void main(){ gl_FragColor=vec4(texture2D(t,q).rgb,1.); ${OUT_GLSL} }` })), softCam = new THREE.Camera(); softQuad.frustumCulled = false;
  function sizeSoft() { const on = preset.aa === 'msaa' && !contextAA; if (!on) { soft?.dispose(); soft = null; return; } const v = renderer.getDrawingBufferSize(new THREE.Vector2()); if (soft) soft.setSize(v.x, v.y); else soft = new THREE.WebGLRenderTarget(v.x, v.y, { type: THREE.HalfFloatType, samples: 4 }); (softQuad.material as THREE.ShaderMaterial).uniforms.t.value = soft.texture; }
  function buildPost() {
    composer?.dispose(); composer = grade = bloom = dof = dofPass = null;
    renderer.toneMapping = preset.post ? THREE.NoToneMapping : THREE.CustomToneMapping;
    if (!preset.post) return;
    composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    composer.addPass(new RenderPass(scene, camera));
    if (preset.ao) {
      const ao = new N8AOPostPass(scene, camera, 4, 4), c = ao.configuration;
      c.gammaCorrection = false; c.halfRes = preset.ao === 1; c.aoRadius = 1.1; c.distanceFalloff = .8; c.intensity = 2.6 * (hints.ao ?? 1); c.aoSamples = preset.ao === 1 ? 12 : 16; c.denoiseSamples = 6; c.denoiseRadius = 8; composer.addPass(ao); finiteAO(ao);
      // The pass switches itself off behind anything transparent. A glow adds light and hides nothing, but it was counted as a solid sheet: corners behind a lamp's halo lost their shade and lit up as bright slabs.
      const pass = ao as unknown as { renderTransparency(r: THREE.WebGLRenderer): void }, clear = pass.renderTransparency; pass.renderTransparency = r => { scene.traverse(o => { if (((o as THREE.Mesh).material as THREE.Material | undefined)?.blending === THREE.AdditiveBlending) o.userData.treatAsOpaque = true; }); clear.call(ao, r); };
    }
    if (preset.dof) { dof = new DepthOfFieldEffect(camera, { focusDistance: 8, focusRange: 5, bokehScale: 3.2, resolutionScale: .5 }); dofPass = new EffectPass(camera, dof); dofPass.enabled = focus > 0; composer.addPass(dofPass); }
    grade = new GradeEffect(); bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: .95, luminanceSmoothing: .35, intensity: 1, radius: .72, levels: 7 });
    composer.addPass(new EffectPass(camera, bloom)); composer.addPass(new EffectPass(camera, grade));
    composer.addPass(new EffectPass(camera, preset.aa === 'smaa' ? new SMAAEffect({ preset: SMAAPreset.HIGH }) : new FXAAEffect()));
  }
  function applyLook() {
    if (!look) return; const fc = new THREE.Color(hints.fogColor ?? '#0a0d14'); scene.fog = look.fog > 0 ? new THREE.FogExp2(fc, look.fog) : null; U.uFog.value.set(fc.r, fc.g, fc.b, look.fog);
    renderer.toneMappingExposure = look.exposure; grade?.set(look); if (bloom) bloom.intensity = look.bloom;
    if (grade) grade.uniforms.get('grain')!.value = set.reducedMotion ? 0 : .016;
    if (grade && hints.vignette !== undefined) grade.uniforms.get('vig')!.value = hints.vignette;
  }
  /** Fit the key light's shadow box to the pitch (tight) or pitch plus the dressing around it (wide), and snap it to texels. */
  function setupSun() {
    view?.root.traverse(o => {
      const d = o.userData; if (d.detail !== undefined) o.visible = preset.detail >= d.detail; if (d.light !== undefined) o.visible = d.light < preset.lights;
      const L = o as THREE.DirectionalLight; if (!L.isDirectionalLight || !L.castShadow) return;
      const s = L.shadow, c = s.camera, wide = preset.wideShadow, hx = PITCH.halfL + (wide ? 8 : 1.6), hz = PITCH.halfW + (wide ? 6.5 : .8);
      // Project the box corners into the light's own axes for the smallest frustum that covers them.
      L.updateMatrixWorld(); L.target.updateMatrixWorld(); const m = new THREE.Matrix4().lookAt(L.position, L.target.position, new THREE.Vector3(0, 1, 0)).setPosition(L.position).invert(), v = new THREE.Vector3(), b = new THREE.Box3();
      for (const x of [-hx, hx]) for (const z of [wide ? -hz : -hz, wide ? hz - 5 : hz]) for (const y of [0, wide ? 4 : 2.2]) b.expandByPoint(v.set(x, y, z).applyMatrix4(m));
      c.left = b.min.x; c.right = b.max.x; c.bottom = b.min.y; c.top = b.max.y; c.near = Math.max(.1, -b.max.z - (wide ? 12 : 8)); c.far = -b.min.z + 1; c.updateProjectionMatrix();
      s.mapSize.set(preset.shadow, preset.shadow); s.bias = -.0004; s.normalBias = wide ? .025 : .02; s.radius = q === 'low' ? 1 : 1.6; s.map?.dispose(); s.map = null;
    });
  }
  /** Capture the court from head height on the centre spot. Characters are not in it: it is the light they stand in. */
  function makeEnv() {
    envRT?.dispose(); envRT = null; scene.environment = null; if (!view) return;
    const t = new THREE.Scene(), old = view.root.parent, at = hints.envAt ?? [0, 2, 0], tm = renderer.toneMapping; t.add(view.root); U.uMirrorK.value = 0; renderer.toneMapping = THREE.NoToneMapping;
    try { envRT = pmrem.fromScene(t, 0, .3, 600, { size: preset.env, position: new THREE.Vector3(...at) }) as THREE.WebGLRenderTarget; scene.environment = envRT.texture; scene.environmentIntensity = hints.envPower ?? 1; }
    catch (e) { console.warn('stage: environment capture failed', e); }
    renderer.toneMapping = tm; if (old) old.add(view.root);
  }
  function resize() {
    W = Math.max(1, cv.clientWidth || innerWidth); H = Math.max(1, cv.clientHeight || innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, preset.dpr) * clamp(set.resScale || 1, .4, 1.5) * scale;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); composer?.setSize(W, H, false); sizeSoft();
    camera.aspect = W / H; camera.updateProjectionMatrix();
    mirror.resize(W * dpr, H * dpr, (hints.mirror ?? 0) > 0 ? preset.mirror : 0);
  }
  function setQuality(n: Quality) {
    q = n; preset = PRESETS[q]; scale = 1; gov.reset(q); buildPost(); setupSun(); resize(); makeEnv(); applyLook(); listeners.forEach(f => f(q));
  }
  function adapt(dt: number) {
    if (software || set.quality === 'ultra' || document.hidden) return; gov.auto = set.quality === 'auto'; gov.fps = Math.min(60, set.fpsCap || 60);
    const v = gov.push(dt); if (!v) return; if (v.quality) setQuality(v.quality); else if (v.scale) { scale = v.scale; resize(); }
  }
  const onLost = (e: Event) => { e.preventDefault(); lost = true; };
  const onRestored = () => { lost = false; hints.prep?.(renderer); buildPost(); setupSun(); resize(); makeEnv(); applyLook(); };
  cv.addEventListener('webglcontextlost', onLost); cv.addEventListener('webglcontextrestored', onRestored);
  // Resizing wipes the canvas, and the observer runs after the frame was drawn: doing it here would show one black frame. Wait for the next.
  let resized = false; const ro = new ResizeObserver(() => { resized = true; }); ro.observe(cv);
  buildPost(); resize();

  const stage: Stage = {
    scene, camera, renderer,
    get quality() { return q; }, get preset() { return preset; }, get composer() { return composer; },
    setCourt(v, l) {
      if (view && view !== v) scene.remove(view.root);
      view = v; look = l ?? v?.look ?? null; hints = (v?.root.userData.hints as CourtHints) ?? {}; Object.assign(ROOM, hints.room ?? OPEN); if (v) scene.add(v.root);
      gov.reset(q); buildPost(); setupSun(); resize(); makeEnv(); applyLook();
    },
    applySettings(s) {
      const before = set; set = s; if (s.quality !== before.quality) setQuality(s.quality === 'auto' ? guess(gpuName(renderer.getContext() as WebGL2RenderingContext)) : s.quality);
      else if (s.resScale !== before.resScale) resize();
    },
    resize,
    render(dt) {
      if (lost) return; if (resized) { resized = false; resize(); } adapt(dt); renderer.info.reset();
      flashC.w = Math.max(0, flashC.w - dt * (flashC.w * 7 + .15));
      scene.updateMatrixWorld(); camera.updateMatrixWorld();
      hints.pre?.(renderer, scene, camera);
      if (mirror.rt) { mirror.render(renderer, scene, camera, hints.mirror ?? 0, hints.hideInMirror ?? []); renderer.shadowMap.autoUpdate = U.uMirrorK.value <= 0; }
      if (composer && grade) {
        const u = grade.uniforms; u.get('flashC')!.value.copy(flashC); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        u.get('blur')!.value = set.motionBlur && focus > 0 && preset.dof ? .5 : 0; u.get('reproj')!.value.copy(prevVP).multiply(vp.clone().invert()); prevVP.copy(vp);
        composer.render(dt);
      } else { if (look) renderer.toneMappingExposure = look.exposure * (1 + flashC.w); renderer.setRenderTarget(soft); renderer.render(scene, camera); if (soft) { renderer.setRenderTarget(null); renderer.render(softQuad, softCam); } }
      renderer.shadowMap.autoUpdate = true; calls = renderer.info.render.calls; tris = renderer.info.render.triangles;
    },
    flash(color, amount) { const c = new THREE.Color(color); if (set.reducedMotion) amount *= .25; flashC.set(c.r, c.g, c.b, Math.max(flashC.w, amount)); },
    setFocus(d) { focus = d; if (dof && dofPass) { dofPass.enabled = d > 0; if (d > 0) { dof.cocMaterial.focusDistance = d; dof.cocMaterial.focusRange = Math.max(3, d * .7); } } },
    onQuality(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    info: () => ({ calls, triangles: tris, scale }),
    dispose() { ro.disconnect(); cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored); composer?.dispose(); soft?.dispose(); softQuad.geometry.dispose(); (softQuad.material as THREE.Material).dispose(); mirror.resize(1, 1, 0); envRT?.dispose(); pmrem.dispose(); renderer.dispose(); },
  };
  return stage;
}
