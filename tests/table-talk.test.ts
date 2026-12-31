import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoinTable, type Play, type Seen } from '../src/play/cointable';

type State = { n: string; look: number };
const flush = async (): Promise<void> => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
let answers: ((seen: Partial<Seen> | null) => Promise<void>)[], asks: string[], shown: string[], told: Seen[], room: string, t: CoinTable<State>;
const step = (): void => t.update(0.05, true, 0, false), says = (v: number, n: string, more: Partial<Seen> = {}): Partial<Seen> => ({ v, state: { n }, ...more });
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] }); answers = []; asks = []; shown = []; told = []; room = 'AAA222';
  t = new CoinTable<State>({
    game: 'blackjack', is: (v): v is State => !!v, show: () => { shown.push(t.state?.n ?? ''); }, again: (seen) => { told.push(seen); },
    bank: { signedIn: true, get room() { return room; }, counts() {}, lays() {}, plays: (p: Play) => new Promise((done) => { asks.push(p.what); answers.push(async (seen) => { done(seen && { coins: 50, table: { rest: null, mine: 0, grown: true, may: 50, state: null, v: 0, ...seen } }); await flush(); }); }) },
  });
  step(); await answers.shift()!(says(10, 'joined')); step(); expect(asks).toEqual(['join']); told.length = 0;
});
afterEach(() => { vi.useRealTimers(); });

describe('what another player says the server answered', () => {
  it('is on the table at once, and the server is asked whether it is true', async () => {
    t.hears(11, 5000, { n: 'a card', look: 0 }); expect(t.state!.n).toBe('a card'); expect(t.left).toBe(5); step(); expect(asks).toEqual(['join', 'look']); expect(t.waits).toBe(false);
    await answers.shift()!(says(11, 'a card')); step(); expect(asks).toHaveLength(2); expect(told).toEqual([]);
  });
  it('gives way to what the server says, when it was not true', async () => {
    t.hears(11, null, { n: 'a lie', look: 0 }); step(); await answers.shift()!(says(11, 'the truth')); expect(t.state!.n).toBe('the truth');
  });
  it('cannot hide what the server says for longer than three seconds, however high the number', async () => {
    t.hears(2 ** 50, null, { n: 'a lie', look: 0 }); t.hears(2 ** 51, null, { n: 'another', look: 0 }); vi.setSystemTime(Date.now() + 3001); step(); await answers.shift()!(says(11, 'the truth')); expect(t.state!.n).toBe('the truth');
    t.hears(12, null, { n: 'the next card', look: 0 }); expect(t.state!.n).toBe('the next card');
  });
  it('is not taken back by an older answer that was still on its way', async () => {
    t.hint(1); step(); t.hears(12, null, { n: 'two cards', look: 0 }); await answers.shift()!(says(11, 'one card', { may: 40 })); expect(t.state!.n).toBe('two cards'); step(); await answers.shift()!(says(12, 'two cards')); expect(shown).not.toContain('one card');
  });
  it('is nothing new when it is old, or from before this room was seen', async () => {
    t.hears(10, null, { n: 'old', look: 0 }); expect(t.state!.n).toBe('joined'); room = 'BBB222'; t.hears(20, null, { n: 'elsewhere', look: 0 }); expect(t.state!.n).toBe('joined');
  });
});

describe('what the server answers to a play', () => {
  it('is told to the others, getting up too, but a look is not', async () => {
    void t.ask('hit', 0); await answers.shift()!(says(11, 'a card')); expect(told.map((s) => s.v)).toEqual([11]); t.hint(1); step(); await answers.shift()!(says(12, 'later')); expect(told).toHaveLength(1);
    t.leave(); await answers.shift()!(says(13, 'gone', { mine: -1 })); expect(told.map((s) => s.v)).toEqual([11, 13]);
  });
});
