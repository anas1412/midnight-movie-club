import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { rbox } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { CREAM, fitted, INK, SERIF } from '../world/props/signs';

export type Tone = 'plain' | 'win' | 'lose';
export interface Count { points: string; under: string; tone: Tone }
const GROUND: Record<Tone, string> = { plain: CREAM, win: '#1f7a3d', lose: '#a3161f' };
export const TALLY = { w: 0.1, d: 0.082 };

export class Tally {
  readonly group = new Group();
  private canvas = document.createElement('canvas');
  private map: CanvasTexture;
  private said = '';

  constructor(mats: Materials) {
    const { w, d } = TALLY;
    this.canvas.width = 336; this.canvas.height = 280;
    this.map = new CanvasTexture(this.canvas); this.map.colorSpace = SRGBColorSpace; this.map.anisotropy = 8;
    const look = new MeshBasicMaterial({ map: this.map }), face = new Mesh(new PlaneGeometry(w - 0.006, d - 0.006).rotateX(-Math.PI / 2), look), tile = new Mesh(rbox(w, 0.007, d, 0.003), mats.brass);
    look.color.setScalar(0.85); face.position.y = 0.0072; tile.position.y = 0.0035;
    this.group.add(tile, face); this.group.visible = false; this.group.userData.dynamic = true;
  }

  show(to: Count | null): void {
    this.group.visible = to !== null;
    if (!to) return;
    const all = `${to.points}|${to.under}|${to.tone}`;
    if (all === this.said) return;
    this.said = all;
    const g = this.canvas.getContext('2d')!, { width: W, height: H } = this.canvas, high = to.under ? 0.37 : 0.52;
    g.fillStyle = GROUND[to.tone]; g.fillRect(0, 0, W, H);
    g.fillStyle = to.tone === 'plain' ? INK : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitted(g, to.points, W / 2, H * high, H * 0.64, W * 0.9);
    if (to.under) { g.font = `700 40px ${SERIF}`; fitted(g, to.under, W / 2, H * 0.82, H * 0.27, W * 0.9); }
    this.map.needsUpdate = true;
  }
}
