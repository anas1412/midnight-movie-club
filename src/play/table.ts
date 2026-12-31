import { BoxGeometry, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SRGBColorSpace, TorusGeometry, Vector3, type Ray } from 'three';
import { damp, seeded } from '../core/math';
import type { Materials } from '../render/materials/library';
import { askew, changeFor, Chips, nudged } from '../world/props/chips';
import { ANGLES, JACK, onTable, SHOE, SPENT, TRAY } from '../world/props/jack-table';
import { tellTime } from './clock';
import { Placard, Plate, Timer, type Engraving, type Saying } from '../world/props/signs';
import { CHAIRS, isTwentyOne, patience, rankOf, suitOf, total, type Table } from './cards';
import { Tally, type Count } from './tally';

const W = 0.068, D = 0.096, THICK = 0.0008;
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['\u2660', '\u2665', '\u2666', '\u2663'];
const COLS = 13, ROWS = 5, CW = 128, CH = 180;

function sheet(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = COLS * CW; c.height = ROWS * CH;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 52; i++) {
    const x = rankOf(i) * CW, y = suitOf(i) * CH, red = suitOf(i) === 1 || suitOf(i) === 2;
    g.fillStyle = '#efe6cf'; g.fillRect(x, y, CW, CH);
    g.fillStyle = red ? '#a01818' : '#1a1614';
    for (const turn of [0, 1]) {
      g.save(); g.translate(x + CW / 2, y + CH / 2); if (turn) g.rotate(Math.PI);
      g.font = '700 48px Georgia, serif'; g.fillText(RANKS[rankOf(i)], -CW / 2 + 27, -CH / 2 + 31, 44);
      g.font = '36px Georgia, serif'; g.fillText(SUITS[suitOf(i)], -CW / 2 + 27, -CH / 2 + 71);
      g.restore();
    }
    g.font = '78px Georgia, serif'; g.fillText(SUITS[suitOf(i)], x + CW / 2, y + CH / 2 + 4);
  }
  const y = 4 * CH;
  g.fillStyle = '#efe6cf'; g.fillRect(0, y, CW, CH);
  g.fillStyle = '#7a1420'; g.fillRect(8, y + 8, CW - 16, CH - 16);
  g.save(); g.beginPath(); g.rect(12, y + 12, CW - 24, CH - 24); g.clip();
  g.strokeStyle = '#d9b25a'; g.lineWidth = 2;
  for (let k = -CH; k < CW + CH; k += 16) { g.beginPath(); g.moveTo(k, y); g.lineTo(k + CH, y + CH); g.moveTo(k, y + CH); g.lineTo(k + CH, y); g.stroke(); }
  g.restore();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const DEALT = 0.12, LANDS = 0.3, SHOWS = 0.55, DRAWN = 0.75, TURNED = 0.9, SWEPT = 0.4, PAID = 0.8, MOST_CHIPS = 360, CHIP = 0.0045;

interface Laid { mesh: Mesh; card: number; to: Vector3; turn: number; up: boolean; wait: number; flip: number; slow: boolean; gone: boolean }
interface Pile { worth: number; x: number; z: number; toX: number; toZ: number; wait: number; ends: boolean; columns: boolean; turn: number; twice?: boolean }

const box = (face: number, back: number): BoxGeometry => {
  const g = new BoxGeometry(W, THICK, D), uv = g.getAttribute('uv');
  const lay = (at: number, i: number): void => { const cx = i % COLS, cy = Math.floor(i / COLS); for (let k = 0; k < 4; k++) uv.setXY(at + k, (cx + uv.getX(at + k)) / COLS, 1 - (cy + 1 - uv.getY(at + k)) / ROWS); };
  lay(8, face); lay(12, back);
  for (const at of [0, 4, 16, 20]) for (let k = 0; k < 4; k++) uv.setXY(at + k, 0.5 / COLS, 1 - (4 + 0.02) / ROWS);
  return g;
};

const facing = (seat: number): number => ANGLES[seat] + Math.PI / 2;
export const betChips = (worth: number, twice = false): number[] => (twice ? [...changeFor(worth / 2), ...changeFor(worth / 2)] : changeFor(worth));
const BESIDE = 0.047;
export const PURSE_AT = { r: 0.79, off: 0.17, apart: 0.0465, wide: 3 };

