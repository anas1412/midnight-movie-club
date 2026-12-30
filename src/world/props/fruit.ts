import { PLACES, STRIPS, type Fruit } from '../../play/reels';
import { SERIF } from './signs';

const INK = '#1d120c', { PI } = Math;
type Pen = CanvasRenderingContext2D;

const inked = (g: Pen, fill: string | CanvasGradient, line = 5): void => { g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = line; g.stroke(); };
const lit = (g: Pen, x: number, y: number, r: number, from: string, mid: string, to: string): CanvasGradient => { const f = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r * 1.1); f.addColorStop(0, from); f.addColorStop(0.45, mid); f.addColorStop(1, to); return f; };
const ball = (g: Pen, x: number, y: number, r: number, from: string, mid: string, to: string): void => { g.beginPath(); g.arc(x, y, r, 0, PI * 2); inked(g, lit(g, x, y, r, from, mid, to)); };
const shine = (g: Pen, x: number, y: number, w: number, h: number, turn: number): void => { g.beginPath(); g.ellipse(x, y, w, h, turn, 0, PI * 2); g.fillStyle = 'rgba(255,250,235,0.75)'; g.fill(); };
const leaf = (g: Pen, x: number, y: number, long: number, turn: number): void => {
  g.save(); g.translate(x, y); g.rotate(turn);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(long * 0.45, -long * 0.42, long, 0); g.quadraticCurveTo(long * 0.45, long * 0.34, 0, 0); inked(g, '#2f7d3d', 4);
  g.beginPath(); g.moveTo(long * 0.08, 0); g.lineTo(long * 0.8, 0); g.strokeStyle = '#1b4d25'; g.lineWidth = 2.5; g.stroke(); g.restore();
};
const speckled = (g: Pen, r: number, paint: string): void => { g.fillStyle = paint; for (let i = 0; i < 46; i++) { const a = i * 2.4, d = r * 0.88 * Math.sqrt(i / 46); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1.7, 0, PI * 2); g.fill(); } };

