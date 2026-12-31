import { InstancedBufferAttribute, InstancedMesh, LatheGeometry, Object3D, Vector2, type BufferGeometry, type CanvasTexture } from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, bumpMap, float, texture, uv } from 'three/tsl';
import { drawn, SERIF } from './signs';

type Spots = readonly number[];
export interface Kind { worth: number; body: string; spot: string; ink: string; spots: Spots; own?: boolean }

const round = (n: number, wide: number, twins = 0): Spots => Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2).flatMap((a) => (twins ? [a - twins, wide, a + twins, wide] : [a, wide]));
const OWN = [20, 10, 5, 1], GUESTS = 6;
export const KINDS: readonly Kind[] = [
  { worth: 1000, body: '#1c5a3c', spot: '#e3b95c', ink: '#0a2a1b', spots: round(8, 0.2) },
  { worth: 500, body: '#51296f', spot: '#e6d3ee', ink: '#2a1040', spots: round(4, 0.075, 0.13) },
  { worth: 100, body: '#1b191c', spot: '#e8dcc0', ink: '#16130f', spots: round(8, 0.1) },
  { worth: 50, body: '#1f3f78', spot: '#ecdfc2', ink: '#0d1f42', spots: round(6, 0.13) },
  { worth: 20, body: '#c98a1f', spot: '#4a1d14', ink: '#45210a', spots: round(4, 0.09, 0.17) },
  { worth: 10, body: '#a3211f', spot: '#efe3c8', ink: '#560c0d', spots: round(4, 0.24) },
  { worth: 5, body: '#e2d5b4', spot: '#a3352c', ink: '#2a1c12', spots: round(3, 0.2) },
  { worth: 1, body: '#8ab0b8', spot: '#f6efdc', ink: '#17343b', spots: round(8, 0.06) },
  ...OWN.flatMap((worth) => ['#b52f2a', '#2663a6', '#d3a01f', '#74419f', '#23855a', '#cf5f24'].map((body) => ({ worth, body, spot: '#fff6df', ink: '#1d1510', spots: [], own: true }))),
];
const HOUSE = KINDS.filter((k) => !k.own).length, FLOAT = [0, 0, 3, 2, 2, 3, 2, 5], MOST = 40;
export const ownOf = (kind: number, side: number): number => { const at = OWN.indexOf(KINDS[kind].worth); return at < 0 ? kind : HOUSE + at * GUESTS + side; };

export function changeFor(worth: number, spare = false): number[] {
  const out: number[] = [];
  let left = worth, keep = FLOAT.reduce((sum, n, i) => sum + n * KINDS[i].worth, 0);
  for (let kind = 0; kind < HOUSE; kind++) {
    const one = KINDS[kind].worth;
    keep -= FLOAT[kind] * one;
    while (left - one >= (spare ? keep : 0) && out.length < MOST) { out.push(kind); left -= one; }
  }
  return out;
}

const CELLS = 6, CELL = 384, R = CELL * 0.48, INLAY = 0.73;
const cellAt = (kind: number): [number, number] => [(kind % CELLS) / CELLS, 1 - (Math.floor(kind / CELLS) + 1) / CELLS];

function moon(c: CanvasRenderingContext2D, r: number): void { c.beginPath(); c.arc(0, 0, r, 0.6, Math.PI * 2 - 0.6); c.arc(r * 0.42, 0, r * 0.74, Math.PI * 2 - 0.95, 0.95, true); c.closePath(); c.fill(); }
function star(c: CanvasRenderingContext2D, r: number): void { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.42 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill(); }
function pressed(c: CanvasRenderingContext2D): void {
  for (let i = 0; i < 16; i++) { c.save(); c.rotate((i / 16) * Math.PI * 2 + 0.2); c.translate(0, -R * 0.86); if (i % 2) star(c, R * 0.062); else { c.rotate(-0.5); moon(c, R * 0.062); } c.restore(); }
}
function disc(c: CanvasRenderingContext2D, r: number): void { c.beginPath(); c.arc(0, 0, r, 0, 7); }
function wedge(c: CanvasRenderingContext2D, a: number, wide: number, from: number, to: number): void { c.beginPath(); c.arc(0, 0, to, a - wide, a + wide); c.arc(0, 0, from, a + wide, a - wide, true); c.closePath(); c.fill(); }
function arched(c: CanvasRenderingContext2D, text: string, r: number, size: number, step: number, below: boolean): void {
  c.font = `700 ${size}px ${SERIF}`;
  [...text].forEach((ch, i) => { const a = (i - (text.length - 1) / 2) * step; c.save(); c.rotate(below ? -a : a); c.translate(0, below ? r : -r); c.fillText(ch, 0, 0); c.restore(); });
}
const figures = (worth: number): string => worth.toLocaleString('en').replace(',', '');

