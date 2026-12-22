declare module 'n8ao' {
  import type { Pass } from 'postprocessing'; import type { Scene, Camera, Color } from 'three';
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, w: number, h: number);
    configuration: { aoSamples: number; aoRadius: number; denoiseSamples: number; denoiseRadius: number; distanceFalloff: number; intensity: number; gammaCorrection: boolean; halfRes: boolean; color: Color; depthAwareUpsampling: boolean };
  }
}
