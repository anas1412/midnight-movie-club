import { CylinderGeometry, Group, MeshStandardMaterial, PlaneGeometry } from 'three';
import { add, rbox } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { drawn, GOLD, SERIF } from './signs';

export function cashier(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.9), W = 1.35;
  add(g, rbox(W, 1, 0.5, 0.006), wood, { y: 0.5, z: 0.25 });
  add(g, rbox(W + 0.08, 0.045, 0.6, 0.014), dark, { y: 1.02, z: 0.27 });
  for (const x of [-0.42, 0, 0.42]) add(g, rbox(0.34, 0.6, 0.02, 0.01), dark, { x, y: 0.55, z: 0.505, cast: false });
  for (const s of [-1, 1]) add(g, rbox(0.06, 1.2, 0.08, 0.006), wood, { x: s * (W / 2 - 0.03), y: 1.64, z: 0.4 });
  add(g, rbox(W + 0.06, 0.2, 0.12, 0.01), wood, { y: 2.2, z: 0.4 });
  const sign = drawn(900, 150, (c) => { c.fillStyle = '#5a2416'; c.fillRect(0, 0, 900, 150); c.fillStyle = GOLD; c.font = `600 100px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CASHIER', 450, 80); });
  add(g, new PlaneGeometry(0.9, 0.15), new MeshStandardMaterial({ roughness: 0.5, map: sign }), { y: 2.2, z: 0.462, cast: false });
  for (let i = 0; i <= 14; i++) {
    const x = -0.6 + i * (1.2 / 14), slot = Math.abs(x) < 0.2, tall = slot ? 0.72 : 1.06;
    add(g, new CylinderGeometry(0.007, 0.007, tall, 8), mats.brass, { x, y: 2.1 - tall / 2, z: 0.4, cast: false });
  }
  add(g, new CylinderGeometry(0.01, 0.01, 1.24, 8).rotateZ(Math.PI / 2), mats.brass, { y: 1.38, z: 0.4 });
  for (const [x, n, z] of [[-0.42, 7, 0.2], [-0.36, 4, 0.22], [0.34, 9, 0.18], [0.4, 6, 0.2]]) for (let i = 0; i < n; i++) add(g, new CylinderGeometry(0.018, 0.018, 0.004, 18), mats.brass, { x, y: 1.045 + i * 0.0045, z, cast: false });
  return { object: g, boxes: [{ x: 0, z: 0.28, w: W + 0.08, d: 0.6, h: 2.3 }], seats: [] };
}
