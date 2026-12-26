import { Group, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Character } from '../src/characters/character';
import { Player } from '../src/player/controller';

/** As much of a guest as has a place in the room. */
const body = (): Character => Object.assign(Object.create(Character.prototype) as Character, { group: new Group(), stepped: false });

it('faces the same way in new clothes as in the old ones, whichever way that is, and turns from there', () => {
  for (let yaw = -Math.PI; yaw <= Math.PI; yaw += Math.PI / 12) {
    const was = body(), into = body(), player = { character: was };
    was.place(1, 2, yaw, 3);
    Player.prototype.change.call(player as unknown as Player, into);
    expect(player.character).toBe(into);
    expect(into.group.position.toArray()).toEqual([1, 3, 2]);
    for (const next of [yaw, yaw + 0.4, 2.75, -2.75, 0]) {
      if (next !== yaw) into.place(1, 2, next, 3);
      const to = into.group.getWorldDirection(new Vector3());
      expect(to.x, `${yaw} then ${next}`).toBeCloseTo(Math.sin(next)); expect(to.z, `${yaw} then ${next}`).toBeCloseTo(Math.cos(next)); expect(to.y).toBeCloseTo(0);
    }
  }
});
