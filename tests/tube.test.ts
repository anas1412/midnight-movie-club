import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Tube } from '../src/show/tube';
import { fakePage, FakeFrame } from './fake-page';

let hear: Set<(e: unknown) => void>, tube: Tube;
const PLAYING = 1, PAUSED = 2;
const frame = (): FakeFrame => FakeFrame.all.at(-1)!;
const inPage = (): FakeFrame[] => FakeFrame.all.filter((f) => !f.removed);
const says = (playerState: number): void => { for (const f of hear) f({ source: frame().contentWindow, data: JSON.stringify({ event: 'infoDelivery', info: { playerState } }) }); };

beforeEach(() => {
  vi.useFakeTimers(); fakePage(); hear = new Set();
  vi.stubGlobal('location', { origin: 'https://club.test' });
  vi.stubGlobal('addEventListener', (_: string, f: (e: unknown) => void) => hear.add(f));
  tube = new Tube({ insertBefore: () => {} } as unknown as HTMLElement, null, 'first');
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('the television, when something comes on the big screen', () => {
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
