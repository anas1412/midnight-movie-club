import { Box3, Group } from 'three';
import type { Materials } from '../render/materials/library';
import { COCKTAIL } from '../world/layout';
import { DRINKS, Glass } from './drinks';
import { Snack, TREATS } from './snacks';
import type { Spread, Thing } from './spread';

export const SPOTS = [-0.36, -0.12, 0.12, 0.36].flatMap((x, i) => [-1, 1].map((s) => ({ x: x * COCKTAIL.w / 1.24, z: s * (0.13 + (i % 2) * 0.03), turn: i * 1.3 + s })));
const RAISED = 0.05;

interface Shown { root: Group; is: Glass | Snack }

export class Laid {
  readonly group = new Group();
  private shown = new Map<number, Shown>();
  chosen: number | null = null;

  constructor(private mats: Materials) {}

  show(s: Spread): void {
    for (const [id, one] of this.shown) if (!s.things.some((t) => t?.id === id)) { one.is.dispose(); one.root.removeFromParent(); this.shown.delete(id); }
    s.things.forEach((t, i) => { if (t && !this.shown.has(t.id)) this.shown.set(t.id, this.put(t, i)); });
  }

  private put(t: Thing, at: number): Shown {
    const root = new Group(), is = t.what === 'glass' ? new Glass(this.mats, DRINKS[t.which]) : new Snack(this.mats, t.which), spot = SPOTS[at];
    is.fill(t.left);
    if (t.what === 'snack' && !TREATS[t.which].box) is.group.rotation.z = Math.PI / 2;
    const box = new Box3().setFromObject(is.group, true), flat = is.group.rotation.z !== 0;
    if (flat) is.group.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    root.add(is.group);
    root.position.set(spot.x, 0, spot.z); root.rotation.y = spot.turn;
    this.group.add(root);
    return { root, is };
  }

  update(dt: number, clock: number): void {
    for (const [id, one] of this.shown) {
      one.root.position.y += ((id === this.chosen ? RAISED : 0) - one.root.position.y) * Math.min(1, dt * 12);
      if (one.is instanceof Glass) one.is.tick(clock);
    }
  }
}
