import { describe, expect, it } from 'vitest';
import { LATE, tellTime } from '../src/play/clock';

describe('the clock on the tables', () => {
  it('counts whole seconds down, turns red for the last ones, and says closed at zero', () => {
    expect(tellTime('bets', 24.1)).toEqual({ head: 'BETS OPEN', big: '25', foot: 'seconds left', tone: 'open' }); expect(tellTime('bets', LATE + 0.1).tone).toBe('open'); expect(tellTime('bets', LATE)).toMatchObject({ head: 'LAST BETS', big: `${LATE}`, tone: 'late' }); expect(tellTime('bets', 0.4)).toMatchObject({ big: '1', foot: 'second left' });
    for (const d of [tellTime('bets', 0), tellTime('shut', null), tellTime('shut', 9)]) expect(d).toMatchObject({ head: 'BETS', big: 'CLOSED', tone: 'shut' });
  });
  it('says whose turn it is, and that there is no hurry when nothing is counted', () => {
    expect(tellTime('mine', 30)).toMatchObject({ head: 'YOUR TURN', big: '30', tone: 'open' }); expect(tellTime('mine', 3).tone).toBe('late'); expect(tellTime('theirs', 3)).toMatchObject({ head: 'THEIR TURN', big: '3', tone: 'wait' }); expect(tellTime('theirs', null).tone).toBe('wait');
    for (const phase of ['bets', 'mine'] as const) expect(tellTime(phase, null)).toMatchObject({ foot: 'Take your time', tone: 'open' });
  });
});
