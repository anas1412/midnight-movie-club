import type { Layout } from './keyboard-layout';

export interface Settings {
  /** 'auto' follows the detected keyboard. */
  layout: 'auto' | Layout;
  music: boolean;
  /** Loudness of the film's sound, 0..1. */
  volume: number;
  muted: boolean;
  /** Loudness of the house itself, 0..1: the clock, the front door, applause and laughter. */
  houseSounds: number;
  /** How loud each other person's voice is played here, by `person ` and what they are called. */
  voices: Record<string, { volume: number; muted: boolean }>;
  /** Animate characters at 12 poses a second, like stop motion. */
  stepped: boolean;
  /** The language of the subtitles on the big screen, as its code, or '' for none; and their size, -1 to 2. */
  subtitles: string;
  subtitleSize: number;
  /** The height of picture asked of YouTube, or 0 for what suits this screen. */
  height: number;
  /** The player has walked and looked around before, so the first-steps hints stay away. */
  taught: boolean;
  /** The guest last chosen, outside or at the mirror, by name: who waits at the door next time. */
  guest: string;
  /** What each guest has on when this player plays them, by name (characters/wardrobe.ts). */
  looks: Record<string, number[]>;
  /** What the player is called, as they wrote it outside. */
  name: string;
}

const KEY = 'midnight-movie-club.settings.v1';
/** Where settings were kept before the game was renamed; read once, so nobody loses theirs. */
const OLD_KEY = 'midnight-club-show.settings.v1';
const DEFAULTS: Settings = { layout: 'auto', music: true, volume: 0.7, muted: false, houseSounds: 0.3, voices: {}, stepped: false, subtitles: '', subtitleSize: 0, height: 0, taught: false, looks: {}, guest: '', name: '' };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<Settings> & { quality?: unknown; house?: unknown };
    delete parsed.quality;
    // The house's loudness as first kept, when it began at 70%: everyone starts over from where it begins now.
    delete parsed.house;
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* Storage is unavailable; settings last for this visit only. */
  }
}
