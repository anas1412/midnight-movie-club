import { beforeAll, describe, expect, it, vi } from 'vitest';
import vercel from '../vercel.json';
import { FakeElement, fakePage } from './fake-page';

const papers = import.meta.glob<string>('../public/*.html', { query: '?raw', import: 'default', eager: true });
const read = (page: string): string => papers[`../public/${page}.html`];

describe('the privacy policy and the terms', () => {
  let links: { href: string; target: string; textContent: string }[] = [];

  beforeAll(async () => {
    fakePage();
    vi.stubGlobal('document', { createElement: (tag: string) => Object.assign(new FakeElement(tag), {
      style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      setAttribute() {}, appendChild(this: FakeElement, child: unknown) { this.children.push(child); return child; },
    }) });
    const { Arrival } = await import('../src/ui/arrival');
    const nothing = (): void => {};
    const parent = document.createElement('div') as unknown as FakeElement;
    new Arrival(parent as unknown as HTMLElement, nothing, '', { turn: nothing, name: nothing, write: nothing, done: nothing, nick: nothing });
    const all = (e: FakeElement): FakeElement[] => [e, ...e.children.filter((c): c is FakeElement => c instanceof FakeElement).flatMap(all)];
    links = all(parent).filter((e) => e.tag === 'a') as unknown as typeof links;
  });

  it('are linked from the front door, before anyone signs in, and leave the game open behind them', () => {
    expect(links.map((a) => [a.href, a.textContent, a.target])).toEqual([['./privacy', 'Privacy', '_blank'], ['./terms', 'Terms', '_blank']]);
  });

  it('are at the addresses that the front door and the sign-in services point to', () => {
    expect(vercel.cleanUrls).toBe(true);
    for (const a of links) expect(read(a.href.slice(2))).toContain('<h1>');
  });

  it('have no blanks left to fill in, and link to each other', () => {
    for (const [page, other] of [['privacy', 'terms'], ['terms', 'privacy']]) {
      expect(read(page)).not.toContain('class="blank"');
      expect(read(page)).toContain(`href="./${other}"`);
    }
  });
});
