import { beforeEach, describe, expect, it } from 'vitest';
import { isMessage, type Clip } from '../src/net/protocol';
import { AWAY, EDGE, EXCUSED, GIVEN_UP, holderOf, LEAD, LINE, PATIENCE, placeOf, Programme } from '../src/show/programme';

const clip = (n: number, by = -1): Clip => ({ id: String(n).padStart(16, '0'), kind: 'youtube', ref: 'aqz-KE-bpKQ', title: `Clip ${n}`, by, from: 0 });
const HOST = 0;
let told: number, here: number[], p: Programme;
const ask = (by: number, a: Parameters<Programme['ask']>[3], now = 0, locked = false): boolean => p.ask(by, HOST, locked, a, now);
const at = (now: number): number => placeOf(p.reel!, now);
const ready = (now: number): void => { for (const i of here) p.cue(i, p.reel!.mark, true, now); };

beforeEach(() => { told = 0; here = [0, 1, 2]; p = new Programme(() => { told++; }, () => here); });

describe('a film that is still being sent', () => {
  const start = (): void => { ask(1, { do: 'add', clip: clip(1) }); p.learn(clip(1).id, { long: 100, ready: 20 }); ready(0); };
  it('stands still where it runs dry, and goes on once enough more is there', () => {
    start();
    p.tick(18000); expect(p.reel!.hold).toBe(false);
    p.tick(19500); expect(p.reel).toMatchObject({ hold: true, at: 19.5 });
    p.learn(clip(1).id, { ready: 28 }, 30000); p.tick(30000);
    expect(p.reel!.hold).toBe(true);
    p.learn(clip(1).id, { ready: 19.5 + LEAD }, 40000); p.tick(40000);
    expect(p.reel!.hold).toBe(false);
    expect(at(41000)).toBeCloseTo(20.5);
  });
  it('is given up when nothing more comes', () => {
    start();
    p.tick(19500); p.tick(19500 + GIVEN_UP - 1); expect(p.reel).not.toBeNull();
    p.tick(19500 + GIVEN_UP + 1); expect(p.reel).toBeNull();
  });
  it('cannot be skipped past what is there', () => {
    start();
    ask(1, { do: 'seek', at: 90 }, 1000); expect(p.reel!.at).toBe(20 - EDGE);
    p.learn(clip(1).id, { ready: Infinity }, 2000);
    ask(1, { do: 'seek', at: 90 }, 3000); expect(p.reel!.at).toBe(90);
  });
  it('can be paused and played while it is dry', () => {
    start();
    p.tick(19500);
    ask(1, { do: 'pause' }, 20000); p.tick(20200); expect(p.reel).toMatchObject({ paused: true, hold: false });
    ask(1, { do: 'play' }, 21000); p.tick(21200); expect(p.reel!.hold).toBe(true);
    p.learn(clip(1).id, { ready: Infinity }, 22000); p.tick(22000); expect(p.reel!.hold).toBe(false);
  });
});

