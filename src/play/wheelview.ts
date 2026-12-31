import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, SphereGeometry, TorusGeometry, Vector3, type Ray } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import type { Materials } from '../render/materials/library';
import { tellTime } from './clock';
import { Placard, Plate, Timer, type Engraving, type Saying } from '../world/props/signs';
import { askew, changeFor, Chips, nudged, ownOf } from '../world/props/chips';
import { cellOf, CLOTH, isRed, ORDER, WHEEL } from '../world/props/wheel-table';
import { BALL, BOWL, CRUISE, handed, seedOf, STEP, thrown, type Knock, type Place, type Throw } from './spin';
import { onSpot, pocketOf, sand, sideOf, SPOTS, staked, type Wheel } from './wheel';

export const LINGERS = 1.6;
const COASTS = 0.12, OPEN = 0.02, TRAIL = 14, ROUND = 6, TALL = 0.0045, MOST = 700, FLIES = 0.45, PAYS = 1.1, KEEPS = 1.4;
export const TIME = { x: 0.055, z: 0.5 };
const HOUSE = { x: 0.2, z: 0.4 };
const GOLD = new Color(0xffc861), GLOWS = Array.from({ length: 37 }, (_, n) => (n === 0 ? new Color(0x3dff8a) : isRed(n) ? new Color(0xff3a2c) : GOLD));

const place = ({ a, r, y }: Place, to: Vector3): Vector3 => to.set(WHEEL.bowl.x + Math.sin(a) * r, y, -Math.cos(a) * r);
function tail(): BufferGeometry {
  const g = new BufferGeometry(), many = (TRAIL + 1) * (ROUND + 1), idx: number[] = [];
  for (let i = 0; i < TRAIL; i++) for (let j = 0; j < ROUND; j++) { const a = i * (ROUND + 1) + j, b = a + ROUND + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return g.setAttribute('position', new BufferAttribute(new Float32Array(many * 3), 3)).setAttribute('color', new BufferAttribute(new Float32Array(many * 3), 3)).setIndex(idx);
}
function wedge(): BufferGeometry {
  const pos: number[] = [], idx: number[] = [], many = 4;
  for (let i = 0; i <= many; i++) { const a = (i / many - 0.5) * STEP * 0.96; for (const [r, y] of [[BOWL.mouth + 0.001, BOWL.mouthHigh], [BOWL.ring - 0.001, BOWL.ringHigh]]) pos.push(Math.sin(a) * r, y + 0.0009, -Math.cos(a) * r); }
  for (let i = 0; i < many; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)).setIndex(idx);
}
const EDGE = 0.13, FAINT = 0.05;
function halo(): BufferGeometry {
  const g = new BufferGeometry(), pos: number[] = [], ink: number[] = [], idx: number[] = [];
  for (const [half, shine] of [[0.5, 1], [0.5 - EDGE, FAINT]]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x * half, 0, z * half); ink.push(shine, shine, shine); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(i, i + 4, j, j, i + 4, j + 4); }
  idx.push(4, 7, 5, 5, 7, 6);
  return g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)).setAttribute('color', new BufferAttribute(new Float32Array(ink), 3)).setIndex(idx);
}
function frame(w: number, d: number, bar: number): BufferGeometry {
  const side = (long: number, x: number, z: number, along: boolean): BufferGeometry => new BoxGeometry(along ? long : bar, bar, along ? bar : long).translate(x, bar / 2, z);
  return mergeGeometries([side(w, 0, d / 2, true), side(w, 0, -d / 2, true), side(d - bar, w / 2, 0, false), side(d - bar, -w / 2, 0, false)]);
}
const pick = (rows: readonly (readonly [number, number])[], k: number): { x: number; z: number } => ({ x: rows[k % rows.length][0], z: rows[k % rows.length][1] });
const FEW = [[0, 0.022], [-0.0435, 0.022], [0.0435, 0.022]] as const, ALL = [[-0.0213, 0.022], [0.0213, 0.022], [-0.064, 0.022], [0.064, 0.022], [-0.0715, -0.024], [0.0715, -0.024]] as const, SIDE = [[-0.0255, 0], [0.0255, 0], [-0.0255, 0.0425], [0.0255, 0.0425], [-0.0255, -0.0425], [0.0255, -0.0425]] as const;
const FOUR = [[-0.0212, 0.0212], [0.0212, 0.0212], [-0.0212, -0.0212], [0.0212, -0.0212]] as const, SIX = [[-0.0212, 0.0425], [0.0212, 0.0425], [-0.0212, 0], [0.0212, 0], [-0.0212, -0.0425], [0.0212, -0.0425]] as const;
export function chipAt(spot: number, k: number, many: number): { x: number; z: number } {
  const s = SPOTS[spot], word = s.kind === 'half' || s.kind === 'dozen', by = word ? pick(many > 3 ? ALL : FEW, k) : s.kind === 'column' ? pick(SIDE, k) : many < 2 ? { x: 0, z: 0 } : s.kind === 'number' && many > 2 ? pick(many > 4 ? SIX : FOUR, k) : null;
  if (by) return { x: s.x + by.x, z: s.z + by.z };
  const a = (k / many) * Math.PI * 2, r = many === 2 ? 0.0212 : 0.019 + many * 0.0042;
  return { x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r };
}
export const payout = (worth: number, side: number, spare = false): number[] => changeFor(worth, spare).map((kind) => ownOf(kind, side));

