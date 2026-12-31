import { CanvasTexture, CylinderGeometry, Group, InstancedMesh, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, BufferAttribute, BufferGeometry, CircleGeometry, Color, MeshBasicMaterial, SphereGeometry, Path, Shape, ShapeGeometry, Vector2, type Material, type Vector3 } from 'three';
import { clamp, lerp, seeded, smoothstep } from '../core/math';
import { add, rbox, turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { MACHINE } from '../world/props/bandit';
import { drawFruit, drawStrip, STOP_TALL, STRIP_WIDE } from '../world/props/fruit';
import { CREAM, drawn, fitted, INK, Plate, WINE, type Engraving, type Saying } from '../world/props/signs';
import { PLACES, PRIZES, prizeOf, WAYS, ALL, KEEPS, STAKES, type Slots, type Stops } from './reels';

const { PI, sin, cos, exp, min, max } = Math, STEP = (PI * 2) / PLACES;
export const DOWN = 0.5, UP_AGAIN = 0.7, STOPS_AT = [1.5, 2.3, 3.1] as const, DONE = STOPS_AT[2] + 0.3;
const SWEEP = 1.42, REST = 0.1, IN_CUP = 60, MOST_COINS = 160, EACH = 0.055, POURS = 4.5, FALLS = 0.32, SPILLS = 0.6, LIES = 5;
export const CHEERS = [10, 7, 5, 3, 3, 2, 2] as const;
const COIN = 0.0122, PITCH = 0.0248, SHADE = 0.0222, BELLS = 5, COUNTS = 0xc21a26;

export function reelAt(from: number, stop: number, reel: number, t: number): number {
  const ends = STOPS_AT[reel], turns = 3 + reel * 2, to = stop * STEP, start = ((from % (PI * 2)) + PI * 2) % (PI * 2), way = ((to - start) % (PI * 2) + PI * 2) % (PI * 2) + turns * PI * 2;
  if (t >= ends) { const s = t - ends; return to + (s > 0.5 ? 0 : STEP * 0.3 * exp(-13 * s) * sin(38 * s)); }
  const soft = 0.25, u = max(0, t), gone = u < soft ? (u * u) / (2 * soft) : u - soft / 2;
  return to - way * (1 - gone / (ends - soft / 2));
}
export const spinning = (t: number, reel: number): boolean => t > 0.12 && t < STOPS_AT[reel] - 0.02;

function drum(): BufferGeometry {
  const { r, wide } = MACHINE.reel, n = 80, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * PI * 2, y = sin(a), z = cos(a); for (const s of [-1, 1]) { pos.push((s * wide) / 2, y * r, z * r); nor.push(0, y, z); uv.push((s + 1) / 2, i / n); } if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
  return g;
}

class Leaf {
  readonly mesh: Mesh;
  private canvas = document.createElement('canvas');
  private map: CanvasTexture;
  private said = '';
  constructor(w: number, h: number, dots: number, glows: number) {
    this.canvas.width = Math.round(w * dots); this.canvas.height = Math.round(h * dots);
    this.map = new CanvasTexture(this.canvas); this.map.colorSpace = SRGBColorSpace; this.map.anisotropy = 8;
    this.mesh = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: this.map, roughness: 0.7, emissive: 0xffffff, emissiveMap: this.map, emissiveIntensity: glows }));
    this.mesh.receiveShadow = true;
  }
  write(all: string, paint: (g: CanvasRenderingContext2D, W: number, H: number) => void): void {
    if (all === this.said) return;
    this.said = all; paint(this.canvas.getContext('2d')!, this.canvas.width, this.canvas.height); this.map.needsUpdate = true;
  }
}

const KEYS = [{ x: 0.19, z: 0, h: 0.087 }, { x: -0.19, z: -0.0225, h: 0.042 }, { x: -0.19, z: 0.0225, h: 0.042 }] as const;
export type Tone = 'win' | 'lose' | '';
const ONE_IN = Math.round(ALL / WAYS.reduce((a, b) => a + b, 0)), GIVES = Math.round(100 - KEEPS * 100);

