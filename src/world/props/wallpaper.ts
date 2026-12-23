import { RepeatWrapping, type Texture } from 'three';
import { loadPhotos } from '../../render/photos';

/**
 * The house's wallpaper: a photograph of a real one, a crimson damask of ribbons and flower vases,
 * 1905, in the Cooper Hewitt, Smithsonian Design Museum (Commons: "Sidewall - Google Art Project
 * (6815728).jpg", marked public domain there, checked 2026-12-23). Cut to exactly one repeat, so
 * it hangs without a seam, and its red quietened as twenty years on a wall would. `width` is how
 * wide one repeat is hung, in metres: judged by eye, the museum's own measure was not looked up.
 */
export const WALLPAPER = { file: 'wallpaper/damask.jpg', width: 0.52, aspect: 1237 / 1024 } as const;

/** The paper's photograph, sized for walls whose texture coordinates are in metres (render/geometry.ts worldUV). */
export async function loadWallpaper(base: string): Promise<Texture> {
  const { damask } = await loadPhotos(base, { damask: WALLPAPER.file });
  damask.wrapS = damask.wrapT = RepeatWrapping;
  damask.repeat.set(1 / WALLPAPER.width, 1 / (WALLPAPER.width * WALLPAPER.aspect));
  return damask;
}
