/** This browser's own time in milliseconds, which never jumps. */
export const localTime = (): number => performance.now();
/** How many answers are kept. */
const KEEP = 8;

/**
 * The host's clock, read from another browser. Each question to the host comes back with the host's time in it,
 * which was about halfway through the wait: the shorter the wait, the less room for error, so the quickest of the
 * last few answers is believed and the rest ignored.
 */
export class RoomClock {
  /** How far the host's clock is ahead of this browser's. */
  offset = 0;
  private answers: { wait: number; offset: number }[] = [];

  now(): number {
    return localTime() + this.offset;
  }

  /** The host said `host`, just now: good enough until a question has been answered. */
  hint(host: number): void {
    if (!this.answers.length) this.offset = host - localTime();
  }

  /** A question sent at `sent` was answered with `host`. */
  answer(sent: number, host: number, now = localTime()): void {
    const wait = now - sent;
    if (wait < 0 || wait > 10000) return;
    this.answers.push({ wait, offset: host + wait / 2 - now });
    if (this.answers.length > KEEP) this.answers.shift();
    this.offset = this.answers.reduce((a, b) => (b.wait < a.wait ? b : a)).offset;
  }

  /** Whether the host has answered a few times. */
  get sure(): boolean {
    return this.answers.length >= 4;
  }

  /** This browser's own clock counts from now on. Answers how far it had been reckoning ahead of it. */
  reset(): number {
    const was = this.offset;
    this.offset = 0; this.answers = [];
    return was;
  }
}
