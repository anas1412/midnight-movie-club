import { CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, Shape, ShapeGeometry, Vector3, type BufferGeometry } from 'three';
import { clamp, damp, lerp } from '../core/math';
import { turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { GAMES } from '../world/layout';
import { chalk, DARTS, type Slate } from '../world/props/dartboard';
import { RINGS, SECTORS } from './board';
import { FINE, type Bed, type Dart } from './legs';

export const FLIES = 0.3, FLIGHTS = [0xb8322c, 0x2f6fb5] as const;
const POINT = 0.03, LONG = 0.15, DEEP = 0.012, STEP = Math.PI / 10, BLUE = 0x1f86ff, FORWARD = new Vector3(0, 0, -1), { sin, cos, PI, hypot } = Math;

export interface Chalked { head: string; about: string; sides: { name: string; left: string; note: string; on: boolean }[]; visit: string; news: string; advice: string; keys: { keys: string; says: string; lit: boolean }[]; foot: string }

function ring(b: Bed): BufferGeometry {
  if (b.n === 25) return b.times === 2 ? new RingGeometry(0, RINGS.bull, 32) : new RingGeometry(RINGS.bull, RINGS.outer, 40);
  const [from, to] = b.times === 3 ? RINGS.treble : b.times === 2 ? RINGS.double : [RINGS.treble[1], RINGS.double[0]];
  return new RingGeometry(from, to, 16, 1, PI / 2 - SECTORS.indexOf(b.n as 20) * STEP - STEP / 2, STEP);
}

export class DartsView {
  readonly group = new Group();
  aim: { x: number; y: number; steady: number } | null = null;
  target: Bed | null = null;
  onStuck: ((x: number, y: number) => void) | null = null;
  private darts: Group[][] = [];
  private stuck: { x: number; y: number }[] = [];
  private side = 0;
  private flying: { dart: Group; from: Vector3; to: Dart; t: number }[] = [];
  private landing = 0;
  private lit: Mesh;
  private litAs = '';
  private slice: Mesh;
  private dot: Mesh;
  private circle: Mesh;
  private clock = 0;
  private spot = new Vector3();
  private way = new Vector3();
  private turn = new Quaternion();

  constructor(mats: Materials) {
    this.group.userData.dynamic = true;
    const barrel = turned([[0, 0], [0.0011, 0.001], [0.0012, POINT], [0.0032, POINT + 0.004], [0.0038, POINT + 0.02], [0.0036, POINT + 0.045], [0.0022, POINT + 0.052], [0.002, LONG - 0.03]], 12).rotateX(-PI / 2);
    const shape = new Shape([[0.0015, 0.108], [0.019, 0.12], [0.02, 0.142], [0.0015, LONG]].map(([x, y]) => ({ x, y })) as never), fin = new ShapeGeometry(shape).rotateX(-PI / 2);
    this.darts = FLIGHTS.map((colour) => {
      const look = mats.felt(colour).clone(); look.side = DoubleSide;
      return [0, 1, 2].map(() => {
        const g = new Group(), body = new Mesh(barrel, mats.brass);
        body.scale.z = -1; body.castShadow = true; g.add(body);
        for (let i = 0; i < 4; i++) { const f = new Mesh(fin, look); f.scale.z = -1; f.rotation.z = (i * PI) / 2 + PI / 4; f.castShadow = true; g.add(f); }
        g.visible = false; this.group.add(g);
        return g;
      });
    });
    const glow = (color: number, opacity: number): MeshBasicMaterial => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const onBoard = (m: Mesh, order: number): Mesh => { m.renderOrder = order; m.visible = false; this.board.add(m); return m; };
    this.slice = onBoard(new Mesh(new RingGeometry(RINGS.outer, RINGS.double[1], 16, 1, PI / 2 - STEP / 2, STEP), glow(BLUE, 0.38)), 2);
    this.lit = onBoard(new Mesh(new RingGeometry(0, 1), glow(BLUE, 0.9)), 3);
    this.circle = onBoard(new Mesh(new RingGeometry(0.62, 1.08, 48), glow(0x0b0806, 0.75)), 4);
    const bright = new Mesh(new RingGeometry(0.72, 0.98, 48), glow(0xfff0c0, 1)); bright.renderOrder = 5; bright.position.z = 0.0002; this.circle.add(bright);
    this.dot = onBoard(new Mesh(new CircleGeometry(0.0022, 16), glow(0xffffff, 1)), 6);
    this.board.position.set(DARTS.x, DARTS.y, GAMES.z1); this.board.rotation.y = PI;
    this.group.add(this.board);
  }
  private board = new Group();

  get busy(): boolean { return this.flying.length > 0; }
  world(d: Dart, out: Vector3): Vector3 {
    const x = d.x / FINE, y = d.y / FINE;
    return out.set(DARTS.x - x, DARTS.y + y, GAMES.z1 - (hypot(x, y) > RINGS.edge ? 0.05 : DARTS.face));
  }

  show(side: number, darts: readonly Dart[]): void {
    if (side !== this.side) { this.side = side; this.stuck = []; this.flying = []; this.landing = 0; }
    this.stuck = darts.slice(0, darts.length - this.flying.length).map((d) => ({ ...d }));
    if (darts.length < this.stuck.length + this.flying.length) { this.flying = this.flying.slice(0, darts.length); }
  }
  fly(side: number, from: Vector3, to: Dart, wait = 0): void {
    if (side !== this.side) this.show(side, []);
    const at = this.stuck.length + this.flying.length, dart = this.darts[side][at];
    if (dart) this.flying.push({ dart, from: from.clone(), to, t: -wait / FLIES });
  }
  carry(from: Vector3): void { for (const f of this.flying) if (f.t < 0) f.from.copy(from); }

  private put(g: Group, tip: Vector3, way: Vector3): void {
    g.visible = true; g.position.copy(tip).addScaledVector(way, DEEP); g.quaternion.copy(this.turn.setFromUnitVectors(FORWARD, way));
  }
  hold(side: number, i: number, tip: Vector3, way: Vector3): void {
    const g = this.darts[side][i];
    if (i < 3 && !(side === this.side && i < this.stuck.length + this.flying.length)) this.put(g, tip, way);
  }

  update(dt: number): void {
    this.clock += dt;
    for (const set of this.darts) for (const g of set) g.visible = false;
    this.stuck.forEach((d, i) => { const h = sin(d.x * 0.37 + d.y * 0.91 + i * 2.1), v = cos(d.x * 0.53 - d.y * 0.29 + i); this.put(this.darts[this.side][i], this.world(d, this.spot), this.way.set(h * 0.07, -0.13 + v * 0.05, 1).normalize()); });
    for (const f of [...this.flying]) {
      f.t += dt / FLIES;
      const u = clamp(f.t, 0, 1), to = this.world(f.to, this.spot), dx = to.x - f.from.x, dy = to.y - f.from.y, dz = to.z - f.from.z, high = 0.055;
      this.way.set(dx, dy + high * 4 * (1 - 2 * u), dz).normalize();
      to.set(f.from.x + dx * u, f.from.y + dy * u + high * 4 * u * (1 - u), f.from.z + dz * u);
      this.put(f.dart, to, this.way);
      if (f.t >= 1) { this.flying.splice(this.flying.indexOf(f), 1); this.stuck.push({ ...f.to }); this.world(f.to, this.spot); this.onStuck?.(this.spot.x, this.spot.y); }
    }
    const { aim, target } = this;
    this.lit.visible = target !== null; this.slice.visible = target !== null && target.n !== 25;
    if (target) {
      const as = `${target.n}/${target.times}`;
      if (as !== this.litAs) { this.litAs = as; this.lit.geometry.dispose(); this.lit.geometry = ring(target); }
      this.lit.position.z = DARTS.face + 0.0014; this.slice.position.z = DARTS.face + 0.001; this.slice.rotation.z = -SECTORS.indexOf(target.n as 20) * STEP;
      (this.lit.material as MeshBasicMaterial).opacity = 0.82 + 0.18 * sin(this.clock * 4);
    }
    this.dot.visible = this.circle.visible = aim !== null;
    if (aim) {
      this.landing += ((aim.steady ? 1 : 0) - this.landing) * damp(8, dt);
      this.dot.position.set(aim.x, aim.y, DARTS.face + 0.0022); this.circle.position.copy(this.dot.position);
      this.circle.scale.setScalar(lerp(0.021, 0.0095, clamp(this.landing, 0, 1)));
    }
  }
}

export function chalkUp(slate: Slate, t: Chalked): void {
  slate.write((c, w) => {
    const pale = '#a9b0a6', gold = '#f0c674', white = '#f2eddd', line = (y: number): void => { c.strokeStyle = pale; c.lineWidth = 5; c.globalAlpha = 0.6; c.beginPath(); c.moveTo(70, y); c.lineTo(w - 70, y + 4); c.stroke(); c.globalAlpha = 1; };
    chalk(c, t.head, w / 2, 150, 130, gold); chalk(c, t.about, w / 2, 222, 52, pale);
    line(255);
    t.sides.forEach((s, i) => {
      const x = t.sides.length === 1 ? w / 2 : w * (0.27 + 0.46 * i), room = t.sides.length === 1 ? 900 : 460;
      chalk(c, s.name, x, 335, 66, s.on ? gold : pale, room); chalk(c, s.left, x, 530, 210, s.on ? white : pale, room); chalk(c, s.note, x, 600, 48, pale, room);
    });
    if (t.sides.length === 2) { c.strokeStyle = pale; c.lineWidth = 5; c.beginPath(); c.moveTo(w / 2, 285); c.lineTo(w / 2 + 3, 600); c.stroke(); }
    line(640);
    chalk(c, t.visit, w / 2, 755, 100, white);
    chalk(c, t.news, w / 2, 850, 62, gold); chalk(c, t.advice, w / 2, 945, 70, gold);
    line(995);
    t.keys.forEach((k, i) => {
      const y = 1080 + i * 78;
      c.globalAlpha = k.lit ? 1 : 0.35; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.font = '700 50px Georgia, serif';
      const wide = Math.max(70, c.measureText(k.keys).width + 34);
      c.strokeStyle = white; c.lineWidth = 4; c.strokeRect(80, y - 50, wide, 66); c.fillStyle = white; c.fillText(k.keys, 80 + (wide - c.measureText(k.keys).width) / 2, y);
      c.font = 'italic 600 54px Georgia, serif';
      const most = w - 80 - 110 - wide, width = c.measureText(k.says).width;
      if (width > most) c.font = `italic 600 ${Math.floor((54 * most) / width)}px Georgia, serif`;
      c.fillText(k.says, 110 + wide, y); c.globalAlpha = 1;
    });
    chalk(c, t.foot, w / 2, 1455, 48, pale);
  });
}
