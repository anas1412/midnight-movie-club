export const localTime = (): number => performance.now();
const KEEP = 8;

export class RoomClock {
  offset = 0;
  private answers: { wait: number; offset: number }[] = [];

  now(): number {
    return localTime() + this.offset;
  }

  hint(host: number): void {
    if (!this.answers.length) this.offset = host - localTime();
  }

  answer(sent: number, host: number, now = localTime()): void {
    const wait = now - sent;
    if (wait < 0 || wait > 10000) return;
    this.answers.push({ wait, offset: host + wait / 2 - now });
    if (this.answers.length > KEEP) this.answers.shift();
    this.offset = this.answers.reduce((a, b) => (b.wait < a.wait ? b : a)).offset;
  }

  get sure(): boolean {
    return this.answers.length >= 4;
  }

  reset(): number {
    const was = this.offset;
    this.offset = 0; this.answers = [];
    return was;
  }
}
