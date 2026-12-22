// Quality presets. Low is a phone; ultra is "I bought a GPU for this".
import type { Quality } from '../../shared/types.ts';
export interface Preset {
  dpr: number; shadow: number; wideShadow: boolean; post: boolean; ao: 0 | 1 | 2; aa: 'none' | 'fxaa' | 'smaa'; bloom: boolean; mirror: number; dof: boolean;
  tex: number; aniso: number; env: number; lights: number; detail: 0 | 1 | 2; blob: number; particles: number;
}
export const PRESETS: Record<Quality, Preset> = {
  low:    { dpr: 1,    shadow: 1024, wideShadow: false, post: false, ao: 0, aa: 'none', bloom: false, mirror: 0,   dof: false, tex: 256, aniso: 2,  env: 64,  lights: 1, detail: 0, blob: .75, particles: .35 },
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
export function guess(gpu: string): Quality {
  if (isSoftware(gpu)) return 'low';
  const touch = matchMedia('(pointer: coarse)').matches, mobile = touch && Math.min(screen.width, screen.height) < 900;
  if (mobile) return /apple gpu|adreno \(tm\) (7[3-9]|8)|xclipse|immortalis/i.test(gpu) ? 'medium' : 'low';
  if (/rtx|radeon rx [67]\d{3}|apple m\d+ (pro|max|ultra)|arc a7/i.test(gpu)) return 'ultra';
  if (/hd graphics [2-5]\d{3}|uhd graphics 6|mali|adreno|gt 7|gtx [67]\d0m?/i.test(gpu)) return 'medium';
  return 'high';
}
