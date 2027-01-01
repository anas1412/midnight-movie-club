import { OWN, type Broker } from './broker';
import { cleanAbout, cleanName, PROTOCOL, validCode } from './protocol';

export interface Listing { code: string; host: string; guests: number; showing: boolean; about: string }
export interface Notice extends Listing { token: string; open: boolean; v: number }
export interface Page { rooms: Listing[]; total: number }

const PATIENCE = 6000;

const place = (b: Broker | null): string | null => (b?.probe ? new URL('../rooms', b.probe).href : null);

export async function tellDirectory(b: Broker, notice: Notice): Promise<boolean> {
  const url = place(b);
  if (!url) return !notice.open;
  try {
    return (await fetch(url, { method: 'POST', body: JSON.stringify(notice), headers: { 'Content-Type': 'text/plain' }, signal: AbortSignal.timeout(PATIENCE) })).ok;
  } catch { return false; }
}

export function readPage(data: unknown): Page {
  const { rooms, total } = (data ?? {}) as { rooms?: unknown; total?: unknown };
  const read = !Array.isArray(rooms) ? [] : (rooms as (Partial<Listing> | null)[]).flatMap((r) => {
    const host = cleanName(r?.host);
    return r && typeof r.code === 'string' && validCode(r.code) && host && typeof r.guests === 'number' && r.guests > 0
      ? [{ code: r.code, host, guests: r.guests, showing: r.showing === true, about: cleanAbout(r.about) }] : [];
  });
  return { rooms: read, total: typeof total === 'number' && total >= read.length ? total : read.length };
}

export async function publicRooms(seats: number, { from, find }: { from: number; find: string }, b: Broker | null = OWN): Promise<Page | 'limited' | 'unreachable'> {
  const url = place(b);
  if (!url) return 'unreachable';
  try {
    const said = await fetch(`${url}?${new URLSearchParams({ v: String(PROTOCOL), seats: String(seats), from: String(from), find })}`, { cache: 'no-store', signal: AbortSignal.timeout(PATIENCE) });
    if (said.status === 429) return 'limited';
    return said.ok ? readPage(await said.json()) : 'unreachable';
  } catch { return 'unreachable'; }
}
