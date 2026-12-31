import { BufferAttribute, CatmullRomCurve3, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { abs, clamp, cos, dot, exp, float, mix, mx_noise_float, normalize, normalLocal, positionLocal, pow, smoothstep, vec2, vec3, vec4 } from 'three/tsl';
import { add, frame, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { loadPhotos } from '../../render/photos';
import { goldfish } from '../aquarium/goldfish';
import { airy, causticsAt, hangSheets, now, SHEETS, slopeAt, viewsFrom } from '../aquarium/optics';
import { crumbs, gravel, leaf, mirrorOverhead, plants, rockwork, root, specks, TINTS } from '../aquarium/scape';
import { dice, PINCH, Shoal, WATER, type Visitor } from '../aquarium/shoal';
import { PALETTE, type Prop } from '../prop';
import { drawn, fitted } from './signs';

type V3 = Node<'vec3'>;
const { half: A, back: B, glass: G, top: S, floor: FLOOR, rim: RIM } = WATER;
const W = 1.2, MID = 0.235, DEEP = 0.37, STAND = 0.765, LID = 1.35, SEEN = 11.5;
export const FEEDER = { jar: { x: 0, z: 0.332 }, rod: { y: LID + 0.098, z: 0.383 }, arm: 0.062, pull: { x: 0.562, y: 1.03, down: 0.075 }, front: 0.46 } as const;
const TOP = LID + 0.067, SWING = Math.asin(FEEDER.pull.down / FEEDER.arm / 2) * 2;

export interface Aquarium extends Prop {
  swim(seconds: number, eye?: Vector3, guest?: Visitor): void;
  pull(k: number): void;
  sprinkle(seconds: number): void;
}

function cabinet(mats: Materials, g: Group): void {
  const wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.9), D = 0.4;
  for (const x of [-0.53, 0.53]) for (const z of [0.09, 0.37]) add(g, turned([[0, 0], [0.026, 0], [0.032, 0.008], [0.044, 0.026], [0.044, 0.04], [0.034, 0.056], [0.03, 0.064], [0, 0.064]], 22), dark, { x, z });
  add(g, mould(W - 0.08, D - 0.02, [[-0.2, 0.062], [0.036, 0.062], [0.036, 0.11], [0.032, 0.118], [0.022, 0.122], [0.018, 0.134], [0.008, 0.142], [0, 0.144], [-0.02, 0.144]]), dark, { z: MID });
  add(g, rbox(W - 0.08, 0.58, D - 0.02, 0.004), wood, { y: 0.42, z: MID });
  add(g, mould(W - 0.08, D - 0.02, [[0, 0.69], [0.006, 0.694], [0.008, 0.704], [0.016, 0.71], [0.026, 0.722], [0.03, 0.734], [0.042, 0.738], [0.046, 0.744], [0.046, 0.758], [0.04, STAND], [-0.19, STAND]]), dark, { z: MID });
  const face = MID + (D - 0.02) / 2;
  for (const s of [-1, 1]) {
    const x = s * 0.272, w = 0.476, h = 0.5, y = 0.417, bar = 0.058;
    for (const k of [-1, 1]) { add(g, rbox(bar, h, 0.022, 0.003), wood, { x: x + k * (w - bar) / 2, y, z: face + 0.008, cast: false }); add(g, rbox(w - bar * 2, bar, 0.022, 0.003), wood, { x, y: y + k * (h - bar) / 2, z: face + 0.008, cast: false }); }
    const pw = w - bar * 2, ph = h - bar * 2, edge = 0.042;
    add(g, frame(pw, ph, [[-0.012, 0.004], [-0.011, 0.011], [-0.006, 0.015], [-0.002, 0.018], [0, 0.019]]), dark, { x, y, z: face, cast: false });
    add(g, frame(pw - edge * 2, ph - edge * 2, [[0, 0.013], [0.002, 0.0125], [0.0035, 0.0105], [0.03, 0.002]]), wood, { x, y, z: face, cast: false });
    add(g, rbox(pw - edge * 2, ph - edge * 2, 0.0276, 0.002), mats.wood(0x6d2f1c, 0.9), { x, y, z: face, cast: false });
    const hand = x - s * (w / 2 - bar / 2);
    add(g, turned([[0, 0], [0.013, 0], [0.013, 0.003], [0.005, 0.006], [0.0045, 0.013], [0.009, 0.018], [0.0125, 0.024], [0.011, 0.031], [0.005, 0.0345], [0, 0.035]], 20).rotateX(Math.PI / 2), mats.brass, { x: hand, y: 0.45, z: face + 0.018 });
    add(g, new CylinderGeometry(0.0085, 0.0085, 0.003, 18).rotateX(Math.PI / 2).scale(0.8, 1.35, 1), mats.brass, { x: hand, y: 0.402, z: face + 0.02, cast: false });
    add(g, new CylinderGeometry(0.0022, 0.0022, 0.0036, 10).rotateX(Math.PI / 2), mats.iron, { x: hand, y: 0.4045, z: face + 0.02, cast: false });
    add(g, rbox(0.0024, 0.008, 0.0036, 0.0005), mats.iron, { x: hand, y: 0.4, z: face + 0.02, cast: false });
    for (const k of [-1, 1]) { const at = { x: x + s * (w / 2 + 0.002), y: y + k * 0.17, z: face + 0.019, cast: false }; add(g, new CylinderGeometry(0.0045, 0.0045, 0.05, 10), mats.brass, at); for (const e of [-1, 1]) add(g, new SphereGeometry(0.005, 8, 6), mats.brass, { ...at, y: at.y + e * 0.027 }); }
  }
  for (const s of [-1, 1]) {
    add(g, rbox(0.044, 0.52, 0.018, 0.003), dark, { x: s * 0.541, y: 0.417, z: face + 0.004, cast: false });
    for (const k of [-1, 0, 1]) add(g, new CylinderGeometry(0.0046, 0.0046, 0.42, 8), wood, { x: s * 0.541 + k * 0.0115, y: 0.417, z: face + 0.0125, cast: false });
    for (const k of [-1, 1]) add(g, rbox(0.05, 0.026, 0.024, 0.004), dark, { x: s * 0.541, y: 0.417 + k * 0.248, z: face + 0.005, cast: false });
    add(g, frame(0.24, 0.38, [[-0.008, 0.002], [-0.006, 0.01], [0, 0.012], [0.006, 0.008], [0.008, 0]]).rotateY(s * Math.PI / 2), dark, { x: s * (W - 0.08) / 2, y: 0.42, z: MID, cast: false });
  }
}

function casing(mats: Materials, g: Group): void {
  const dark = mats.wood(PALETTE.walnut, 0.9), wood = mats.wood(PALETTE.mahogany, 0.9), brass = mats.brass, slate = mats.wood(0x20211f, 0.2);
  add(g, rbox(W - 0.06, 0.018, DEEP - 0.01, 0.002), slate, { y: STAND + 0.006, z: MID });
  add(g, mould(A * 2, G - B, [[0.019, STAND], [0.019, FLOOR - 0.02], [0.015, FLOOR - 0.016], [0.013, FLOOR - 0.008], [0.009, FLOOR - 0.004], [0.008, FLOOR + 0.006], [0.006, FLOOR + 0.01], [0.001, FLOOR + 0.01]]), brass, { z: (G + B) / 2 });
  add(g, mould(A * 2, G - B, [[0.001, RIM], [0.012, RIM], [0.015, RIM + 0.004], [0.013, RIM + 0.01], [0.017, RIM + 0.016], [0.019, RIM + 0.026], [0.016, RIM + 0.034], [0, RIM + 0.036]]), brass, { z: (G + B) / 2 });
  add(g, rbox(A * 2 + 0.014, RIM - FLOOR + 0.02, 0.014, 0.002), slate, { y: (RIM + FLOOR) / 2, z: B - 0.0085 });
  for (const s of [-1, 1]) for (const z of [B, G]) {
    const x = s * (A + 0.0045), out = z === G ? 0.0045 : 0;
    add(g, turned([[0.0062, FLOOR - 0.004], [0.0062, RIM + 0.006]], 12), brass, { x, z: z + out });
    for (const y of [FLOOR + 0.008, FLOOR + 0.024, RIM - 0.022, RIM - 0.006]) add(g, turned([[0.006, y - 0.004], [0.0096, y - 0.002], [0.0096, y + 0.002], [0.006, y + 0.004]], 12), brass, { x, z: z + out, cast: false });
  }
  add(g, mould(W - 0.03, DEEP, [[-0.02, LID - 0.004], [0.014, LID - 0.004], [0.018, LID + 0.002], [0.018, LID + 0.012], [0.012, LID + 0.018], [0.006, LID + 0.022], [0.004, LID + 0.034], [-0.004, LID + 0.046], [-0.016, LID + 0.056], [-0.024, LID + 0.058], [-0.026, LID + 0.066], [-0.19, LID + 0.067]]), dark, { z: MID });
  for (const s of [-1, 1]) {
    const x = s * 0.278;
    add(g, frame(0.46, 0.2, [[0, 0.007], [0.004, 0.008], [0.01, 0.006], [0.013, 0]]).rotateX(-Math.PI / 2), wood, { x, y: LID + 0.066, z: MID, cast: false });
    add(g, rbox(0.46, 0.0155, 0.2, 0.002), wood, { x, y: LID + 0.066, z: MID, cast: false });
    for (let i = 0; i < 9; i++) add(g, rbox(0.004, 0.003, 0.046, 0.001), mats.iron, { x: x + s * 0.15 + (i - 4) * 0.011, y: LID + 0.0728, z: MID, cast: false });
    add(g, frame(0.106, 0.056, [[0, 0.0015], [0.002, 0.0028], [0.007, 0.0028], [0.009, 0]]).rotateX(-Math.PI / 2), brass, { x: x + s * 0.15, y: LID + 0.073, z: MID, cast: false });
    add(g, turned([[0, 0], [0.011, 0], [0.011, 0.002], [0.004, 0.005], [0.004, 0.011], [0.009, 0.016], [0.0105, 0.022], [0.006, 0.0275], [0, 0.0285]], 18), brass, { x: x - s * 0.1, y: LID + 0.073, z: MID + 0.07 });
    for (const k of [-0.18, 0.02]) add(g, new CylinderGeometry(0.0038, 0.0038, 0.036, 8).rotateZ(Math.PI / 2), brass, { x: x + s * k, y: LID + 0.071, z: MID - 0.104, cast: false });
  }
  add(g, rbox(1.02, 0.008, 0.075, 0.003), brass, { y: RIM + 0.034, z: 0.25, cast: false });
  for (const x of [-0.36, -0.12, 0.12, 0.36]) {
    add(g, new CylinderGeometry(0.009, 0.009, 0.026, 12).rotateZ(Math.PI / 2), brass, { x: x - 0.036, y: RIM + 0.017, z: 0.25, cast: false });
    add(g, new SphereGeometry(0.0125, 14, 10).scale(1.9, 1, 1), mats.glow(0xffc987, 1.9), { x, y: RIM + 0.016, z: 0.25, cast: false, receive: false });
  }
  const flex = new CatmullRomCurve3([[0.5, LID + 0.03, 0.05], [0.56, LID + 0.03, 0.034], [0.625, 1.25, 0.03], [0.628, 0.9, 0.026], [0.63, 0.45, 0.026], [0.632, 0.2, 0.026]].map((p) => new Vector3(...p)));
  add(g, new TubeGeometry(flex, 40, 0.0034, 7), mats.leather(0x4a3320), { cast: false });

  const plate = drawn(1024, 112, (c, w, h) => {
    const k = c.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#d8b765'); k.addColorStop(0.5, '#b8923f'); k.addColorStop(1, '#8f6c2a'); c.fillStyle = k; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#4a3410'; c.lineWidth = 4; c.strokeRect(12, 12, w - 24, h - 24); c.fillStyle = '#2c1d08'; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitted(c, 'PLEASE DO NOT TAP ON THE GLASS', w / 2, h / 2 + 3, 50, w - 120, '600');
  });
  add(g, new PlaneGeometry(0.21, 0.023), new MeshStandardMaterial({ map: plate, metalness: 0.65, roughness: 0.38, envMapIntensity: 2.4 }), { y: 0.672, z: MID + 0.1995, cast: false });
}

function keepersThings(mats: Materials, g: Group): void {
  const top = LID + 0.0735;
  const label = drawn(1024, 300, (c, w, h) => {
    c.fillStyle = '#c9a75a'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d4a3a'; c.fillRect(0, 26, w, h - 52);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const x of [w * 0.25, w * 0.75]) {
      c.fillStyle = '#efe0b4'; fitted(c, 'GOLD FISH', x, 100, 66, 420); c.fillStyle = '#e2b84d'; fitted(c, 'FOOD', x, 168, 58, 420);
      c.fillStyle = '#efe0b4'; fitted(c, 'a pinch each morning', x, 228, 32, 420, 'italic 400');
    }
  });
  const tin = new Group(); tin.position.set(-0.34, top, 0.2); tin.rotation.y = 0.9; g.add(tin);
  add(tin, new CylinderGeometry(0.03, 0.03, 0.052, 28, 1, true), new MeshStandardMaterial({ map: label, roughness: 0.42, metalness: 0.25, envMapIntensity: 2 }), { y: 0.03 });
  add(tin, turned([[0, 0], [0.0305, 0], [0.0305, 0.004], [0.03, 0.005]], 28), mats.brass, { cast: false });
  add(tin, turned([[0.0312, 0.05], [0.0318, 0.052], [0.0318, 0.062], [0.03, 0.0645], [0.026, 0.064], [0.024, 0.0655], [0, 0.066]], 28), mats.brass);
  const net = new Group(); net.position.set(0.2, top + 0.003, 0.17); net.rotation.y = 0.32; g.add(net);
  add(net, new CylinderGeometry(0.0022, 0.0022, 0.2, 8).rotateZ(Math.PI / 2), mats.brass, { x: 0.14, y: 0.002 });
  add(net, new CylinderGeometry(0.0055, 0.0045, 0.09, 12).rotateZ(Math.PI / 2), mats.wood(PALETTE.oak, 0.7), { x: 0.26, y: 0.003 });
  add(net, new TorusGeometry(0.042, 0.0018, 6, 36).rotateX(Math.PI / 2), mats.brass, { y: 0.002 });
  const cloth = new LatheGeometry([[0.041, 0.002], [0.03, 0.0025], [0.018, 0.004], [0, 0.0016]].map(([r, y]) => new Vector2(r, y)), 26), p = cloth.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.0025 * (1 + Math.sin(p.getX(i) * 190) * Math.cos(p.getZ(i) * 160)));
  cloth.computeVertexNormals();
  add(net, cloth, mats.felt(0x51604a), { cast: false });
}

