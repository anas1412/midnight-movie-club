import { describe, expect, it } from 'vitest';
import { listUpTo } from '../src/film/list';
import { mkvCues, mkvTracks } from '../src/film/mkv';
import { languageIn, readFiles, readLate } from '../src/film/late';
import { planFor, type Given } from '../src/film/plan';
import { assText, decodeText, languageCode, languageOfFile, nameTracks, parseSubtitles } from '../src/film/subs';

describe('subtitle files', () => {
  it('reads SRT', () => {
    expect(parseSubtitles('\uFEFF1\r\n00:00:01,000 --> 00:00:04,500\r\n<font color="#fff">Hello</font>\r\n<i>you</i>\r\n\r\n2\r\n01:00:05,000 --> 01:00:06,000\r\n{\\an8}Up here\r\n'))
      .toEqual([{ a: 1, b: 4.5, t: 'Hello\n<i>you</i>' }, { a: 3605, b: 3606, t: 'Up here', top: true }]);
  });
  it('reads SRT whose empty lines were left out', () => {
    expect(parseSubtitles('1\n00:00:01,000 --> 00:00:02,000\nOne\n2\n00:00:03,000 --> 00:00:04,000\nTwo').map((c) => c.t)).toEqual(['One', 'Two']);
  });
  it('reads WebVTT', () => {
    expect(parseSubtitles('WEBVTT\n\nNOTE hi\n\n00:01.000 --> 00:02.000 line:5%\n<v Ann>Fish &amp; chips</v>\n\nid\n00:03.000 --> 00:04.000 align:start\nTwo')).toEqual([{ a: 1, b: 2, t: 'Fish & chips', top: true }, { a: 3, b: 4, t: 'Two' }]);
  });
  it('reads ASS, without its drawings and doubles', () => {
    const file = '[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.50,0:00:03.00,D,,0,0,0,,{\\i1}Well,{\\i0} yes\\Nno\nDialogue: 1,0:00:01.50,0:00:03.00,D,,0,0,0,,{\\i1}Well,{\\i0} yes\\Nno\nDialogue: 0,0:00:05.00,0:00:06.00,D,,0,0,0,,{\\p1}m 0 0 l 1 1{\\p0}\n';
    expect(parseSubtitles(file)).toEqual([{ a: 1.5, b: 3, t: '<i>Well,</i> yes\nno' }]);
    expect(assText('{\\pos(10,20)}SHOP')).toEqual({ t: 'SHOP', top: true });
  });
  it('keeps letters whole in older alphabets', () => {
    expect(decodeText(new Uint8Array([0x64, 0xe9, 0x6a, 0xe0]))).toBe('déjà');
    expect(decodeText(new Uint8Array([0xe3, 0xd1, 0xcd, 0xc8, 0xc7]))).toBe('مرحبا');
    expect(decodeText(new TextEncoder().encode('déjà'))).toBe('déjà');
  });
  it('knows its language', () => {
    expect([languageCode('fre'), languageCode('eng'), languageCode('pt-br'), languageCode('und'), languageCode('')]).toEqual(['fr', 'en', 'pt-BR', '', '']);
    expect([languageOfFile('Film.fr.srt'), languageOfFile('Film_French.srt'), languageOfFile('Film.2024.1080p.srt'), languageOfFile('it.srt'), languageOfFile('Film.ar.srt')]).toEqual(['fr', 'fr', '', '', 'ar']);
    expect(nameTracks([{ code: 'en', name: '' }, { code: 'en', name: 'SDH' }, { code: '', name: '' }, { code: 'en', name: '' }])).toEqual([{ code: 'en', name: 'English' }, { code: 'en-2', name: 'English (SDH)' }, { code: 'xx', name: 'Subtitles' }, { code: 'en-3', name: 'English 2' }]);
  });
});

/** A Matroska file by hand: every size in two bytes. */
const el = (id: number, ...body: (number[] | string)[]): number[] => {
  const b = body.flatMap((x) => (typeof x === 'string' ? [...new TextEncoder().encode(x)] : x)), name: number[] = [];
  for (let n = id; n > 0; n = Math.floor(n / 256)) name.unshift(n % 256);
  return [...name, 0x40 | (b.length >> 8), b.length & 255, ...b];
};
const open = (id: number[], ...body: number[][]): number[] => [...id, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, ...body.flat()];
const entry = (n: number, type: number, codec: string, ...more: number[][]): number[] => el(0xae, el(0xd7, [n]), el(0x83, [type]), el(0x86, codec), ...more);
const line = (n: number, off: number, lasts: number, words: string): number[] => el(0xa0, el(0xa1, [0x80 | n, off >> 8, off & 255, 0], words), el(0x9b, [lasts >> 8, lasts & 255]));

