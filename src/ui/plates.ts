import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, Raycaster, SRGBColorSpace, Vector2, type Camera, type Object3D } from 'three';
import { damp } from '../core/math';
import type { Bindings } from '../core/bindings';
import { CARDS, type RoomBoard } from '../net/board';
import { ABOUT_LIMIT } from '../net/protocol';
import type { MenuActions, MenuStep } from './menu';

type Look = 'brass' | 'main' | 'enamel' | 'paper' | 'tile' | 'small'
  | 'inkTitle' | 'ink' | 'inkSmall' | 'inkNote' | 'inkValue'
  | 'slip' | 'slot' | 'gilt'
  | 'typeTitle' | 'type' | 'typeSmall' | 'typeNote' | 'typeValue' | 'typeTile';

export type PlateStyle = 'book' | 'card' | 'board';

type Role = 'title' | 'choice' | 'main' | 'small' | 'info' | 'value' | 'tile';

const STYLES: Record<PlateStyle, Record<Role, Look>> = {
  book: { title: 'inkTitle', choice: 'ink', main: 'ink', small: 'inkSmall', info: 'inkNote', value: 'inkValue', tile: 'inkValue' },
  card: { title: 'typeTitle', choice: 'type', main: 'type', small: 'typeSmall', info: 'typeNote', value: 'typeValue', tile: 'typeTile' },
  board: { title: 'brass', choice: 'enamel', main: 'main', small: 'small', info: 'gilt', value: 'enamel', tile: 'tile' },
};

const BARE = new Set<Look>(['inkTitle', 'ink', 'inkSmall', 'inkNote', 'inkValue', 'typeTitle', 'type', 'typeSmall', 'typeNote', 'typeValue', 'typeTile', 'gilt', 'slot']);
const PAPER = new Set<Look>(['paper', 'slip']);

interface PlateSpec {
  look: Look;
  text: string;
  w: number;
  h: number;
  run?: () => void;
  waiting?: boolean;
  key?: string;
  room?: { guests: number; seats: number; showing: boolean; about: string };
}

interface Plate {
  spec: PlateSpec;
  mesh: Mesh;
  face: MeshStandardMaterial;
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  lit: number;
  marked?: boolean;
}

const DENSITY = 1100;
const AMBER = 0xffa64d;
const PAGE = 0.34;
const MARGIN = 0.13;
const KEPT_SHOWN = 5;
const EDGE = new MeshStandardMaterial({ color: 0xb8923f, metalness: 0.9, roughness: 0.35, envMapIntensity: 3 });
const PAPER_EDGE = new MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.95 });

