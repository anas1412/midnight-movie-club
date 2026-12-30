import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Input as InputType } from '../src/core/input';

class Field { constructor(public type = 'text') {} }
type Listener = (e: Record<string, unknown>) => void;
let page: Map<string, Listener[]>, canvas: { asked: unknown[]; refuse: boolean; requestPointerLock(o?: unknown): Promise<void>; addEventListener(name: string, f: Listener): void }, doc: { pointerLockElement: unknown; activeElement: unknown; left: number; exitPointerLock(): void };
let input: InputType, did: string[], let_go: string[];
beforeEach(async () => {
  page = new Map(); did = []; let_go = [];
  const listen = (name: string, f: Listener): void => { page.set(name, [...(page.get(name) ?? []), f]); };
  doc = { pointerLockElement: null, activeElement: null, left: 0, exitPointerLock() { this.left++; } };
  vi.stubGlobal('addEventListener', listen); vi.stubGlobal('document', doc); vi.stubGlobal('HTMLInputElement', Field);
  canvas = { asked: [], refuse: false, addEventListener: listen, requestPointerLock(o) { this.asked.push(o); return o && this.refuse ? Promise.reject(new Error('no')) : Promise.resolve(); } };
  const { Input } = await import('../src/core/input');
  input = new Input(canvas as unknown as HTMLElement);
  input.onAction((a) => did.push(a)); input.onRelease((a) => let_go.push(a));
});
afterEach(() => vi.unstubAllGlobals());

const fire = (name: string, e: Record<string, unknown> = {}): boolean => { let stopped = false; for (const f of page.get(name) ?? []) f({ preventDefault: () => { stopped = true; }, ...e }); return stopped; };
const down = (code: string, more: Record<string, unknown> = {}): boolean => fire('keydown', { code, key: '', target: null, repeat: false, ...more });
const up = (code: string): boolean => fire('keyup', { code });

describe('the keys', () => {
  it('walk for as long as they are held, and two against each other stand still', () => {
    down('KeyW'); down('KeyD'); expect(input.axis()).toEqual({ x: 1, z: 1 });
    down('KeyS'); expect(input.axis()).toEqual({ x: 1, z: 0 });
    up('KeyW'); up('KeyD'); down('KeyA'); expect(input.axis()).toEqual({ x: -1, z: -1 });
    up('KeyS'); up('KeyA'); expect(input.axis()).toEqual({ x: 0, z: 0 });
  });
  it('do a thing once for each press, however long it is held', () => {
    down('KeyE'); down('KeyE', { repeat: true }); down('KeyE', { repeat: true }); expect(did).toEqual(['interact']); expect(input.isHeld('interact')).toBe(true);
    up('KeyE'); up('KeyE'); expect(let_go).toEqual(['interact']); expect(input.isHeld('interact')).toBe(false);
    down('F13'); expect(did).toEqual(['interact']);
  });
  it('are words in a text field, and still the game\'s on a slider but for the arrows', () => {
    down('KeyE', { target: new Field() }); down('KeyW', { target: new Field() }); expect(did).toEqual([]); expect(input.axis()).toEqual({ x: 0, z: 0 });
    const slider = new Field('range');
    down('ArrowLeft', { target: slider }); expect(did).toEqual([]);
    down('KeyE', { target: slider }); expect(did).toEqual(['interact']);
  });
  it('are not typed into a field they have just opened', () => {
    expect(down('KeyE')).toBe(false); up('KeyE');
    input.onAction(() => { doc.activeElement = new Field(); });
    expect(down('KeyE')).toBe(true);
  });
  it('all come up when another window takes over', () => { down('KeyW'); fire('blur'); expect(input.axis()).toEqual({ x: 0, z: 0 }); });
  it('move nobody while the game is not listening', () => { down('KeyW'); input.enabled = false; expect(input.axis()).toEqual({ x: 0, z: 0 }); expect(input.isHeld('forward')).toBe(false); input.enabled = true; expect(input.axis().z).toBe(1); });
  it('that would scroll or leave the page do not', () => { for (const code of ['Space', 'ArrowDown', 'AltLeft']) expect(down(code), code).toBe(true); expect(down('KeyW')).toBe(false); expect(up('AltLeft')).toBe(true); expect(up('KeyW')).toBe(false); });
  it('go to the piano while it is played, up as well as down, but not the browser\'s own shortcuts', () => {
    const keys: string[] = []; input.taken = (code, isDown, again) => { keys.push(`${code} ${isDown} ${again}`); return code === 'KeyE'; };
    expect(down('KeyE')).toBe(true); up('KeyE'); expect(did).toEqual([]); expect(keys).toEqual(['KeyE true false', 'KeyE false false']);
    for (const held of ['ctrlKey', 'metaKey', 'altKey']) { keys.length = 0; down('KeyE', { [held]: true }); up('KeyE'); expect(keys, held).toEqual(['KeyE false false']); }
    did.length = 0; down('KeyW'); expect(did).toEqual(['forward']);
  });
  it('do nothing but play while somebody sits at the piano, not even with Alt or Ctrl held', () => {
    input.taken = (code) => code === 'KeyE'; input.alone = true;
    expect(down('KeyE')).toBe(true); expect(down('AltLeft', { altKey: true })).toBe(true); expect(down('KeyV', { ctrlKey: true })).toBe(false); expect(down('KeyW')).toBe(false);
    expect(did).toEqual([]); expect(input.axis()).toEqual({ x: 0, z: 0 });
    input.alone = false; down('KeyW'); expect(did).toEqual(['forward']);
  });
  it('tell which keyboard this is as soon as one gives it away', () => {
    const layouts: string[] = []; input.onLayoutHint((l) => layouts.push(l));
    down('KeyW', { key: 'z' }); down('KeyW', { key: 'w' }); down('KeyX', { key: 'x' }); expect(layouts).toEqual(['azerty', 'qwerty']);
  });
});

