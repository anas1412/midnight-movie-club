const DIRECT: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

export function usable(data: unknown): RTCIceServer[] | null {
  const list = (data as { iceServers?: unknown } | null)?.iceServers;
  if (!Array.isArray(list) || list.length === 0 || list.length > 8) return null;
  const out: RTCIceServer[] = [];
  for (const item of list as Record<string, unknown>[]) {
    const urls = (Array.isArray(item?.urls) ? item.urls : [item?.urls]).filter((u): u is string => typeof u === 'string' && /^(stun|turns?):/.test(u));
    if (urls.length === 0) return null;
    const server: RTCIceServer = { urls };
    if (typeof item.username === 'string') server.username = item.username;
    if (typeof item.credential === 'string') server.credential = item.credential;
    out.push(server);
  }
  return out;
}

let held: { servers: RTCIceServer[]; until: number; relayed: boolean } | null = null;

export const hasRelay = (): boolean => held?.relayed ?? false;

export async function iceServers(): Promise<RTCIceServer[]> {
  if (held && Date.now() < held.until) return held.servers;
  try {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 4000);
    const answer = await fetch('/api/turn', { method: 'POST', signal: stop.signal });
    clearTimeout(timer);
    if (answer.ok) {
      const data = await answer.json() as { ttl?: unknown };
      const servers = usable(data);
      if (servers) {
        const ttl = typeof data.ttl === 'number' ? data.ttl : 3600;
        held = { servers, until: Date.now() + ttl * 500, relayed: true };
        return servers;
      }
    }
  } catch {}
  held = { servers: DIRECT, until: Date.now() + 60000, relayed: false };
  return DIRECT;
}
