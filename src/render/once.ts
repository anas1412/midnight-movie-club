import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';

export function letGo(texture: Texture): Texture {
  texture.onUpdate = () => {
    texture.onUpdate = null;
    const image = texture.image as { close?: () => void; data?: unknown; getContext?: unknown; width: number; height: number };
    if (image.close) image.close();
    else if (image.getContext) image.width = image.height = 0;
    else image.data = null;
  };
  return texture;
}

type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const waiting: { texture: CanvasTexture; w: number; h: number; paint: Paint }[] = [];

function canvas(w: number, h: number, paint?: Paint): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  paint?.(c.getContext('2d')!, c.width, c.height);
  return c;
}
function textured(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export const redrawn = (w: number, h: number, paint: Paint): CanvasTexture => textured(canvas(w, h, paint));

export function drawn(w: number, h: number, paint: Paint): CanvasTexture {
  const texture = textured(canvas(1, 1));
  waiting.push({ texture, w, h, paint });
  return texture;
}

function paintNext(upload: (texture: Texture) => void): void {
  const { texture, w, h, paint } = waiting.shift()!;
  texture.dispose();
  texture.image = canvas(w, h, paint);
  texture.needsUpdate = true;
  upload(letGo(texture));
}

const PER_SECOND = 40;
let due = 0;
export function paintDue(seconds: number, upload: (texture: Texture) => void): void {
  due = Math.min(due + seconds * PER_SECOND, waiting.length);
  for (; due >= 1; due--) paintNext(upload);
}

export const paintingTime = (state: string, dt: number): number => (state === 'title' ? dt : Infinity);

export const stillBlank = (): boolean => waiting.length > 0;
