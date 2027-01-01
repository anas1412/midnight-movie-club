import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeElement } from './fake-page';
import { People, type Person } from '../src/ui/people';

class Row extends FakeElement {
  style = { setProperty: (): void => {} };
  title = '';
  get childNodes(): unknown[] { return this.children; }
  setAttribute(): void {}
  focus(): void {}
  blur(): void {}
  click(): void { this.dispatchEvent(new Event('click')); }
}
beforeEach(() => { vi.stubGlobal('document', { createElement: (tag: string) => new Row(tag) }); vi.stubGlobal('HTMLButtonElement', Row); });
afterEach(() => vi.unstubAllGlobals());

const boris: Person = { i: 4, name: 'Boris', guest: 'Bear', host: false, you: false, volume: 1, muted: false };
const list = (hosting: boolean): { removed: number[]; row: Row; cross(): Row | undefined; named(text: string): Row } => {
  const removed: number[] = [], menu = new Row('div');
  new People(menu as never, () => {}, () => {}, () => {}, (i) => removed.push(i)).show([boris], hosting);
  const row = (menu.children[0] as Row).children[0] as Row, all = (): Row[] => row.children as Row[];
  return { removed, row, cross: () => all().find((b) => b.title.startsWith('Remove')), named: (text) => all().find((b) => b.textContent === text)! };
};

it('a host is asked before a guest is removed, and may think better of it', () => {
  const { removed, row, cross, named } = list(true), before = [...row.children];
  cross()!.click(); expect(removed).toEqual([]); expect(row.words).toContain('Keep Boris out?');
  named('Cancel').click(); expect(row.children).toEqual(before); expect(removed).toEqual([]);
  cross()!.click(); named('Remove').click(); expect(removed).toEqual([4]);
});
it('a guest sees no way to remove another', () => { expect(list(false).cross()).toBeUndefined(); });
