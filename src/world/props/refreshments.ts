import { CanvasTexture, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Euler, Group, InstancedMesh, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, type Mesh } from 'three';
import { color } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { china, DRINKS, Glass } from '../../play/drinks';
import { heap, kernel, Snack, stripes } from '../../play/snacks';
import { add, drawn, frame, mould, rbox, turned } from '../../render/geometry';
import { markNoSolid } from '../../render/layers';
import type { Materials } from '../../render/materials/library';
import { Steam } from '../../render/steam';
import { dimmer } from '../../render/lightmap';
import { PALETTE, type Prop } from '../prop';
import { glassware } from './bar';

const { PI, sin, cos, min, max } = Math, TAU = PI * 2;
const ease = (a: number, b: number, t: number): number => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** What is seen through: a case's panes, a dome. */
let clear: MeshPhysicalMaterial | null = null;
const pane = (): MeshPhysicalMaterial => clear ??= new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.03, roughness: 0.04, envMapIntensity: 1.6, depthWrite: false });

/** Lettering on a panel, in gilt with a dark edge. */
function sign(text: string, w: number, h: number, ground: string, small = ''): MeshStandardMaterial {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, W = 1024, H = Math.round((W * h) / w);
  c.width = W; c.height = H;
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  const gilt = g.createLinearGradient(0, H * 0.2, 0, H * 0.8);
  gilt.addColorStop(0, '#f3dc9a'); gilt.addColorStop(0.5, '#cf9f3f'); gilt.addColorStop(1, '#f0d48a');
  g.strokeStyle = '#d2a64c'; g.lineWidth = H * 0.016; g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let size = H * (small ? 0.46 : 0.6);
  g.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
  size *= min(1, (W * 0.8) / g.measureText(text).width);
  g.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
  const y = H * (small ? 0.42 : 0.52);
  g.strokeStyle = '#2a0c08'; g.lineWidth = size * 0.13; g.strokeText(text, W / 2 + size * 0.03, y + size * 0.035);
  g.fillStyle = gilt; g.fillText(text, W / 2, y);
  if (small) { g.font = `600 ${H * 0.085}px Georgia, serif`; g.fillText(small, W / 2, H * 0.78); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return new MeshStandardMaterial({ map: t, roughness: 0.42, envMapIntensity: 1.6 });
}

/**
 * The coffee machine's measures, from the middle of its sideboard with the wall at z = 0: where the cup stands under the spout, the knob
 * of the lever while it is up and when it is down, and where a guest stands to work it.
 */
export const COFFEE = { cup: [-0.27, 0.974, 0.372], up: [-0.155, 1.125, 0.43], down: [-0.155, 1, 0.466], stand: -0.37, front: 0.47 } as const;
/** What the lever turns on. */
const PIVOT = { y: 1.02, z: 0.3 };
const angleOf = ([, y, z]: readonly [number, number, number]): number => Math.atan2(z - PIVOT.z, y - PIVOT.y);
/** Where the lever's knob is, `k` of the way down. */
export const knobAt = (k: number): [number, number, number] => { const a = angleOf(COFFEE.up) + (angleOf(COFFEE.down) - angleOf(COFFEE.up)) * k, l = Math.hypot(COFFEE.up[1] - PIVOT.y, COFFEE.up[2] - PIVOT.z); return [COFFEE.up[0], PIVOT.y + Math.cos(a) * l, PIVOT.z + Math.sin(a) * l]; };
/** How far from the wall a guest who takes up `radius` of the floor stands to work the machine: as near as they can get. */
export const standOff = (radius: number): number => COFFEE.front + radius + 0.015;
/** Seconds into the making of a cup: the lever has been pulled, it runs, it stops, the cup is taken, and it is in the hand. */
export const BREW = { pull: 0.95, run: 1.05, stop: 2.5, take: 2.85, done: 3.4 } as const;
/** How far down the lever is. */
export const pulled = (t: number): number => ease(0.5, BREW.pull, t) * (1 - ease(BREW.stop - 0.1, BREW.stop + 0.3, t));

export interface CoffeeBar extends Prop {
  /** Makes drink `which`, `t` seconds into it (`BREW`), or does nothing with null; `seconds` is a running clock. */
  tick(seconds: number, which: number | null, t: number): void;
}

/**
 * The coffee bar: a mahogany sideboard under marble, and on it an espresso machine of the upright kind, as Milan and Turin made them:
 * a boiler of copper and brass standing on end, domed, with a gauge, a lever and a steam pipe. Beside it a mill, cups,
 * and doughnuts and eclairs under glass. Its back is on the wall at z = 0; faces +Z.
 */
export function coffeeBar(mats: Materials): CoffeeBar {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.9), { brass, iron } = mats, W = 1.36, D = 0.46, H = 0.9;
  const copper = new MeshStandardMaterial({ color: 0xb8623a, metalness: 1, roughness: 0.26, envMapIntensity: 3.4 }), nickel = new MeshStandardMaterial({ color: 0xc9c6bd, metalness: 1, roughness: 0.2, envMapIntensity: 3 });

  // The sideboard: two doors either side of a drawer stack, on turned feet, under marble.
  add(g, rbox(W - 0.06, H - 0.16, D - 0.03, 0.006), wood, { y: 0.12 + (H - 0.16) / 2, z: (D - 0.03) / 2 });
  add(g, mould(W - 0.06, D - 0.03, [[0.0, 0.1], [0.018, 0.105], [0.018, 0.135], [0.008, 0.15], [0, 0.152]]), dark, { z: (D - 0.03) / 2 });
  for (const x of [-1, 1]) for (const z of [0.06, D - 0.075]) add(g, turned([[0, 0], [0.016, 0], [0.02, 0.012], [0.014, 0.03], [0.026, 0.06], [0.03, 0.085], [0.022, 0.1], [0.03, 0.112], [0, 0.114]], 20), dark, { x: x * (W / 2 - 0.09), z });
  const face = D - 0.03;
  for (const x of [-0.43, 0.43]) {
    add(g, frame(0.36, 0.6, [[0.026, 0], [0.026, 0.01], [0.014, 0.016], [0.003, 0.007], [0, -0.003]]), dark, { x, y: 0.49, z: face, cast: false });
    add(g, rbox(0.3, 0.54, 0.012, 0.006), wood, { x, y: 0.49, z: face + 0.002, cast: false });
    // A fan inlaid in the middle of each door.
    for (let i = -2; i <= 2; i++) add(g, turned([[0, 0.012], [0.003, 0.014], [0.0115, 0.095 - Math.abs(i) * 0.008], [0, 0.108 - Math.abs(i) * 0.008]], 8).scale(1, 1, 0.16), i % 2 ? brass : dark, { x, y: 0.44, z: face + 0.009, rz: -i * 0.4, cast: false });
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.265 + i * 0.205;
    add(g, rbox(0.36, 0.18, 0.018, 0.005), wood, { y, z: face + 0.004, cast: false });
    add(g, frame(0.33, 0.15, [[0.006, 0], [0.005, 0.004], [0, 0.004], [-0.001, 0]]), dark, { y, z: face + 0.012, cast: false });
    for (const s of [-1, 1]) add(g, turned([[0, 0], [0.007, 0.001], [0.004, 0.008], [0.01, 0.016], [0.011, 0.021], [0, 0.026]], 14), brass, { x: s * 0.085, y, z: face + 0.013, rx: PI / 2, cast: false });
  }
  for (const s of [-1, 1]) add(g, turned([[0, 0], [0.007, 0.001], [0.004, 0.008], [0.01, 0.016], [0.011, 0.021], [0, 0.026]], 14), brass, { x: s * 0.27, y: 0.52, z: face + 0.012, rx: PI / 2, cast: false });
  add(g, rbox(W, 0.032, D + 0.02, 0.01), mats.stone, { y: H - 0.016, z: (D + 0.02) / 2 });
  add(g, rbox(W, 0.09, 0.02, 0.008), mats.stone, { y: H + 0.045, z: 0.055 });

  // The machine. Its foot is a brass-rimmed tray with a grid; the boiler stands on a column over the back of it.
  const m = new Group(), [cx, , cz] = COFFEE.cup;
  m.position.set(cx, H, 0.215);
  add(m, rbox(0.33, 0.03, 0.31, 0.012), iron, { y: 0.02, z: 0.075 });
  add(m, mould(0.33, 0.31, [[0.002, 0.004], [0.01, 0.01], [0.01, 0.018], [0.002, 0.026]]), brass, { z: 0.075, cast: false });
  for (const x of [-1, 1]) for (const z of [-0.055, 0.2]) add(m, turned([[0, -0.0], [0.013, 0], [0.013, 0.006], [0, 0.006]], 12), brass, { x: x * 0.14, z, cast: false });
  add(m, rbox(0.25, 0.024, 0.1, 0.006), nickel, { y: 0.047, z: cz - 0.215 });
  for (let i = 0; i < 9; i++) add(m, rbox(0.004, 0.004, 0.092, 0.0015), nickel, { x: -0.108 + i * 0.027, y: 0.0605, z: cz - 0.215, cast: false });
  for (const z of [-0.043, 0, 0.043]) add(m, rbox(0.236, 0.003, 0.004, 0.001), nickel, { y: 0.0615, z: cz - 0.215 + z, cast: false });
  // The boiler: three belts of copper between brass rings, flaring to its shoulders, and a dome.
  const boiler: [number, number][] = [[0.1, 0.045], [0.112, 0.05], [0.112, 0.075], [0.1, 0.085], [0.1, 0.1], [0.116, 0.112], [0.118, 0.13], [0.108, 0.14]];
  add(m, turned(boiler, 48), brass);
  add(m, turned([[0.106, 0.138], [0.106, 0.5]], 48), copper);
  for (const y of [0.225, 0.31]) add(m, turned([[0.106, y - 0.012], [0.111, y - 0.008], [0.1125, y], [0.111, y + 0.008], [0.106, y + 0.012]], 48), brass, { cast: false });
  add(m, turned([[0.106, 0.485], [0.116, 0.492], [0.124, 0.506], [0.124, 0.52], [0.114, 0.53], [0.112, 0.54]], 48), brass);
  add(m, turned([[0.112, 0.538], [0.11, 0.56], [0.098, 0.594], [0.072, 0.624], [0.04, 0.641], [0.02, 0.646]], 48), copper);
  add(m, turned([[0.026, 0.64], [0.03, 0.646], [0.026, 0.654], [0.012, 0.66], [0.01, 0.672], [0.02, 0.684], [0.024, 0.7], [0.018, 0.716], [0.008, 0.724], [0.006, 0.738], [0.0095, 0.747], [0, 0.758]], 24), brass);
  // Rivets round the shoulder, and an eagle's place taken by a star of brass on the front.
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; add(m, new SphereGeometry(0.0035, 8, 6), brass, { x: sin(a) * 0.1245, y: 0.513, z: cos(a) * 0.1245, cast: false }); }
  // The gauge: a white face, a red mark and a needle.
  const gauge = new Group();
  gauge.position.set(0, 0.425, 0.102);
  add(gauge, turned([[0, 0], [0.036, 0], [0.04, 0.006], [0.04, 0.016], [0.036, 0.021], [0.033, 0.018]], 36), brass, { rx: PI / 2 });
  add(gauge, new CircleGeometry(0.0345, 36), dial(), { z: 0.0165, cast: false });
  const needle = new Group(); needle.position.z = 0.0185; needle.userData.dynamic = true;
  add(needle, new PlaneGeometry(0.0022, 0.03).translate(0, 0.011, 0), iron, { cast: false }); add(needle, new CircleGeometry(0.0035, 14).translate(0, 0, 0.0004), brass, { cast: false });
  gauge.add(needle); m.add(gauge);
  // The water glass at the side, between two cocks.
  for (const y of [0.2, 0.36]) { add(m, new CylinderGeometry(0.0075, 0.0075, 0.03, 12).rotateX(PI / 2), brass, { x: -0.066, y, z: 0.1, cast: false }); add(m, new SphereGeometry(0.011, 14, 10), brass, { x: -0.066, y, z: 0.116, cast: false }); }
  add(m, new CylinderGeometry(0.0045, 0.0045, 0.15, 10), glassware().crystal, { x: -0.066, y: 0.28, z: 0.116, cast: false });
  add(m, new CylinderGeometry(0.0032, 0.0032, 0.09, 8), new MeshStandardMaterial({ color: 0x9db7c2, roughness: 0.1 }), { x: -0.066, y: 0.25, z: 0.116, cast: false });
  // The group: a heavy neck out of the boiler, a bell over the cup, and the handled basket locked in under it.
  const oz = cz - 0.215;
  add(m, drawn(new CatmullRomCurve3([[0, 0.3, 0.09], [0, 0.302, 0.12], [0, 0.292, oz - 0.012], [0, 0.262, oz]].map(([x, y, z]) => new Vector3(x, y, z))), new Vector3(1, 0, 0), () => 0.021, 22, 16), brass);
  add(m, turned([[0, 0.196], [0.036, 0.196], [0.041, 0.202], [0.041, 0.216], [0.034, 0.222], [0.034, 0.24], [0.028, 0.258], [0.02, 0.268], [0, 0.27]], 32), brass, { z: oz });
  add(m, turned([[0, 0.166], [0.012, 0.166], [0.026, 0.172], [0.033, 0.182], [0.034, 0.198], [0, 0.198]], 28), nickel, { z: oz });
  add(m, turned([[0, 0], [0.0065, 0], [0.007, 0.03], [0.0105, 0.036], [0.0125, 0.075], [0.0105, 0.108], [0, 0.114]], 16).rotateX(PI / 2), mats.wood(PALETTE.soot, 0.95), { x: 0, y: 0.183, z: oz + 0.03, rx: 0.12 });
  for (const s of [-1, 1]) add(m, drawn(new CatmullRomCurve3([[0, 0.168, 0], [s * 0.007, 0.158, 0], [s * 0.01, 0.146, 0], [s * 0.01, 0.14, 0]].map(([x, y, z]) => new Vector3(x, y, oz + z))), new Vector3(0, 0, 1), () => 0.0042, 10, 8), nickel, { cast: false });
  // The lever, on a valve at the group's side: it swings down toward whoever pulls it.
  const [ux, uy, uz] = COFFEE.up, pivot = PIVOT, lx = ux - cx;
  add(m, new CylinderGeometry(0.013, 0.013, lx - 0.02, 16).rotateZ(PI / 2), brass, { x: lx / 2 + 0.002, y: pivot.y - H, z: pivot.z - 0.215 });
  add(m, new SphereGeometry(0.02, 20, 14), brass, { x: lx - 0.004, y: pivot.y - H, z: pivot.z - 0.215 });
  const lever = new Group(), upAt = angleOf(COFFEE.up), downAt = angleOf(COFFEE.down), long = Math.hypot(uy - pivot.y, uz - pivot.z);
  lever.position.set(lx, pivot.y - H, pivot.z - 0.215); lever.userData.dynamic = true;
  add(lever, turned([[0, 0], [0.0095, 0.004], [0.007, 0.03], [0.006, long - 0.04], [0.0085, long - 0.032], [0, long - 0.03]], 14), nickel);
  add(lever, turned([[0, long - 0.034], [0.008, long - 0.032], [0.0135, long - 0.012], [0.0145, long + 0.004], [0.009, long + 0.018], [0, long + 0.022]], 18), mats.wood(PALETTE.soot, 0.95));
  m.add(lever);
  // The steam pipe, with its tap, down the other side.
  add(m, drawn(new CatmullRomCurve3([[-0.09, 0.4, 0.05], [-0.13, 0.41, 0.075], [-0.152, 0.36, 0.1], [-0.146, 0.24, 0.125], [-0.128, 0.15, 0.15]].map(([x, y, z]) => new Vector3(x, y, z))), new Vector3(0, 0, 1), (u) => 0.0062 - 0.0015 * u, 34, 10), nickel);
  add(m, turned([[0, 0], [0.004, 0], [0.004, 0.018], [0.018, 0.02], [0.02, 0.026], [0.018, 0.032], [0, 0.034]], 18), mats.wood(PALETTE.soot, 0.9), { x: -0.132, y: 0.412, z: 0.076, cast: false });
  g.add(m);

  // A cup for each drink, waiting to be shown, and what runs into it. Steam off the pipe and off the cup.
  const [, cy] = COFFEE.cup, at = new Group();
  at.position.set(cx, cy - 0.0095, cz); at.userData.dynamic = true;
  const cups = new Map(DRINKS.flatMap((d, i) => (d.hot ? [[i, new Glass(mats, d)] as const] : [])));
  for (const c of cups.values()) { c.group.visible = false; at.add(c.group); }
  const runs = [...cups].map(([i, c]) => { const run = new Group(); for (const s of [-1, 1]) add(run, new CylinderGeometry(0.0022, 0.0014, 1, 8).translate(0, -0.5, 0), c.look, { x: s * 0.01, cast: false }); run.position.y = H + 0.141 - at.position.y; run.visible = false; at.add(run); return [i, run] as const; });
  const hiss = new Steam(0.3, 0.05, 0.2, 7), valve = new Steam(0.26, 0.022, 0.07, 4);
  hiss.group.position.set(cx - 0.13, H + 0.14, 0.37); valve.group.position.set(cx, H + 0.755, 0.215);
  g.add(at, hiss.group, valve.group);

  // A mill beside it: a box with a drawer, a hopper of beans and a crank.
  const mill = new Group();
  mill.position.set(-0.575, H, 0.2); mill.rotation.y = 0.35;
  add(mill, mould(0.13, 0.13, [[0.008, 0], [0.008, 0.012], [0, 0.018]]), dark); add(mill, rbox(0.13, 0.12, 0.13, 0.004), wood, { y: 0.066 }); add(mill, rbox(0.15, 0.012, 0.15, 0.004), dark, { y: 0.13 });
  add(mill, rbox(0.09, 0.055, 0.008, 0.002), dark, { y: 0.048, z: 0.066, cast: false }); add(mill, new SphereGeometry(0.007, 12, 8), brass, { y: 0.048, z: 0.075, cast: false });
  add(mill, turned([[0.02, 0.134], [0.024, 0.15], [0.052, 0.19], [0.056, 0.2], [0.053, 0.2], [0.02, 0.152]], 28), brass);
  add(mill, new SphereGeometry(0.048, 20, 10, 0, TAU, 0, PI / 2).scale(1, 0.24, 1), mats.leather(0x2c160b), { y: 0.187, cast: false });
  add(mill, drawn(new CatmullRomCurve3([[0, 0.19, 0], [0, 0.232, 0], [0.03, 0.244, 0], [0.105, 0.24, 0]].map(([x, y, z]) => new Vector3(x, y, z))), new Vector3(0, 0, 1), () => 0.0048, 20, 8), iron);
  add(mill, turned([[0, 0], [0.009, 0.002], [0.013, 0.02], [0.008, 0.034], [0, 0.036]], 16), dark, { x: 0.105, y: 0.242 });
  g.add(mill);
  // Cups on their saucers, two high, and a bowl of sugar.
  const stack = (x: number, z: number, kind: 'cup' | 'demi', n: number, turn: number): void => {
    const k = kind === 'cup' ? 1 : 0.78;
    add(g, turned([[0, 0.003], [0.024 * k, 0.003], [0.026 * k, 0], [0.032 * k, 0.001], [0.058 * k, 0.012], [0.0595 * k, 0.0135], [0.057 * k, 0.0138], [0.03 * k, 0.005], [0, 0.0045]], 32), glassware().milk, { x, y: H, z });
    for (let i = 0; i < n; i++) { const c = china(mats, kind); c.position.set(x, H + 0.0045 + i * (kind === 'cup' ? 0.052 : 0.04), z); c.rotation.y = turn + i * 0.5; g.add(c); }
  };
  stack(0.0, 0.17, 'cup', 2, 2.6); stack(0.03, 0.33, 'demi', 2, 0.4); stack(0.13, 0.23, 'demi', 1, 2.2);
  // The cake stand under its dome.
  const cake = new Group();
  cake.position.set(0.44, H, 0.235);
  add(cake, turned([[0, 0], [0.06, 0], [0.062, 0.006], [0.03, 0.016], [0.013, 0.03], [0.012, 0.06], [0.03, 0.074], [0.15, 0.08], [0.158, 0.086], [0.156, 0.09], [0.148, 0.087], [0, 0.086]], 48), glassware().milk);
  add(cake, new TorusGeometry(0.157, 0.0012, 6, 56).rotateX(PI / 2), brass, { y: 0.0885, cast: false });
  const doughnut = (x: number, y: number, z: number, turn: number): void => { const s = new Snack(mats, 3), ring = s.group.children[1] as Mesh; ring.position.set(x, y, z); ring.geometry.translate(0, -0.094, 0).rotateX(PI / 2); ring.rotation.y = turn; cake.add(ring); };
  for (let i = 0; i < 4; i++) { const a = -0.5 + i * 0.72; doughnut(cos(a + PI) * 0.094, 0.104, sin(a + PI) * 0.094, i * 1.7); }
  doughnut(-0.062, 0.134, -0.04, 0.9); doughnut(0.0, 0.135, -0.082, 2.1);
  for (let i = 0; i < 4; i++) { const s = new Snack(mats, 4), one = s.group.children[1] as Mesh; one.geometry.translate(0, -0.102, 0).rotateX(PI / 2); one.position.set(-0.052 + i * 0.047, 0.106, 0.07 - Math.abs(i - 1.5) * 0.008); one.rotation.y = 0.12 * (i - 1.5); cake.add(one); }
  markNoSolid(add(cake, turned([[0.143, 0.088], [0.1445, 0.1], [0.143, 0.19], [0.13, 0.236], [0.1, 0.268], [0.055, 0.286], [0, 0.291]], 48), pane(), { cast: false, receive: false }));
  add(cake, new TorusGeometry(0.1435, 0.0022, 8, 56).rotateX(PI / 2), glassware().crystal, { y: 0.09, cast: false });
  add(cake, turned([[0, 0.288], [0.01, 0.289], [0.006, 0.3], [0.0145, 0.312], [0.0155, 0.322], [0, 0.332]], 20), brass, { cast: false });
  g.add(cake);

  return {
    object: g, boxes: [], seats: [],
    tick(seconds, which, t) {
      lever.rotation.x = upAt + (downAt - upAt) * (which === null ? 0 : pulled(t));
      const on = which !== null && t >= BREW.run && t < BREW.stop;
      needle.rotation.z = 0.7 - (on ? 0.5 : 0) + 0.03 * sin(seconds * 1.3) + (on ? 0.05 * sin(seconds * 31) : 0);
      for (const [i, c] of cups) {
        c.group.visible = i === which && t < BREW.take;
        if (c.group.visible) { c.fill(ease(BREW.run, BREW.stop, t)); c.tick(seconds); }
      }
      for (const [i, run] of runs) {
        run.visible = i === which && on;
        if (run.visible) { const drop = ease(BREW.run, BREW.run + 0.12, t); run.scale.set(1, 0.12 * drop, 1); }
      }
      hiss.tick(seconds, on ? 1 : 0, 2.4); valve.tick(seconds, 1);
    },
  };
}

