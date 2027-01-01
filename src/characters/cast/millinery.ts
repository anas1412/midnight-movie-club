import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { add, turned } from '../../render/geometry';
import type { Rig } from '../rig';
import { fieldAt, type Field, type V3 } from '../sdf';
import type { CharacterSpec, Hat } from '../spec';
import { beret, peak, ribbonBow, softHat, surface, tassel } from './fittings';
import { dome, drape, fedora, felted, flattened, onBrow, oval, perch, pressed, seat, topOf, type Brow, type Fedora } from './hats';
import { SILVER } from '../tailoring/wear';

interface Room { crown: number; z: number; tip: number; cut?: Partial<Fedora> }
const ROOM: Record<string, Room> = {
  Fox: { crown: 0.075, z: 0.08, tip: 0.44 },
  Bear: { crown: 0.1, z: 0.05, tip: 0.26 },
  Rabbit: { crown: 0.068, z: 0.072, tip: 0.46 },
  Raccoon: { crown: 0.082, z: 0.055, tip: 0.34 },
  Cat: { crown: 0.068, z: 0.068, tip: 0.42 },
  Rat: { crown: 0.078, z: 0.045, tip: 0.3 },
  Crow: { crown: 0.092, z: 0.02, tip: 0.06 },
  Owl: { crown: 0.076, z: 0.05, tip: 0.24 },
  Penguin: { crown: 0.094, z: 0.015, tip: 0.05 },
  Monkey: { crown: 0.084, z: 0.004, tip: 0.02 },
  Dragon: { crown: 0.104, z: 0.014, tip: 0.02, cut: { deep: 0.125, from: 1.4, fall: 0.05 } },
};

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

function rest(spec: CharacterSpec, brim: (a: number, crown: number) => number): { room: Room; cut: Fedora; fit: Brow } {
  const room = ROOM[spec.name], { crown, z, tip } = room, from = room.cut?.from ?? topOf(spec.body, z);
  const cut: Fedora = { crown, deep: crown * 1.17, high: 0.05 + crown * 0.55, z, tip, from, ...room.cut, brim: trimmed(spec, room, from, (a) => brim(a, crown)) };
  return { room, cut, fit: onBrow(spec.body, cut, spec.eyes.map((e) => ({ at: e.pos, r: e.radius * 1.1 }))) };
}
const at = (rig: Rig) => ({ head: rig.bone('head'), h: rig.rest('head') });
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

function besideEars(spec: CharacterSpec, hat: Group, head: Vector3, wide: number, least: number, cut: (wide: number) => BufferGeometry): BufferGeometry {
  const ears: Field = { prims: spec.body.filter((p) => !p.paint && /^ear/.test(p.bone)) }, v = new Vector3();
  hat.updateMatrix();
  for (let w = wide; ; w -= 0.003) {
    const g = cut(Math.max(w, least)), at = g.getAttribute('position');
    if (!ears.prims.length || w <= least || !Array.from({ length: at.count }, (_, i) => i).some((i) => { v.fromBufferAttribute(at, i).applyMatrix4(hat.matrix).add(head); return fieldAt(ears, v.x, v.y, v.z) < 0.002; })) return g;
    g.dispose();
  }
}

const round = (color: number) => (spec: CharacterSpec): Hat => {
  const room = ROOM[spec.name], band = room.crown * 0.9, k = band / 0.062, fit = perch(spec.body, 0, room.z, band, room.tip * 0.85);
  return {
    mask: pressed(fit, 0.012, 0.006),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit, 0.001), felt = mats.felt(color).clone() as MeshPhysicalMaterial, high = 0.054 * k ** 0.5;
      felt.sheen = 0.15;
      add(hat, besideEars(spec, hat, h, 0.094 * k, fit.rx * 1.08, (wide) => beret(fit.rx, wide, high, 0.9)), felt);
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

const topperIn = (color: number, band: number) => (spec: CharacterSpec): Hat => {
  const { cut, fit } = rest(spec, (_, c) => c * 1.42), w = Math.max(1.12, narrowest(cut)), high = 0.08 + fit.rx * 0.75;
  return {
    mask: pressed(fit, fit.rx * (w - 1), 0),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit), silk = new MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.3 });
      oval(hat, fit, [...rim(w), [0.985, high * 0.3], [0.97, high * 0.55], [1, high * 0.85], [1.04, high - 0.003], [1.025, high], [0.6, high + 0.001], [0, high + 0.001]], silk);
      oval(hat, fit, [[1.024, 0.011], [1.01, 0.024], [1.003, 0.038]], mats.felt(band));
      return hat;
    },
  };
};
const topper = topperIn(0x101014, 0x0c0c0e);

