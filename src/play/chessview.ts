import { AdditiveBlending, CanvasTexture, CustomBlending, OneFactor, SrcColorFactor, ZeroFactor, CircleGeometry, Color, CylinderGeometry, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, PlaneGeometry, Quaternion, RingGeometry, Vector3, type Ray } from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { add } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { CHIPS } from '../world/props/jack-table';
import { CHESS } from '../world/props/chess-table';
import { BASE, CARVED, TALL } from '../world/props/chessmen';
import { drawn, INK, Placard, Plate, SERIF, type Engraving, type Saying } from '../world/props/signs';
import { kingOf, inCheck, KINDS, men, now, rankOf, fileOf, start, unpack, written, type Kind, type Line, type Man } from './chess';
import { chipsOf, gilded } from './table';
import { LONG, LETS_GO } from '../characters/hands';

const S = CHESS.square, HALF = S * 4, LIFTS = LONG.place * 0.28, LANDS = LONG.place * LETS_GO, DROPPED = LANDS + 0.05, CLEARED = 0.5, ARC = 0.075, SAME = 10;
const WOODS = [0xd9b06c, 0x2a1712], UP = new Vector3(0, 1, 0), { PI, sin, cos, abs } = Math;
export const PLATES = [0.122, 0.124, 0.116, 0.116] as const;
export interface Shown { cursor: number; picked: number; can: readonly number[]; free: readonly number[]; advice: number; into: { from: number; to: number; kind: Kind } | null }
export const NOTHING: Shown = { cursor: -1, picked: -1, can: [], free: [], advice: -1, into: null };
export interface Hour { left: readonly [number, number]; turn: number; on: boolean; fell: number }

export const placeOf = (s: number, white: number): { x: number; z: number } => { const k = white ? -1 : 1; return { x: k * (3.5 - fileOf(s)) * S, z: k * (rankOf(s) - 3.5) * S }; };
export function squareAt(x: number, z: number, white: number): number {
  const k = white ? -1 : 1, f = Math.floor(4 - (k * x) / S), r = Math.floor((k * z) / S + 4);
  return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f;
}
export const trayAt = (n: number, chair: number): { x: number; z: number } => ({ x: 0.269 + Math.floor(n / 5) * 0.037, z: (chair ? 1 : -1) * (0.206 - (n % 5) * 0.034) });

function clay(): Material[] {
  const spots = (c: CanvasRenderingContext2D, W: number, H: number, top: boolean): void => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); c.fillStyle = '#efe3c8';
    if (!top) { for (let i = 0; i < 6; i++) c.fillRect((i / 6) * W, 0, W / 14, H); return; }
    c.translate(W / 2, H / 2);
    for (let i = 0; i < 6; i++) { c.save(); c.rotate((i / 6) * PI * 2); c.beginPath(); c.arc(0, 0, W / 2, -0.22, 0.22); c.arc(0, 0, W * 0.37, 0.18, -0.18, true); c.fill(); c.restore(); }
    c.strokeStyle = '#efe3c8'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, W * 0.3, 0, 7); c.stroke(); c.strokeStyle = '#8c8c8c'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, W * 0.345, 0, 7); c.stroke();
    c.fillStyle = '#efe3c8'; for (let i = 0; i < 4; i++) { c.save(); c.rotate((i / 4) * PI * 2); c.beginPath(); c.moveTo(0, -W * 0.2); c.lineTo(W * 0.06, -W * 0.07); c.lineTo(0, 0); c.lineTo(-W * 0.06, -W * 0.07); c.fill(); c.restore(); }
  }, look = (top: boolean): Material => new MeshStandardMaterial({ map: drawn(256, top ? 256 : 32, (c, W, H) => { spots(c, W, H, top); }), roughness: 0.5 });
  const face = look(true);
  return [look(false), face, face];
}
interface Stack { chair: number; worth: number; x: number; z: number; to: { x: number; z: number }; ends: boolean; lies: number }
const CHIP = 0.0042, MINTED = [0xffd76a, 0xe0a63c, 0xc07a3a];
interface Piece { man: Man; at: Vector3; from: Vector3; to: Vector3; t: number; long: number; arc: number; fall: number; falls: boolean; turn: number; knocks: boolean }