const HAND = 'italic 400 %px "Segoe Script", "Snell Roundhand", "Apple Chancery", "Brush Script MT", cursive';
const TYPE = '400 %px "Courier New", Courier, "Nimbus Mono PS", monospace';
const GROUNDS: Record<Look, { top: string; bottom: string; ink: string; light: string; font: string; caps: boolean; spacing: number }> = {
  inkTitle: { top: '', bottom: '', ink: '#3a2414', light: '', font: HAND.replace('400', '700'), caps: false, spacing: 0 },
  ink: { top: '', bottom: '', ink: '#1c2238', light: '', font: HAND, caps: false, spacing: 0 },
  inkSmall: { top: '', bottom: '', ink: '#2a1e14', light: '', font: HAND, caps: false, spacing: 0 },
  inkNote: { top: '', bottom: '', ink: '#2c1f12', light: '', font: 'italic 400 %px Georgia, serif', caps: false, spacing: 0 },
  inkValue: { top: '', bottom: '', ink: '#6a1c14', light: '', font: '700 %px Georgia, serif', caps: true, spacing: 0.2 },
  typeTitle: { top: '', bottom: '', ink: '#1a1a1a', light: '', font: TYPE.replace('400', '700'), caps: true, spacing: 0.12 },
  type: { top: '', bottom: '', ink: '#202020', light: '', font: TYPE.replace('400', '700'), caps: true, spacing: 0.06 },
  typeSmall: { top: '', bottom: '', ink: '#2c241c', light: '', font: TYPE.replace('400', '700'), caps: true, spacing: 0.06 },
  typeNote: { top: '', bottom: '', ink: '#2c1f12', light: '', font: TYPE.replace('400', '700'), caps: false, spacing: 0 },
  typeValue: { top: '', bottom: '', ink: '#8a1c14', light: '', font: TYPE.replace('400', '700'), caps: true, spacing: 0.2 },
  typeTile: { top: '', bottom: '', ink: '#202020', light: '', font: TYPE.replace('400', '700'), caps: true, spacing: 0 },
  slip: { top: '#f1e8d2', bottom: '#e0d2b0', ink: '#2c1a0e', light: '', font: '700 %px Georgia, serif', caps: false, spacing: 0.01 },
  slot: { top: '', bottom: '', ink: '#c9a24b', light: '', font: HAND, caps: false, spacing: 0 },
  gilt: { top: '', bottom: '', ink: '#ecd08a', light: '', font: 'italic 400 %px Georgia, serif', caps: false, spacing: 0.02 },
  brass: { top: '#d8b25a', bottom: '#a98634', ink: '#2a1d0a', light: '#f2d998', font: '700 %px Georgia, serif', caps: true, spacing: 0.16 },
  main: { top: '#e2bd62', bottom: '#b08a36', ink: '#1e1405', light: '#fbe7ae', font: '700 %px Georgia, serif', caps: true, spacing: 0.18 },
  small: { top: '#cfa954', bottom: '#9d7c30', ink: '#2a1d0a', light: '#eed39a', font: '700 %px Georgia, serif', caps: true, spacing: 0.16 },
  enamel: { top: '#183a2c', bottom: '#0c2219', ink: '#e2bd62', light: '#05100b', font: '700 %px Georgia, serif', caps: true, spacing: 0.14 },
  paper: { top: '#efe5cc', bottom: '#e2d5b4', ink: '#3b2a18', light: '#fff8e6', font: 'italic 400 %px Georgia, serif', caps: false, spacing: 0 },
  tile: { top: '#d8b25a', bottom: '#a98634', ink: '#2a1d0a', light: '#f2d998', font: '700 %px Georgia, serif', caps: true, spacing: 0 },
};