function minted(): CanvasTexture {
  return drawn(128, 128, (g) => {
    g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#6f6f6f'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 52, 0, PI * 2); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 56, 0, PI * 2); g.stroke();
    g.fillStyle = '#5c5c5c'; g.beginPath(); g.arc(60, 64, 30, 0.5, PI * 2 - 0.5); g.arc(74, 64, 24, PI * 2 - 0.95, 0.95, true); g.closePath(); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(88, 64, 6, 0, PI * 2); g.fill();
  });
}
export function lampsAt(): { x: number; y: number }[] {
  const half = MACHINE.w / 2, rise = MACHINE.h - MACHINE.shoulder, R = (half * half + rise * rise) / (2 * rise), cy = MACHINE.h - R, most = Math.asin(half / R) * 0.95, r = R - 0.0125, out: { x: number; y: number }[] = [];
  for (let k = 0; k < 13; k++) out.push({ x: -(half - 0.0065), y: 0.05 + (k / 12) * (MACHINE.shoulder - 0.075) });
  for (let k = 0; k < 19; k++) { const a = -most + (k / 18) * most * 2; out.push({ x: sin(a) * r, y: cy + cos(a) * r }); }
  for (let k = 12; k >= 0; k--) out.push({ x: half - 0.0065, y: 0.05 + (k / 12) * (MACHINE.shoulder - 0.075) });
  return out;
}

export class BanditView {
  readonly group = new Group();
  onStop: ((reel: number) => void) | null = null;
  onCoins: ((n: number) => void) | null = null;
  onDone: ((prize: number, back: number) => void) | null = null;
  onFeed: (() => void) | null = null;
  onPull: (() => void) | null = null;
  onWhirl: ((reels: number, since: number) => void) | null = null;
  onJackpot: ((on: boolean, since: number) => void) | null = null;
  beckons = false;
  private machine = new Group();
  private reels: Mesh[];
  private sharp: MeshPhysicalMaterial[];
  private smeared: Material[];
  private from = [0, 0, 0];
  private stops: Stops;
  private t = Infinity;
  private pulled = -1;
  private wanted = false;
  private due: { stops: Stops; stake: number; back: number } | null = null;
  private stake: number = STAKES[0];
  private back = 0;
  private arm = new Group();
  private knob = new Object3D();
  private card: Leaf;
  private awards: Leaf;
  private moon: MeshStandardMaterial;
  private coins: InstancedMesh;
  private gold: Material;
  private ball: MeshPhysicalMaterial;
  private lamps: InstancedMesh;
  private bets: InstancedMesh;
  private hoard: InstancedMesh;
  private fed = 0;
  private cheer = 0;
  private each = EACH;
  private drained = 0;
  private lit = '';
  readonly rows: MeshBasicMaterial[];
  private tint = new Color();
  private poured = 0;
  private paid = Infinity;
  private spots: { x: number; y: number; z: number; a: number; b: number; out: boolean }[];
  private plates: Plate[];
  private kit = new Group();
  private won = -1;
  private clock = 0;
  private one = new Object3D();

