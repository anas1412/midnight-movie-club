import { seeded } from '../core/math';

export type Noise = 'ice' | 'pour' | 'clink' | 'page' | 'card' | 'steam' | 'crunch' | 'pop' | 'chips' | 'rim' | 'fret' | 'diamond' | 'bell' | 'thud' | 'whoosh' | 'chalk' | 'latch' | 'creak' | 'piece' | 'reels' | 'coin' | 'coins' | 'lever';
export const NOISES: readonly Noise[] = ['ice', 'pour', 'clink', 'page', 'card', 'steam', 'crunch', 'pop', 'chips', 'rim', 'fret', 'diamond', 'bell', 'thud', 'whoosh', 'chalk', 'latch', 'creak', 'piece', 'reels', 'coin', 'coins', 'lever'];

const { sin, exp, PI, max, min, abs, sqrt } = Math;
export function endless(data: Float32Array<ArrayBuffer>, over: number): Float32Array<ArrayBuffer> {
  const n = data.length - over, out = data.slice(0, n);
  for (let i = 0; i < over; i++) out[i] = data[i] * sqrt(i / over) + data[n + i] * sqrt(1 - i / over);
  return out;
}
export function noise(kind: Noise, rate: number): Float32Array<ArrayBuffer> {
  const long = { ice: 1.5, pour: 1, clink: 1.1, page: 0.32, card: 0.09, steam: 1.6, crunch: 0.4, pop: 1.3, chips: 0.5, rim: 2.6, fret: 0.12, diamond: 0.5, bell: 1.8, thud: 0.3, whoosh: 0.3, chalk: 0.55, latch: 0.3, creak: 1.6, piece: 0.22, reels: 3.1, coin: 0.55, coins: 0.5, lever: 0.55 }[kind], n = Math.floor(long * rate), out = new Float32Array(n), r = seeded(kind.length * 977 + kind.charCodeAt(0));
  const ring = (from: number, f: number, loud: number, dies: number): void => {
    for (let i = Math.floor(from * rate); i < n; i++) { const t = i / rate - from, a = loud * exp(-dies * t); if (a < 0.0004) break; out[i] += a * sin(2 * PI * f * t); }
  };
  const rush = (low: number, high: number, how: (t: number) => number): void => {
    let a = 0, b = 0;
    const ka = 1 - exp((-2 * PI * high) / rate), kb = 1 - exp((-2 * PI * low) / rate);
    for (let i = 0; i < n; i++) { a += (r() * 2 - 1 - a) * ka; b += (a - b) * kb; out[i] += (a - b) * how(i / rate); }
  };
  if (kind === 'ice') {
    for (let s = 0; s < 14; s++) for (let k = 0; k < 5; k++) ring(0.03 + s * 0.104 + r() * 0.03, 2300 + r() * 3800, 0.1 + r() * 0.12, 90 + r() * 90);
    rush(1800, 7000, (t) => 0.35 * abs(sin(PI * t / 0.104)) ** 3 * max(0, 1 - t / 1.48));
  } else if (kind === 'pour') {
    rush(300, 1800, (t) => 0.5 * Math.min(1, t * 12) * max(0, 1 - t / 0.95));
    for (let k = 0; k < 26; k++) { const t = 0.04 + r() * 0.8; ring(t, 420 + t * 700 + r() * 260, 0.14, 55); }
  } else if (kind === 'clink') for (const [f, l, d] of [[2480, 0.5, 5], [2493, 0.3, 6], [5170, 0.28, 9], [8350, 0.14, 16], [3710, 0.12, 12]]) ring(0, f, l, d);
  else if (kind === 'page') rush(900, 5200, (t) => sin(PI * Math.min(1, t / 0.32)) ** 1.6 * (0.6 + 0.4 * sin(t * 90)));
  else if (kind === 'steam') { rush(1500, 6500, (t) => 0.5 * Math.min(1, t * 6) * max(0, 1 - t / 1.55) ** 0.8 * (0.85 + 0.15 * sin(t * 47))); rush(250, 900, (t) => 0.5 * Math.min(1, t * 3) * max(0, 1 - t / 1.5)); }
  else if (kind === 'crunch') { const at = [0.01, 0.05, 0.085, 0.15, 0.24, 0.29]; rush(500, 3800, (t) => at.reduce((s, a, i) => s + (t < a ? 0 : exp(-(t - a) * (90 + i * 12)) * (1 - i * 0.12)), 0)); }
  else if (kind === 'pop') for (let k = 0; k < 11; k++) { const t = 0.02 + (k / 11) * 1.1 + r() * 0.07, f = 300 + r() * 420; ring(t, f, 0.5 + r() * 0.4, 75); ring(t, f * 2.7, 0.2, 130); }
  else if (kind === 'chips') for (const [t, l] of [[0, 1], [0.05, 0.6], [0.085, 0.75], [0.15, 0.4], [0.19, 0.3]]) for (const f of [2150, 3420, 5230]) ring(t, f * (0.97 + r() * 0.06), l * (2400 / f), 95);
  else if (kind === 'bell') for (const [f, l, d] of [[2090, 0.5, 3], [2096, 0.35, 3.4], [4310, 0.22, 6], [6890, 0.12, 9], [5230, 0.1, 8]]) ring(0, f, l, d);
  else if (kind === 'thud') { ring(0, 118, 1, 38); ring(0, 231, 0.6, 55); ring(0, 640, 0.25, 110); rush(300, 2600, (t) => 0.9 * exp(-t * 130)); }
  else if (kind === 'piece') { ring(0, 410, 0.7, 60); ring(0, 985, 0.8, 85); ring(0, 2140, 0.35, 140); ring(0.028, 760, 0.16, 90); rush(700, 5200, (t) => 0.6 * exp(-t * 260)); }
  else if (kind === 'coin') for (const [t, l] of [[0, 0.7], [0.07, 0.45], [0.16, 0.9], [0.31, 0.4]]) { ring(t, 3120 + r() * 240, l, 26); ring(t, 5480 + r() * 400, l * 0.6, 34); ring(t, 7900, l * 0.25, 48); }
  else if (kind === 'coins') for (let k = 0; k < 9; k++) { const t = k * 0.032 + r() * 0.014, l = 0.5 + r() * 0.5; ring(t, 2700 + r() * 1500, l, 30); ring(t, 5200 + r() * 2200, l * 0.6, 42); ring(t, 940 + r() * 120, l * 0.3, 60); }
  else if (kind === 'lever') { for (let k = 0; k < 15; k++) { const t = 0.02 + k * 0.03; ring(t, 1650 + r() * 300, 0.4 + k * 0.02, 190); ring(t, 3600 + r() * 500, 0.25, 260); } ring(0.47, 190, 1, 34); ring(0.47, 760, 0.4, 70); rush(200, 1100, (t) => 0.15 * sin(PI * min(1, t / 0.47))); }
  else if (kind === 'whoosh') rush(500, 2400, (t) => sin(PI * Math.min(1, t / 0.28)) ** 2);
  else if (kind === 'chalk') rush(1600, 6000, (t) => abs(sin(PI * t * 7.3)) ** 0.7 * (0.6 + 0.4 * sin(t * 210)) * max(0, 1 - t / 0.52));
  else if (kind === 'latch') for (const [t, l] of [[0, 0.5], [0.075, 1]]) { ring(t, 1310, l * 0.5, 95); ring(t, 2870, l * 0.4, 130); ring(t, 4650, l * 0.25, 170); ring(t, 172, l, 60); }
  else if (kind === 'reels') {
    for (let t = 0.05, k = 0; t < 3.02; k++) { const on = t < 1.5 ? 1 : t < 2.3 ? 0.7 : 0.42; ring(t, 1180 + r() * 340, 0.4 * on, 210); ring(t, 2650 + r() * 700, 0.22 * on, 300); t += 0.021 + 0.05 * exp(-t * 14) + r() * 0.004; }
    rush(160, 900, (t) => 0.3 * min(1, t * 6) * (t < 1.5 ? 1 : t < 2.3 ? 0.7 : 0.45) * (0.8 + 0.2 * sin(2 * PI * 11 * t)));
  }
  else if (kind === 'creak') {
    for (let t = 0.02, k = 0; t < 1.45; k++) { const u = t / 1.5, l = sin(PI * u) ** 0.8 * (0.6 + 0.4 * r()); ring(t, 410 + 160 * u, l * 0.6, 150); ring(t, 930 + 240 * u, l * 0.5, 190); ring(t, 1720, l * 0.2, 260); t += 0.011 + 0.017 * (1 - sin(PI * u)) + r() * 0.004; }
    rush(180, 900, (t) => 0.12 * sin(PI * Math.min(1, t / 1.58)));
  }
  else if (kind === 'rim') { rush(240, 1300, () => 0.55); rush(1800, 5200, () => 0.16); for (let t = 0; t < 2.6; t += 0.011 + r() * 0.03) ring(t, 700 + r() * 900, 0.05 + r() * 0.07, 210); }
  else if (kind === 'fret') { for (const [f, l, d] of [[1720, 0.6, 95], [3180, 0.8, 120], [4930, 0.4, 170], [7400, 0.2, 260]]) ring(0, f, l, d); rush(900, 6000, (t) => 0.5 * exp(-t * 420)); }
  else if (kind === 'diamond') { for (const [f, l, d] of [[2310, 0.4, 24], [3870, 0.5, 30], [6120, 0.3, 42], [820, 0.6, 85]]) ring(0, f, l, d); rush(900, 6000, (t) => 0.6 * exp(-t * 380)); }
  else rush(700, 4200, (t) => exp(-t * 60));
  let most = 1e-6;
  for (let i = 0; i < n; i++) { out[i] *= Math.min(1, (n - i) / (rate * 0.02)); most = max(most, abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= 0.7 / most;
  return out;
}
