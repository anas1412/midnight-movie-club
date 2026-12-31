import { ImageBitmapLoader, SRGBColorSpace, Texture } from 'three';
import { letGo } from './once';

export async function loadPhotos<N extends string>(base: string, files: Record<N, string>): Promise<Record<N, Texture>> {
  const loader = new ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' });
  const names = Object.keys(files) as N[];
  const images = await Promise.all(names.map((name) => loader.loadAsync(`${base}${files[name]}`)));
  const out = {} as Record<N, Texture>;
  names.forEach((name, i) => {
    const tex = new Texture(images[i]);
    tex.flipY = false;
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    out[name] = letGo(tex);
  });
  return out;
}