export function countFor(cards: readonly number[], won: number | null, mine: boolean): Count | null {
  if (!cards.length) return null;
  const { points } = total(cards), under = mine ? 'YOU' : '';
  if (points > 21) return { points: String(points), under: 'OVER 21', tone: 'lose' };
  if (won === null) return { points: String(points), under, tone: 'plain' };
  return { points: String(points), under: won > 0 ? 'WINS' : won < 0 ? 'LOSES' : 'DRAW', tone: won > 0 ? 'win' : won < 0 ? 'lose' : 'plain' };
}
export function houseCount(cards: readonly number[], hiding: boolean): Count | null {
  if (!cards.length) return null;
  const { points } = total(cards);
  return { points: hiding ? `${points} + ?` : String(points), under: points > 21 ? 'OVER 21' : 'HOUSE', tone: points > 21 ? 'lose' : 'plain' };
}

export const TIME = { x: 0.126, z: -0.082, big: 0.66 };
export class CardTable {
  readonly group = new Group();
  mine = -1;
  onCard: (() => void) | null = null;
  onChips: (() => void) | null = null;
  onSettled: (() => void) | null = null;
  onGather: (() => void) | null = null;
  private look = new MeshStandardMaterial({ map: sheet(), roughness: 0.55 });
  private laid = new Map<string, Laid>();
  private swept: Laid[] = [];
  private table: Table | null = null;
  private quiet = 0;
  private open = false;
  private piles: Pile[] = [];
  private chips = new Chips(0.022, CHIP - 0.0002, MOST_CHIPS);
  private spent: Mesh;
  private halos: { mesh: Mesh; look: MeshBasicMaterial; now: number }[];
  private kit = new Group();
  private placard: Placard;
  private plates: Plate[];
  private timer: Timer;
  left: number | null = null;
  private tallies: Tally[];
  private clock = 0;

  constructor(mats: Materials) {
    this.group.userData.dynamic = true;
    this.group.position.set(JACK.x, JACK.top, JACK.z); this.group.rotation.y = JACK.yaw;
    this.spent = new Mesh(box(52, 52), this.look);
    this.spent.position.set(SPENT.x, 0, SPENT.z); this.spent.rotation.y = 0.2; this.spent.visible = false;
    const ring = new TorusGeometry(0.066, 0.0032, 8, 48).rotateX(Math.PI / 2);
    this.halos = ANGLES.map((a) => {
      const look = new MeshBasicMaterial({ color: 0x000000 }), mesh = new Mesh(ring, look), { x, z } = onTable(a, JACK.ring);
      mesh.position.set(x, 0.002, z); mesh.visible = false;
      this.group.add(mesh);
      return { mesh, look, now: 0 };
    });
    this.placard = new Placard(mats, 0.232, 0.157);
    this.placard.group.position.set(-0.182, 0.001, -0.088);
    this.plates = [-1, 0, 1].map((k) => {
      const p = new Plate(0.134, 0.046), a = k * 0.144, r = JACK.r - 0.03;
      p.group.position.set(Math.sin(a) * r, 0.0025, Math.cos(a) * r - 0.74); p.group.rotation.y = a;
      this.kit.add(p.group);
      return p;
    });
    this.kit.add(this.placard.group); this.kit.visible = false;
    this.timer = new Timer(mats); this.timer.group.scale.setScalar(TIME.big); this.timer.group.visible = false;
    this.tallies = Array.from({ length: CHAIRS + 1 }, (_, i) => {
      const c = new Tally(mats), { x, z } = i < CHAIRS ? onTable(ANGLES[i], 0.588) : { x: 0.3, z: -0.16 };
      c.group.position.set(x, 0, z); if (i === CHAIRS) c.group.scale.setScalar(1.25); this.group.add(c.group);
      return c;
    });
    this.group.add(this.chips.mesh, this.spent, this.kit, this.timer.group);
  }

  get settling(): boolean { return this.quiet > 0; }
  get shut(): boolean { return this.placard.shut; }
  fold(key: string): void { this.placard.fold(key); }
  tabbed(ray: Ray): boolean { return this.kit.visible && this.placard.tabbed(ray); }