export class ChessView {
  readonly group = new Group();
  onChips: (() => void) | null = null;
  onPiece: ((at: Vector3, taken: boolean) => void) | null = null;
  private pieces: Piece[] = [];
  private sets: InstancedMesh[][];
  private line: Line | null = null;
  private white = 0;
  private labels: Mesh;
  private tint: InstancedMesh;
  private wash: InstancedMesh;
  private dots: InstancedMesh;
  private rings: InstancedMesh;
  private glow: number[] = Array.from({ length: 64 }, () => 0);
  private shown: Shown = NOTHING;
  private kit = new Group();
  private placard: Placard;
  private plates: Plate[];
  private hands: { minute: Group; hour: Group; flag: Group; lever: Mesh }[] = [];
  private hour: Hour = { left: [600, 600], turn: 0, on: false, fell: -1 };
  private pad: { mesh: Mesh; map: CanvasTexture };
  private noted = '';
  private clock = 0;
  private one = new Matrix4();
  private q = new Quaternion();
  private spot = new Vector3();
  private size = new Vector3(1, 1, 1);
  private colour = new Color();
  private ghost: Piece | null = null;
  private piles: Stack[] = [];
  private bets = '';
  private chips: InstancedMesh;
  private plain: Material[];
  private gold: Material | null = null;
  private minted = false;

