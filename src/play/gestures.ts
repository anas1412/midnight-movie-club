import type { Vector3 } from 'three';
import { TableHands } from '../characters/hands';
import type { Player } from '../player/controller';

export class Gestures {
  private all = new Map<Player, TableHands>();

  constructor(private rests: (p: Player) => readonly [Vector3, Vector3], private always: (p: Player) => boolean = () => true) {}

  of(p: Player): TableHands {
    let hands = this.all.get(p);
    if (!hands) this.all.set(p, (hands = new TableHands(this.rests(p))));
    return hands;
  }
  update(dt: number, here: readonly Player[]): void {
    for (const p of [...this.all.keys()]) if (!here.includes(p)) { p.hands = null; this.all.delete(p); }
    for (const p of here) { const hands = this.of(p); hands.update(dt); p.hands = hands.busy || this.always(p) ? hands : null; }
  }
}