  plateAt(x: number, z: number): number {
    if (!this.kit.visible) return -1;
    this.group.updateMatrixWorld();
    const at = new Vector3();
    return this.plates.findIndex((p) => { if (!p.group.visible) return false; p.group.worldToLocal(at.set(x, JACK.top, z)); return Math.abs(at.x) < 0.067 && Math.abs(at.z) < 0.023; });
  }

  private count(): void {
    const t = this.table, shown = (key: string): number[] => [...this.laid].filter(([k, c]) => k.startsWith(key) && c.mesh.visible && c.up && c.flip > 0.5).map(([, c]) => c.card);
    this.tallies.forEach((c, i) => {
      c.group.rotation.y = (this.mine >= 0 ? ANGLES[this.mine] : i < CHAIRS ? ANGLES[i] : Math.PI / 2) + Math.PI / 2;
      if (i === CHAIRS) c.show(houseCount(shown('h:'), !!t?.hidden || shown('h:').length < 2));
      else c.show(countFor(shown(`${i}:`), this.settling ? null : t?.sides[i]?.won ?? null, i === this.mine));
    });
  }

  say(saying: Saying | null, plates: readonly (Engraving | null)[]): void {
    this.kit.visible = this.mine >= 0 && saying !== null;
    if (!this.kit.visible || !saying) return;
    const a = ANGLES[this.mine], { x, z } = onTable(a, 0.74);
    this.kit.position.set(x, 0, z); this.kit.rotation.y = a + Math.PI / 2;
    this.placard.say(saying);
    this.plates.forEach((p, i) => p.say(plates[i] ?? null));
  }

  show(t: Table): void {
    const was = this.table, fresh = !was || t.hand !== was.hand, opening = !!was && !fresh && was.hidden && !t.hidden;
    this.table = t;
    if (fresh) {
      for (const c of this.laid.values()) { c.gone = true; c.up = false; c.wait = 0; c.to.set(SPENT.x, 0.003, SPENT.z); this.swept.push(c); }
      if (this.laid.size) this.spent.visible = true;
      this.laid.clear();
    }
    const lead = fresh && this.swept.length ? SWEPT : 0, news: { c: Laid; order: number }[] = [], r = seeded(t.hand + 1);
    const lay = (key: string, card: number, at: { x: number; z: number }, turn: number, up: boolean, i: number, order: number): void => {
      let c = this.laid.get(key);
      if (!c) {
        const mesh = new Mesh(box(card, 52), this.look);
        mesh.position.set(SHOE.x + 0.05, 0.05, SHOE.z - 0.13); mesh.castShadow = true; mesh.visible = false;
        this.group.add(mesh);
        this.laid.set(key, (c = { mesh, card, to: new Vector3(), turn, up, wait: 0, flip: 0, slow: false, gone: false }));
        news.push({ c, order });
      } else if (c.card !== card) { c.mesh.geometry.dispose(); c.mesh.geometry = box(card, 52); c.card = card; }
      if (up && !c.up) c.slow = true;
      c.to.set(at.x, 0.0012 + i * 0.0011, at.z); c.turn = turn; c.up = up;
    };
    t.sides.forEach((s, i) => {
      if (!s) { for (const key of [...this.laid.keys()]) if (key.startsWith(`${i}:`)) { const c = this.laid.get(key)!; this.laid.delete(key); c.gone = true; c.up = false; c.to.set(SPENT.x, 0.003, SPENT.z); this.swept.push(c); this.spent.visible = true; } return; }
      const n = s.cards.length, gap = Math.min(0.05, 0.17 / Math.max(1, n - 1));
      s.cards.forEach((card, k) => lay(`${i}:${k}`, card, onTable(ANGLES[i], JACK.cards, (k - (n - 1) / 2) * gap), ANGLES[i] + Math.PI / 2 + (r() - 0.5) * 0.06, true, k, k * 10 + i));
    });
    const n = t.house.length, gap = Math.min(0.08, 0.32 / Math.max(1, n - 1));
    t.house.forEach((card, k) => lay(`h:${k}`, card, { x: ((n - 1) / 2 - k) * gap, z: -0.16 }, Math.PI, !(t.hidden && k === 1), k, k * 10 + CHAIRS));
    news.sort((a, b) => a.order - b.order).forEach(({ c }, i) => { c.wait = opening ? TURNED + i * DRAWN : lead + i * DEALT; });
    const last = news.length ? news[news.length - 1].c.wait + (opening ? SHOWS : LANDS) : 0;
    this.quiet = Math.max(this.quiet, last, opening ? TURNED : 0);
    this.open = !t.hidden && t.sides.some((s) => s?.won != null);
    if (!this.settling || fresh || !this.open) this.bank(this.settling && this.open);
  }