  constructor(mats: Materials) {
    this.group.userData.dynamic = true;
    this.group.position.set(CHESS.x, CHESS.top + 0.001, CHESS.z); this.group.rotation.y = CHESS.yaw;
    const shapes = KINDS.map((k) => CARVED[k]());
    this.sets = WOODS.map((c, side) => { const look = mats.wood(c, side ? 1.1 : 1).clone() as MeshStandardMaterial; if (side) look.envMapIntensity = 5; return shapes.map((g) => { const m = new InstancedMesh(g, look, SAME); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; }); });
    const flat = (geometry: CircleGeometry | RingGeometry | PlaneGeometry, order: number, glows = false): InstancedMesh => {
      const m = new InstancedMesh(geometry.rotateX(-PI / 2), new MeshBasicMaterial({ transparent: true, opacity: glows ? 1 : 0.88, blending: glows ? AdditiveBlending : NormalBlending, depthWrite: false }), 64);
      m.frustumCulled = false; m.renderOrder = order; for (let i = 0; i < 64; i++) m.setColorAt(i, this.colour.setScalar(0)); this.group.add(m); return m;
    };
    this.tint = flat(new PlaneGeometry(S - 0.001, S - 0.001), 2, true); this.wash = flat(new PlaneGeometry(S - 0.001, S - 0.001), 2);
    Object.assign(this.wash.material, { blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, opacity: 1 }); this.dots = flat(new CircleGeometry(S * 0.15, 24), 3); this.rings = flat(new RingGeometry(S * 0.39, S * 0.47, 40), 3);
    const W = 1024, B = HALF + 0.034, map = drawn(W, W, (c) => {
      const at = (v: number): number => W / 2 + (v / B) * (W / 2);
      c.fillStyle = '#d9b25a'; c.font = `600 34px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) for (const [text, x, y] of [['abcdefgh'[i], at((i - 3.5) * S), at(s * (HALF + 0.0175))], [String(i + 1), at(s * (HALF + 0.0175)), at((3.5 - i) * S)]] as const) { c.save(); c.translate(x, y); if (s < 0) c.rotate(PI); c.fillText(text, 0, 2); c.restore(); }
    });
    this.labels = new Mesh(new PlaneGeometry(B * 2, B * 2).rotateX(-PI / 2), new MeshStandardMaterial({ map, transparent: true, roughness: 0.5, depthWrite: false })); this.labels.position.y = 0.0006; this.labels.receiveShadow = true;
    this.placard = new Placard(mats, 0.225, 0.152); this.placard.group.position.set(-0.386, 0, 0.187); this.placard.group.rotation.y = 0.34;
    let x = -PLATES.reduce((a, b) => a + b + 0.006, -0.006) / 2;
    this.plates = PLATES.map((w) => { const p = new Plate(w, 0.036); p.group.position.set(x + w / 2, 0.0012, 0.283); x += w + 0.006; this.kit.add(p.group); return p; });
    this.kit.add(this.placard.group); this.kit.visible = false;
    this.group.add(this.labels, this.kit);
    this.dials(mats);
    this.chips = new InstancedMesh(new CylinderGeometry(0.0145, 0.0145, CHIP - 0.0003, 24), (this.plain = clay()), 32); this.chips.count = 0; this.chips.frustumCulled = false; this.chips.castShadow = this.chips.receiveShadow = true;
    for (let i = 0; i < 32; i++) this.chips.setColorAt(i, this.colour.setScalar(1));
    this.group.add(this.chips);
    const paper = drawn(560, 780, () => {}), sheet = new Mesh(new PlaneGeometry(0.105, 0.146).rotateX(-PI / 2), new MeshStandardMaterial({ map: paper, roughness: 0.9 }));
    sheet.position.set(CHESS.pad, 0.0052, 0); sheet.receiveShadow = true; this.pad = { mesh: sheet, map: paper };
    const back = new Group(); back.position.set(CHESS.pad, 0, 0); add(back, new PlaneGeometry(0.109, 0.15).rotateX(-PI / 2), mats.paper, { y: 0.0045, cast: false }); add(back, new CylinderGeometry(0.0028, 0.0028, 0.12, 10).rotateX(PI / 2), mats.brass, { x: 0.063, y: 0.003, cast: false });
    for (let i = 0; i < 4; i++) add(back, new PlaneGeometry(0.109, 0.15).rotateX(-PI / 2), mats.paper, { y: 0.0006 + i * 0.001, cast: false });
    this.group.add(back, sheet);
    this.show(null, 0); this.write(null, []);
  }

  private dials(mats: Materials): void {
    const face = drawn(512, 512, (c) => {
      c.fillStyle = '#efe6cf'; c.beginPath(); c.arc(256, 256, 256, 0, 7); c.fill(); c.translate(256, 256); c.fillStyle = c.strokeStyle = '#1b130d'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 0; i < 60; i++) { const a = (i / 60) * PI * 2; c.lineWidth = i % 5 ? 4 : 10; c.beginPath(); c.moveTo(sin(a) * 226, -cos(a) * 226); c.lineTo(sin(a) * 242, -cos(a) * 242); c.stroke(); }
      c.font = `700 62px ${SERIF}`; for (let i = 1; i <= 12; i++) { const a = (i / 12) * PI * 2; c.fillText(String(i), sin(a) * 186, -cos(a) * 186); }
      c.fillStyle = '#b01f1c'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 150, -PI / 2 - (5 / 60) * PI * 2, -PI / 2); c.globalAlpha = 0.18; c.fill();
    });
    const look = new MeshStandardMaterial({ map: face, roughness: 0.45 }), ink = new MeshStandardMaterial({ color: 0x14100c, roughness: 0.4 }), red = new MeshStandardMaterial({ color: 0xc0241d, roughness: 0.5 });
    this.hands = [-1, 1].map((s) => {
      const g = new Group(); g.position.set(CHESS.clock - 0.0225, 0.012 + 0.047, s * 0.047); g.rotation.set(0, -PI / 2, 0); this.group.add(g);
      const tip = new Group(); tip.rotation.x = -0.24; g.add(tip);
      add(tip, new CylinderGeometry(0.0415, 0.0415, 0.004, 40).rotateX(PI / 2), mats.brass, { z: -0.0005, cast: false });
      add(tip, new CircleGeometry(0.038, 48), look, { z: 0.002, cast: false });
      const hand = (long: number, wide: number, z: number, m: MeshStandardMaterial): Group => { const h = new Group(); h.position.z = z; add(h, new PlaneGeometry(wide, long).translate(0, long / 2 - 0.004, 0), m, { cast: false }); tip.add(h); return h; };
      const hour = hand(0.019, 0.0032, 0.0026, ink), minute = hand(0.034, 0.002, 0.0032, ink), flag = new Group(); flag.position.set(-0.0095, 0.0335, 0.0029); add(flag, new PlaneGeometry(0.0095, 0.004).translate(0.00475, 0, 0), red, { cast: false }); tip.add(flag);
      add(tip, new CylinderGeometry(0.002, 0.002, 0.004, 12).rotateX(PI / 2), mats.brass, { z: 0.003, cast: false });
      const lever = add(this.group, new CylinderGeometry(0.0062, 0.0062, 0.004, 20), mats.brass, { x: CHESS.clock + 0.024, y: 0.118, z: s * 0.05 });
      return { minute, hour, flag, lever };
    });
  }

  world(x: number, z: number, y = 0): Vector3 { const c = cos(CHESS.yaw), s = sin(CHESS.yaw); return new Vector3(CHESS.x + x * c + z * s, CHESS.top + y, CHESS.z - x * s + z * c); }
  at(square: number, kind: Kind = 'p'): Vector3 { const { x, z } = placeOf(square, this.white); return this.world(x, z, TALL[kind] * 0.55); }
  lever(chair: number): Vector3 { return this.world(CHESS.clock + 0.024, chair ? 0.05 : -0.05, 0.1); }
  get moving(): boolean { return this.pieces.some((p) => p.t < p.long); }
  get folded(): boolean { return this.placard.shut; }
  fold(): void { this.placard.shut = !this.placard.shut; }

  show(line: Line | null, white: number): void {
    const all = line ? men(line) : men({ moves: [], positions: [start()], seen: [], can: [], finish: null }), was = this.line, turned = white !== this.white, first = !this.pieces.length;
    this.line = line; this.white = white; this.labels.rotation.y = white ? 0 : PI;
    const step = !turned && !!line && !!was && line.moves.length === was.moves.length + 1, last = line?.moves[line.moves.length - 1] ?? -1, lands = step ? unpack(last).to : -1, order = [0, 0];
    const rows = [0, 1].map((c) => all.filter((m) => m.colour === c && m.at < 0).sort((a, b) => a.taken - b.taken));
    all.forEach((man, i) => {
      const home = man.at >= 0 ? placeOf(man.at, white) : trayAt(rows[man.colour].indexOf(man), man.colour === 0 ? 1 - white : white), to = new Vector3(home.x, 0, home.z);
      let p = this.pieces[i];
      if (!p) { p = { man, at: to.clone(), from: to.clone(), to, t: 0, long: 0, arc: 0, fall: 0, falls: false, turn: 0, knocks: false }; this.pieces[i] = p; }
      const kind = p.man.kind; p.man = man; p.falls = false;
      if (first || turned || p.to.distanceTo(to) < 1e-5) { if (turned) { p.at.copy(to); p.t = p.long = 0; } p.to.copy(to); return; }
      p.from.copy(p.at); p.to = to; p.knocks = true;
      if (step) {
        const mover = man.at === lands, rook = !mover && man.at >= 0;
        if (mover && kind !== man.kind) p.man = { ...man, kind };
        p.long = LANDS - LIFTS; p.t = mover ? -LIFTS : rook ? -DROPPED : -LANDS; p.arc = ARC;
      } else { p.long = CLEARED; p.t = -0.018 * order[man.colour]++; p.arc = 0.05; }
    });
    this.write(line, []);
  }
  mint(on: boolean): void { this.minted = on; this.chips.material = on ? (this.gold ??= gilded()) : this.plain; }
  bet(ins: readonly number[], won: number | null): void {
    const all = `${ins.join()}:${won}`;
    if (all === this.bets) return;
    this.bets = all;
    ins.forEach((worth, i) => {
      const s = this.piles.find((p) => p.chair === i && !p.ends), home = { x: 0.31, z: (i ? 1 : -1) * 0.3 };
      if (worth && !s) { this.piles.push({ chair: i, worth, x: home.x, z: home.z, to: { x: 0.29 + i * 0.036, z: 0 }, ends: false, lies: 0 }); this.onChips?.(); }
      else if (worth && s) s.worth = worth;
      else if (s) { s.to = { x: s.to.x, z: (won === null || won < 0 ? i : won) ? 0.3 : -0.3 }; s.ends = true; this.onChips?.(); }
    });
  }
  pot(chair: number): Vector3 { return this.world(0.308, 0, chair ? 0.02 : 0.021); }
  topple(chair: number): void { const c = chair === this.white ? 0 : 1, k = this.pieces.find((p) => p.man.colour === c && p.man.kind === 'k'); if (k) k.falls = true; }
  mark(shown: Shown): void { this.shown = shown; }
  time(h: Hour): void { this.hour = h; }

  sits(chair: number): void { this.kit.rotation.y = chair === 0 ? PI : 0; this.pad.mesh.rotation.y = chair === 0 ? PI : 0; }
  say(saying: Saying | null, plates: readonly (Engraving | null)[]): void {
    this.kit.visible = saying !== null;
    if (!saying) return;
    this.placard.say(saying); this.plates.forEach((p, i) => p.say(plates[i] ?? null));
  }
  write(line: Line | null, names: readonly string[]): void {
    const n = line?.moves.length ?? 0, all = `${n}:${line?.moves[n - 1]}:${names.join()}`;
    if (all === this.noted) return;
    if (names.length) this.names = names;
    this.noted = all;
    const c = (this.pad.map.image as HTMLCanvasElement).getContext('2d')!, W = 560, rows = 13, from = Math.max(0, Math.ceil(n / 2) - rows);
    c.fillStyle = '#ece0c2'; c.fillRect(0, 0, W, 780); c.strokeStyle = '#a9b6b4'; c.lineWidth = 2;
    for (let i = 0; i <= rows; i++) { c.beginPath(); c.moveTo(20, 96 + i * 51); c.lineTo(W - 20, 96 + i * 51); c.stroke(); }
    c.strokeStyle = '#b6534a'; for (const x of [84, 322]) { c.beginPath(); c.moveTo(x, 24); c.lineTo(x, 760); c.stroke(); }
    c.fillStyle = INK; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = `italic 700 38px ${SERIF}`;
    c.fillText(this.names[0] ?? 'White', 98, 80, 210); c.fillText(this.names[1] ?? 'Black', 336, 80, 210);
    if (line) for (let i = from * 2; i < n; i++) {
      const row = Math.floor(i / 2) - from, y = 134 + row * 51;
      if (i % 2 === 0) { c.fillStyle = '#7a6a55'; c.font = `600 28px ${SERIF}`; c.fillText(String(i / 2 + 1), 30, y); }
      c.fillStyle = INK; c.font = `italic 600 40px ${SERIF}`; c.fillText(written(line, i), i % 2 ? 336 : 98, y, 210);
    }
    this.pad.map.needsUpdate = true;
  }
  private names: readonly string[] = [];

  under(ray: Ray): { square: number; plate: number } | null {
    const o = this.group.worldToLocal(this.spot.copy(ray.origin)).clone(), d = ray.direction.clone().applyAxisAngle(UP, -CHESS.yaw), k = -o.y / d.y;
    if (k <= 0) return null;
    let best = k, square = -1;
    for (const { man, at } of this.pieces) {
      if (man.at < 0) continue;
      const flat = d.x * d.x + d.z * d.z, t = ((at.x - o.x) * d.x + (at.z - o.z) * d.z) / flat, y = o.y + d.y * t, off = Math.hypot(o.x + d.x * t - at.x, o.z + d.z * t - at.z);
      if (t < best && y > 0 && y < TALL[man.kind] && off < BASE[man.kind] * 0.75) { best = t; square = man.at; }
    }
    const x = o.x + d.x * k, z = o.z + d.z * k;
    if (square < 0) square = squareAt(x, z, this.white);
    const side = this.kit.rotation.y ? -1 : 1, plate = this.kit.visible ? this.plates.findIndex((p, i) => p.group.visible && abs(p.group.position.x - x * side) < PLATES[i] / 2 && abs(p.group.position.z - z * side) < 0.019) : -1;
    return { square, plate };
  }

  update(dt: number): void {
    this.clock += dt;
    this.move(dt); this.stack(dt); this.light(dt); this.tell(dt); this.placard.update(dt); for (const p of this.plates) p.update(dt);
  }

  private move(dt: number): void {
    const counts = [0, 1].map(() => KINDS.map(() => 0));
    const put = (p: Piece, kind: Kind, at: Vector3): void => {
      const c = p.man.colour, k = KINDS.indexOf(kind), n = counts[c][k];
      if (n >= SAME) return;
      counts[c][k]++;
      const faces = (c === 0) === (this.white === 0) ? -PI / 2 : PI / 2;
      this.q.setFromAxisAngle(UP, faces);
      if (p.fall > 0) { const a = p.fall * (PI / 2 - 0.09); this.q.premultiply(TIP.setFromAxisAngle(SIDE, a)); this.spot.set(at.x, at.y + sin(a) * BASE[kind] * 0.75, at.z); } else this.spot.copy(at);
      this.one.compose(this.spot, this.q, this.size); this.sets[c][k].setMatrixAt(n, this.one);
    };
    const { into } = this.shown;
    for (const p of this.pieces) {
      if (p.t < p.long) {
        p.t += dt;
        const u = clamp(p.t / p.long, 0, 1), k = smoothstep(0, 1, u);
        p.at.lerpVectors(p.from, p.to, k); p.at.y = lerp(p.from.y, p.to.y, k) + p.arc * sin(PI * k);
        if (p.t >= p.long) { p.at.copy(p.to); if (p.knocks) this.onPiece?.(this.world(p.to.x, p.to.z), p.man.at < 0); const all = this.line && men(this.line)[this.pieces.indexOf(p)]; if (all) p.man = all; }
      } else p.at.copy(p.to);
      p.fall += ((p.falls && !this.moving ? 1 : 0) - p.fall) * damp(p.falls ? 5 : 9, dt);
      if (into && p.man.at === into.from) { this.ghost = p; continue; }
      if (into && p.man.at === into.to) continue;
      put(p, p.man.kind, p.at);
    }
    if (into && this.ghost) { const { x, z } = placeOf(into.to, this.white); put(this.ghost, into.kind, new Vector3(x, 0.012 + 0.004 * sin(this.clock * 4), z)); } else this.ghost = null;
    this.sets.forEach((set, c) => set.forEach((m, k) => { m.count = counts[c][k]; m.instanceMatrix.needsUpdate = true; }));
  }

  private stack(dt: number): void {
    let n = 0;
    this.piles = this.piles.filter((p) => {
      const k = damp(7, dt), near = Math.hypot(p.to.x - p.x, p.to.z - p.z) < 0.004;
      p.x += (p.to.x - p.x) * k; p.z += (p.to.z - p.z) * k;
      if (near && p.ends) p.lies += dt;
      return p.lies < 0.9;
    });
    for (const p of this.piles) chipsOf(p.worth, true).forEach((kind, i) => {
      if (n >= 32) return;
      this.one.makeRotationY(i * 1.7 + p.chair).setPosition(p.x + sin(i * 7.3) * 0.0009, 0.0024 + i * CHIP, p.z + cos(i * 5.1) * 0.0009);
      this.chips.setMatrixAt(n, this.one); this.chips.setColorAt(n++, this.colour.set(this.minted ? MINTED[kind % 3] : CHIPS[kind].color));
    });
    this.chips.count = n; this.chips.instanceMatrix.needsUpdate = true; this.chips.instanceColor!.needsUpdate = true;
  }

  private light(dt: number): void {
    const { cursor, picked, can, free, advice, into } = this.shown, l = this.line, p = l && now(l), last = l && l.moves.length ? unpack(l.moves[l.moves.length - 1]) : null, king = p && inCheck(p) && !this.moving ? kingOf(p.board, p.turn) : -1, tip = advice >= 0 ? unpack(advice) : null, beat = 0.5 + 0.5 * sin(this.clock * 4);
    for (let s = 0; s < 64; s++) {
      const { x, z } = placeOf(s, this.white), red = s === king, lit = red ? 0.55 + 0.25 * beat : s === picked ? 0.5 : into?.to === s ? 0.5 : tip && (tip.from === s || tip.to === s) ? 0.2 + 0.3 * beat : last && (last.from === s || last.to === s) ? 0.34 : 0, open = !lit && free.includes(s) ? 0.32 + 0.18 * beat : 0, on = s === cursor ? Math.max(lit, open, 0.3) : lit || open;
      this.glow[s] += (on - this.glow[s]) * damp(14, dt);
      const goes = can.includes(s), takes = goes && !!p && (p.board[s] !== 0 || (s === p.past && abs(p.board[picked] ?? 0) === 1)), here = s === cursor, big = (on: boolean): number => (on ? (here ? 1.25 : 1) : 0), light = (fileOf(s) + rankOf(s)) % 2 === 1;
      this.one.makeTranslation(x, 0.0009, z); this.tint.setMatrixAt(s, this.one); this.wash.setMatrixAt(s, this.one);
      const hue = red ? 0 : tip && (tip.from === s || tip.to === s) && s !== picked ? 1 : open ? 3 : 2;
      this.tint.setColorAt(s, this.colour.copy([RED, BLUE, GOLD, GREEN][hue]).multiplyScalar(light ? 0 : this.glow[s])); this.wash.setColorAt(s, this.colour.setScalar(1).lerp(WASHES[hue], light ? Math.min(1, this.glow[s] * 1.7) : 0));
      this.dots.setMatrixAt(s, this.one.makeScale(big(goes && !takes), 1, big(goes && !takes)).setPosition(x, 0.0013, z)); this.dots.setColorAt(s, light ? INKED : GOLD);
      this.rings.setMatrixAt(s, this.one.makeScale(takes || here ? 1 : 0, 1, takes || here ? 1 : 0).setPosition(x, 0.0014, z)); this.rings.setColorAt(s, takes ? TAKEN : GOLD);
    }
    for (const m of [this.tint, this.wash, this.dots, this.rings]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }

  private tell(dt: number): void {
    const { left, turn, on, fell } = this.hour;
    this.hands.forEach(({ minute, hour, flag, lever }, i) => {
      const to = left[i] / 3600, k = damp(16, dt), near = clamp(1 - left[i] / 180, 0, 1);
      minute.rotation.z += (to * PI * 2 - minute.rotation.z) * k; hour.rotation.z += ((to * PI) / 6 + PI / 3 - hour.rotation.z) * k;
      flag.rotation.z += ((fell === i ? -PI / 2 : near * 0.3) - flag.rotation.z) * k;
      lever.position.y += ((on && turn !== i ? 0.106 : on ? 0.121 : 0.114) - lever.position.y) * k;
    });
  }
}
const WASHES = [new Color(0xf0402c), new Color(0x4a86ea), new Color(0xf2b53a), new Color(0x5fbf5a)], INKED = new Color(0x3b1d10), TAKEN = new Color(0xc4161c), GOLD = new Color(0xffc861), RED = new Color(0xff4a2e), BLUE = new Color(0x6fc4ff), GREEN = new Color(0x58e06a), TIP = new Quaternion(), SIDE = new Vector3(1, 0, 0.35).normalize();

