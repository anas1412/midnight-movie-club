import { CanvasTexture, Group, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { add, rbox } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { CASHIER } from '../world/games';
import { PALETTE } from '../world/prop';
import { DESK } from '../world/props/cashier';
import { CREAM, fitted, INK, Plate, WINE, type Engraving } from '../world/props/signs';

export interface Page { head: string; big: string; lines: readonly string[] }
const PAGES = { w: 0.33, h: 0.2 };

class AccountBook {
  readonly group = new Group();
  private canvas = document.createElement('canvas');
  private map: CanvasTexture;
  private said = '';

  constructor(mats: Materials) {
    const { w, h } = PAGES;
    this.canvas.width = 1650; this.canvas.height = 1000;
    this.map = new CanvasTexture(this.canvas); this.map.colorSpace = SRGBColorSpace; this.map.anisotropy = 8;
    const leaf = new PlaneGeometry(w, h, 36, 1).rotateX(-Math.PI / 2), at = leaf.getAttribute('position');
    const rise = (x: number): number => { const k = Math.abs(x) / (w / 2); return 0.007 + 0.0085 * Math.min(1, k * 4) ** 0.5 - 0.0045 * k; };
    for (let i = 0; i < at.count; i++) at.setY(i, rise(at.getX(i)));
    leaf.computeVertexNormals();
    add(this.group, rbox(w + 0.014, 0.005, h + 0.012, 0.002), mats.leather(PALETTE.oxblood), { y: 0.0025, cast: false });
    for (const s of [-1, 1]) add(this.group, rbox(w / 2 - 0.006, 0.006, h - 0.004, 0.002), mats.paper, { x: s * (w / 4), y: 0.006, cast: false });
    add(this.group, leaf, new MeshStandardMaterial({ map: this.map, roughness: 0.9, emissive: 0xffffff, emissiveMap: this.map, emissiveIntensity: 0.14 }), { cast: false });
    for (const s of [-1, 1]) for (const e of [-1, 1]) add(this.group, rbox(0.018, 0.006, 0.018, 0.002), mats.brass, { x: s * (w / 2 - 0.001), y: 0.003, z: e * (h / 2 - 0.002), cast: false });
    this.group.userData.dynamic = true;
  }

  say(pages: readonly [Page, Page]): void {
    const all = JSON.stringify(pages);
    if (all === this.said) return;
    this.said = all;
    const g = this.canvas.getContext('2d')!, W = this.canvas.width, H = this.canvas.height;
    g.fillStyle = CREAM; g.fillRect(0, 0, W, H);
    const fold = g.createLinearGradient(W / 2 - 150, 0, W / 2 + 150, 0);
    fold.addColorStop(0, 'rgba(70,44,18,0)'); fold.addColorStop(0.5, 'rgba(70,44,18,0.55)'); fold.addColorStop(1, 'rgba(70,44,18,0)');
    pages.forEach((p, i) => {
      const x0 = (i * W) / 2, x = x0 + W / 4;
      g.strokeStyle = 'rgba(74,104,140,0.32)'; g.lineWidth = 2;
      for (let y = 235; y < H - 60; y += 82) { g.beginPath(); g.moveTo(x0 + 50, y); g.lineTo(x0 + W / 2 - 50, y); g.stroke(); }
      g.strokeStyle = 'rgba(160,40,40,0.4)'; g.beginPath(); g.moveTo(x0 + 105, 60); g.lineTo(x0 + 105, H - 60); g.moveTo(x0 + W / 2 - 105, 60); g.lineTo(x0 + W / 2 - 105, H - 60); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = WINE; fitted(g, p.head, x, 130, 76, W / 2 - 240);
      g.fillStyle = INK; fitted(g, p.big, x, 345, 150, W / 2 - 200);
      p.lines.forEach((line, k) => fitted(g, line, x, 565 + k * 105, 62, W / 2 - 150, '600'));
    });
    g.fillStyle = fold; g.fillRect(W / 2 - 150, 0, 300, H);
    this.map.needsUpdate = true;
  }
}

export class DeskView {
  readonly group = new Group();
  private book: AccountBook;
  private plates = [new Plate(0.15, 0.042), new Plate(0.15, 0.042)];

  constructor(mats: Materials) {
    const x = CASHIER.x + DESK.grille + 0.137;
    this.book = new AccountBook(mats);
    this.book.group.position.set(x, DESK.top, CASHIER.z); this.book.group.rotation.y = Math.PI / 2;
    this.plates.forEach((p, i) => { p.group.position.set(x - 0.068, DESK.top + 0.002, CASHIER.z + (i ? -0.27 : 0.27)); p.group.rotation.y = Math.PI / 2; });
    this.group.add(this.book.group, ...this.plates.map((p) => p.group));
  }
  slide(out: number): void { this.book.group.position.x = CASHIER.x + DESK.grille - 0.11 + 0.247 * out; }
  say(pages: readonly [Page, Page], plates: readonly (Engraving | null)[]): void { this.book.say(pages); this.plates.forEach((p, i) => p.say(plates[i] ?? null)); }
}
