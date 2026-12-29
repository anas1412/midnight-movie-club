export type Door = 'google' | 'discord';
export interface User { id: string; name: string }
export interface Standing { user: User | null; doors: Door[] }

const NOBODY: Standing = { user: null, doors: [] };
const isDoor = (d: unknown): d is Door => d === 'google' || d === 'discord';

export function readStanding(data: unknown): Standing {
  const { user, doors } = (data ?? {}) as { user?: Partial<User> | null; doors?: unknown };
  return {
    user: typeof user?.id === 'string' && typeof user.name === 'string' ? { id: user.id, name: user.name } : null,
    doors: Array.isArray(doors) ? doors.filter(isDoor) : [],
  };
}

export class Account {
  standing = NOBODY;
  onChange: (standing: Standing, arrived: boolean) => void = () => {};

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') new BroadcastChannel('mmc-sign-in').onmessage = () => { void this.look(); };
  }

  async look(): Promise<void> {
    let next = NOBODY;
    try {
      const answer = await fetch('/api/auth/me');
      if (answer.ok) next = readStanding(await answer.json());
    } catch {}
    const arrived = next.user !== null && next.user.id !== this.standing.user?.id;
    this.standing = next;
    this.onChange(next, arrived);
  }

  enter(door: Door, room: string | null): void {
    const start = `/api/auth/start?with=${door}`;
    if (window.open(start, 'mmc-sign-in', 'popup,width=520,height=720')) return;
    location.assign(`${start}&page=1${room ? `&room=${room}` : ''}`);
  }

  async leave(): Promise<void> {
    try { await fetch('/api/auth/leave', { method: 'POST' }); } catch {}
    await this.look();
  }
}