describe('what is on the big screen', () => {
  it('starts once everybody has a picture', () => {
    ask(1, { do: 'add', clip: clip(1) });
    expect(p.reel).toMatchObject({ hold: true, clip: { by: 1 } });
    p.cue(0, p.reel!.mark, true, 1000); p.cue(1, p.reel!.mark, true, 1100);
    expect(p.reel!.hold).toBe(true);
    p.cue(2, p.reel!.mark, true, 1200);
    expect(p.reel!.hold).toBe(false);
    expect(at(3200)).toBeCloseTo(2);
  });
  it('does not wait for ever, nor for someone who has left', () => {
    ask(0, { do: 'add', clip: clip(1) });
    p.tick(PATIENCE - 1); expect(p.reel!.hold).toBe(true);
    p.tick(PATIENCE + 1); expect(p.reel!.hold).toBe(false);
    ask(0, { do: 'seek', at: 50 }, 10000);
    p.cue(0, p.reel!.mark, true, 10100); p.cue(1, p.reel!.mark, true, 10100);
    here = [0, 1]; p.present(here, 10200);
    expect(p.reel!.hold).toBe(false);
  });
  it('is run by whoever put it on, and stopped by them and the host', () => {
    ask(1, { do: 'add', clip: clip(1) }); ready(0);
    for (const a of [{ do: 'pause' }, { do: 'stop' }, { do: 'next' }, { do: 'seek', at: 9 }, { do: 'rate', rate: 2 }] as const) expect(ask(2, a, 1000)).toBe(false);
    expect(ask(1, { do: 'pause' }, 4000)).toBe(true);
    expect(at(9000)).toBeCloseTo(4);
    expect(ask(0, { do: 'play' }, 9000)).toBe(false);
    expect(ask(1, { do: 'play' }, 9000)).toBe(true);
    expect(at(10000)).toBeCloseTo(5);
    expect(ask(0, { do: 'stop' }, 11000)).toBe(true);
  });
  it('keeps its place when its speed changes', () => {
    ask(0, { do: 'add', clip: clip(1) }); ready(0);
    ask(0, { do: 'rate', rate: 2 }, 10000);
    expect(at(10000)).toBeCloseTo(10);
    expect(at(15000)).toBeCloseTo(20);
  });
  it('skips no further than its end, and while paused waits for nobody', () => {
    ask(0, { do: 'add', clip: clip(1) }); ready(0);
    p.learn(clip(1).id, { long: 100 });
    ask(0, { do: 'pause' }, 1000);
    const mark = p.reel!.mark;
    ask(0, { do: 'seek', at: 500 }, 2000);
    expect(p.reel).toMatchObject({ at: 99, hold: false, paused: true, mark: mark + 1 });
  });
  it('cannot be skipped in while it is live, and does not run out', () => {
    ask(0, { do: 'add', clip: clip(1) }); ready(0);
    p.learn(clip(1).id, { long: 7902232, live: true });
    expect(p.reel).toMatchObject({ live: true, long: 0 });
    expect(ask(0, { do: 'seek', at: 5 }, 1000)).toBe(false);
    p.tick(1e10); expect(p.reel).not.toBeNull();
  });
  it('waits a little for one whose picture stops, but not again and again', () => {
    ask(0, { do: 'add', clip: clip(1) }); ready(0);
    const mark = p.reel!.mark;
    p.cue(2, mark, false, 20000);
    expect(p.reel).toMatchObject({ hold: true, at: 20 });
    p.cue(2, mark, true, 22000);
    expect(p.reel!.hold).toBe(false);
    p.cue(2, mark, false, 30000); expect(p.reel!.hold).toBe(false);
    p.cue(1, mark, false, 31000); expect(p.reel!.hold).toBe(true);
    p.tick(31001 + PATIENCE); expect(p.reel!.hold).toBe(false);
    p.cue(2, mark, false, 20001 + EXCUSED); expect(p.reel!.hold).toBe(true);
  });
  it('takes no notice of a word about the place before the last skip', () => {
    ask(0, { do: 'add', clip: clip(1) });
    const old = p.reel!.mark;
    ready(0); ask(0, { do: 'seek', at: 30 }, 1000);
    for (const i of here) p.cue(i, old, true, 1100);
    expect(p.reel!.hold).toBe(true);
  });
});

