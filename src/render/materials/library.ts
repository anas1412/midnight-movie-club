import { Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, type ColorRepresentation, type Material, type Texture } from 'three';
import { laterMaps, maps, type Baked, type PBRMaps } from '../textures/bake';
import { TEXTURES, type TextureName } from '../textures';

export interface Cloths { start(names: Iterable<TextureName>): void; all(): Promise<unknown> }

export interface Materials {
  readonly floor: Material;
  readonly wallpaper: Material;
  readonly plaster: Material;
  readonly brass: Material;
  readonly iron: Material;
  readonly straw: Material;
  readonly paper: Material;
  readonly bakelite: Material;
  readonly brick: Material;
  readonly stone: Material;
  wood(color: ColorRepresentation, gloss?: number): Material;
  velvet(color: ColorRepresentation): Material;
  leather(color: ColorRepresentation): Material;
  felt(color: ColorRepresentation): Material;
  maps(name: TextureName): PBRMaps;
  glow(color: ColorRepresentation, strength: number): MeshBasicMaterial;
  provide(makers: Partial<Record<TextureName, () => Promise<Baked>>>): Cloths;
}

export function createMaterials(papers: { wall?: Texture } = {}): Materials {
  const textures = new Map<TextureName, PBRMaps>();
  const coming = new Map<TextureName, (maps: { fill(b: Baked): void }) => void>();
  const tex = (name: TextureName): PBRMaps => {
    let t = textures.get(name);
    if (!t) {
      const later = coming.get(name);
      if (later) { const blank = laterMaps(); later(blank); t = blank.maps; } else t = maps(TEXTURES[name]());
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

  const finer = <T extends Material>(m: T, times: number): T => { m.userData.lightDetail = times; return m; };
  const folded = <T extends Material>(m: T): T => finer(m, 3);

  return {
    get floor() { return cached('floor', () => new MeshStandardMaterial({ ...tex('planks'), color: 0x9a6a44 })); },
    get wallpaper() { return cached('wallpaper', () => new MeshStandardMaterial({ map: papers.wall ?? null, color: 0xb9a596, roughness: 0.88 })); },
    get plaster() { return cached('plaster', () => finer(new MeshStandardMaterial({ ...tex('distemper'), color: 0x9b8a72 }), 2)); },
    get brass() { return cached('brass', () => new MeshStandardMaterial({ color: 0xc9a24b, metalness: 1, roughness: 0.3, envMapIntensity: 4 })); },
    get iron() { return cached('iron', () => new MeshStandardMaterial({ color: 0x1c1a18, metalness: 0.8, roughness: 0.5, envMapIntensity: 3 })); },
    get straw() { return cached('straw', () => new MeshStandardMaterial({ ...tex('straw'), color: 0xe6d3a0 })); },
    get paper() { return cached('paper', () => new MeshStandardMaterial({ color: 0xede0c4, roughness: 0.9 })); },
    get bakelite() { return cached('bakelite', () => new MeshPhysicalMaterial({ color: 0x15100d, roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 3 })); },
    get brick() { return cached('brick', () => new MeshStandardMaterial({ ...tex('brick') })); },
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
    provide(makers) {
      const started = new Map<TextureName, Promise<void>>(), each = Object.keys(makers) as TextureName[];
      const start = (name: TextureName): Promise<void> => {
        let going = started.get(name);
        if (!going) {
          let blank: { fill(b: Baked): void } | null = null, here: Baked | null = null;
          going = makers[name]!().then((baked) => { if (blank) blank.fill(baked); else here = baked; });
          started.set(name, going);
          coming.set(name, (maps) => { if (here) { maps.fill(here); here = null; } else blank = maps; });
        }
        return going;
      };
      for (const name of each) coming.set(name, (maps) => { void start(name); coming.get(name)!(maps); });
      return { start: (names) => { for (const name of names) if (makers[name]) void start(name); }, all: () => Promise.all(each.map(start)) };
    },
  };
}