interface Flier { kind: number; x: number; z: number; toX: number; toZ: number; y: number; t: number; wait: number; onto: string | null }
interface Pile { x: number; z: number; kinds: number[] }

export class WheelView {
  readonly group = new Group();
  who = -1;
  cursor = 0;
  onChips: (() => void) | null = null;
  onBall: ((what: 'roll' | 'land') => void) | null = null;
  onHit: ((what: Knock, hard: number) => void) | null = null;
  onRun: ((pace: number, at: { x: number; z: number }, since: number) => void) | null = null;
  onSettled: (() => void) | null = null;
  onGather: (() => void) | null = null;
  edge: (who: number) => number = () => 0;
  private wheel: Wheel | null = null;
  private t = -1;
  private spin: Throw | null = null;
  private from = 0;
  private pushed = 0;
  private lies = -1;
  private rest: Place = { a: 0, r: 0.22, y: BOWL.floor + BALL };
  private heard = 0;
  private drops = 0;
  private speed = CRUISE;
  private piles = new Map<string, Pile>();
  private fliers: Flier[] = [];
  private keeps = 0;
  private chips = new Chips(0.0205, TALL - 0.0002, MOST);
  private lit: InstancedMesh;
  private glow: number[] = Array.from({ length: 37 }, () => 0);
  private ball: Mesh;
  private streak: Mesh;
  private rays: InstancedMesh;
  private marker: Mesh;
  private ring: Mesh;
  private kit = new Group();
  private placard: Placard;
  private plates: Plate[];
  private timer: Timer;
  left: number | null = null;
  private clock = 0;
  private one = new Object3D();
  private at = new Vector3();
  private tint = new Color();

