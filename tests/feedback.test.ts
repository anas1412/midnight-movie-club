import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error
import door from '../api/feedback.mjs';
import { fitted, MOST_BYTES, sendFeedback, shrink, takesFeedback, whyNot } from '../src/net/feedback';

const HOME = { origin: 'https://club.test', host: 'club.test', 'user-agent': 'Firefox 140' };
const JPEG = '/9j/4AAQSkZJRg==';
interface Mail { from: string; to: string; subject: string; text: string; reply_to?: string; attachments?: { filename: string; content: string }[] }
let mails: Mail[], keys: string[], answer: () => Promise<Response>, caller = 0;

async function post(body: unknown, headers: Record<string, string> = {}, method = 'POST'): Promise<{ code: number; cache: string }> {
  const out = { code: 0, cache: '' };
  const res = { setHeader: (_: string, v: string) => { out.cache = v; }, status: (n: number) => { out.code = n; return res; }, json: () => {}, end: () => {} };
  await door({ method, headers: { ...HOME, 'x-forwarded-for': `10.0.0.${caller}`, ...headers }, body }, res);
  return out;
}
beforeEach(() => {
  mails = []; keys = []; caller++;
  answer = async () => Response.json({ id: 'one' });
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 29) + caller * 7_200_000 });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    expect(url).toBe('https://api.resend.com/emails');
    mails.push(JSON.parse(init.body as string)); keys.push((init.headers as Record<string, string>).Authorization);
    return answer();
  });
  vi.stubEnv('RESEND_API_KEY', ' key '); vi.stubEnv('FEEDBACK_TO', 'owner@club.test'); vi.stubEnv('FEEDBACK_FROM', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('feedback at the door', () => {
  it('goes to the owner with the words, the pictures, who wrote it and where to answer', async () => {
    expect(await post({ text: ' The bar\nis closed ', reply: 'edna@mail.test', name: 'Edna', screen: '1280x720', pictures: [JPEG, JPEG] })).toEqual({ code: 204, cache: 'no-store' });
    expect(keys).toEqual(['Bearer key']);
    expect(mails[0]).toEqual({
      from: 'Midnight Movie Club <onboarding@resend.dev>', to: 'owner@club.test', reply_to: 'edna@mail.test',
      subject: 'Feedback from Edna: The bar is closed',
      text: 'The bar\nis closed\n\n--\nFrom: Edna\nAnswer to: edna@mail.test\nBrowser: Firefox 140\nWindow: 1280x720',
      attachments: [{ filename: 'picture-1.jpg', content: JPEG }, { filename: 'picture-2.jpg', content: JPEG }],
    });
  });
  it('needs neither a name, an address nor a picture, and can come from an address of the club', async () => {
    vi.stubEnv('FEEDBACK_FROM', 'post@club.test');
    expect((await post('{"text":"Lovely","screen":"big"}', { 'user-agent': '' })).code).toBe(204);
    expect(mails[0]).toEqual({ from: 'post@club.test', to: 'owner@club.test', subject: 'Feedback from a guest: Lovely', text: 'Lovely\n\n--\nFrom: a guest\nAnswer to: no address left\nBrowser: unknown' });
  });
  it('opens to pages of this site alone', async () => {
    for (const origin of ['', 'nonsense', 'https://evil.test', 'https://club.test.evil.test']) expect((await post({ text: 'Hi' }, { origin })).code).toBe(403);
    expect((await post({ text: 'Hi' }, {}, 'PUT')).code).toBe(405);
    expect(mails).toEqual([]);
  });
  it('turns away what is empty, too long, or not what it claims to be', async () => {
    for (const body of [null, 'nonsense', {}, { text: '  ' }, { text: 7 }, { text: 'a'.repeat(4001) }, { text: 'Hi', reply: 'edna' }, { text: 'Hi', reply: 'a@b.test, c@d.test' }, { text: 'Hi', reply: 'a@b.test\nBcc: c@d.test' }, { text: 'Hi', reply: 7 }, { text: 'Hi', reply: `${'a'.repeat(250)}@b.test` },
      { text: 'Hi', pictures: 'x' }, { text: 'Hi', pictures: ['iVBORw0KGgo='] }, { text: 'Hi', pictures: ['/9j/<b>'] }, { text: 'Hi', pictures: [7] }, { text: 'Hi', pictures: [JPEG, JPEG, JPEG, JPEG] }, { text: 'Hi', pictures: [`/9j/${'A'.repeat(1_300_000)}`] }]) expect((await post(body)).code).toBe(400);
    expect(mails).toEqual([]);
    expect((await post({ text: 'a'.repeat(4000) })).code).toBe(204);
  });
  it('keeps a name from breaking out of its line', async () => {
    await post({ text: 'Hi', name: 'Edna\r\nBcc: all@mail.test' + 'x'.repeat(60) });
    expect(mails[0].subject).toBe(`Feedback from Edna Bcc: all@mail.test${'x'.repeat(17)}: Hi`);
  });
  it('takes five an hour from one place, and still hears the others', async () => {
    for (let i = 0; i < 5; i++) expect((await post({ text: 'Hi' })).code).toBe(204);
    expect((await post({ text: 'Hi' })).code).toBe(429);
    expect((await post({ text: 'Hi' }, { 'x-forwarded-for': '9.9.9.9' })).code).toBe(204);
    vi.setSystemTime(Date.now() + 3_600_000);
    expect((await post({ text: 'Hi' })).code).toBe(204);
    expect(mails).toHaveLength(7);
  });
  it('takes sixty an hour from everybody together', async () => {
    for (let i = 0; i < 60; i++) expect((await post({ text: 'Hi' }, { 'x-forwarded-for': `8.8.8.${i}` })).code).toBe(204);
    expect((await post({ text: 'Hi' }, { 'x-forwarded-for': '7.7.7.7' })).code).toBe(429);
  });
  it('says so when the mail does not go, writes it in the log, and does not count it', async () => {
    answer = async () => new Response('bad key', { status: 401 });
    for (let i = 0; i < 6; i++) expect((await post({ text: 'Hi' })).code).toBe(502);
    expect(console.error).toHaveBeenLastCalledWith('feedback refused: 401 bad key');
    answer = async () => { throw new Error('down'); };
    expect((await post({ text: 'Hi' })).code).toBe(502);
    expect(console.error).toHaveBeenLastCalledWith('feedback: mail unreachable');
    answer = async () => Response.json({});
    for (let i = 0; i < 4; i++) expect((await post({ text: 'Hi' })).code).toBe(204);
    answer = async () => new Response('busy', { status: 500 });
    expect((await post({ text: 'Hi' })).code).toBe(502);
    answer = async () => Response.json({});
    expect((await post({ text: 'Hi' })).code).toBe(204); expect((await post({ text: 'Hi' })).code).toBe(429);
  });
  it('is shut until there is a key and somebody to write to', async () => {
    for (const name of ['RESEND_API_KEY', 'FEEDBACK_TO']) { vi.stubEnv(name, ''); expect((await post({ text: 'Hi' })).code).toBe(503); expect((await post(null, { origin: '' }, 'GET')).code).toBe(503); vi.stubEnv(name, 'x'); }
    expect((await post(null, { origin: '' }, 'GET')).code).toBe(204);
    expect(mails).toEqual([]);
  });
});

describe('feedback in the page', () => {
  it('is offered only where the door says it is open', async () => {
    let said: () => Promise<Response> = async () => new Response(null, { status: 204 });
    const asked = vi.fn(() => said()); vi.stubGlobal('fetch', asked);
    expect(await takesFeedback()).toBe(true); expect(asked).toHaveBeenCalledWith('/api/feedback');
    said = async () => new Response(null, { status: 503 }); expect(await takesFeedback()).toBe(false);
    said = async () => new Response('<!doctype html>'); expect(await takesFeedback()).toBe(false);
    said = async () => { throw new Error('offline'); }; expect(await takesFeedback()).toBe(false);
  });
  it('asks for words, and for a whole address or none', () => {
    expect(whyNot(' ', '')).toBe('Write something first');
    expect(whyNot('Hi', 'edna')).toMatch(/address/); expect(whyNot('Hi', 'a b@c.test')).toMatch(/address/);
    expect(whyNot('Hi', ' ')).toBe(''); expect(whyNot('Hi', ' edna@mail.test ')).toBe('');
  });
  it('makes large pictures fit and leaves small ones their size', () => {
    expect(fitted(3840, 2160, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(fitted(1000, 4000, 1600)).toEqual({ width: 400, height: 1600 });
    expect(fitted(300, 200, 1920)).toEqual({ width: 300, height: 200 });
    expect(fitted(9000, 1, 960)).toEqual({ width: 960, height: 1 });
  });

  const pen = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
  const paper = (sizes: number[]): { sides: number[]; close: ReturnType<typeof vi.fn> } => {
    const seen = { sides: [] as number[], close: vi.fn() };
    vi.stubGlobal('createImageBitmap', async () => ({ width: 4000, height: 2000, close: seen.close }));
    vi.stubGlobal('document', { createElement: () => { const c = { width: 0, height: 0, getContext: () => pen, toBlob: (done: (b: unknown) => void, type: string) => { seen.sides.push(c.width, c.height); done({ size: sizes.shift(), type }); } }; return c; } });
    return seen;
  };
  it('draws a picture smaller until it is light enough to send, on white where it was clear', async () => {
    pen.fillRect.mockClear(); pen.drawImage.mockClear();
    const seen = paper([MOST_BYTES + 1, MOST_BYTES]);
    expect(await shrink(new Blob())).toEqual({ size: MOST_BYTES, type: 'image/jpeg' });
    expect(seen.sides).toEqual([1920, 960, 1600, 800]); expect(seen.close).toHaveBeenCalledOnce();
    expect(pen.fillStyle).toBe('#fff'); expect(pen.fillRect).toHaveBeenLastCalledWith(0, 0, 1600, 800);
    expect(pen.drawImage).toHaveBeenLastCalledWith(expect.anything(), 0, 0, 1600, 800);
  });
  it('gives up on what is no picture, or never gets light enough', async () => {
    const seen = paper([1e9, 1e9, 1e9, 1e9]);
    expect(await shrink(new Blob())).toBeNull(); expect(seen.sides).toHaveLength(8);
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('no'); });
    expect(await shrink(new Blob())).toBeNull();
  });
  it('lets three of the heaviest pictures through the 4.5 MB that Vercel takes', () => {
    expect(3 * Math.ceil(MOST_BYTES / 3) * 4 + 20_000).toBeLessThan(4_500_000);
    expect(Math.ceil(MOST_BYTES / 3) * 4).toBeLessThanOrEqual(1_300_000);
  });

  it('is taken by the door as the page sends it, and a refusal is put into words', async () => {
    const bytes = new Uint8Array(100_000).fill(7); bytes.set([0xff, 0xd8, 0xff, 0xe0]);
    let code = 0, sent = '', type = '';
    vi.stubGlobal('innerWidth', 1280); vi.stubGlobal('innerHeight', 720);
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => { sent = init.body as string; type = (init.headers as Record<string, string>)['Content-Type']; return new Response(null, { status: code }); });
    const send = (): Promise<string> => sendFeedback({ text: ' Hi ', reply: ' edna@mail.test ', name: 'Edna', pictures: [new Blob([bytes])] });
    code = 204; expect(await send()).toBe(''); expect(type).toBe('application/json');
    code = 429; expect(await send()).toMatch(/one hour/);
    code = 503; expect(await send()).toMatch(/not switched on/);
    code = 502; expect(await send()).toMatch(/could not be sent/);
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    expect(await send()).toMatch(/connection/);
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => { mails.push(JSON.parse(init.body as string)); return answer(); });
    expect((await post(JSON.parse(sent))).code).toBe(204);
    expect(mails[0]).toMatchObject({ reply_to: 'edna@mail.test' }); expect(mails[0].text).toMatch(/^Hi\n[\s\S]*Window: 1280x720$/);
    expect(Uint8Array.from(atob(mails[0].attachments![0].content), (c) => c.charCodeAt(0))).toEqual(bytes);
  });
});
