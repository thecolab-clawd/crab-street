// Quality presets. Low is a phone; ultra is "I bought a GPU for this".
import type { Quality } from '../../shared/types.ts';
export interface Preset {
  dpr: number; shadow: number; wideShadow: boolean; post: boolean; ao: 0 | 1 | 2; aa: 'msaa' | 'fxaa' | 'smaa'; bloom: boolean; mirror: number; dof: boolean;
  tex: number; aniso: number; env: number; lights: number; detail: 0 | 1 | 2; blob: number; particles: number;
}
export const PRESETS: Record<Quality, Preset> = {
  low:    { dpr: 1,    shadow: 1024, wideShadow: false, post: false, ao: 0, aa: 'msaa', bloom: false, mirror: 0,   dof: false, tex: 256, aniso: 2,  env: 64,  lights: 1, detail: 0, blob: .75, particles: .35 },
  medium: { dpr: 1.25, shadow: 2048, wideShadow: false, post: true,  ao: 0, aa: 'fxaa', bloom: true,  mirror: 0,   dof: false, tex: 512, aniso: 4,  env: 128, lights: 2, detail: 1, blob: .5,  particles: .6 },
  high:   { dpr: 1.5,  shadow: 3072, wideShadow: true,  post: true,  ao: 1, aa: 'smaa', bloom: true,  mirror: .5,  dof: true,  tex: 512, aniso: 8,  env: 256, lights: 4, detail: 2, blob: .35, particles: 1 },
  ultra:  { dpr: 2,    shadow: 4096, wideShadow: true,  post: true,  ao: 2, aa: 'smaa', bloom: true,  mirror: .75, dof: true,  tex: 512, aniso: 16, env: 256, lights: 4, detail: 2, blob: .3,  particles: 1.4 },
};
export const ORDER: Quality[] = ['low', 'medium', 'high', 'ultra'];
/** Software GL never adapts: it would only turn test screenshots to mush. */
export const isSoftware = (gpu: string) => /swiftshader|llvmpipe|software/i.test(gpu);
export function gpuName(gl: WebGL2RenderingContext) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
}
/** Starting preset for 'auto'. The governor only ever steps down, so this errs low for anything that shares its memory with the CPU. */
export function classify(gpu: string, phone: boolean, tablet = false): Quality {
  if (isSoftware(gpu)) return 'low';
  if (phone) return /apple gpu|adreno \(tm\) (7[3-9]|8)|xclipse|immortalis|mali-g(7[1-9]|[6-9]1[05])\d?/i.test(gpu) && !/mali-g(57|52|68)/i.test(gpu) ? 'medium' : 'low';
  if (tablet) return 'medium';
  if (/rtx [3-9]0[6-9]0|rtx [2-5]080|radeon rx (6[7-9]|7[7-9]|9)\d{2}|apple m\d+ (max|ultra)/i.test(gpu)) return 'ultra';
  if (/rtx|gtx (9[6-8]0|1[06][5-8]0)|quadro|radeon (rx|pro)|arc\W*(tm\W*)?\s*[ab]\d{3}|apple m\d/i.test(gpu)) return 'high';
  if (/hd graphics( [2-5]\d{2,3}|\b(?! 6))|gma|mali|adreno|gt [2-7]\d\d|geforce [89]\d{2}m|radeon (hd|r[2-5])/i.test(gpu) && !/uhd/i.test(gpu)) return 'low';
  // Iris, UHD, Vega and Radeon integrated, and names we are not told: a laptop until proven otherwise.
  return 'medium';
}
export function guess(gpu: string): Quality { const touch = matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) < 600; return classify(gpu, touch && small, touch && !small && /apple gpu|adreno|mali|powervr/i.test(gpu)); }
