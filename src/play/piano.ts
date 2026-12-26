/** The piano: which key of the keyboard is which note, how a string sounds, and tunes it can play by itself. Notes are MIDI numbers: 60 is middle C. */

/** The two rows of the keyboard, as two hands: the lower one from the C below middle C, the upper one from middle C. Black keys are in the row above. */
const LOW = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM'];
const HIGH = ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'];
export const LOWEST = 48, HIGHEST = 60 + HIGH.length - 1;
export const NOTE_OF: ReadonlyMap<string, number> = new Map([...LOW.map((c, i) => [c, 48 + i] as const), ...HIGH.map((c, i) => [c, 60 + i] as const)]);
export const KEY_OF: ReadonlyMap<number, string> = new Map([...NOTE_OF].map(([c, n]) => [n, c]));
export const isBlack = (note: number): boolean => [1, 3, 6, 8, 10].includes(((note % 12) + 12) % 12);

/** Which white key a note is or lies after, counted from the lowest A. */
const whites = (note: number): number => { let n = 0; for (let k = 21; k < note; k++) if (!isBlack(k)) n++; return n; };
/** One white key's width on the piano (world/props/piano.ts). */
export const KEY_WIDTH = 1.224 / 52;
/** How far a note's key is from the middle of the piano, toward the high end. */
export const keyAt = (note: number): number => (whites(note) - 25.5 - (isBlack(note) ? 0.5 : 0)) * KEY_WIDTH;

/** Seconds of a string's sound that are kept. */
const LONG = 3.4;
/**
 * A struck string. Its overtones lie a little sharp of true, as a stiff string's do, those with a node where the
 * hammer falls are missing, and the high ones die first; three strings to a note, not quite in tune with each other.
 */
export function string(note: number, rate: number): Float32Array<ArrayBuffer> {
  const n = Math.floor(LONG * rate), out = new Float32Array(n), f0 = 440 * 2 ** ((note - 69) / 12), stiff = 0.00012 * 2 ** ((note - 48) / 14), low = Math.max(0, (72 - note) / 40);
  for (let h = 1; h <= 18; h++) {
    const f = f0 * h * Math.sqrt(1 + stiff * h * h);
    if (f > rate * 0.42 || f > 9000) break;
    const loud = (Math.abs(Math.sin((Math.PI * h) / 7.6)) + 0.06) / h ** (1.15 - low * 0.35), dies = (0.55 + 0.42 * h ** 0.9) * 2 ** ((note - 60) / 22);
    for (const [cents, share] of [[-0.7, 0.5], [0.9, 0.5]] as const) {
      const w = (2 * Math.PI * f * 2 ** (cents / 1200)) / rate, c = 2 * Math.cos(w);
      let a = Math.sin(-w + h), b = Math.sin(h);
      // It falls fast at first, then rings on.
      const quick = Math.exp((-dies * 3.2) / rate), slow = Math.exp((-dies * 0.75) / rate);
      let p = loud * share * 0.62, q = loud * share * 0.38;
      for (let i = 0; i < n; i++) { const s = c * b - a; a = b; b = s; out[i] += s * (p + q); p *= quick; q *= slow; }
    }
  }
  // The hammer's own knock, and an even start and end.
  let was = 0, most = 0, seed = note * 7919;
  for (let i = 0; i < rate * 0.03; i++) { seed = (seed * 16807) % 2147483647; was += ((seed / 2147483647) * 2 - 1 - was) * 0.12; out[i] += was * 0.5 * (1 - i / (rate * 0.03)) ** 2; }
  const rise = rate * 0.0022, fade = rate * 0.4;
  for (let i = 0; i < n; i++) { out[i] *= Math.min(1, i / rise) * Math.min(1, (n - i) / fade); most = Math.max(most, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= 0.8 / most;
  return out;
}
/** Only every third note is made; the ones between are it, played a little faster or slower. */
export const madeFrom = (note: number): number => Math.round(note / 3) * 3;

/** A tune: how long a beat is, and its notes as [beat, note, beats it is held]. The first of each beat's notes is the tune's own. */
export interface Tune { name: string; by: string; beat: number; notes: readonly (readonly [number, number, number])[] }

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteOf(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Not a note: ${name}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
/** Reads a line of music: `C4:1` is middle C for a beat, `-:1` a rest, `C3+E3+G3:2` a chord. */
export function line(text: string, from = 0): [number, number, number][] {
  const out: [number, number, number][] = [];
  let at = from;
  for (const word of text.trim().split(/\s+/)) {
    const [names, long] = word.split(':'), beats = Number(long);
    if (!(beats > 0)) throw new Error(`No length: ${word}`);
    if (names !== '-') for (const n of names.split('+')) out.push([at, noteOf(n), beats]);
    at += beats;
  }
  return out;
}
const tune = (name: string, by: string, beat: number, right: string, left: string, pickup = 0): Tune => ({ name, by, beat, notes: [...line(right), ...line(left, pickup)].sort((a, b) => a[0] - b[0] || b[1] - a[1]) });

export const TUNES: readonly Tune[] = [
  tune('F\u00fcr Elise', 'Beethoven, 1810', 0.36,
    `E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4:1 -:.5 C4:.5 E4:.5 A4:.5 B4:1 -:.5 E4:.5 G#4:.5 B4:.5 C5:1 -:.5 E4:.5
     E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4:1 -:.5 C4:.5 E4:.5 A4:.5 B4:1 -:.5 E4:.5 C5:.5 B4:.5 A4:2`,
    `-:3 A2:.5 E3:.5 A3:.5 -:1.5 E2:.5 E3:.5 G#3:.5 -:1.5 A2:.5 E3:.5 A3:.5 -:1.5
     -:3 A2:.5 E3:.5 A3:.5 -:1.5 E2:.5 E3:.5 G#3:.5 -:1.5 A2:.5 E3:.5 A3:1`, 1),
  tune('Auld Lang Syne', 'Scottish', 0.6,
    `C4:1 F4:1.5 F4:.5 F4:1 A4:1 G4:1.5 F4:.5 G4:1 A4:1 F4:1.5 F4:.5 A4:1 C5:1 D5:3 D5:1
     C5:1.5 A4:.5 A4:1 F4:1 G4:1.5 F4:.5 G4:1 A4:1 F4:1.5 D4:.5 D4:1 C4:1 F4:3`,
    `F2+A3:2 F2+A3:2 C3+Bb3:2 C3+Bb3:2 F2+A3:2 F3+A3:2 Bb2+F3:4
     F2+A3:2 F2+A3:2 C3+Bb3:2 C3+Bb3:2 Bb2+F3:2 C3+E3:2 F2+A3:3`, 1),
  tune('Ode to Joy', 'Beethoven, 1824', 0.5,
    `E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:.5 D4:2
     E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:.5 C4:2`,
    `C3+G3:4 G2+G3:4 C3+G3:4 G2+F3:4 C3+G3:4 G2+G3:4 C3+G3:2 G2+F3:2 G2+F3:2 C3+E3:2`),
];
/** How long a tune is, in seconds. */
export const lengthOf = (t: Tune): number => Math.max(...t.notes.map(([at, , held]) => at + held)) * t.beat;
