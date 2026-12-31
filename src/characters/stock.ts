import { otter } from './cast/otter';
import { spider } from './cast/spider';
import { tortoise } from './cast/tortoise';
import { PIECES, type PieceId } from './pieces';
import type { CharacterSpec } from './spec';
import { CAME_AS, dressed, outfitOf } from './wardrobe';

export type StockName = 'keeper' | 'barman' | 'teller' | PieceId;
const FOX = 0, CAT = 4;

export function stockSpec(what: StockName): CharacterSpec {
  if (what === 'keeper') return spider();
  if (what === 'barman') return otter();
  if (what === 'teller') return tortoise();
  const piece = PIECES.find((p) => p.id === what)!, i = piece.wear.skirt ? CAT : FOX, spec = dressed(i, [CAME_AS[0], outfitOf(i, piece)[1], 1, 1, 0]);
  return { ...spec, paws: { ...spec.paws, claws: [] } };
}
