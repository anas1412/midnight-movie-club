export const VISITS = ((import.meta.env.VITE_VISITS_SERVER as string | undefined) ?? '').replace(/\/+$/, '');

export type Doing = 'house' | 'room' | 'video' | 'youtube' | 'share' | 'channels' | 'mic' | 'piano' | 'cards' | 'drinks' | 'food' | 'books';
export interface Look { room: string; doing: Doing[]; here: boolean }

export const EVERY = 5 * 60_000;
const NAP = 90_000;

export class Visit {
  private page = crypto.randomUUID().replaceAll('-', '');
  private spent = new Map<Doing, number>();
  private last: number;
  private sent = -Infinity;
  private room = '';
  private gone = false;

  constructor(private look: () => Look, private tell: (body: string, leaving: boolean) => void, private now: () => number = () => performance.now()) {
    this.last = now();
  }

  glance(): void {
    if (this.gone) return;
    const now = this.now(), { room, doing, here } = this.look(), passed = now - this.last;
    this.last = now;
    if (here && passed <= NAP) for (const what of doing) this.spent.set(what, (this.spent.get(what) ?? 0) + passed);
    if (room === this.room && now - this.sent < EVERY) return;
    if (!here && !room && room === this.room) return;
    this.room = room;
    this.send(false);
  }

  leave(): void {
    if (this.gone) return;
    this.glance();
    this.gone = true;
    this.send(true);
  }

  back(): void {
    if (!this.gone) return;
    this.gone = false;
    this.last = this.now();
    this.sent = -Infinity;
    this.glance();
  }

  private send(leaving: boolean): void {
    const spent: Partial<Record<Doing, number>> = {};
    for (const [what, ms] of this.spent) if (ms >= 1000) { spent[what] = Math.floor(ms / 1000); this.spent.set(what, ms % 1000); }
    this.sent = this.now();
    this.tell(JSON.stringify({ page: this.page, room: leaving ? '' : this.room, spent, leaving }), leaving);
  }
}

export function toServer(body: string, leaving: boolean): void {
  const url = `${VISITS}/visit`;
  try {
    if (leaving && navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return;
    void fetch(url, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch {}
}

export function countVisit(look: () => Look): void {
  if (!VISITS || navigator.webdriver) return;
  const visit = new Visit(look, toServer);
  visit.glance();
  setInterval(() => visit.glance(), 5000);
  addEventListener('pagehide', () => visit.leave());
  addEventListener('pageshow', () => visit.back());
}
