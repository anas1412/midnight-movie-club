const HOUR = 60 * 60 * 1000;
const EACH = 5, ALL = 60;
const WORDS = 4000, PICTURES = 3, PICTURE = 1_300_000;
const FROM = 'Midnight Movie Club <onboarding@resend.dev>';

const isAddress = (v) => typeof v === 'string' && v.length <= 254 && /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]{2,}$/.test(v);
const isPicture = (v) => typeof v === 'string' && v.length <= PICTURE && v.startsWith('/9j/') && /^[A-Za-z0-9+/]+={0,2}$/.test(v);
const isSize = (v) => typeof v === 'string' && /^\d{1,5}x\d{1,5}$/.test(v);
const oneLine = (v, most) => (typeof v === 'string' ? v.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, most) : '');

let sent = [];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.RESEND_API_KEY?.trim(), to = process.env.FEEDBACK_TO?.trim();
  if (req.method === 'GET') { res.status(key && to ? 204 : 503).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'GET or POST' }); return; }
  let from = '';
  try { from = new URL(req.headers.origin ?? '').host; } catch {}
  if (!from || from !== req.headers.host) { res.status(403).json({ error: 'not from this site' }); return; }

  if (!key || !to) { res.status(503).json({ error: 'feedback not configured' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const text = typeof body?.text === 'string' ? body.text.trim() : '', reply = body?.reply || '', pictures = body?.pictures ?? [];
  if (!text || text.length > WORDS) { res.status(400).json({ error: 'nothing to read' }); return; }
  if (reply && !isAddress(reply)) { res.status(400).json({ error: 'not an address' }); return; }
  if (!Array.isArray(pictures) || pictures.length > PICTURES || !pictures.every(isPicture)) { res.status(400).json({ error: 'not a picture' }); return; }

  const who = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim(), now = Date.now();
  sent = sent.filter((s) => now - s.at < HOUR);
  if (sent.length >= ALL || sent.filter((s) => s.who === who).length >= EACH) { res.status(429).json({ error: 'too many' }); return; }
  const letter = { who, at: now };
  sent.push(letter);

  const name = oneLine(body.name, 40) || 'a guest';
  const about = [
    `From: ${name}`,
    `Answer to: ${reply || 'no address left'}`,
    `Browser: ${oneLine(req.headers['user-agent'], 300) || 'unknown'}`,
    ...(isSize(body.screen) ? [`Window: ${body.screen}`] : []),
  ];
  try {
    const answer = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.FEEDBACK_FROM?.trim() || FROM,
        to,
        subject: `Feedback from ${name}: ${oneLine(text, 60)}`,
        text: `${text}\n\n--\n${about.join('\n')}`,
        ...(reply && { reply_to: reply }),
        ...(pictures.length && { attachments: pictures.map((content, i) => ({ filename: `picture-${i + 1}.jpg`, content })) }),
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (answer.ok) { res.status(204).end(); return; }
    console.error(`feedback refused: ${answer.status} ${(await answer.text()).slice(0, 200)}`);
  } catch {
    console.error('feedback: mail unreachable');
  }
  sent = sent.filter((s) => s !== letter);
  res.status(502).json({ error: 'mail refused' });
}
