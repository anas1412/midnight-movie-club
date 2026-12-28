import { ACESFilmicToneMapping, PCFShadowMap, PMREMGenerator, Scene, SRGBColorSpace, WebGPURenderer } from 'three/webgpu';
import { placeEnvironment } from './ambience';
import { houseReflections } from './reflections';

export function createRenderer(canvas: HTMLCanvasElement, webgl = false): WebGPURenderer {
  const renderer = new WebGPURenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance', trackTimestamp: true, forceWebGL: webgl });
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

export function applyEnvironment(renderer: WebGPURenderer, scene: Scene): void {
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(houseReflections(), 0.04).texture;
  placeEnvironment(scene);
  pmrem.dispose();
}

export function gpuName(renderer: WebGPURenderer): string {
  const backend = renderer.backend as { isWebGPUBackend?: boolean; device?: { adapterInfo?: { vendor?: string; architecture?: string; description?: string } } };
  if (backend.isWebGPUBackend) {
    const info = backend.device?.adapterInfo;
    return `WebGPU ${[info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' ') || ''}`.trim();
  }
  return 'WebGL 2';
}
