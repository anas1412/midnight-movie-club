import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { damp, seeded } from '../core/math';
import type { Materials } from '../render/materials/library';
import { rankOf, suitOf, type Table } from './cards';

/** A playing card, in metres. Larger than life: it is read from a chair's length away. */
const W = 0.068, D = 0.096, THICK = 0.0008;
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['\u2660', '\u2665', '\u2666', '\u2663'];
const COLS = 13, ROWS = 5, CW = 128, CH = 180;

/** Every face and the back on one sheet. */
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
      g.font = '700 38px Georgia, serif'; g.fillText(RANKS[rankOf(i)], -CW / 2 + 24, -CH / 2 + 26);
      g.font = '30px Georgia, serif'; g.fillText(SUITS[suitOf(i)], -CW / 2 + 24, -CH / 2 + 58);
      g.restore();
    }
    g.font = '78px Georgia, serif'; g.fillText(SUITS[suitOf(i)], x + CW / 2, y + CH / 2 + 4);
  }
  // The back: a crimson lattice in a cream border, as the wallpaper's colours go.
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

interface Laid { mesh: Mesh; card: number; to: Vector3; turn: number; up: boolean; wait: number; flip: number }

const box = (face: number, back: number): BoxGeometry => {
  const g = new BoxGeometry(W, THICK, D), uv = g.getAttribute('uv');
  // Box sides come in fours: +x, -x, +y, -y, +z, -z. The top shows the face, the underside the back.
  const lay = (at: number, i: number): void => { const cx = i % COLS, cy = Math.floor(i / COLS); for (let k = 0; k < 4; k++) uv.setXY(at + k, (cx + uv.getX(at + k)) / COLS, 1 - (cy + 1 - uv.getY(at + k)) / ROWS); };
  lay(8, face); lay(12, back);
  for (const at of [0, 4, 16, 20]) for (let k = 0; k < 4; k++) uv.setXY(at + k, 0.5 / COLS, 1 - (4 + 0.02) / ROWS);
  return g;
};

/** The cards and chips of the game, on the card table's top. The first chair is at -z and the second at +z. */
export class CardTable {
  readonly group = new Group();
  private look = new MeshStandardMaterial({ map: sheet(), roughness: 0.55 });
  private laid = new Map<string, Laid>();
  private hand = -1;
  private chips: InstancedMesh;
  private pack: Mesh;
  /** Which chair it is seen from: the house's cards are turned to it. */
  view: 0 | 1 = 0;
  /** Called as a card is put down. */
  onCard: (() => void) | null = null;

  constructor(mats: Materials) {
    this.chips = new InstancedMesh(new CylinderGeometry(0.0165, 0.0165, 0.0042, 18), mats.felt(0xa8201f), 80);
    this.chips.count = 0; this.chips.frustumCulled = false;
    this.pack = new Mesh(box(52, 52), this.look);
    this.pack.scale.y = 26; this.pack.position.set(0.24, 0.0104, 0.02); this.pack.rotation.y = 0.2; this.pack.castShadow = true;
    this.group.add(this.chips, this.pack);
    this.group.userData.dynamic = true;
  }

  show(t: Table): void {
    if (t.hand !== this.hand) { for (const c of this.laid.values()) { c.mesh.geometry.dispose(); c.mesh.removeFromParent(); } this.laid.clear(); this.hand = t.hand; }
    let late = 0;
    const lay = (key: string, card: number, x: number, z: number, turn: number, up: boolean, i: number): void => {
      let c = this.laid.get(key);
      if (!c) {
        const mesh = new Mesh(box(card, 52), this.look);
        mesh.position.copy(this.pack.position); mesh.castShadow = true;
        this.group.add(mesh);
        this.laid.set(key, (c = { mesh, card, to: new Vector3(), turn, up, wait: late++ * 0.16, flip: 0 }));
      } else if (c.card !== card) { c.mesh.geometry.dispose(); c.mesh.geometry = box(card, 52); c.card = card; }
      c.to.set(x, 0.0012 + i * 0.0011, z); c.turn = turn; c.up = up;
    };
    const r = seeded(t.hand + 1);
    for (const i of [0, 1] as const) {
      const s = t.sides[i];
      if (!s) continue;
      // A hand is spread before its player, each card over the last with its corner showing.
      const near = i ? 1 : -1, gap = Math.min(0.036, 0.2 / Math.max(1, s.cards.length));
      s.cards.forEach((card, k) => lay(`${i}:${k}`, card, near * (k - (s.cards.length - 1) / 2) * gap - near * 0.02, near * 0.205, (i ? 0 : Math.PI) + (r() - 0.5) * 0.1, true, k));
    }
    const near = this.view ? 1 : -1, gap = Math.min(0.074, 0.26 / Math.max(1, t.house.length));
    t.house.forEach((card, k) => lay(`h:${k}`, card, near * ((k - (t.house.length - 1) / 2) * gap - 0.04), near * -0.03, this.view ? 0 : Math.PI, !(t.hidden && k === 1), k));
    // What each has staked stands by their cards, and what they own to the side of them.
    const at = new Object3D();
    let n = 0;
    const pile = (count: number, x: number, z: number): void => { for (let k = 0; k < count && n < 80; k++) { at.position.set(x + (r() - 0.5) * 0.0016, 0.0021 + k * 0.0043, z + (r() - 0.5) * 0.0016); at.updateMatrix(); this.chips.setMatrixAt(n++, at.matrix); } };
    for (const i of [0, 1] as const) {
      const s = t.sides[i], near = i ? 1 : -1;
      if (!s) continue;
      if (s.won === null && s.bet) pile(Math.min(8, s.bet / 10), near * 0.1, near * 0.125);
      const own = Math.min(24, Math.floor(s.chips / 10));
      pile(Math.min(8, own), near * 0.16, near * 0.2); pile(Math.min(8, Math.max(0, own - 8)), near * 0.197, near * 0.19); pile(Math.max(0, own - 16), near * 0.18, near * 0.155);
    }
    this.chips.count = n; this.chips.instanceMatrix.needsUpdate = true;
  }

  update(dt: number): void {
    for (const c of this.laid.values()) {
      if (c.wait > 0) { c.wait -= dt; c.mesh.visible = false; if (c.wait <= 0) this.onCard?.(); continue; }
      c.mesh.visible = true;
      const k = damp(9, dt), far = Math.hypot(c.to.x - c.mesh.position.x, c.to.z - c.mesh.position.z);
      c.mesh.position.x += (c.to.x - c.mesh.position.x) * k; c.mesh.position.z += (c.to.z - c.mesh.position.z) * k;
      c.flip += ((c.up ? 1 : 0) - c.flip) * damp(7, dt);
      // Up off the felt while it slides, and high enough to turn over.
      c.mesh.position.y = c.to.y + Math.min(0.03, far * 0.25) + Math.sin(Math.PI * Math.min(1, Math.max(0, c.flip))) * W * 0.5;
      c.mesh.quaternion.setFromAxisAngle(UP, c.turn).multiply(roll.setFromAxisAngle(ALONG, Math.PI * (1 - c.flip)));
    }
  }
}
const UP = new Vector3(0, 1, 0), ALONG = new Vector3(0, 0, 1), roll = new Quaternion();
