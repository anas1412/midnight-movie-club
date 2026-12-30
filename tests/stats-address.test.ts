import { expect, it } from 'vitest';
import vercel from '../vercel.json';

const STATS = 'stats.midnightmovie.club', NUMBERS = 'https://midnight-movie-club-visits.anas-bassoumi.workers.dev';
const shownAt = (host: string, path: string): string | undefined => {
  for (const { src, has, dest } of vercel.routes) {
    const found = new RegExp(`^${src}$`).exec(path);
    if (found && has.every((h) => h.type === 'host' && h.value === host)) return dest.replace('$1', found[1]);
  }
  return undefined;
};

it('the stats address shows the numbers under its own name, and never the game', () => {
  for (const path of ['/', '/report', '/index.html', '/privacy', '/api/turn']) expect(shownAt(STATS, path), path).toBe(NUMBERS + path);
  expect(vercel).not.toHaveProperty('redirects');
});

it('nobody who comes to play is shown the numbers', () => {
  for (const host of ['www.midnightmovie.club', 'midnightmovie.club', 'midnight-movie-club.vercel.app']) for (const path of ['/', '/report']) expect(shownAt(host, path), host + path).toBeUndefined();
});
