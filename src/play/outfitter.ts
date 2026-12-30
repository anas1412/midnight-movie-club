import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, SRGBColorSpace, Vector2 } from 'three';
import type { Hue } from '../characters/catalogue';
import { leaf, PAGE } from './book';
import { nearest, type Way } from './nearest';
import { EVERYTHING, GUESTS, HIGH, layOut, placeAfter, PRINT, TABBED, TABS, WIDE, type Deed, type Place, type Spot, type Stock } from './outfitter-pages';

export interface OutfitterActions {
  guest(i: number): void;
  wear(rail: number, n: number): void;
  look(rail: number): void;
  done(): void;
  back(): void;
  rustle(): void;
  key(what: 'done' | 'back'): string;
}

const FINE = 1.25, AWAY = 0.3, FLAP = (PAGE.w * TABBED) / WIDE, ACROSS = PAGE.w * 2 + FLAP + 0.004;
const INK = '#120802', RED = '#6a120c', SOFT = '#38240f', FAINT = '#8a7350';
const SERIF = 'Georgia, "Times New Roman", serif', KIND = `italic 34px ${SERIF}`, NAME = `32px ${SERIF}`;
const CLOTH: Record<Hue, string> = { black: '#1b191d', grey: '#808188', pale: '#f0e8d6', brown: '#6d4a2c', red: '#8a1f28', green: '#2c5740', blue: '#2b456d', metal: '#c9a24a' };

