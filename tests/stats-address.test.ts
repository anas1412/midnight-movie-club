import { expect, it } from 'vitest';
import vercel from '../vercel.json';

const STATS = 'stats.midnightmovie.club', NUMBERS = 'https://midnight-movie-club-visits.anas-bassoumi.workers.dev/';
const sentTo = (host: string, path: string): string | undefined =>
  vercel.redirects.find((r) => new RegExp(`^${r.source}$`).test(path) && r.has.every((h) => h.type === 'host' && h.value === host))?.destination;

it('the stats address leads to the numbers from every path, and never shows the game', () => {
  for (const path of ['/', '/index.html', '/privacy', '/api/turn']) expect(sentTo(STATS, path), path).toBe(NUMBERS);
});

it('nobody who comes to play is sent to the numbers', () => {
  for (const host of ['www.midnightmovie.club', 'midnightmovie.club', 'midnight-movie-club.vercel.app']) expect(sentTo(host, '/'), host).toBeUndefined();
});

it('browsers do not remember where the stats address leads, so it can be moved', () => {
  expect(vercel.redirects.map((r) => r.permanent)).toEqual([false]);
});