  constructor(mats: Materials, at: { x: number; z: number; yaw: number }, first: Stops) {
    this.stops = [...first];
    this.group.userData.dynamic = true; this.machine.userData.dynamic = true;
    this.group.position.set(at.x, MACHINE.base, at.z); this.group.rotation.y = at.yaw; this.group.add(this.machine);
    const { reel, d: F, lever, card, awards } = MACHINE, shape = drum(), H = PLACES * STOP_TALL;
    const paper = (map: CanvasTexture): MeshPhysicalMaterial => new MeshPhysicalMaterial({ map, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.3, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 });
    const strips = [0, 1, 2].map((i) => drawn(STRIP_WIDE, H, (g) => drawStrip(g, i)));
    this.sharp = strips.map(paper);
    this.smeared = strips.map((_, i) => paper(drawn(STRIP_WIDE / 2, H / 4, (g, w, h) => { const strip = document.createElement('canvas'); strip.width = STRIP_WIDE; strip.height = H; drawStrip(strip.getContext('2d')!, i); for (let k = 0; k < 14; k++) { g.globalAlpha = 1 / (k + 1); for (const wrap of [-h, 0, h]) g.drawImage(strip, 0, wrap + (k - 7) * 9, w, h); } strip.width = strip.height = 0; })));
    this.reels = [0, 1, 2].map((i) => { const m = new Mesh(shape, this.sharp[i]); m.position.set((i - 1) * reel.apart, reel.y, F - 0.022 - reel.r); m.rotation.x = this.stops[i] * STEP; m.receiveShadow = true; this.machine.add(m); return m; });

    this.ball = new MeshPhysicalMaterial({ color: 0x9c1020, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.4, emissive: 0xff2a1a, emissiveIntensity: 0 });
    this.arm.position.set(lever.x, lever.y, lever.z); this.machine.add(this.arm);
    const steel = new MeshStandardMaterial({ color: 0xc4beb0, metalness: 1, roughness: 0.28, envMapIntensity: 3 });
    add(this.arm, turned([[0, -0.03], [0.02, -0.024], [0.022, 0], [0.013, 0.022], [0.0095, 0.05], [0.0075, lever.long - 0.02], [0.011, lever.long - 0.018], [0.011, lever.long - 0.01], [0, lever.long - 0.01]], 20), steel);
    add(this.arm, new CylinderGeometry(0.021, 0.021, 0.026, 24).rotateZ(PI / 2), mats.brass);
    add(this.arm, turned([[0, -0.021], [0.013, -0.018], [0.021, -0.009], [0.0235, 0.003], [0.02, 0.014], [0.011, 0.022], [0, 0.0245]], 28), this.ball, { y: lever.long + 0.006 });
    this.knob.position.y = lever.long + 0.006; this.arm.add(this.knob); this.arm.rotation.x = REST;

    this.card = new Leaf(card.w, card.h, 4400, 0.32); this.card.mesh.position.set(0, card.y, F + 0.001);
    this.awards = new Leaf(awards.w, awards.h, 4400, 0.32); this.awards.mesh.position.set(0, awards.y, F + 0.001);
    const face = drawn(420, 420, (g) => { g.fillStyle = '#0a1430'; g.fillRect(0, 0, 420, 420); drawFruit(g, 'moon', 206, 210, 415); });
    this.moon = new MeshStandardMaterial({ map: face, roughness: 0.4, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.45 });
    const lamp = new Mesh(new CircleGeometry(0.043, 40), this.moon); lamp.position.set(0, MACHINE.moon, F + 0.0025);
    this.machine.add(this.card.mesh, this.awards.mesh, lamp);

    const mint = minted();
    this.gold = new MeshStandardMaterial({ map: mint, color: 0xf0b63e, metalness: 0.85, roughness: 0.3, envMapIntensity: 3, emissive: 0x4a2c00, emissiveIntensity: 0.5 });
    const coin = new CylinderGeometry(0.0135, 0.0135, 0.0022, 20), upright = new CylinderGeometry(COIN, COIN, 0.0026, 28).rotateX(PI / 2);
    this.coins = new InstancedMesh(coin, this.gold, MOST_COINS); this.coins.count = 0; this.coins.frustumCulled = false; this.coins.castShadow = true; this.group.add(this.coins);
    const r = seeded(21);
    this.spots = Array.from({ length: MOST_COINS }, (_, i) => {
      const a = i * 2.4, lie = (r() - 0.5) * 0.45, tip = (r() - 0.5) * 0.45;
      if (i < IN_CUP) { const d = Math.sqrt(r()) * lerp(0.058, 0.024, i / IN_CUP); return { x: cos(a) * d, y: MACHINE.cup.y + 0.004 + (i / IN_CUP) * 0.042 + r() * 0.002, z: MACHINE.cup.z + sin(a) * d * 0.55, a: lie, b: tip, out: false }; }
      const side = i % 2 ? 1 : -1, near = i < IN_CUP + 26;
      return near ? { x: side * lerp(0.1, 0.33, r()), y: 0.0015 + r() * 0.002, z: lerp(0.4, MACHINE.stand - 0.02, r()), a: 0.02, b: 0.02, out: true } : { x: side * lerp(0.05, 0.62, r()), y: 0.002 + r() * 0.003 - MACHINE.base, z: MACHINE.stand + lerp(0.03, 0.5, r()), a: 0.03, b: 0.02, out: true };
    });

    const { tube } = MACHINE;
    this.bets = new InstancedMesh(upright, this.gold, 12); this.bets.position.set(tube.x, reel.y, F - 0.02); this.bets.frustumCulled = false;
    this.hoard = new InstancedMesh(upright, this.gold, 24); this.hoard.position.set(-tube.x, reel.y, F - 0.024); this.hoard.frustumCulled = false;
    this.machine.add(this.bets, this.hoard); this.feed(0); this.heap();
    const dim = new MeshBasicMaterial({ color: 0x060309, transparent: true, opacity: 0.5, depthWrite: false }), pane = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.07, envMapIntensity: 3, depthWrite: false });
    const flat = (w: number, h: number, look: Material, x: number, y: number, z: number): void => { const m = new Mesh(new PlaneGeometry(w, h), look); m.position.set(x, y, z); this.machine.add(m); };
    for (const k of [-1, 0, 1]) { const tall = reel.tall / 2 - SHADE; for (const s of [-1, 1]) flat(reel.wide, tall, dim, k * reel.apart, reel.y + s * (SHADE + tall / 2), F - 0.012); flat(reel.wide, reel.tall, pane, k * reel.apart, reel.y, F - 0.004); }
    for (const s of [-1, 1]) flat(tube.w, tube.h, pane, s * tube.x, reel.y, F - 0.004);
    this.rows = [0, 1, 2].map((i) => {
      const w = reel.wide / 2 - 0.0012, h = SHADE + 0.0008, edge = 0.0024, line = new Shape([[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new Vector2(x, y)));
      line.holes.push(new Path([[-w + edge, -h + edge], [-w + edge, h - edge], [w - edge, h - edge], [w - edge, -h + edge]].map(([x, y]) => new Vector2(x, y))));
      const m = new Mesh(new ShapeGeometry(line), new MeshBasicMaterial({ color: COUNTS })); m.position.set((i - 1) * reel.apart, reel.y, F - 0.003); this.machine.add(m); return m.material;
    });
    const bulbs = lampsAt();
    this.lamps = new InstancedMesh(new SphereGeometry(0.0047, 12, 8), new MeshBasicMaterial({ color: 0xffffff }), bulbs.length); this.lamps.frustumCulled = false; this.machine.add(this.lamps);
    bulbs.forEach(({ x, y }, i) => { this.one.position.set(x, y, F + 0.0035); this.one.rotation.set(0, 0, 0); this.one.scale.setScalar(1); this.one.updateMatrix(); this.lamps.setMatrixAt(i, this.one.matrix); });
    this.shine();

    this.kit.position.set(0, 0.03, MACHINE.stand - 0.06); this.kit.rotation.x = 0.5; this.kit.visible = false; this.group.add(this.kit);
    for (const s of [-1, 1]) add(this.kit, rbox(0.196, 0.008, 0.096, 0.003), mats.wood(0x3a1c12, 0.5), { x: s * 0.19, y: -0.005 });
    this.plates = KEYS.map(({ x, z, h }) => { const p = new Plate(0.186, h); p.group.position.set(x, 0.001, z); this.kit.add(p.group); return p; });
    this.tell(null); this.lists(STAKES[0]);
  }

  get busy(): boolean { return this.t < DONE || this.due !== null || this.wanted; }
  get turning(): boolean { return this.t < DONE; }
  get stuck(): boolean { return this.wanted && !this.due && this.down >= 1; }
  private down = 0;

  hand(out: Vector3): Vector3 { return this.knob.getWorldPosition(out); }
  get gripping(): boolean { return this.wanted || this.due !== null || this.down > 0.02 && this.t < 0.35; }

  start(stake: number): void { if (!this.busy) { this.wanted = true; this.puts(stake); } }
  private puts(stake: number): void { this.fed = STAKES.indexOf(stake as 1) + 1; this.onPull?.(); this.onFeed?.(); }
  letGo(): void { this.wanted = false; }

  show(m: Slots): void {
    if (this.pulled < 0 || m.pull < this.pulled) { this.pulled = m.pull; if (!this.turning) { this.stops = [...m.stops]; this.reels.forEach((r, i) => { r.rotation.x = this.stops[i] * STEP; }); } return; }
    if (m.pull === this.pulled) return;
    this.pulled = m.pull;
    if (this.turning) this.finish();
    const [s] = m.sides;
    this.due = { stops: [...m.stops], stake: s?.bet ?? STAKES[0], back: s?.back ?? 0 }; if (!this.wanted) this.puts(this.due.stake); this.wanted = true;
  }

  private finish(): void { this.t = DONE; this.reels.forEach((r, i) => { r.rotation.x = this.stops[i] * STEP; r.material = this.sharp[i]; }); this.settle(); }
  private settle(): void {
    const prize = prizeOf(this.stops);
    this.won = this.back > 0 ? prize : -1; this.lists(this.stake);
    if (this.won >= 0) { this.paid = 0; this.poured = 0; this.coins.count = 0; this.each = min(EACH, POURS / this.many); this.cheer = CHEERS[prize]; }
    this.onDone?.(prize, this.back);
  }

  private get belled(): boolean { return this.won >= 0 && this.won < BELLS; }
  private get many(): number { return clamp(Math.round(min(this.back, 20) + max(0, this.back - 20) / 10), 1, MOST_COINS); }

  lists(stake: number): void {
    if (!this.turning || this.won < 0) this.awards.write(`${stake}:${this.won}`, (g, W, H) => {
      g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.strokeStyle = WINE; g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = WINE; fitted(g, 'YOU WIN', W / 2, 62, 74, W * 0.5);
      g.fillStyle = INK; fitted(g, `About 1 pull in ${ONE_IN} wins. Of every 100 put in, ${GIVES} come back.`, W / 2, H - 46, 42, W * 0.9, 'italic 700');
      PRIZES.forEach((p, i) => {
        const col = i < 4 ? 0 : 1, row = i < 4 ? i : i - 4, x = 34 + col * (W / 2 - 14), y = 172 + row * 138 + (col ? 60 : 0), wide = W / 2 - 54;
        if (i === this.won) { g.fillStyle = '#f0c14b'; g.beginPath(); g.roundRect(x - 2, y - 66, wide + 4, 132, 14); g.fill(); g.strokeStyle = WINE; g.lineWidth = 6; g.stroke(); }
        p.row.forEach((f, k) => {
          const cx = x + 68 + k * 126;
          if (f) return drawFruit(g, f, cx, y, f === 'bar' ? 112 : 132);
          g.save(); g.setLineDash([13, 11]); g.lineWidth = 5; g.strokeStyle = 'rgba(36, 21, 14, 0.65)'; g.beginPath(); g.roundRect(cx - 47, y - 47, 94, 94, 14); g.stroke(); g.restore();
        });
        g.textAlign = 'right'; g.fillStyle = i === this.won ? WINE : INK; fitted(g, (p.times * stake).toLocaleString('en'), x + wide - 14, y + 4, 118, wide - 60 - p.row.length * 126); g.textAlign = 'center';
      });
    });
  }
  tell(to: Saying | null, tone: Tone = ''): void {
    const s = to ?? { head: 'Sit down and play', lines: [] };
    this.card.write(JSON.stringify([s, tone]), (g, W, H) => {
      g.fillStyle = tone === 'win' ? '#1d6b35' : CREAM; g.fillRect(0, 0, W, H); g.strokeStyle = WINE; g.lineWidth = 5; g.strokeRect(12, 12, W - 24, H - 24);
      g.textAlign = 'center'; g.textBaseline = 'middle'; const all = s.foot ? [...s.lines, s.foot] : s.lines, n = all.length;
      g.fillStyle = tone === 'win' ? '#ffe9a8' : tone === 'lose' ? '#a3161f' : WINE; fitted(g, s.head, W / 2, H * (n > 2 ? 0.21 : n ? 0.4 : 0.52), H * (n > 2 ? 0.24 : 0.46), W * 0.92); g.fillStyle = tone === 'win' ? CREAM : INK;
      all.forEach((l, i) => fitted(g, l, W / 2, H * (n > 2 ? 0.44 + (i * 0.42) / (n - 1) : n > 1 ? 0.68 + i * 0.18 : 0.78), H * (n > 2 ? 0.15 : 0.2), W * 0.9));
    });
  }
  say(to: Saying | null, plates: readonly (Engraving | null)[], tone: Tone = ''): void { this.kit.visible = to !== null; this.tell(to, tone); this.plates.forEach((p, i) => p.say(plates[i] ?? null)); }

  pick(from: Vector3, way: Vector3): 'lever' | number | null {
    const o = this.group.worldToLocal(this.at.copy(from)), d = this.dir.copy(from).add(way); this.group.worldToLocal(d).sub(o);
    const turned = this.kit.rotation.x, c = cos(turned), s = sin(turned), oy = o.y - this.kit.position.y, oz = o.z - this.kit.position.z, h = oy * c - oz * -s, dh = d.y * c - d.z * -s, k = -h / dh;
    if (this.kit.visible && k > 0) { const x = o.x + d.x * k, z = (oz + d.z * k) * c - (oy + d.y * k) * s, i = this.plates.findIndex((p, j) => p.group.visible && Math.abs(p.group.position.x - x) < 0.093 && Math.abs(p.group.position.z - z) < KEYS[j].h / 2); if (i >= 0) return i; }
    this.hand(this.tip); this.group.worldToLocal(this.tip).sub(o);
    const along = this.tip.dot(d) / d.lengthSq(), near = this.tip.distanceTo(this.dir.copy(d).multiplyScalar(along));
    return along > 0 && near < 0.045 ? 'lever' : null;
  }
  private at = new Object3D().position; private dir = new Object3D().position; private tip = new Object3D().position;

  update(dt: number): void {
    this.clock += dt; for (const p of this.plates) p.update(dt);
    if (this.wanted) {
      this.down = min(1, this.down + dt / DOWN);
      if (this.down >= 1 && this.due) { this.stops = this.due.stops; this.stake = this.due.stake; this.back = this.due.back; this.due = null; this.wanted = false; this.from = this.reels.map((r) => r.rotation.x); this.t = 0; this.won = -1; this.paid = Infinity; this.coins.count = 0; this.cheer = 0; this.lists(this.stake); }
    } else this.down = max(0, this.down - dt / UP_AGAIN);
    const eased = this.wanted ? smoothstep(0, 1, this.down) : this.down * this.down * (3 - 2 * this.down) - 0.05 * sin(this.down * PI * 3) * (1 - this.down);
    this.arm.rotation.x = lerp(REST, SWEEP, eased);
    if (this.turning) {
      const was = this.t; this.t += dt;
      this.reels.forEach((r, i) => { r.rotation.x = reelAt(this.from[i], this.stops[i], i, this.t); r.material = spinning(this.t, i) ? this.smeared[i] : this.sharp[i]; if (was < STOPS_AT[i] && this.t >= STOPS_AT[i]) this.onStop?.(i); });
      if (this.t >= DONE) this.finish();
    }
    this.pour(dt);
    if (this.fed > 0) this.feed((this.fed = max(0, this.fed - (dt * 5) / DOWN / 2)));
    this.cheer = max(0, this.cheer - dt);
    this.onWhirl?.(this.turning ? STOPS_AT.filter((at) => at > this.t).length : 0, this.t);
    this.onJackpot?.(this.belled && this.cheer > 0, CHEERS[max(0, this.won)] - this.cheer);
    const wins = this.won >= 0 && this.cheer > 0, beat = 0.5 + 0.5 * sin(this.clock * 11);
    this.sharp.forEach((m, i) => { m.emissiveIntensity = wins && PRIZES[this.won].row[i] ? 0.45 + 0.75 * beat : 0.42; });
    this.rows.forEach((m, i) => { if (this.won >= 0 && this.cheer > 0 && PRIZES[this.won].row[i]) m.color.setRGB(1, 0.62, 0.08).multiplyScalar(0.9 + 0.4 * beat); else m.color.setHex(COUNTS); });
    this.ball.emissiveIntensity = this.beckons && !this.busy ? 0.35 + 0.35 * sin(this.clock * 4) : 0;
    const empty = this.won === 0 && this.cheer > 0 ? 1 : 0;
    if (Math.abs(empty - this.drained) > 0.001) { this.drained += (empty - this.drained) * (1 - exp(-1.6 * dt)); this.heap(); }
    this.shine();
    const glow = this.won < 0 ? 0.45 : wins ? 1 + 0.6 * beat : 0.7;
    this.moon.emissiveIntensity += (glow - this.moon.emissiveIntensity) * (1 - exp(-10 * dt));
  }
  private set(on: InstancedMesh, i: number, x: number, y: number, z: number, turn = 0): void { this.one.position.set(x, y, z); this.one.rotation.set(0, 0, turn); this.one.scale.setScalar(1); this.one.updateMatrix(); on.setMatrixAt(i, this.one.matrix); }
  private feed(left: number): void { for (let k = 0; k < 12; k++) this.set(this.bets, k, 0, (k - 5 + (left % 1)) * PITCH, k % 2 ? 0.001 : 0); this.bets.instanceMatrix.needsUpdate = true; }
  private heap(): void { const r = seeded(8); for (let k = 0; k < 24; k++) this.set(this.hoard, k, (r() - 0.5) * 0.02, -0.062 + (k / 23) * 0.118 - this.drained * 0.15, (k % 3) * 0.003, r() * PI * 2); this.hoard.instanceMatrix.needsUpdate = true; }
  private shine(): void {
    const n = this.lamps.count, wins = this.won >= 0 && this.cheer > 0, step = Math.floor(this.clock * (wins ? 9 : this.turning ? 14 : 1.6)), now = `${step}:${wins}:${this.turning}`;
    if (now === this.lit) return;
    this.lit = now;
    for (let i = 0; i < n; i++) { const on = wins ? (i + step) % 2 === 0 : (this.turning ? i + step : i - step + 3e6) % 3 === 0; this.lamps.setColorAt(i, this.tint.setRGB(1, 0.72, 0.34).multiplyScalar(on ? (wins ? 2.4 : 1.5) : 0.28)); }
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }
  private pour(dt: number): void {
    if (this.paid === Infinity) return;
    this.paid += dt;
    const n = this.many, out = min(n, Math.floor(this.paid / this.each) + 1), over = n * this.each + LIES, home = smoothstep(over, over + 0.5, this.paid);
    if (out > this.poured) { if (!this.belled && (this.poured === 0 || Math.floor(out / 5) > Math.floor(this.poured / 5))) this.onCoins?.(out); this.poured = out; }
    for (let i = 0; i < out; i++) {
      const s = this.spots[i], u = clamp((this.paid - i * this.each) / (s.out ? SPILLS : FALLS), 0, 1), fall = u * u, spin = (1 - u) * 9;
      this.one.position.set(s.x * u, lerp(0.085, s.y, fall) + (s.out ? 0.5 * u * (1 - u) * 0.6 : 0) + 0.1 * home, lerp(MACHINE.d - 0.03, s.z, s.out ? u : min(1, u * 1.3))); this.one.rotation.set(s.a + spin, 0, s.b + spin * 0.6); this.one.scale.setScalar(max(0.001, 1 - home)); this.one.updateMatrix(); this.coins.setMatrixAt(i, this.one.matrix);
    }
    this.coins.count = home >= 1 ? 0 : out; this.coins.instanceMatrix.needsUpdate = true;
    if (home >= 1) this.paid = Infinity;
  }
}
