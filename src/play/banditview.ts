import { CanvasTexture, CylinderGeometry, Group, InstancedMesh, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, BufferAttribute, BufferGeometry, CircleGeometry, type Material, type Vector3 } from 'three';
import { clamp, lerp, seeded, smoothstep } from '../core/math';
import { add, rbox, turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { MACHINE } from '../world/props/bandit';
import { drawFruit, drawStrip, STOP_TALL, STRIP_WIDE } from '../world/props/fruit';
import { CREAM, drawn, fitted, INK, Plate, WINE, type Engraving, type Saying } from '../world/props/signs';
import { PLACES, PRIZES, prizeOf, WAYS, ALL, type Slots, type Stops } from './reels';

const { PI, sin, cos, exp, min, max } = Math, STEP = (PI * 2) / PLACES;
export const DOWN = 0.5, UP_AGAIN = 0.7, STOPS_AT = [1.5, 2.3, 3.1] as const, DONE = STOPS_AT[2] + 0.3;
const SWEEP = 1.42, REST = -0.12, MOST_COINS = 60, EACH = 0.055, FALLS = 0.32, LIES = 5;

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

export const oddsOf = (prize: number): string => `1 in ${(ALL / WAYS[prize]).toLocaleString('en', { maximumFractionDigits: 1 })}`;

export class BanditView {
  readonly group = new Group();
  onLatch: (() => void) | null = null;
  onTurn: (() => void) | null = null;
  onStop: ((reel: number) => void) | null = null;
  onCoins: ((n: number) => void) | null = null;
  onDone: ((prize: number, back: number) => void) | null = null;
  private machine = new Group();
  private reels: Mesh[];
  private sharp: Material[];
  private smeared: Material[];
  private from = [0, 0, 0];
  private stops: Stops;
  private t = Infinity;
  private pulled = -1;
  private wanted = false;
  private due: { stops: Stops; stake: number; back: number } | null = null;
  private stake = 10;
  private back = 0;
  private arm = new Group();
  private knob = new Object3D();
  private card: Leaf;
  private awards: Leaf;
  private moon: MeshStandardMaterial;
  private coins: InstancedMesh;
  private gold: Material;
  private token: Material;
  private poured = 0;
  private paid = Infinity;
  private spots: { x: number; y: number; z: number; a: number; b: number }[];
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
    this.smeared = strips.map((s) => paper(drawn(STRIP_WIDE / 2, H / 4, (g, w, h) => { for (let k = 0; k < 14; k++) { g.globalAlpha = 1 / (k + 1); for (const wrap of [-h, 0, h]) g.drawImage(s.image as HTMLCanvasElement, 0, wrap + (k - 7) * 9, w, h); } })));
    this.reels = [0, 1, 2].map((i) => { const m = new Mesh(shape, this.sharp[i]); m.position.set((i - 1) * reel.apart, reel.y, F - 0.022 - reel.r); m.rotation.x = this.stops[i] * STEP; m.receiveShadow = true; this.machine.add(m); return m; });

    this.arm.position.set(lever.x, lever.y, lever.z); this.machine.add(this.arm);
    const steel = new MeshStandardMaterial({ color: 0xc4beb0, metalness: 1, roughness: 0.28, envMapIntensity: 3 });
    add(this.arm, turned([[0, -0.03], [0.02, -0.024], [0.022, 0], [0.013, 0.022], [0.0095, 0.05], [0.0075, lever.long - 0.02], [0.011, lever.long - 0.018], [0.011, lever.long - 0.01], [0, lever.long - 0.01]], 20), steel);
    add(this.arm, new CylinderGeometry(0.021, 0.021, 0.026, 24).rotateZ(PI / 2), mats.brass);
    add(this.arm, turned([[0, -0.021], [0.013, -0.018], [0.021, -0.009], [0.0235, 0.003], [0.02, 0.014], [0.011, 0.022], [0, 0.0245]], 28), new MeshPhysicalMaterial({ color: 0x7c0f1c, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.4 }), { y: lever.long + 0.006 });
    this.knob.position.y = lever.long + 0.006; this.arm.add(this.knob); this.arm.rotation.x = REST;

    this.card = new Leaf(card.w, card.h, 4400, 0.32); this.card.mesh.position.set(0, card.y, F + 0.001);
    this.awards = new Leaf(awards.w, awards.h, 4400, 0.32); this.awards.mesh.position.set(0, awards.y, F + 0.001);
    const face = drawn(420, 420, (g) => { g.fillStyle = '#0a1430'; g.fillRect(0, 0, 420, 420); drawFruit(g, 'moon', 206, 210, 415); });
    this.moon = new MeshStandardMaterial({ map: face, roughness: 0.4, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.45 });
    const lamp = new Mesh(new CircleGeometry(0.043, 40), this.moon); lamp.position.set(0, MACHINE.moon, F + 0.0025);
    this.machine.add(this.card.mesh, this.awards.mesh, lamp);

    this.gold = mats.brass; this.token = new MeshStandardMaterial({ color: 0xc9d2d6, metalness: 1, roughness: 0.32, envMapIntensity: 3 });
    this.coins = new InstancedMesh(new CylinderGeometry(0.0135, 0.0135, 0.0022, 18), this.token, MOST_COINS);
    this.coins.count = 0; this.coins.frustumCulled = false; this.coins.castShadow = true; this.group.add(this.coins);
    const r = seeded(21);
    this.spots = Array.from({ length: MOST_COINS }, (_, i) => { const a = i * 2.4, d = Math.sqrt(r()) * lerp(0.058, 0.024, i / MOST_COINS); return { x: cos(a) * d, y: MACHINE.cup.y + 0.004 + (i / MOST_COINS) * 0.042 + (r() * 0.002), z: MACHINE.cup.z + sin(a) * d * 0.55, a: (r() - 0.5) * 0.45, b: (r() - 0.5) * 0.45 }; });

    this.kit.position.set(0, 0.03, MACHINE.stand - 0.06); this.kit.rotation.x = 0.5; this.kit.visible = false; this.group.add(this.kit);
    for (const s of [-1, 1]) add(this.kit, rbox(0.196, 0.008, 0.096, 0.003), mats.wood(0x3a1c12, 0.5), { x: s * 0.19, y: -0.005 });
    this.plates = [[-0.19, -0.0225], [0.19, -0.0225], [-0.19, 0.0225], [0.19, 0.0225]].map(([x, z]) => { const p = new Plate(0.186, 0.042); p.group.position.set(x, 0.001, z); this.kit.add(p.group); return p; });
    this.tell(null); this.lists(10);
  }

  get busy(): boolean { return this.t < DONE || this.due !== null || this.wanted; }
  get turning(): boolean { return this.t < DONE; }
  get stuck(): boolean { return this.wanted && !this.due && this.down >= 1; }
  private down = 0;

  hand(out: Vector3): Vector3 { return this.knob.getWorldPosition(out); }
  get gripping(): boolean { return this.wanted || this.due !== null || this.down > 0.02 && this.t < 0.35; }

  start(): void { if (!this.busy) this.wanted = true; }
  letGo(): void { this.wanted = false; }

  show(m: Slots, coins: boolean): void {
    this.coins.material = coins ? this.gold : this.token;
    if (this.pulled < 0 || m.pull < this.pulled) { this.pulled = m.pull; if (!this.turning) { this.stops = [...m.stops]; this.reels.forEach((r, i) => { r.rotation.x = this.stops[i] * STEP; }); } return; }
    if (m.pull === this.pulled) return;
    this.pulled = m.pull;
    if (this.turning) this.finish();
    const [s] = m.sides;
    this.due = { stops: [...m.stops], stake: s?.bet ?? 10, back: s?.back ?? 0 }; this.wanted = true;
  }
  forget(): void { this.pulled = -1; this.wanted = false; this.due = null; }

  private finish(): void { this.t = DONE; this.reels.forEach((r, i) => { r.rotation.x = this.stops[i] * STEP; r.material = this.sharp[i]; }); this.settle(); }
  private settle(): void {
    const prize = prizeOf(this.stops);
    this.won = this.back > 0 ? prize : -1; this.lists(this.stake);
    if (this.back > 0) { this.paid = 0; this.poured = 0; this.coins.count = 0; }
    this.onDone?.(prize, this.back);
  }

  lists(stake: number): void {
    if (!this.turning || this.won < 0) this.awards.write(`${stake}:${this.won}`, (g, W, H) => {
      g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.strokeStyle = WINE; g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = WINE; fitted(g, `FOR ${stake} IN, THE MACHINE GIVES`, W / 2, 58, 56, W * 0.8);
      g.fillStyle = INK; fitted(g, 'All else, nothing. It keeps 4 in every 100.', W / 2, H - 48, 46, W * 0.86, 'italic 700');
      PRIZES.forEach((p, i) => {
        const col = i < 4 ? 0 : 1, row = i < 4 ? i : i - 4, x = 40 + col * (W / 2 - 14), y = 172 + row * 138 + (col ? 46 : 0), wide = W / 2 - 66;
        if (i === this.won) { g.fillStyle = '#f0c14b'; g.beginPath(); g.roundRect(x - 6, y - 66, wide + 12, 132, 14); g.fill(); g.strokeStyle = WINE; g.lineWidth = 5; g.stroke(); }
        p.row.forEach((f, k) => { if (f) drawFruit(g, f, x + 66 + k * 136, y, f === 'bar' ? 106 : 128); else { g.fillStyle = '#8a7352'; g.fillRect(x + 46 + k * 136, y - 3, 40, 6); } });
        g.textAlign = 'right'; g.fillStyle = INK; fitted(g, (p.times * stake).toLocaleString('en'), x + wide, y - 20, 84, 260); g.fillStyle = '#5d4526'; fitted(g, oddsOf(i), x + wide, y + 42, 44, 260, 'italic 700'); g.textAlign = 'center';
      });
    });
  }
  tell(to: Saying | null): void {
    const s = to ?? { head: 'Midnight Bell', lines: ['Three reels, twenty stops on each'] };
    this.card.write(JSON.stringify(s), (g, W, H) => {
      g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.strokeStyle = WINE; g.lineWidth = 5; g.strokeRect(12, 12, W - 24, H - 24);
      g.textAlign = 'center'; g.textBaseline = 'middle'; const all = s.foot ? [...s.lines, s.foot] : s.lines, n = all.length;
      g.fillStyle = WINE; fitted(g, s.head, W / 2, H * (n > 2 ? 0.21 : 0.32), H * (n > 2 ? 0.24 : 0.34), W * 0.9); g.fillStyle = INK;
      all.forEach((l, i) => fitted(g, l, W / 2, H * (n > 2 ? 0.44 + (i * 0.42) / (n - 1) : n > 1 ? 0.6 + i * 0.22 : 0.7), H * (n > 2 ? 0.15 : 0.19), W * 0.9));
    });
  }
  say(to: Saying | null, plates: readonly (Engraving | null)[]): void { this.kit.visible = to !== null; this.tell(to); this.plates.forEach((p, i) => p.say(plates[i] ?? null)); }

  pick(from: Vector3, way: Vector3): 'lever' | number | null {
    const o = this.group.worldToLocal(this.at.copy(from)), d = this.dir.copy(from).add(way); this.group.worldToLocal(d).sub(o);
    const turned = this.kit.rotation.x, c = cos(turned), s = sin(turned), oy = o.y - this.kit.position.y, oz = o.z - this.kit.position.z, h = oy * c - oz * -s, dh = d.y * c - d.z * -s, k = -h / dh;
    if (this.kit.visible && k > 0) { const x = o.x + d.x * k, z = (oz + d.z * k) * c - (oy + d.y * k) * s, i = this.plates.findIndex((p) => p.group.visible && Math.abs(p.group.position.x - x) < 0.093 && Math.abs(p.group.position.z - z) < 0.022); if (i >= 0) return i; }
    this.hand(this.tip); this.group.worldToLocal(this.tip).sub(o);
    const along = this.tip.dot(d) / d.lengthSq(), near = this.tip.distanceTo(this.dir.copy(d).multiplyScalar(along));
    return along > 0 && near < 0.045 ? 'lever' : null;
  }
  private at = new Object3D().position; private dir = new Object3D().position; private tip = new Object3D().position;

  update(dt: number): void {
    this.clock += dt;
    if (this.wanted) {
      const was = this.down; this.down = min(1, this.down + dt / DOWN);
      if (was < 1 && this.down >= 1) this.onLatch?.();
      if (this.down >= 1 && this.due) { this.stops = this.due.stops; this.stake = this.due.stake; this.back = this.due.back; this.due = null; this.wanted = false; this.from = this.reels.map((r) => r.rotation.x); this.t = 0; this.onTurn?.(); this.won = -1; this.paid = Infinity; this.coins.count = 0; this.lists(this.stake); }
    } else this.down = max(0, this.down - dt / UP_AGAIN);
    const eased = this.wanted ? smoothstep(0, 1, this.down) : this.down * this.down * (3 - 2 * this.down) - 0.05 * sin(this.down * PI * 3) * (1 - this.down);
    this.arm.rotation.x = lerp(REST, SWEEP, eased);
    if (this.turning) {
      const was = this.t; this.t += dt;
      this.reels.forEach((r, i) => { r.rotation.x = reelAt(this.from[i], this.stops[i], i, this.t); r.material = spinning(this.t, i) ? this.smeared[i] : this.sharp[i]; if (was < STOPS_AT[i] && this.t >= STOPS_AT[i]) this.onStop?.(i); });
      if (this.t >= DONE) this.finish();
    }
    this.pour(dt);
    const glow = this.won < 0 ? 0.45 : this.won < 3 ? 1.1 + 0.7 * sin(this.clock * 9) : 0.9;
    this.moon.emissiveIntensity += (glow - this.moon.emissiveIntensity) * (1 - exp(-10 * dt));
  }
  private pour(dt: number): void {
    if (this.paid === Infinity) return;
    this.paid += dt;
    const n = clamp(Math.round(this.back / 10), 1, MOST_COINS), out = min(n, Math.floor(this.paid / EACH) + 1), over = n * EACH + LIES, home = smoothstep(over, over + 0.5, this.paid);
    if (out > this.poured) { if (this.poured === 0 || Math.floor(out / 4) > Math.floor(this.poured / 4)) this.onCoins?.(out); this.poured = out; }
    for (let i = 0; i < out; i++) {
      const s = this.spots[i], u = clamp((this.paid - i * EACH) / FALLS, 0, 1), fall = u * u, spin = (1 - u) * 9;
      this.one.position.set(s.x * u, lerp(0.085, s.y, fall) + 0.1 * home, lerp(MACHINE.d - 0.03, s.z, min(1, u * 1.3)) + 0.12 * home); this.one.rotation.set(s.a + spin, 0, s.b + spin * 0.6); this.one.scale.setScalar(max(0.001, 1 - home)); this.one.updateMatrix(); this.coins.setMatrixAt(i, this.one.matrix);
    }
    this.coins.count = home >= 1 ? 0 : out; this.coins.instanceMatrix.needsUpdate = true;
    if (home >= 1) this.paid = Infinity;
  }
}
