import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Object3D, PerspectiveCamera } from 'three';
import type { Bindings } from '../src/core/bindings';
import type { MenuActions, MenuStep } from '../src/ui/menu';
import { Plates, type PlateStyle } from '../src/ui/plates';

const PAPER = '#dcc398';
let written: { text: string; ink: string; font: string }[] = [];
let drawn: number[] = [];

function pen(): unknown {
  const g = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1, lineWidth: 1,
    measureText: (t: string) => ({ width: t.length * 5 }),
    fillText: (text: string) => { if (text) written.push({ text, ink: g.fillStyle, font: g.font }); },
    stroke: () => { drawn.push(g.globalAlpha); },
    clearRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
  };
  return g;
}

function light(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (ink: string): number => (light(PAPER) + 0.05) / (light(ink) + 0.05);

function lay(style: PlateStyle, step: MenuStep): void {
  const canvas = Object.assign(new EventTarget(), { style: {} }) as unknown as HTMLCanvasElement;
  const plates = new Plates(new Object3D(), style, new PerspectiveCamera(), canvas, {} as Bindings, {} as MenuActions);
  plates.show(step);
  plates.say('Nobody answers');
}

beforeEach(() => {
  written = []; drawn = [];
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('document', { createElement: () => { const g = pen(); return { width: 0, height: 0, getContext: () => g }; } });
});
afterEach(() => vi.unstubAllGlobals());

it.each<[PlateStyle, MenuStep]>([
  ['card', { step: 'code' }],
  ['card', { step: 'busy', text: 'Ringing' }],
  ['book', { step: 'host' }],
  ['book', { step: 'closing', others: 2 }],
])('every word on the %s stands out from the paper (%o)', (style, step) => {
  lay(style, step);
  expect(written.map((w) => w.text)).toContain('Nobody answers');
  for (const w of written) expect(contrast(w.ink), w.text).toBeGreaterThan(8);
});

it('the telephone card is typed in bold, since thin typewriter letters break up at a distance', () => {
  lay('card', { step: 'code' });
  for (const w of written) expect(w.font, w.text).toMatch(/^700 /);
});

it('the blanks for the room code and the lines under the choices are not see-through', () => {
  lay('card', { step: 'code' });
  expect(drawn).toHaveLength(8);
  for (const alpha of drawn) expect(alpha).toBeGreaterThanOrEqual(0.8);
});
