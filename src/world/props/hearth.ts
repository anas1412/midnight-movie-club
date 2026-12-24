import { CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { float, mix, mx_noise_float, smoothstep, uniform, uv, vec3 } from 'three/tsl';
import { add, mould, rbox, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PANELLING } from '../colliders';
import { PALETTE, type Prop } from '../prop';

export interface HearthProp extends Prop {
  /** Moves the flames on, seconds. */
  burn(time: number): void;
}

/** The fire's place in the prop: what its light is baked from. */
export const FIRE = { y: 0.34, z: 0.2 };

/**
 * An open fire in a carved stone surround, on a slab hearth with a brass fender, tongs and a basket of logs.
 * The chimney breast's back is on the wall at z = 0; faces +Z.
 */
export function hearth(mats: Materials): HearthProp {
  const g = new Group(), stone = mats.stone, brass = mats.brass, iron = mats.iron, W = 1.3, D = 0.26, OPEN = 0.74, HIGH = 0.72, SHELF = 1.12, BACK = PANELLING + 0.012;
  const soot = new MeshStandardMaterial({ ...mats.maps('brick'), color: 0x3b2a22 });
  // The surround: two piers with sunk panels, a lintel with a tablet in its middle, the shelf over a cornice.
  for (const s of [-1, 1]) {
    const x = s * (OPEN / 2 + (W - OPEN) / 4), w = (W - OPEN) / 2;
    add(g, worldUV(rbox(w, HIGH + 0.02, D, 0.004)), stone, { x, y: (HIGH + 0.02) / 2, z: D / 2 });
    add(g, rbox(w + 0.03, 0.12, D + 0.02, 0.008), stone, { x, y: 0.06, z: D / 2 });
    // A half column on each, with a cushion top and foot.
    add(g, turned([[0.056, 0.12], [0.06, 0.13], [0.06, 0.145], [0.046, 0.16], [0.043, 0.18], [0.04, HIGH - 0.09], [0.043, HIGH - 0.08], [0.043, HIGH - 0.07], [0.056, HIGH - 0.045], [0.062, HIGH - 0.03], [0.062, HIGH - 0.005]], 20), stone, { x, z: D });
    add(g, new TorusGeometry(0.045, 0.011, 8, 28), stone, { x, y: 0.89, z: D + 0.004, cast: false });
    add(g, new SphereGeometry(0.016, 12, 8), stone, { x, y: 0.89, z: D + 0.004, cast: false });
  }
  add(g, worldUV(rbox(W, SHELF - 0.06 - HIGH, D, 0.004)), stone, { y: (HIGH + SHELF - 0.06) / 2, z: D / 2 });
  add(g, rbox(W + 0.02, 0.03, D + 0.012, 0.008), stone, { y: HIGH + 0.03, z: D / 2 });
  add(g, rbox(0.5, 0.2, 0.024, 0.008), stone, { y: 0.89, z: D + 0.004, cast: false });
  // Reeds across the tablet.
  for (let i = 0; i < 13; i++) add(g, turned([[0, 0], [0.013, 0.012], [0.013, 0.138], [0, 0.15]], 8), stone, { x: (i - 6) * 0.034, y: 0.815, z: D + 0.014, cast: false });
  add(g, mould(W, D, [[0, SHELF - 0.08], [0.012, SHELF - 0.066], [0.018, SHELF - 0.05], [0.04, SHELF - 0.034], [0.05, SHELF - 0.022], [0.066, SHELF - 0.018], [0.07, SHELF - 0.008], [0.07, SHELF + 0.016], [0.062, SHELF + 0.024], [-0.13, SHELF + 0.025]]), stone, { z: D / 2 });

  // The firebox, its brick black with soot, its back just clear of the room's panelling; an iron basket grate, logs and embers.
  add(g, worldUV(new PlaneGeometry(OPEN, HIGH), 1.6), soot, { y: HIGH / 2, z: BACK, cast: false });
  for (const s of [-1, 1]) add(g, worldUV(new PlaneGeometry(D, HIGH).rotateY(-s * Math.PI / 2), 1.6), soot, { x: s * (OPEN / 2 - 0.002), y: HIGH / 2, z: D / 2, cast: false });
  add(g, new PlaneGeometry(OPEN, D).rotateX(Math.PI / 2), soot, { y: HIGH - 0.001, z: D / 2, cast: false });
  for (const s of [-1, 1]) {
    add(g, turned([[0, 0], [0.02, 0], [0.024, 0.01], [0.01, 0.03], [0.009, 0.2], [0.016, 0.21], [0.026, 0.235], [0.018, 0.258], [0, 0.264]], 14), brass, { x: s * 0.27, y: 0.03, z: 0.25 });
    add(g, rbox(0.012, 0.012, 0.2, 0.003), iron, { x: s * 0.27, y: 0.1, z: 0.15 });
  }
  for (let i = 0; i < 9; i++) add(g, new CylinderGeometry(0.006, 0.006, 0.2, 6).rotateX(Math.PI / 2), iron, { x: (i - 4) * 0.058, y: 0.1, z: 0.14, cast: false });
  add(g, new CylinderGeometry(0.006, 0.006, 0.54, 6).rotateZ(Math.PI / 2), iron, { y: 0.15, z: 0.245, cast: false });
  const bark = mats.wood(0x2c1c12, 0), cut = mats.wood(0xa57a4c, 0), ember = mats.glow(0xff5a18, 1.7);
  const log = (to: Group, x: number, y: number, z: number, r: number, long: number, ry: number, rz: number): void => {
    const l = new Group();
    l.position.set(x, y, z); l.rotation.set(0, ry, rz);
    add(l, new CylinderGeometry(r, r * 0.92, long, 9).rotateZ(Math.PI / 2), bark);
    for (const s of [-1, 1]) add(l, new CylinderGeometry(r * 0.84, r * 0.84, 0.002, 9).rotateZ(Math.PI / 2), cut, { x: s * (long / 2 + 0.0005), cast: false });
    to.add(l);
  };
  log(g, -0.02, 0.145, 0.118, 0.042, 0.5, 0.06, 0); log(g, 0.03, 0.14, 0.19, 0.036, 0.46, -0.1, 0.03); log(g, 0, 0.21, 0.145, 0.034, 0.4, 0.5, 0.12);
  for (let i = 0; i < 26; i++) add(g, new SphereGeometry(0.014 + (i % 3) * 0.005, 6, 5).scale(1.3, 0.7, 1), i % 3 ? ember : bark, { x: Math.sin(i * 2.4) * 0.22, y: 0.112 + (i % 4) * 0.004, z: 0.14 + Math.cos(i * 3.7) * 0.075, cast: false });
  add(g, rbox(OPEN - 0.05, 0.03, D - 0.02, 0.008), soot, { y: 0.02, z: D / 2, cast: false });

  // The hearth slab, a pierced brass fender round it, and the fire irons.
  add(g, worldUV(rbox(W + 0.1, 0.03, 0.44, 0.008)), stone, { y: 0.015, z: D + 0.2 });
  const FZ = D + 0.37, FX = W / 2 - 0.02;
  add(g, rbox(FX * 2, 0.018, 0.018, 0.006), brass, { y: 0.17, z: FZ }); add(g, rbox(FX * 2, 0.024, 0.012, 0.004), brass, { y: 0.045, z: FZ });
  for (const s of [-1, 1]) { add(g, rbox(0.018, 0.018, FZ - D, 0.006), brass, { x: s * FX, y: 0.17, z: (FZ + D) / 2 }); add(g, rbox(0.012, 0.024, FZ - D, 0.004), brass, { x: s * FX, y: 0.045, z: (FZ + D) / 2 }); add(g, new SphereGeometry(0.022, 14, 10), brass, { x: s * FX, y: 0.188, z: FZ }); }
  for (let i = 1; i < 32; i++) add(g, new CylinderGeometry(0.0035, 0.0035, 0.12, 5), brass, { x: -FX + (i / 32) * FX * 2, y: 0.108, z: FZ, cast: false });
  const irons = W / 2 - 0.1;
  add(g, turned([[0, 0], [0.055, 0], [0.058, 0.008], [0.03, 0.02], [0.009, 0.03], [0.008, 0.5], [0.018, 0.51], [0.022, 0.53], [0.014, 0.55], [0, 0.556]], 18), brass, { x: -irons, y: 0.03, z: D + 0.16 });
  for (const [dx, dz] of [[0.035, 0.01], [-0.03, 0.022], [0.004, -0.035]]) add(g, turned([[0, 0.05], [0.004, 0.05], [0.004, 0.43], [0.009, 0.44], [0.009, 0.47], [0, 0.475]], 8), iron, { x: -irons + dx, y: 0.03, z: D + 0.16 + dz, cast: false });
  add(g, rbox(0.05, 0.075, 0.012, 0.004), iron, { x: -irons + 0.035, y: 0.065, z: D + 0.17, cast: false });
  // Logs for later, stacked in a brass-bound tub.
  const tub = new Group();
  tub.position.set(irons, 0.03, D + 0.15);
  add(tub, turned([[0, 0.01], [0.1, 0.01], [0.1, 0], [0.108, 0], [0.122, 0.2], [0.115, 0.2], [0.104, 0.02]], 22), mats.wood(PALETTE.oak, 0.5));
  for (const [y, r] of [[0.04, 0.112], [0.165, 0.1205]]) add(tub, new CylinderGeometry(r + 0.002, r, 0.018, 22, 1, true), brass, { y, cast: false });
  log(tub, -0.03, 0.2, 0.02, 0.034, 0.3, 0.3, 1.25); log(tub, 0.035, 0.2, -0.02, 0.03, 0.32, 2.2, 1.35); log(tub, 0.01, 0.18, 0.05, 0.028, 0.28, 1.2, 1.7);
  g.add(tub);

  // On the shelf: a pair of candlesticks with their candles lit.
  for (const s of [-1, 1]) {
    add(g, turned([[0, 0], [0.045, 0], [0.047, 0.006], [0.03, 0.014], [0.012, 0.024], [0.01, 0.05], [0.017, 0.06], [0.01, 0.07], [0.009, 0.12], [0.016, 0.128], [0.022, 0.15], [0.026, 0.153], [0.026, 0.158], [0, 0.158]], 18), brass, { x: s * 0.5, y: SHELF + 0.025, z: 0.15 });
    add(g, new CylinderGeometry(0.0105, 0.011, 0.15, 12), mats.paper, { x: s * 0.5, y: SHELF + 0.255, z: 0.15 });
    add(g, turned([[0, 0], [0.005, 0.006], [0.0065, 0.014], [0.003, 0.03], [0, 0.038]], 8), mats.glow(0xffc36a, 2.4), { x: s * 0.5, y: SHELF + 0.334, z: 0.15, cast: false, receive: false });
  }

  // The flames: three sheets of moving noise, one behind another, thin at their edges and brightest at the root.
  const now = uniform(0), flames = new Group();
  flames.userData.dynamic = true;
  [[0.62, 0.42, 0.1, 0], [0.54, 0.36, 0.155, 7.3], [0.4, 0.26, 0.205, 13.1]].forEach(([w, h, z, seed]) => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide });
    const x = uv().x.sub(0.5).mul(2), y = uv().y;
    const slow = mx_noise_float(vec3(x.mul(1.6), y.mul(1.7).sub(now.mul(1.5)), now.mul(0.35).add(seed))) as unknown as Node<'float'>;
    const fast = mx_noise_float(vec3(x.mul(4.2), y.mul(3.4).sub(now.mul(3.1)), now.mul(0.6).add(seed + 3))) as unknown as Node<'float'>;
    const lick = mx_noise_float(vec3(x.mul(2.6).add(seed), now.mul(0.9), float(seed))) as unknown as Node<'float'>;
    // How high the fire stands at each place across, and how far under its edge this point is.
    const tall = x.mul(x).oneMinus().mul(lick.mul(0.45).add(0.72));
    const under = tall.sub(y).add(slow.mul(0.3)).add(fast.mul(y.mul(0.3).add(0.06)));
    const body = smoothstep(0, 0.3, under).mul(smoothstep(0, 0.12, x.abs().oneMinus()));
    m.colorNode = mix(vec3(1.5, 0.22, 0.03), vec3(2.6, 1.35, 0.42), smoothstep(0.12, 0.62, under));
    m.opacityNode = body.mul(0.85);
    add(flames, new PlaneGeometry(w, h), m, { y: 0.11 + h / 2, z, cast: false, receive: false });
  });
  g.add(flames);
  return {
    object: g, burn: (time) => { now.value = time % 3600; }, seats: [],
    boxes: [{ x: 0, z: 0.32, w: W + 0.1, d: 0.64, h: SHELF }],
  };
}