function paint(p: Plate): void {
  const { canvas: c, spec } = p;
  const g = c.getContext('2d')!, look = GROUNDS[spec.look], W = c.width, H = c.height;
  if (spec.look === 'slip') { paintSlip(p); return; }
  if (BARE.has(spec.look)) { paintBare(p); return; }
  const ground = g.createLinearGradient(0, 0, 0, H);
  ground.addColorStop(0, look.top); ground.addColorStop(1, look.bottom);
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  const metal = !PAPER.has(spec.look);
  if (metal) {
    g.globalAlpha = 0.06;
    for (let y = 0; y < H; y += 3) { g.fillStyle = y % 6 ? '#fff' : '#000'; g.fillRect(0, y, W, 1); }
    g.globalAlpha = 1;
    g.strokeStyle = spec.look === 'enamel' ? '#d9b25a' : 'rgba(40,26,8,.55)'; g.lineWidth = Math.max(2, H * 0.03);
    const inset = Math.min(W, H) * 0.1;
    g.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    if (spec.look !== 'tile' && W > H * 2.5) for (const x of [H * 0.32, W - H * 0.32]) {
      g.fillStyle = '#7a5f26'; g.beginPath(); g.arc(x, H / 2, H * 0.085, 0, 7); g.fill();
      g.strokeStyle = '#3a2a0e'; g.lineWidth = H * 0.025; g.beginPath(); g.moveTo(x - H * 0.06, H / 2 - H * 0.06); g.lineTo(x + H * 0.06, H / 2 + H * 0.06); g.stroke();
    }
  } else {
    g.fillStyle = '#9b2b1e'; g.beginPath(); g.arc(W / 2, H * 0.14, H * 0.07, 0, 7); g.fill();
  }
  const text = look.caps ? spec.text.toUpperCase() : spec.text;
  const lines = text.split('\n');
  let size = spec.look === 'tile' ? H * 0.62 : spec.look === 'paper' ? Math.min(H * 0.3, 44) : PAPER.has(spec.look) ? H * (lines.length > 1 ? 0.28 : 0.36) : H * (lines.length > 1 ? 0.3 : 0.44);
  const room = W > H * 2.5 && metal ? W - H * 0.9 : W * 0.78;
  const ctx = g as CanvasRenderingContext2D & { letterSpacing: string };
  const fit = (): void => {
    g.font = look.font.replace('%', String(Math.round(size)));
    ctx.letterSpacing = `${Math.round(size * look.spacing)}px`;
  };
  fit();
  while (size > 10 && Math.max(...lines.map((l) => g.measureText(l).width)) > room) { size *= 0.92; fit(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const step = size * 1.18, first = H / 2 - ((lines.length - 1) * step) / 2 + (PAPER.has(spec.look) ? H * 0.06 : size * 0.04);
  lines.forEach((line, i) => {
    const y = first + i * step;
    if (metal) { g.fillStyle = look.light; g.fillText(line, W / 2 + 1, y + 2); }
    g.fillStyle = look.ink; g.fillText(line, W / 2, y);
  });
  p.texture.needsUpdate = true;
}

function paintSlip(p: Plate): void {
  const { canvas: c, spec: { room, text } } = p, { guests, seats, showing, about } = room!;
  const g = c.getContext('2d')!, look = GROUNDS.slip, W = c.width, H = c.height, pip = H * 0.115, gap = pip * 2.5;
  const ground = g.createLinearGradient(0, 0, 0, H);
  ground.addColorStop(0, look.top); ground.addColorStop(1, look.bottom);
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#6e1423'; g.lineWidth = Math.max(2, H * 0.025); g.strokeRect(H * 0.09, H * 0.09, W - H * 0.18, H - H * 0.18);
  g.beginPath(); g.arc(H * 0.5, H / 2, H * 0.15, 0, 7); g.fillStyle = showing ? '#f0932b' : '#cbbb98'; g.fill();
  g.strokeStyle = '#7a5f26'; g.lineWidth = H * 0.03; g.stroke();
  const right = W - H * 0.42, first = right - (seats - 1) * gap;
  for (let i = 0; i < seats; i++) {
    g.beginPath(); g.arc(first + i * gap, H / 2, pip, 0, 7);
    if (i < guests) { g.fillStyle = '#6e1423'; g.fill(); } else { g.strokeStyle = '#a08a62'; g.lineWidth = H * 0.025; g.stroke(); }
  }
  const from = H * 0.9, wide = first - pip * 2.5 - from;
  const line = (words: string, font: string, most: number, y: number): void => {
    let size = most;
    const fit = (): void => { g.font = font.replace('%', String(Math.round(size))); };
    for (fit(); size > 10 && g.measureText(words).width > wide; fit()) size *= 0.94;
    g.fillText(words, from, y);
  };
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = look.ink;
  line(text, look.font, H * (about ? 0.38 : 0.46), H * (about ? 0.34 : 0.53));
  if (about) line(about, GROUNDS.gilt.font, H * 0.3, H * 0.7);
  p.texture.needsUpdate = true;
}

function paintSlot({ canvas: c, texture }: Plate): void {
  const g = c.getContext('2d')!, W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(20,4,6,.34)'; g.fillRect(0, H * 0.06, W, H * 0.88);
  g.fillStyle = '#c9a24b'; g.fillRect(0, H * 0.9, W, H * 0.06);
  texture.needsUpdate = true;
}

function paintBare(p: Plate): void {
  if (p.spec.look === 'slot') { paintSlot(p); return; }
  const { canvas: c, spec } = p;
  const g = c.getContext('2d')!, look = GROUNDS[spec.look], W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  const ctx = g as CanvasRenderingContext2D & { letterSpacing: string };
  const ink = p.marked ? '#9a2412' : look.ink;
  g.strokeStyle = ink; g.fillStyle = ink;
  if (spec.look === 'typeTile') {
    g.lineWidth = Math.max(2, W * 0.05);
    g.beginPath(); g.moveTo(W * 0.12, H * 0.86); g.lineTo(W * 0.88, H * 0.86); g.stroke();
  }
  const text = look.caps ? spec.text.toUpperCase() : spec.text;
  const lines = text.split('\n');
  const hand = look.font.includes('cursive');
  let size = spec.look === 'typeTile' ? H * 0.6 : lines.length > 1 ? H / (lines.length * 1.25) : H * (hand ? 0.56 : 0.5);
  const left = spec.look.startsWith('ink') && !!spec.run;
  const x = left ? W * MARGIN : W / 2;
  const room = left ? W * (1 - MARGIN - 0.04) : W * 0.94;
  const fit = (): void => { g.font = look.font.replace('%', String(Math.round(size))); ctx.letterSpacing = `${Math.round(size * look.spacing)}px`; };
  fit();
  while (size > 10 && Math.max(...lines.map((l) => g.measureText(l).width)) > room) { size *= 0.92; fit(); }
  g.textAlign = left ? 'left' : 'center'; g.textBaseline = 'middle';
  const step = size * 1.2, first = H / 2 - ((lines.length - 1) * step) / 2;
  lines.forEach((line, i) => g.fillText(line, x, first + i * step));
  if (spec.run) {
    const width = Math.max(...lines.map((l) => g.measureText(l).width));
    g.globalAlpha = p.marked ? 0.95 : 0.8; g.lineWidth = Math.max(2, H * (p.marked ? 0.055 : 0.03));
    const y = H * 0.84;
    g.beginPath();
    if (left) { g.moveTo(x, y); g.lineTo(W * 0.96, y); } else { g.moveTo(W / 2 - width / 2, y); g.lineTo(W / 2 + width / 2, y); }
    g.stroke();
    g.globalAlpha = 1;
    if (p.marked && left) {
      g.lineWidth = Math.max(3, H * 0.07); g.lineCap = 'round'; g.lineJoin = 'round';
      const t = Math.min(H * 0.5, W * MARGIN * 0.8), x0 = W * MARGIN - t * 1.15, y0 = H * 0.5;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + t * 0.35, y0 + t * 0.4); g.lineTo(x0 + t, y0 - t * 0.55); g.stroke();
    }
    if (p.marked && !left) {
      g.textAlign = 'center';
      g.fillText('>', W / 2 - width / 2 - size * 0.9, first);
      g.fillText('<', W / 2 + width / 2 + size * 0.9, first);
    }
  }
  p.texture.needsUpdate = true;
}

const leaving = (text: string): string => `Space: ${text.toLowerCase()}`;

export function codeLetter(code: string, key: string): string {
  if (/^(Digit|Numpad)[0-9]$/.test(code)) return code.slice(-1);
  if (/^[a-z]$/i.test(key)) return key.toUpperCase();
  return /^Key[A-Z]$/.test(code) && /^\p{L}$/u.test(key) ? code.slice(-1) : '';
}

export class Plates {
  private plates: Plate[] = [];
  private note: Plate | null = null;
  private noteText = '';
  private current: MenuStep = { step: 'rest', title: '', hint: '' };
  private focus = -1;
  private choices: Plate[] = [];
  private primary: (() => void) | null = null;
  private code = '';
  private finding = false;
  private line = '';
  private turned = 0;
  private ray = new Raycaster();
  private pointer = new Vector2();
  private hovered: Plate | null = null;
  get active(): boolean { return this.on; }
  set active(on: boolean) {
    if (on && !this.on) this.since = performance.now();
    if (!on) this.finding = false;
    this.on = on;
  }
  private on = false;
  private since = 0;

  constructor(private face: Object3D, private style: PlateStyle, private camera: Camera, private canvas: HTMLCanvasElement, private bindings: Bindings, private act: MenuActions) {
    const aim = (e: MouseEvent): void => {
      const r = canvas.getBoundingClientRect();
      this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.pick();
    };
    canvas.addEventListener('pointermove', (e) => { if (this.active) aim(e); });
    canvas.addEventListener('click', (e) => {
      if (!this.active) return;
      aim(e);
      this.hovered?.spec.run?.();
    });
    addEventListener('keydown', this.onKey);
    canvas.addEventListener('wheel', (e) => {
      if (!this.active || this.current.step !== 'rooms' || e.timeStamp - this.turned < 250 || !e.deltaY) return;
      this.turned = e.timeStamp;
      this.act.page(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
    addEventListener('paste', (e) => {
      if (!this.active || (this.current.step !== 'code' && this.current.step !== 'about')) return;
      const text = e.clipboardData?.getData('text') ?? '';
      if (this.current.step === 'about') { this.write(this.line + text); e.preventDefault(); return; }
      const found = /[?&]room=([A-Za-z0-9]{6})/.exec(text)?.[1] ?? text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      this.code = found.toUpperCase();
      this.show(this.current);
      e.preventDefault();
    });
  }

  get listing(): boolean { return this.current.step === 'rooms'; }

  get typing(): boolean {
    return this.active && (this.current.step === 'code' || this.current.step === 'about');
  }

  private write(text: string): void {
    this.line = [...text.replace(/\s+/g, ' ').trimStart()].slice(0, ABOUT_LIMIT).join('');
    this.show(this.current);
  }

  private pick(): void {
    this.ray.setFromCamera(this.pointer, this.camera);
    const hit = this.ray.intersectObjects(this.choices.map((p) => p.mesh), false)[0];
    this.hovered = hit ? this.choices.find((p) => p.mesh === hit.object) ?? null : null;
    if (this.hovered) this.focus = this.choices.indexOf(this.hovered);
    this.canvas.style.cursor = this.hovered ? 'pointer' : '';
  }

  private onKey = (e: KeyboardEvent): void => {
    if (!this.active || e.timeStamp <= this.since || e.target instanceof HTMLInputElement) return;
    const step = this.current.step, action = this.bindings.actionFor(e.code);
    if (this.current.step === 'rooms' && this.finding && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const { find } = this.current.board;
      if (e.key.length === 1) this.act.find(find + e.key);
      else if (e.key === 'Backspace') this.act.find([...find].slice(0, -1).join(''));
      else if (['Enter', 'Escape', 'ArrowDown', 'ArrowUp'].includes(e.key)) { this.finding = false; this.focus = this.current.board.rooms.length ? 0 : -1; this.show(this.current); }
      e.preventDefault();
      return;
    }
    if (step === 'about') {
      if (e.key === 'Escape') this.act.leaf('invite');
      else if (e.key === 'Enter') (this.choices[this.focus]?.spec.run ?? this.primary)?.();
      else if (e.key === 'Backspace') this.write([...this.line].slice(0, -1).join(''));
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') this.focus = (this.focus + (e.key === 'ArrowDown' ? 1 : this.focus < 0 ? 0 : -1) + this.choices.length) % this.choices.length;
      else if ([...e.key].length === 1 && ((!e.ctrlKey && !e.metaKey && !e.altKey) || e.getModifierState('AltGraph'))) this.write(this.line + e.key);
      else return;
      e.preventDefault();
      return;
    }
    if (step === 'code') {
      const typed = e.ctrlKey || e.metaKey || e.altKey ? '' : codeLetter(e.code, e.key);
      if (typed) {
        if (this.code.length < 6) { this.code += typed; this.show(this.current); }
        e.preventDefault();
        return;
      }
      if (e.code === 'Backspace') { this.code = this.code.slice(0, -1); this.show(this.current); e.preventDefault(); return; }
    }
    const arrows = step === 'code' ? (e.code === 'ArrowUp' ? 'forward' : e.code === 'ArrowDown' ? 'back' : e.code === 'ArrowLeft' ? 'left' : e.code === 'ArrowRight' ? 'right' : undefined) : action;
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || (step !== 'code' && action === 'interact')) {
      const chosen = this.choices[this.focus]?.spec.run ?? this.primary;
      chosen?.();
      e.preventDefault();
    } else if (e.code === 'Escape' || e.code === 'Space') {
      if (!e.repeat) this.act.back();
      e.preventDefault();
    } else if (step === 'rooms' && (arrows === 'left' || arrows === 'right')) {
      this.act.page(arrows === 'left' ? -1 : 1);
    } else if (step === 'pick' && (arrows === 'left' || arrows === 'right')) {
      this.act.turn(arrows === 'left' ? -1 : 1);
    } else if (arrows === 'forward' || arrows === 'back') {
      const n = this.choices.length;
      if (!n) return;
      this.focus = this.focus < 0 ? (arrows === 'back' ? 0 : n - 1) : (this.focus + (arrows === 'back' ? 1 : -1) + n) % n;
      e.preventDefault();
    }
  };

  say(text: string): void {
    this.noteText = text;
    this.layNote();
  }

  show(next: MenuStep): void {
    const held = this.choices[this.focus]?.spec.key;
    if (next.step !== this.current.step) { this.focus = -1; this.finding = false; if (next.step === 'code') this.code = next.code ?? ''; if (next.step === 'about') this.line = next.about; }
    this.current = next;
    for (const p of this.plates) this.drop(p);
    this.plates = [];
    this.choices = [];
    this.primary = null;
    this.hovered = null;
    const style = STYLES[this.style];
    const rows: { specs: PlateSpec[]; left?: boolean }[] = [];
    const book = this.style === 'book', board = this.style === 'board';
    const span = book ? 0.56 : board ? 0.98 : 0.62;
    const part = (role: Role, text: string, run?: () => void, w = span, h?: number): PlateSpec => {
      const look = style[role];
      const tall = h ?? (role === 'title' ? (text.includes('\n') ? 0.16 : 0.1) : role === 'small' ? 0.08 : role === 'info' ? 0.07 : role === 'value' ? 0.11 : 0.105);
      return { look, text, w: Math.min(w, span), h: tall, run };
    };
    const title = (text: string, waiting = false): { specs: PlateSpec[]; left: boolean } => ({ specs: [{ ...part('title', text), waiting }], left: true });
    const info = (text: string): { specs: PlateSpec[]; left: boolean } => {
      const lines = wrap(text, book ? 26 : board ? 50 : 30);
      return { specs: [part('info', lines.join('\n'), undefined, span, 0.02 + lines.length * 0.05)], left: true };
    };
    const choose = (text: string, run: () => void, role: Role = 'choice'): { specs: PlateSpec[] } => ({ specs: [part(role, text, run)] });
    const back = (text = 'Step away'): { specs: PlateSpec[] } => ({ specs: [part('small', leaving(text), () => this.act.back(), book ? span : 0.4)] });
    if (next.step === 'rest') {
      rows.push(title(next.title), info(next.hint));
    } else if (next.step === 'host') {
      rows.push(title('Guests tonight'), info('Private: friends come in with its code, or the invite link.'), info('Public: it is on the board in the hall too, for anyone.'));
      rows.push(choose('Open a private room', () => this.act.host(false)), choose('Open a public room', () => this.act.host(true)), back());
      this.primary = () => this.act.host(false);
    } else if (next.step === 'code') {
      const go = (): void => this.act.join(this.code);
      rows.push(title('Ring a room'), info('Type the six letters of its code. Public rooms are on the board beside you.'));
      rows.push({ specs: Array.from({ length: 6 }, (_, i) => part('tile', this.code[i] ?? '', undefined, 0.085, 0.11)) });
      rows.push(choose('Ring', go, 'main'), back('Hang up'));
      this.primary = go;
    } else if (next.step === 'rooms') {
      const { board: b, seats } = next, turn = b.pages > 1;
      rows.push(title('Rooms open tonight'), { specs: [part('info', boardSays(b, this.finding), undefined, span, 0.065)] });
      for (let i = 0; i < CARDS; i++) {
        const r = b.rooms[i];
        rows.push({ specs: [r ? { look: 'slip', text: r.host, w: span, h: 0.1, key: r.code, room: { guests: r.guests, seats, showing: r.showing, about: r.about }, run: () => this.act.join(r.code) } : { look: 'slot', text: '', w: span, h: 0.1 }] });
      }
      const find = (): void => { this.finding = true; this.act.find(''); this.show(this.current); };
      rows.push({ specs: [
        ...(turn ? [{ ...part('small', '‹', () => this.act.page(-1), 0.14), key: 'before' }] : []),
        { ...part('small', b.find ? 'Another host' : 'Find a host', find, 0.42), key: 'find' },
        { ...part('small', leaving('Step away'), () => this.act.back(), turn ? 0.36 : 0.42), key: 'away' },
        ...(turn ? [{ ...part('small', '›', () => this.act.page(1), 0.14), key: 'after' }] : []),
      ].map((x) => (turn && x.w > 0.3 ? { ...x, w: 0.32 } : x)) });
    } else if (next.step === 'inside') {
      rows.push(title("You're in"), { specs: [part('value', next.code, undefined, 0.5)], left: true }, info('The others are upstairs in the cinema: take the stairs in the corner.'));
      rows.push(choose(next.host ? 'Close the room' : 'Leave the room', () => this.act.quit()), back(this.style === 'card' ? 'Put it down' : 'Step away'));
    } else if (next.step === 'closing') {
      rows.push(title('Close the room?'), info(next.others === 1 ? 'The other guest goes home too.' : `The ${next.others} others go home too.`));
      rows.push(choose('Close it', () => this.act.quit(), 'main'), back('Keep it open'));
    } else if (next.step === 'busy') {
      rows.push(title(next.text, true), back(this.style === 'card' ? 'Hang up' : 'Step away'));
    } else if (next.step === 'pick') {
      const go = (): void => this.act.confirm();
      rows.push(title('Choose your guest'));
      rows.push({ specs: [part('choice', '‹', () => this.act.turn(-1), 0.1), part('value', next.name, undefined, 0.36), part('choice', '›', () => this.act.turn(1), 0.1)] });
      rows.push(choose(next.go, go, 'main'), back());
      this.primary = go;
    } else if (next.step === 'about') {
      const go = (): void => this.act.setAbout(this.line);
      rows.push(title('What is on tonight?'), info(`“${this.line}_”`), info('One line under your name on the board in the hall. Everybody can read it.'));
      rows.push(choose('Put it on the board', go, 'main'), ...(next.about ? [choose('Take the line off', () => this.act.setAbout(''))] : []), { specs: [part('small', 'Esc: leave it as it was', () => this.act.leaf('invite'), span)] });
      this.primary = go;
    } else if (next.step === 'out') {
      rows.push(title('Kept out'), info(next.out.length ? 'They cannot come back into this room until you let them in, or it closes.' : 'Nobody is kept out of this room.'));
      rows.push(...next.out.slice(-KEPT_SHOWN).reverse().map(({ k, name }) => ({ specs: [{ ...part('choice', `Let ${name} in`, () => this.act.letIn(k)), key: k }] })), choose('Back to your room', () => this.act.leaf('invite'), 'small'), back());
    } else {
      const go = (): void => this.act.copyLink();
      rows.push(title(next.open ? 'Your public room' : 'Your private room'), { specs: [part('value', next.code, undefined, 0.5)], left: true }, info(next.open ? (next.about ? `On the board in the hall: “${next.about}”` : 'It is on the board in the hall, under your name.') : 'Friends ring this code from the telephone, or follow your invite link.'));
      rows.push(choose('Copy invite link', go, 'main'), choose(next.open ? 'Make it private' : 'Make it public', () => this.act.setPublic(!next.open)), ...(next.open ? [choose(next.about ? 'Change what is on' : 'Say what is on', () => this.act.leaf('about'))] : []), ...(next.out ? [choose(`Kept out: ${next.out}`, () => this.act.leaf('out'))] : []), choose('Close the room', () => this.act.quit()), back());
      this.primary = go;
    }
    const columns: { rows: PlateSpec[][]; x: number }[] = book
      ? [{ rows: rows.filter((r) => r.left).map((r) => r.specs), x: -PAGE }, { rows: rows.filter((r) => !r.left).map((r) => r.specs), x: PAGE }]
      : [{ rows: rows.map((r) => r.specs), x: 0 }];
    const gapY = 0.02;
    let lowest = 0;
    columns.forEach((column, c) => {
      const tall = column.rows.reduce((n, row) => n + Math.max(...row.map((s) => s.h)), 0) + gapY * (column.rows.length - 1);
      let y = tall / 2;
      column.rows.forEach((row, r) => {
        const h = Math.max(...row.map((s) => s.h)), gap = 0.016;
        const width = row.reduce((n, s) => n + s.w, 0) + gap * (row.length - 1);
        let x = column.x - width / 2;
        y -= h / 2;
        for (const spec of row) {
          const p = this.make(spec);
          p.mesh.position.set(x + spec.w / 2, y, 0.004);
          x += spec.w + gap;
          this.plates.push(p);
          if (spec.run) this.choices.push(p);
        }
        y -= h / 2 + gapY;
      });
      if (c === columns.length - 1) lowest = y;
    });
    this.noteAt = lowest - 0.01;
    this.noteX = book ? PAGE : 0;
    this.noteOver = board ? 0.03 : 0.002;
    if (board) this.noteAt = -0.4;
    if (held) this.focus = this.choices.findIndex((p) => p.spec.key === held);
    if (this.focus >= this.choices.length) this.focus = -1;
    this.layNote();
  }

  private noteX = 0;
  private noteOver = 0.002;
  private noteAt = 1.2;

  private layNote(): void {
    if (this.note) { this.drop(this.note); this.note = null; }
    if (!this.noteText) return;
    const lines = wrap(this.noteText, 34);
    const look: Look = this.style === 'book' ? 'inkNote' : this.style === 'board' ? 'paper' : 'typeNote';
    this.note = this.make({ look, text: lines.join('\n'), w: 0.56, h: (BARE.has(look) ? 0.02 : 0.05) + lines.length * 0.045 });
    this.note.mesh.position.set(this.noteX + 0.02, this.noteAt - this.note.spec.h / 2, this.noteOver);
    this.note.mesh.rotation.z = BARE.has(look) ? 0 : -0.025;
  }

  private make(spec: PlateSpec): Plate {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(spec.w * DENSITY);
    canvas.height = Math.round(spec.h * DENSITY);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const paper = PAPER.has(spec.look), bare = BARE.has(spec.look);
    const face = new MeshStandardMaterial({
      map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: bare ? 0 : 0.06,
      metalness: paper || bare ? 0 : spec.look === 'enamel' ? 0.2 : 0.55, roughness: paper || bare ? 0.95 : 0.38, envMapIntensity: paper ? 0.3 : bare ? 0.2 : 2,
      transparent: bare, depthWrite: !bare,
    });
    const edge = paper ? PAPER_EDGE : EDGE;
    const mesh = bare ? new Mesh(new PlaneGeometry(spec.w, spec.h), face) : new Mesh(new BoxGeometry(spec.w, spec.h, paper ? 0.002 : 0.006), [edge, edge, edge, edge, face, edge]);
    mesh.castShadow = !paper && !bare;
    mesh.receiveShadow = !bare;
    this.face.add(mesh);
    const plate: Plate = { spec, mesh, face, canvas, texture, lit: 0 };
    paint(plate);
    return plate;
  }

  private drop(p: Plate): void {
    p.mesh.removeFromParent();
    p.mesh.geometry.dispose();
    p.face.dispose();
    p.texture.dispose();
  }

  update(dt: number, time: number): void {
    const chosen = this.active ? this.choices[this.focus] : undefined;
    for (const p of this.plates) {
      p.lit += ((p === chosen ? 1 : 0) - p.lit) * damp(14, dt);
      const breathe = p.spec.waiting ? 0.5 + 0.5 * Math.sin(time * 2.6) : 0;
      p.face.emissive.setHex(p.lit > 0.01 ? AMBER : 0xffffff);
      if (BARE.has(p.spec.look)) {
        const marked = p === chosen;
        if (marked !== !!p.marked) { p.marked = marked; paint(p); }
        p.face.emissiveIntensity = breathe * 0.3;
        p.mesh.scale.setScalar(1 + p.lit * 0.03);
        continue;
      }
      p.face.emissiveIntensity = 0.06 + p.lit * 0.55 + breathe * 0.25;
      p.mesh.position.z = 0.004 + p.lit * 0.012;
      p.mesh.scale.setScalar(1 + p.lit * 0.03);
    }
  }

  get meshes(): Mesh[] {
    return this.plates.map((p) => p.mesh);
  }
}

function boardSays(b: RoomBoard, finding: boolean): string {
  if (finding || b.find) return `${b.find ? `“${b.find}${finding ? '_' : ''}”` : 'Type a host’s name_'}${b.find && b.standing === 'ready' ? ` · ${b.total || 'no'} ${b.total === 1 ? 'room' : 'rooms'}` : ''}`;
  if (b.standing === 'limited') return 'Too many looks from your network. It comes back in a minute';
  if (b.standing === 'unreachable') return 'The board does not answer. A room still opens by its code';
  if (b.standing === 'new') return 'Asking who is open';
  if (!b.total) return 'Nobody is open yet. The guest book opens a room';
  return `${b.total} ${b.total === 1 ? 'room' : 'rooms'}${b.pages > 1 ? ` · page ${b.page + 1} of ${b.pages}` : ''}`;
}

function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && line.length + 1 + word.length > width) { out.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.slice(0, 3);
}
