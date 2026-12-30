import { PerspectiveCamera, Vector3 } from 'three';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { PIECES } from '../src/characters/pieces';
import { ABOUT, LINES, type Ticket } from '../src/play/counter';
import { PriceTag } from '../src/play/ticket';

let written: { text: string; x: number; y: number }[];
const ink: object = new Proxy(() => ink, { get: (_, k) => (k === 'measureText' ? (t: string) => ({ width: t.length * 24 }) : k === 'fillText' ? (text: string, x: number, y: number) => { written.push({ text, x, y }); } : k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ getContext: () => ink }) }); });
afterAll(() => { vi.unstubAllGlobals(); });
beforeEach(() => { written = []; });
const KEYS: Ticket['keys'] = [['right', 'See another'], ['interact', 'Try it on'], ['use', 'Pay for it'], ['drop', 'Leave']];
const ticket = (more: Partial<Ticket> = {}): Ticket => ({ piece: PIECES[1], paid: false, line: LINES.first, keys: KEYS, ...more });
const said = (): string[] => written.map((w) => w.text), camera = new PerspectiveCamera(52, 16 / 9, 0.08, 120);
const tag = (): PriceTag => new PriceTag((a) => ({ left: 'A', right: 'D', interact: 'E', use: 'R', drop: 'X' } as Record<string, string>)[a]);

it('says what the piece is, what it costs, which key does what, and what she says about it', () => {
  tag().hold(camera, 1, ticket());
  for (const text of [PIECES[1].name, PIECES[1].price.toLocaleString('en'), 'A', 'D', 'E', 'R', 'X', ...KEYS.map(([, says]) => says)]) expect(said()).toContain(text);
  expect(said().join(' ')).toContain('You found the door.'); expect(said()).not.toContain('PAID');
});
it('is stamped once it is paid for, and only then', () => { tag().hold(camera, 1, ticket({ paid: true })); expect(said()).toContain('PAID'); });
it('keeps all her lines on the paper, and off the keys', () => {
  for (const line of [...Object.values(LINES), ...Object.values(ABOUT)]) {
    written = []; tag().hold(camera, 1, ticket({ line })); const words = written.slice(-Math.ceil(line.length / 25)), last = written[written.length - 1];
    expect(said().join(' ')).toContain(line); expect(last.y, line).toBeLessThan(1100); for (const w of words) expect(w.text.length * 24, line).toBeLessThan(720 * 0.84);
  }
});
it('is written again only when something on it changes', () => {
  const t = tag(); t.hold(camera, 1, ticket()); written = []; t.hold(camera, 1, ticket()); expect(written).toEqual([]); t.hold(camera, 1, ticket({ line: LINES.short })); expect(written.length).toBeGreaterThan(5);
});
it.each([[16 / 9, 'wide'], [1.1, 'nearly square'], [9 / 16, 'upright']])('is all in the picture at %s, in a %s window, and gone when she is', (aspect) => {
  const t = tag(), c = new PerspectiveCamera(52, aspect, 0.08, 120); c.position.set(2, 1, -3); c.rotation.y = 1;
  expect(t.mesh.visible).toBe(false); for (let i = 0; i < 20; i++) t.hold(c, 0.5, ticket());
  t.mesh.updateMatrixWorld(true); expect(t.mesh.visible).toBe(true);
  const at = t.mesh.geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) { const p = new Vector3().fromBufferAttribute(at, i).applyMatrix4(t.mesh.matrixWorld).project(c); expect(Math.abs(p.x)).toBeLessThan(1); expect(Math.abs(p.y)).toBeLessThan(1); }
  if (aspect > 1) expect(new Vector3().setFromMatrixPosition(t.mesh.matrixWorld).project(c).x).toBeGreaterThan(0.3);
  for (let i = 0; i < 20; i++) t.hold(c, 0.5, null); expect(t.mesh.visible).toBe(false);
});
