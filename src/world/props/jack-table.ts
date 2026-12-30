import { CylinderGeometry, ExtrudeGeometry, Group, MeshStandardMaterial, Shape } from 'three';
import { add, rbox, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { drawn, FELT, GOLD, SERIF } from './signs';

export const JACK = { x: -1.8, z: -8.55, yaw: 0.35, r: 0.98, top: 0.8, chair: 1.22, ring: 0.7, cards: 0.83 };
export const ANGLES = [2.62, 1.92, 1.22, 0.52];
export const CHIPS = [{ worth: 50, color: 0x1b2f52 }, { worth: 10, color: 0xa8201f }, { worth: 5, color: 0xd8c79c }] as const;
export const SHOE = { x: -0.62, z: 0, yaw: 0.35 }, TRAY = { x: 0, z: 0.03 }, SPENT = { x: 0.33, z: 0.02 }, RULES = { x: 0.62, z: -0.03 };

export const onTable = (a: number, r: number, off = 0): { x: number; z: number } => ({ x: Math.cos(a) * r - Math.sin(a) * off, z: -Math.sin(a) * r - Math.cos(a) * off });
export function inRoom({ x, z }: { x: number; z: number }): { x: number; z: number } {
  const c = Math.cos(JACK.yaw), s = Math.sin(JACK.yaw);
  return { x: JACK.x + x * c + z * s, z: JACK.z - x * s + z * c };
}
export const chairAt = (i: number): { x: number; z: number; yaw: number } => ({ ...inRoom(onTable(ANGLES[i], JACK.chair)), yaw: ANGLES[i] + JACK.yaw - Math.PI / 2 });

const half = (r: number, back: number): Shape => {
  const s = new Shape();
  s.moveTo(-r, back).lineTo(r, back).lineTo(r, 0);
  s.absarc(0, 0, r, 0, Math.PI, false);
  return s;
};

export function jackTable(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), { r: R, top: TOP } = JACK;
  add(g, worldUV(new ExtrudeGeometry(half(R, -0.1), { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 48 }).rotateX(-Math.PI / 2)), wood, { y: TOP - 0.066 });
  const face = drawn(2048, 1100, (c) => {
    const S = 2048 / (2 * R), at = (x: number, z: number): [number, number] => [1024 + x * S, 1100 - (z + 0.1) * S];
    c.fillStyle = FELT; c.fillRect(0, 0, 2048, 1100);
    c.strokeStyle = GOLD; c.fillStyle = GOLD; c.textAlign = 'center'; c.textBaseline = 'middle';
    const arched = (text: string, r: number, size: number): void => {
      c.font = `600 ${size}px ${SERIF}`;
      const wide = [...text].map((ch) => c.measureText(ch).width + size * 0.06), all = wide.reduce((a, b) => a + b, 0);
      let a = Math.PI / 2 - all / 2 / (r * S);
      [...text].forEach((ch, i) => {
        a += wide[i] / 2 / (r * S);
        const [x, y] = at(Math.cos(a) * r, Math.sin(a) * r);
        c.save(); c.translate(x, y); c.rotate(Math.PI * 1.5 - a); c.fillText(ch, 0, 0); c.restore();
        a += wide[i] / 2 / (r * S);
      });
    };
    arched('BLACKJACK PAYS 3 TO 2', 0.42, 56); arched('THE HOUSE STANDS ON 17', 0.52, 36);
    c.lineWidth = 5;
    for (const a of ANGLES) { const [x, y] = at(Math.cos(a) * JACK.ring, Math.sin(a) * JACK.ring); c.beginPath(); c.arc(x, y, 0.062 * S, 0, 7); c.stroke(); }
  });
  const felt = new ExtrudeGeometry(half(R - 0.07, -0.06), { depth: 0.004, bevelEnabled: false, curveSegments: 48 }), uv = felt.getAttribute('uv'), p = felt.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * R), ((p.getY(i) + 0.1) * 2048) / (2 * R) / 1100);
  add(g, felt.rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: face, roughness: 0.95 }), { y: TOP - 0.004, cast: false });
  for (const [x, z] of [[-0.55, -0.28], [0.55, -0.28], [0, -0.55]]) add(g, turned([[0, 0], [0.09, 0], [0.09, 0.02], [0.05, 0.05], [0.04, 0.1], [0.06, 0.22], [0.045, 0.4], [0.05, TOP - 0.12], [0.09, TOP - 0.065], [0, TOP - 0.065]], 20), wood, { x, z });
  add(g, rbox(0.14, 0.09, 0.24, 0.01), mats.bakelite, { x: SHOE.x, y: TOP + 0.045, z: SHOE.z, ry: SHOE.yaw });
  add(g, rbox(0.34, 0.012, 0.06, 0.004), mats.brass, { x: TRAY.x, y: TOP + 0.004, z: TRAY.z, cast: false });
  const chip = new CylinderGeometry(0.019, 0.019, 0.0045, 20);
  for (let k = 0; k < 7; k++) for (let i = 0; i < 9; i++) add(g, chip, mats.felt(CHIPS[k % 3].color), { x: TRAY.x - 0.135 + k * 0.045, y: TOP + 0.0125 + i * 0.0047, z: TRAY.z, cast: false });
  return {
    object: g, seats: [],
    boxes: [[-0.02, 1.9, 0.26], [-0.28, 1.76, 0.24], [-0.52, 1.5, 0.22], [-0.74, 1.04, 0.2]].map(([z, w, d]) => ({ x: 0, z, w, d, h: TOP })),
  };
}
