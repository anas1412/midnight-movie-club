import { OWN, type Broker } from './broker';
import { cleanName, PROTOCOL, validCode } from './protocol';

export interface Listing { code: string; host: string; guests: number }
export interface Notice extends Listing { token: string; open: boolean; v: number }

const PATIENCE = 6000;

const place = (b: Broker | null): string | null => (b?.probe ? new URL('../rooms', b.probe).href : null);

export async function tellDirectory(b: Broker, notice: Notice): Promise<boolean> {
  const url = place(b);
  if (!url) return !notice.open;
  try {
    return (await fetch(url, { method: 'POST', body: JSON.stringify(notice), headers: { 'Content-Type': 'text/plain' }, signal: AbortSignal.timeout(PATIENCE) })).ok;
  } catch { return false; }
}

export function readListings(data: unknown, seats: number): Listing[] {
  const rooms = (data as { rooms?: unknown } | null)?.rooms;
  if (!Array.isArray(rooms)) return [];
  return (rooms as (Partial<Notice> | null)[]).flatMap((r) => {
    const host = cleanName(r?.host);
    return r && typeof r.code === 'string' && validCode(r.code) && r.v === PROTOCOL && host && typeof r.guests === 'number' && r.guests > 0 && r.guests < seats
      ? [{ code: r.code, host, guests: r.guests }] : [];
  });
}

export async function publicRooms(seats: number, b: Broker | null = OWN): Promise<Listing[] | 'limited' | 'unreachable'> {
  const url = place(b);
  if (!url) return 'unreachable';
  try {
    const said = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(PATIENCE) });
    if (said.status === 429) return 'limited';
    return said.ok ? readListings(await said.json(), seats) : 'unreachable';
  } catch { return 'unreachable'; }
}
