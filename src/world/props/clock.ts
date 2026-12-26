import { CanvasTexture, CatmullRomCurve3, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, Path, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, SRGBColorSpace, TorusGeometry, Vector3, type Mesh } from 'three';
import { add, drawn, frame, mould, rbox, turned } from '../../render/geometry';
import { markNoSolid } from '../../render/layers';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';

export interface ClockProp extends Prop {
  /** Sets the hands and the moon to the time, and swings the pendulum. `seconds` is a running clock. */
  tick(now: Date, seconds: number): void;
}

const { sin, cos, PI, floor } = Math, TAU = PI * 2;
/** Where the middle of the dial is, how far out its ring goes, and in to; and the arch over it, where the moon is. Metres. */
const FACE = 1.735, OUT = 0.148, IN = 0.093, HALF = 0.158, ARCH = 0.112, HOOD = 2.1;
/** The hours as clockmakers write them: four is four strokes, to weigh as much as the eight across from it. */
export const HOURS = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

/** How old the moon is, 0 to 1: new at both ends and full halfway. Counted from the new moon of 6 January 2000. */
export function moonAge(now: Date): number {
  const month = 29.530588853 * 86400000, k = (now.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / month;
  return k - floor(k);
}

/** The silvered ring: the hours, a railway track of minutes, and a figure at every fifth. */
function ring(): CanvasTexture {
  const N = 1024, c = document.createElement('canvas'), g = c.getContext('2d')!, px = N / 2 / OUT;
  c.width = c.height = N;
  g.fillStyle = '#dcd8cb'; g.fillRect(0, 0, N, N);
  g.translate(N / 2, N / 2);
  // Brushed round and round, as silvering is.
  for (let r = IN * px - 4; r < N / 2; r += 1.5) { g.strokeStyle = `rgba(${sin(r * 1.7) > 0 ? '255,255,250' : '120,112,96'},${0.05 + 0.05 * Math.abs(sin(r * 7.3))})`; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  g.fillStyle = g.strokeStyle = '#15130f';
  const circle = (r: number, w: number): void => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * px, 0, TAU); g.stroke(); };
  circle(0.1465, 2); circle(0.1345, 1.6); circle(0.1295, 1.6); circle(0.0945, 2.4);
  for (let i = 0; i < 60; i++) {
    g.save(); g.rotate((i / 60) * TAU);
    const w = i % 5 ? 2 : 5; g.fillRect(-w / 2, -0.1345 * px, w, 0.005 * px);
    if (i % 5 === 0) {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 33px Georgia, "Times New Roman", serif';
      g.save(); g.translate(0, -0.1404 * px); if (i > 15 && i < 45) g.rotate(PI); g.fillText(`${i || 60}`, 0, 1); g.restore();
      numeral(g, HOURS[i / 5], -0.1125 * px, 0.028 * px);
    }
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/** An hour drawn as an engraver cuts it, its foot to the middle of the dial: thick strokes and thin, with serifs. `y` is its middle and `tall` its height. */
function numeral(g: CanvasRenderingContext2D, text: string, y: number, tall: number): void {
  const thick = tall * 0.145, thin = tall * 0.05, gap = tall * 0.13, wide = { I: thick, V: tall * 0.62, X: tall * 0.62 }, h = tall / 2, serif = tall * 0.035;
  const total = [...text].reduce((s, l) => s + wide[l as 'I'] + gap, -gap), k = Math.min(1, (tall * 1.75) / total);
  g.save(); g.translate(0, y); g.scale(k, 1);
  let x = -total / 2;
  const slant = (x0: number, x1: number, w: number): void => { g.beginPath(); g.moveTo(x0 - w / 2, -h); g.lineTo(x0 + w / 2, -h); g.lineTo(x1 + w / 2, h); g.lineTo(x1 - w / 2, h); g.fill(); };
  const foot = (at: number, top: boolean, w: number): void => g.fillRect(at - w / 2, top ? -h : h - serif, w, serif);
  for (const l of text) {
    const w = wide[l as 'I'], mid = x + w / 2;
    if (l === 'I') { g.fillRect(x, -h, w, tall); foot(mid, true, w * 1.9); foot(mid, false, w * 1.9); }
    else {
      const a = x + thick * 0.75, b = x + w - thick * 0.5;
      if (l === 'V') { slant(a, mid, thick); slant(b, mid + thick * 0.35, thin); } else { slant(a, b, thick); slant(b, a, thin); foot(a, false, thick * 1.7); foot(b, false, thick * 1.7); }
      foot(a, true, thick * 1.7); foot(b, true, thick * 1.7);
    }
    x += w + gap;
  }
  g.restore();
}

/** The painted disc behind the arch: a night sky with two moons on it, half a turn apart, so that one follows the other round. */
function sky(): CanvasTexture {
  const N = 512, c = document.createElement('canvas'), g = c.getContext('2d')!, px = N / 2 / ARCH;
  c.width = c.height = N;
  g.translate(N / 2, N / 2);
  const night = g.createRadialGradient(0, 0, 10, 0, 0, N / 2);
  night.addColorStop(0, '#24406e'); night.addColorStop(1, '#0d1c3d');
  g.fillStyle = night; g.fillRect(-N / 2, -N / 2, N, N);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, r = N / 2 * Math.sqrt((i + 0.5) / 46), s = 1.6 + (i % 5 === 0 ? 3 : (i % 3) * 0.8), x = cos(a) * r, y = sin(a) * r;
    if (Math.abs(Math.abs(y) - MOON * px) < 0.034 * px && Math.abs(x) < 0.034 * px) continue;
    g.fillStyle = '#e6c878'; g.beginPath();
    for (let k = 0; k < 10; k++) { const q = (k / 10) * TAU, d = k % 2 ? s * 0.45 : s * 1.5; g.lineTo(x + sin(q) * d, y - cos(q) * d); }
    g.fill();
  }
  for (const turn of [0, PI]) {
    g.save(); g.rotate(turn); g.translate(0, -MOON * px);
    const R = 0.027 * px, lit = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.05);
    lit.addColorStop(0, '#fbf1d2'); lit.addColorStop(0.7, '#ecd59a'); lit.addColorStop(1, '#c49f5c');
    g.fillStyle = lit; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    // Its seas, soft and few.
    g.fillStyle = 'rgba(150,116,62,.28)';
    for (const [x, y, r] of [[-0.3, -0.25, 0.26], [0.08, -0.4, 0.17], [0.3, -0.08, 0.2], [-0.2, 0.28, 0.15], [0.16, 0.42, 0.11]]) { g.beginPath(); g.ellipse(x * R, y * R, r * R, r * R * 0.8, 0.4, 0, TAU); g.fill(); }
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const painted = (map: CanvasTexture, roughness: number, metalness = 0): MeshStandardMaterial => new MeshStandardMaterial({ map, roughness, metalness });
/** How far from the arch's middle the moon goes round. */
const MOON = 0.067;

/** The outline of the dial and of the door over it: a square with a round arch on its top edge. `d` is how far outside the dial. */
function arched<T extends Path>(p: T, d: number): T {
  const w = HALF + d, top = HALF + d, r = ARCH + d;
  p.moveTo(-w, -HALF - d); p.lineTo(w, -HALF - d); p.lineTo(w, top);
  p.lineTo(Math.sqrt(r * r - d * d), top); p.absarc(0, HALF, r, Math.asin(d / r), PI - Math.asin(d / r), false);
  p.lineTo(-w, top); p.lineTo(-w, -HALF - d);
  return p;
}

/** A longcase clock. It keeps the real time, and the real moon. Its back is on the wall at z = 0; faces +Z. */
export function clock(mats: Materials): ClockProp {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.soot, 0.1), brass = mats.brass;
  const blued = new MeshStandardMaterial({ color: 0x16233f, metalness: 0.75, roughness: 0.32 }), pane = new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, roughness: 0.04, envMapIntensity: 1.2, depthWrite: false });
  const steel = new MeshStandardMaterial({ color: 0xb9b6ae, metalness: 0.9, roughness: 0.3 });

  // The base, on a moulded plinth with a panel in its front.
  add(g, rbox(0.46, 0.44, 0.26, 0.005), wood, { y: 0.28, z: 0.13 });
  add(g, mould(0.46, 0.26, [[0.022, 0], [0.022, 0.09], [0.012, 0.104], [0, 0.11]]), wood, { z: 0.13 });
  add(g, mould(0.36, 0.2, [[0.052, 0.49], [0.05, 0.505], [0.03, 0.515], [0.018, 0.535], [0, 0.55]]), wood, { z: 0.12 });
  add(g, frame(0.24, 0.2, [[0.03, 0], [0.03, 0.007], [0.012, 0.012], [0, 0.003], [0, -0.003]]), wood, { y: 0.3, z: 0.26, cast: false });

  // The trunk: a glazed door with the works hanging in the dark behind it.
  add(g, rbox(0.36, 1.0, 0.02, 0.002), dark, { y: 1.0, z: 0.012 });
  for (const s of [-1, 1]) {
    add(g, rbox(0.055, 1.0, 0.2, 0.004), wood, { x: s * 0.152, y: 1.0, z: 0.12 });
    add(g, turned([[0.012, 0.56], [0.012, 0.58], [0.008, 0.59], [0.008, 1.38], [0.012, 1.39], [0.012, 1.41]], 10), wood, { x: s * 0.176, z: 0.216, cast: false });
  }
  add(g, rbox(0.25, 0.05, 0.2, 0.004), wood, { y: 0.565, z: 0.12 }); add(g, rbox(0.25, 0.05, 0.2, 0.004), wood, { y: 1.42, z: 0.12 });
  add(g, frame(0.226, 0.782, [[0.016, 0], [0.016, 0.005], [0.006, 0.009], [0, 0.004], [0, -0.004]]), wood, { y: 0.993, z: 0.22, cast: false });
  markNoSolid(add(g, new PlaneGeometry(0.226, 0.782), pane, { y: 0.993, z: 0.216, cast: false, receive: false }));
  add(g, turned([[0, 0], [0.009, 0.001], [0.011, 0.003], [0.004, 0.006], [0.004, 0.012], [0.008, 0.016], [0, 0.02]], 14), brass, { x: 0.134, y: 1.0, z: 0.22, rx: PI / 2, cast: false });
  // Five tubes to strike the quarters on, the longest on the left.
  add(g, rbox(0.23, 0.014, 0.02, 0.002), dark, { y: 1.385, z: 0.045, cast: false });
  for (let i = 0; i < 5; i++) { const long = 0.74 - i * 0.055; add(g, new CylinderGeometry(0.0085, 0.0085, long, 14), steel, { x: -0.084 + i * 0.042, y: 1.372 - long / 2, z: 0.045, cast: false }); }
  // Three weights, each a little further down its chain.
  for (const [x, y] of [[-0.078, 0.84], [0, 0.93], [0.078, 0.78]]) {
    add(g, turned([[0, 0], [0.004, 0.001], [0.009, 0.006], [0.021, 0.009], [0.0235, 0.012], [0.0235, 0.018], [0.0215, 0.02], [0.0215, 0.158], [0.0235, 0.16], [0.0235, 0.166], [0.016, 0.172], [0.004, 0.18], [0, 0.18]], 20), brass, { x, y, z: 0.092 });
    add(g, new CylinderGeometry(0.0014, 0.0014, 1.4 - y - 0.18, 4), brass, { x, y: (1.4 + y + 0.18) / 2, z: 0.092, cast: false });
  }

  // The hood, on a moulding, between two columns with brass feet and heads.
  add(g, mould(0.36, 0.2, [[0, 1.42], [0.016, 1.44], [0.022, 1.458], [0.05, 1.476], [0.056, 1.49], [0.05, 1.5], [-0.1, 1.501]]), wood, { z: 0.12 });
  add(g, rbox(0.44, HOOD - 1.49, 0.24, 0.005), wood, { y: (HOOD + 1.49) / 2, z: 0.12 });
  for (const s of [-1, 1]) {
    add(g, turned([[0.013, 1.532], [0.0145, 1.62], [0.012, HOOD - 0.035]], 14), wood, { x: s * 0.207, z: 0.262 });
    for (const [y, up] of [[1.5, 1], [HOOD - 0.003, -1]]) add(g, turned([[0, 0], [0.021, 0], [0.021, 0.008], [0.017, 0.012], [0.019, 0.018], [0.014, 0.026], [0.013, 0.034], [0, 0.034]], 16), brass, { x: s * 0.207, y, z: 0.262, rx: up > 0 ? 0 : PI, cast: false });
  }
  add(g, mould(0.46, 0.27, [[0, HOOD - 0.005], [0.01, HOOD + 0.007], [0.014, HOOD + 0.025], [0.036, HOOD + 0.041], [0.044, HOOD + 0.055], [0.044, HOOD + 0.071], [-0.13, HOOD + 0.072]]), wood, { z: 0.135 });
  // Two swan-necked scrolls, each ending in a brass rose, to an urn in the middle.
  for (const s of [-1, 1]) {
    const way = new CatmullRomCurve3([[0.25, 0.08], [0.19, 0.095], [0.13, 0.15], [0.08, 0.195], [0.05, 0.185]].map(([x, y]) => new Vector3(s * x, HOOD + y, 0.24)));
    add(g, drawn(way, new Vector3(0, 0, 1), (u) => 0.024 - 0.008 * u, 14, 8), wood);
    add(g, new CylinderGeometry(0.02, 0.02, 0.05, 16).rotateX(PI / 2), wood, { x: s * 0.052, y: HOOD + 0.185, z: 0.243, cast: false });
    add(g, turned([[0, 0], [0.017, 0.001], [0.015, 0.006], [0.009, 0.004], [0.006, 0.009], [0, 0.011]], 8), brass, { x: s * 0.052, y: HOOD + 0.185, z: 0.268, rx: PI / 2, cast: false });
    add(g, rbox(0.23, 0.05, 0.03, 0.004), wood, { x: s * 0.13, y: HOOD + 0.095, z: 0.22 });
  }
  add(g, turned([[0, 0], [0.024, 0], [0.02, 0.02], [0.01, 0.04], [0.024, 0.06], [0.032, 0.085], [0.02, 0.11], [0.008, 0.12], [0.01, 0.14], [0, 0.18]].map(([r, y]) => [r, HOOD + 0.075 + y]), 16), brass, { z: 0.23 });

  // The dial, from the back: the moon's disc, the brass plate with the arch cut out of it, the ring, and the hands.
  const z = 0.2415, moon = add(g, new CircleGeometry(ARCH - 0.002, 64), painted(sky(), 0.7), { y: FACE + HALF, z: z + 0.0006, cast: false });
  moon.userData.dynamic = true;
  const plate = arched(new Shape(), 0), show = ARCH - 0.012, hump = 0.036, low = HALF + 0.004;
  // What shows of the disc: the arch, over two round hills that the moon rises from behind and sets behind.
  const gap = new Path();
  gap.moveTo(show, low); gap.absarc(0, low, show, 0, PI, false);
  gap.lineTo(-MOON - hump + 0.004, low); gap.absarc(-MOON, low, hump, PI, 0, true); gap.lineTo(MOON - hump, low); gap.absarc(MOON, low, hump, PI, 0, true); gap.lineTo(show, low);
  plate.holes.push(gap);
  add(g, new ExtrudeGeometry(plate, { depth: 0.0016, bevelEnabled: false, curveSegments: 40 }), brass, { y: FACE, z: z + 0.0016, cast: false });
  const top = z + 0.0034;
  add(g, new RingGeometry(IN, OUT, 96, 1), painted(ring(), 0.42, 0.25), { y: FACE, z: top + 0.0008, cast: false });
  for (const [r, w] of [[OUT, 0.0016], [IN, 0.0013]]) add(g, new TorusGeometry(r, w, 8, 72), brass, { y: FACE, z: top + 0.0006, cast: false });
  // The middle is matted, with a turned ring round the hands.
  add(g, new CircleGeometry(IN, 64), new MeshStandardMaterial({ color: 0x8f6f35, metalness: 0.8, roughness: 0.62 }), { y: FACE, z: top + 0.0003, cast: false });
  add(g, new TorusGeometry(0.03, 0.0011, 6, 40), brass, { y: FACE, z: top + 0.0006, cast: false });
  // Cast leaves in the four corners.
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const corner = new Group();
    corner.position.set(x * 0.137, FACE + y * 0.137, top); corner.rotation.z = Math.atan2(y, x) - PI / 4;
    for (const [a, long, wide] of [[PI / 4, 0.026, 0.009], [-0.42, 0.034, 0.0075], [PI / 2 + 0.42, 0.034, 0.0075]]) {
      const leaf = new Group(); leaf.rotation.z = a + PI;
      add(leaf, turned([[0, 0], [wide * 0.75, long * 0.3], [wide, long * 0.5], [wide * 0.55, long * 0.8], [0, long]], 10).scale(1, 1, 0.3), brass, { x: -0.012, rz: -PI / 2, cast: false });
      corner.add(leaf);
    }
    g.add(corner);
  }
  // The hood's door: a moulded frame round the dial, and its glass.
  for (const [d, out, deep] of [[0.002, 0.024, 0.012], [0.002, 0.012, 0.018]]) {
    const s = arched(new Shape(), out); s.holes.push(arched(new Path(), d));
    add(g, new ExtrudeGeometry(s, { depth: deep - 0.002, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0018, bevelSegments: 2, curveSegments: 40 }), wood, { y: FACE, z: 0.24, cast: false });
  }
  markNoSolid(add(g, new ShapeGeometry(arched(new Shape(), 0.002), 40), pane, { y: FACE, z: 0.2545, cast: false, receive: false }));

  // Hands of blued steel: the hour's with a pierced heart, the minute's long and slim, the seconds' a thread.
  const flat = (s: Shape, at: number): Mesh => {
    const h = add(g, new ExtrudeGeometry(s, { depth: 0.0011, bevelEnabled: false, curveSegments: 16 }), blued, { y: FACE, z: at, cast: false });
    h.userData.dynamic = true;
    return h;
  };
  const hand = (long: number, heart: number, wide: number): Shape => {
    const s = new Shape(), y = long * 0.62, r = heart;
    s.moveTo(-wide, -0.014); s.lineTo(wide, -0.014); s.lineTo(wide * 0.7, y - r); s.bezierCurveTo(r * 1.5, y - r * 0.7, r * 1.3, y + r * 0.9, wide * 0.9, y + r * 1.25);
    s.lineTo(wide * 0.8, y + r * 1.5); s.lineTo(0, long); s.lineTo(-wide * 0.8, y + r * 1.5); s.lineTo(-wide * 0.9, y + r * 1.25); s.bezierCurveTo(-r * 1.3, y + r * 0.9, -r * 1.5, y - r * 0.7, -wide * 0.7, y - r);
    const eye = new Path(); eye.absellipse(0, y, r * 0.55, r * 0.72, 0, TAU, true); s.holes.push(eye);
    return s;
  };
  const hour = flat(hand(0.09, 0.0115, 0.0032), top + 0.0028), minute = flat(hand(0.133, 0.0072, 0.0026), top + 0.0046);
  const thread = new Shape(); thread.moveTo(-0.0014, -0.034); thread.lineTo(0.0014, -0.034); thread.lineTo(0.0005, 0.133); thread.lineTo(-0.0005, 0.133);
  const second = flat(thread, top + 0.0062);
  add(g, turned([[0, 0], [0.0062, 0], [0.0062, 0.0062], [0.004, 0.0078], [0, 0.0082]], 16), brass, { y: FACE, z: top, rx: PI / 2, cast: false });

  const swing = new Group();
  swing.position.set(0, 1.42, 0.165);
  swing.userData.dynamic = true;
  add(swing, rbox(0.008, 0.68, 0.003, 0.001), brass, { y: -0.34 });
  add(swing, turned([[0, -0.007], [0.045, -0.006], [0.05, 0], [0.047, 0.004], [0.034, 0.0055], [0.031, 0.0045], [0.028, 0.006], [0, 0.009]], 36).rotateX(PI / 2), brass, { y: -0.7 });
  add(swing, new CylinderGeometry(0.0025, 0.0025, 0.035, 8), brass, { y: -0.765, cast: false });
  g.add(swing);
  return {
    object: g, boxes: [{ x: 0, z: 0.15, w: 0.52, d: 0.3, h: 2.3 }], seats: [],
    tick(now, seconds) {
      const s = now.getSeconds(), m = now.getMinutes() + s / 60;
      second.rotation.z = -(s / 60) * TAU;
      minute.rotation.z = -(m / 60) * TAU;
      hour.rotation.z = -(((now.getHours() % 12) + m / 60) / 12) * TAU;
      // Rising on the left at the new moon, on top when it is full, and down behind the right.
      moon.rotation.z = (0.5 - moonAge(now)) * PI;
      swing.rotation.z = sin(seconds * PI) * 0.075;
    },
  };
}
