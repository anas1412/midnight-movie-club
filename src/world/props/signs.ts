import { CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, type Ray } from 'three';
import { add, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE } from '../prop';
import { glassware } from './bar';

export const GOLD = '#d9b25a', FELT = '#17442f', INK = '#24150e', WINE = '#7a1420', CREAM = '#efe4c8';
export const SERIF = 'Georgia, "Times New Roman", serif';

export function drawn(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  paint(c.getContext('2d')!, Math.round(w), Math.round(h));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export function fitted(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, room: number, weight = '700'): void {
  g.font = `${weight} ${size}px ${SERIF}`;
  const wide = g.measureText(text).width;
  if (wide > room) g.font = `${weight} ${Math.floor((size * room) / wide)}px ${SERIF}`;
  g.fillText(text, x, y);
}

export interface Engraving { keys: readonly string[]; says: string; lit: boolean; best?: boolean }
export const sameEngraving = (a: Engraving | null, b: Engraving | null): boolean => a === b || (!!a && !!b && a.says === b.says && a.lit === b.lit && a.best === b.best && a.keys.join() === b.keys.join());

export class Plate {
  readonly group = new Group();
  private canvas = document.createElement('canvas');
  private map: CanvasTexture;
  private look: MeshBasicMaterial;
  private says: Engraving | null = null;
  private clock = 0;

  constructor(w: number, h: number) {
    this.canvas.width = Math.round(w * 3600); this.canvas.height = Math.round(h * 3600);
    this.map = new CanvasTexture(this.canvas); this.map.colorSpace = SRGBColorSpace; this.map.anisotropy = 8;
    this.look = new MeshBasicMaterial({ map: this.map });
    this.group.add(new Mesh(new PlaneGeometry(w, h).rotateX(-Math.PI / 2), this.look));
    this.group.userData.dynamic = true; this.group.visible = false;
  }

  say(to: Engraving | null): void {
    if (sameEngraving(to, this.says)) return;
    this.says = to;
    this.group.visible = to !== null;
    if (!to) return;
    this.look.color.setScalar(!to.lit ? 0.26 : to.best === false ? 0.6 : 0.95);
    const g = this.canvas.getContext('2d')!, W = this.canvas.width, H = this.canvas.height, shine = g.createLinearGradient(0, 0, W, H);
    const [edge, middle, rim, ink] = to.best && to.lit ? ['#1f7a3d', '#35a45a', '#fff1c4', '#ffffff'] : ['#caa04a', '#e6c677', '#6b4a18', '#2b1a0c'];
    shine.addColorStop(0, edge); shine.addColorStop(0.5, middle); shine.addColorStop(1, edge);
    g.fillStyle = shine; g.fillRect(0, 0, W, H);
    g.strokeStyle = rim; g.lineWidth = to.best && to.lit ? 9 : 4; g.strokeRect(7, 7, W - 14, H - 14);
    g.textBaseline = 'middle';
    let x = H * 0.18;
    for (const key of to.keys) {
      g.font = `700 ${H * 0.42}px ${SERIF}`;
      const wide = Math.max(H * 0.62, g.measureText(key).width + H * 0.3);
      g.fillStyle = '#f1e6cf'; g.beginPath(); g.roundRect(x, H * 0.18, wide, H * 0.64, 12); g.fill(); g.stroke();
      g.fillStyle = INK; g.textAlign = 'center'; g.fillText(key, x + wide / 2, H * 0.52);
      x += wide + H * 0.08;
    }
    g.textAlign = 'left'; g.fillStyle = ink;
    fitted(g, to.says, x + H * 0.06, H * 0.52, H * 0.4, W - x - H * 0.24);
    this.map.needsUpdate = true;
  }

  update(dt: number): void {
    this.clock += dt;
    if (this.says?.best && this.says.lit) this.look.color.setScalar(1.05 + 0.2 * Math.sin(this.clock * 4.5));
  }
}

export interface Saying { head: string; lines: readonly string[]; foot?: string; tone?: 'win' | 'lose'; must?: boolean }
const TONES = { win: '#1d6b35', lose: '#a3161f' } as const;

export class Placard {
  readonly group = new Group();
  private leaf = new Group();
  private canvas = document.createElement('canvas');
  private map: CanvasTexture;
  private look: MeshBasicMaterial;
  private said = '';
  private turn = 0;
  private strip: Mesh;
  private tab: Plate;
  private must = false;
  private wide: number;
  private deep: number;
  shut = false;

  constructor(mats: Materials, w: number, h: number, private lean = 0.75) {
    this.canvas.width = Math.round(w * 4600); this.canvas.height = Math.round(h * 4600);
    this.map = new CanvasTexture(this.canvas); this.map.colorSpace = SRGBColorSpace; this.map.anisotropy = 8;
    this.look = new MeshBasicMaterial({ map: this.map }); this.look.color.setScalar(0.72);
    this.leaf.position.y = 0.006; this.group.add(this.leaf);
    add(this.leaf, new PlaneGeometry(w, h).translate(0, h / 2, 0.0008), this.look, { cast: false, receive: false });
    add(this.leaf, new PlaneGeometry(w, h).rotateY(Math.PI).translate(0, h / 2, -0.0008), mats.leather(PALETTE.oxblood), { cast: false });
    this.strip = add(this.group, rbox(w + 0.008, 0.008, 0.012, 0.003), mats.brass, { y: 0.004, cast: false });
    this.tab = new Plate((this.wide = 0.09 + w * 0.22), (this.deep = this.wide * 0.3)); this.tab.group.position.y = 0.002; this.group.add(this.tab.group);
    this.group.userData.dynamic = true;
    this.update(1);
  }

  get away(): boolean { return this.shut && !this.must; }
  fold(key: string): void { if (this.must) return; this.shut = !this.shut; this.tab.say({ keys: [key], says: 'Show help', lit: true }); }
  tabbed(ray: Ray): boolean {
    if (!this.away) return false;
    this.group.updateWorldMatrix(true, false);
    const { origin: o, direction: d } = ray.clone().applyMatrix4(this.group.matrixWorld.clone().invert()), k = -o.y / d.y;
    return k > 0 && Math.abs(o.x + d.x * k) < this.wide / 2 && Math.abs(o.z + d.z * k) < this.deep / 2;
  }

  say(to: Saying): void {
    this.must = to.must ?? false;
    const all = [to.head, ...to.lines, to.foot ?? '', to.tone ?? ''].join('\n');
    if (all === this.said) return;
    this.said = all;
    const g = this.canvas.getContext('2d')!, W = this.canvas.width, H = this.canvas.height;
    g.fillStyle = CREAM; g.fillRect(0, 0, W, H);
    g.strokeStyle = WINE; g.lineWidth = 5; g.strokeRect(14, 14, W - 28, H - 28); g.lineWidth = 2; g.strokeRect(23, 23, W - 46, H - 46);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const few = to.lines.length < 3, colour = to.tone ? TONES[to.tone] : WINE;
    if (to.tone) { g.fillStyle = colour; g.fillRect(28, 28, W - 56, H * 0.36); }
    g.fillStyle = to.tone ? CREAM : colour; fitted(g, to.head, W / 2, H * (few ? 0.24 : 0.2), H * (few ? 0.21 : 0.165), W * 0.88);
    g.fillStyle = INK;
    to.lines.forEach((line, i) => fitted(g, line, W / 2, H * (few ? 0.52 + i * 0.19 : 0.42 + i * 0.155), H * (few ? (i ? 0.12 : 0.17) : i ? 0.1 : 0.15), W * 0.88));
    if (to.foot) { g.fillStyle = '#3f2f1a'; fitted(g, to.foot, W / 2, H * 0.89, H * 0.088, W * 0.9, 'italic 700'); }
    this.map.needsUpdate = true;
  }

  update(dt: number): void {
    this.turn += ((this.away ? 1 : 0) - this.turn) * (1 - Math.exp(-9 * dt));
    this.leaf.rotation.x = -this.lean; this.leaf.scale.y = Math.max(0.001, 1 - this.turn);
    this.leaf.visible = this.strip.visible = this.turn < 0.97; this.tab.group.visible = !this.leaf.visible;
  }
}

export class Sandglass {
  readonly group = new Group();
  private body = new Group();
  private above: Mesh;
  private below: Mesh;
  private stream: Mesh;
  private left = 0;
  private whole = 0;
  private roll = 0;

  constructor(mats: Materials) {
    const g = this.body, sand = mats.felt(0xd9a540), wood = mats.wood(PALETTE.mahogany, 0.9);
    this.body.position.y = 0.054; this.group.add(this.body);
    for (const y of [-0.05, 0.05]) add(g, new CylinderGeometry(0.03, 0.03, 0.008, 20), wood, { y });
    for (let i = 0; i < 3; i++) { const a = i * 2.094; add(g, new CylinderGeometry(0.0025, 0.0025, 0.1, 6), mats.brass, { x: Math.cos(a) * 0.026, z: Math.sin(a) * 0.026, cast: false }); }
    add(g, turned([[0.02, -0.046], [0.021, -0.024], [0.003, 0], [0.021, 0.024], [0.02, 0.046]], 20), glassware().crystal, { cast: false });
    this.below = add(g, turned([[0, 0], [0.018, 0], [0.012, 0.018], [0, 0.026]], 16), sand, { y: -0.045, cast: false });
    this.above = add(g, turned([[0, 0], [0.004, 0.003], [0.017, 0.025], [0, 0.025]], 16), sand, { y: 0.002, cast: false });
    this.stream = add(g, new CylinderGeometry(0.0007, 0.0007, 0.04, 5), sand, { y: -0.02, cast: false });
    this.group.userData.dynamic = true;
    this.update(0);
  }

  start(seconds: number): void { this.whole = this.left = seconds; if (seconds) this.roll = Math.PI; }
  get running(): boolean { return this.left > 0; }
  get late(): boolean { return this.running && this.left < 8; }

  update(dt: number): void {
    this.left = Math.max(0, this.left - dt);
    this.roll = Math.max(0, this.roll - dt * 5);
    this.body.rotation.z = this.roll;
    const k = this.whole ? this.left / this.whole : 0;
    this.above.scale.setScalar(Math.max(0.001, Math.cbrt(k)));
    this.below.scale.set(1, Math.max(0.05, 1 - k), 1);
    this.stream.visible = this.running && this.roll === 0;
  }
}

export function booklet(mats: Materials, says: string): Group {
  const g = new Group();
  add(g, rbox(0.12, 0.016, 0.165, 0.003), mats.leather(PALETTE.oxblood), { y: 0.008 });
  const map = drawn(400, 560, (c) => {
    c.fillStyle = '#5e141d'; c.fillRect(0, 0, 400, 560);
    c.strokeStyle = c.fillStyle = GOLD; c.lineWidth = 5; c.strokeRect(20, 20, 360, 520);
    c.textAlign = 'center'; c.font = `600 44px ${SERIF}`; c.fillText('HOW TO', 200, 200); c.fillText('PLAY', 200, 255);
    c.font = `italic 48px ${SERIF}`; c.fillText(says, 200, 370);
  });
  add(g, new PlaneGeometry(0.1, 0.14).rotateX(-Math.PI / 2), new MeshStandardMaterial({ roughness: 0.6, map }), { y: 0.0168, cast: false });
  return g;
}