function feeder(mats: Materials): { group: Group; pull(k: number): void } {
  const { jar, rod, arm, pull } = FEEDER, g = new Group(), body = new Group(), shaft = new Group(), chain = new Group(), brass = mats.brass;
  g.userData.dynamic = true; g.add(body, shaft, chain);
  body.position.set(jar.x, TOP, jar.z);
  add(body, turned([[0, 0], [0.034, 0], [0.034, 0.004], [0.029, 0.007], [0.02, 0.01], [0.017, 0.02], [0.018, 0.026], [0.029, 0.034], [0.0325, 0.037], [0.0325, 0.046], [0.031, 0.048], [0, 0.048]], 36), brass);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; add(body, new SphereGeometry(0.0026, 8, 6).scale(1, 0.6, 1), brass, { x: Math.cos(a) * 0.0305, y: 0.0052, z: Math.sin(a) * 0.0305, cast: false }); }
  const glass = new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, envMapIntensity: 2.2, depthWrite: false });
  add(body, turned([[0.03, 0.046], [0.0305, 0.052], [0.0305, 0.112], [0.029, 0.117]], 36), glass, { cast: false, receive: false });
  add(body, turned([[0.032, 0.115], [0.0325, 0.117], [0.0325, 0.125], [0.03, 0.128], [0.022, 0.134], [0.01, 0.139], [0.005, 0.141], [0.0045, 0.146], [0.008, 0.15], [0.0085, 0.155], [0.005, 0.16], [0, 0.161]], 36), brass);
  const roll = dice(77), flat = Array.from({ length: 420 }, (_, i) => {
    const a = roll() * Math.PI * 2, wall = roll() < 0.72, r = wall ? 0.0275 : Math.sqrt(roll()) * 0.0275, y = wall ? 0.049 + roll() * 0.043 : 0.0935 + (1 - r / 0.0275) * 0.006;
    const f = leaf().scale(0.0036 + roll() * 0.002, 0.004, 0.0036 + roll() * 0.002).rotateX(wall ? Math.PI / 2 + (roll() - 0.5) * 0.9 : (roll() - 0.5) * 0.9).rotateY(-a + Math.PI / 2 + (roll() - 0.5) * 0.7).translate(Math.cos(a) * r, y, Math.sin(a) * r);
    const c = TINTS[i % TINTS.length], n = f.getAttribute('position').count; f.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
    return f;
  });
  add(body, new CylinderGeometry(0.0268, 0.0268, 0.046, 24).translate(0, 0.071, 0), mats.felt(0x5a2f14), { cast: false });
  add(body, mergeGeometries(flat), new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: 2 }), { cast: false });

  const long = pull.x - jar.x;
  shaft.position.set(jar.x, rod.y, rod.z);
  add(shaft, new CylinderGeometry(0.0032, 0.0032, long + 0.012, 12).rotateZ(Math.PI / 2), brass, { x: long / 2 });
  for (const x of [0, long]) add(shaft, new CylinderGeometry(0.0062, 0.0062, 0.011, 16).rotateZ(Math.PI / 2), brass, { x });
  add(shaft, rbox(0.005, 0.0065, arm, 0.0015), brass, { x: long, z: arm / 2 }); add(shaft, new CylinderGeometry(0.0052, 0.0052, 0.0064, 14).rotateZ(Math.PI / 2), brass, { x: long, z: arm });
  add(shaft, rbox(0.005, 0.0055, 0.03, 0.0015), brass, { z: -0.012 });
  for (const x of [0.11, 0.33, 0.535]) {
    add(g, turned([[0, 0], [0.0105, 0], [0.0105, 0.003], [0.005, 0.005], [0.0042, 0.02], [0.0042, rod.y - TOP], [0, rod.y - TOP]], 16), brass, { x, y: TOP, z: rod.z, cast: false });
    add(g, new TorusGeometry(0.0052, 0.0022, 8, 20).rotateY(Math.PI / 2), brass, { x, y: rod.y, z: rod.z, cast: false });
  }
  const beads = Math.round((rod.y + pull.down / 2 - pull.y - 0.016) / 0.0072), links = new InstancedMesh(new SphereGeometry(0.0024, 8, 6), brass, beads), at = new Matrix4();
  for (let i = 0; i < beads; i++) links.setMatrixAt(i, at.makeTranslation(0, -0.006 - i * 0.0072, 0));
  links.castShadow = false; chain.add(links, new Mesh(new CylinderGeometry(0.0007, 0.0007, beads * 0.0072, 5).translate(0, -0.006 - (beads * 0.0072) / 2, 0), brass));
  const end = -0.006 - beads * 0.0072;
  add(chain, turned([[0, -0.03], [0.004, -0.0295], [0.0105, -0.024], [0.0135, -0.014], [0.0125, -0.004], [0.0085, 0.004], [0.0045, 0.009], [0, 0.0095]], 24), new MeshPhysicalMaterial({ color: 0xf1ead6, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }), { y: end });
  add(chain, turned([[0.0062, 0.0055], [0.0066, 0.009], [0.004, 0.013], [0.0022, 0.016], [0, 0.0165]], 18), brass, { y: end, cast: false });
  const set = (k: number): void => {
    const a = SWING * (0.5 - k);
    shaft.rotation.x = -a;
    chain.position.set(pull.x, rod.y + Math.sin(a) * arm, rod.z + Math.cos(a) * arm);
  };
  set(0);
  return { group: g, pull: set };
}

