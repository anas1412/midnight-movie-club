import { spread, type Atlas, type Flat } from './lightmap-uv';
import { join, type Joined, type Sides } from './weld';

export interface LightJob { shapes: Flat[]; density: number; sides: Sides[] }
export interface LightDone { atlas: Atlas; joined: Joined[] }

export function lightWork({ shapes, density, sides }: LightJob): LightDone {
  const { atlas, uvs } = spread(shapes, density);
  return { atlas, joined: sides.map((of, i) => join({ ...of, uv1: { array: uvs[i], itemSize: 2 } })) };
}
