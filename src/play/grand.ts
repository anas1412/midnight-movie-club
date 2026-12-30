import { BoxGeometry, CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Plane, PlaneGeometry, SRGBColorSpace, Vector3, type Ray } from 'three';
import { labelFor, type Layout } from '../core/keyboard-layout';
import { damp, lerp } from '../core/math';
import type { Materials } from '../render/materials/library';
import { BLACK_KEY, KEY_LEVEL, STAND, WHITE_KEY } from '../world/props/piano';
import { HIGHEST, isBlack, keyAt, KEY_OF, KEY_WIDTH, LOWEST, nameOf, noteOf } from './piano';
import { clockOf, SONGS, type Stroke } from './songs';

const FIRST = 21, LAST = 108, DIP = 0.05;
const WIDE = 848, HIGH = 1048, INK = '#2a1a0e', RED = '#8a1c14', FAINT = '#6b4f30';
export const GUIDE = { keys: 17, px: 128, tall: 236, row: 102, wide: 17 * KEY_WIDTH, high: 236 / 128 * KEY_WIDTH, y: 0.772, z: 0.431, lean: 0.3 };
export function guideUnder(x: number, y: number, octave: number): number | null {
  const low = LOWEST + octave * 12, at = keyAt(low) - KEY_WIDTH / 2 + x;
  if (x < 0 || x > GUIDE.wide || y < 0 || y > GUIDE.tall) return null;
  if (y < GUIDE.row) for (let n = low; n <= low + HIGHEST - LOWEST; n++) if (isBlack(n) && Math.abs(at - keyAt(n)) < KEY_WIDTH * 0.34) return n;
  return low + Array.from({ length: HIGHEST - LOWEST + 1 }, (_, k) => k).filter((k) => !isBlack(low + k)).find((k) => at <= keyAt(low + k) + KEY_WIDTH / 2 + 1e-6)!;
}
const SERIF = 'Georgia, "Times New Roman", serif';
export type Touch = { note: number } | { song: number } | { key: string } | null;
interface Line { page: number; from: number; to: number; touch: Exclude<Touch, null> }

export const SYSTEMS = 4, ACROSS = 4, SPREAD = SYSTEMS * ACROSS * 2;
export const PER_PAGE = Math.ceil(SONGS.length / 2);
const FIRST_ROW = 172, ROW = 66;
export const whereSong = (i: number): { page: number; y: number } => ({ page: Math.floor(i / PER_PAGE), y: FIRST_ROW + (i % PER_PAGE) * ROW });
export function whereInMusic(at: number): { spread: number; page: number; system: number; along: number } {
  const t = Math.max(0, at), spread = Math.floor(t / SPREAD), system = Math.floor((t - spread * SPREAD) / ACROSS);
  return { spread, page: Math.floor(system / SYSTEMS), system: system % SYSTEMS, along: (t % ACROSS) / ACROSS };
}
const degree = (note: number): number => Math.floor(note / 12) * 7 + [0, 0, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6][note % 12];
export function noteUnder(x: number, z: number): number | null {
  if (z < WHITE_KEY.z - WHITE_KEY.long / 2 || z > WHITE_KEY.z + WHITE_KEY.long / 2) return null;
  if (z < BLACK_KEY.z + BLACK_KEY.long / 2) for (let n = FIRST; n <= LAST; n++) if (isBlack(n) && Math.abs(x - keyAt(n)) < BLACK_KEY.wide / 2) return n;
  for (let n = FIRST; n <= LAST; n++) if (!isBlack(n) && Math.abs(x - keyAt(n)) <= KEY_WIDTH / 2) return n;
  return null;
}