function panes(): Mesh {
  const H = RIM - FLOOR, y = (RIM + FLOOR) / 2;
  const g = mergeGeometries([new PlaneGeometry(A * 2, H).translate(0, y, G + 0.002), ...[-1, 1].map((s) => new PlaneGeometry(G - B, H).rotateY((s * Math.PI) / 2).translate(s * (A + 0.002), y, (G + B) / 2))]);
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), p = positionLocal as V3;
  const away = pow(float(1).sub(clamp(dot(normalize(normalLocal), airy(p)), 0, 1)), 5).mul(0.9).add(0.035);
  const across = p.x.add(p.z), drift = mx_noise_float(vec3(across.mul(3), p.y.mul(2.2), 4)) as unknown as Node<'float'>, dust = mx_noise_float(vec3(across.mul(46), p.y.mul(30), 9)) as unknown as Node<'float'>;
  const line = exp(p.y.sub(S + 0.001).div(0.0016).pow(2).negate()), scale = smoothstep(S - 0.001, S + 0.008, p.y).mul(dust.mul(0.5).add(0.5)).mul(0.1);
  const corner = smoothstep(0.012, 0, float(A).sub(abs(p.x))).add(smoothstep(0.02, 0, p.y.sub(FLOOR))).mul(0.05).mul(dust.mul(0.4).add(0.7));
  m.colorNode = vec4(mix(vec3(0.2, 0.17, 0.11), vec3(0.95, 0.85, 0.62), clamp(line.add(scale.mul(4)), 0, 1)), clamp(away.mul(drift.mul(0.5).add(0.75)).mul(0.55).add(line.mul(0.55)).add(scale).add(corner), 0, 1));
  const mesh = new Mesh(g, m); mesh.renderOrder = 4;
  return mesh;
}

