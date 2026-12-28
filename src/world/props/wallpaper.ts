import { RepeatWrapping, type Texture } from 'three';
import { loadPhotos } from '../../render/photos';

export const WALLPAPER = { file: 'wallpaper/damask.jpg', width: 0.52, aspect: 1237 / 1024 } as const;

export async function loadWallpaper(base: string): Promise<Texture> {
  const { damask } = await loadPhotos(base, { damask: WALLPAPER.file });
  damask.wrapS = damask.wrapT = RepeatWrapping;
  damask.repeat.set(1 / WALLPAPER.width, 1 / (WALLPAPER.width * WALLPAPER.aspect));
  return damask;
}
