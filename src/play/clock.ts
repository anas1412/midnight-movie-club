export type Phase = 'bets' | 'shut' | 'mine' | 'theirs';
export interface Dial { head: string; big: string; foot: string; tone: 'open' | 'late' | 'shut' | 'wait' }
export const LATE = 5;

export function tellTime(phase: Phase, left: number | null): Dial {
  const n = left === null ? null : Math.max(0, Math.ceil(left)), foot = n === 1 ? 'second left' : 'seconds left', late = n !== null && n <= LATE;
  if (phase === 'shut' || (phase === 'bets' && n === 0)) return { head: 'BETS', big: 'CLOSED', foot: 'Wait for the result', tone: 'shut' };
  if (phase === 'bets') return n === null ? { head: 'BETS', big: 'OPEN', foot: 'Take your time', tone: 'open' } : { head: late ? 'LAST BETS' : 'BETS OPEN', big: `${n}`, foot, tone: late ? 'late' : 'open' };
  if (phase === 'theirs') return n === null ? { head: 'WAIT', big: '\u2022\u2022\u2022', foot: 'Another player\u2019s turn', tone: 'wait' } : { head: 'THEIR TURN', big: `${n}`, foot, tone: 'wait' };
  return n === null ? { head: 'YOUR', big: 'TURN', foot: 'Take your time', tone: 'open' } : { head: 'YOUR TURN', big: `${n}`, foot, tone: late ? 'late' : 'open' };
}