describe('subtitles inside a Matroska file', () => {
  const file = new Blob([new Uint8Array([...el(0x1a45dfa3, 'x'), ...open([0x18, 0x53, 0x80, 0x67], el(0x1549a966, el(0x2ad7b1, [0x0f, 0x42, 0x40])),
    el(0x1654ae6b, entry(1, 1, 'V_MPEG4/ISO/AVC'), entry(2, 17, 'S_TEXT/UTF8', el(0x22b59c, 'fre')), entry(3, 17, 'S_TEXT/ASS', el(0x536e, 'Signs')), entry(4, 17, 'S_HDMV/PGS')),
    open([0x1f, 0x43, 0xb6, 0x75], el(0xe7, [0x03, 0xe8]), el(0xa3, [0x81, 0, 0, 0], 'picture'), line(2, 500, 2000, 'Voilà'), line(4, 0, 9, 'dots')),
    open([0x1f, 0x43, 0xb6, 0x75], el(0xe7, [0x27, 0x10]), line(3, 0, 1000, '0,0,D,,0,0,0,,{\\i1}Yes{\\i0}, no'), line(1, 0, 9, 'picture')))])]);
  it('finds those kept as text, and their lines', async () => {
    const tracks = await mkvTracks(file);
    expect(tracks.map((t) => [t.n, t.kind, t.language, t.name])).toEqual([[2, 'text', 'fre', ''], [3, 'ass', 'eng', 'Signs']]);
    const cues = await mkvCues(file, tracks);
    expect(cues.get(2)).toEqual([{ a: 1.5, b: 3.5, t: 'Voilà' }]);
    expect(cues.get(3)).toEqual([{ a: 10, b: 11, t: '<i>Yes</i>, no' }]);
  });
  it('finds none in anything else', async () => { expect(await mkvTracks(new Blob(['no film at all']))).toEqual([]); });
});

describe('the list of a film\'s pieces', () => {
  const list = '#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-TARGETDURATION:8\n#EXT-X-MAP:URI="init.m4s"\n\n#EXTINF:8,\nseg-1.m4s\n#EXTINF:7.5,\nseg-2.m4s\n#EXTINF:3,\nseg-3.m4s\n#EXT-X-ENDLIST\n';
  it('names only those that have been sent', () => {
    const l = listUpTo(list, 2, false);
    expect([l.seconds, l.last]).toEqual([15.5, 7.5]);
    expect(l.text).toContain('seg-2.m4s'); expect(l.text).not.toContain('seg-3'); expect(l.text).not.toContain('ENDLIST'); expect(l.text).toContain('#EXT-X-MAP:URI="init.m4s"');
  });
  it('ends once all have', () => { expect(listUpTo(list, 3, true).text.trim().endsWith('seg-3.m4s\n#EXT-X-ENDLIST')).toBe(true); });
});

describe('how a film is sent', () => {
  const film: Given = { bytes: 2e9, long: 7200, width: 1920, height: 1080, plays: true, up: 20e6, free: 4.5e9 };
  it('as it is, when it plays everywhere and the line keeps up', () => { expect(planFor(film)).toMatchObject({ copy: true }); });
  it('made again when it does not play everywhere', () => { const p = planFor({ ...film, plays: false }); expect(p).toMatchObject({ copy: false, height: 1080 }); expect(p!.size).toBeLessThanOrEqual(4.5e9); });
  it('smaller on a slow line, and not at all on a hopeless one', () => {
    expect(planFor({ ...film, bytes: 9e9, up: 4e6 })).toMatchObject({ copy: false, height: 720 });
    expect(planFor({ ...film, up: 1e6 })).toBeNull();
  });
  it('4K comes down to full HD', () => { expect(planFor({ ...film, bytes: 20e9, width: 3840, height: 2160, plays: false, long: 3600 })).toMatchObject({ copy: false, height: 1080, rate: 6e6 }); });
  it('a wide film keeps its lines', () => { expect(planFor({ ...film, plays: false, long: 3600, height: 800 })).toMatchObject({ height: 800, rate: 6e6 }); });
});

describe('subtitles added later', () => {
  const file = (name: string, text = '1\n00:00:01,000 --> 00:00:02,000\nHello'): File => new File([text], name);
  it('get a name unlike those there already, and a code nobody else has', async () => {
    const { tracks, why } = await readFiles([file('Film.en.srt'), file('Film.en.srt'), file('words.srt')], ['English']);
    expect(why).toBe('');
    expect(tracks.map((t) => t.name)).toEqual(['English 2', 'English 3', 'Subtitles']);
    expect(tracks.map((t) => languageIn(t.code))).toEqual(['en', 'en', '']);
    expect(new Set(tracks.map((t) => t.code)).size).toBe(3);
    expect(tracks[0].cues).toEqual([{ a: 1, b: 2, t: 'Hello' }]);
  });
  it('say so when there are none in the file', async () => { expect(await readFiles([file('a.srt', 'nothing')], [])).toEqual({ tracks: [], why: 'There are no subtitles in a.srt' }); });
  it('are looked at before they are believed', () => {
    expect(readLate(null)).toEqual({ tracks: [], pick: '' });
    expect(readLate({ tracks: [{ code: 'en~1', name: 'English', cues: [{ a: 1, b: 2, t: 'x' }, { a: 'no' }] }, { code: 5 }, null], pick: 'fr' })).toEqual({ tracks: [{ code: 'en~1', name: 'English', cues: [{ a: 1, b: 2, t: 'x' }] }], pick: '' });
  });
});