export class Outfitter {
  readonly group = new Group();
  private canvases = [WIDE, WIDE, TABBED].map((w) => { const c = document.createElement('canvas'); c.width = w * FINE; c.height = HIGH * FINE; return c; });
  private textures = this.canvases.map((c) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; });
  private sheets: Mesh[];
  private prints = new Map<string, HTMLImageElement>();
  private stock: Stock | null = null;
  private place: Place = { tab: EVERYTHING, kind: '', hue: '', spread: 0 };
  private spots: Spot[] = [];
  private of = 1;
  private note = '';
  private at = '';
  private drawn = ['', '', ''];
  private shown = 0;
  private ray = new Raycaster();
  private turnedAt = 0;
  over = false;

  constructor(private on: OutfitterActions) {
    const paper = (map: CanvasTexture): MeshBasicMaterial => new MeshBasicMaterial({ map, depthTest: false, transparent: true });
    const flap = new Mesh(new PlaneGeometry(FLAP, PAGE.h).rotateX(-Math.PI / 2).translate(PAGE.w + FLAP / 2 + 0.003, 0, 0), paper(this.textures[2]));
    this.sheets = [new Mesh(leaf(-1), paper(this.textures[0])), new Mesh(leaf(1), paper(this.textures[1])), flap];
    for (const side of [-1, 1] as const) {
      const cover = new Mesh(leaf(side, PAGE.w + 0.004, PAGE.h + 0.008, 0.004), new MeshBasicMaterial({ color: 0x3a1210, depthTest: false, transparent: true }));
      cover.position.y = -0.002; cover.renderOrder = 910;
      this.group.add(cover);
    }
    this.sheets.forEach((m, k) => { m.renderOrder = k === 2 ? 911 : 912; });
    this.group.add(...this.sheets);
    this.group.visible = false;
    this.group.userData.dynamic = true;
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  open(): void {
    this.place = { tab: EVERYTHING, kind: '', hue: '', spread: 0 };
    this.at = '';
    this.draw();
  }

  show(stock: Stock, note: string): void {
    this.stock = stock;
    this.note = note;
    this.draw();
  }

  private draw(): void {
    if (!this.stock) return;
    const g = this.canvases[0].getContext('2d')!;
    g.font = KIND;
    const { spots, spread, of } = layOut(this.stock, this.place, (text) => g.measureText(text).width);
    this.spots = spots; this.of = of;
    this.place = { ...this.place, spread };
    for (const page of [0, 1, 2] as const) {
      const mine = spots.filter((s) => s.page === page), now = JSON.stringify([mine, mine.find((s) => s.id === this.at)?.id, page ? '' : this.note, spread, mine.map((s) => this.print(s.picture) !== null), this.on.key('done'), this.on.key('back')]);
      if (now === this.drawn[page]) continue;
      this.drawn[page] = now;
      this.paint(page, mine);
      this.textures[page].needsUpdate = true;
    }
  }

  private print(picture: string): HTMLImageElement | null {
    if (!picture) return null;
    let img = this.prints.get(picture);
    if (!img) {
      this.prints.set(picture, (img = new Image()));
      img.onload = () => this.draw();
      img.src = `${import.meta.env.BASE_URL}catalogue/${picture}.webp`;
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  private paint(page: 0 | 1 | 2, spots: Spot[]): void {
    const c = this.canvases[page], g = c.getContext('2d')!;
    g.setTransform(FINE, 0, 0, FINE, 0, 0);
    g.clearRect(0, 0, WIDE, HIGH);
    g.textBaseline = 'alphabetic';
    if (page === 2) { for (const s of spots) this.flap(g, s); return; }
    g.fillStyle = '#d6c39b'; g.fillRect(0, 0, WIDE, HIGH);
    const shade = g.createLinearGradient(page ? 0 : WIDE, 0, page ? WIDE : 0, 0);
    shade.addColorStop(0, 'rgba(50,28,10,.5)'); shade.addColorStop(0.09, 'rgba(50,28,10,.1)'); shade.addColorStop(0.4, 'rgba(50,28,10,0)'); shade.addColorStop(1, 'rgba(50,28,10,.12)');
    g.fillStyle = shade; g.fillRect(0, 0, WIDE, HIGH);
    g.strokeStyle = '#9c8258'; g.lineWidth = 2;
    for (const y of [198, HIGH - 106]) { g.beginPath(); g.moveTo(66, y); g.lineTo(WIDE - 66, y); g.stroke(); }
    if (!page) {
      g.textAlign = 'left'; g.fillStyle = '#5e1a15'; g.font = `700 60px ${SERIF}`;
      g.fillText(TABS[this.place.tab], 66, 108);
      g.textAlign = 'right'; g.fillStyle = SOFT; g.font = `italic 31px ${SERIF}`;
      g.fillText(this.note, WIDE - 66, 104);
    } else if (this.place.tab !== GUESTS) {
      const on = this.spots.find((s) => s.deed.do === 'hue' && (s.id === this.at || (s.on && !this.spots.some((o) => o.deed.do === 'hue' && o.id === this.at))));
      g.textAlign = 'left'; g.fillStyle = SOFT; g.font = `italic 31px ${SERIF}`;
      g.fillText(on ? on.text : 'Pick a colour', 70, 74);
    }
    for (const s of spots) {
      const x = s.left - page * WIDE, w = s.right - s.left, held = s.id === this.at;
      g.globalAlpha = 1;
      if (s.deed.do === 'wear' || s.deed.do === 'guest') this.goods(g, s, x, w, held);
      else if (s.deed.do === 'hue') this.swatch(g, s, x, held);
      else this.words(g, s, x, w, held);
    }
    g.globalAlpha = 1;
  }

  private flap(g: CanvasRenderingContext2D, s: Spot): void {
    const h = s.bottom - s.top, held = s.id === this.at;
    g.fillStyle = s.on ? '#d6c39b' : held ? '#a8443a' : '#7c2a22';
    g.beginPath(); g.roundRect(-20, s.top, TABBED + (s.on ? 14 : 4), h, 20); g.fill();
    g.fillStyle = s.on ? '#5e1a15' : '#f0dfb6'; g.textAlign = 'center'; g.font = `700 32px ${SERIF}`;
    g.fillText(s.text, TABBED / 2 + 6, s.top + h / 2 + 10, TABBED - 34);
  }

  private words(g: CanvasRenderingContext2D, s: Spot, x: number, w: number, held: boolean): void {
    const kind = s.deed.do === 'kind', key = s.deed.do === 'done' || s.deed.do === 'back' ? this.on.key(s.deed.do) : '';
    g.font = kind ? KIND : key ? `700 34px ${SERIF}` : `italic 28px ${SERIF}`;
    g.globalAlpha = s.off ? 0.35 : 1;
    g.fillStyle = held || s.on || s.deed.do === 'done' ? RED : INK;
    const long = g.measureText(s.text).width, base = s.top + 37, right = s.deed.do === 'done' || (s.deed.do === 'turn' && s.deed.by < 0), from = right ? x + w - 8 - long : x + 8;
    g.textAlign = 'left';
    g.fillText(s.text, from, base);
    if (s.on || held) { g.fillRect(from, base + 7, long, 3); }
    if (!key) return;
    const kx = right ? from - 60 : from + long + 18;
    g.strokeStyle = g.fillStyle; g.lineWidth = 2.5;
    g.beginPath(); g.roundRect(kx, base - 32, 42, 42, 8); g.stroke();
    g.font = `700 26px ${SERIF}`; g.textAlign = 'center'; g.fillText(key, kx + 21, base - 2, 36);
  }

  private swatch(g: CanvasRenderingContext2D, s: Spot, x: number, held: boolean): void {
    const hue = (s.deed as Extract<Deed, { do: 'hue' }>).hue, y = s.top, teeth = 9, size = 68, cx = x + 42, cy = y + 42, bite = size / teeth;
    g.globalAlpha = s.off ? 0.22 : 1;
    g.save();
    g.translate(cx, cy); g.rotate(((x * 7) % 5 - 2) * 0.02);
    g.beginPath();
    for (let side = 0; side < 4; side++) for (let k = 0; k < teeth; k++) {
      const c = Math.round(Math.cos((side * Math.PI) / 2)), n = Math.round(Math.sin((side * Math.PI) / 2));
      for (const [u, v] of [[-size / 2 + k * bite, -size / 2], [-size / 2 + (k + 0.5) * bite, -size / 2 - 4]]) g.lineTo(u * c - v * n, u * n + v * c);
    }
    g.closePath();
    g.shadowColor = 'rgba(40,20,5,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 3;
    if (hue === 'metal') { const two = g.createLinearGradient(-20, -20, 20, 20); two.addColorStop(0.49, '#c39a3e'); two.addColorStop(0.51, '#aeb3bb'); g.fillStyle = two; } else g.fillStyle = CLOTH[hue];
    g.fill();
    g.restore();
    if (!s.on && !held) return;
    g.strokeStyle = s.on ? RED : FAINT; g.lineWidth = s.on ? 6 : 4;
    g.beginPath(); g.ellipse(cx, cy, 50, 49, -0.2, 0, Math.PI * 2); g.stroke();
  }

  private goods(g: CanvasRenderingContext2D, s: Spot, x: number, w: number, held: boolean): void {
    const px = x + (w - PRINT) / 2, py = s.top + 14, img = this.print(s.picture);
    g.globalAlpha = s.off && !s.on ? 0.4 : 1;
    g.save();
    g.shadowColor = 'rgba(40,20,5,.45)'; g.shadowBlur = held ? 16 : 7; g.shadowOffsetY = held ? 6 : 3;
    g.fillStyle = '#efe4c8'; g.fillRect(px, py, PRINT, PRINT);
    g.restore();
    g.fillStyle = '#c4b08a'; g.fillRect(px + 8, py + 8, PRINT - 16, PRINT - 16);
    if (img) g.drawImage(img, px + 8, py + 8, PRINT - 16, PRINT - 16);
    else if (!s.picture) {
      const cx = px + PRINT / 2, cy = py + PRINT / 2;
      g.strokeStyle = '#8f7850'; g.lineWidth = 6;
      g.beginPath(); g.arc(cx, cy, 38, 0, Math.PI * 2); g.moveTo(cx - 27, cy - 27); g.lineTo(cx + 27, cy + 27); g.stroke();
    }
    if (held) { g.strokeStyle = '#5a3a1a'; g.lineWidth = 5; g.strokeRect(px - 4, py - 4, PRINT + 8, PRINT + 8); }
    if (s.on) {
      g.strokeStyle = RED; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.ellipse(px + PRINT / 2, py + PRINT / 2, PRINT * 0.53, PRINT * 0.5, -0.12, 0.5, Math.PI * 2 + 0.75); g.stroke();
    }
    g.textAlign = 'center'; g.font = NAME; g.fillStyle = s.on ? RED : INK;
    const lines: string[] = [];
    for (const word of s.text.split(' ')) { const last = lines[lines.length - 1]; if (last && g.measureText(`${last} ${word}`).width < w - 6) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    let y = py + PRINT + 31;
    for (const l of lines) { g.fillText(l, x + w / 2, y, w - 4); y += 30; }
    if (!s.under) return;
    g.font = `italic 26px ${SERIF}`; g.fillStyle = SOFT;
    g.fillText(s.under, x + w / 2, y, w - 4);
  }

  private run(deed: Deed): void {
    if (deed.do === 'wear') this.on.wear(deed.rail, deed.n);
    else if (deed.do === 'guest') this.on.guest(deed.i);
    else if (deed.do === 'done') this.on.done();
    else if (deed.do === 'back') this.on.back();
    else {
      this.place = placeAfter(this.place, deed);
      if (deed.do === 'tab') this.on.look(deed.tab === GUESTS ? 0 : deed.tab);
      if (deed.do === 'tab' || deed.do === 'turn') this.on.rustle();
      this.draw();
    }
  }

  turn(by: -1 | 1): boolean {
    if (this.place.spread + by < 0 || this.place.spread + by >= this.of) return false;
    if (performance.now() - this.turnedAt > 300) { this.turnedAt = performance.now(); this.run({ do: 'turn', by }); }
    return true;
  }

  move(way: Way): void {
    const all = this.spots.filter((s) => !s.off), from = all.find((s) => s.id === this.at), goods = all.filter((s) => s.picture || s.deed.do === 'wear');
    const next = from ? nearest(from, all.filter((s) => s !== from), (s) => s, way) : goods.find((s) => s.on) ?? goods[0] ?? all[0];
    if (from && goods.includes(from) && (way === 'left' || way === 'right') && !(next && goods.includes(next)) && this.turn(way === 'left' ? -1 : 1)) {
      const fresh = this.spots.filter((s) => !s.off && (s.picture || s.deed.do === 'wear'));
      this.at = (way === 'right' ? fresh[0] : fresh[fresh.length - 1])?.id ?? '';
    } else if (next) this.at = next.id;
    this.draw();
  }

  press(): void {
    const s = this.spots.find((o) => o.id === this.at);
    if (s && !s.off) this.run(s.deed);
  }

  point(x: number, y: number, camera: PerspectiveCamera): boolean {
    this.ray.setFromCamera(new Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
    this.group.updateMatrixWorld(true);
    const hits = this.group.visible ? this.sheets.flatMap((m, page) => this.ray.intersectObject(m, false).slice(0, 1).map((h) => ({ page, uv: h.uv! }))) : [], hit = hits[0];
    this.over = hit !== undefined && (hit.page < 2 || this.spots.some((s) => s.page === 2 && this.within(s, hit)));
    const s = hit && this.spots.find((o) => o.page === hit.page && !o.off && this.within(o, hit)), at = s?.id ?? '';
    if (at !== this.at) { this.at = at; this.draw(); }
    return s !== undefined;
  }
  private within(s: Spot, { page, uv }: { page: number; uv: Vector2 }): boolean {
    const x = page * WIDE + uv.x * (page === 2 ? TABBED : WIDE), y = (1 - uv.y) * HIGH;
    return x >= s.left && x <= s.right && y >= s.top && y <= s.bottom;
  }

  static frame(camera: PerspectiveCamera): { scale: number; x: number; y: number; left: number; top: number } {
    const high = Math.tan((camera.fov * Math.PI) / 360) * AWAY, wide = high * camera.aspect, beside = camera.aspect >= 1;
    const scale = Math.min(((beside ? 0.62 : 0.94) * 2 * wide) / ACROSS, ((beside ? 0.93 : 0.6) * 2 * high) / (PAGE.h + 0.008));
    const x = (beside ? 0.965 * wide : (ACROSS / 2) * scale) - (PAGE.w + FLAP) * scale, y = beside ? 0 : -0.97 * high + (PAGE.h / 2 + 0.004) * scale;
    return { scale, x, y, left: beside ? (x - PAGE.w * scale + wide) / (2 * wide) : 1, top: beside ? 1 : (high - y - (PAGE.h / 2) * scale) / (2 * high) };
  }

  hold(camera: PerspectiveCamera, dt: number, open: boolean): void {
    this.shown += ((open ? 1 : 0) - this.shown) * (1 - Math.exp(-9 * dt));
    if (!open) this.over = false;
    this.group.visible = this.shown > 0.01;
    if (!this.group.visible) return;
    const { scale, x, y } = Outfitter.frame(camera);
    camera.updateMatrixWorld();
    this.group.position.set(x, y - 0.4 * (1 - this.shown), -AWAY).applyMatrix4(camera.matrixWorld);
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateX(Math.PI / 2);
    this.group.scale.setScalar(scale);
  }
}
