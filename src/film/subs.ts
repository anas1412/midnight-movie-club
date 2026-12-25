/** What the file chooser offers as subtitles. */
export const SUBTITLE_FILES = '.srt,.vtt,.ass,.ssa';
/** Something to read on the picture: from second `a` to second `b`. `<i>` and `</i>` are the only marks in `t`; `top` when it belongs at the top. */
export interface Cue { a: number; b: number; t: string; top?: boolean }

const seconds = (text: string): number => {
  const m = /(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/.exec(text);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000 : NaN;
};

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': '\u00a0', '&lrm;': '\u200e', '&rlm;': '\u200f' };
/** The words of an SRT or WebVTT cue: every tag but italics goes. */
export function plainText(raw: string): { t: string; top: boolean } {
  const top = /\{\\an[789]\}/.test(raw);
  const t = raw.replace(/\{\\[^}]*\}/g, '').replace(/<(?!\/?i>)[^>]*>/gi, '').replace(/<(\/?)I>/g, '<$1i>').replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, (e) => ENTITIES[e]);
  return { t: t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n'), top };
}

/** The words of an ASS line. Its fonts, colours and movements are not kept: what is placed by hand on the picture, a sign mostly, goes to the top. */
export function assText(raw: string): { t: string; top: boolean } {
  // What stands between \p1 and \p0 is a drawing.
  let drawing = false, top = false, t = '';
  for (const part of raw.split(/(\{[^}]*\})/)) {
    if (!part.startsWith('{')) { if (!drawing) t += part; continue; }
    const p = /\\p(\d+)/.exec(part), i = /\\i([01])(?!\d)/.exec(part);
    if (p) drawing = p[1] !== '0';
    if (/\\an[789]|\\a(?:5|6|7)(?!\d)|\\pos|\\move/.test(part)) top = true;
    if (i) t += i[1] === '1' ? '<i>' : '</i>';
  }
  return { t: t.replace(/\\N|\\n/g, '\n').replace(/\\h/g, '\u00a0').split('\n').map((l) => l.trim()).filter((l) => l.replace(/<\/?i>/g, '')).join('\n'), top };
}

/** In order of time, without empty ones, and with what is written several times over itself, for its shadow, once. */
export function tidy(cues: Cue[]): Cue[] {
  const seen = new Set<string>();
  return cues.filter((c) => {
    if (!(c.b > c.a) || !c.t.replace(/<\/?i>/g, '').trim()) return false;
    const key = `${c.a.toFixed(2)} ${c.b.toFixed(2)} ${c.t}`;
    return !seen.has(key) && !!seen.add(key);
  }).sort((x, y) => x.a - y.a);
}

const cue = (a: number, b: number, { t, top }: { t: string; top: boolean }): Cue => (top ? { a, b, t, top } : { a, b, t });

/** Reads an .srt, .vtt, .ass or .ssa file, told apart by what is in it. */
export function parseSubtitles(text: string): Cue[] {
  const cues: Cue[] = [];
  if (/^\s*Dialogue:/m.test(text)) {
    let order = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'], events = false;
    for (const line of text.split(/\r?\n/)) {
      if (/^\s*\[/.test(line)) events = /^\s*\[events\]/i.test(line);
      else if (events && /^\s*Format:/i.test(line)) order = line.slice(line.indexOf(':') + 1).split(',').map((f) => f.trim().toLowerCase());
      else if (/^\s*Dialogue:/i.test(line)) {
        const parts = line.slice(line.indexOf(':') + 1).split(','), n = order.length - 1;
        const field = (f: string): string => (order.indexOf(f) === n ? parts.slice(n).join(',') : parts[order.indexOf(f)] ?? '');
        cues.push(cue(seconds(field('start')), seconds(field('end')), assText(field('text'))));
      }
    }
    return tidy(cues);
  }
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const at = lines[i].indexOf('-->');
    if (at < 0) continue;
    const a = seconds(lines[i].slice(0, at)), b = seconds(lines[i].slice(at + 3)), words: string[] = [];
    // Up to an empty line, or to the next cue where somebody left the empty line out.
    while (i + 1 < lines.length && lines[i + 1].trim() && !lines[i + 1].includes('-->')) words.push(lines[++i]);
    if (lines[i + 1]?.includes('-->') && /^\d+$/.test(words.at(-1)?.trim() ?? '')) words.pop();
    const line = lines[i - words.length]?.slice(at) ?? '', text = plainText(words.join('\n'));
    if (/\bline:(?:[0-9]|1\d)%?(?:\s|$)/.test(line)) text.top = true;
    cues.push(cue(a, b, text));
  }
  return tidy(cues);
}

