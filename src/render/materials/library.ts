import { Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, type ColorRepresentation, type Material, type Texture } from 'three';
import { maps, type Baked, type PBRMaps } from '../textures/bake';
import { TEXTURES, type TextureName } from '../textures';

/** Every surface in the game comes from here, so the look stays consistent. */
export interface Materials {
  readonly floor: Material;
  readonly wallpaper: Material;
  readonly plaster: Material;
  readonly brass: Material;
  readonly iron: Material;
  readonly straw: Material;
  readonly paper: Material;
  readonly bakelite: Material;
  /** The house's outside: brick, and the dressed stone round its doors, windows and corners. */
  readonly brick: Material;
  readonly stone: Material;
  /** Polished or oiled wood in the given colour. */
  wood(color: ColorRepresentation, gloss?: number): Material;
  /** Deep-pile cloth: sofas, curtains, cushions. */
  velvet(color: ColorRepresentation): Material;
  /** Polished upholstery hide. */
  leather(color: ColorRepresentation): Material;
  /** Matte pressed cloth: clothes, puppet felt. */
  felt(color: ColorRepresentation): Material;
  /** A generated texture's own maps, for a material made elsewhere: the guests' clothes. */
  maps(name: TextureName): PBRMaps;
  /** A surface that gives off light. Values above 1 bloom. */
  glow(color: ColorRepresentation, strength: number): MeshBasicMaterial;
  /**
   * Hands over a texture made elsewhere (the loading worker). A texture is made once, when a
   * material first wants it: from what was handed over, or on the spot if nothing has been yet.
   */
  provide(name: TextureName, pixels: Baked): void;
}

/** `papers.wall` is the wallpaper's photograph, handed over before the first wall is built. */
export function createMaterials(papers: { wall?: Texture } = {}): Materials {
  const textures = new Map<TextureName, PBRMaps>();
  const pending = new Map<TextureName, Baked>();
  const tex = (name: TextureName): PBRMaps => {
    let t = textures.get(name);
    if (!t) {
      t = maps(pending.get(name) ?? TEXTURES[name]());
      pending.delete(name);
      textures.set(name, t);
    }
    return t;
  };
  const cache = new Map<string, Material>();
  const cached = <T extends Material>(key: string, make: () => T): T => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key) as T;
  };
  const hex = (c: ColorRepresentation): string => new Color(c).getHexString();

  /** Its baked light has `times` the texels each way (lightmap.ts). */
  const finer = <T extends Material>(m: T, times: number): T => { m.userData.lightDetail = times; return m; };
  /** Soft, folded and buttoned things turn from light to shade within centimetres: their baked light is finer (lightmap.ts). */
  const folded = <T extends Material>(m: T): T => finer(m, 3);

  return {
    get floor() { return cached('floor', () => new MeshStandardMaterial({ ...tex('planks'), color: 0x9a6a44 })); },
    get wallpaper() { return cached('wallpaper', () => new MeshStandardMaterial({ map: papers.wall ?? null, color: 0xb9a596, roughness: 0.88 })); },
    // Ceilings and cornices. Plain and pale, they show the edge of every pool of light on them: baked finer.
    get plaster() { return cached('plaster', () => finer(new MeshStandardMaterial({ ...tex('distemper'), color: 0x9b8a72 }), 2)); },
    get brass() { return cached('brass', () => new MeshStandardMaterial({ color: 0xc9a24b, metalness: 1, roughness: 0.3, envMapIntensity: 4 })); },
    get iron() { return cached('iron', () => new MeshStandardMaterial({ color: 0x1c1a18, metalness: 0.8, roughness: 0.5, envMapIntensity: 3 })); },
    get straw() { return cached('straw', () => new MeshStandardMaterial({ ...tex('straw'), color: 0xe6d3a0 })); },
    get paper() { return cached('paper', () => new MeshStandardMaterial({ color: 0xede0c4, roughness: 0.9 })); },
    get bakelite() { return cached('bakelite', () => new MeshPhysicalMaterial({ color: 0x15100d, roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 3 })); },
    get brick() { return cached('brick', () => new MeshStandardMaterial({ ...tex('brick') })); },
    // Portland stone: the plaster's grain, paler and cooler.
    get stone() { return cached('stone', () => new MeshStandardMaterial({ ...tex('plaster'), color: 0xc9c2b2, roughness: 1 })); },
    wood: (color, gloss = 0.5) =>
      cached(`wood:${hex(color)}:${gloss}`, () =>
        new MeshStandardMaterial({ ...tex('grain'), color, roughness: 1.35 - gloss * 0.7, envMapIntensity: 1 + gloss * 2 })),
    velvet: (color) =>
      cached(`velvet:${hex(color)}`, () => {
        const sheen = new Color(color).lerp(new Color(0xffffff), 0.45);
        return folded(new MeshPhysicalMaterial({ ...tex('pile'), color, sheen: 1, sheenColor: sheen, sheenRoughness: 0.45, side: DoubleSide }));
      }),
    leather: (color) =>
      cached(`leather:${hex(color)}`, () => folded(new MeshStandardMaterial({ ...tex('hide'), color, roughness: 1, envMapIntensity: 1.6 }))),
    felt: (color) =>
      cached(`felt:${hex(color)}`, () => {
        const sheen = new Color(color).lerp(new Color(0xffffff), 0.3);
        return new MeshPhysicalMaterial({ ...tex('woven'), color, sheen: 0.6, sheenColor: sheen, sheenRoughness: 0.7 });
      }),
    maps: tex,
    glow: (color, strength) => {
      const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength) });
      m.toneMapped = true;
      return m;
    },
    provide(name, pixels) {
      if (!textures.has(name)) pending.set(name, pixels);
    },
  };
}
