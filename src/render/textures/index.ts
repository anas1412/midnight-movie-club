import type { Baked } from './bake';
import { bricks } from './brick';
import { cloth, hide, straw } from './fabric';
import { flags, leaves, setts, slates } from './street';
import { distemper, plaster } from './wallpaper';
import { fairisle, flannel, herringbone, knit, poplin, quilted, rib, satin, worsted } from './weave';
import { grain, planks } from './wood';

/**
 * Every generated texture, by name. The same functions run in the loading worker and,
 * for anything wanted before the worker has sent it, on the spot.
 */
export const TEXTURES = {
  planks: () => planks(),
  grain: () => grain(),
  plaster: () => plaster(),
  distemper: () => distemper(),
  pile: () => cloth(1, 61),
  woven: () => cloth(0.25, 67),
  hide: () => hide(),
  straw: () => straw(),
  brick: () => bricks(),
  setts: () => setts(),
  flags: () => flags(),
  slates: () => slates(),
  leaves: () => leaves(),
  worsted, herringbone, flannel, poplin, satin, quilted: () => quilted(), knit, fairisle, rib,
} satisfies Record<string, () => Baked>;

export type TextureName = keyof typeof TEXTURES;