export class Grand {
  readonly group = new Group();
  private whites: InstancedMesh;
  private blacks: InstancedMesh;
  private place = new Map<number, { mesh: InstancedMesh; i: number }>();
  private depth = new Map<number, { now: number; to: number }>();
  private guide: Mesh;
  private strip = document.createElement('canvas');
  private stripMap: CanvasTexture;
  private pages: { canvas: HTMLCanvasElement; map: CanvasTexture; sheet: Mesh }[] = [];
  private lines: Line[] = [];
  private pointer: Mesh;
  private layout: Layout = 'qwerty';
  private octave = 0;
  private choosing = false;
  private at = 0;
  private song = -1;
  private strokes: readonly Stroke[] | null = null;
  private spread = -1;
  private one = new Object3D();
  private hit = new Vector3();

  constructor(mats: Materials) {
    this.group.userData.dynamic = true;
    const count = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i).filter(isBlack).length;
    this.whites = new InstancedMesh(new BoxGeometry(KEY_WIDTH - 0.0012, 0.016, WHITE_KEY.long).translate(0, -0.008, WHITE_KEY.long / 2), mats.paper, LAST - FIRST + 1 - count);
    this.blacks = new InstancedMesh(new BoxGeometry(BLACK_KEY.wide, 0.018, BLACK_KEY.long).translate(0, -0.009, BLACK_KEY.long / 2), mats.bakelite, count);
    for (let n = FIRST, w = 0, b = 0; n <= LAST; n++) { this.place.set(n, isBlack(n) ? { mesh: this.blacks, i: b++ } : { mesh: this.whites, i: w++ }); this.lay(n, 0); }
    for (const m of [this.whites, this.blacks]) { m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); }

    this.strip.width = GUIDE.keys * GUIDE.px; this.strip.height = GUIDE.tall;
    this.stripMap = this.texture(this.strip);
    this.guide = new Mesh(new PlaneGeometry(GUIDE.wide, GUIDE.high), this.printed(this.stripMap));
    this.guide.position.set(0, GUIDE.y, GUIDE.z); this.guide.rotation.x = -GUIDE.lean;
    this.guide.visible = false;
    this.group.add(this.guide);

    for (const side of [-1, 1]) {
      const canvas = document.createElement('canvas');
      canvas.width = WIDE; canvas.height = HIGH;
      const map = this.texture(canvas), sheet = new Mesh(new PlaneGeometry(STAND.wide, STAND.high), this.printed(map));
      sheet.position.set(side * STAND.x, STAND.y, STAND.z); sheet.rotation.set(-0.08, -side * 0.07, 0);
      sheet.receiveShadow = true;
      this.group.add(sheet); this.pages.push({ canvas, map, sheet });
    }
    this.pointer = new Mesh(new PlaneGeometry(0.0007, 0.04), new MeshBasicMaterial({ color: 0x8a1c14, transparent: true, opacity: 0.75 }));
    this.pointer.visible = false;
    this.group.add(this.pointer);
    this.letter(); this.paint();
  }

  private texture(c: HTMLCanvasElement): CanvasTexture { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }

  private printed(map: CanvasTexture): MeshStandardMaterial { return new MeshStandardMaterial({ map, roughness: 0.92, emissiveMap: map, emissive: new Color(0.16, 0.14, 0.11) }); }

  private lay(n: number, dip: number): void {
    const { mesh, i } = this.place.get(n)!, black = isBlack(n), { z, long } = black ? BLACK_KEY : WHITE_KEY, o = this.one;
    o.position.set(keyAt(n), black ? KEY_LEVEL.black : KEY_LEVEL.white, z - long / 2); o.rotation.set(dip * DIP, 0, 0);
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix as Matrix4); mesh.instanceMatrix.needsUpdate = true;
  }

  private letter(): void {
    const g = this.strip.getContext('2d')!, { px, tall } = GUIDE, low = LOWEST + this.octave * 12, left = keyAt(low) - KEY_WIDTH / 2;
    this.guide.position.x = left + GUIDE.wide / 2;
    g.fillStyle = '#e2d2ab'; g.fillRect(0, 0, this.strip.width, tall);
    g.textBaseline = 'alphabetic';
    for (const black of [false, true]) for (let k = 0; k <= HIGHEST - LOWEST; k++) {
      const n = low + k, x = ((keyAt(n) - left) / KEY_WIDTH) * px, key = labelFor(KEY_OF.get(LOWEST + k)!, this.layout);
      if (isBlack(n) !== black) continue;
      if (black) { g.fillStyle = '#1c120c'; g.fillRect(x - px * 0.34, 0, px * 0.68, GUIDE.row); this.write(g, key, x, GUIDE.row - 20, 88, '#fff3d6', 'center', '700'); continue; }
      g.strokeStyle = '#a98c60'; g.lineWidth = 2; g.strokeRect(x - px / 2, -4, px, tall + 8);
      this.write(g, key, x, tall - 40, 92, RED, 'center', '700');
      this.write(g, nameOf(n), x, tall - 8, 30, FAINT, 'center');
    }
    this.stripMap.needsUpdate = true;
  }

  private paint(): void {
    this.lines = [];
    const draw = this.pages.map((p) => {
      const g = p.canvas.getContext('2d')!;
      g.fillStyle = '#e2d2ab'; g.fillRect(0, 0, WIDE, HIGH);
      p.map.needsUpdate = true; g.textBaseline = 'alphabetic';
      return g;
    });
    if (this.song >= 0) this.engrave(draw); else if (this.choosing) this.list(draw); else this.teach(draw);
  }
  private write(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, ink = INK, align: CanvasTextAlign = 'left', style = ''): void { g.font = `${style} ${size}px ${SERIF}`; g.fillStyle = ink; g.textAlign = align; g.fillText(text, x, y); }
  private touch(page: number, y: number, touch: Exclude<Touch, null>, high = ROW): void { this.lines.push({ page, from: y - high * 0.7, to: y + high * 0.3, touch }); }
  private foot(g: CanvasRenderingContext2D, page: number, code: string, key: string, text: string): void {
    this.write(g, `${key}  `, WIDE / 2, HIGH - 44, 38, RED, 'right', '700'); this.write(g, text, WIDE / 2, HIGH - 44, 38, INK);
    this.touch(page, HIGH - 44, { key: code });
  }

  private teach([l, r]: CanvasRenderingContext2D[]): void {
    this.write(l, 'At the piano', WIDE / 2, 124, 72, RED, 'center', '700');
    ([['Tab', 'Tab', 'songs it plays itself'], ['Space', 'Space', 'hold for the pedal'], ['ArrowLeft', '\u2190', 'an octave lower'], ['ArrowRight', '\u2192', 'an octave higher'], ['ArrowDown', '\u2193', 'step back, see yourself'], ['ArrowUp', '\u2191', 'see your own hands'], ['Escape', 'Esc', 'get up']] as const).forEach(([code, key, does], i) => {
      const y = 240 + i * 114;
      this.write(l, key, 220, y, 58, RED, 'right', '700'); this.write(l, does, 256, y, 50);
      if (code !== 'Space') this.touch(0, y, { key: code }, 108);
    });
    this.write(r, 'Ode to Joy', WIDE / 2, 124, 72, RED, 'center', '700');
    this.write(r, 'Press the letters above the keys', WIDE / 2, 196, 42, FAINT, 'center', 'italic');
    ['E4 E4 F4 G4', 'G4 F4 E4 D4', 'C4 C4 D4 E4', 'E4 D4 D4', 'E4 E4 F4 G4', 'G4 F4 E4 D4', 'C4 C4 D4 E4', 'D4 C4 C4'].forEach((bar, i) => {
      const keys = bar.split(' ').map((n) => labelFor(KEY_OF.get(noteOf(n))!, this.layout));
      keys.forEach((k, j) => this.write(r, k, WIDE / 2 + (j - 1.5) * 130, 306 + i * 92, 66, INK, 'center', '700'));
    });
  }

  private list(draw: CanvasRenderingContext2D[]): void {
    this.write(draw[0], 'Songs it plays itself', WIDE / 2, 96, 58, RED, 'center', '700');
    SONGS.forEach((s, i) => {
      const { page, y } = whereSong(i), g = draw[page], here = i === this.at;
      if (here) { g.fillStyle = 'rgba(138,28,20,.16)'; g.fillRect(36, y - 46, WIDE - 72, ROW); }
      this.write(g, s.name, 60, y, 38, here ? RED : INK, 'left', here ? '700' : '');
      const room = WIDE - 230 - g.measureText(s.name).width; g.font = `italic 28px ${SERIF}`;
      this.write(g, g.measureText(s.by).width < room ? s.by : s.by.split(',')[0], WIDE - 150, y, 28, FAINT, 'right', 'italic');
      this.write(g, clockOf(s.seconds), WIDE - 60, y, 30, FAINT, 'right');
      this.touch(page, y, { song: i });
    });
    this.write(draw[0], '\u2191 \u2193', WIDE / 2 - 24, HIGH - 44, 38, RED, 'right', '700'); this.write(draw[0], 'choose', WIDE / 2, HIGH - 44, 38);
    this.write(draw[1], 'Enter', WIDE / 2 - 170, HIGH - 44, 38, RED, 'right', '700'); this.write(draw[1], 'play', WIDE / 2 - 146, HIGH - 44, 38);
    this.write(draw[1], 'Esc', WIDE / 2 + 170, HIGH - 44, 38, RED, 'right', '700'); this.write(draw[1], 'close', WIDE / 2 + 194, HIGH - 44, 38);
  }

  private engrave(draw: CanvasRenderingContext2D[]): void {
    const s = SONGS[this.song];
    this.write(draw[0], s.name, WIDE / 2, 84, s.name.length > 24 ? 46 : 58, RED, 'center', '700');
    this.write(draw[1], s.by, WIDE / 2, 84, 44, FAINT, 'center', 'italic');
    this.foot(draw[1], 1, 'Enter', 'Enter', 'stop');
    this.write(draw[0], '\u2193', 150, HIGH - 44, 38, RED, 'right', '700'); this.write(draw[0], 'see yourself', 166, HIGH - 44, 38);
    this.write(draw[0], '\u2191', WIDE / 2 + 80, HIGH - 44, 38, RED, 'right', '700'); this.write(draw[0], 'see your hands', WIDE / 2 + 96, HIGH - 44, 38);
    for (const g of draw) for (let k = 0; k < SYSTEMS; k++) {
      const top = MUSIC.top + k * MUSIC.system;
      g.strokeStyle = '#5b4228'; g.lineWidth = 1.6; g.beginPath();
      for (const staff of [0, MUSIC.bass]) for (let l = 0; l < 5; l++) { g.moveTo(MUSIC.left, top + staff + l * MUSIC.gap); g.lineTo(WIDE - MUSIC.left, top + staff + l * MUSIC.gap); }
      for (const x of [MUSIC.left, WIDE - MUSIC.left]) { g.moveTo(x, top); g.lineTo(x, top + MUSIC.bass + 4 * MUSIC.gap); }
      g.stroke();
    }
    const from = Math.max(0, this.spread) * SPREAD;
    for (const [at, n, hard] of this.strokes ?? []) {
      if (!hard || at < from || at >= from + SPREAD) continue;
      const w = whereInMusic(at), g = draw[w.page], high = n >= 60, top = MUSIC.top + w.system * MUSIC.system + (high ? 0 : MUSIC.bass);
      const steps = (high ? degree(77) : degree(57)) - degree(n), x = MUSIC.left + 26 + w.along * (WIDE - MUSIC.left * 2 - 44), y = top + Math.max(-9, Math.min(17, steps)) * MUSIC.gap / 2;
      g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, y, 7, 5, -0.35, 0, Math.PI * 2); g.fill();
      const up = steps >= 4; g.beginPath(); g.moveTo(x + (up ? 6 : -6), y); g.lineTo(x + (up ? 6 : -6), y + (up ? -34 : 34));
      for (let l = -2; l >= steps; l -= 2) if (l >= -9) { g.moveTo(x - 12, top + l * MUSIC.gap / 2); g.lineTo(x + 12, top + l * MUSIC.gap / 2); }
      for (let l = 10; l <= Math.min(17, steps); l += 2) { g.moveTo(x - 12, top + l * MUSIC.gap / 2); g.lineTo(x + 12, top + l * MUSIC.gap / 2); }
      g.stroke();
      if (isBlack(n)) this.write(g, '\u266f', x - 9, y + 7, 22, INK, 'right');
    }
  }

  show(on: boolean): void { this.guide.visible = on; }
  label(layout: Layout): void { if (layout === this.layout) return; this.layout = layout; this.letter(); this.paint(); }
  light(note: number, on: boolean): void {
    if (note < FIRST || note > LAST) return;
    const d = this.depth.get(note);
    if (d) d.to = on ? 1 : 0; else if (on) this.depth.set(note, { now: 0, to: 1 });
  }
  still(): void { for (const d of this.depth.values()) d.to = 0; }
  reach(octave: number): void { this.octave = octave; this.letter(); }
  open(on: boolean, at: number): void { if (on === this.choosing && at === this.at) return; this.choosing = on; this.at = at; this.paint(); }
  playing(i: number, strokes: readonly Stroke[] | null = null): void { this.song = i; this.strokes = strokes; this.spread = 0; this.pointer.visible = i >= 0; this.guide.visible = i < 0; this.paint(); if (i >= 0) this.progress(0); }
  progress(at: number): void {
    const w = whereInMusic(at);
    if (w.spread !== this.spread) { this.spread = w.spread; this.paint(); }
    const x = MUSIC.left + 26 + w.along * (WIDE - MUSIC.left * 2 - 44), y = MUSIC.top + w.system * MUSIC.system + (MUSIC.bass + 4 * MUSIC.gap) / 2, { sheet } = this.pages[w.page];
    this.pointer.position.set((x / WIDE - 0.5) * STAND.wide, (0.5 - y / HIGH) * STAND.high, 0.0012).applyEuler(sheet.rotation).add(sheet.position);
    this.pointer.rotation.copy(sheet.rotation);
  }

  under(ray: Ray): Touch {
    const { x: ox, z: oz } = this.group.position;
    for (const [page, { sheet }] of this.pages.entries()) {
      sheet.updateWorldMatrix(true, false);
      const flat = new Plane().setFromNormalAndCoplanarPoint(new Vector3(0, 0, 1).transformDirection(sheet.matrixWorld), sheet.getWorldPosition(new Vector3()));
      if (!ray.intersectPlane(flat, this.hit)) continue;
      sheet.worldToLocal(this.hit);
      const y = (0.5 - this.hit.y / STAND.high) * HIGH;
      if (Math.abs(this.hit.x) <= STAND.wide / 2 && y >= 0 && y <= HIGH) return this.lines.find((l) => l.page === page && y >= l.from && y < l.to)?.touch ?? null;
    }
    if (this.guide.visible) {
      this.guide.updateWorldMatrix(true, false);
      const flat = new Plane().setFromNormalAndCoplanarPoint(new Vector3(0, 0, 1).transformDirection(this.guide.matrixWorld), this.guide.getWorldPosition(new Vector3()));
      if (ray.intersectPlane(flat, this.hit)) {
        this.guide.worldToLocal(this.hit);
        const note = guideUnder(this.hit.x + GUIDE.wide / 2, (0.5 - this.hit.y / GUIDE.high) * GUIDE.tall, this.octave);
        if (note !== null) return { note };
      }
    }
    if (!ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -KEY_LEVEL.white), this.hit)) return null;
    const note = noteUnder(this.hit.x - ox, this.hit.z - oz);
    return note === null ? null : { note };
  }

  update(dt: number): void {
    for (const [n, d] of this.depth) {
      d.now = lerp(d.now, d.to, damp(d.to ? 60 : 28, dt));
      if (!d.to && d.now < 0.01) { d.now = 0; this.depth.delete(n); }
      this.lay(n, d.now);
    }
  }
}
const MUSIC = { left: 44, top: 146, system: 208, bass: 84, gap: 11 };
