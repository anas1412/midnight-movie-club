export const MOST_WORDS = 4000;
export const MOST_PICTURES = 3;
export const MOST_BYTES = 900_000;
const TRIES: [side: number, quality: number][] = [[1920, 0.85], [1600, 0.75], [1280, 0.7], [960, 0.6]];

export interface Feedback { text: string; reply: string; name: string; pictures: readonly Blob[] }

const looksLikeAddress = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

export function whyNot(text: string, reply: string): string {
  if (!text.trim()) return 'Write something first';
  if (reply.trim() && !looksLikeAddress(reply.trim())) return 'That email address does not look right';
  return '';
}

export function fitted(width: number, height: number, side: number): { width: number; height: number } {
  const k = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

export async function shrink(file: Blob): Promise<Blob | null> {
  let picture: ImageBitmap;
  try { picture = await createImageBitmap(file); } catch { return null; }
  try {
    for (const [side, quality] of TRIES) {
      const { width, height } = fitted(picture.width, picture.height, side);
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const pen = canvas.getContext('2d');
      if (!pen) return null;
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, width, height);
      pen.drawImage(picture, 0, 0, width, height);
      const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
      if (small && small.size <= MOST_BYTES) return small;
    }
    return null;
  } finally { picture.close(); }
}

async function base64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

const SAYS: Record<number, string> = {
  429: 'That is a lot of feedback for one hour. Try again later',
  503: 'Feedback is not switched on here yet',
};

export async function takesFeedback(): Promise<boolean> {
  try { return (await fetch('/api/feedback')).status === 204; } catch { return false; }
}

export async function sendFeedback(f: Feedback): Promise<string> {
  try {
    const body = JSON.stringify({ text: f.text.trim(), reply: f.reply.trim(), name: f.name, screen: `${innerWidth}x${innerHeight}`, pictures: await Promise.all(f.pictures.map(base64)) });
    const answer = await fetch('/api/feedback', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000) });
    return answer.ok ? '' : SAYS[answer.status] ?? 'It could not be sent. Try again in a moment';
  } catch {
    return 'It could not be sent. Check your connection and try again';
  }
}