describe('the mouse', () => {
  const move = (x: number, y: number): boolean => fire('mousemove', { movementX: x, movementY: y });
  it('looks round while it is the game\'s or a button is down, and is read once', () => {
    move(5, 5); expect(input.consumeLook()).toEqual({ dx: 0, dy: 0, wheel: 0 });
    doc.pointerLockElement = canvas; move(5, -3); move(2, 1); fire('wheel', { deltaY: 120 }); fire('wheel', { deltaY: 3 }); fire('wheel', { deltaY: -40 });
    expect(input.consumeLook()).toEqual({ dx: 7, dy: -2, wheel: 1 }); expect(input.consumeLook()).toEqual({ dx: 0, dy: 0, wheel: 0 });
    doc.pointerLockElement = null; fire('mousedown'); move(4, 0); fire('mouseup'); move(9, 0); expect(input.consumeLook().dx).toBe(4);
  });
  it('is not believed when it leaps further than a hand can', () => {
    doc.pointerLockElement = canvas;
    for (const [x, y] of [[251, 0], [-251, 0], [0, 251], [0, -251], [4000, 4000]]) move(x, y);
    expect(input.consumeLook()).toEqual({ dx: 0, dy: 0, wheel: 0 }); move(250, -250); expect(input.consumeLook()).toMatchObject({ dx: 250, dy: -250 });
  });
  it('turns nothing while the game is not listening', () => { doc.pointerLockElement = canvas; input.enabled = false; move(5, 5); expect(input.consumeLook().dx).toBe(0); });
  it('is taken raw, or as the browser will give it, and only given back when it was had', async () => {
    canvas.refuse = true; input.lock(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(canvas.asked).toEqual([{ unadjustedMovement: true }, undefined]);
    input.unlock(); expect(doc.left).toBe(0); doc.pointerLockElement = canvas; expect(input.locked).toBe(true); input.unlock(); expect(doc.left).toBe(1);
  });
});