  private bank(before: boolean): void {
    const piles: Pile[] = [];
    this.table?.sides.forEach((s, i) => {
      if (!s) return;
      const ring = onTable(ANGLES[i], JACK.ring), purse = onTable(ANGLES[i], PURSE_AT.r, PURSE_AT.off), ready = this.table!.turn < 0 && s.ready, bet = ready ? s.stake : s.won === null || before ? s.bet : 0;
      const own = ready ? s.chips - s.stake : before && s.won !== null ? Math.max(0, s.chips - s.won - s.bet) : s.chips;
      if (own > 0) piles.push({ worth: own, x: purse.x, z: purse.z, toX: purse.x, toZ: purse.z, wait: 0, ends: false, columns: true, turn: facing(i) });
      if (bet > 0) {
        const old = this.piles.find((p) => !p.columns && !p.ends && p.toX === ring.x && p.toZ === ring.z);
        piles.push(old ? { ...old, worth: bet, twice: old.twice || bet === old.worth * 2 } : { worth: bet, x: purse.x, z: purse.z, toX: ring.x, toZ: ring.z, wait: 0, ends: false, columns: false, turn: facing(i) });
        if (!old) this.onChips?.();
      }
    });
    this.piles = piles;
  }

  private pay(): void {
    const t = this.table;
    this.bank(true);
    t?.sides.forEach((s, i) => {
      if (!s || s.won === null) return;
      const ring = onTable(ANGLES[i], JACK.ring), beside = onTable(ANGLES[i], JACK.ring, BESIDE), pile = this.piles.find((p) => !p.columns && p.toX === ring.x && p.toZ === ring.z);
      if (!pile) return;
      if (s.won < 0) { pile.toX = TRAY.x; pile.toZ = TRAY.z - 0.05; pile.ends = true; }
      else if (s.won > 0) this.piles.push({ worth: s.won, x: TRAY.x, z: TRAY.z - 0.05, toX: beside.x, toZ: beside.z, wait: 0, ends: false, columns: false, turn: facing(i) });
      this.onChips?.();
    });
    this.home = PAID;
  }
  private home = 0;
  private gather(): void {
    this.onGather?.();
    this.table?.sides.forEach((s, i) => {
      if (!s || s.won === null) return;
      const ring = onTable(ANGLES[i], JACK.ring), beside = onTable(ANGLES[i], JACK.ring, BESIDE), purse = onTable(ANGLES[i], PURSE_AT.r, PURSE_AT.off);
      for (const p of this.piles) if (!p.columns && !p.ends && ((p.toX === ring.x && p.toZ === ring.z) || (p.toX === beside.x && p.toZ === beside.z))) { p.toX = purse.x; p.toZ = purse.z; p.ends = true; }
    });
  }

