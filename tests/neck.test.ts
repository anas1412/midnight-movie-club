import { describe, expect, it } from 'vitest';
import { buildCharacter } from '../src/characters/body';
import { CAST } from '../src/characters/cast';
import { lighterReady } from '../src/characters/lighter';
import { Rig } from '../src/characters/rig';
import { measure } from '../src/characters/tailoring/form';

describe.each(CAST.map((make) => make()))('the neck of the $name', (spec) => {
  it('has no hole between the head and the collar', async () => {
    await lighterReady;
    const rig = new Rig(spec.bones), fig = measure(spec, rig), foot = fig.form.level(fig.neck).y, { skin } = buildCharacter(spec, rig, 0.03);
    const at = skin.getAttribute('position'), index = skin.index!, edges = new Map<string, number>();
    for (let t = 0; t < index.count; t += 3) for (let k = 0; k < 3; k++) {
      const a = index.getX(t + k), b = index.getX(t + ((k + 1) % 3)), key = a < b ? `${a} ${b}` : `${b} ${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    // An edge with a triangle on one side only is the rim of a hole. The one rim there is, is under the collar.
    const rims = [...edges].filter(([, n]) => n === 1).flatMap(([key]) => key.split(' ').map(Number))
      .filter((i) => Math.hypot(at.getX(i), at.getZ(i)) < fig.neckR * 1.6 && at.getY(i) > foot + 0.02 && at.getY(i) < foot + 0.12);
    expect(rims).toEqual([]);
  }, 60000);
});
