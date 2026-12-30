import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type PerspectiveCamera } from 'three';
import type { Action } from '../core/bindings';
import type { Ticket } from './counter';

const W = 720, HIGH = 1120, U = W / 10, AWAY = 0.3, ACROSS = W / HIGH;
const SERIF = 'Georgia, "Times New Roman", serif', INK = '#2a150a', RED = '#7a120c';

export class PriceTag {
  readonly mesh: Mesh;
  private canvas = Object.assign(document.createElement('canvas'), { width: W, height: HIGH });
  private texture = new CanvasTexture(this.canvas);
  private drawn = '';
  private shown = 0;

  constructor(private key: (action: Action) => string) {
    this.texture.colorSpace = SRGBColorSpace; this.texture.anisotropy = 8;
    this.mesh = new Mesh(new PlaneGeometry(ACROSS, 1), new MeshBasicMaterial({ map: this.texture, depthTest: false, transparent: true }));
    this.mesh.renderOrder = 910;
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.userData.dynamic = true;
  }

  static frame(camera: PerspectiveCamera): { high: number; x: number; y: number } {
    const half = Math.tan((camera.fov * Math.PI) / 360) * AWAY, wide = half * camera.aspect, beside = camera.aspect >= 1;
    const high = Math.min((beside ? 1.5 : 0.9) * half, ((beside ? 0.7 : 0.9) * wide) / ACROSS);
    return { high, x: beside ? wide * 0.95 - (high * ACROSS) / 2 : 0, y: beside ? 0 : high / 2 - half * 0.94 };
  }

  hold(camera: PerspectiveCamera, dt: number, ticket: Ticket | null): void {
    this.shown += ((ticket ? 1 : 0) - this.shown) * (1 - Math.exp(-9 * dt));
    this.mesh.visible = this.shown > 0.01;
    if (ticket) this.draw(ticket);
    if (!this.mesh.visible) return;
    const { high, x, y } = PriceTag.frame(camera);
    camera.updateMatrixWorld();
    this.mesh.position.set(x, y - 0.4 * (1 - this.shown), -AWAY).applyMatrix4(camera.matrixWorld);
    this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.rotateZ(-0.025);
    this.mesh.scale.setScalar(high);
  }

  private draw({ piece, paid, line, keys }: Ticket): void {
    const rows = keys.map(([action, says]) => [action === 'right' ? [this.key('left'), this.key('right')] : [this.key(action)], says] as const), now = JSON.stringify([piece.id, paid, line, rows]);
    if (now === this.drawn) return;
    this.drawn = now;
    const c = this.canvas.getContext('2d')!, cut = U * 1.5;
    c.clearRect(0, 0, W, HIGH);
    c.textBaseline = 'alphabetic'; c.textAlign = 'center';
    c.beginPath(); c.moveTo(cut, 6); c.lineTo(W - cut, 6); c.lineTo(W - 6, cut); c.lineTo(W - 6, HIGH - 6); c.lineTo(6, HIGH - 6); c.lineTo(6, cut); c.closePath();
    c.fillStyle = '#d9c391'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#8a6a3a'; c.stroke();
    for (const [r, color] of [[0.4, '#7a1a1a'], [0.19, '#1a100a']] as const) { c.beginPath(); c.arc(W / 2, U, U * r, 0, 7); c.fillStyle = color; c.fill(); }
    c.fillStyle = INK; c.font = `italic 700 ${U * 1.15}px ${SERIF}`; c.fillText(piece.name, W / 2, U * 2.85, W * 0.86);
    c.font = `700 ${U * 1.7}px ${SERIF}`; c.fillStyle = RED;
    const price = piece.price.toLocaleString('en'), wide = c.measureText(price).width;
    c.fillText(price, W / 2 + U * 0.7, U * 4.8); this.coin(c, W / 2 - wide / 2 - U * 0.35, U * 4.22, U * 0.65);
    if (paid) {
      c.save(); c.translate(W / 2, U * 4.2); c.rotate(-0.12); c.strokeStyle = c.fillStyle = '#9a1512'; c.lineWidth = U * 0.16;
      c.fillStyle = 'rgba(217,195,145,.8)'; c.fillRect(-U * 3, -U * 1.05, U * 6, U * 1.9); c.fillStyle = '#9a1512'; c.strokeRect(-U * 3, -U * 1.05, U * 6, U * 1.9);
      c.font = `700 ${U * 1.45}px ${SERIF}`; c.fillText('PAID', 0, U * 0.42); c.restore();
    }
    c.strokeStyle = '#a88a52'; c.lineWidth = 3;
    for (const y of [5.6, 11.6]) { c.beginPath(); c.moveTo(U, U * y); c.lineTo(W - U, U * y); c.stroke(); }
    rows.forEach(([caps, says], i) => {
      const y = U * (6.95 + i * 1.3);
      caps.forEach((cap, k) => {
        c.strokeStyle = c.fillStyle = INK; c.lineWidth = 4; c.beginPath(); c.roundRect(U * (0.9 + k * 1.15), y - U * 0.8, U, U, U * 0.18); c.stroke();
        c.textAlign = 'center'; c.font = `700 ${U * 0.68}px ${SERIF}`; c.fillText(cap, U * (1.4 + k * 1.15), y - U * 0.06, U * 0.8);
      });
      c.textAlign = 'left'; c.font = `${U * 0.82}px ${SERIF}`; c.fillText(says, U * 3.5, y - U * 0.02, W - U * 4.2);
    });
    c.textAlign = 'center'; c.fillStyle = RED; c.font = `italic ${U * 0.72}px ${SERIF}`;
    const lines: string[] = [];
    for (const word of line.split(' ')) { const last = lines[lines.length - 1]; if (last && c.measureText(`${last} ${word}`).width < W * 0.84) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    lines.forEach((l, i) => c.fillText(l, W / 2, U * (12.65 + i * 0.95)));
    this.texture.needsUpdate = true;
  }

  private coin(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, '#f4dc92'); g.addColorStop(1, '#a87420');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = '#6b4412'; c.lineWidth = r * 0.1; c.stroke(); c.beginPath(); c.arc(x, y, r * 0.74, 0, 7); c.stroke();
  }
}
