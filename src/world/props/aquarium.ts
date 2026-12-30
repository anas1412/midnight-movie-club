import { BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, rbox } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { drawn } from './signs';

const W = 1.2, FISH = 9;
export interface Aquarium extends Prop { swim(seconds: number): void }

function fish(): BufferGeometry {
  const body = new SphereGeometry(0.03, 10, 8).scale(1, 0.55, 0.32).toNonIndexed(), tail = new BufferGeometry();
  tail.setAttribute('position', new Float32BufferAttribute([-0.024, 0, 0, -0.056, 0.019, 0.004, -0.05, 0, 0, -0.024, 0, 0, -0.05, 0, 0, -0.056, -0.019, 0.004], 3));
  for (const g of [body, tail]) for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
  return mergeGeometries([body, tail]);
}

export function aquarium(mats: Materials): Aquarium {
  const g = new Group(), wood = mats.wood(PALETTE.walnut, 0.9);
  add(g, rbox(W, 0.75, 0.42, 0.01), wood, { y: 0.375, z: 0.23 });
  for (const x of [-0.29, 0.29]) add(g, rbox(0.52, 0.58, 0.02, 0.01), mats.wood(PALETTE.mahogany, 0.9), { x, y: 0.4, z: 0.435, cast: false });
  const deep = drawn(1024, 480, (c) => {
    const k = c.createLinearGradient(0, 0, 0, 480);
    k.addColorStop(0, '#5fc7c0'); k.addColorStop(0.7, '#17626b'); k.addColorStop(1, '#0f444d'); c.fillStyle = k; c.fillRect(0, 0, 1024, 480);
    c.lineWidth = 9;
    for (let i = 0; i < 26; i++) { const x = (i * 157) % 1024; c.strokeStyle = i % 3 ? '#1f6b3a' : '#2f8a55'; c.beginPath(); c.moveTo(x, 480); c.bezierCurveTo(x - 30, 380, x + 40, 330, x + ((i % 5) - 2) * 14, 230 + (i % 4) * 40); c.stroke(); }
  });
  const water = new Group(); water.userData.dynamic = true; g.add(water);
  const back = new MeshBasicMaterial({ map: deep }), side = new MeshBasicMaterial({ color: 0x1a6a72 }), glass = new MeshBasicMaterial({ color: 0x9fe8e0, transparent: true, opacity: 0.09, depthWrite: false });
  back.color.setScalar(0.72); side.color.multiplyScalar(0.72);
  add(water, new PlaneGeometry(W - 0.05, 0.54), back, { y: 1.03, z: 0.075, cast: false, receive: false });
  for (const s of [-1, 1]) add(water, new PlaneGeometry(0.36, 0.54).rotateY((-s * Math.PI) / 2), side, { x: s * (W / 2 - 0.028), y: 1.03, z: 0.23, cast: false, receive: false });
  add(water, new PlaneGeometry(W - 0.05, 0.54), glass, { y: 1.03, z: 0.41, cast: false, receive: false }).renderOrder = 3;
  add(water, new BoxGeometry(W - 0.05, 0.05, 0.36), new MeshBasicMaterial({ color: 0x8a744a }), { y: 0.785, z: 0.23, cast: false, receive: false });
  for (let i = 0; i < 14; i++) add(water, new SphereGeometry(0.018 + (i % 4) * 0.006, 8, 6), new MeshBasicMaterial({ color: i % 2 ? 0x5a5247 : 0x3f4a48 }), { x: -0.5 + ((i * 0.37) % 1), y: 0.815, z: 0.12 + ((i * 0.13) % 0.22), cast: false, receive: false });
  const shape = fish(), gold = new MeshBasicMaterial({ color: 0xc4661a, side: DoubleSide }), black = new MeshBasicMaterial({ color: 0x15110f, side: DoubleSide });
  const shoal = Array.from({ length: FISH }, (_, i) => { const m = new Mesh(shape, i === 4 ? black : gold); m.scale.setScalar(0.9 + (i % 3) * 0.18); water.add(m); return m; });
  for (const y of [0.76, 1.31]) add(g, rbox(W, 0.04, 0.42, 0.008), mats.brass, { y, z: 0.23 });
  for (const x of [-1, 1]) for (const z of [0.05, 0.41]) add(g, rbox(0.025, 0.55, 0.025, 0.004), mats.brass, { x: x * (W / 2 - 0.02), y: 1.03, z });
  const swim = (t: number): void => shoal.forEach((m, i) => {
    const pace = 0.22 + (i % 4) * 0.05, a = t * pace + i * 1.9, x = Math.sin(a) * 0.47, along = Math.cos(a), z = 0.23 + Math.sin(a * 0.7 + i) * 0.11;
    m.position.set(x, 1.05 + Math.sin(t * 0.31 + i * 2.3) * 0.13 + ((i % 3) - 1) * 0.05, z);
    m.rotation.y = Math.atan2(-Math.cos(a * 0.7 + i) * 0.08, along) + Math.sin(t * 7 + i) * 0.12;
  });
  swim(0);
  return { object: g, boxes: [{ x: 0, z: 0.23, w: W, d: 0.44, h: 1.35 }], seats: [], swim };
}