describe('the remote', () => {
  const holder = (): number => holderOf(p.reel!, HOST, here);
  beforeEach(() => { ask(1, { do: 'add', clip: clip(1) }); ready(0); });
  it('is with one person at a time, and handed on by whoever has it', () => {
    expect(holder()).toBe(1);
    expect(ask(2, { do: 'give', to: 2 })).toBe(false);
    expect(ask(1, { do: 'give', to: 2 })).toBe(true);
    expect(holder()).toBe(2);
    expect(ask(1, { do: 'pause' }, 1000)).toBe(false);
    expect(ask(2, { do: 'pause' }, 1000)).toBe(true);
    expect(ask(2, { do: 'give', to: 0 })).toBe(true);
    expect(holder()).toBe(0);
  });
  it('can be taken back by the host and by whoever put the clip on, and goes to nobody who is not here', () => {
    ask(1, { do: 'give', to: 2 });
    expect(ask(0, { do: 'give', to: 0 })).toBe(true); expect(holder()).toBe(0);
    expect(ask(1, { do: 'give', to: 1 })).toBe(true); expect(holder()).toBe(1);
    expect(ask(1, { do: 'give', to: 5 })).toBe(false);
  });
  it('goes back while whoever has it is out, and for good once they stay away', () => {
    ask(1, { do: 'give', to: 2 });
    here = [0, 1]; p.present(here, 1000); expect(holder()).toBe(1);
    here = [0, 1, 2]; p.present(here, 2000); p.tick(3000 + AWAY); expect(holder()).toBe(2);
    here = [0, 1]; p.present(here, 50000); p.tick(50001 + AWAY);
    here = [0, 1, 2]; p.present(here, 90000); expect(holder()).toBe(1);
  });
  it('is the host\'s when whoever put the clip on is out too', () => { here = [0, 2]; p.present(here, 1000); expect(holder()).toBe(0); });
  it('stays with the person when they change guest', () => { ask(1, { do: 'give', to: 2 }); here = [0, 1, 7]; p.rename(2, 7); expect(holder()).toBe(7); });
  it('starts again with whoever put the next clip on', () => {
    ask(0, { do: 'add', clip: clip(2) }); ask(1, { do: 'give', to: 2 }); ask(2, { do: 'next' }, 1000);
    expect(p.reel!.clip.by).toBe(0); expect(holder()).toBe(0);
  });
});

describe('subtitles added to what is on', () => {
  const ref = `${'a'.repeat(32)}/50`;
  beforeEach(() => { ask(1, { do: 'add', clip: clip(1) }); ready(0); });
  it('come for everyone from whoever put it on, whoever has the remote', () => {
    ask(1, { do: 'give', to: 2 });
    expect(ask(2, { do: 'words', id: clip(1).id, ref })).toBe(false);
    expect(ask(1, { do: 'words', id: clip(1).id, ref })).toBe(true);
    expect(p.reel!.words).toBe(ref);
  });
  it('are not taken for those of the clip after it', () => {
    ask(1, { do: 'add', clip: clip(2) }); ask(1, { do: 'words', id: clip(1).id, ref }); ask(1, { do: 'next' }, 1000);
    expect(p.reel!.words).toBe('');
    expect(ask(1, { do: 'words', id: clip(1).id, ref })).toBe(false);
  });
  it('move in time, each set by itself', () => {
    const move = (code: string, by: number): boolean => ask(1, { do: 'shift', id: clip(1).id, code, by });
    move('en', 1); move('fr', -0.5); move('en', 1.5);
    expect(p.reel!.shifts).toEqual([['fr', -0.5], ['en', 1.5]]);
  });
});

describe('a clip that is repeated', () => {
  const start = (): void => { ask(1, { do: 'add', clip: clip(1) }); ask(2, { do: 'add', clip: clip(2) }); p.learn(clip(1).id, { long: 100 }); ready(0); };
  it('starts over for everyone each time it ends, until it is told not to', () => {
    start();
    expect(ask(2, { do: 'repeat', on: true })).toBe(false);
    expect(ask(1, { do: 'repeat', on: true })).toBe(true);
    const { mark } = p.reel!;
    p.tick(101500); expect(p.reel).toMatchObject({ clip: { by: 1 }, at: 0, hold: true, again: true, mark: mark + 1 });
    ready(102000); expect(at(112000)).toBeCloseTo(10);
    p.ended(clip(1).id, 202000); expect(p.reel).toMatchObject({ at: 0, mark: mark + 2 });
    ready(202000); ask(1, { do: 'repeat', on: false }, 203000);
    p.ended(clip(1).id, 302000); expect(p.reel).toMatchObject({ clip: { by: 2 }, again: false });
  });
  it('makes way when it is skipped, or cannot be played', () => {
    start(); ask(1, { do: 'repeat', on: true });
    ask(1, { do: 'next' }); expect(p.reel!.clip.by).toBe(2);
    ask(2, { do: 'repeat', on: true }); p.over(clip(2).id, 0); expect(p.reel).toBeNull();
  });
  it('is never a live stream', () => {
    start(); p.learn(clip(1).id, { live: true });
    expect(ask(1, { do: 'repeat', on: true })).toBe(false);
  });
});

