import { CylinderGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry } from 'three';
import { add, turned } from '../../render/geometry';
import type { Rig } from '../rig';
import { fieldAt, type Field } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { beret, ribbonBow, softHat, tassel } from './fittings';
import { dome, drape, fedora, felted, flattened, onBrow, oval, perch, pressed, seat, topOf, type Brow, type Fedora } from './hats';

/** The hats that go round the house. Each is made to the head that asks for it, whoever's it is. */

/** Where a hat sits on a guest, forward of the ears: half the crown's width, where its middle is, and how far it is tipped forward. `cut` is for a head that needs more said. */
interface Room { crown: number; z: number; tip: number; cut?: Partial<Fedora> }
const ROOM: Record<string, Room> = {
  Fox: { crown: 0.075, z: 0.08, tip: 0.44 },
  Bear: { crown: 0.1, z: 0.05, tip: 0.26 },
  Rabbit: { crown: 0.068, z: 0.072, tip: 0.46 },
  Raccoon: { crown: 0.082, z: 0.055, tip: 0.34 },
  Cat: { crown: 0.068, z: 0.068, tip: 0.42 },
  Rat: { crown: 0.078, z: 0.045, tip: 0.3 },
  Crow: { crown: 0.092, z: 0.02, tip: 0.06 },
  Owl: { crown: 0.088, z: 0.05, tip: 0.24 },
  Dragon: { crown: 0.104, z: 0.014, tip: 0.02, cut: { deep: 0.125, from: 1.4, fall: 0.05 } },
};

/** The most brim there is room for at an angle, up to `want` past the crown: it stops short of the ears, and comes round them in a curve. */
function trimmed(spec: CharacterSpec, room: Room, from: number, want: (a: number) => number): (a: number) => number {
  const ears: Field = { prims: spec.body.filter((p) => !p.paint && /^ear/.test(p.bone)) }, N = 72, up = Math.cos(room.tip), out = Math.sin(room.tip), { crown } = room, deep = room.cut?.deep ?? crown * 1.17;
  if (!ears.prims.length) return want;
  const free = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, far = want(a);
    for (let d = crown; d < far; d += 0.002) {
      const x = Math.cos(a) * d, q = Math.sin(a) * (d + deep - crown);
      for (const h of [-0.02, -0.005, 0.01, 0.025]) if (fieldAt(ears, x, from + h * up - q * out, room.z + h * out + q * up) < 0.007) return Math.max(crown + 0.006, d - 0.003);
    }
    return far;
  });
  const near = (l: number[], i: number, n: number): number[] => Array.from({ length: 2 * n + 1 }, (_, k) => l[(i + k - n + N) % N]);
  const least = free.map((_, i) => Math.min(...near(free, i, 3))), eased = least.map((_, i) => near(least, i, 3).reduce((s, v) => s + v / 7, 0));
  return (a) => { const q = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * N, i = Math.floor(q) % N, k = q - Math.floor(q); return eased[i] * (1 - k) + eased[(i + 1) % N] * k; };
}

/** The room on a guest's head, and a hat with this much brim at rest on it. */
function rest(spec: CharacterSpec, brim: (a: number, crown: number) => number): { room: Room; cut: Fedora; fit: Brow } {
  const room = ROOM[spec.name], { crown, z, tip } = room, from = room.cut?.from ?? topOf(spec.body, z);
  const cut: Fedora = { crown, deep: crown * 1.17, high: 0.05 + crown * 0.55, z, tip, from, ...room.cut, brim: trimmed(spec, room, from, (a) => brim(a, crown)) };
  return { room, cut, fit: onBrow(spec.body, cut, spec.eyes.map((e) => ({ at: e.pos, r: e.radius * 1.1 }))) };
}
const at = (rig: Rig) => ({ head: rig.bone('head'), h: rig.rest('head') });
/** The least brim of a cut: a round hat is as wide all round as it can be at its narrowest. */
const narrowest = (cut: Fedora): number => Math.min(...Array.from({ length: 72 }, (_, i) => cut.brim((i / 72) * Math.PI * 2))) / cut.crown;

const soft = (felt: number, band: number) => (spec: CharacterSpec): Hat => {
  const { cut, fit } = rest(spec, (a, c) => c * 1.52 + 0.004 + 0.02 * Math.max(0, Math.sin(a)) ** 1.5);
  return { mask: pressed(fit, 0.036, 0), put: (rig, mats) => fedora(at(rig).head, at(rig).h, fit, cut, mats.felt(felt), mats.felt(band)) };
};

const fez = (spec: CharacterSpec): Hat => {
  const room = ROOM[spec.name], k = Math.min(1, room.crown / 0.092), fit = perch(spec.body, 0, room.z, 0.08 * k, room.tip * 0.8);
  return {
    mask: pressed(fit, 0.006, 0.004),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit, 0.003), shape = ([[0, 0], [0.08, 0], [0.066, 0.092], [0.06, 0.096], [0, 0.096]] as [number, number][]).map(([r, y]): [number, number] => [r * k, y * k]), black = mats.felt(0x15120f);
      add(hat, felted(turned(shape, 40), shape), mats.felt(0x8e1f2a));
      add(hat, new CylinderGeometry(0.006, 0.007, 0.006, 12), black, { y: 0.098 * k });
      tassel(hat, black, ([[0, 0.1, 0], [0.03, 0.101, 0.012], [0.058, 0.1, 0.022], [0.0685, 0.085, 0.026], [0.074, 0.055, 0.028], [0.0765, 0.044, 0.029]] as const).map(([x, y, z]) => [x * k, y * k, z * k]), 0.034 * k);
      return hat;
    },
  };
};

