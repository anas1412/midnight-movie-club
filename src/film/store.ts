export const STORE = ((import.meta.env.VITE_FILM_SERVER as string | undefined) ?? '').replace(/\/+$/, '');

export interface FilmTrack { code: string; name: string; file: string }
export interface FilmCard {
  title: string;
  long: number;
  tracks: FilmTrack[];
  pick: string;
  whole: boolean;
}

export const addressOf = (id: string, name: string): string => `${STORE}/films/${id}/${name}`;

const isTrack = (v: unknown): v is FilmTrack => {
  const t = v as Record<string, unknown> | null;
  return typeof t === 'object' && t !== null && typeof t.code === 'string' && t.code.length <= 40 && typeof t.name === 'string' && t.name.length <= 90 && typeof t.file === 'string' && /^subs-\d{1,2}\.json$/.test(t.file);
};
export function readCard(v: unknown): FilmCard | null {
  const c = v as Record<string, unknown> | null;
  if (typeof c !== 'object' || c === null || typeof c.title !== 'string' || typeof c.long !== 'number' || !(c.long > 0 && c.long < 1e6) || !Array.isArray(c.tracks) || c.tracks.length > 99 || !c.tracks.every(isTrack)) return null;
  return { title: c.title, long: c.long, tracks: c.tracks as FilmTrack[], pick: typeof c.pick === 'string' ? c.pick : '', whole: c.whole === true };
}

export class Refusal extends Error {}
const WHY: Record<string, string> = {
  full: 'There is no room for another video right now. Try again once one has ended',
  many: 'You have too many videos here already. Try again once one has ended',
  month: 'The room for videos is used up for this month',
};

export async function freeRoom(): Promise<number> {
  const res = await fetch(`${STORE}/room`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Refusal('Videos cannot be sent right now');
  return ((await res.json()) as { free: number }).free;
}

export async function measure(): Promise<number> {
  let up = 0;
  for (const size of [400_000, 4_000_000]) {
    const from = performance.now();
    const res = await fetch(`${STORE}/probe`, { method: 'POST', body: noise(size), signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Refusal('Videos cannot be sent right now');
    const took = (performance.now() - from) / 1000;
    up = (size * 8) / Math.max(0.01, took);
    if (took > 2) break;
  }
  return up;
}
function noise(size: number): Blob {
  const piece = crypto.getRandomValues(new Uint8Array(65536)), parts: Uint8Array<ArrayBuffer>[] = [];
  for (let n = 0; n < size; n += piece.length) parts.push(piece.slice(0, Math.min(piece.length, size - n)));
  return new Blob(parts);
}

export interface Place { id: string; key: string }
export async function openFilm(size: number): Promise<Place> {
  const res = await fetch(`${STORE}/films`, { method: 'POST', body: JSON.stringify({ size }), signal: AbortSignal.timeout(10000) });
  if (res.ok) return (await res.json()) as Place;
  throw new Refusal(WHY[((await res.json().catch(() => ({}))) as { why?: string }).why ?? ''] ?? 'Videos cannot be sent right now');
}

export const wantFilm = (id: string): void => { void fetch(`${STORE}/films/${id}`, { method: 'POST' }).catch(() => {}); };

export const closeFilm = (id: string, key: string): void => { void fetch(`${STORE}/films/${id}`, { method: 'DELETE', headers: { 'X-Key': key }, keepalive: true }).catch(() => {}); };

const AGAIN = [1000, 2000, 4000, 8000, 15000, 30000];
export async function putPiece(id: string, key: string, name: string, body: BodyInit, signal: AbortSignal): Promise<void> {
  for (let n = 0; ; n++) {
    try {
      const res = await fetch(`${STORE}/films/${id}`, { method: 'PUT', headers: { 'X-Key': key, 'X-Name': name }, body, signal });
      if (res.ok) return;
      if (res.status < 500 || res.status === 507) throw new Refusal(WHY[((await res.json().catch(() => ({}))) as { why?: string }).why ?? ''] ?? 'The rest of the video was refused');
    } catch (e) {
      if (signal.aborted || e instanceof Refusal) throw e;
    }
    if (n >= AGAIN.length) throw new Refusal('The connection was lost, so the rest of the video could not be sent');
    await new Promise((r) => setTimeout(r, AGAIN[n]));
  }
}
