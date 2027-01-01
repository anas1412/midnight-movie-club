import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Object3D, PerspectiveCamera } from 'three';
import type { Bindings } from '../src/core/bindings';
import type { MenuActions, MenuStep } from '../src/ui/menu';
import { codeLetter, Plates, type PlateStyle } from '../src/ui/plates';

const PAPER = '#dcc398';
let written: { text: string; ink: string; font: string }[] = [];
let drawn: number[] = [];

function pen(): unknown {
  const g = {
    fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1, lineWidth: 1,
    measureText: (t: string) => ({ width: t.length * 5 }),
    fillText: (text: string) => { if (text) written.push({ text, ink: g.fillStyle, font: g.font }); },
    stroke: () => { drawn.push(g.globalAlpha); },
    clearRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, createLinearGradient: () => ({ addColorStop: () => {} }), fillRect: () => {}, strokeRect: () => {}, roundRect: () => {}, arc: () => {}, fill: () => {}, save: () => {}, restore: () => {},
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
  ['book', { step: 'about', about: 'Horror night' }],
  ['book', { step: 'out', out: [{ k: 'a', name: 'Ana', mark: '' }] }],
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

it.each([
  ['KeyQ', 'a', 'A'], ['KeyW', 'z', 'Z'], ['KeyA', 'q', 'Q'], ['Semicolon', 'm', 'M'], ['KeyM', ',', ''],
  ['KeyQ', 'q', 'Q'], ['KeyQ', 'Q', 'Q'], ['Digit2', '\u00e9', '2'], ['Numpad7', '7', '7'], ['KeyA', '\u0634', 'A'], ['Space', ' ', ''],
])('a room code takes the letter printed on the key: %s that types %s gives %s', (code, key, letter) => {
  expect(codeLetter(code, key)).toBe(letter);
});

describe('Space', () => {
  let did: string[] = [], press: (code: string, more?: object) => void = () => {};
  const open = (style: PlateStyle, step: MenuStep): void => {
    did = [];
    vi.stubGlobal('HTMLInputElement', class {});
    vi.stubGlobal('addEventListener', (on: string, fn: (e: object) => void) => { if (on === 'keydown') press = (code, more) => fn({ code, key: code === 'Space' ? ' ' : code, timeStamp: Infinity, preventDefault: () => {}, ...more }); });
    const canvas = Object.assign(new EventTarget(), { style: {} }) as unknown as HTMLCanvasElement;
    const act = new Proxy({}, { get: (_, what: string) => () => { did.push(what); } }) as MenuActions;
    const plates = new Plates(new Object3D(), style, new PerspectiveCamera(), canvas, { actionFor: (code: string) => (code === 'KeyS' ? 'back' : undefined) } as unknown as Bindings, act);
    plates.active = true;
    plates.show(step);
  };
  it.each<[PlateStyle, MenuStep]>([
    ['book', { step: 'host' }], ['card', { step: 'code' }], ['card', { step: 'inside', code: 'ABCDEF', host: true }],
    ['board', { step: 'rooms', seats: 8, board: { rooms: [], find: '', page: 0, pages: 1 } as never }],
  ])('leaves the %s even with a line picked, and the line that leaves says so (%o)', (style, step) => {
    open(style, step);
    expect(written.some((w) => /^space: /i.test(w.text))).toBe(true);
    if (step.step !== 'code') press('KeyS');
    press('Space');
    expect(did).toEqual(['back']);
  });
  it('held down leaves once', () => { open('book', { step: 'host' }); press('Space'); press('Space', { repeat: true }); expect(did).toEqual(['back']); });
  it('is a letter like any other while a host is looked for', () => {
    open('board', { step: 'rooms', seats: 8, board: { rooms: [], find: '', page: 0, pages: 1 } as never });
    press('KeyS'); press('Enter'); did = []; press('Space');
    expect(did).toEqual(['find']);
  });
});

describe('the line about a room', () => {
  let did: string[] = [], press: (key: string) => void = () => {};
  beforeEach(() => {
    did = [];
    vi.stubGlobal('HTMLInputElement', class {});
    vi.stubGlobal('addEventListener', (on: string, fn: (e: object) => void) => { if (on === 'keydown') press = (key) => fn({ key, code: key, timeStamp: Infinity, preventDefault: () => {}, getModifierState: () => false }); });
    const canvas = Object.assign(new EventTarget(), { style: {} }) as unknown as HTMLCanvasElement;
    const act = new Proxy({}, { get: (_, what: string) => (...said: unknown[]) => { did.push([what, ...said].join(' ')); } }) as MenuActions;
    const plates = new Plates(new Object3D(), 'book', new PerspectiveCamera(), canvas, { actionFor: () => 'interact' } as unknown as Bindings, act);
    plates.active = true;
    plates.show({ step: 'about', about: 'Jaz' });
  });
  it('is typed with any key, Space too, and put up with Enter', () => {
    for (const key of ['z', ' ', 'é', 'e', 'Backspace', 'Enter']) press(key);
    expect(did).toEqual(['setAbout Jazz é']);
  });
  it('stops at forty letters', () => { for (let i = 0; i < 60; i++) press('x'); press('Enter'); expect(did).toEqual([`setAbout Jaz${'x'.repeat(37)}`]); });
  it('is left as it was with Esc', () => { press('z'); press('Escape'); expect(did).toEqual(['leaf invite']); });
});