function starred(R: number, tips: number, inner: number): BufferGeometry {
  const n = tips * 2, g = new BufferGeometry(), at = (i: number): [number, number, number] => { const a = (i / n) * Math.PI * 2, r = i % 2 ? R * inner : R; return [Math.sin(a) * r, Math.cos(a) * r, 0]; };
  const v = Array.from({ length: n }, (_, i) => [0, 0, R * 0.32, ...at(i + 1), ...at(i)]).flat();
  g.setAttribute('position', new Float32BufferAttribute(v, 3)); g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}
const cordage = (r: number, y: number, arc: number, thick: number): TorusGeometry => new TorusGeometry(r, thick, 7, 40, arc * 2).rotateX(Math.PI / 2).rotateY(arc - Math.PI / 2).translate(0, y, 0);

const officer = (cloth: number, band: number) => (spec: CharacterSpec): Hat => {
  const room = ROOM[spec.name], r = room.crown * 0.92, k = r / 0.086, tilt = room.tip * 0.4, fit = perch(spec.body, 0, room.z, r, tilt), face: Field = { prims: spec.body.filter((p) => p.bone === 'head' && !p.paint) };
  const visor = Array.from({ length: 36 }, (_, i): V3 => { const a = (i % 9) / 4 - 1, out = (Math.floor(i / 9) + 1) / 4, d = r + 0.05 * k * out * Math.cos(a), q = Math.cos(a) * d, y = -0.002 - 0.012 * k * out; return [Math.sin(a) * d, y * Math.cos(tilt) - q * Math.sin(tilt), q * Math.cos(tilt) + y * Math.sin(tilt)]; });
  for (let i = 0; i < 50 && visor.some(([x, y, z]) => fieldAt(face, x, fit.y + y, fit.z + z) <= 0.004); i++) fit.y += 0.001;
  return {
    mask: pressed(fit, 0.012, 0.006),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit, 0.004), felt = mats.felt(cloth).clone() as MeshPhysicalMaterial, patent = new MeshPhysicalMaterial({ color: 0x0b0b0e, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 }), silver = new MeshStandardMaterial({ color: SILVER, metalness: 1, roughness: 0.28, envMapIntensity: 4 });
      felt.sheen = 0.1;
      add(hat, felted(turned([[r * 0.98, -0.004], [r * 1.01, 0], [r * 1.02, 0.034 * k], [r * 0.98, 0.036 * k]], 48), [[r, 0], [r, 0.01], [r, 0.034], [r, 0.036]]), mats.felt(band));
      const top = ([[1.005, 0.014], [1.01, 0.031], [1.12, 0.036], [1.28, 0.046], [1.36, 0.054], [1.375, 0.059], [1.35, 0.064], [1.15, 0.069], [0.7, 0.074], [0, 0.076]] as const).map(([x, y]): [number, number] => [x * r, y * k]), crown = new Group();
      add(crown, felted(turned(top, 56), top), felt);
      add(crown, new TorusGeometry(r * 1.372, 0.0016, 8, 60), felt, { y: 0.0585 * k, rx: Math.PI / 2 });
      crown.rotation.x = -0.1; crown.position.y = 0.002; hat.add(crown);
      add(hat, peak(r * 0.99, r * 0.99, 0.05 * k, 1.15, 0.013 * k, 0.004), patent, { y: 0.003 });
      for (const y of [0.008, 0.0125]) add(hat, cordage(r * 1.045, y, 1.25, 0.0029), silver);
      for (const s of [1, -1]) add(hat, new SphereGeometry(0.0055, 12, 8), silver, { x: s * Math.sin(1.27) * r * 1.04, y: 0.0102, z: Math.cos(1.27) * r * 1.04 });
      const badge = new Group();
      add(badge, starred(0.021, 8, 0.66), mats.brass); add(badge, starred(0.0105, 5, 0.45), silver, { z: 0.0048 }); add(badge, new SphereGeometry(0.0026, 10, 8), mats.brass, { z: 0.0085 });
      badge.position.set(0, 0.029 * k, r * 1.02 + 0.004); badge.scale.setScalar(0.92 * k); hat.add(badge);
      return hat;
    },
  };
};

