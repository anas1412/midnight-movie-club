import type { Clip } from '../net/protocol';
import { videoId } from './channels';

/** The longest title kept. */
export const TITLE = 120;
export const tidyTitle = (t: unknown): string => (typeof t === 'string' ? [...t.replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, TITLE).join('') : '');

/** Seconds in a YouTube link's `t`: `90`, `90s` or `1h2m3s`. */
export function startIn(text: string | null): number {
  if (!text) return 0;
  if (/^\d+$/.test(text)) return Math.min(Number(text), 86400);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text);
  return m ? Math.min(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0), 86400) : 0;
}

/** A file's name as a title: without its ending, and with spaces for its dots. */
export const titleOf = (name: string): string => tidyTitle(name.replace(/\.\w{2,4}$/, '').replace(/[._]+/g, ' '));

export type Found = { clip: Clip } | { why: string };

/** What a pasted line points to, or why it cannot be shown. Nothing is asked of any site yet. */
export function readLink(line: string, id: string): Found {
  let text = line.trim();
  if (!text) return { why: 'Paste a link first' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = `https://${text}`;
  let url: URL;
  try { url = new URL(text); } catch { return { why: 'That is not a link' }; }
  const clip = (kind: Clip['kind'], ref: string, title: string, from: number): Found => ({ clip: { id, kind, ref, title, by: -1, from } });
  const video = videoId(text);
  if (video) return clip('youtube', video, '', startIn(url.searchParams.get('t') ?? url.searchParams.get('start')));
  if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(url.hostname)) return { why: 'That YouTube link has no video in it' };
  // A page served safely may not play a picture that is not.
  if (url.protocol !== 'https:' || !url.hostname.includes('.')) return { why: 'The link has to start with https://' };
  if (url.href.length > 2000) return { why: 'That link is too long' };
  let name = url.pathname.split('/').pop() ?? '';
  try { name = decodeURIComponent(name); } catch { /* shown as it is */ }
  return clip('link', url.href, titleOf(name) || url.hostname, 0);
}

/** Asks the site whether the clip can be shown here, and what it is called. */
export async function lookUp(clip: Clip): Promise<Found> {
  if (clip.kind === 'youtube') {
    try {
      const page = `https://www.youtube.com/watch?v=${clip.ref}`;
      const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`, { credentials: 'omit', signal: AbortSignal.timeout(6000) });
      if (res.status === 401 || res.status === 403) return { why: 'Its owner does not let that video play outside YouTube. Share your screen instead' };
      if (res.status === 400 || res.status === 404) return { why: 'YouTube has no such video' };
      if (res.ok) return { clip: { ...clip, title: tidyTitle(((await res.json()) as { title?: unknown }).title) } };
    } catch { /* YouTube did not say: the player will. */ }
    return { clip };
  }
  const video = document.createElement('video');
  video.preload = 'metadata'; video.muted = true;
  const seen = await new Promise<boolean>((done) => {
    const limit = window.setTimeout(() => done(false), 12000);
    video.onloadedmetadata = () => { clearTimeout(limit); done(video.videoWidth > 0); };
    video.onerror = () => { clearTimeout(limit); done(false); };
    video.src = clip.ref;
  });
  video.removeAttribute('src'); video.load();
  return seen ? { clip } : { why: 'That link is not a video this browser can play. Share your screen instead' };
}