describe('what comes next', () => {
  it('follows when the one before has run out, or is skipped, and then the screen goes dark', () => {
    for (const n of [1, 2, 3]) ask(1, { do: 'add', clip: clip(n) });
    ready(0); p.learn(clip(1).id, { long: 60 });
    p.tick(60500); expect(p.reel!.clip.title).toBe('Clip 1');
    p.tick(61500); expect(p.reel!.clip.title).toBe('Clip 2');
    ask(1, { do: 'next' }, 62000); expect(p.reel!.clip.title).toBe('Clip 3');
    p.over(clip(2).id, 63000); expect(p.reel!.clip.title).toBe('Clip 3');
    p.over(clip(3).id, 63000); expect(p.reel).toBeNull();
  });
  it('is added to by anyone, unless the host has locked sharing, and holds only so many', () => {
    expect(ask(2, { do: 'add', clip: clip(1) }, 0, true)).toBe(false);
    expect(ask(0, { do: 'add', clip: clip(1) }, 0, true)).toBe(true);
    for (let i = 0; i < LINE; i++) expect(ask(2, { do: 'add', clip: clip(i + 2) })).toBe(true);
    expect(ask(2, { do: 'add', clip: clip(99) })).toBe(false);
  });
  it('belongs to whoever asked, whatever they say', () => {
    ask(0, { do: 'add', clip: clip(1) }); ask(2, { do: 'add', clip: clip(2, 0) });
    expect(p.next[0].by).toBe(2);
    expect(ask(1, { do: 'drop', id: clip(2).id })).toBe(false);
    expect(ask(2, { do: 'drop', id: clip(2).id })).toBe(true);
    expect(p.next).toHaveLength(0);
  });
});

describe('who is in the room', () => {
  it('keeps somebody\'s clip theirs while they mend their line, and through a change of guest', () => {
    ask(1, { do: 'add', clip: clip(1) }); ready(0);
    p.present([0, 2], 1000); p.tick(1000 + AWAY / 2); p.present([0, 1, 2], 2000 + AWAY / 2); p.tick(5000 + AWAY);
    expect(p.reel!.clip.by).toBe(1);
    p.rename(1, 6); expect(p.reel!.clip.by).toBe(6);
    p.present([0, 2], 50000); p.tick(50001 + AWAY);
    expect(p.reel!.clip.by).toBe(-1);
  });
  it('goes on from the same place under another host', () => {
    ask(1, { do: 'add', clip: clip(1) }); ready(0);
    const heir = new Programme(() => {}, () => [1, 2]);
    heir.adopt({ ...p.reel!, t: p.reel!.t - 29500 }, p.next, 500);
    expect(placeOf(heir.reel!, 500)).toBeCloseTo(30);
    heir.ask(1, 1, false, { do: 'seek', at: 5 }, 600);
    expect(heir.reel!.mark).toBeGreaterThan(p.reel!.mark);
  });
});

it('lets through only messages that are what they say', () => {
  const reel = { clip: clip(1, 1), at: 0, t: 5, rate: 1, paused: false, hold: false, again: false, mark: 1, live: false, long: 0, run: -1, words: '', shifts: [] };
  expect(isMessage({ t: 'reel', reel, next: [clip(2)], h: 1 })).toBe(true);
  expect(isMessage({ t: 'reel', reel: null, next: [], h: 1 })).toBe(true);
  for (const bad of [{ run: 'x' }, { words: '../../film.json' }, { shifts: [['en', 1e9]] }, { rate: 50 }, { at: NaN }, { clip: { ...clip(1), ref: 'x"><script>' } }, { clip: { ...clip(1), kind: 'link', ref: 'javascript:alert(1)' } }, { clip: { ...clip(1), kind: 'link', ref: 'http://a.b/c.mp4' } }]) expect(isMessage({ t: 'reel', reel: { ...reel, ...bad }, next: [], h: 1 })).toBe(false);
  expect(isMessage({ t: 'ask', ask: { do: 'seek', at: 5 } })).toBe(true);
  expect(isMessage({ t: 'ask', ask: { do: 'seek' } })).toBe(false);
  expect(isMessage({ t: 'ask', ask: { do: 'explode' } })).toBe(false);
  expect(isMessage({ t: 'ask', ask: { do: 'give', to: 3 } })).toBe(true);
  expect(isMessage({ t: 'ask', ask: { do: 'give', to: -1 } })).toBe(false);
  expect(isMessage({ t: 'ask', ask: { do: 'words', id: clip(1).id, ref: 'https://a.b/c' } })).toBe(false);
});