/**
 * A subtitle file's text. Few say which alphabet they are in: those that are not Unicode are Arabic when
 * most of their letters lie past the plain ones, and Western otherwise, where only the accented ones do.
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* An older alphabet. */ }
  let past = 0, plain = 0;
  for (const b of bytes) if (b >= 0xc0) past++; else if ((b | 32) >= 97 && (b | 32) <= 122) plain++;
  return new TextDecoder(past > plain ? 'windows-1256' : 'windows-1252').decode(bytes);
}

/** Matroska's own three-letter names that differ from everyone else's. */
const OLD: Record<string, string> = { alb: 'sq', arm: 'hy', baq: 'eu', bur: 'my', chi: 'zh', cze: 'cs', dut: 'nl', fre: 'fr', geo: 'ka', ger: 'de', gre: 'el', ice: 'is', mac: 'mk', mao: 'mi', may: 'ms', per: 'fa', rum: 'ro', slo: 'sk', tib: 'bo', wel: 'cy' };
/** A language as the subtitle menu knows it, as in `fr`, or '' when `code` is none. */
export function languageCode(code: string): string {
  const c = code.trim().toLowerCase().replace('_', '-');
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/.test(c) || ['und', 'mis', 'mul', 'zxx'].includes(c)) return '';
  try {
    const known = Intl.getCanonicalLocales(OLD[c] ?? c)[0];
    return new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }).of(known) ? known : '';
  } catch { return ''; }
}
export const languageName = (code: string): string => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code; } catch { return code; } };

const WORDS: Record<string, string> = { english: 'en', french: 'fr', francais: 'fr', vf: 'fr', arabic: 'ar', spanish: 'es', german: 'de', italian: 'it', portuguese: 'pt', dutch: 'nl', turkish: 'tr', russian: 'ru', japanese: 'ja', korean: 'ko', chinese: 'zh' };
/** The language a subtitle file's name gives away, as in `Film.fr.srt` or `Film_French.srt`, or ''. */
export function languageOfFile(name: string): string {
  const parts = name.replace(/\.\w+$/, '').split(/[\s._()[\]-]+/).filter(Boolean).slice(1).reverse();
  for (const p of parts.slice(0, 3)) {
    const word = WORDS[p.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')];
    if (word) return word;
    // Two or three letters may just as well be part of the title, unless they come last.
    if (p === parts[0] && /^[a-z]{2,3}$/i.test(p)) return languageCode(p);
  }
  return '';
}

/** Gives every set of subtitles a code and a name of its own: a film may have English twice. */
export function nameTracks<T extends { code: string; name: string }>(tracks: T[]): T[] {
  const codes = new Set<string>(), names = new Set<string>();
  return tracks.map((t) => {
    const base = t.code || 'xx';
    let code = base;
    for (let n = 2; codes.has(code); n++) code = `${base}-${n}`;
    codes.add(code);
    return { ...t, code, name: nameTrack(t, names) };
  });
}
/** What the menu calls a set of subtitles, unlike any of `names`, which it joins. */
export function nameTrack(t: { code: string; name: string }, names: Set<string>): string {
  const language = t.code ? languageName(t.code) : '', own = t.name.trim().slice(0, 40);
  const plain = !language ? own || 'Subtitles' : own && !own.toLowerCase().includes(language.toLowerCase()) ? `${language} (${own})` : own || language;
  let name = plain;
  for (let n = 2; names.has(name); n++) name = `${plain} ${n}`;
  names.add(name);
  return name;
}

/** What a subtitle file says, or nothing when it is none. */
export const readSubtitles = async (f: File): Promise<Cue[]> => (f.size < 2e7 ? parseSubtitles(decodeText(new Uint8Array(await f.arrayBuffer()))) : []);