const golden = (): MeshStandardMaterial => new MeshStandardMaterial({ color: 0xd0a040, metalness: 1, roughness: 0.3, envMapIntensity: 4 });

const pillbox = (spec: CharacterSpec): Hat => {
  const room = ROOM[spec.name], r = Math.min(0.074, room.crown * 0.88), k = r / 0.074, fit = perch(spec.body, 0, room.z, r, room.tip * 0.6);
  return {
    mask: pressed(fit, 0.006, 0.004),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit, 0.003), gold = golden(), high = 0.052 * k, shape = ([[r * 0.98, -0.003], [r, 0], [r * 1.03, high - 0.004], [r * 1.015, high], [r * 0.6, high + 0.004], [0, high + 0.005]] as [number, number][]);
      hat.rotation.z = -0.13;
      add(hat, felted(turned(shape, 48), shape), mats.felt(0x8c1420));
      for (const [y, q] of [[0.004, 1.005], [0.015, 1.012], [high - 0.003, 1.03]]) add(hat, new TorusGeometry(r * q, 0.0023, 8, 56), gold, { y, rx: Math.PI / 2 });
      add(hat, new SphereGeometry(0.0085 * k, 16, 10), gold, { y: high + 0.008 }).scale.y = 0.7;
      return hat;
    },
  };
};

const boater = (spec: CharacterSpec): Hat => {
  const { cut, fit } = rest(spec, (_, c) => c * 1.55), w = Math.max(1.16, narrowest(cut)), high = 0.03 + fit.rx * 0.42;
  return {
    mask: pressed(fit, fit.rx * (w - 1), 0),
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = seat(head, h, fit), weave = mats.maps('straw'), straw = new MeshStandardMaterial({ color: 0xf0d79a, map: weave.map, normalMap: weave.normalMap, roughnessMap: weave.roughnessMap });
      oval(hat, fit, [[0.98, 0], [w - 0.01, 0.0005], [w, 0.0025], [w - 0.01, 0.0045], [1.02, 0.005], [1, 0.007], [0.985, high - 0.004], [0.965, high], [0.6, high + 0.0015], [0, high + 0.002]], straw);
      const band = (lo: number, hi: number, out: number, color: number): void => { oval(hat, fit, [[1.004 + out, lo], [1.002 + out, (lo + hi) / 2], [0.998 + out, hi]], mats.felt(color)); };
      band(0.0055, 0.034, 0.008, 0x1f3a5c); band(0.0145, 0.025, 0.011, 0xa81626);
      ribbonBow(hat, mats.felt(0x1f3a5c), { x: fit.rx * 1.016, y: 0.0198, z: 0, ry: Math.PI / 2 }, 0.028, 0.052);
      return hat;
    },
  };
};

