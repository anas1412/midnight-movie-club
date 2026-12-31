import { cleanName, NAME_LIMIT } from './protocol';
import { forgetPass } from './room-pass';

export type Door = 'google' | 'discord';
export interface User { id: string; name: string }
export interface Standing { user: User | null; doors: Door[]; visit: string }

const NOBODY: Standing = { user: null, doors: [], visit: '' };
const FIRST_WAIT = 1000, LONGEST_WAIT = 15_000;
const isDoor = (d: unknown): d is Door => d === 'google' || d === 'discord';

export function readStanding(data: unknown): Standing {
  const { user, doors, visit } = (data ?? {}) as { user?: Partial<User> | null; doors?: unknown; visit?: unknown };
  return {
    user: typeof user?.id === 'string' && typeof user.name === 'string' ? { id: user.id, name: user.name } : null,
    doors: Array.isArray(doors) ? doors.filter(isDoor) : [],
    visit: typeof visit === 'string' ? visit : '',
  };
}

async function askWho(): Promise<Standing | null> {
  try {
    const answer = await fetch('/api/auth/me', { signal: AbortSignal.timeout(8000) });
    if (!answer.ok) return null;
    if (answer.headers.get('content-type')?.includes('text/html')) return NOBODY;
    const data: unknown = await answer.json();
    return Array.isArray((data as { doors?: unknown } | null)?.doors) ? readStanding(data) : null;
  } catch { return null; }
}

export const mayEnter = ({ user, doors }: Standing): boolean => user !== null || doors.length === 0;

export function nameToShow({ name }: User): string {
  const line = name.replace(/\s+/g, ' ').trim(), whole = cleanName(line);
  if ([...line].length <= NAME_LIMIT || !whole.includes(' ') || [...line][[...whole].length] === ' ') return whole;
  return whole.slice(0, whole.lastIndexOf(' '));
}

export const calledAs = (user: User, nick: string): string => cleanName(nick) || nameToShow(user);

export function nickOf(user: User, written: string): string {
  const nick = cleanName(written);
  return nick === nameToShow(user) ? '' : nick;
}

export class Account {
  standing = NOBODY;
  known = false;
  silent = false;
  onChange: () => void = () => {};
  private wait = FIRST_WAIT;
  private again: ReturnType<typeof setTimeout> | undefined;
  private turn = 0;

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') new BroadcastChannel('mmc-sign-in').onmessage = () => { void this.look(); };
  }

  async look(): Promise<void> {
    clearTimeout(this.again);
    const turn = ++this.turn, next = await askWho();
    if (turn !== this.turn) return;
    this.silent = next === null;
    if (!next) {
      this.again = setTimeout(() => void this.look(), this.wait);
      this.wait = Math.min(LONGEST_WAIT, this.wait * 2);
      if (!this.known) this.onChange();
      return;
    }
    this.wait = FIRST_WAIT;
    if (next.user?.id !== this.standing.user?.id) forgetPass();
    this.standing = next;
    this.known = true;
    this.onChange();
  }

  enter(door: Door, room: string | null): void {
    const start = `/api/auth/start?with=${door}`;
    if (window.open(start, 'mmc-sign-in', 'popup,width=520,height=720')) return;
    location.assign(`${start}&page=1${room ? `&room=${room}` : ''}`);
  }

  async leave(): Promise<void> {
    try {
      if ((await fetch('/api/auth/leave', { method: 'POST' })).ok) {
        this.known = false;
        this.standing = NOBODY;
        forgetPass();
        this.onChange();
      }
    } catch {}
    await this.look();
  }
}
