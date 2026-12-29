export type Outcome =
  | 'no-room'
  | 'no-answer'
  | 'held'
  | 'unreachable'
  | 'limited'
  | 'stranger';

export type Step =
  | { act: 'knock' }
  | { act: 'claim' }
  | { act: 'wait'; ms: number }
  | { act: 'stop' };

export interface RejoinTimes {
  turn: number;
  deadline: number;
  pause: number;
}

export const REJOIN: RejoinTimes = { turn: 8000, deadline: 120000, pause: 1500 };

export class Rejoin {
  readonly rank: number;
  readonly until: number;
  private freeAt = Infinity;

  constructor(line: readonly number[], me: number, private start: number, private times: RejoinTimes = REJOIN) {
    this.rank = line.indexOf(me);
    this.until = start + times.deadline;
  }

  get turnAt(): number {
    if (this.rank < 0) return Infinity;
    const wait = this.rank * this.times.turn;
    return this.rank === 0 ? this.start : Math.max(this.start + wait, this.freeAt + wait);
  }

  next(now: number): Step {
    if (now >= this.until) return { act: 'stop' };
    return now >= this.turnAt ? { act: 'claim' } : { act: 'knock' };
  }

  after(outcome: Outcome, now: number): Step {
    if (now >= this.until) return { act: 'stop' };
    if (outcome === 'held') return { act: 'knock' };
    if (outcome === 'unreachable' || outcome === 'limited' || outcome === 'stranger') return { act: 'wait', ms: this.times.pause * 2 };
    if (outcome === 'no-room') this.freeAt = Math.min(this.freeAt, now);
    if (now >= this.turnAt && outcome === 'no-room') return { act: 'claim' };
    return { act: 'wait', ms: Math.max(0, Math.min(this.times.pause, this.until - now)) };
  }
}