const DRAWN: Record<Fruit, (g: Pen) => void> = {
  moon(g) {
    g.beginPath(); g.arc(0, 0, 66, 0, PI * 2); inked(g, lit(g, 0, 0, 66, '#3a5a9a', '#1b2f63', '#0c1534'));
    g.beginPath(); g.arc(-4, 0, 50, PI * 0.32, PI * 1.68); g.quadraticCurveTo(-28, 0, -4 + 50 * Math.cos(PI * 0.32), 50 * Math.sin(PI * 0.32)); g.closePath();
    const f = g.createLinearGradient(-50, -40, 10, 40); f.addColorStop(0, '#fff3b8'); f.addColorStop(0.5, '#f4c84c'); f.addColorStop(1, '#c98b1f'); inked(g, f, 4);
    g.beginPath(); g.arc(-33, -10, 4, 0, PI * 2); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(-26, 10, 10, 0.4, 1.9); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    for (const [x, y, r] of [[30, -22, 13], [40, 14, 9], [14, 34, 7]]) { g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * PI * 2 - PI / 2, d = k % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); inked(g, '#ffe48a', 2.5); }
  },
  bar(g) {
    for (const s of [-1, 1]) { g.beginPath(); g.roundRect(-70, s * 46 - 7, 140, 14, 4); inked(g, '#c8963a', 3); }
    g.beginPath(); g.roundRect(-88, -35, 176, 70, 8); inked(g, '#17110e', 6);
    g.strokeStyle = '#e4bd62'; g.lineWidth = 3; g.beginPath(); g.roundRect(-80, -27, 160, 54, 4); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 56px ${SERIF}`; g.fillStyle = '#f4dfa6'; g.fillText('BAR', 0, 3);
  },
  bell(g) {
    ball(g, 0, 50, 13, '#fff0b0', '#c98d28', '#7a4c10');
    g.beginPath(); g.moveTo(-58, 44); g.quadraticCurveTo(-38, 28, -36, -8); g.quadraticCurveTo(-32, -52, 0, -54); g.quadraticCurveTo(32, -52, 36, -8); g.quadraticCurveTo(38, 28, 58, 44); g.quadraticCurveTo(0, 60, -58, 44); g.closePath();
    const f = g.createLinearGradient(-56, 0, 56, 0); f.addColorStop(0, '#b87a1c'); f.addColorStop(0.3, '#ffe690'); f.addColorStop(0.55, '#e9b13a'); f.addColorStop(1, '#8f5a12'); inked(g, f);
    g.beginPath(); g.moveTo(-43, 24); g.quadraticCurveTo(0, 38, 43, 24); g.lineWidth = 4; g.strokeStyle = '#6e430d'; g.stroke();
    g.beginPath(); g.arc(0, -60, 9, 0, PI * 2); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#e4bd62'; g.stroke();
  },
  plum(g) {
    leaf(g, 2, -46, 44, -0.35);
    g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(62, -62, 70, 58, 2, 60); g.bezierCurveTo(-70, 58, -62, -62, 0, -46); g.closePath(); inked(g, lit(g, 0, 5, 58, '#b98be0', '#5d2f96', '#29104e'));
    g.beginPath(); g.moveTo(0, -44); g.quadraticCurveTo(22, 5, 2, 56); g.lineWidth = 3; g.strokeStyle = 'rgba(28,8,56,0.6)'; g.stroke(); shine(g, -27, -16, 7, 17, 0.35);
  },
  orange(g) { leaf(g, 0, -50, 46, -0.5); ball(g, 0, 6, 55, '#ffd27a', '#f08a1c', '#a94b08'); g.save(); g.translate(0, 6); speckled(g, 52, 'rgba(140,62,8,0.35)'); g.restore(); g.beginPath(); g.arc(3, -40, 6, 0, PI * 2); g.fillStyle = '#4a6a24'; g.fill(); shine(g, -24, -16, 8, 13, 0.6); },
  lemon(g) {
    g.save(); g.rotate(-0.32); leaf(g, 58, -8, 34, -1.1);
    g.beginPath(); g.moveTo(-76, 4); g.quadraticCurveTo(-62, -4, -52, -20); g.bezierCurveTo(-28, -56, 30, -56, 52, -18); g.quadraticCurveTo(62, -6, 74, 0); g.quadraticCurveTo(62, 10, 52, 22); g.bezierCurveTo(28, 56, -30, 56, -52, 24); g.quadraticCurveTo(-62, 10, -76, 4); g.closePath(); inked(g, lit(g, 0, 0, 66, '#fffbc0', '#f2d531', '#b08d0d')); speckled(g, 42, 'rgba(140,110,8,0.35)'); shine(g, -20, -22, 14, 6, -0.3); g.restore();
  },
  cherry(g) {
    g.lineWidth = 6; g.strokeStyle = '#4f6b23'; g.beginPath(); g.moveTo(-28, 20); g.quadraticCurveTo(-20, -30, 14, -58); g.moveTo(32, 26); g.quadraticCurveTo(34, -20, 14, -58); g.stroke();
    leaf(g, 14, -56, 50, 0.25); ball(g, -30, 30, 30, '#ff9a8a', '#c91a25', '#5e060d'); ball(g, 34, 36, 28, '#ff9a8a', '#c91a25', '#5e060d'); shine(g, -41, 17, 5, 10, 0.6); shine(g, 24, 25, 5, 9, 0.6);
  },
};
export function drawFruit(g: Pen, what: Fruit, x: number, y: number, size: number): void { g.save(); g.translate(x, y); g.scale(size / 160, size / 160); g.lineJoin = 'round'; DRAWN[what](g); g.restore(); }

export const STOP_TALL = 160, STRIP_WIDE = 269;
export function drawStrip(g: Pen, reel: number): void {
  const H = PLACES * STOP_TALL, shade = g.createLinearGradient(0, 0, STRIP_WIDE, 0);
  g.fillStyle = '#efe6cd'; g.fillRect(0, 0, STRIP_WIDE, H);
  shade.addColorStop(0, 'rgba(90,60,24,0.38)'); shade.addColorStop(0.12, 'rgba(90,60,24,0)'); shade.addColorStop(0.88, 'rgba(90,60,24,0)'); shade.addColorStop(1, 'rgba(90,60,24,0.38)');
  g.fillStyle = shade; g.fillRect(0, 0, STRIP_WIDE, H);
  g.fillStyle = 'rgba(110,30,30,0.45)'; for (const x of [12, STRIP_WIDE - 15]) g.fillRect(x, 0, 3, H);
  STRIPS[reel].forEach((f, k) => { for (const y of k ? [H - k * STOP_TALL] : [0, H]) drawFruit(g, f, STRIP_WIDE / 2, y, 142); });
}
