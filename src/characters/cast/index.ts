import { fingerBones } from '../grasp';
import type { CharacterSpec } from '../spec';
import { bear } from './bear';
import { cat } from './cat';
import { crow } from './crow';
import { dragon } from './dragon';
import { fox } from './fox';
import { monkey } from './monkey';
import { owl } from './owl';
import { penguin } from './penguin';
import { rabbit } from './rabbit';
import { raccoon } from './raccoon';
import { rat } from './rat';

export const CAST: readonly (() => CharacterSpec)[] = [fox, bear, rabbit, raccoon, cat, rat, crow, owl, dragon, penguin, monkey].map((make) => () => {
  const spec = make();
  return { ...spec, bones: [...spec.bones, ...fingerBones(spec.bones.find((b) => b.name === 'handL')!.pos, spec.paws.grip)] };
});
