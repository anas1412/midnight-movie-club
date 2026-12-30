const LOW = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM'];
const HIGH = ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'];
export const LOWEST = 48, HIGHEST = 60 + HIGH.length - 1;
export const NOTE_OF: ReadonlyMap<string, number> = new Map([...LOW.map((c, i) => [c, 48 + i] as const), ...HIGH.map((c, i) => [c, 60 + i] as const)]);
export const KEY_OF: ReadonlyMap<number, string> = new Map([...NOTE_OF].map(([c, n]) => [n, c]));
export const isBlack = (note: number): boolean => [1, 3, 6, 8, 10].includes(((note % 12) + 12) % 12);

const whites = (note: number): number => { let n = 0; for (let k = 21; k < note; k++) if (!isBlack(k)) n++; return n; };
export const KEY_WIDTH = 1.224 / 52;
export const keyAt = (note: number): number => (whites(note) - 25.5 - (isBlack(note) ? 0.5 : 0)) * KEY_WIDTH;

const LONG = 3.4;
export function string(note: number, rate: number): Float32Array<ArrayBuffer> {
  const n = Math.floor(LONG * rate), out = new Float32Array(n), f0 = 440 * 2 ** ((note - 69) / 12), stiff = 0.00012 * 2 ** ((note - 48) / 14), low = Math.max(0, (72 - note) / 40);
  for (let h = 1; h <= 18; h++) {
    const f = f0 * h * Math.sqrt(1 + stiff * h * h);
    if (f > rate * 0.42 || f > 9000) break;
    const loud = (Math.abs(Math.sin((Math.PI * h) / 7.6)) + 0.06) / h ** (1.15 - low * 0.35), dies = (0.55 + 0.42 * h ** 0.9) * 2 ** ((note - 60) / 22);
    for (const [cents, share] of [[-0.7, 0.5], [0.9, 0.5]] as const) {
      const w = (2 * Math.PI * f * 2 ** (cents / 1200)) / rate, c = 2 * Math.cos(w);
      let a = Math.sin(-w + h), b = Math.sin(h);
      const quick = Math.exp((-dies * 3.2) / rate), slow = Math.exp((-dies * 0.75) / rate);
      let p = loud * share * 0.62, q = loud * share * 0.38;
      for (let i = 0; i < n; i++) { const s = c * b - a; a = b; b = s; out[i] += s * (p + q); p *= quick; q *= slow; }
    }
  }
  let was = 0, most = 0, seed = note * 7919;
  for (let i = 0; i < rate * 0.03; i++) { seed = (seed * 16807) % 2147483647; was += ((seed / 2147483647) * 2 - 1 - was) * 0.12; out[i] += was * 0.5 * (1 - i / (rate * 0.03)) ** 2; }
  const rise = rate * 0.0022, fade = rate * 0.4;
  for (let i = 0; i < n; i++) { out[i] *= Math.min(1, i / rise) * Math.min(1, (n - i) / fade); most = Math.max(most, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= 0.8 / most;
  return out;
}
export const RECORDED = { from: 30, to: 96 };
export const madeFrom = (note: number): number => Math.min(RECORDED.to, Math.max(RECORDED.from, Math.round(note / 3) * 3));
export const OCTAVES = 2;

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteOf(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Not a note: ${name}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const nameOf = (note: number): string => `${['C', 'C\u266f', 'D', 'E\u266d', 'E', 'F', 'F\u266f', 'G', 'A\u266d', 'A', 'B\u266d', 'B'][note % 12]}${Math.floor(note / 12) - 1}`;