/** The gauge's face. */
function dial(): MeshStandardMaterial {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, N = 256;
  c.width = c.height = N;
  g.fillStyle = '#f4eedd'; g.fillRect(0, 0, N, N); g.translate(N / 2, N / 2);
  g.strokeStyle = '#b3201c'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 92, -PI / 2 + 1.1, -PI / 2 + 2.2); g.stroke();
  g.fillStyle = g.strokeStyle = '#1c1a18'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 26px Georgia, serif';
  for (let i = 0; i <= 10; i++) { const a = -PI / 2 - 2.2 + i * 0.44, big = i % 2 === 0; g.lineWidth = big ? 5 : 2.5; g.beginPath(); g.moveTo(cos(a) * 104, sin(a) * 104); g.lineTo(cos(a) * (big ? 86 : 94), sin(a) * (big ? 86 : 94)); g.stroke(); if (big) g.fillText(String(i / 2), cos(a) * 66, sin(a) * 66); }
  g.font = 'italic 20px Georgia, serif'; g.fillText('atm', 0, 74);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return new MeshStandardMaterial({ map: t, roughness: 0.3 });
}

export interface PopcornCart extends Prop {
  /** Keeps the corn popping; `seconds` is a running clock. */
  tick(seconds: number): void;
}
/** Where a guest stands to be served at the cart, out from the wall. */
export const CART = { stand: 1.0, w: 0.78 };