const round = (color: number) => (spec: CharacterSpec): Hat => {
  const room = ROOM[spec.name], band = room.crown * 0.9, k = band / 0.062, fit = perch(spec.body, 0, room.z, band, room.tip * 0.85);
  return {
    mask: pressed(fit, 0.012, 0.006),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit, 0.001), felt = mats.felt(color).clone() as MeshPhysicalMaterial, high = 0.054 * k ** 0.5;
      felt.sheen = 0.15;
      add(hat, beret(fit.rx, 0.094 * k, high, 0.9), felt);
      add(hat, new CylinderGeometry(0.0022, 0.0032, 0.014, 10), felt, { y: high + 0.005, rz: 0.25 });
      return hat;
    },
  };
};

const cap = (color: number) => (spec: CharacterSpec): Hat => {
  const room = ROOM[spec.name], r = Math.min(room.crown, 0.08), fit = drape(spec.body, 0, Math.max(0.03, room.z * 0.85), r * 1.02, (a) => r * 1.33 + 0.003 * Math.sin(a));
  return {
    mask: flattened(fit),
    put: (rig, mats) => {
      const { head, h } = at(rig), weave = mats.maps('herringbone'), tweed = new MeshStandardMaterial({ color, map: weave.map, normalMap: weave.normalMap, roughnessMap: weave.roughnessMap });
      const hat = new Group(), made = softHat(fit, { high: 0.03, panels: 8, tile: 0.062, peak: { reach: 0.062, arc: 1.1, droop: 0.012 } }), [x, y, z] = made.top;
      hat.position.set(fit.x - h.x, fit.y - h.y, fit.z - h.z);
      add(hat, made.crown, tweed); add(hat, made.peak!, tweed);
      add(hat, new SphereGeometry(0.0085, 14, 8), tweed, { x, y: y + 0.001, z }).scale.y = 0.55;
      head.add(hat);
      return hat;
    },
  };
};

/** The curled brim of a bowler or a top hat, `w` times as wide as the band. */
const rim = (w: number): [number, number][] => [[1, 0], [1 + (w - 1) * 0.8, -0.003], [w, 0.006], [w - 0.02, 0.017], [1 + (w - 1) * 0.78, 0.01], [1.02, 0.01]];

const bowler = (spec: CharacterSpec): Hat => {
  const { cut, fit } = rest(spec, (_, c) => c * 1.4), w = Math.max(1.12, narrowest(cut)), high = 0.05 + fit.rx * 0.7;
  return {
    mask: pressed(fit, fit.rx * (w - 1), 0),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit), felt = mats.felt(0x1d1d22);
      oval(hat, fit, [...rim(w), [1.02, high * 0.4], ...dome(1.02, high * 0.4, high * 0.6)], felt);
      oval(hat, fit, [[1.028, 0.011], [1.032, 0.022], [1.027, 0.033]], mats.felt(0x34343c));
      ribbonBow(hat, mats.felt(0x34343c), { x: fit.rx * 1.034, y: 0.022, z: 0, ry: Math.PI / 2 }, 0.022, 0.044);
      return hat;
    },
  };
};

const topper = (spec: CharacterSpec): Hat => {
  const { cut, fit } = rest(spec, (_, c) => c * 1.42), w = Math.max(1.12, narrowest(cut)), high = 0.08 + fit.rx * 0.75;
  return {
    mask: pressed(fit, fit.rx * (w - 1), 0),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit), silk = new MeshPhysicalMaterial({ color: 0x101014, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.3 });
      // Drawn in a little at the waist, and out again to a flat top.
      oval(hat, fit, [...rim(w), [0.985, high * 0.3], [0.97, high * 0.55], [1, high * 0.85], [1.04, high - 0.003], [1.025, high], [0.6, high + 0.001], [0, high + 0.001]], silk);
      oval(hat, fit, [[1.024, 0.011], [1.01, 0.024], [1.003, 0.038]], mats.felt(0x0c0c0e));
      return hat;
    },
  };
};

export const HATS: readonly { name: string; make: (spec: CharacterSpec) => Hat }[] = [
  { name: 'Brown fedora', make: soft(0x5a4030, 0x1f1713) }, { name: 'Black fedora', make: soft(0x17161a, 0x35343c) }, { name: 'Cream fedora', make: soft(0xd8c9a4, 0x2a1d18) },
  { name: 'Fez', make: fez }, { name: 'Black beret', make: round(0x17151a) }, { name: 'Red beret', make: round(0x8e1f2a) },
  { name: 'Flat cap', make: cap(0x8a7550) }, { name: 'Bowler', make: bowler }, { name: 'Top hat', make: topper },
];
/** The hat each guest came in, which is not offered to them twice. */
export const CAME_IN: Record<string, string> = { Fox: 'Brown fedora', Bear: 'Fez', Cat: 'Black beret', Rat: 'Flat cap', Crow: 'Bowler', Dragon: 'Black fedora' };