  constructor(mats: Materials, private rotor: Object3D, private rack: { show(numbers: readonly number[]): void }) {
    this.group.userData.dynamic = true;
    this.group.position.set(WHEEL.x, WHEEL.top, WHEEL.z);
    this.lit = new InstancedMesh(halo(), new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }), 37);
    this.lit.frustumCulled = false; this.lit.renderOrder = 2;
    for (let n = 0; n < 37; n++) { const c = cellOf(n); this.one.position.set(c.x, 0.0012, c.z); this.one.scale.set(c.w - 0.006, 1, c.d - 0.006); this.one.updateMatrix(); this.lit.setMatrixAt(n, this.one.matrix); this.lit.setColorAt(n, this.tint.setScalar(0)); }
    this.one.scale.setScalar(1);
    this.ball = new Mesh(new SphereGeometry(BALL, 28, 20), new MeshPhysicalMaterial({ color: 0xf3e9d2, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1 }));
    this.ball.castShadow = true;
    this.streak = new Mesh(tail(), new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.streak.frustumCulled = false; this.streak.visible = false;
    this.rays = new InstancedMesh(wedge(), new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false }), 37);
    this.rays.frustumCulled = false; this.rays.renderOrder = 2;
    ORDER.forEach((n, i) => { this.one.position.set(0, 0, 0); this.one.rotation.y = -i * STEP; this.one.updateMatrix(); this.rays.setMatrixAt(n, this.one.matrix); this.rays.setColorAt(n, this.tint.setScalar(0)); });
    this.one.rotation.y = 0;
    rotor.add(this.rays);
    this.marker = new Mesh(frame(CLOTH.column, CLOTH.row, 0.008), mats.brass);
    this.marker.castShadow = true; this.marker.visible = false;
    this.ring = new Mesh(new TorusGeometry(0.0255, 0.0026, 8, 36).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: GOLD }));
    this.placard = new Placard(mats, 0.5, 0.285, 0.5);
    this.placard.group.position.set(0, 0.001, -0.325);
    const wide = [0.33, 0.19, 0.22, 0.22, 0.25];
    let x = -wide.reduce((a, b) => a + b + 0.012, -0.012) / 2;
    this.plates = wide.map((w) => { const p = new Plate(w, 0.066); p.group.position.set(x + w / 2, 0.0025, -0.25); x += w + 0.012; this.kit.add(p.group); return p; });
    this.wide = wide;
    this.kit.position.x = CLOTH.zero - CLOTH.column * 6; this.kit.rotation.y = Math.PI; this.kit.visible = false;
    this.kit.add(this.placard.group);
    this.timer = new Timer(mats); this.timer.group.position.set(TIME.x, 0, TIME.z); this.timer.group.rotation.y = Math.PI;
    this.group.add(this.chips.mesh, this.lit, this.ball, this.streak, this.marker, this.ring, this.kit, this.timer.group);
    this.ring.visible = false;
  }
  private wide: number[];

  private get down(): number { return this.spin?.down ?? 0; }
  get rolling(): boolean { return this.t >= 0 && this.t < this.down; }
  get falling(): boolean { return !!this.spin && this.t < this.down + LINGERS; }
  get closing(): boolean { return this.falling && this.t > this.spin!.rolls - 0.8; }
  get spinning(): boolean { return this.t >= 0 && !!this.wheel?.rolling; }
  get landed(): boolean { return this.t >= this.down; }
  fold(key: string): void { this.placard.fold(key); }
  tabbed(ray: Ray): boolean { return this.kit.visible && this.placard.tabbed(ray); }

  plateAt(x: number, z: number): number {
    if (!this.kit.visible) return -1;
    const kx = this.kit.position.x - x, kz = -z;
    return this.plates.findIndex((p, i) => p.group.visible && Math.abs(p.group.position.x - kx) < this.wide[i] / 2 && Math.abs(p.group.position.z - kz) < 0.033);
  }

  say(saying: Saying | null, plates: readonly (Engraving | null)[]): void {
    this.kit.visible = saying !== null;
    if (!saying) return;
    this.placard.say(saying);
    this.plates.forEach((p, i) => p.say(plates[i] ?? null));
  }

  private bettors(spot: number): number[] { return this.wheel!.sides.flatMap((s, i) => (s?.bets.some(([b]) => b === spot) ? [i] : [])); }
  private spread(side: number, spot: number): { x: number; z: number } {
    const all = this.bettors(spot), k = all.indexOf(side);
    return k < 0 ? chipAt(spot, all.length, all.length + 1) : chipAt(spot, k, all.length);
  }
  private send(kind: number, a: { x: number; z: number }, b: { x: number; z: number }, onto: string | null, wait = 0, y = 0): void { this.fliers.push({ kind, x: a.x, z: a.z, toX: b.x, toZ: b.z, y, t: 0, wait, onto }); }
  private purse(i: number): { x: number; z: number } { const s = this.wheel?.sides[i]; return { x: clamp((s ? this.edge(s.who) : 0) - 0.11, -1.18, 0.2), z: CLOTH.purse }; }

  show(w: Wheel): void {
    const was = this.wheel, settling = !!was?.rolling && !w.rolling, starting = w.rolling && w.spin !== (was?.rolling ? was.spin : -1);
    if (settling) this.settle(was, w);
    this.wheel = w;
    if (!settling && !w.rolling && w.number !== null && w.number !== this.lies) this.lay(w.number);
    if (starting) this.launch(w);
    if (!settling) {
      const wanted = new Map(w.sides.flatMap((s, i) => (s?.bets ?? []).map(([spot, worth]) => [`${i}:${spot}` as string, { i, spot, kinds: payout(worth, i) }] as const)));
      for (const [key, pile] of this.piles) if (!wanted.has(key)) { const i = Number(key.split(':')[0]); if (!key.startsWith('+')) { for (const kind of pile.kinds) this.send(kind, pile, this.purse(i), null); this.piles.delete(key); } }
      this.fliers = this.fliers.filter((f) => f.onto === null || f.onto.startsWith('+') || wanted.has(f.onto));
      for (const [key, { i, spot, kinds }] of wanted) {
        const to = this.spread(i, spot), pile = this.piles.get(key) ?? { ...to, kinds: [] };
        pile.x = to.x; pile.z = to.z; this.piles.set(key, pile);
        const coming = this.fliers.filter((f) => f.onto === key), have = [...pile.kinds, ...coming.map((f) => f.kind)], first = have.findIndex((kind, k) => kind !== kinds[k]), stays = first < 0 ? have.length : first;
        for (const f of coming) { f.toX = to.x; f.toZ = to.z; }
        this.fliers = this.fliers.filter((f) => !coming.slice(Math.max(0, stays - pile.kinds.length)).includes(f));
        for (const kind of pile.kinds.splice(stays)) this.send(kind, pile, this.purse(i), null);
        kinds.slice(stays).forEach((kind, k) => this.send(kind, this.purse(i), to, key, k * 0.06, (stays + k) * TALL));
      }
    }
    this.rack.show(w.last);
  }

  private settle(was: Wheel, w: Wheel): void {
    if (this.spin && this.t < this.down) { this.t = this.down; this.stops(); }
    this.mark(w.last[0]);
    let moved = false;
    was.sides.forEach((s, i) => {
      for (const [spot, worth] of s?.bets ?? []) {
        const key = `${i}:${spot}`, pile = this.piles.get(key) ?? { ...SPOTS[spot], kinds: [] };
        this.piles.delete(key); moved = true;
        this.fliers = this.fliers.filter((f) => f.onto !== key);
        const kinds = payout(worth, i);
        if (!SPOTS[spot].covers.includes(w.last[0])) { kinds.forEach((kind, k) => this.send(kind, pile, HOUSE, null, k * 0.03)); continue; }
        const won = `+${key}`, beside = { x: pile.x - 0.0425, z: pile.z };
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
  private stops(): void { this.streak.visible = false; this.onRun?.(0, { x: WHEEL.bowl.x, z: 0 }, 0); }
  private lay(n: number): void {
    this.stops();
    this.spin = null; this.t = 99; this.lies = n;
    this.rest = { a: pocketOf(n) * STEP, r: 0.22, y: BOWL.floor + BALL };
    this.mark(n);
  }
  private launch(w: Wheel): void {
    this.spin = thrown(seedOf(w.spin, w.number!, w.last), pocketOf(w.number!));
    this.rest = this.spin.rest; this.lies = w.number!;
    this.t = this.heard = 0; this.from = -this.rotor.rotation.y; this.pushed = -this.speed;
    this.marker.visible = false;
    this.onBall?.('roll');
  }
  private mark(n: number): void { if (this.marker.visible && this.marks === n) return; this.drops = 1; const c = cellOf(n); this.marker.position.set(c.x, 0.001, c.z); this.marker.visible = true; this.marks = n; }
  private marks = -1;

  update(dt: number): void {
    this.clock += dt;
    const w = this.wheel;
    const { spin } = this, before = this.t;
    if (this.t >= 0) this.t += dt;
    if (spin && before < spin.down) { this.rotor.rotation.y = -handed(this.t, this.from, this.pushed, spin); this.speed = -spin.turning(this.t); }
    else { this.speed += (CRUISE - this.speed) * damp(COASTS, dt); this.rotor.rotation.y += this.speed * dt; }
    if (spin && before < spin.down) this.runs(spin); else this.streak.visible = false;
    this.ball.position.copy(place(spin && this.t < spin.down ? spin.ball(this.t) : { ...this.rest, a: this.rest.a - this.rotor.rotation.y }, this.at));
    if (spin && before < spin.down && this.t >= spin.down) { this.onBall?.('land'); this.mark(this.lies); this.onSettled?.(); }
    if (this.drops > 0) { this.drops = Math.max(0, this.drops - dt * 3.2); this.marker.position.y = 0.001 + 0.16 * this.drops ** 2; }
    if (this.keeps > 0) { this.keeps -= dt; if (this.keeps <= 0) this.gather(); }

    const mine = w ? sideOf(w, this.who) : -1, choosing = mine >= 0 && !w!.rolling && !w!.sides[mine]!.ready, spot = SPOTS[this.cursor];
    this.ring.visible = choosing;
    if (choosing) { const own = onSpot(w!.sides[mine]!, this.cursor), at = this.spread(mine, this.cursor); this.ring.position.set(at.x, 0.004 + payout(own, mine).length * TALL, at.z); }
    for (let n = 0; n < 37; n++) {
      const held = mine >= 0 && w!.rolling && w!.sides[mine]!.bets.some(([b]) => SPOTS[b].covers.includes(n)), won = this.marker.visible && this.marks === n;
      const to = won ? (this.t < this.down + 9 ? 0.42 + 0.22 * Math.sin(this.clock * 5) : 0.1) : choosing && spot.covers.includes(n) ? 0.3 + 0.05 * Math.sin(this.clock * 3) : held ? 0.3 : 0;
      this.glow[n] += (to - this.glow[n]) * damp(12, dt);
      this.lit.setColorAt(n, this.tint.copy(n ? GOLD : GLOWS[0]).multiplyScalar(this.glow[n] * 2));
      this.rays.setColorAt(n, this.tint.copy(GLOWS[n]).multiplyScalar(this.glow[n] * (isRed(n) ? 1.08 : 0.9)));
    }
    if (this.rays.instanceColor) this.rays.instanceColor.needsUpdate = true;
    if (this.lit.instanceColor) this.lit.instanceColor.needsUpdate = true;
    this.stack(dt);
    this.timer.say(tellTime(w?.rolling ? 'shut' : 'bets', w && sand(w) ? this.left : null)); this.timer.update(dt); this.placard.update(dt); for (const p of this.plates) p.update(dt);
  }

  private runs(spin: Throw): void {
    const { t } = this, pace = spin.pace(t), now = spin.ball(t), last = spin.ball(t - OPEN), quick = clamp((Math.abs(now.a - last.a) * now.r) / OPEN - 0.9, 0, 1);
    this.onRun?.(pace, place(now, this.at), t);
    for (; this.heard < spin.hits.length && spin.hits[this.heard].t <= t; this.heard++) if (t - spin.hits[this.heard].t < 0.2) this.onHit?.(spin.hits[this.heard].what, spin.hits[this.heard].hard);
    this.streak.visible = quick > 0;
    if (!quick) return;
    const pos = this.streak.geometry.getAttribute('position') as BufferAttribute, ink = this.streak.geometry.getAttribute('color') as BufferAttribute;
    for (let i = 0; i <= TRAIL; i++) {
      const u = i / TRAIL, p = spin.ball(t - OPEN * u), thin = BALL * (1 - 0.25 * u), shine = 0.4 * quick * (1 - u) ** 1.5;
      for (let j = 0; j <= ROUND; j++) {
        const b = (j / ROUND) * Math.PI * 2, r = p.r + Math.cos(b) * thin, k = i * (ROUND + 1) + j;
        pos.setXYZ(k, WHEEL.bowl.x + Math.sin(p.a) * r, p.y + Math.sin(b) * thin, -Math.cos(p.a) * r); ink.setXYZ(k, shine, shine * 0.93, shine * 0.8);
      }
    }
    pos.needsUpdate = ink.needsUpdate = true;
  }

  private stack(dt: number): void {
    let down = false, n = 0;
    this.chips.clear();
    const put = (kind: number, x: number, y: number, z: number): void => {
      this.chips.put(kind, x, y + TALL / 2 + 0.0015, z, Math.PI + askew(n++));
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
    for (const p of this.piles.values()) p.kinds.forEach((kind, i) => { const [nx, nz] = nudged(i); put(kind, p.x + nx, i * TALL, p.z + nz); });
    this.wheel?.sides.forEach((s, i) => {
      if (!s) return;
      const at = this.purse(i);
      let column = -1, high = 0, last = -1;
      for (const kind of payout(s.chips - (this.keeps > 0 && s.won !== null ? Math.max(0, s.won + staked(s.before)) : 0), i, true)) {
        if (kind !== last || high >= 9) { column++; high = 0; last = kind; } else high++;
        put(kind, at.x + column * 0.0425, high * TALL + 0.001, at.z);
      }
    });
    this.chips.done();
  }
}
