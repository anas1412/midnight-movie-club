import { Box3, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { expect, it } from 'vitest';
import { DRINKS } from '../src/play/drinks';
import { Laid, SPOTS } from '../src/play/laid';
import { TREATS } from '../src/play/snacks';
import { emptySpread, PLACES, type Dish } from '../src/play/spread';
import type { Materials } from '../src/render/materials/library';
import { COCKTAIL } from '../src/world/layout';

const plain = new MeshBasicMaterial();
const mats = new Proxy({}, { get: (_, k) => (['brass', 'paper'].includes(String(k)) ? plain : () => plain) }) as unknown as Materials;
const solid = (o: Object3D): Box3 => { const b = new Box3(); o.updateWorldMatrix(true, true); o.traverse((m) => { if (m instanceof Mesh && m.visible) b.union(new Box3().setFromObject(m, true)); }); return b; };
const everything: Dish[] = [...DRINKS.map((_, which) => ({ what: 'glass' as const, which, left: 1 })), ...TREATS.map((_, which) => ({ what: 'snack' as const, which, left: 1 }))];

it('has a place for each thing that may lie there', () => expect(SPOTS).toHaveLength(PLACES));

it('stands or lays every drink and treat on the table top, inside its rim and clear of the others', () => {
  for (const dish of everything) {
    const laid = new Laid(mats), s = emptySpread();
    s.things = SPOTS.map((_, i) => ({ id: i + 1, ...dish }));
    laid.show(s);
    const boxes = laid.group.children.map(solid), name = `${dish.what} ${dish.which}`;
    boxes.forEach((b, i) => {
      expect(Math.abs(b.min.y), name).toBeLessThan(0.004);
      expect(Math.max(b.max.x, -b.min.x), name).toBeLessThan(COCKTAIL.w / 2 - 0.04); expect(Math.max(b.max.z, -b.min.z), name).toBeLessThan(COCKTAIL.d / 2 - 0.04);
      for (const other of boxes.slice(i + 1)) expect(b.intersectsBox(other), name).toBe(false);
    });
  }
});

it('takes away what was taken and leaves the rest where it was', () => {
  const laid = new Laid(mats), s = emptySpread();
  s.things[0] = { id: 1, ...everything[0] }; s.things[3] = { id: 2, ...everything[1] };
  laid.show(s); const rest = laid.group.children[1];
  s.things[0] = null; laid.show(s); expect(laid.group.children).toEqual([rest]);
});

it('lifts the one that is being chosen, and sets it back', () => {
  const laid = new Laid(mats), s = emptySpread();
  s.things[0] = { id: 1, ...everything[0] }; laid.show(s); laid.chosen = 1;
  for (let i = 0; i < 60; i++) laid.update(1 / 60, i / 60);
  expect(laid.group.children[0].position.y).toBeGreaterThan(0.04); laid.chosen = null;
  for (let i = 0; i < 60; i++) laid.update(1 / 60, i / 60);
  expect(laid.group.children[0].position.y).toBeLessThan(0.001);
});