function face(c: CanvasRenderingContext2D, { body, spot, ink, spots, own, worth }: Kind): void {
  const far = CELL;
  c.fillStyle = body; c.fillRect(-far, -far, far * 2, far * 2);
  c.fillStyle = spot;
  for (let i = 0; i < spots.length; i += 2) wedge(c, spots[i], spots[i + 1], R * 0.76, far);
  if (own) for (let i = 0; i < 24; i++) wedge(c, (i / 24) * Math.PI * 2, 0.045, R * 0.95, far);
  c.save(); c.globalAlpha = 0.2; c.fillStyle = '#000000'; pressed(c); c.restore();
  c.fillStyle = 'rgba(0,0,0,.35)'; disc(c, R * (INLAY + 0.025)); c.fill();
  c.fillStyle = '#f4ead2'; disc(c, R * INLAY); c.fill();
  c.save(); c.globalAlpha = 0.09; c.fillStyle = ink; for (let i = 0; i < 24; i += 2) wedge(c, (i / 24) * Math.PI * 2, Math.PI / 24, R * 0.1, R * 0.57); c.restore();
  c.strokeStyle = GILT; c.lineWidth = R * 0.036; disc(c, R * (INLAY - 0.018)); c.stroke();
  c.strokeStyle = ink;
  c.lineWidth = R * 0.012; disc(c, R * 0.575); c.stroke();
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
  arched(c, 'MIDNIGHT', R * 0.636, R * 0.09, 0.155, false); arched(c, 'MOVIE CLUB', R * 0.636, R * 0.09, 0.155, true);
  for (const s of [-1, 1]) { c.save(); c.translate(s * R * 0.638, 0); star(c, R * 0.045); c.restore(); }
  const text = figures(worth), size = R * [0, 1, 0.95, 0.76, 0.66][text.length];
  c.font = `700 ${size}px ${SERIF}`; c.fillText(text, 0, size * 0.045, R * 1.04);
}
const GILT = '#e0ab44', HIGH = '#ffffff', LOW = '#8a8a8a', FLAT = '#c4c4c4';
function relief(c: CanvasRenderingContext2D): void {
  c.fillStyle = FLAT; c.fillRect(-CELL, -CELL, CELL * 2, CELL * 2);
  c.strokeStyle = HIGH; c.lineWidth = R * 0.035; disc(c, R * 0.93); c.stroke(); disc(c, R * 0.77); c.stroke();
  c.fillStyle = LOW; pressed(c); disc(c, R * INLAY); c.fill();
}
function glint(c: CanvasRenderingContext2D): void {
  c.fillStyle = '#009000'; c.fillRect(-CELL, -CELL, CELL * 2, CELL * 2);
  c.fillStyle = '#004c00'; disc(c, R * INLAY); c.fill();
  c.strokeStyle = '#0048e0'; c.lineWidth = R * 0.036; disc(c, R * (INLAY - 0.018)); c.stroke();
}
const sheet = (cells: number, paint: (c: CanvasRenderingContext2D, i: number) => void): CanvasTexture => drawn(cells * CELL, cells * CELL, (c) => {
  for (let i = 0; i < cells * cells; i++) {
    const x = (i % cells) * CELL, y = Math.floor(i / cells) * CELL;
    c.save(); c.beginPath(); c.rect(x, y, CELL, CELL); c.clip(); c.translate(x + CELL / 2, y + CELL / 2); paint(c, i); c.restore();
  }
});
const plain = (t: CanvasTexture): CanvasTexture => { t.colorSpace = ''; return t; };

let made: MeshStandardNodeMaterial | null = null;
function look(): MeshStandardNodeMaterial {
  if (made) return made;
  const m = new MeshStandardNodeMaterial(), at = uv().div(CELLS).add(attribute<'vec2'>('cell', 'vec2')), shine = texture(plain(sheet(1, glint)), uv());
  m.colorNode = texture(sheet(CELLS, (c, i) => { if (KINDS[i]) face(c, KINDS[i]); }), at);
  m.roughnessNode = shine.g; m.metalnessNode = shine.b;
  m.normalNode = bumpMap(texture(plain(sheet(1, relief)), uv()), float(0.6));
  return (made = m);
}

function shape(r: number, tall: number): BufferGeometry {
  const h = tall / 2, b = Math.min(h * 0.45, r * 0.05), half: [number, number][] = [[0, h], [r - b * 1.2, h], [r - b, h - b * 0.02], [r - b * 0.3, h - b * 0.3], [r, h - b], [r, h - b * 1.05]];
  const g = new LatheGeometry([...half.map(([x, y]) => new Vector2(x, -y)), ...half.reverse().map(([x, y]) => new Vector2(x, y))], 36), p = g.getAttribute('position'), to = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = (0.48 * Math.min(1, (r * 0.985) / Math.max(1e-9, Math.hypot(x, z)))) / r; to.setXY(i, 0.5 + x * k, 0.5 - z * k); }
  return g;
}

export class Chips {
  readonly mesh: InstancedMesh;
  private cells: InstancedBufferAttribute;
  private one = new Object3D();
  private n = 0;

  constructor(r: number, tall: number, private most: number) {
    const g = shape(r, tall);
    g.setAttribute('cell', (this.cells = new InstancedBufferAttribute(new Float32Array(most * 2), 2)));
    this.mesh = new InstancedMesh(g, look(), most);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.userData.dynamic = true;
  }

  clear(): void { this.n = 0; }
  put(kind: number, x: number, y: number, z: number, turn: number): void {
    if (this.n >= this.most) return;
    this.one.position.set(x, y, z);
    this.one.rotation.y = turn; this.one.updateMatrix();
    this.mesh.setMatrixAt(this.n, this.one.matrix); this.cells.setXY(this.n++, ...cellAt(kind));
  }
  done(): void { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.cells.needsUpdate = true; }
}
export const askew = (i: number): number => Math.sin(i * 12.9) * 0.3;
export const nudged = (i: number): [number, number] => [Math.sin(i * 7.3) * 0.0008, Math.cos(i * 5.1) * 0.0008];
