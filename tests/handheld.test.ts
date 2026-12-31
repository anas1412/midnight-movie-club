import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handheld } from '../src/core/handheld';
import { addressFor } from '../src/ui/elsewhere';
import { FakeElement } from './fake-page';
import html from '../index.html?raw';

const opened: string[] = [];
vi.mock('../src/ui/elsewhere', async (real) => ({ ...await real<object>(), sendToComputer: () => { opened.push('the note'); } }));

const WEBKIT = 'AppleWebKit/537.36 (KHTML, like Gecko)';
const AWAY = {
  'an Android phone': [`Mozilla/5.0 (Linux; Android 10; K) ${WEBKIT} Chrome/147.0.0.0 Mobile Safari/537.36`, 5, true],
  'an Android tablet': [`Mozilla/5.0 (Linux; Android 10; K) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36`, 5, true],
  'an Android tablet that asks for desktop pages, as large ones do by themselves': [`Mozilla/5.0 (X11; Linux x86_64) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36`, 5, true],
  'Firefox on a phone': ['Mozilla/5.0 (Android 15; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0', 5, true],
  'an iPhone': ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 5, true],
  'an iPad, which says it is a Mac': ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 5, true],
} as const;
const WELCOME = {
  'a Windows computer': [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36 Edg/147.0.0.0`, 0, false],
  'a Windows laptop with a touchscreen': [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36 Edg/147.0.0.0`, 10, false],
  'a Windows laptop folded over, with the finger first': [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36`, 10, true],
  'a Mac': ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 0, false],
  'a Linux computer': [`Mozilla/5.0 (X11; Linux x86_64) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36`, 0, false],
  'a Linux laptop with a touchscreen': [`Mozilla/5.0 (X11; Linux x86_64) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36`, 10, false],
  'a Chromebook with a touchscreen': [`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${WEBKIT} Chrome/147.0.0.0 Safari/537.36`, 10, true],
} as const;
const all = (of: typeof AWAY | typeof WELCOME) => Object.entries(of).map(([what, [agent, touches, fingerFirst]]) => ({ what, agent, touches, fingerFirst }));

describe('who can come in', () => {
  it.each(all(AWAY))('$what is told to use a computer', (device) => { expect(handheld(device)).toBe(true); });
  it.each(all(WELCOME))('$what gets the house', (device) => { expect(handheld(device)).toBe(false); });
});

describe('the page opens', () => {
  beforeEach(() => { opened.length = 0; vi.resetModules(); vi.doMock('../src/main', () => { opened.push('the house'); return {}; }); vi.stubGlobal('document', { getElementById: () => null }); });
  afterEach(() => { vi.unstubAllGlobals(); });
  const visit = async ({ agent, touches, fingerFirst }: { agent: string; touches: number; fingerFirst: boolean }): Promise<void> => {
    vi.stubGlobal('navigator', { userAgent: agent, maxTouchPoints: touches });
    vi.stubGlobal('matchMedia', (asked: string) => ({ matches: asked === '(pointer: coarse)' && fingerFirst }));
    await import('../src/start');
    await vi.waitFor(() => expect(opened).not.toEqual([]));
  };
  it.each(all(AWAY))('with only the note on $what, and none of the house is fetched', async (device) => { await visit(device); expect(opened).toEqual(['the note']); });
  it.each(all(WELCOME))('with the house on $what', async (device) => { await visit(device); expect(opened).toEqual(['the house']); });
  it('through that choice, and by no other way', () => {
    expect([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1])).toEqual(['/src/start.ts']);
  });
});

describe('the link they are given', () => {
  it('is the address of the club', () => {
    expect(addressFor('https://www.midnightmovie.club/')).toEqual({ link: 'https://www.midnightmovie.club/', shown: 'midnightmovie.club', invited: false });
  });
  it('still leads to the room they were invited to, and carries nothing else along', () => {
    expect(addressFor('https://www.midnightmovie.club/?fbclid=x&room=ABC234#y')).toEqual({ link: 'https://www.midnightmovie.club/?room=ABC234', shown: 'midnightmovie.club/?room=ABC234', invited: true });
  });
});

describe('the note', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const read = async (address: string, can: object) => {
    const { sendToComputer } = await vi.importActual<typeof import('../src/ui/elsewhere')>('../src/ui/elsewhere');
    const card = new FakeElement('div'), what = new FakeElement('div'), made: FakeElement[] = [];
    Object.assign(card, { querySelector: () => what });
    const curtain = { classList: { add: () => {} }, style: { setProperty: () => {} }, querySelector: () => card };
    vi.stubGlobal('document', { createElement: (tag: string) => { const e = Object.assign(new FakeElement(tag), { setAttribute: () => {} }); made.push(e); return e; } });
    vi.stubGlobal('navigator', can);
    vi.stubGlobal('location', { href: address });
    sendToComputer(curtain as unknown as HTMLElement);
    return { card, what, buttons: made.filter((e) => e.tag === 'button'), pages: made.filter((e) => e.tag === 'a').map((e) => (e as unknown as { href: string }).href) };
  };
  const ROOM = 'https://www.midnightmovie.club/?room=ABC234';

  it('says that a computer is needed, stops saying that something loads, and keeps the privacy and terms pages in reach', async () => {
    const { card, what, pages } = await read('https://www.midnightmovie.club/', {});
    expect(card.words).toContain('The club is made for a computer'); expect(card.words).toContain('midnightmovie.club');
    expect(what.removed).toBe(true); expect(pages).toEqual(['./privacy', './terms']);
  });
  it('sends or copies the link of the invitation', async () => {
    const share = vi.fn(async () => {}), writeText = vi.fn(async () => {});
    const { card, buttons: [send, copy] } = await read(ROOM, { share, clipboard: { writeText } });
    expect(card.words).toContain('Your invitation opens on a computer');
    send.dispatchEvent(new Event('click')); expect(share).toHaveBeenCalledWith({ title: 'Midnight Movie Club', url: ROOM });
    copy.dispatchEvent(new Event('click')); expect(writeText).toHaveBeenCalledWith(ROOM);
    await vi.waitFor(() => expect(card.words).toContain('Copied'));
  });
  it.each([['has no clipboard', {}], ['refuses it', { clipboard: { writeText: async () => { throw new Error('no'); } } }]])('says how to copy by hand in a browser that %s, and offers no sending where there is none', async (_, can) => {
    const { card, buttons } = await read(ROOM, can);
    expect(buttons).toHaveLength(1);
    buttons[0].dispatchEvent(new Event('click'));
    await vi.waitFor(() => expect(card.words).toContain('Hold your finger on the address'));
  });
});
