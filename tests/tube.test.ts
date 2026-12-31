import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Tube } from '../src/show/tube';
import { fakePage, FakeFrame } from './fake-page';

let hear: Set<(e: unknown) => void>, tube: Tube;
const PLAYING = 1, PAUSED = 2;
const frame = (): FakeFrame => FakeFrame.all.at(-1)!;
const inPage = (): FakeFrame[] => FakeFrame.all.filter((f) => !f.removed);
const says = (playerState: number, currentTime?: number): void => { for (const f of hear) f({ source: frame().contentWindow, data: JSON.stringify({ event: 'infoDelivery', info: { playerState, currentTime } }) }); };

beforeEach(() => {
  vi.useFakeTimers(); fakePage(); hear = new Set();
  vi.stubGlobal('location', { origin: 'https://club.test' });
  vi.stubGlobal('addEventListener', (_: string, f: (e: unknown) => void) => hear.add(f));
  tube = new Tube({ insertBefore: () => {} } as unknown as HTMLElement, null, 'first');
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('the gramophone, when something comes on the big screen', () => {
  it('is taken out of the page when it was still loading, since it would not hear that it must stop', () => {
    tube.setOn(true); expect(inPage()).toHaveLength(1);
    tube.setOn(false); expect(inPage()).toHaveLength(0);
  });
  it('is paused where it is when it was playing, and carries on afterwards', () => {
    tube.setOn(true); says(PLAYING);
    tube.setOn(false); expect([inPage().length, frame().orders('pauseVideo').length]).toEqual([1, 1]);
    says(PAUSED); frame().told = [];
    tube.setOn(true); expect([FakeFrame.all.length, frame().orders('playVideo').length]).toEqual([1, 1]);
  });
  it('does not start again when the host turns the channel', () => {
    tube.setOn(true); says(PLAYING); tube.setOn(false); says(PAUSED);
    tube.tune('second'); expect(inPage()).toHaveLength(0);
    vi.advanceTimersByTime(60_000); expect(inPage()).toHaveLength(0);
  });
  it('comes back on the channel it was turned to meanwhile', () => {
    tube.setOn(true); tube.setOn(false); tube.tune('second'); tube.setOn(true);
    expect(inPage().map((f) => new URL(f.src).pathname)).toEqual(['/embed/second']);
  });
  it('is paused again when it starts by itself', () => {
    tube.setOn(true); says(PLAYING); tube.setOn(false); says(PAUSED); frame().told = [];
    says(PLAYING); expect(frame().orders('pauseVideo')).toHaveLength(1);
  });
});

describe('the gramophone, turned to another channel', () => {
  const logged = (what: string): unknown[] => tube.log.filter((l) => l.what === what).map((l) => l.value);
  const listening = (): number => frame().told.filter((m) => m.event === 'listening').length;

  it('knows nothing of the last channel, and asks the new one to speak', () => {
    tube.setOn(true); says(PLAYING, 40); expect([tube.playing, tube.time]).toEqual([true, 40]);
    tube.tune('second'); expect([tube.playing, tube.time]).toEqual([false, -1]);
    frame().told = []; vi.advanceTimersByTime(1500); expect(listening()).toBe(1);
  });
  it('knows nothing of the last channel when it was turned while it was off', () => {
    tube.setOn(true); says(PLAYING, 40); tube.setOn(false); tube.tune('second'); tube.setOn(true);
    expect([tube.playing, tube.time]).toEqual([false, -1]);
    vi.advanceTimersByTime(1500); expect(listening()).toBe(1);
  });
  it('is asked to play before it is loaded anew, even when the last channel had been asked already', () => {
    tube.setOn(true); says(PLAYING, 40);
    vi.advanceTimersByTime(10_500); expect(logged('stalled')).toHaveLength(1);
    tube.tune('second');
    vi.advanceTimersByTime(9000); expect([logged('stalled').length, logged('reload').length]).toEqual([2, 0]);
  });
  it('does not wait longer for the new channel because the last one had to be loaded anew', () => {
    tube.setOn(true); vi.advanceTimersByTime(18_000); expect(logged('reload')).toEqual([1]);
    tube.tune('second'); vi.advanceTimersByTime(18_000); expect(logged('reload')).toEqual([1, 1]);
  });
});

describe('the loudness of the gramophone', () => {
  const reports = (volume: number, muted: boolean): void => { for (const f of hear) f({ source: frame().contentWindow, data: JSON.stringify({ event: 'initialDelivery', info: { volume, muted } }) }); };
  const orders = (): unknown[] => frame().told.filter((m) => m.func === 'setVolume' || m.func === 'unMute').map((m) => [m.func, ...m.args!]);
  const silent = (): boolean => new URL(frame().src).searchParams.get('mute') === '1';

  it('starts in silence, and is heard only once it has been told how loud to be', () => {
    tube.setOn(true); tube.setVolume(0.2); expect(silent()).toBe(true);
    frame().told = []; reports(100, true);
    expect(orders()).toEqual([['setVolume', 20], ['unMute']]);
    frame().told = []; reports(20, false); expect(orders()).toEqual([]);
  });
  it('starts in silence again on another channel, and when it is loaded anew', () => {
    tube.setOn(true); tube.setVolume(0.2); reports(100, true);
    tube.tune('second'); expect(silent()).toBe(true);
    frame().told = []; reports(100, true); expect(orders()).toEqual([['setVolume', 20], ['unMute']]);
    vi.advanceTimersByTime(18_000); expect(tube.log.some((l) => l.what === 'reload')).toBe(true);
    expect(silent()).toBe(true);
    frame().told = []; reports(100, true); expect(orders()).toEqual([['setVolume', 20], ['unMute']]);
  });
  it('stays silent for somebody who turned it right down, until they turn it up', () => {
    tube.setOn(true); tube.setVolume(0); reports(100, true); expect(frame().orders('unMute')).toEqual([]);
    tube.setVolume(0.4); frame().told = []; reports(40, true); expect(orders()).toEqual([['setVolume', 40], ['unMute']]);
  });
});