  update(dt: number): void {
    this.clock += dt;
    const fly = (c: Laid): boolean => {
      if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) { c.mesh.visible = true; this.onCard?.(); } return false; }
      c.mesh.visible = true;
      const k = damp(c.gone ? 12 : 9, dt), far = Math.hypot(c.to.x - c.mesh.position.x, c.to.z - c.mesh.position.z), was = c.flip;
      c.mesh.position.x += (c.to.x - c.mesh.position.x) * k; c.mesh.position.z += (c.to.z - c.mesh.position.z) * k;
      c.flip += ((c.up ? 1 : 0) - c.flip) * damp(c.slow ? 4 : 7, dt);
      if (c.slow && was < 0.5 && c.flip >= 0.5) this.onCard?.();
      c.mesh.position.y = c.to.y + Math.min(0.03, far * 0.25) + Math.sin(Math.PI * Math.min(1, Math.max(0, c.flip))) * W * 0.5;
      c.mesh.quaternion.setFromAxisAngle(UP, c.turn).multiply(roll.setFromAxisAngle(ALONG, Math.PI * (1 - c.flip)));
      return far < 0.012;
    };
    for (const c of this.laid.values()) fly(c);
    this.swept = this.swept.filter((c) => { if (!fly(c)) return true; c.mesh.geometry.dispose(); c.mesh.removeFromParent(); return false; });
    this.spent.scale.y = 1 + Math.min(40, (this.table?.hand ?? 0) % 9 * 5); this.spent.position.y = this.spent.scale.y * THICK / 2;

    if (this.quiet > 0) {
      this.quiet -= dt;
      if (this.quiet <= 0) { this.quiet = 0; if (this.open) this.pay(); this.onSettled?.(); }
    }
    if (this.home > 0) { this.home -= dt; if (this.home <= 0) this.gather(); }
    this.stack(dt);

    this.halos.forEach((h, i) => {
      const t = this.table, s = t?.sides[i], won = !this.settling && s?.won != null && s.won > 0, natural = !!s && isTwentyOne(s.cards) && !this.settling, turn = t?.turn === i;
      const to = turn ? 1 : won || natural ? 1.1 + 0.5 * Math.sin(this.clock * 6) : total(s?.cards ?? []).points === 21 && !this.settling ? 0.8 : 0;
      h.now += (to - h.now) * damp(9, dt);
      h.mesh.visible = h.now > 0.02; h.look.color.copy(HALO).multiplyScalar(h.now * 1.25);
    });
    const now = this.table, turn = now?.turn ?? -1;
    this.timer.say(tellTime(turn >= 0 ? (turn === this.mine ? 'mine' : 'theirs') : this.settling ? 'shut' : 'bets', now && patience(now) ? this.left : null)); this.timer.update(dt);
    this.timer.group.visible = this.mine >= 0;
    if (this.mine >= 0) { const a = ANGLES[this.mine], { x, z } = onTable(a, 0.74 + TIME.z, TIME.x); this.timer.group.position.set(x, 0, z); this.timer.group.rotation.y = a + Math.PI / 2; }
    this.placard.update(dt);
    for (const p of this.plates) p.update(dt);
    this.count();
  }

  private stack(dt: number): void {
    let home = false;
    this.chips.clear();
    this.piles = this.piles.filter((p) => {
      const k = damp(8, dt), far = Math.hypot(p.toX - p.x, p.toZ - p.z);
      p.x += (p.toX - p.x) * k; p.z += (p.toZ - p.z) * k;
      if (!p.ends || far > 0.01) return true;
      home = true;
      return false;
    });
    if (home && !this.piles.some((p) => p.ends)) this.bank(false);
    for (const p of this.piles) {
      const c = Math.cos(p.turn), q = Math.sin(p.turn);
      const tossed = p.columns ? 0 : Math.min(0.045, Math.hypot(p.toX - p.x, p.toZ - p.z) * 0.3);
      let column = -1, high = 0, last = -1;
      (p.columns ? changeFor(p.worth, true) : betChips(p.worth, p.twice)).forEach((kind, i) => {
        if (!p.columns) high = i; else if (kind !== last || high >= 9) { column++; high = 0; last = kind; } else high++;
        const along = p.columns ? (column % PURSE_AT.wide) * PURSE_AT.apart : 0, back = p.columns ? (Math.floor(column / PURSE_AT.wide) - 0.5) * PURSE_AT.apart : 0, [nx, nz] = nudged(i);
        this.chips.put(kind, p.x + along * c + back * q + nx, 0.0024 + tossed + high * CHIP, p.z - along * q + back * c + nz, p.turn + askew(i));
      });
    }
    this.chips.done();
  }
}
const UP = new Vector3(0, 1, 0), ALONG = new Vector3(0, 0, 1), roll = new Quaternion(), HALO = new Color(0xffd27a);
