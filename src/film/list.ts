/** The first `count` pieces of an HLS list, how many seconds they last, and the last of them alone. `whole`: no more will come. */
export function listUpTo(list: string, count: number, whole: boolean): { text: string; seconds: number; last: number } {
  const head: string[] = [], out: string[] = [];
  let seconds = 0, last = 0, n = 0, lasts = '';
  for (const line of list.split(/\r?\n/)) {
    if (line.startsWith('#EXTINF:')) lasts = line;
    else if (lasts && line && !line.startsWith('#')) {
      if (n++ < count) { last = parseFloat(lasts.slice(8)); seconds += last; out.push(lasts, line); }
      lasts = '';
    } else if (line.startsWith('#') && !n && line !== '#EXT-X-ENDLIST') head.push(line);
  }
  return { text: [...head, '#EXT-X-PLAYLIST-TYPE:EVENT', ...out, ...(whole ? ['#EXT-X-ENDLIST'] : []), ''].join('\n'), seconds, last };
}
