import type { Layout } from './keyboard-layout';

export interface Settings {
  layout: 'auto' | Layout;
  volume: number;
  muted: boolean;
  houseSounds: number;
  voices: Record<string, { volume: number; muted: boolean }>;
  stepped: boolean;
  subtitles: string;
  subtitleSize: number;
  height: number;
  taught: boolean;
  guest: string;
  looks: Record<string, number[]>;
  owned: string[];
  owner: string;
  unsent: string[];
  nick: string;
  nickUnsent: boolean;
  name: string;
}

const KEY = 'midnight-movie-club.settings.v1';
const OLD_KEY = 'midnight-club-show.settings.v1';
const DEFAULTS: Settings = { layout: 'auto', volume: 0.7, muted: false, houseSounds: 0.3, voices: {}, stepped: false, subtitles: '', subtitleSize: 0, height: 0, taught: false, looks: {}, owned: [], owner: '', unsent: [], nick: '', nickUnsent: false, guest: '', name: '' };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<Settings> & { quality?: unknown; house?: unknown; music?: unknown };
    delete parsed.quality;
    delete parsed.house;
    delete parsed.music;
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
  }
}