describe('the clock of what is on', () => {
  const start = (long = 0): void => { ask(1, { do: 'add', clip: clip(1) }); if (long) p.learn(clip(1).id, { long }); ready(0); };
  it('stands while it is paused or waits, and never runs back or past the end', () => {
    start(50); expect(at(10000)).toBe(10); expect(at(-5000)).toBe(0); expect(at(90000)).toBe(50); ask(1, { do: 'pause' }, 10000); expect(at(40000)).toBe(10); ask(1, { do: 'seek', at: 20 }, 40000); expect(at(60000)).toBe(20);
    ask(1, { do: 'play' }, 60000); expect(at(65000)).toBe(25); p.learn(clip(1).id, { live: true }); expect(at(960000)).toBeGreaterThan(50);
  });
  it('waits its full patience and no longer', () => { ask(1, { do: 'add', clip: clip(1) }, 1000); p.tick(1000 + PATIENCE); expect(p.reel!.hold).toBe(true); p.tick(1001 + PATIENCE); expect(p.reel!.hold).toBe(false); });
  it('waits for everyone whose picture has stopped, not only for the first', () => { start(); p.cue(1, p.reel!.mark, false, 1000); p.cue(2, p.reel!.mark, false, 1100); p.cue(1, p.reel!.mark, true, 1200); expect(p.reel!.hold).toBe(true); p.cue(2, p.reel!.mark, true, 1300); expect(p.reel!.hold).toBe(false); });
  it('ends by itself only once it has run out, a second late', () => { start(10); p.tick(10900); expect(p.reel).not.toBeNull(); p.tick(11100); expect(p.reel).toBeNull(); start(10); ask(1, { do: 'pause' }, 5000); p.tick(99000); expect(p.reel).not.toBeNull(); });
  it('knows a film sent whole from one still coming after a change of clip', () => { start(); p.learn(clip(1).id, { ready: 20 }); ask(1, { do: 'add', clip: clip(2) }); ask(1, { do: 'next' }); ready(0); p.tick(40000); expect(p.reel!.hold).toBe(false); });
});
describe('what is learnt of a clip', () => {
  it('is told once, and only when it is news of the clip that is on', () => {
    ask(1, { do: 'add', clip: { ...clip(1), title: '' } }); told = 0; p.learn(clip(2).id, { title: 'Other' }); expect(told).toBe(0); p.learn(clip(1).id, { title: 'Metropolis', long: 100 }); expect(told).toBe(1); expect(p.reel).toMatchObject({ long: 100, clip: { title: 'Metropolis' } });
    p.learn(clip(1).id, { title: 'Nosferatu', long: 100.5 }); expect(told).toBe(1); expect(p.reel).toMatchObject({ long: 100, clip: { title: 'Metropolis' } }); p.learn(clip(1).id, { long: 101 }); expect(p.reel!.long).toBe(101); p.learn(clip(1).id, { live: true }); expect(p.reel).toMatchObject({ live: true, long: 0 });
  });
});
describe('an absence', () => {
  it('is forgiven when they come back in time, however often', () => { ask(1, { do: 'add', clip: clip(1) }); for (let t = 0; t < 5; t++) { here = [0, 2]; p.present(here, t * AWAY); here = [0, 1, 2]; p.present(here, (t + 0.9) * AWAY); p.tick((t + 0.95) * AWAY); expect(p.reel!.clip.by).toBe(1); } });
  it('is not one a new host counts from before it was host', () => { ask(1, { do: 'add', clip: clip(1) }); here = [0, 2]; p.present(here, 0); p.adopt(p.reel, [], AWAY); p.tick(AWAY + 10); expect(p.reel!.clip.by).toBe(1); });
});
