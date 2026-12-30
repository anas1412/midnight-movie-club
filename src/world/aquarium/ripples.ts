import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { dice } from './shoal';

const N = 256, WAVES = 16;

export function ripples(): DataTexture {
  const roll = dice(7), sx = new Float32Array(N * N), sy = new Float32Array(N * N);
  for (let w = 0; w < WAVES; w++) {
    const far = 2 + 6 * (w / WAVES), a = roll() * Math.PI * 2, kx = Math.round(Math.cos(a) * far), ky = Math.round(Math.sin(a) * far) || 1, phase = roll() * 7, tall = 1 / Math.hypot(kx, ky) ** 1.25;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const s = Math.cos(((kx * x + ky * y) / N) * Math.PI * 2 + phase) * tall;
      sx[y * N + x] += s * kx; sy[y * N + x] += s * ky;
    }
  }
  const light = new Float32Array(N * N), BEND = 3.4, FINE = 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, r = y * N + ((x + 1) % N), d = ((y + 1) % N) * N + x;
    for (let b = 0; b < FINE; b++) for (let a = 0; a < FINE; a++) {
      const u = a / FINE, v = b / FINE;
      const px = x + u + BEND * (sx[i] + (sx[r] - sx[i]) * u + (sx[d] - sx[i]) * v), py = y + v + BEND * (sy[i] + (sy[r] - sy[i]) * u + (sy[d] - sy[i]) * v);
      const fx = Math.floor(px), fy = Math.floor(py), p = px - fx, q = py - fy, x0 = ((fx % N) + N) % N, y0 = ((fy % N) + N) % N, x1 = (x0 + 1) % N, y1 = (y0 + 1) % N, e = 1 / (FINE * FINE);
      light[y0 * N + x0] += (1 - p) * (1 - q) * e; light[y0 * N + x1] += p * (1 - q) * e; light[y1 * N + x0] += (1 - p) * q * e; light[y1 * N + x1] += p * q * e;
    }
  }
  const px = new Uint8Array(N * N * 4), to8 = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < N * N; i++) px.set([to8(light[i] / 5), to8(sx[i] * 0.12 + 0.5), to8(sy[i] * 0.12 + 0.5), 255], i * 4);
  const t = new DataTexture(px, N, N, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
