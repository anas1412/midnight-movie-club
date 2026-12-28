import list from './channels.json';

export interface Channel {
  name: string;
  id: string;
}

export function videoId(link: string): string | null {
  const text = link.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)/)?.[1] ?? null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export function readChannels(raw: unknown): Channel[] {
  const entries = (raw as { channels?: unknown } | null)?.channels;
  if (!Array.isArray(entries)) return [];
  const out: Channel[] = [];
  for (const e of entries) {
    const { name, link } = (e ?? {}) as { name?: unknown; link?: unknown };
    const id = typeof link === 'string' ? videoId(link) : null;
    if (!id || out.some((c) => c.id === id)) continue;
    out.push({ id, name: typeof name === 'string' && name.trim() ? name.trim() : `Channel ${out.length + 1}` });
  }
  return out;
}

export const CHANNELS = readChannels(list);