const flyer = (spec: CharacterSpec): Hat => {
  const skull: Field = { prims: spec.body.filter((p) => p.bone === 'head' && !p.paint) }, eye = spec.eyes[0], top = topOf(spec.body, 0.01), cy = eye.pos[1] - 0.01, cz = 0.012, { PI, sin, cos, atan2, abs } = Math;
  const out = (a: number, up: number): number => {
    const d: V3 = [sin(a) * cos(up), sin(up), cos(a) * cos(up)];
    let k = 0.3;
    while (k > 0.02 && fieldAt(skull, d[0] * k, cy + d[1] * k, cz + d[2] * k) > 0) k -= 0.002;
    return k;
  };
  const ease = (t: number): number => { const q = Math.min(1, Math.max(0, t)); return q * q * (3 - 2 * q); };
  const front = atan2(eye.radius * 1.55 + 0.01, eye.pos[2] - cz), low = -0.75, wide = Math.max(0.75, atan2(eye.pos[0] + eye.radius * 1.5, eye.pos[2] - cz));
  const edge = (a: number): number => { const q = abs(atan2(sin(a), cos(a))); return front + (low - front) * ease((q - wide) / 0.45); };
  const spot = (a: number, up: number, off: number): V3 => { const k = out(a, up) + off; return [sin(a) * cos(up) * k, cy + sin(up) * k, cz + cos(a) * cos(up) * k]; };
  return {
    mask: (x, y, z) => { const dx = x, dy = y - cy, dz = z - cz; return (edge(atan2(dx, dz)) - atan2(dy, Math.hypot(dx, dz))) * 0.12 - 0.002; },
    put: (rig, mats) => {
      const { head, h } = at(rig), hat = new Group(), own = ([x, y, z]: V3): V3 => [x - h.x, y - h.y, z - h.z], weave = mats.maps('hide');
      const hide = new MeshPhysicalMaterial({ color: 0x6b3c20, map: weave.map, normalMap: weave.normalMap, roughnessMap: weave.roughnessMap, roughness: 0.85 }), dark = mats.felt(0x24140c), gold = golden();
      const shell = surface(30, 88, (r, c) => { const a = c * 2 * PI + PI, up = PI / 2 + (edge(a) - PI / 2) * r, seam = 0.0022 * Math.exp(-((sin(a) * cos(up) / 0.045) ** 2)); return own(spot(a, up, 0.009 + seam)); }, true), grain = shell.getAttribute('uv');
      for (let i = 0; i < grain.count; i++) { const a = ((i % 89) / 88) * 2 * PI + PI, far = (PI / 2 - edge(a)) * (Math.floor(i / 89) / 30); grain.setXY(i, sin(a) * far * 1.5, cos(a) * far * 1.5); }
      add(hat, shell, hide);
      add(hat, new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * 2 * PI; return new Vector3(...own(spot(a, edge(a), 0.0075))); }), true), 192, 0.0042, 8, true), dark);
      const lift = Math.min(front + 0.36, 1.05), strap = (a: number, off: number): number => lift - (lift - 0.1) * ease((abs(atan2(sin(a), cos(a))) - 0.4) / 1.8) + off;
      add(hat, surface(4, 88, (r, c) => { const a = c * 2 * PI + PI; return own(spot(a, strap(a, (r - 0.5) * 0.17), 0.0135)); }, true), dark);
      const R = Math.min(0.034, (top - eye.pos[1]) * 0.36), turn = Math.asin(Math.min(0.9, (R * 1.12) / (out(0.3, lift) * cos(lift))));
      for (const s of [1, -1]) {
        const g = new Group(), p = spot(s * turn, lift, 0.014), n = new Vector3(sin(s * turn * 0.6) * cos(lift * 0.75), sin(lift * 0.75), cos(s * turn * 0.6) * cos(lift * 0.75));
        g.position.set(...own(p)); g.lookAt(g.position.clone().add(n));
        add(g, new CylinderGeometry(R * 0.98, R * 1.08, 0.016, 32, 1, true), dark, { rx: PI / 2 });
        add(g, new TorusGeometry(R, 0.0042, 10, 36), gold, { z: 0.009 });
        add(g, new SphereGeometry(R * 1.5, 28, 10, 0, 2 * PI, 0, Math.asin(1 / 1.5)).translate(0, -R * 1.5 * cos(Math.asin(1 / 1.5)), 0).rotateX(PI / 2), new MeshPhysicalMaterial({ color: 0x3a2a12, roughness: 0.06, clearcoat: 1, envMapIntensity: 3 }), { z: 0.008 });
        hat.add(g);
      }
      head.add(hat);
      return hat;
    },
  };
};

export const HATS: readonly { name: string; make: (spec: CharacterSpec) => Hat }[] = [
  { name: 'Brown fedora', make: soft(0x5a4030, 0x1f1713) }, { name: 'Black fedora', make: soft(0x17161a, 0x35343c) }, { name: 'Cream fedora', make: soft(0xd8c9a4, 0x2a1d18) },
  { name: 'Fez', make: fez }, { name: 'Black beret', make: round(0x17151a) }, { name: 'Red beret', make: round(0x8e1f2a) },
  { name: 'Flat cap', make: cap(0x8a7550) }, { name: 'Bowler', make: bowler }, { name: 'Top hat', make: topper },
  { name: 'Officer cap', make: officer(0x1a2136, 0x0f1220) },
  { name: 'Crimson top hat', make: topperIn(0x42070f, 0x121014) }, { name: 'Gold fedora', make: soft(0xb98a2e, 0x17161a) },
  { name: 'Ivory top hat', make: topperIn(0xd9cfb8, 0x2a1a16) }, { name: 'Emerald fedora', make: soft(0x0f4a3a, 0xb98a2e) },
  { name: 'Bellhop cap', make: pillbox }, { name: 'Straw boater', make: boater }, { name: 'Flying helmet', make: flyer },
];
export const CAME_IN: Record<string, string> = { Fox: 'Brown fedora', Bear: 'Fez', Cat: 'Black beret', Rat: 'Flat cap', Crow: 'Bowler', Dragon: 'Black fedora', Penguin: 'Officer cap', Monkey: 'Bellhop cap' };