/**
 * The popcorn wagon, as Cretors of Chicago built them: a red cabinet on two spoked wheels, a glazed case with brass corners
 * over it, the kettle hung inside with corn popping out of it, boxes, bags and toffee apples ready, under a striped awning.
 * Its back is toward the wall at z = 0; faces +Z.
 */
export function popcornCart(mats: Materials): PopcornCart {
  const g = new Group(), { brass, iron, paper } = mats, red = new MeshPhysicalMaterial({ color: 0x8e1512, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 1.4 }), W = 0.7, D = 0.46, Z = 0.3, LOW = 0.34, DECK = 0.86, TOP = 1.5;

  // The cabinet, its corners edged with brass, and its name on the front.
  add(g, rbox(W, DECK - LOW, D, 0.012), red, { y: (LOW + DECK) / 2, z: Z });
  add(g, mould(W, D, [[0, DECK - 0.03], [0.012, DECK - 0.022], [0.02, DECK - 0.008], [0.02, DECK + 0.006], [-0.02, DECK + 0.008]]), brass, { z: Z });
  add(g, rbox(W - 0.002, 0.012, D - 0.002, 0.003), brass, { y: DECK, z: Z });
  add(g, mould(W, D, [[0, LOW], [0.01, LOW + 0.004], [0.01, LOW + 0.016], [0, LOW + 0.02]]), brass, { z: Z, cast: false });
  add(g, new PlaneGeometry(0.56, 0.31), sign('Popcorn', 0.56, 0.31, '#7a0f0d', 'HOT  \u2022  BUTTERED  \u2022  FRESH'), { y: 0.61, z: Z + D / 2 + 0.0015, cast: false });
  add(g, frame(0.57, 0.32, [[0.014, 0], [0.012, 0.007], [0.004, 0.007], [0, 0.001]]), brass, { y: 0.61, z: Z + D / 2, cast: false });
  for (const s of [-1, 1]) add(g, frame(0.32, 0.32, [[0.012, 0], [0.01, 0.006], [0.003, 0.006], [0, 0]]), brass, { x: s * (W / 2), y: 0.61, z: Z, ry: (s * PI) / 2, cast: false });

  // Two wheels, sixteen spokes each, on an axle; a prop leg on either side in front, and the handle to push it by.
  const R = 0.27, wz = Z - 0.03;
  add(g, new CylinderGeometry(0.014, 0.014, W + 0.13, 14).rotateZ(PI / 2), iron, { y: R, z: wz });
  for (const s of [-1, 1]) {
    const w = new Group();
    w.position.set(s * (W / 2 + 0.05), R, wz); w.rotation.y = PI / 2;
    add(w, new TorusGeometry(R - 0.013, 0.013, 12, 64), red);
    add(w, new TorusGeometry(R - 0.004, 0.0062, 8, 64).scale(1, 1, 1.8), iron, { cast: false });
    add(w, new TorusGeometry(R - 0.028, 0.0022, 6, 64), brass, { z: 0.0062, cast: false }); add(w, new TorusGeometry(R - 0.028, 0.0022, 6, 64), brass, { z: -0.0062, cast: false });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; add(w, turned([[0.0062, 0.028], [0.0085, 0.06], [0.006, 0.12], [0.0055, R - 0.022]], 8), red, { rz: a }); }
    add(w, turned([[0, -0.034], [0.018, -0.034], [0.026, -0.026], [0.034, -0.014], [0.036, 0], [0.034, 0.014], [0.026, 0.026], [0.018, 0.034], [0, 0.034]], 24).rotateX(PI / 2), brass);
    g.add(w);
    add(g, turned([[0, 0], [0.018, 0], [0.02, 0.008], [0.012, 0.018], [0.011, LOW - 0.03], [0.019, LOW - 0.012], [0, LOW]], 14), iron, { x: s * (W / 2 - 0.07), z: Z + D / 2 - 0.05 });
    add(g, drawn(new CatmullRomCurve3([[s * (W / 2 - 0.04), 0.74, Z - D / 2 + 0.02], [s * (W / 2 + 0.03), 0.75, Z - D / 2 + 0.02], [s * (W / 2 + 0.05), 0.77, Z], [s * (W / 2 + 0.05), 0.78, Z + D / 2 - 0.06]].map(([x, y, z]) => new Vector3(x, y, z))), new Vector3(0, 1, 0), () => 0.009, 26, 10), brass);
  }

  // The case: brass posts and rails, panes between them, a mirror-bright floor, and a red roof with a lamp under it.
  const pw = W / 2 - 0.02, pd = D / 2 - 0.02;
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, turned([[0, DECK], [0.017, DECK], [0.017, DECK + 0.02], [0.009, DECK + 0.034], [0.009, TOP - 0.03], [0.016, TOP - 0.016], [0.016, TOP], [0, TOP]], 14), brass, { x: x * pw, z: Z + z * pd });
  for (const y of [DECK + 0.014, TOP - 0.01]) { for (const z of [-1, 1]) add(g, rbox(pw * 2, 0.012, 0.012, 0.003), brass, { y, z: Z + z * pd, cast: false }); for (const x of [-1, 1]) add(g, rbox(0.012, 0.012, pd * 2, 0.003), brass, { x: x * pw, y, z: Z, cast: false }); }
  const mid = (DECK + TOP) / 2, tall = TOP - DECK - 0.03;
  markNoSolid(add(g, new PlaneGeometry(pw * 2 - 0.02, tall), pane(), { y: mid, z: Z + pd, cast: false, receive: false }));
  for (const s of [-1, 1]) markNoSolid(add(g, new PlaneGeometry(pd * 2 - 0.02, tall), pane(), { x: s * pw, y: mid, z: Z, ry: (s * PI) / 2, cast: false, receive: false }));
  add(g, rbox(pw * 2 - 0.01, tall, 0.008, 0.002), red, { y: mid, z: Z - pd });
  add(g, rbox(W + 0.03, 0.035, D + 0.03, 0.01), red, { y: TOP + 0.016, z: Z });
  add(g, mould(W + 0.03, D + 0.03, [[0, TOP + 0.03], [0.01, TOP + 0.036], [0.01, TOP + 0.046], [-0.06, TOP + 0.08], [-0.1, TOP + 0.09], [-0.24, TOP + 0.094]]), red, { z: Z });
  add(g, mould(W + 0.03, D + 0.03, [[0.0, TOP - 0.004], [0.006, TOP], [0.006, TOP + 0.008], [0, TOP + 0.012]]), brass, { z: Z, cast: false });
  add(g, turned([[0, 0], [0.05, 0], [0.054, 0.008], [0.03, 0.02], [0.012, 0.03], [0.01, 0.045], [0.026, 0.06], [0.03, 0.078], [0.02, 0.096], [0.006, 0.106], [0.005, 0.12], [0, 0.13]], 28), brass, { y: TOP + 0.09, z: Z });
  // The awning's edge, cut in scallops, red and white by turns.
  const cream = mats.felt(0xf0e4c8), cloth = mats.felt(0x9c1a16), scallop = (len: number, n: number, x: number, z: number, turn: number): void => {
    const e = new Group(); e.position.set(x, TOP + 0.002, z); e.rotation.y = turn;
    for (let i = 0; i < n; i++) { const w = len / n, at = (i - (n - 1) / 2) * w; add(e, rbox(w, 0.03, 0.006, 0.001), i % 2 ? cream : cloth, { x: at, y: -0.013, cast: false }); add(e, new CylinderGeometry(w / 2, w / 2, 0.006, 20, 1, false, -PI / 2, PI).rotateX(PI / 2).scale(1, 0.85, 1), i % 2 ? cream : cloth, { x: at, y: -0.027, cast: false }); }
    g.add(e);
  };
  scallop(W + 0.06, 13, 0, Z + D / 2 + 0.028, 0); for (const s of [-1, 1]) scallop(D + 0.05, 9, s * (W / 2 + 0.028), Z, (s * PI) / 2);

  // The lamp under the roof, turned down with the house's lights for a film.
  const lamp = new MeshBasicNodeMaterial(); lamp.colorNode = color(0xffdf9e).mul(dimmer.mul(1.9).add(0.3));
  add(g, turned([[0, -0.052], [0.02, -0.048], [0.027, -0.03], [0.018, -0.01], [0.012, 0]], 18), lamp, { x: 0.08, y: TOP - 0.012, z: Z, cast: false, receive: false });

  // The kettle, hung from the roof with its lid ajar, tipping toward the heap.
  const pot = new Group(), kx = -0.13, ky = 1.27;
  pot.position.set(kx, ky, Z - 0.02); pot.rotation.z = 0.14;
  const steel = new MeshStandardMaterial({ color: 0xc4c0b6, metalness: 1, roughness: 0.24, envMapIntensity: 2.6 });
  add(pot, turned([[0, -0.062], [0.05, -0.062], [0.078, -0.052], [0.092, -0.03], [0.095, 0.03], [0.1, 0.036], [0.097, 0.04], [0.09, 0.034], [0.087, -0.028], [0.07, -0.05], [0, -0.055]], 36), steel);
  add(pot, turned([[0.0965, -0.004], [0.099, 0], [0.0965, 0.004]], 36), brass, { cast: false });
  for (const s of [-1, 1]) { add(pot, new SphereGeometry(0.013, 14, 10), brass, { x: 0, y: 0.018, z: s * 0.1, cast: false }); add(pot, new CylinderGeometry(0.0055, 0.0055, TOP - ky - 0.03, 8), brass, { y: (TOP - ky) / 2 + 0.004, z: s * 0.106, cast: false }); }
  const lid = new Group(); lid.position.set(-0.09, 0.04, 0); lid.rotation.z = 0.5;
  add(lid, turned([[0.096, 0], [0.094, 0.006], [0.05, 0.02], [0.012, 0.026], [0.008, 0.036], [0.013, 0.044], [0, 0.05]], 32), steel, { x: 0.092 });
  pot.add(lid); g.add(pot);
  const corn = mats.felt(0xf6e6b4);
  add(pot, heap(kernel(), 60, 0.08, 0.02, 3), corn, { y: 0.03, cast: false });
  // The heap on the floor of the case, deepest under the kettle, with a scoop in it.
  for (const [x, z, r, h] of [[-0.115, 0, 0.19, 0.142], [0.04, -0.01, 0.16, 0.042]]) add(g, new SphereGeometry(r, 36, 12, 0, TAU, 0, PI / 2).scale(1, h / r, 1), corn, { x, y: DECK + 0.006, z: Z + z, cast: false });
  add(g, heap(kernel(), 420, 0.2, 0.15, 11).scale(0.98, 1, 0.98), corn, { x: -0.115, y: DECK + 0.012, z: Z, cast: false });
  add(g, heap(kernel(), 130, 0.17, 0.05, 12), corn, { x: 0.04, y: DECK + 0.01, z: Z - 0.01, cast: false });
  add(g, turned([[0, 0], [0.011, 0.002], [0.012, 0.05], [0.007, 0.07], [0, 0.07]], 14), mats.wood(PALETTE.soot, 0.9), { x: 0.055, y: DECK + 0.13, z: Z + 0.1, rz: -0.95, rx: 0.3 });

  // On the deck to the right: boxes waiting, flat bags of peanuts, and toffee apples stood on a tray.
  const stand = (which: number, x: number, z: number, y: number, turn: number, scale = 1): void => { const s = new Snack(mats, which).group; s.position.set(x, y, z); s.rotation.y = turn; s.scale.setScalar(scale); g.add(s); };
  stand(0, 0.245, Z + 0.12, DECK + 0.008, 0.2); stand(0, 0.25, Z - 0.12, DECK + 0.008, -0.15); stand(1, 0.268, Z + 0.0, DECK + 0.008, 0.4);
  add(g, rbox(0.17, 0.008, 0.36, 0.003), brass, { x: 0.235, y: 1.13, z: Z });
  for (const z of [-0.14, 0.14]) add(g, new CylinderGeometry(0.004, 0.004, TOP - 1.13, 8), brass, { x: 0.235, y: (TOP + 1.13) / 2, z: Z + z, cast: false });
  add(g, rbox(0.15, 0.035, 0.33, 0.004), paper, { x: 0.235, y: 1.152, z: Z });
  for (let i = 0; i < 6; i++) stand(2, 0.2 + (i % 2) * 0.072, Z - 0.115 + Math.floor(i / 2) * 0.115, 1.125, i * 1.3, 0.93);
  // Empty boxes, one in another, on the counter's edge.
  for (let i = 0; i < 3; i++) for (const k of [0, 1]) add(g, stripes(0.031, 0.044, 0.128, 6, k), k ? cloth : paper, { x: -0.27, y: DECK + 0.01 + i * 0.022, z: Z + 0.13, ry: 0.15, cast: i === 0 });

  // Kernels jumping out of the kettle, over its lip and down onto the heap.
  const N = 14, hot = new InstancedMesh(kernel(), corn, N), one = new Matrix4(), turn = new Matrix4();
  hot.userData.dynamic = true; hot.castShadow = false; hot.frustumCulled = false;
  g.add(hot);
  const steam = new Steam(0.16, 0.05, 0.12, 5);
  steam.group.position.set(kx, ky + 0.05, Z - 0.02); g.add(steam.group);
  return {
    object: g, boxes: [], seats: [],
    tick(seconds) {
      for (let i = 0; i < N; i++) {
        // Each in its own time, never two leaps alike.
        const span = 0.9 + (i % 5) * 0.37, whole = seconds / span + i * 0.618, n = Math.floor(whole), t = (whole - n) * span, r = (k: number): number => { const v = sin((n * 12.99 + i * 78.2 + k * 37.7)) * 43758.5; return v - Math.floor(v); };
        const a = r(1) * TAU, vx = 0.05 + r(2) * 0.26 * (r(3) > 0.35 ? 1 : -0.4), vz = sin(a) * 0.13, vy = 0.75 + r(4) * 0.35, y = ky + 0.05 + vy * t - 2.9 * t * t, floor = DECK + 0.05 + 0.1 * r(5);
        one.makeRotationFromEuler(spin.set(a + t * 14, t * 9, 0)).premultiply(turn.makeTranslation(kx + 0.03 * cos(a) + vx * t, max(floor, y), Z - 0.02 + vz * t));
        if (y < floor - 0.02) one.scale(gone);
        hot.setMatrixAt(i, one);
      }
      hot.instanceMatrix.needsUpdate = true;
      steam.tick(seconds, 1, 1.2);
    },
  };
}
const spin = new Euler(), gone = new Vector3(0, 0, 0);
