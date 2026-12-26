import { CanvasTexture, Group, Mesh, MeshBasicMaterial, SRGBColorSpace, type Camera } from 'three';
import { BOOKS } from './books';
import { leaf } from './book';

const WIDE = 760, HIGH = 1108, SIDE = 92, TOP = 134, SIZE = 35, STEP = 50;
/** A page as it is set: lines of type, each at its height. */
interface Set { lines: { text: string; y: number; title?: boolean; last?: boolean }[] }

/** Breaks a book into pages. `width` measures a line of type, and `key` gives what stands on a key. */
export function typeset(text: readonly string[], width: (line: string, title: boolean) => number, key: (code: string) => string): Set[] {
  const pages: Set[] = [{ lines: [] }], room = WIDE - SIDE * 2, foot = HIGH - 104;
  let y = TOP;
  const turn = (): void => { pages.push({ lines: [] }); y = TOP; };
  for (const raw of text) {
    const title = raw.startsWith('# '), words = (title ? raw.slice(2) : raw).replace(/\[(\w+)\]/g, (_, c: string) => key(c)).split(' '), step = title ? 64 : STEP;
    if (title && pages[pages.length - 1].lines.length) turn();
    let line = '';
    const put = (last: boolean): void => { if (y > foot) turn(); pages[pages.length - 1].lines.push({ text: line, y, title, last }); y += step; };
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (line && width(next, title) > room) { put(false); line = w; } else line = next;
    }
    put(true);
    y += title ? 26 : 22;
  }
  return pages;
}

const FONT = { title: '700 50px Georgia, "Times New Roman", serif', body: `${SIZE}px Georgia, "Times New Roman", serif`, small: 'italic 26px Georgia, serif' };

/** A book held up before the reader's own eyes: two pages of it at a time. */
export class Reader {
  readonly group = new Group();
  private canvases = [document.createElement('canvas'), document.createElement('canvas')];
  private textures: CanvasTexture[];
  private pages: Set[] = [];
  private which = -1;
  private spread = 0;
  private shown = 0;

  constructor() {
    this.textures = this.canvases.map((c) => { c.width = WIDE; c.height = HIGH; const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; });
    const w = 0.118, h = 0.172;
    this.textures.forEach((map, i) => {
      const side = i ? 1 : -1;
      // Drawn over the room, whatever stands close by.
      const cover = new Mesh(leaf(side, w + 0.005, h + 0.009, 0.004), new MeshBasicMaterial({ color: 0x2a0f0b, depthTest: false, transparent: true })), page = new Mesh(leaf(side, w, h), new MeshBasicMaterial({ map, depthTest: false, transparent: true }));
      cover.position.y = -0.002; cover.renderOrder = 900; page.renderOrder = 901;
      this.group.add(cover, page);
    });
    this.group.visible = false;
    this.group.userData.dynamic = true;
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  get at(): { page: number; of: number } { return { page: this.spread + 1, of: Math.ceil(this.pages.length / 2) }; }

  open(which: number, key: (code: string) => string): void {
    const g = this.canvases[0].getContext('2d')!;
    if (which !== this.which) this.spread = 0;
    this.which = which;
    this.pages = typeset(BOOKS[which].text, (l, title) => { g.font = title ? FONT.title : FONT.body; return g.measureText(l).width; }, key);
    this.spread = Math.min(this.spread, this.at.of - 1);
    this.paint();
  }

  /** Turns a page. Says whether there was one. */
  turn(by: -1 | 1): boolean {
    const to = this.spread + by;
    if (to < 0 || to >= this.at.of) return false;
    this.spread = to;
    this.paint();
    return true;
  }

  private paint(): void {
    this.canvases.forEach((c, i) => {
      const g = c.getContext('2d')!, n = this.spread * 2 + i, p = this.pages[n], shade = g.createLinearGradient(i ? 0 : WIDE, 0, i ? WIDE : 0, 0);
      g.fillStyle = '#cdb88e'; g.fillRect(0, 0, WIDE, HIGH);
      shade.addColorStop(0, 'rgba(50,28,10,.5)'); shade.addColorStop(0.14, 'rgba(50,28,10,.1)'); shade.addColorStop(0.5, 'rgba(50,28,10,0)'); shade.addColorStop(1, 'rgba(50,28,10,.14)');
      g.fillStyle = shade; g.fillRect(0, 0, WIDE, HIGH);
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      for (const l of p?.lines ?? []) {
        g.font = l.title ? FONT.title : FONT.body; g.fillStyle = l.title ? '#5e1a15' : '#2a1a0e';
        g.fillText(l.text, SIDE, l.y);
      }
      g.font = FONT.small; g.fillStyle = '#6b4f30'; g.textAlign = 'center';
      if (p) g.fillText(String(n + 1), WIDE / 2, HIGH - 42);
      if (!i) { g.textAlign = 'left'; g.fillText(BOOKS[this.which].title, SIDE, 52); }
      this.textures[i].needsUpdate = true;
    });
  }

  /** Once the camera is where it goes: the book comes up before it, and goes down again. */
  place(camera: Camera, dt: number, reading: boolean): void {
    this.shown += ((reading ? 1 : 0) - this.shown) * (1 - Math.exp(-9 * dt));
    this.group.visible = this.shown > 0.01;
    if (!this.group.visible) return;
    camera.updateMatrixWorld();
    this.group.position.set(0, 0.026 - 0.2 * (1 - this.shown), -0.3).applyMatrix4(camera.matrixWorld);
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateX(Math.PI / 2 - 0.12);
  }
}
