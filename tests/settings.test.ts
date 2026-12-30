import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSettings } from '../src/core/settings';

const kept = (settings: object): void => { vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(settings) }); };
afterEach(() => { vi.unstubAllGlobals(); });

describe('the loudness of the house', () => {
  it('begins at 30%, also for whoever has it kept from when it began at 70%', () => {
    kept({ volume: 0.5, house: 0.7 });
    expect(loadSettings()).toMatchObject({ volume: 0.5, houseSounds: 0.3 });
    expect(loadSettings()).not.toHaveProperty('house');
  });
  it('stays where it is set after that', () => {
    kept({ houseSounds: 0.7 });
    expect(loadSettings().houseSounds).toBe(0.7);
  });
});

it('a first visit begins with nothing kept', () => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  expect(loadSettings()).toEqual({ layout: 'auto', volume: 0.7, muted: false, houseSounds: 0.3, voices: {}, stepped: false, subtitles: '', subtitleSize: 0, height: 0, taught: false, looks: {}, owned: [], owner: '', unsent: [], nick: '', nickUnsent: false, guest: '', name: '' });
});

it('the gramophone is on for everyone who comes, whoever turned it off the last time', () => {
  kept({ volume: 0.5, music: false });
  expect(loadSettings()).not.toHaveProperty('music');
});
