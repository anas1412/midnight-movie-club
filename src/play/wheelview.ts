import { AdditiveBlending, Color, CylinderGeometry, Group, InstancedMesh, type Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { Placard, Plate, Sandglass, type Engraving, type Saying } from '../world/props/signs';
import { cellOf, CLOTH, WHEEL } from '../world/props/wheel-table';
import { CHIP, pocketOf, sand, sideOf, SPOTS, staked, type Wheel } from './wheel';
import { gilded } from './table';

export const LANDS = 8.2;
const TURNS = 11, TRACK = 0.372, POCKET = 0.206, TALL = 0.0045, MOST = 700, FLIES = 0.45, PAYS = 1.1, KEEPS = 1.4;
export const COLOURS = [0xb8322c, 0x2f6fb5, 0xd9a92b, 0x7a4aa5, 0x2f9a63, 0xd9713a] as const;
const FIFTY = 6, HUNDRED = 7;
const HOUSE = { x: 0.2, z: 0.4 };
const SHOWN = [...COLOURS, 0xe9dcc0, 0x18161a].map((c) => new Color(c)), GOLD = new Color(0xffc861);

export function ballAt(t: number, pocket: number, rotor: number): { x: number; y: number; z: number } {
  const u = clamp(t / LANDS, 0, 1), rest = (pocket / 37) * Math.PI * 2 - rotor, angle = rest + TURNS * Math.PI * 2 * (1 - u) ** 1.8;
  const fall = smoothstep(0.7, 0.88, u), r = lerp(TRACK, POCKET, fall), hop = u > 0.76 ? Math.abs(Math.sin((u - 0.76) * 46)) * 0.034 * (1 - u) / 0.24 : 0;
  return { x: WHEEL.bowl.x + Math.sin(angle) * r, y: lerp(0.066, 0.0145, fall) + hop, z: -Math.cos(angle) * r };
}
export function payout(worth: number, side: number): number[] {
  const out: number[] = [];
  for (const [kind, one] of [[HUNDRED, 100], [FIFTY, 50], [side, CHIP]]) while (worth >= one && out.length < 24) { out.push(kind); worth -= one; }
  return out;
}

interface Flier { kind: number; x: number; z: number; toX: number; toZ: number; y: number; t: number; wait: number; onto: string | null }
interface Pile { x: number; z: number; kinds: number[] }

export class WheelView {
  readonly group = new Group();
  who = -1;
  cursor = 0;
  onChips: (() => void) | null = null;
  onBall: ((what: 'roll' | 'land') => void) | null = null;
  onSettled: (() => void) | null = null;
  onGather: (() => void) | null = null;
  edge: (who: number) => number = () => 0;
  private wheel: Wheel | null = null;
  private t = -1;
  private speed = 0;
  private piles = new Map<string, Pile>();
  private fliers: Flier[] = [];
  private keeps = 0;
  private chips: InstancedMesh;
  private plain: Material;
  private gold: Material | null = null;
  private lit: InstancedMesh;
  private glow: number[] = Array.from({ length: 37 }, () => 0);
  private ball: Mesh;
  private marker: Mesh;
  private ring: Mesh;
  private kit = new Group();
  private placard: Placard;
  private plates: Plate[];
  private glass: Sandglass;
  private running = 0;
  private clock = 0;
  private one = new Object3D();
  private tint = new Color();

  constructor(mats: Materials, private rotor: Object3D, private rack: { show(numbers: readonly number[]): void }) {
    this.group.userData.dynamic = true;
    this.group.position.set(WHEEL.x, WHEEL.top, WHEEL.z);
    this.chips = new InstancedMesh(new CylinderGeometry(0.0165, 0.0165, TALL - 0.0003, 20), (this.plain = mats.felt(0xffffff)), MOST);
    this.chips.count = 0; this.chips.frustumCulled = false; this.chips.castShadow = true;
    for (let i = 0; i < MOST; i++) this.chips.setColorAt(i, SHOWN[0]);
    this.lit = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false }), 37);
    this.lit.frustumCulled = false; this.lit.renderOrder = 2;
    for (let n = 0; n < 37; n++) { const c = cellOf(n); this.one.position.set(c.x, 0.0012, c.z); this.one.scale.set(c.w - 0.006, 1, c.d - 0.006); this.one.updateMatrix(); this.lit.setMatrixAt(n, this.one.matrix); this.lit.setColorAt(n, this.tint.setScalar(0)); }
    this.one.scale.setScalar(1);
    this.ball = new Mesh(new SphereGeometry(0.0095, 20, 14), new MeshStandardMaterial({ color: 0xf6f0e2, roughness: 0.18 }));
    this.ball.castShadow = true;
    this.marker = new Mesh(turned([[0, 0], [0.017, 0], [0.018, 0.006], [0.007, 0.016], [0.006, 0.042], [0.011, 0.05], [0.009, 0.06], [0, 0.066]], 24), mats.brass);
    this.marker.castShadow = true; this.marker.visible = false;
    this.ring = new Mesh(new TorusGeometry(0.0215, 0.0026, 8, 36).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: GOLD }));
    this.placard = new Placard(mats, 0.5, 0.285, 0.5);
    this.placard.group.position.set(0, 0.001, -0.325);
    const wide = [0.33, 0.19, 0.22, 0.22, 0.25];
    let x = -wide.reduce((a, b) => a + b + 0.012, -0.012) / 2;
    this.plates = wide.map((w) => { const p = new Plate(w, 0.066); p.group.position.set(x + w / 2, 0.0025, -0.25); x += w + 0.012; this.kit.add(p.group); return p; });
    this.wide = wide;
    this.kit.position.x = CLOTH.zero - CLOTH.column * 6; this.kit.rotation.y = Math.PI; this.kit.visible = false;
    this.kit.add(this.placard.group);
    this.glass = new Sandglass(mats); this.glass.group.position.set(0.13, 0, 0.385); this.glass.group.scale.setScalar(1.25);
    this.group.add(this.chips, this.lit, this.ball, this.marker, this.ring, this.kit, this.glass.group);
    this.ball.visible = false; this.ring.visible = false;
  }
  private wide: number[];

  get rolling(): boolean { return this.t >= 0 && this.t < LANDS; }
  get spinning(): boolean { return this.t >= 0 && !!this.wheel?.rolling; }
  get landed(): boolean { return this.t >= LANDS; }
  fold(): void { this.placard.shut = !this.placard.shut; }

  plateAt(x: number, z: number): number {
    if (!this.kit.visible) return -1;
    const kx = this.kit.position.x - x, kz = -z;
    return this.plates.findIndex((p, i) => p.group.visible && Math.abs(p.group.position.x - kx) < this.wide[i] / 2 && Math.abs(p.group.position.z - kz) < 0.033);
  }

  mint(on: boolean): void { this.chips.material = on ? (this.gold ??= gilded()) : this.plain; }
  say(saying: Saying | null, plates: readonly (Engraving | null)[]): void {
    this.kit.visible = saying !== null;
    if (!saying) return;
    this.placard.say(saying);
    this.plates.forEach((p, i) => p.say(plates[i] ?? null));
  }

  private bettors(spot: number): number[] { return this.wheel!.sides.flatMap((s, i) => (s?.bets.some(([b]) => b === spot) ? [i] : [])); }
  private spread(side: number, spot: number): { x: number; z: number } {
    const all = this.bettors(spot), k = all.indexOf(side), s = SPOTS[spot];
    if (all.length < 2) return s;
    const a = (k / all.length) * Math.PI * 2, r = all.length === 2 ? 0.0175 : 0.021 + all.length * 0.003;
    return { x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r };
  }
  private send(kind: number, a: { x: number; z: number }, b: { x: number; z: number }, onto: string | null, wait = 0, y = 0): void { this.fliers.push({ kind, x: a.x, z: a.z, toX: b.x, toZ: b.z, y, t: 0, wait, onto }); }
  private purse(i: number): { x: number; z: number } { const s = this.wheel?.sides[i]; return { x: clamp((s ? this.edge(s.who) : 0) - 0.11, -1.18, 0.2), z: -0.505 }; }

  show(w: Wheel): void {
    const was = this.wheel, settling = !!was?.rolling && !w.rolling, starting = w.rolling && w.spin !== (was?.rolling ? was.spin : -1);
    if (settling) this.settle(was, w);
    this.wheel = w;
    if (!was && !w.rolling && w.number !== null) { this.t = LANDS * 3; this.mark(w.number); }
    if (starting) { this.t = 0; this.marker.visible = false; this.onBall?.('roll'); }
    if (!settling) {
      const wanted = new Map(w.sides.flatMap((s, i) => (s?.bets ?? []).map(([spot, worth]) => [`${i}:${spot}` as string, { i, spot, n: worth / CHIP }] as const)));
      for (const [key, pile] of this.piles) if (!wanted.has(key)) { const i = Number(key.split(':')[0]); if (!key.startsWith('+')) { for (const kind of pile.kinds) this.send(kind, pile, this.purse(i), null); this.piles.delete(key); } }
      this.fliers = this.fliers.filter((f) => f.onto === null || f.onto.startsWith('+') || wanted.has(f.onto));
      for (const [key, { i, spot, n }] of wanted) {
        const to = this.spread(i, spot), pile = this.piles.get(key) ?? { ...to, kinds: [] };
        pile.x = to.x; pile.z = to.z; this.piles.set(key, pile);
        const coming = this.fliers.filter((f) => f.onto === key), have = pile.kinds.length + coming.length;
        for (const f of coming) { f.toX = to.x; f.toZ = to.z; }
        for (let k = have; k < n; k++) this.send(i, this.purse(i), to, key, (k - have) * 0.06, k * TALL);
        for (let k = have; k > n; k--) { if (pile.kinds.length) this.send(pile.kinds.pop()!, pile, this.purse(i), null); else this.fliers.splice(this.fliers.findIndex((f) => f.onto === key), 1); }
      }
    }
    this.rack.show(w.last);
    const most = sand(w);
    if (most !== this.running) { this.running = most; this.glass.start(most); }
  }

  private settle(was: Wheel, w: Wheel): void {
    if (this.t >= 0 && this.t < LANDS) this.t = LANDS;
    this.mark(w.last[0]);
    let moved = false;
    was.sides.forEach((s, i) => {
      for (const [spot, worth] of s?.bets ?? []) {
        const key = `${i}:${spot}`, pile = this.piles.get(key) ?? { ...SPOTS[spot], kinds: [] };
        this.piles.delete(key); moved = true;
        this.fliers = this.fliers.filter((f) => f.onto !== key);
        const kinds = Array.from({ length: worth / CHIP }, () => i);
        if (!SPOTS[spot].covers.includes(w.last[0])) { kinds.forEach((kind, k) => this.send(kind, pile, HOUSE, null, k * 0.03)); continue; }
        const won = `+${key}`, beside = { x: pile.x - 0.036, z: pile.z };
        this.piles.set(won, { x: pile.x, z: pile.z, kinds });
        this.piles.set(`${won}p`, { ...beside, kinds: [] });
        payout(worth * (36 / SPOTS[spot].covers.length - 1), i).forEach((kind, k) => this.send(kind, HOUSE, beside, `${won}p`, PAYS + k * 0.05, k * TALL));
        this.keeps = PAYS + 1.2 + KEEPS;
      }
    });
    if (moved) this.onChips?.();
  }
  private gather(): void {
    this.onGather?.();
    for (const [key, pile] of this.piles) if (key.startsWith('+')) { const i = Number(key.slice(1).split(':')[0]); for (const kind of pile.kinds) this.send(kind, pile, this.purse(i), null); this.piles.delete(key); }
    this.onChips?.(); this.onSettled?.();
  }
  private mark(n: number): void { const c = cellOf(n); this.marker.position.set(c.x + (n ? c.w * 0.3 : 0), 0.001, c.z - c.d * (n ? 0.3 : 0.1)); this.marker.visible = true; this.marks = n; }
  private marks = -1;

  update(dt: number): void {
    this.clock += dt;
    const w = this.wheel, busy = !!w?.sides.some((s) => s);
    this.speed += ((this.rolling ? 1.5 : busy ? 0.5 : 0) - this.speed) * damp(this.rolling ? 2.5 : 0.7, dt);
    this.rotor.rotation.y = (this.rotor.rotation.y + this.speed * dt) % (Math.PI * 2);
    if (this.t >= 0 && w?.number != null) {
      const before = this.t;
      this.t += dt;
      if (before < LANDS && this.t >= LANDS) { this.onBall?.('land'); this.mark(w.number); this.onSettled?.(); }
      this.ball.visible = true;
      const b = ballAt(this.t, pocketOf(w.number), this.rotor.rotation.y);
      this.ball.position.set(b.x, b.y, b.z);
    }
    if (this.keeps > 0) { this.keeps -= dt; if (this.keeps <= 0) this.gather(); }

    const mine = w ? sideOf(w, this.who) : -1, choosing = mine >= 0 && !w!.rolling && !w!.sides[mine]!.ready, spot = SPOTS[this.cursor];
    this.ring.visible = choosing;
    if (choosing) this.ring.position.set(spot.x, 0.004 + staked(w!.sides[mine]!.bets.filter(([b]) => b === this.cursor)) / CHIP * TALL, spot.z);
    for (let n = 0; n < 37; n++) {
      const held = mine >= 0 && w!.rolling && w!.sides[mine]!.bets.some(([b]) => SPOTS[b].covers.includes(n)), won = this.marker.visible && this.marks === n;
      const to = won ? (this.t < LANDS + 9 ? 0.42 + 0.22 * Math.sin(this.clock * 5) : 0.1) : choosing && spot.covers.includes(n) ? 0.3 + 0.05 * Math.sin(this.clock * 3) : held ? 0.12 : 0;
      this.glow[n] += (to - this.glow[n]) * damp(12, dt);
      this.lit.setColorAt(n, this.tint.copy(GOLD).multiplyScalar(this.glow[n]));
    }
    if (this.lit.instanceColor) this.lit.instanceColor.needsUpdate = true;
    this.stack(dt);
    this.glass.update(dt); this.placard.update(dt);
  }

  private stack(dt: number): void {
    let n = 0, down = false;
    const put = (kind: number, x: number, y: number, z: number): void => {
      if (n >= MOST) return;
      this.one.position.set(x, y + TALL / 2 + 0.0015, z); this.one.rotation.y = n * 1.7; this.one.updateMatrix();
      this.chips.setMatrixAt(n, this.one.matrix); this.chips.setColorAt(n++, SHOWN[kind]);
    };
    this.fliers = this.fliers.filter((f) => {
      if (f.wait > 0) { f.wait -= dt; return true; }
      f.t += dt / FLIES;
      if (f.t < 1) return true;
      if (f.onto) { this.piles.get(f.onto)?.kinds.push(f.kind); down = true; }
      return false;
    });
    if (down) this.onChips?.();
    for (const f of this.fliers) if (f.wait <= 0) { const k = smoothstep(0, 1, f.t); put(f.kind, lerp(f.x, f.toX, k), f.y * k + Math.sin(Math.PI * k) * 0.07, lerp(f.z, f.toZ, k)); }
    for (const p of this.piles.values()) p.kinds.forEach((kind, i) => put(kind, p.x + Math.sin(i * 7.3) * 0.0008, i * TALL, p.z + Math.cos(i * 5.1) * 0.0008));
    this.wheel?.sides.forEach((s, i) => {
      if (!s) return;
      const at = this.purse(i), high = [0, 0, 0];
      for (const kind of payout(s.chips - (this.keeps > 0 && s.won !== null ? Math.max(0, s.won + staked(s.before)) : 0), i)) { const c = kind === i ? 0 : kind === FIFTY ? 1 : 2; put(kind, at.x + c * 0.036, high[c]++ * TALL + 0.001, at.z); }
    });
    this.chips.count = n; this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }
}