function surface(): Mesh {
  const g = new PlaneGeometry(A * 2, G - B).rotateX(-Math.PI / 2).translate(0, S, (G + B) / 2), m = new MeshBasicNodeMaterial({ fog: false }), p = positionLocal as V3;
  const tilt = slopeAt(p.xz as Node<'vec2'>), lamp = exp(p.z.sub(0.25).add(tilt.y.mul(0.2)).div(0.03).pow(2).negate()).mul(cos(p.x.add(tilt.x.mul(0.2)).mul(Math.PI / 0.24)).pow2().oneMinus());
  m.colorNode = mix(vec3(0.035, 0.075, 0.05), vec3(0.09, 0.13, 0.08), causticsAt(p).mul(0.35).clamp(0, 1)).add(vec3(0.95, 0.72, 0.42).mul(lamp)).add(vec3(0.16, 0.12, 0.07).mul(smoothstep(0.1, 0.4, tilt.x.add(vec2(tilt).y))));
  return new Mesh(g, m);
}

export function aquarium(mats: Materials): Aquarium {
  const g = new Group(), water = new Group();
  cabinet(mats, g); casing(mats, g); keepersThings(mats, g);
  g.traverse((o) => { const m = o as Mesh; if (m.isMesh && !m.geometry.getAttribute('uv')) m.geometry.setAttribute('uv', new BufferAttribute(new Float32Array(m.geometry.getAttribute('position').count * 2), 2)); });
  water.userData.dynamic = true; g.add(water);
  const shoal = new Shoal(), fish = goldfish(), motes = specks(), food = crumbs(), server = feeder(mats);
  motes.renderOrder = 3;
  const inside = [gravel(), rockwork(), root(), plants(), mirrorOverhead(), ...fish.meshes, motes];
  water.add(food.sunk, food.dry); g.add(server.group);
  water.add(...inside, surface(), panes());
  void loadPhotos(import.meta.env.BASE_URL, SHEETS).then(hangSheets).catch(() => console.warn('The aquarium keeps its plain colours: its pictures did not load'));
  const from = new Vector3();
  let last = 0;
  const swim = (seconds: number, eye?: Vector3, guest?: Visitor): void => {
    const dt = Math.max(0, Math.min(0.1, seconds - last));
    last = seconds; now.value = seconds % 3600;
    if (eye) g.worldToLocal(from.copy(eye)); else from.set(0, 1.5, 2);
    water.visible = from.length() < SEEN;
    const n = viewsFrom(from);
    for (const m of inside) m.count = n * (m.userData.each as number);
    const near = guest && g.worldToLocal(from.set(guest.x, 0, guest.z)), calls = near && near.z < 1.5 && Math.abs(near.x) < 1.1;
    shoal.step(dt, calls ? { x: near.x, z: near.z } : null);
    fish.pose(shoal.fish); food.show(shoal.flakes, n);
  };
  swim(0);
  return { object: g, boxes: [{ x: 0, z: 0.23, w: W + 0.02, d: 0.46, h: 1.42 }], seats: [], swim, pull: server.pull, sprinkle: (seconds) => shoal.sprinkle(FEEDER.jar.x, FEEDER.jar.z, PINCH, seconds) };
}
