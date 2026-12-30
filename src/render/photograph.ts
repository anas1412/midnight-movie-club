import { HalfFloatType, PerspectiveCamera, RenderTarget, RGBAFormat, WebGPUCoordinateSystem, type Scene, type Vector3Like, type WebGPURenderer } from 'three/webgpu';

export interface View { eye: Vector3Like; toward: Vector3Like; side: number; down: number; up: number; fine: number; far: number }

export async function photograph(renderer: WebGPURenderer, scene: Scene, { eye, toward, side, down, up, fine, far }: View): Promise<Blob> {
  const tall = Math.max(down, up), width = Math.round(side * 2 * fine), full = tall * 2 * fine, height = Math.round((down + up) * fine);
  const camera = new PerspectiveCamera((2 * Math.atan(tall) * 180) / Math.PI, side / tall, 0.05, far);
  camera.setViewOffset(width, full, 0, (tall - up) * fine, width, height);
  camera.position.copy(eye);
  camera.lookAt(eye.x + toward.x, eye.y + toward.y, eye.z + toward.z);
  camera.updateMatrixWorld();
  const target = new RenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, samples: 4 });
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  const px = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height) as Uint16Array;
  target.dispose();
  const { DataUtils } = await import('three');
  const canvas = new OffscreenCanvas(width, height), g = canvas.getContext('2d')!, out = g.createImageData(width, height);
  const stride = px.length / height, topFirst = renderer.coordinateSystem === WebGPUCoordinateSystem;
  for (let y = 0; y < height; y++) {
    const row = (topFirst ? y : height - 1 - y) * stride;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const light = Math.max(0, DataUtils.fromHalfFloat(px[row + x * 4 + c])), v = light / (1 + light);
        const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
        out.data[i + c] = s * 255 + Math.random();
      }
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.92 });
}
